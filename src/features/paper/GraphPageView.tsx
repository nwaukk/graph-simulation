import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  FlaskConical,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react';
import { KatexFormula } from '../../components/KatexFormula';
import {
  computeTangentAndNormal,
  computeTwoPointGradient,
} from '../../core/analysis';
import { computeGridGeometry, mmToScreen, screenToMm, type GraphPoint } from '../../core/coordinates';
import { resolvePageContextTarget } from '../../core/contextMenu';
import { checkPointsOutsidePage } from '../../core/dataTable';
import { equationLineDashArray, equationToLatex, parseEquation } from '../../core/equations';
import {
  computeVisibleGraphRange,
  formatCleanNumber,
  formatScaleShort,
  formatVisibleRangePair,
} from '../../core/scalesAndAxes';
import {
  buildConstructionScene,
  computeDynamicDemoSnapshot,
  formatGradientHudRespectingPrivacy,
  formatLegendItemRespectingPrivacy,
  formatTraceHudRespectingPrivacy,
  getAnimationStepCount,
  getAnimationStepList,
} from '../../core/teaching';
import { resolveThemePalette } from '../../core/themes';
import type { EquationObject, GraphPage, PageObject, PlottedPointObject, ShapeObject } from '../../core/types';
import { usePrefersReducedMotion } from '../../core/useReducedMotion';
import { isCanvasGestureActive, useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import { useAppStore } from '../../state/useAppStore';
import { PageInkLayers } from '../ink/PageInkLayers';
import { VirtualInstrumentsOverlay } from '../instruments/VirtualInstrumentsOverlay';
import { GraphMathsSvgLayer } from '../maths/GraphMathsSvgLayer';
import { ScreenRulerOverlay } from '../maths/ScreenRulerOverlay';
import { PageShapesSvgLayer } from '../shapes/PageShapesSvgLayer';
import { PageWorkspaceOverlay } from '../shapes/PageWorkspaceOverlay';

interface GraphPageViewProps {
  page: GraphPage;
}

function snapCoordForWidth(coordDevPx: number, lineWidthDevPx: number): number {
  const rounded = Math.round(coordDevPx);
  return lineWidthDevPx % 2 === 1 ? rounded + 0.5 : rounded;
}

function computeLineWidthDevPx(thicknessMm: number, scaleToDevPx: number): number {
  const raw = thicknessMm * scaleToDevPx;
  return Math.max(1, Math.round(raw));
}

export function GraphPageView({ page }: GraphPageViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const view = useAppStore((s) => s.views.graph);
  const size = useAppStore((s) => s.panelSizesPx.graph);
  const appearance = useAppStore((s) => s.appearance);
  const activeTool = useAppStore((s) => s.activeTool);
  const pointSnapEnabled = useAppStore((s) => s.pointSnapEnabled);
  const setPointSnapEnabled = useAppStore((s) => s.setPointSnapEnabled);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const openScaleLabWithRange = useAppStore((s) => s.openScaleLabWithRange);
  const setDataDrawerTab = useAppStore((s) => s.setDataDrawerTab);
  const traceState = useAppStore((s) => s.traceState);
  const setTraceState = useAppStore((s) => s.setTraceState);
  const gradientToolState = useAppStore((s) => s.gradientToolState);
  const clearGradientTool = useAppStore((s) => s.clearGradientTool);
  const tangentToolState = useAppStore((s) => s.tangentToolState);
  const setTangentToolState = useAppStore((s) => s.setTangentToolState);
  const selectedAnalysisEquationId = useAppStore((s) => s.selectedAnalysisEquationId);
  const showIntersectionsOnGraph = useAppStore((s) => s.showIntersectionsOnGraph);
  const setShowIntersectionsOnGraph = useAppStore((s) => s.setShowIntersectionsOnGraph);
  const selectedObjectIds = useAppStore((s) => s.selectedObjectIds);
  const setSelectedObjectIds = useAppStore((s) => s.setSelectedObjectIds);
  const setSelectedPointId = useAppStore((s) => s.setSelectedPointId);
  const setActivePageKind = useAppStore((s) => s.setActivePageKind);
  const openContextMenu = useAppStore((s) => s.openContextMenu);
  const setLastPointerPageMm = useAppStore((s) => s.setLastPointerPageMm);

  // Day 12 Teaching Mode selectors & actions
  const teaching = useAppStore((s) => s.teaching);
  const reducedMotion = usePrefersReducedMotion();
  const setAnimationPlaying = useAppStore((s) => s.setAnimationPlaying);
  const stepAnimationBack = useAppStore((s) => s.stepAnimationBack);
  const stepAnimationForward = useAppStore((s) => s.stepAnimationForward);
  const restartTeachingAnimation = useAppStore((s) => s.restartTeachingAnimation);
  const stopTeachingAnimation = useAppStore((s) => s.stopTeachingAnimation);

  const [cursorGraphPt, setCursorGraphPt] = useState<GraphPoint | null>(null);
  const [previewObjects, setPreviewObjects] = useState<PageObject[] | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeObject | null>(null);
  const [highlightObjectId, setHighlightObjectId] = useState<string | null>(null);
  const [redrawEpoch, setRedrawEpoch] = useState(0);

  useEffect(() => {
    const onVisible = (event: Event) => {
      const detail = (event as CustomEvent<{ panelId?: string }>).detail;
      if (!detail?.panelId || detail.panelId === 'graph') {
        setRedrawEpoch((n) => n + 1);
      }
    };
    window.addEventListener('graphbook:panel-visible', onVisible);
    return () => window.removeEventListener('graphbook:panel-visible', onVisible);
  }, []);

  const palette = resolveThemePalette(appearance);
  const presentationMode = teaching.presentationMode;
  const strongGridlines = teaching.strongGridlines || presentationMode;
  const hideCoordinates = teaching.hideCoordinates;
  const hideSolutions = teaching.hideSolutions;
  const animState = teaching.animation;

  const isDynamicDemo =
    animState.active &&
    (animState.kind === 'axis-movement' ||
      animState.kind === 'scale-change' ||
      animState.kind === 'gradient-triangle');

  const dynamicDemoSnapshot = useMemo(() => {
    if (!isDynamicDemo) return null;
    return computeDynamicDemoSnapshot(
      animState.kind as 'axis-movement' | 'scale-change' | 'gradient-triangle',
      animState.stepIndex,
      animState.progress,
      page.config,
      reducedMotion,
      { p1: gradientToolState.p1, p2: gradientToolState.p2 },
    );
  }, [
    animState.kind,
    animState.progress,
    animState.stepIndex,
    gradientToolState.p1,
    gradientToolState.p2,
    isDynamicDemo,
    page.config,
    reducedMotion,
  ]);

  const config = dynamicDemoSnapshot?.configOverride ?? page.config;
  const pageWidthMm = config.pageWidthMm;
  const pageHeightMm = config.pageHeightMm;
  const cssWidth = Math.max(1, size.width);
  const cssHeight = Math.max(1, size.height);

  const visibleRange = useMemo(() => computeVisibleGraphRange(config), [config]);

  const plottedPoints = useMemo(
    () => page.objects.filter((o): o is PlottedPointObject => o.kind === 'point'),
    [page.objects],
  );
  const pageEquations = useMemo(
    () => page.objects.filter((o): o is EquationObject => o.kind === 'equation'),
    [page.objects],
  );
  const legendEquations = useMemo(
    () => pageEquations.filter((o) => o.visible && o.showLegend !== false),
    [pageEquations],
  );
  const showTableJoinInLegend = Boolean(
    page.dataTable &&
      page.dataTable.joinVisible &&
      page.dataTable.joinMode !== 'none' &&
      page.dataTable.rows.filter((r) => r.xNum !== null && r.yNum !== null).length >= 2,
  );
  const outOfBounds = useMemo(
    () => checkPointsOutsidePage(config, plottedPoints, page.dataTable),
    [config, page.dataTable, plottedPoints],
  );

  const constructionScene = useMemo(() => {
    if (!animState.active || isDynamicDemo) return null;
    return buildConstructionScene(
      animState.kind as 'linear' | 'quadratic' | 'simultaneous',
      pageEquations,
      config,
    );
  }, [animState.active, animState.kind, config, isDynamicDemo, pageEquations]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width <= 0 || size.height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const backingWidth = Math.max(1, Math.round(cssWidth * dpr));
    const backingHeight = Math.max(1, Math.round(cssHeight * dpr));

    if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
      canvas.width = backingWidth;
      canvas.height = backingHeight;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, backingWidth, backingHeight);

    // Desk backdrop
    ctx.fillStyle = palette.deskBg;
    ctx.fillRect(0, 0, backingWidth, backingHeight);

    // Paper sheet bounds in device pixels via mmToScreen
    const pageTopLeft = mmToScreen({ xMm: 0, yMm: 0 }, view);
    const pageBottomRight = mmToScreen({ xMm: pageWidthMm, yMm: pageHeightMm }, view);
    const pLeft = Math.round(pageTopLeft.xPx * dpr);
    const pTop = Math.round(pageTopLeft.yPx * dpr);
    const pW = Math.round((pageBottomRight.xPx - pageTopLeft.xPx) * dpr);
    const pH = Math.round((pageBottomRight.yPx - pageTopLeft.yPx) * dpr);

    // Subtle paper drop shadow + crisp sheet
    ctx.save();
    ctx.shadowColor = 'rgba(27, 42, 74, 0.16)';
    ctx.shadowBlur = 14 * dpr;
    ctx.shadowOffsetY = 4 * dpr;
    ctx.fillStyle = config.paperBg ?? palette.paperBg;
    ctx.fillRect(pLeft, pTop, pW, pH);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = palette.borderColor;
    ctx.lineWidth = Math.max(1, Math.round(dpr));
    ctx.strokeRect(pLeft + 0.5, pTop + 0.5, Math.max(1, pW - 1), Math.max(1, pH - 1));
    ctx.restore();

    // Clip grid lines to sheet bounds
    ctx.save();
    ctx.beginPath();
    ctx.rect(pLeft, pTop, pW, pH);
    ctx.clip();

    const scaleToDevPx = view.pxPerMm * view.zoom * dpr;

    const topLeftScreen = mmToScreen(
      { xMm: config.gridOffsetXmm, yMm: config.gridOffsetYmm },
      view,
    );
    const bottomRightScreen = mmToScreen(
      {
        xMm: config.gridOffsetXmm + config.gridWidthMm,
        yMm: config.gridOffsetYmm + config.gridHeightMm,
      },
      view,
    );

    const gridLeftDev = topLeftScreen.xPx * dpr;
    const gridTopDev = topLeftScreen.yPx * dpr;
    const gridRightDev = bottomRightScreen.xPx * dpr;
    const gridBottomDev = bottomRightScreen.yPx * dpr;

    const geom = computeGridGeometry(
      config.gridWidthMm,
      config.gridHeightMm,
      config.majorStepMm,
      config.middleStepMm,
      config.minorStepMm,
    );

    const minorPerMiddle = Math.round(config.middleStepMm / config.minorStepMm);
    const minorPerMajor = geom.minorPerMajorSide;
    const middlePerMajor = geom.middlePerMajorSide;

    const { minor, middle, major } = config.gridSettings;
    const minorOpacity = strongGridlines ? Math.min(1, Math.max(minor.opacity, 0.52)) : minor.opacity;
    const middleOpacity = strongGridlines ? Math.min(1, Math.max(middle.opacity, 0.72)) : middle.opacity;
    const majorOpacity = strongGridlines ? Math.min(1, Math.max(major.opacity, 0.92)) : major.opacity;
    const minorThickness = strongGridlines ? minor.thicknessMm * 1.3 : minor.thicknessMm;
    const middleThickness = strongGridlines ? middle.thicknessMm * 1.4 : middle.thicknessMm;
    const majorThickness = strongGridlines ? major.thicknessMm * 1.45 : major.thicknessMm;

    // 1. Minor lines (2 mm) — allow slightly lower zoom when strongGridlines is active for classroom projectors
    const minZoomThreshold = strongGridlines ? 0.95 : 1.3;
    const showMinorForZoom = minor.visible && minorOpacity > 0 && view.zoom * view.pxPerMm >= minZoomThreshold;
    if (showMinorForZoom) {
      const lineW = computeLineWidthDevPx(minorThickness, scaleToDevPx);
      const yStart = snapCoordForWidth(gridTopDev, lineW);
      const yEnd = snapCoordForWidth(gridBottomDev, lineW);
      const xStart = snapCoordForWidth(gridLeftDev, lineW);
      const xEnd = snapCoordForWidth(gridRightDev, lineW);

      ctx.save();
      ctx.strokeStyle = minor.color;
      ctx.globalAlpha = minorOpacity;
      ctx.lineWidth = lineW;
      ctx.beginPath();

      for (let i = 0; i <= geom.totalMinorCols; i++) {
        const isMajor = i % minorPerMajor === 0;
        const isMiddle = i % minorPerMiddle === 0;
        if ((major.visible && isMajor) || (middle.visible && isMiddle)) {
          continue;
        }
        const mmX = config.gridOffsetXmm + i * config.minorStepMm;
        const px = mmToScreen({ xMm: mmX, yMm: 0 }, view).xPx * dpr;
        if (px < -4 || px > backingWidth + 4) continue;
        const x = snapCoordForWidth(px, lineW);
        ctx.moveTo(x, yStart);
        ctx.lineTo(x, yEnd);
      }

      for (let j = 0; j <= geom.totalMinorRows; j++) {
        const isMajor = j % minorPerMajor === 0;
        const isMiddle = j % minorPerMiddle === 0;
        if ((major.visible && isMajor) || (middle.visible && isMiddle)) {
          continue;
        }
        const mmY = config.gridOffsetYmm + j * config.minorStepMm;
        const py = mmToScreen({ xMm: 0, yMm: mmY }, view).yPx * dpr;
        if (py < -4 || py > backingHeight + 4) continue;
        const y = snapCoordForWidth(py, lineW);
        ctx.moveTo(xStart, y);
        ctx.lineTo(xEnd, y);
      }

      ctx.stroke();
      ctx.restore();
    }

    // 2. Middle lines (10 mm)
    if (middle.visible && middleOpacity > 0) {
      const totalMiddleCols = Math.round(config.gridWidthMm / config.middleStepMm);
      const totalMiddleRows = Math.round(config.gridHeightMm / config.middleStepMm);
      const lineW = computeLineWidthDevPx(middleThickness, scaleToDevPx);
      const yStart = snapCoordForWidth(gridTopDev, lineW);
      const yEnd = snapCoordForWidth(gridBottomDev, lineW);
      const xStart = snapCoordForWidth(gridLeftDev, lineW);
      const xEnd = snapCoordForWidth(gridRightDev, lineW);

      ctx.save();
      ctx.strokeStyle = middle.color;
      ctx.globalAlpha = middleOpacity;
      ctx.lineWidth = lineW;
      ctx.beginPath();

      for (let i = 0; i <= totalMiddleCols; i++) {
        if (major.visible && i % middlePerMajor === 0) {
          continue;
        }
        const mmX = config.gridOffsetXmm + i * config.middleStepMm;
        const px = mmToScreen({ xMm: mmX, yMm: 0 }, view).xPx * dpr;
        const x = snapCoordForWidth(px, lineW);
        ctx.moveTo(x, yStart);
        ctx.lineTo(x, yEnd);
      }

      for (let j = 0; j <= totalMiddleRows; j++) {
        if (major.visible && j % middlePerMajor === 0) {
          continue;
        }
        const mmY = config.gridOffsetYmm + j * config.middleStepMm;
        const py = mmToScreen({ xMm: 0, yMm: mmY }, view).yPx * dpr;
        const y = snapCoordForWidth(py, lineW);
        ctx.moveTo(xStart, y);
        ctx.lineTo(xEnd, y);
      }

      ctx.stroke();
      ctx.restore();
    }

    // 3. Major lines (20 mm)
    if (major.visible && majorOpacity > 0) {
      const lineW = computeLineWidthDevPx(majorThickness, scaleToDevPx);
      const yStart = snapCoordForWidth(gridTopDev, lineW);
      const yEnd = snapCoordForWidth(gridBottomDev, lineW);
      const xStart = snapCoordForWidth(gridLeftDev, lineW);
      const xEnd = snapCoordForWidth(gridRightDev, lineW);

      ctx.save();
      ctx.strokeStyle = major.color;
      ctx.globalAlpha = majorOpacity;
      ctx.lineWidth = lineW;
      ctx.beginPath();

      for (let i = 0; i <= geom.majorCols; i++) {
        const mmX = config.gridOffsetXmm + i * config.majorStepMm;
        const px = mmToScreen({ xMm: mmX, yMm: 0 }, view).xPx * dpr;
        const x = snapCoordForWidth(px, lineW);
        ctx.moveTo(x, yStart);
        ctx.lineTo(x, yEnd);
      }

      for (let j = 0; j <= geom.majorRows; j++) {
        const mmY = config.gridOffsetYmm + j * config.majorStepMm;
        const py = mmToScreen({ xMm: 0, yMm: mmY }, view).yPx * dpr;
        const y = snapCoordForWidth(py, lineW);
        ctx.moveTo(xStart, y);
        ctx.lineTo(xEnd, y);
      }

      ctx.stroke();
      ctx.restore();
    }

    if (config.scaleHeaderText && config.scaleHeaderText.trim()) {
      const headerFontPx = Math.max(9, Math.min(24, 3.2 * scaleToDevPx));
      const hx = mmToScreen({ xMm: config.gridOffsetXmm, yMm: Math.max(5, config.gridOffsetYmm - 4) }, view);
      ctx.save();
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `600 ${headerFontPx}px "Atkinson Hyperlegible", system-ui, -apple-system, sans-serif`;
      ctx.fillText(config.scaleHeaderText.trim(), hx.xPx * dpr, hx.yPx * dpr);
      ctx.restore();
    }

    ctx.restore();
  }, [
    config,
    cssHeight,
    cssWidth,
    pageHeightMm,
    pageWidthMm,
    palette,
    size.height,
    size.width,
    strongGridlines,
    view,
    redrawEpoch,
  ]);

  const clientToClampedPageMm = (clientX: number, clientY: number) => {
    const rect = rootRef.current?.getBoundingClientRect();
    const xPx = rect ? clientX - rect.left : cssWidth * 0.5;
    const yPx = rect ? clientY - rect.top : cssHeight * 0.5;
    const raw = screenToMm({ xPx, yPx }, view);
    return {
      xMm: Math.max(0, Math.min(pageWidthMm, raw.xMm)),
      yMm: Math.max(0, Math.min(pageHeightMm, raw.yMm)),
    };
  };

  const contextTrigger = useContextMenuTrigger({
    isDrawingActive: () => isCanvasGestureActive(),
    onOpen: ({ clientX, clientY }) => {
      const pageMm = clientToClampedPageMm(clientX, clientY);
      setLastPointerPageMm('graph', { pageId: page.id, ...pageMm });
      const toleranceMm = Math.max(3, 5 / Math.max(0.4, view.zoom));
      const resolved = resolvePageContextTarget({
        page,
        pageMm,
        selectedObjectIds,
        toleranceMm,
      });
      if (resolved.nextSelectedObjectIds !== undefined) {
        setSelectedObjectIds(resolved.nextSelectedObjectIds);
      }
      if (resolved.nextSelectedPointId !== undefined) {
        setSelectedPointId(resolved.nextSelectedPointId);
      }
      setActivePageKind('graph');
      openContextMenu(resolved.target, clientX, clientY);
    },
  });

  const animSteps = animState.active ? getAnimationStepList(animState.kind) : [];
  const totalAnimSteps = animState.active ? getAnimationStepCount(animState.kind) : 0;
  const activeAnimStepMeta = animSteps[Math.min(animSteps.length - 1, animState.stepIndex)];

  return (
    <div
      ref={rootRef}
      {...contextTrigger}
      onPointerMove={(e) => {
        setLastPointerPageMm('graph', {
          pageId: page.id,
          ...clientToClampedPageMm(e.clientX, e.clientY),
        });
      }}
      className="relative h-full w-full overflow-hidden"
    >
      {/* Layer 1: Paper and Grid Canvas */}
      <canvas
        ref={canvasRef}
        aria-label={`Graph page ${page.pageNumber}: ${config.gridWidthMm} by ${config.gridHeightMm} millimetre metric grid`}
        className="block h-full w-full"
        style={{
          width: `${cssWidth}px`,
          height: `${cssHeight}px`,
        }}
      />

      {/* Layer 2: Axes, Ticks & Plotted Points SVG */}
      {size.width > 0 && size.height > 0 && (
        <GraphMathsSvgLayer
          page={page}
          previewObjects={previewObjects}
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
          onCursorGraphChange={activeTool === 'point' ? setCursorGraphPt : undefined}
        />
      )}

      {/* Layer 2b: Shapes, Maths Constructions & Text Boxes SVG */}
      {size.width > 0 && size.height > 0 && (
        <PageShapesSvgLayer
          pageId={page.id}
          panelId="graph"
          pageWidthMm={pageWidthMm}
          pageHeightMm={pageHeightMm}
          objects={previewObjects ?? page.objects}
          draftShape={draftShape}
          highlightObjectId={highlightObjectId}
          graphConfig={config}
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
        />
      )}

      {/* Layer 3 & 4: Committed Ink & Live Handwriting/Eraser Layer */}
      {size.width > 0 && size.height > 0 && (
        <PageInkLayers
          pageId={page.id}
          panelId="graph"
          pageWidthMm={pageWidthMm}
          pageHeightMm={pageHeightMm}
          objects={page.objects}
          previewObjects={previewObjects}
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
        />
      )}

      {/* Layer 5: Selection, Shape/Text/Maths Creation & Object/Marquee Eraser Overlay */}
      {size.width > 0 && size.height > 0 && (
        <PageWorkspaceOverlay
          pageId={page.id}
          panelId="graph"
          pageWidthMm={pageWidthMm}
          pageHeightMm={pageHeightMm}
          objects={page.objects}
          graphConfig={config}
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
          onPreviewObjectsChange={setPreviewObjects}
          onDraftShapeChange={setDraftShape}
          onHighlightObjectChange={setHighlightObjectId}
        />
      )}

      {/* Layer 6: Movable Virtual Geometry Instruments (Ruler, Protractor, Compass) */}
      {size.width > 0 && size.height > 0 && (
        <VirtualInstrumentsOverlay
          pageId={page.id}
          panelId="graph"
          graphConfig={config}
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
        />
      )}

      {/* Quiet on-page scale, range & out-of-bounds warning */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute left-2.5 top-2.5 z-20 flex max-w-[calc(100%-20px)] flex-col items-start gap-1.5"
      >
        <div
          className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded border px-2.5 py-1 shadow-xs ${
            presentationMode ? 'text-sm' : 'text-[11px]'
          }`}
          style={{
            backgroundColor: `${palette.surfaceBg}EB`,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveModal('scales-paper')}
            title="Change X/Y scales, axes or paper size"
            className="text-left font-bold tabular-nums hover:underline"
          >
            X: {formatScaleShort(config.scaleX)} ({formatVisibleRangePair(visibleRange.xMin, visibleRange.xMax)})
            {' · '}
            Y: {formatScaleShort(config.scaleY)} ({formatVisibleRangePair(visibleRange.yMin, visibleRange.yMax)})
          </button>

          {activeTool === 'point' && (
            <div className="flex items-center gap-2 border-l pl-2" style={{ borderColor: palette.borderColor }}>
              <button
                type="button"
                onClick={() => setPointSnapEnabled(!pointSnapEnabled)}
                aria-pressed={pointSnapEnabled}
                className="rounded border px-1.5 py-0.5 text-[11px] font-bold"
                style={
                  pointSnapEnabled
                    ? {
                        backgroundColor: palette.accent,
                        borderColor: palette.accent,
                        color: palette.accentContrast,
                      }
                    : {
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }
                }
              >
                Snap: {pointSnapEnabled ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('points')}
                className="font-bold hover:underline"
                style={{ color: palette.accent }}
              >
                Exact (x, y)…
              </button>
              {cursorGraphPt && !hideCoordinates && (
                <span className="tabular-nums" style={{ color: palette.textMuted }}>
                  ({formatCleanNumber(cursorGraphPt.x)}, {formatCleanNumber(cursorGraphPt.y)})
                </span>
              )}
            </div>
          )}

          {activeTool === 'trace' && (
            <div className="flex items-center gap-2 border-l pl-2 tabular-nums" style={{ borderColor: palette.borderColor }}>
              <span className="font-bold">
                Trace:{' '}
                {formatTraceHudRespectingPrivacy(
                  traceState.x !== null && traceState.y !== null
                    ? { x: traceState.x, y: traceState.y }
                    : null,
                  hideCoordinates,
                )}
              </span>
              {traceState.x !== null && (
                <button
                  type="button"
                  onClick={() => setTraceState({ pinned: !traceState.pinned })}
                  className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                  style={{ borderColor: palette.borderColor, backgroundColor: palette.surfaceAltBg }}
                >
                  {traceState.pinned ? 'Unpin' : 'Pin'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDataDrawerTab('analysis')}
                className="font-bold hover:underline"
                style={{ color: palette.accent }}
              >
                Analysis…
              </button>
            </div>
          )}

          {activeTool === 'gradient' && (
            <div className="flex items-center gap-2 border-l pl-2 tabular-nums" style={{ borderColor: palette.borderColor }}>
              <span className="font-bold">
                {formatGradientHudRespectingPrivacy(
                  gradientToolState.p1,
                  gradientToolState.p2,
                  hideCoordinates,
                  hideSolutions,
                )}
              </span>
              {gradientToolState.p1 && (
                <button
                  type="button"
                  onClick={clearGradientTool}
                  className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                  style={{ borderColor: palette.borderColor, backgroundColor: palette.surfaceAltBg }}
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {activeTool === 'tangent' && (() => {
            const visibleEqs = page.objects.filter(
              (o): o is EquationObject => o.kind === 'equation' && o.visible,
            );
            const targetEq =
              visibleEqs.find((e) => e.id === tangentToolState.equationId) ??
              visibleEqs.find((e) => e.id === selectedAnalysisEquationId) ??
              visibleEqs[0] ??
              null;
            const res =
              targetEq && tangentToolState.x !== null
                ? computeTangentAndNormal(
                    targetEq.expression,
                    targetEq.angleUnit,
                    tangentToolState.x,
                    config.scaleX,
                    config.scaleY,
                  )
                : null;
            return (
              <div className="flex flex-wrap items-center gap-2 border-l pl-2 tabular-nums" style={{ borderColor: palette.borderColor }}>
                {res && res.ok ? (
                  hideSolutions ? (
                    <span className="font-bold">Tangent &amp; normal drawn (solutions hidden)</span>
                  ) : (
                    <span className="font-bold">
                      Tangent: {res.tangentEquation} · Normal: {res.normalEquation}
                      {!res.scalesEqual ? ' (unequal scales — angle not 90° on paper)' : ''}
                    </span>
                  )
                ) : (
                  <span className="font-bold">
                    {targetEq ? 'Click a curve to draw tangent & normal' : 'Add an equation first'}
                  </span>
                )}
                {tangentToolState.x !== null && (
                  <button
                    type="button"
                    onClick={() => setTangentToolState({ x: null })}
                    className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                    style={{ borderColor: palette.borderColor, backgroundColor: palette.surfaceAltBg }}
                  >
                    Clear
                  </button>
                )}
              </div>
            );
          })()}

          {(hideCoordinates || hideSolutions) && (
            <span
              className="border-l pl-2 font-bold"
              style={{ borderColor: palette.borderColor, color: palette.accent }}
            >
              {hideCoordinates && hideSolutions
                ? 'Coordinates & solutions hidden'
                : hideCoordinates
                  ? 'Coordinates hidden'
                  : 'Solutions hidden'}
            </span>
          )}
        </div>

        {outOfBounds.outOfBoundsCount > 0 && outOfBounds.suggestedRange && !hideCoordinates && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-2 rounded border px-2.5 py-1 text-[11px] shadow-xs"
            style={{
              backgroundColor: `${palette.surfaceBg}F5`,
              borderColor: '#B42318',
              color: palette.textPrimary,
            }}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B42318]" aria-hidden="true" />
            <span className="font-medium tabular-nums">
              {outOfBounds.outOfBoundsCount} point{outOfBounds.outOfBoundsCount === 1 ? ' falls' : 's fall'} outside the visible grid
            </span>
            <button
              type="button"
              onClick={() => openScaleLabWithRange(outOfBounds.suggestedRange!)}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold hover:opacity-90"
              style={{
                backgroundColor: palette.accent,
                color: palette.accentContrast,
              }}
            >
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Open Scale Laboratory
            </button>
          </div>
        )}
      </div>

      {/* Ephemeral Construction / Dynamic Demo Step Overlay Card (never mutates saved data) */}
      {animState.active && (
        <aside
          aria-label="Teaching animation step"
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute bottom-2.5 left-2.5 z-20 max-w-[min(330px,calc(100%-20px))] rounded border p-2.5 shadow-sm ${
            presentationMode ? 'text-sm' : 'text-xs'
          }`}
          style={{
            backgroundColor: `${palette.surfaceBg}F2`,
            borderColor: palette.accent,
            color: palette.textPrimary,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold" style={{ color: palette.accent }}>
              {dynamicDemoSnapshot
                ? dynamicDemoSnapshot.title
                : activeAnimStepMeta?.title ?? 'Construction step'}
            </span>
            <span className="text-[11px] font-bold tabular-nums" style={{ color: palette.textMuted }}>
              {animState.stepIndex + 1}/{totalAnimSteps}
            </span>
          </div>

          <p className="mt-1 text-[11px] leading-snug" style={{ color: palette.textMuted }}>
            {dynamicDemoSnapshot
              ? hideSolutions || hideCoordinates
                ? 'Visual demonstration active.'
                : dynamicDemoSnapshot.description
              : activeAnimStepMeta?.description}
          </p>

          {/* Linear step 1+ mini table preview */}
          {constructionScene?.kind === 'linear' && animState.stepIndex === 0 && (
            <div className="mt-2 overflow-x-auto rounded border" style={{ borderColor: palette.borderColor }}>
              <table className="w-full border-collapse text-center text-[11px] tabular-nums">
                <tbody>
                  <tr style={{ backgroundColor: palette.surfaceAltBg }}>
                    <th className="border-r px-2 py-0.5 font-bold" style={{ borderColor: palette.borderColor }}>
                      x
                    </th>
                    {constructionScene.tableRows.map((row, idx) => (
                      <td key={idx} className="border-r px-1.5 py-0.5 font-bold last:border-r-0" style={{ borderColor: palette.borderColor }}>
                        {hideCoordinates ? '?' : formatCleanNumber(row.x)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th className="border-r border-t px-2 py-0.5 font-bold" style={{ borderColor: palette.borderColor }}>
                      y
                    </th>
                    {constructionScene.tableRows.map((row, idx) => (
                      <td key={idx} className="border-r border-t px-1.5 py-0.5 font-bold last:border-r-0" style={{ borderColor: palette.borderColor }}>
                        {hideSolutions || hideCoordinates ? '?' : formatCleanNumber(row.y)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Quadratic / Simultaneous summary note when unlocked */}
          {constructionScene?.kind === 'quadratic' &&
            animState.stepIndex >= 3 &&
            !constructionScene.hasRealRoots && (
              <p className="mt-1.5 text-[11px] font-bold text-[#B42318]">
                No real roots (discriminant Δ &lt; 0)
              </p>
            )}

          {constructionScene?.kind === 'simultaneous' &&
            animState.stepIndex >= 4 &&
            !hideSolutions &&
            !hideCoordinates && (
              <p className="mt-1.5 text-[11px] font-bold" style={{ color: palette.accent }}>
                {constructionScene.summary}
              </p>
            )}

          <div className="mt-2 flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={stepAnimationBack}
              disabled={animState.stepIndex <= 0}
              aria-label="Step back"
              title="Step back"
              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded border disabled:opacity-40"
              style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
            >
              <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setAnimationPlaying(!animState.playing)}
              aria-label={animState.playing ? 'Pause animation' : 'Play animation'}
              title={animState.playing ? 'Pause' : 'Play'}
              className="inline-flex min-h-[32px] items-center gap-1 rounded px-2.5 text-[11px] font-bold"
              style={{ backgroundColor: palette.accent, color: palette.accentContrast }}
            >
              {animState.playing ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Play
                </>
              )}
            </button>
            <button
              type="button"
              onClick={stepAnimationForward}
              disabled={animState.stepIndex >= totalAnimSteps - 1}
              aria-label="Step forward"
              title="Step forward"
              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded border disabled:opacity-40"
              style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={restartTeachingAnimation}
              aria-label="Restart animation"
              title="Restart"
              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded border"
              style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={stopTeachingAnimation}
              aria-label="Stop animation"
              title="Stop and restore original view"
              className="inline-flex min-h-[32px] items-center gap-1 rounded border px-2 text-[11px] font-bold"
              style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
            >
              <Square className="h-3 w-3" aria-hidden="true" />
              Stop
            </button>
          </div>
        </aside>
      )}

      {/* Quiet Equation & Data-Join Legend */}
      {(legendEquations.length > 0 || showTableJoinInLegend) && (
        <aside
          aria-label="Graph legend"
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            animState.active && cssWidth < 620 ? 'top-14 right-2.5' : 'bottom-2.5 right-2.5'
          } z-20 max-w-[min(280px,calc(100%-20px))] rounded border px-2.5 py-2 shadow-xs ${
            presentationMode ? 'text-sm' : 'text-xs'
          }`}
          style={{
            backgroundColor: `${palette.surfaceBg}EB`,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <div className="mb-1 flex items-center justify-between gap-3">
            <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
              Legend
            </span>
            <div className="flex items-center gap-2">
              {page.objects.filter((o) => o.kind === 'equation' && o.visible).length >= 2 && (
                <button
                  type="button"
                  onClick={() => setShowIntersectionsOnGraph(!showIntersectionsOnGraph)}
                  aria-pressed={showIntersectionsOnGraph}
                  className="text-[10px] font-bold hover:underline"
                  style={{ color: showIntersectionsOnGraph ? palette.accent : palette.textMuted }}
                >
                  {showIntersectionsOnGraph ? 'Intersections: On' : 'Intersections: Off'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDataDrawerTab('equations')}
                className="text-[10px] font-bold hover:underline"
                style={{ color: palette.accent }}
              >
                Edit
              </button>
            </div>
          </div>
          <ul className="space-y-1">
            {legendEquations.map((eq, eqIdx) => {
              const parsed = parseEquation(eq.expression, eq.angleUnit);
              const ineqParsed = parsed.ok && parsed.kind === 'inequality' ? parsed : null;
              const effectiveDash = ineqParsed
                ? ineqParsed.strict
                  ? equationLineDashArray('dashed', 2)
                  : undefined
                : equationLineDashArray(eq.lineStyle, 2);
              const shadeNote = ineqParsed
                ? eq.inequalityShadeMode === 'unwanted'
                  ? 'Unwanted shaded'
                  : 'Required shaded'
                : null;
              const legendPrivacy = formatLegendItemRespectingPrivacy(eq, eqIdx, hideSolutions);

              return (
                <li key={eq.id} className="flex items-start gap-2">
                  <svg width="24" height="12" className="mt-0.5 shrink-0" aria-hidden="true">
                    {ineqParsed && (
                      <rect
                        x="1"
                        y="1"
                        width="22"
                        height="9"
                        fill={eq.color}
                        fillOpacity={eq.inequalityShadeMode === 'unwanted' ? 0.14 : 0.25}
                      />
                    )}
                    <line
                      x1="1"
                      y1="5"
                      x2="23"
                      y2="5"
                      stroke={eq.color}
                      strokeWidth="2.4"
                      strokeDasharray={effectiveDash}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="min-w-0 flex-1">
                    <div className="truncate">
                      {legendPrivacy.masked ? (
                        <span className="font-bold italic" style={{ color: palette.textMuted }}>
                          {legendPrivacy.text}
                        </span>
                      ) : (
                        <>
                          {eq.label ? (
                            <span className="font-bold">
                              {eq.label}:{' '}
                            </span>
                          ) : null}
                          <KatexFormula
                            latex={equationToLatex(eq.expression)}
                            fallbackText={eq.expression}
                            className={presentationMode ? 'text-[14px]' : 'text-[12px]'}
                          />
                        </>
                      )}
                    </div>
                    {ineqParsed && shadeNote && !hideSolutions && (
                      <div className="text-[10px]" style={{ color: palette.textMuted }}>
                        {ineqParsed.strict ? 'Dashed (< / >)' : 'Solid (≤ / ≥)'} · {shadeNote}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
            {showTableJoinInLegend && page.dataTable && (
              <li className="flex items-center gap-2">
                <svg width="24" height="10" className="shrink-0" aria-hidden="true">
                  <line
                    x1="1"
                    y1="5"
                    x2="23"
                    y2="5"
                    stroke={page.dataTable.joinColor}
                    strokeWidth="2.4"
                    strokeDasharray={equationLineDashArray(page.dataTable.joinLineStyle, 2)}
                    strokeLinecap="round"
                  />
                </svg>
                <span className={`truncate font-bold ${presentationMode ? 'text-xs' : 'text-[11px]'}`}>
                  Table points ({page.dataTable.joinMode})
                </span>
              </li>
            )}
          </ul>
        </aside>
      )}

      {/* On-screen centimetre ruler */}
      <ScreenRulerOverlay page={page} palette={palette} />
    </div>
  );
}


