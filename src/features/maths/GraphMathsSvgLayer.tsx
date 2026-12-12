import { useMemo, useRef, useState } from 'react';
import {
  graphToMm,
  gridMmToPageMm,
  mmToGraph,
  mmToScreen,
  pageMmToGridMm,
  screenToMm,
  type GraphPoint,
} from '../../core/coordinates';
import {
  formatCleanNumber,
  formatScaleShort,
  formatVisibleRangePair,
  generateAxisTicks,
  snapGraphPointToGrid,
  snapMmToGridline,
  computeVisibleGraphRange,
} from '../../core/scalesAndAxes';
import {
  equationLineDashArray,
  parseEquation,
  sampleEquationSegments,
} from '../../core/equations';
import type { ThemePalette } from '../../core/themes';
import type {
  EquationObject,
  GraphPage,
  PageObject,
  PlottedPointObject,
} from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface GraphMathsSvgLayerProps {
  page: GraphPage;
  previewObjects?: PageObject[] | null;
  cssWidth: number;
  cssHeight: number;
  palette: ThemePalette;
  onCursorGraphChange?: (pt: GraphPoint | null) => void;
}

type DragState =
  | {
      kind: 'axis-x';
      pointerId: number;
      startOrigin: { x: number; y: number };
      previewY: number;
    }
  | {
      kind: 'axis-y';
      pointerId: number;
      startOrigin: { x: number; y: number };
      previewX: number;
    }
  | {
      kind: 'origin';
      pointerId: number;
      startOrigin: { x: number; y: number };
      previewOrigin: { x: number; y: number };
    }
  | {
      kind: 'point';
      pointerId: number;
      pointId: string;
      startX: number;
      startY: number;
      previewX: number;
      previewY: number;
      moved: boolean;
    };

function buildStraightSvgPath(pts: ReadonlyArray<{ xPx: number; yPx: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].xPx.toFixed(2)} ${pts[0].yPx.toFixed(2)}`;
  let d = `M ${pts[0].xPx.toFixed(2)} ${pts[0].yPx.toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].xPx.toFixed(2)} ${pts[i].yPx.toFixed(2)}`;
  }
  return d;
}

function buildSmoothCatmullRomPath(pts: ReadonlyArray<{ xPx: number; yPx: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].xPx.toFixed(2)} ${pts[0].yPx.toFixed(2)}`;
  if (pts.length === 2) {
    return `M ${pts[0].xPx.toFixed(2)} ${pts[0].yPx.toFixed(2)} L ${pts[1].xPx.toFixed(2)} ${pts[1].yPx.toFixed(2)}`;
  }
  let d = `M ${pts[0].xPx.toFixed(2)} ${pts[0].yPx.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = i > 0 ? pts[i - 1] : pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i + 2 < pts.length ? pts[i + 2] : pts[i + 1];

    const cp1x = p1.xPx + (p2.xPx - p0.xPx) / 6;
    const cp1y = p1.yPx + (p2.yPx - p0.yPx) / 6;
    const cp2x = p2.xPx - (p3.xPx - p1.xPx) / 6;
    const cp2y = p2.yPx - (p3.yPx - p1.yPx) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.xPx.toFixed(2)} ${p2.yPx.toFixed(2)}`;
  }
  return d;
}

export function GraphMathsSvgLayer({
  page,
  previewObjects = null,
  cssWidth,
  cssHeight,
  palette,
  onCursorGraphChange,
}: GraphMathsSvgLayerProps) {
  const view = useAppStore((s) => s.views.graph);
  const activeTool = useAppStore((s) => s.activeTool);
  const spacePanActive = useAppStore((s) => s.spacePanActive);
  const pointSnapEnabled = useAppStore((s) => s.pointSnapEnabled);
  const selectedPointId = useAppStore((s) => s.selectedPointId);
  const selectedTableRowId = useAppStore((s) => s.selectedTableRowId);
  const selectedObjectIds = useAppStore((s) => s.selectedObjectIds);
  const setSelectedPointId = useAppStore((s) => s.setSelectedPointId);
  const setSelectedObjectIds = useAppStore((s) => s.setSelectedObjectIds);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const updateGraphOrigin = useAppStore((s) => s.updateGraphOrigin);
  const addPlottedPoint = useAppStore((s) => s.addPlottedPoint);
  const updatePlottedPoint = useAppStore((s) => s.updatePlottedPoint);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoverPointPreview, setHoverPointPreview] = useState<GraphPoint | null>(null);
  const [hoveredTarget, setHoveredTarget] = useState<'x-axis' | 'y-axis' | 'origin' | null>(null);

  const { config } = page;
  const effectiveOrigin = useMemo(() => {
    if (dragState?.kind === 'axis-x') {
      return { x: config.originMm.x, y: dragState.previewY };
    }
    if (dragState?.kind === 'axis-y') {
      return { x: dragState.previewX, y: config.originMm.y };
    }
    if (dragState?.kind === 'origin') {
      return dragState.previewOrigin;
    }
    return config.originMm;
  }, [config.originMm, dragState]);

  const effectiveConfig = useMemo(
    () => ({
      ...config,
      originMm: effectiveOrigin,
    }),
    [config, effectiveOrigin],
  );

  const coordSpace = useMemo(
    () => ({
      originXmm: effectiveOrigin.x,
      originYmm: effectiveOrigin.y,
      scaleX: config.scaleX,
      scaleY: config.scaleY,
    }),
    [config.scaleX, config.scaleY, effectiveOrigin.x, effectiveOrigin.y],
  );

  const sourceObjects = previewObjects ?? page.objects;
  const points = useMemo(
    () => sourceObjects.filter((o): o is PlottedPointObject => o.kind === 'point'),
    [sourceObjects],
  );
  const equations = useMemo(
    () => sourceObjects.filter((o): o is EquationObject => o.kind === 'equation' && o.visible),
    [sourceObjects],
  );

  const xTicks = useMemo(
    () => (config.showAxes ? generateAxisTicks('x', effectiveConfig, view) : []),
    [config.showAxes, effectiveConfig, view],
  );
  const yTicks = useMemo(
    () => (config.showAxes ? generateAxisTicks('y', effectiveConfig, view) : []),
    [config.showAxes, effectiveConfig, view],
  );

  const visibleRange = useMemo(
    () => computeVisibleGraphRange(effectiveConfig),
    [effectiveConfig],
  );

  // Paper sheet screen rectangle for clipping SVG safely to paper
  const sheetTL = mmToScreen({ xMm: 0, yMm: 0 }, view);
  const sheetBR = mmToScreen(
    { xMm: config.pageWidthMm, yMm: config.pageHeightMm },
    view,
  );
  const sheetWidthPx = Math.max(0, sheetBR.xPx - sheetTL.xPx);
  const sheetHeightPx = Math.max(0, sheetBR.yPx - sheetTL.yPx);

  // Grid screen bounds
  const gridTL = mmToScreen(
    { xMm: config.gridOffsetXmm, yMm: config.gridOffsetYmm },
    view,
  );
  const gridBR = mmToScreen(
    {
      xMm: config.gridOffsetXmm + config.gridWidthMm,
      yMm: config.gridOffsetYmm + config.gridHeightMm,
    },
    view,
  );

  // Axes screen positions
  const originPageMm = gridMmToPageMm(
    { xMm: effectiveOrigin.x, yMm: effectiveOrigin.y },
    config.gridOffsetXmm,
    config.gridOffsetYmm,
  );
  const originScreen = mmToScreen(originPageMm, view);

  // Extend axes slightly past grid edge where margin allows for crisp arrowheads
  const arrowOverhangMm = Math.min(3.5, Math.max(1.5, Math.min(config.gridOffsetXmm, config.gridOffsetYmm) - 1.5));
  const xAxisStart = mmToScreen(
    { xMm: config.gridOffsetXmm, yMm: originPageMm.yMm },
    view,
  );
  const xAxisEnd = mmToScreen(
    { xMm: config.gridOffsetXmm + config.gridWidthMm + arrowOverhangMm, yMm: originPageMm.yMm },
    view,
  );
  const yAxisStart = mmToScreen(
    { xMm: originPageMm.xMm, yMm: config.gridOffsetYmm + config.gridHeightMm },
    view,
  );
  const yAxisEnd = mmToScreen(
    { xMm: originPageMm.xMm, yMm: config.gridOffsetYmm - arrowOverhangMm },
    view,
  );

  const clientToPageAndGridMm = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const screenPt = { xPx: clientX - rect.left, yPx: clientY - rect.top };
    const pageMm = screenToMm(screenPt, view);
    const gridMm = pageMmToGridMm(pageMm, config.gridOffsetXmm, config.gridOffsetYmm);
    return { screenPt, pageMm, gridMm };
  };

  const isInsideGridMm = (gridMm: { xMm: number; yMm: number }) =>
    gridMm.xMm >= -0.5 &&
    gridMm.xMm <= config.gridWidthMm + 0.5 &&
    gridMm.yMm >= -0.5 &&
    gridMm.yMm <= config.gridHeightMm + 0.5;

  const computePlotCoord = (gridMm: { xMm: number; yMm: number }, altNoSnap: boolean): GraphPoint => {
    const raw = mmToGraph(gridMm, coordSpace);
    if (pointSnapEnabled && !altNoSnap) {
      return snapGraphPointToGrid(raw, effectiveConfig);
    }
    return {
      x: Number(raw.x.toFixed(3)),
      y: Number(raw.y.toFixed(3)),
    };
  };

  const disablePointerLayer = activeTool === 'hand' || spacePanActive;

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disablePointerLayer || e.button !== 0 || e.altKey) return;
    const coords = clientToPageAndGridMm(e.clientX, e.clientY);
    if (!coords) return;

    if (activeTool === 'point') {
      if (!isInsideGridMm(coords.gridMm)) return;
      e.stopPropagation();
      const pt = computePlotCoord(coords.gridMm, e.altKey);
      addPlottedPoint(page.id, { x: pt.x, y: pt.y });
      return;
    }

    if (activeTool === 'interact') {
      setSelectedPointId(null);
      clearSelection();
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const coords = clientToPageAndGridMm(e.clientX, e.clientY);
    if (!coords) return;

    if (isInsideGridMm(coords.gridMm)) {
      const snappedOrRaw = computePlotCoord(coords.gridMm, e.altKey);
      onCursorGraphChange?.(snappedOrRaw);
      if (activeTool === 'point' && !disablePointerLayer) {
        setHoverPointPreview(snappedOrRaw);
      } else {
        setHoverPointPreview(null);
      }
    } else {
      onCursorGraphChange?.(null);
      setHoverPointPreview(null);
    }

    if (!dragState || dragState.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const snapStep = e.shiftKey ? config.majorStepMm : config.minorStepMm;

    if (dragState.kind === 'axis-x') {
      const nextY = snapMmToGridline(coords.gridMm.yMm, snapStep, config.gridHeightMm);
      setDragState({ ...dragState, previewY: nextY });
    } else if (dragState.kind === 'axis-y') {
      const nextX = snapMmToGridline(coords.gridMm.xMm, snapStep, config.gridWidthMm);
      setDragState({ ...dragState, previewX: nextX });
    } else if (dragState.kind === 'origin') {
      const nextX = snapMmToGridline(coords.gridMm.xMm, snapStep, config.gridWidthMm);
      const nextY = snapMmToGridline(coords.gridMm.yMm, snapStep, config.gridHeightMm);
      setDragState({ ...dragState, previewOrigin: { x: nextX, y: nextY } });
    } else if (dragState.kind === 'point') {
      const pt = computePlotCoord(coords.gridMm, e.altKey);
      setDragState({
        ...dragState,
        previewX: pt.x,
        previewY: pt.y,
        moved: true,
      });
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState || dragState.pointerId !== e.pointerId) return;
    e.stopPropagation();

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (dragState.kind === 'axis-x') {
      if (Math.abs(dragState.previewY - dragState.startOrigin.y) > 1e-6) {
        updateGraphOrigin(
          page.id,
          { x: dragState.startOrigin.x, y: dragState.previewY },
          'Drag X-axis',
        );
      }
    } else if (dragState.kind === 'axis-y') {
      if (Math.abs(dragState.previewX - dragState.startOrigin.x) > 1e-6) {
        updateGraphOrigin(
          page.id,
          { x: dragState.previewX, y: dragState.startOrigin.y },
          'Drag Y-axis',
        );
      }
    } else if (dragState.kind === 'origin') {
      if (
        Math.abs(dragState.previewOrigin.x - dragState.startOrigin.x) > 1e-6 ||
        Math.abs(dragState.previewOrigin.y - dragState.startOrigin.y) > 1e-6
      ) {
        updateGraphOrigin(page.id, dragState.previewOrigin, 'Move origin');
      }
    } else if (dragState.kind === 'point') {
      if (
        dragState.moved &&
        (Math.abs(dragState.previewX - dragState.startX) > 1e-9 ||
          Math.abs(dragState.previewY - dragState.startY) > 1e-9)
      ) {
        updatePlottedPoint(
          page.id,
          dragState.pointId,
          { x: dragState.previewX, y: dragState.previewY },
          'Move plotted point',
        );
      }
    }

    setDragState(null);
  };

  const handleSvgPointerLeave = () => {
    setHoverPointPreview(null);
    onCursorGraphChange?.(null);
  };

  const scaleToCssPx = view.pxPerMm * view.zoom;
  const axisLineWidthPx = Math.max(1.4, Math.min(3.2, 0.45 * scaleToCssPx));
  const tickLengthPx = Math.max(4, Math.min(9, 1.4 * scaleToCssPx));
  const labelFontSizePx = 11.5;

  // Arrowhead sizing
  const arrowLen = Math.max(7, Math.min(12, 2.2 * scaleToCssPx));
  const arrowHalfW = arrowLen * 0.42;

  // Determine smart label placement sides so numbers stay inside the grid even if axes are on an edge
  const placeXLabelsAbove =
    config.gridHeightMm - effectiveOrigin.y < 14 && effectiveOrigin.y > 20;
  const placeYLabelsRight =
    effectiveOrigin.x < 18 && config.gridWidthMm - effectiveOrigin.x > 24;

  const hoverScreen = hoverPointPreview
    ? mmToScreen(
        gridMmToPageMm(
          graphToMm(hoverPointPreview, coordSpace),
          config.gridOffsetXmm,
          config.gridOffsetYmm,
        ),
        view,
      )
    : null;

  // Paper top-margin metadata readout position (placed cleanly above the grid & arrow tip)
  const marginHeaderPos = mmToScreen(
    {
      xMm: config.gridOffsetXmm,
      yMm: Math.max(4.5, Math.min(config.gridOffsetYmm - 6, 8)),
    },
    view,
  );
  const marginFontPx = Math.max(8, Math.min(13, 3.1 * scaleToCssPx));

  const clipId = `sheet-clip-${page.id}`;
  const gridClipId = `grid-clip-${page.id}`;
  const gridWidthPx = Math.max(0, gridBR.xPx - gridTL.xPx);
  const gridHeightPx = Math.max(0, gridBR.yPx - gridTL.yPx);
  const curveStrokePx = Math.max(1.8, Math.min(3.4, 0.55 * scaleToCssPx));

  const equationPaths = useMemo(() => {
    const out: Array<{
      id: string;
      color: string;
      dashArray?: string;
      paths: string[];
    }> = [];

    for (const eq of equations) {
      const parsed = parseEquation(eq.expression, eq.angleUnit);
      if (!parsed.ok) continue;
      const segments = sampleEquationSegments(
        parsed,
        visibleRange.xMin,
        visibleRange.xMax,
        visibleRange.yMin,
        visibleRange.yMax,
        480,
      );
      const paths: string[] = [];
      for (const seg of segments) {
        if (seg.length < 2) continue;
        const screenPts = seg.map((pt) =>
          mmToScreen(
            gridMmToPageMm(
              graphToMm({ x: pt.x, y: pt.y }, coordSpace),
              config.gridOffsetXmm,
              config.gridOffsetYmm,
            ),
            view,
          ),
        );
        paths.push(buildStraightSvgPath(screenPts));
      }
      if (paths.length > 0) {
        out.push({
          id: eq.id,
          color: eq.color,
          dashArray: equationLineDashArray(eq.lineStyle, curveStrokePx),
          paths,
        });
      }
    }
    return out;
  }, [
    config.gridOffsetXmm,
    config.gridOffsetYmm,
    coordSpace,
    curveStrokePx,
    equations,
    view,
    visibleRange.xMax,
    visibleRange.xMin,
    visibleRange.yMax,
    visibleRange.yMin,
  ]);

  const tableJoinPaths = useMemo(() => {
    const dt = page.dataTable;
    if (!dt || !dt.joinVisible || dt.joinMode === 'none') return [];

    // Break runs across undefined/non-finite rows so undefined points are never joined
    const runs: Array<Array<{ x: number; y: number }>> = [];
    let currentRun: Array<{ x: number; y: number }> = [];
    for (const row of dt.rows) {
      if (row.xNum === null || row.yNum === null) {
        if (currentRun.length >= 2) runs.push(currentRun);
        currentRun = [];
      } else {
        currentRun.push({ x: row.xNum, y: row.yNum });
      }
    }
    if (currentRun.length >= 2) runs.push(currentRun);

    return runs.map((run) => {
      const screenPts = run.map((pt) =>
        mmToScreen(
          gridMmToPageMm(
            graphToMm({ x: pt.x, y: pt.y }, coordSpace),
            config.gridOffsetXmm,
            config.gridOffsetYmm,
          ),
          view,
        ),
      );
      return dt.joinMode === 'smooth'
        ? buildSmoothCatmullRomPath(screenPts)
        : buildStraightSvgPath(screenPts);
    });
  }, [
    config.gridOffsetXmm,
    config.gridOffsetYmm,
    coordSpace,
    page.dataTable,
    view,
  ]);

  return (
    <svg
      ref={svgRef}
      width={cssWidth}
      height={cssHeight}
      className={`absolute inset-0 block h-full w-full ${
        disablePointerLayer
          ? 'pointer-events-none'
          : activeTool === 'point'
            ? 'cursor-crosshair'
            : hoveredTarget === 'x-axis'
              ? 'cursor-ns-resize'
              : hoveredTarget === 'y-axis'
                ? 'cursor-ew-resize'
                : hoveredTarget === 'origin'
                  ? 'cursor-move'
                  : 'cursor-default'
      }`}
      onPointerDown={handleSvgPointerDown}
      onPointerMove={handleSvgPointerMove}
      onPointerUp={handleSvgPointerUp}
      onPointerCancel={handleSvgPointerUp}
      onPointerLeave={handleSvgPointerLeave}
      aria-label="Cartesian axes, equations and plotted points layer"
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            x={sheetTL.xPx}
            y={sheetTL.yPx}
            width={sheetWidthPx}
            height={sheetHeightPx}
          />
        </clipPath>
        <clipPath id={gridClipId}>
          <rect
            x={gridTL.xPx}
            y={gridTL.yPx}
            width={gridWidthPx}
            height={gridHeightPx}
          />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* On-paper quiet scale & visible range header in top sheet margin */}
        {config.gridOffsetYmm >= 9 && (
          <text
            x={marginHeaderPos.xPx}
            y={marginHeaderPos.yPx}
            fill={palette.inkColor}
            fillOpacity={0.78}
            fontSize={marginFontPx}
            fontWeight={600}
            style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
          >
            {`Scale  X ${formatScaleShort(config.scaleX)}  ·  Y ${formatScaleShort(config.scaleY)}    |    Range  X ${formatVisibleRangePair(visibleRange.xMin, visibleRange.xMax)}  ·  Y ${formatVisibleRangePair(visibleRange.yMin, visibleRange.yMax)}`}
          </text>
        )}

        {/* Cartesian Axes */}
        {config.showAxes && (
          <g>
            {/* X-axis line */}
            <line
              x1={xAxisStart.xPx}
              y1={originScreen.yPx}
              x2={xAxisEnd.xPx - arrowLen * 0.6}
              y2={originScreen.yPx}
              stroke={hoveredTarget === 'x-axis' ? palette.accent : palette.axisColor}
              strokeWidth={hoveredTarget === 'x-axis' ? axisLineWidthPx + 0.8 : axisLineWidthPx}
              strokeLinecap="butt"
            />
            {/* X-axis positive arrowhead */}
            <polygon
              points={`${xAxisEnd.xPx},${originScreen.yPx} ${xAxisEnd.xPx - arrowLen},${originScreen.yPx - arrowHalfW} ${xAxisEnd.xPx - arrowLen},${originScreen.yPx + arrowHalfW}`}
              fill={hoveredTarget === 'x-axis' ? palette.accent : palette.axisColor}
            />
            {/* X-axis name */}
            <text
              x={xAxisEnd.xPx - 2}
              y={originScreen.yPx + (placeXLabelsAbove ? -arrowHalfW - 6 : arrowHalfW + 13)}
              textAnchor="end"
              fill={palette.axisColor}
              fontSize={13}
              fontWeight={700}
              fontStyle="italic"
              style={{ pointerEvents: 'none' }}
            >
              {config.axisNames.x || 'x'}
            </text>

            {/* Y-axis line */}
            <line
              x1={originScreen.xPx}
              y1={yAxisStart.yPx}
              x2={originScreen.xPx}
              y2={yAxisEnd.yPx + arrowLen * 0.6}
              stroke={hoveredTarget === 'y-axis' ? palette.accent : palette.axisColor}
              strokeWidth={hoveredTarget === 'y-axis' ? axisLineWidthPx + 0.8 : axisLineWidthPx}
              strokeLinecap="butt"
            />
            {/* Y-axis positive arrowhead */}
            <polygon
              points={`${originScreen.xPx},${yAxisEnd.yPx} ${originScreen.xPx - arrowHalfW},${yAxisEnd.yPx + arrowLen} ${originScreen.xPx + arrowHalfW},${yAxisEnd.yPx + arrowLen}`}
              fill={hoveredTarget === 'y-axis' ? palette.accent : palette.axisColor}
            />
            {/* Y-axis name */}
            <text
              x={originScreen.xPx + (placeYLabelsRight ? arrowHalfW + 7 : -arrowHalfW - 7)}
              y={yAxisEnd.yPx + 11}
              textAnchor={placeYLabelsRight ? 'start' : 'end'}
              fill={palette.axisColor}
              fontSize={13}
              fontWeight={700}
              fontStyle="italic"
              style={{ pointerEvents: 'none' }}
            >
              {config.axisNames.y || 'y'}
            </text>

            {/* X-axis tick marks & non-overlapping numbers */}
            {xTicks.map((tick) => {
              const pt = mmToScreen(
                { xMm: config.gridOffsetXmm + tick.mmPos, yMm: originPageMm.yMm },
                view,
              );
              const labelY = placeXLabelsAbove
                ? originScreen.yPx - tickLengthPx - 4
                : originScreen.yPx + tickLengthPx + 11;
              return (
                <g key={`xt-${tick.value}`} style={{ pointerEvents: 'none' }}>
                  <line
                    x1={pt.xPx}
                    y1={originScreen.yPx - tickLengthPx / 2}
                    x2={pt.xPx}
                    y2={originScreen.yPx + tickLengthPx / 2}
                    stroke={palette.axisColor}
                    strokeWidth={Math.max(1, axisLineWidthPx * 0.72)}
                  />
                  {tick.showLabel && (
                    <text
                      x={pt.xPx}
                      y={labelY}
                      textAnchor="middle"
                      fill={palette.axisColor}
                      stroke={palette.paperBg}
                      strokeWidth={2.5}
                      paintOrder="stroke"
                      fontSize={labelFontSizePx}
                      fontWeight={600}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {tick.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Y-axis tick marks & non-overlapping numbers */}
            {yTicks.map((tick) => {
              const pt = mmToScreen(
                { xMm: originPageMm.xMm, yMm: config.gridOffsetYmm + tick.mmPos },
                view,
              );
              const labelX = placeYLabelsRight
                ? originScreen.xPx + tickLengthPx + 5
                : originScreen.xPx - tickLengthPx - 5;
              return (
                <g key={`yt-${tick.value}`} style={{ pointerEvents: 'none' }}>
                  <line
                    x1={originScreen.xPx - tickLengthPx / 2}
                    y1={pt.yPx}
                    x2={originScreen.xPx + tickLengthPx / 2}
                    y2={pt.yPx}
                    stroke={palette.axisColor}
                    strokeWidth={Math.max(1, axisLineWidthPx * 0.72)}
                  />
                  {tick.showLabel && (
                    <text
                      x={labelX}
                      y={pt.yPx + 4}
                      textAnchor={placeYLabelsRight ? 'start' : 'end'}
                      fill={palette.axisColor}
                      stroke={palette.paperBg}
                      strokeWidth={2.5}
                      paintOrder="stroke"
                      fontSize={labelFontSizePx}
                      fontWeight={600}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {tick.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Clear Origin "0" label */}
            <text
              x={originScreen.xPx + (placeYLabelsRight ? 6 : -6)}
              y={originScreen.yPx + (placeXLabelsAbove ? -6 : 14)}
              textAnchor={placeYLabelsRight ? 'start' : 'end'}
              fill={palette.axisColor}
              stroke={palette.paperBg}
              strokeWidth={3}
              paintOrder="stroke"
              fontSize={labelFontSizePx}
              fontWeight={700}
              style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
            >
              0
            </text>

            {/* Interactive axis drag hit targets (when Pointer tool active) */}
            {activeTool === 'interact' && !spacePanActive && (
              <>
                {/* X-axis vertical drag strip */}
                <line
                  x1={gridTL.xPx}
                  y1={originScreen.yPx}
                  x2={gridBR.xPx}
                  y2={originScreen.yPx}
                  stroke="transparent"
                  strokeWidth={14}
                  onPointerEnter={() => setHoveredTarget('x-axis')}
                  onPointerLeave={() =>
                    setHoveredTarget((prev) => (prev === 'x-axis' ? null : prev))
                  }
                  onPointerDown={(e) => {
                    if (e.button !== 0 || e.altKey) return;
                    e.stopPropagation();
                    svgRef.current?.setPointerCapture(e.pointerId);
                    setDragState({
                      kind: 'axis-x',
                      pointerId: e.pointerId,
                      startOrigin: { ...config.originMm },
                      previewY: config.originMm.y,
                    });
                  }}
                />

                {/* Y-axis horizontal drag strip */}
                <line
                  x1={originScreen.xPx}
                  y1={gridTL.yPx}
                  x2={originScreen.xPx}
                  y2={gridBR.yPx}
                  stroke="transparent"
                  strokeWidth={14}
                  onPointerEnter={() => setHoveredTarget('y-axis')}
                  onPointerLeave={() =>
                    setHoveredTarget((prev) => (prev === 'y-axis' ? null : prev))
                  }
                  onPointerDown={(e) => {
                    if (e.button !== 0 || e.altKey) return;
                    e.stopPropagation();
                    svgRef.current?.setPointerCapture(e.pointerId);
                    setDragState({
                      kind: 'axis-y',
                      pointerId: e.pointerId,
                      startOrigin: { ...config.originMm },
                      previewX: config.originMm.x,
                    });
                  }}
                />

                {/* Origin intersection handle */}
                <circle
                  cx={originScreen.xPx}
                  cy={originScreen.yPx}
                  r={10}
                  fill={hoveredTarget === 'origin' ? `${palette.accent}26` : 'transparent'}
                  stroke={hoveredTarget === 'origin' ? palette.accent : 'transparent'}
                  strokeWidth={1.5}
                  onPointerEnter={() => setHoveredTarget('origin')}
                  onPointerLeave={() =>
                    setHoveredTarget((prev) => (prev === 'origin' ? null : prev))
                  }
                  onPointerDown={(e) => {
                    if (e.button !== 0 || e.altKey) return;
                    e.stopPropagation();
                    svgRef.current?.setPointerCapture(e.pointerId);
                    setDragState({
                      kind: 'origin',
                      pointerId: e.pointerId,
                      startOrigin: { ...config.originMm },
                      previewOrigin: { ...config.originMm },
                    });
                  }}
                />
              </>
            )}
          </g>
        )}

        {/* Equation curves & joined table lines clipped cleanly to grid */}
        <g clipPath={`url(#${gridClipId})`} style={{ pointerEvents: 'none' }}>
          {equationPaths.map((item) =>
            item.paths.map((d, segIdx) => (
              <path
                key={`${item.id}-seg-${segIdx}`}
                d={d}
                fill="none"
                stroke={item.color}
                strokeWidth={curveStrokePx}
                strokeDasharray={item.dashArray}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )),
          )}

          {page.dataTable &&
            tableJoinPaths.map((d, idx) => (
              <path
                key={`tbl-join-${idx}`}
                d={d}
                fill="none"
                stroke={page.dataTable!.joinColor}
                strokeWidth={curveStrokePx}
                strokeDasharray={equationLineDashArray(
                  page.dataTable!.joinLineStyle,
                  curveStrokePx,
                )}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
        </g>

        {/* Plotted Points (always computed live from graph units -> mm -> screen) */}
        <g>
          {points.map((pt) => {
            const isDraggingThis =
              dragState?.kind === 'point' && dragState.pointId === pt.id;
            const drawX = isDraggingThis ? dragState.previewX : pt.x;
            const drawY = isDraggingThis ? dragState.previewY : pt.y;

            const ptGridMm = graphToMm({ x: drawX, y: drawY }, coordSpace);
            const ptPageMm = gridMmToPageMm(
              ptGridMm,
              config.gridOffsetXmm,
              config.gridOffsetYmm,
            );
            const pos = mmToScreen(ptPageMm, view);
            const isSelected =
              selectedPointId === pt.id ||
              selectedObjectIds.includes(pt.id) ||
              (pt.tableRowId !== undefined && selectedTableRowId === pt.tableRowId);

            const textParts: string[] = [];
            if (pt.label.trim()) textParts.push(pt.label.trim());
            if (pt.showCoordinates) {
              textParts.push(`(${formatCleanNumber(drawX)}, ${formatCleanNumber(drawY)})`);
            }
            const displayLabel = textParts.join(' ');

            return (
              <g
                key={pt.id}
                transform={`translate(${pos.xPx}, ${pos.yPx})`}
                className={
                  activeTool === 'interact' || activeTool === 'point'
                    ? 'cursor-grab active:cursor-grabbing'
                    : ''
                }
                onPointerDown={(e) => {
                  if (disablePointerLayer || e.button !== 0 || e.altKey) return;
                  e.stopPropagation();
                  setSelectedPointId(pt.id);
                  if (e.shiftKey) {
                    const exists = selectedObjectIds.includes(pt.id);
                    setSelectedObjectIds(
                      exists
                        ? selectedObjectIds.filter((id) => id !== pt.id)
                        : [...selectedObjectIds, pt.id],
                    );
                  } else {
                    const groupIds = pt.groupId
                      ? page.objects.filter((o) => o.groupId === pt.groupId).map((o) => o.id)
                      : [pt.id];
                    setSelectedObjectIds(groupIds);
                  }
                  svgRef.current?.setPointerCapture(e.pointerId);
                  setDragState({
                    kind: 'point',
                    pointerId: e.pointerId,
                    pointId: pt.id,
                    startX: pt.x,
                    startY: pt.y,
                    previewX: pt.x,
                    previewY: pt.y,
                    moved: false,
                  });
                }}
              >
                {/* Invisible generous touch hit target */}
                <circle cx={0} cy={0} r={14} fill="transparent" />

                {/* Selection ring */}
                {isSelected && (
                  <circle
                    cx={0}
                    cy={0}
                    r={9.5}
                    fill={`${pt.color}22`}
                    stroke={pt.color}
                    strokeWidth={1.5}
                    strokeDasharray="3 2"
                  />
                )}

                {/* Marker shape */}
                {pt.marker === 'cross' && (
                  <>
                    <line
                      x1={-5}
                      y1={-5}
                      x2={5}
                      y2={5}
                      stroke={palette.paperBg}
                      strokeWidth={4}
                      strokeLinecap="round"
                    />
                    <line
                      x1={5}
                      y1={-5}
                      x2={-5}
                      y2={5}
                      stroke={palette.paperBg}
                      strokeWidth={4}
                      strokeLinecap="round"
                    />
                    <line
                      x1={-4.5}
                      y1={-4.5}
                      x2={4.5}
                      y2={4.5}
                      stroke={pt.color}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                    <line
                      x1={4.5}
                      y1={-4.5}
                      x2={-4.5}
                      y2={4.5}
                      stroke={pt.color}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                  </>
                )}

                {pt.marker === 'dot' && (
                  <circle
                    cx={0}
                    cy={0}
                    r={4.5}
                    fill={pt.color}
                    stroke={palette.paperBg}
                    strokeWidth={1.8}
                  />
                )}

                {pt.marker === 'circle' && (
                  <circle
                    cx={0}
                    cy={0}
                    r={4.8}
                    fill={palette.paperBg}
                    stroke={pt.color}
                    strokeWidth={2.2}
                  />
                )}

                {/* Label & coordinate readout */}
                {displayLabel && (
                  <text
                    x={8}
                    y={-8}
                    fill={pt.color}
                    stroke={palette.paperBg}
                    strokeWidth={3.2}
                    paintOrder="stroke"
                    fontSize={12}
                    fontWeight={700}
                    style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
                  >
                    {displayLabel}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* Live Point Tool hover preview */}
        {activeTool === 'point' && !disablePointerLayer && hoverScreen && hoverPointPreview && (
          <g
            transform={`translate(${hoverScreen.xPx}, ${hoverScreen.yPx})`}
            style={{ pointerEvents: 'none' }}
          >
            <circle
              cx={0}
              cy={0}
              r={5.5}
              fill="none"
              stroke={palette.accent}
              strokeWidth={1.6}
              strokeDasharray="2 2"
            />
            <text
              x={9}
              y={-9}
              fill={palette.accent}
              stroke={palette.paperBg}
              strokeWidth={3}
              paintOrder="stroke"
              fontSize={11.5}
              fontWeight={700}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {`(${formatCleanNumber(hoverPointPreview.x)}, ${formatCleanNumber(hoverPointPreview.y)})`}
            </text>
          </g>
        )}
      </g>
    </svg>
  );
}
