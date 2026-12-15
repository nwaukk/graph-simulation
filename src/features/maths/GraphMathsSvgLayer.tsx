import { useMemo, useRef, useState } from 'react';
import {
  analyseEquation,
  computeTangentAndNormal,
  computeTwoPointGradient,
  formatExactOrApprox,
  formatPointText,
} from '../../core/analysis';
import { solveSimultaneousPair } from '../../core/solver';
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
  buildInequalityShadingGeometry,
  equationLineDashArray,
  parseEquation,
  sampleEquationGeometry,
  sampleEquationSegments,
} from '../../core/equations';
import { buildTransformedEquationText } from '../../core/transformations';
import {
  computeVisibleGraphRange,
  formatCleanNumber,
  formatScaleShort,
  formatVisibleRangePair,
  generateAxisTicks,
  snapGraphPointToGrid,
  snapMmToGridline,
} from '../../core/scalesAndAxes';
import {
  buildConstructionScene,
  computeDynamicDemoSnapshot,
  formatInterceptLabelRespectingPrivacy,
  formatPointTextRespectingPrivacy,
} from '../../core/teaching';
import type { ThemePalette } from '../../core/themes';
import type {
  EquationObject,
  GraphPage,
  PageObject,
  PlottedPointObject,
} from '../../core/types';
import { usePrefersReducedMotion } from '../../core/useReducedMotion';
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
    }
  | {
      kind: 'trace';
      pointerId: number;
    }
  | {
      kind: 'gradient-p1';
      pointerId: number;
    }
  | {
      kind: 'gradient-p2';
      pointerId: number;
    }
  | {
      kind: 'tangent';
      pointerId: number;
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

  // Day 8 store selectors & actions
  const selectedAnalysisEquationId = useAppStore((s) => s.selectedAnalysisEquationId);
  const showAnalysisMarkersOnGraph = useAppStore((s) => s.showAnalysisMarkersOnGraph);
  const analysisHiddenItems = useAppStore((s) => s.analysisHiddenItems);
  const traceState = useAppStore((s) => s.traceState);
  const setTraceState = useAppStore((s) => s.setTraceState);
  const gradientToolState = useAppStore((s) => s.gradientToolState);
  const setGradientToolState = useAppStore((s) => s.setGradientToolState);
  const tangentToolState = useAppStore((s) => s.tangentToolState);
  const setTangentToolState = useAppStore((s) => s.setTangentToolState);

  // Day 9 store selectors
  const showIntersectionsOnGraph = useAppStore((s) => s.showIntersectionsOnGraph);
  const solverOverlay = useAppStore((s) => s.solverOverlay);

  // Day 10 Transformation Lab live preview
  const transformationLab = useAppStore((s) => s.transformationLab);

  // Day 12 Teaching Mode, Presentation & Ephemeral Animations
  const teaching = useAppStore((s) => s.teaching);
  const reducedMotion = usePrefersReducedMotion();
  const presentationMode = teaching.presentationMode;
  const hideCoordinates = teaching.hideCoordinates;
  const hideSolutions = teaching.hideSolutions;
  const animState = teaching.animation;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastReportedCursorRef = useRef<GraphPoint | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoverPointPreview, setHoverPointPreview] = useState<GraphPoint | null>(null);
  const [hoverGradientP2, setHoverGradientP2] = useState<GraphPoint | null>(null);
  const [hoveredTarget, setHoveredTarget] = useState<'x-axis' | 'y-axis' | 'origin' | null>(null);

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

  const parsedEquations = useMemo(
    () =>
      equations.map((eq) => ({
        eq,
        parsed: parseEquation(eq.expression, eq.angleUnit),
      })),
    [equations],
  );

  const activeAnalysisEquation = useMemo(
    () =>
      equations.find((e) => e.id === selectedAnalysisEquationId) ??
      equations[0] ??
      null,
    [equations, selectedAnalysisEquationId],
  );

  const activeAnalysis = useMemo(() => {
    if (!activeAnalysisEquation || !showAnalysisMarkersOnGraph) return null;
    return {
      equation: activeAnalysisEquation,
      result: analyseEquation(activeAnalysisEquation.expression, activeAnalysisEquation.angleUnit),
      hiddenMap: analysisHiddenItems[activeAnalysisEquation.id] ?? {},
    };
  }, [activeAnalysisEquation, analysisHiddenItems, showAnalysisMarkersOnGraph]);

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

  const isConstructionDemo =
    animState.active &&
    (animState.kind === 'linear' ||
      animState.kind === 'quadratic' ||
      animState.kind === 'simultaneous');

  const constructionScene = useMemo(() => {
    if (!isConstructionDemo) return null;
    const allEqs = sourceObjects.filter((o): o is EquationObject => o.kind === 'equation');
    return buildConstructionScene(
      animState.kind as 'linear' | 'quadratic' | 'simultaneous',
      allEqs,
      effectiveConfig,
    );
  }, [animState.kind, effectiveConfig, isConstructionDemo, sourceObjects]);

  // Day 9: Pairwise curve intersections + solver overlay points
  const intersectionHighlights = useMemo(() => {
    const pts: Array<{
      x: number;
      y: number;
      label: string;
      isOverlay: boolean;
    }> = [];

    const pushUnique = (x: number, y: number, label: string, isOverlay: boolean) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (
        x < visibleRange.xMin - 0.5 ||
        x > visibleRange.xMax + 0.5 ||
        y < visibleRange.yMin - 0.5 ||
        y > visibleRange.yMax + 0.5
      ) {
        return;
      }
      if (!pts.some((p) => Math.hypot(p.x - x, p.y - y) < 1e-4)) {
        pts.push({ x, y, label, isOverlay });
      }
    };

    if (showIntersectionsOnGraph && parsedEquations.length >= 2) {
      const intersectable = parsedEquations
        .filter(
          ({ parsed }) =>
            parsed.ok && parsed.kind !== 'inequality' && parsed.kind !== 'parametric',
        )
        .slice(0, 10);
      for (let i = 0; i < intersectable.length; i++) {
        for (let j = i + 1; j < intersectable.length; j++) {
          const res = solveSimultaneousPair(
            intersectable[i].eq.expression,
            intersectable[j].eq.expression,
            intersectable[i].eq.angleUnit,
            visibleRange,
          );
          if (!res.valid) continue;
          for (const pt of res.intersections) {
            pushUnique(pt.x, pt.y, formatPointText(pt), false);
          }
        }
      }
    }

    for (const pt of solverOverlay.points) {
      pushUnique(pt.x, pt.y, pt.label ?? formatPointText(pt), true);
    }

    return pts;
  }, [equations, showIntersectionsOnGraph, solverOverlay.points, visibleRange]);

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

  const graphToScreen = (pt: GraphPoint) =>
    mmToScreen(
      gridMmToPageMm(graphToMm(pt, coordSpace), config.gridOffsetXmm, config.gridOffsetYmm),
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

  // Snap pointer onto nearest visible curve (or preferred equationId if set)
  const findNearestCurveSample = (
    rawGraph: GraphPoint,
    screenPt: { xPx: number; yPx: number },
    preferredEqId: string | null,
    maxDistPx?: number,
  ): { equationId: string; x: number; y: number; distPx: number } | null => {
    const candidates = preferredEqId
      ? parsedEquations.filter((item) => item.eq.id === preferredEqId)
      : parsedEquations;
    const pool = candidates.length > 0 ? candidates : parsedEquations;
    if (pool.length === 0) return null;

    let best: { equationId: string; x: number; y: number; distPx: number } | null = null;
    for (const { eq, parsed } of pool) {
      if (!parsed.ok) continue;
      if (parsed.kind === 'vertical-x') {
        const s = graphToScreen({ x: parsed.xConstant, y: rawGraph.y });
        const d = Math.abs(s.xPx - screenPt.xPx);
        if (maxDistPx === undefined || d <= maxDistPx) {
          if (!best || d < best.distPx) {
            best = {
              equationId: eq.id,
              x: parsed.xConstant,
              y: Number(rawGraph.y.toFixed(3)),
              distPx: d,
            };
          }
        }
        continue;
      }

      if (parsed.kind === 'circle') {
        const both = parsed.evaluateBothY(rawGraph.x);
        if (!both) continue;
        for (const yVal of both) {
          const s = graphToScreen({ x: rawGraph.x, y: yVal });
          const d = Math.hypot(s.xPx - screenPt.xPx, s.yPx - screenPt.yPx);
          if (maxDistPx === undefined || d <= maxDistPx) {
            if (!best || d < best.distPx) {
              best = {
                equationId: eq.id,
                x: Number(rawGraph.x.toFixed(3)),
                y: Number(yVal.toFixed(4)),
                distPx: d,
              };
            }
          }
        }
        continue;
      }

      if (parsed.kind === 'parametric') {
        const steps = 160;
        for (let i = 0; i <= steps; i++) {
          const t = parsed.tMin + ((parsed.tMax - parsed.tMin) * i) / steps;
          const pt = parsed.evaluateParametric(t);
          if (!pt) continue;
          const s = graphToScreen(pt);
          const d = Math.hypot(s.xPx - screenPt.xPx, s.yPx - screenPt.yPx);
          if (maxDistPx === undefined || d <= maxDistPx) {
            if (!best || d < best.distPx) {
              best = {
                equationId: eq.id,
                x: Number(pt.x.toFixed(3)),
                y: Number(pt.y.toFixed(4)),
                distPx: d,
              };
            }
          }
        }
        continue;
      }

      const yVal = parsed.evaluateY(rawGraph.x);
      if (yVal === null || !Number.isFinite(yVal)) continue;
      const s = graphToScreen({ x: rawGraph.x, y: yVal });
      const d = Math.hypot(s.xPx - screenPt.xPx, s.yPx - screenPt.yPx);
      if (maxDistPx === undefined || d <= maxDistPx) {
        if (!best || d < best.distPx) {
          best = {
            equationId: eq.id,
            x: Number(rawGraph.x.toFixed(3)),
            y: Number(yVal.toFixed(4)),
            distPx: d,
          };
        }
      }
    }
    return best;
  };

  // Resolve a gradient tool point: plotted point -> curve near grid -> grid snap -> raw
  const resolveGradientPoint = (
    gridMm: { xMm: number; yMm: number },
    screenPt: { xPx: number; yPx: number },
    altNoSnap: boolean,
  ): GraphPoint => {
    const raw = mmToGraph(gridMm, coordSpace);

    // 1. Snap to any existing plotted point within 12 px
    for (const pt of points) {
      const s = graphToScreen({ x: pt.x, y: pt.y });
      if (Math.hypot(s.xPx - screenPt.xPx, s.yPx - screenPt.yPx) <= 12) {
        return { x: pt.x, y: pt.y };
      }
    }

    if (altNoSnap || gradientToolState.snapMode === 'free') {
      return { x: Number(raw.x.toFixed(2)), y: Number(raw.y.toFixed(2)) };
    }

    const snappedGrid = snapGraphPointToGrid(raw, effectiveConfig);

    // 2. If curve-or-grid mode and near a curve (< 16 px), snap onto the curve at the grid-snapped X (if close) or raw X
    if (gradientToolState.snapMode === 'curve-or-grid' && parsedEquations.length > 0) {
      const targetEqId = gradientToolState.equationId ?? activeAnalysisEquation?.id ?? null;
      const curveHit = findNearestCurveSample(raw, screenPt, targetEqId, 18);
      if (curveHit) {
        const entry = parsedEquations.find((e) => e.eq.id === curveHit.equationId);
        if (entry && entry.parsed.ok && entry.parsed.kind !== 'vertical-x') {
          const snappedScreenX = graphToScreen({ x: snappedGrid.x, y: raw.y }).xPx;
          if (Math.abs(snappedScreenX - screenPt.xPx) <= 9) {
            const yAtSnapped = entry.parsed.evaluateY(snappedGrid.x);
            if (yAtSnapped !== null && Number.isFinite(yAtSnapped)) {
              return { x: snappedGrid.x, y: Number(yAtSnapped.toFixed(4)) };
            }
          }
        }
        return { x: curveHit.x, y: curveHit.y };
      }
    }

    return snappedGrid;
  };

  const resolveTangentTargetEquation = (): EquationObject | null => {
    const byTangentId = equations.find((e) => e.id === tangentToolState.equationId);
    if (byTangentId) return byTangentId;
    if (activeAnalysisEquation) return activeAnalysisEquation;
    return equations[0] ?? null;
  };

  const resolveTangentX = (
    eq: EquationObject,
    rawGraph: GraphPoint,
    screenPt: { xPx: number; yPx: number },
    altNoSnap: boolean,
  ): number => {
    const parsed = parseEquation(eq.expression, eq.angleUnit);
    if (parsed.ok && parsed.kind === 'vertical-x') {
      return parsed.xConstant;
    }
    if (!altNoSnap) {
      const snappedGrid = snapGraphPointToGrid(rawGraph, effectiveConfig);
      const snappedScreenX = graphToScreen({ x: snappedGrid.x, y: rawGraph.y }).xPx;
      if (Math.abs(snappedScreenX - screenPt.xPx) <= 8) {
        return snappedGrid.x;
      }
    }
    return Number(rawGraph.x.toFixed(3));
  };

  const disablePointerLayer =
    activeTool === 'hand' || activeTool === 'pointer' || spacePanActive;

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disablePointerLayer || e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
    const coords = clientToPageAndGridMm(e.clientX, e.clientY);
    if (!coords) return;

    if (activeTool === 'point') {
      if (!isInsideGridMm(coords.gridMm)) return;
      e.stopPropagation();
      const pt = computePlotCoord(coords.gridMm, e.altKey);
      addPlottedPoint(page.id, { x: pt.x, y: pt.y });
      return;
    }

    if (activeTool === 'trace') {
      if (!isInsideGridMm(coords.gridMm)) return;
      e.stopPropagation();
      const raw = mmToGraph(coords.gridMm, coordSpace);
      const preferredId =
        equations.some((eq) => eq.id === traceState.equationId)
          ? traceState.equationId
          : activeAnalysisEquation?.id ?? null;
      const hit = findNearestCurveSample(raw, coords.screenPt, preferredId);
      if (hit) {
        setTraceState({
          equationId: hit.equationId,
          x: hit.x,
          y: hit.y,
          pinned: true,
        });
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({ kind: 'trace', pointerId: e.pointerId });
      return;
    }

    if (activeTool === 'gradient') {
      if (!isInsideGridMm(coords.gridMm)) return;
      e.stopPropagation();
      const pt = resolveGradientPoint(coords.gridMm, coords.screenPt, e.altKey);
      if (!gradientToolState.p1 || (gradientToolState.p1 && gradientToolState.p2)) {
        setGradientToolState({
          p1: pt,
          p2: null,
          visible: true,
        });
        setHoverGradientP2(pt);
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragState({ kind: 'gradient-p2', pointerId: e.pointerId });
      } else {
        setGradientToolState({
          p2: pt,
          visible: true,
        });
        setHoverGradientP2(null);
      }
      return;
    }

    if (activeTool === 'tangent') {
      if (!isInsideGridMm(coords.gridMm)) return;
      e.stopPropagation();
      const raw = mmToGraph(coords.gridMm, coordSpace);
      const preferred = resolveTangentTargetEquation();
      // If multiple visible equations exist and user clicks directly near another curve, switch to it
      const nearAny = findNearestCurveSample(raw, coords.screenPt, null, 18);
      const targetEq =
        nearAny
          ? equations.find((eq) => eq.id === nearAny.equationId) ?? preferred
          : preferred;
      if (!targetEq) return;

      const x0 = resolveTangentX(targetEq, raw, coords.screenPt, e.altKey);
      setTangentToolState({
        equationId: targetEq.id,
        x: x0,
      });
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({ kind: 'tangent', pointerId: e.pointerId });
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
      if (activeTool === 'point' && !disablePointerLayer) {
        const snappedOrRaw = computePlotCoord(coords.gridMm, e.altKey);
        const prevCursor = lastReportedCursorRef.current;
        if (!prevCursor || prevCursor.x !== snappedOrRaw.x || prevCursor.y !== snappedOrRaw.y) {
          lastReportedCursorRef.current = snappedOrRaw;
          onCursorGraphChange?.(snappedOrRaw);
        }
        setHoverPointPreview(snappedOrRaw);
      } else {
        if (lastReportedCursorRef.current !== null) {
          lastReportedCursorRef.current = null;
          onCursorGraphChange?.(null);
        }
        setHoverPointPreview(null);
      }

      if (activeTool === 'trace' && !disablePointerLayer && !dragState && !traceState.pinned) {
        const raw = mmToGraph(coords.gridMm, coordSpace);
        const preferredId =
          equations.some((eq) => eq.id === traceState.equationId)
            ? traceState.equationId
            : activeAnalysisEquation?.id ?? null;
        const hit = findNearestCurveSample(raw, coords.screenPt, preferredId);
        if (hit) {
          setTraceState({
            equationId: hit.equationId,
            x: hit.x,
            y: hit.y,
          });
        }
      }

      if (
        activeTool === 'gradient' &&
        !disablePointerLayer &&
        !dragState &&
        gradientToolState.p1 &&
        !gradientToolState.p2
      ) {
        setHoverGradientP2(resolveGradientPoint(coords.gridMm, coords.screenPt, e.altKey));
      } else if (!dragState) {
        setHoverGradientP2(null);
      }
    } else {
      if (lastReportedCursorRef.current !== null) {
        lastReportedCursorRef.current = null;
        onCursorGraphChange?.(null);
      }
      setHoverPointPreview(null);
      if (!dragState) setHoverGradientP2(null);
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
    } else if (dragState.kind === 'trace') {
      const raw = mmToGraph(coords.gridMm, coordSpace);
      const preferredId =
        equations.some((eq) => eq.id === traceState.equationId)
          ? traceState.equationId
          : activeAnalysisEquation?.id ?? null;
      const hit = findNearestCurveSample(raw, coords.screenPt, preferredId);
      if (hit) {
        setTraceState({
          equationId: hit.equationId,
          x: hit.x,
          y: hit.y,
          pinned: true,
        });
      }
    } else if (dragState.kind === 'gradient-p1') {
      const pt = resolveGradientPoint(coords.gridMm, coords.screenPt, e.altKey);
      setGradientToolState({ p1: pt, visible: true });
    } else if (dragState.kind === 'gradient-p2') {
      const pt = resolveGradientPoint(coords.gridMm, coords.screenPt, e.altKey);
      setHoverGradientP2(pt);
    } else if (dragState.kind === 'tangent') {
      const targetEq = resolveTangentTargetEquation();
      if (targetEq) {
        const raw = mmToGraph(coords.gridMm, coordSpace);
        const x0 = resolveTangentX(targetEq, raw, coords.screenPt, e.altKey);
        setTangentToolState({ equationId: targetEq.id, x: x0 });
      }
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
    } else if (dragState.kind === 'gradient-p2') {
      const coords = clientToPageAndGridMm(e.clientX, e.clientY);
      const p1 = gradientToolState.p1;
      if (coords && p1) {
        const candidate = resolveGradientPoint(coords.gridMm, coords.screenPt, e.altKey);
        const s1 = graphToScreen(p1);
        const s2 = graphToScreen(candidate);
        // If user dragged > 8 px, commit P2 right away; otherwise keep P1 waiting for 2nd click!
        if (Math.hypot(s2.xPx - s1.xPx, s2.yPx - s1.yPx) > 8) {
          setGradientToolState({ p2: candidate, visible: true });
          setHoverGradientP2(null);
        }
      }
    }

    setDragState(null);
  };

  const handleSvgPointerLeave = () => {
    setHoverPointPreview(null);
    if (lastReportedCursorRef.current !== null) {
      lastReportedCursorRef.current = null;
      onCursorGraphChange?.(null);
    }
  };

  const scaleToCssPx = view.pxPerMm * view.zoom;
  const axisLineWidthPx = Math.max(1.4, Math.min(3.2, 0.45 * scaleToCssPx)) * (presentationMode ? 1.25 : 1);
  const tickLengthPx = Math.max(4, Math.min(9, 1.4 * scaleToCssPx)) * (presentationMode ? 1.2 : 1);
  const labelFontSizePx = presentationMode ? 15 : 11.5;
  const axisNameFontSizePx = presentationMode ? 17 : 13;
  const overlayFontPx = presentationMode ? 14 : 11;
  const pointLabelFontPx = presentationMode ? 15 : 12;

  // Arrowhead sizing
  const arrowLen = Math.max(7, Math.min(12, 2.2 * scaleToCssPx)) * (presentationMode ? 1.2 : 1);
  const arrowHalfW = arrowLen * 0.42;

  // Determine smart label placement sides so numbers stay inside the grid even if axes are on an edge
  const placeXLabelsAbove =
    config.gridHeightMm - effectiveOrigin.y < 14 && effectiveOrigin.y > 20;
  const placeYLabelsRight =
    effectiveOrigin.x < 18 && config.gridWidthMm - effectiveOrigin.x > 24;

  const hoverScreen = hoverPointPreview ? graphToScreen(hoverPointPreview) : null;

  // Paper top-margin metadata readout position
  const marginHeaderPos = mmToScreen(
    {
      xMm: config.gridOffsetXmm,
      yMm: Math.max(4.5, Math.min(config.gridOffsetYmm - 6, 8)),
    },
    view,
  );
  const marginFontPx =
    Math.max(8, Math.min(13, 3.1 * scaleToCssPx)) * (presentationMode ? 1.25 : 1);

  const clipId = `sheet-clip-${page.id}`;
  const gridClipId = `grid-clip-${page.id}`;
  const animSweepClipId = `anim-sweep-clip-${page.id}`;
  const gridWidthPx = Math.max(0, gridBR.xPx - gridTL.xPx);
  const gridHeightPx = Math.max(0, gridBR.yPx - gridTL.yPx);
  const curveStrokePx =
    Math.max(1.8, Math.min(3.4, 0.55 * scaleToCssPx)) * (presentationMode ? 1.3 : 1);
  const effectiveAnimProgress = reducedMotion ? 1 : animState.progress;

  const equationRenderItems = useMemo(() => {
    const out: Array<{
      id: string;
      color: string;
      dashArray?: string;
      paths: string[];
      endpoints: Array<{ xPx: number; yPx: number; inclusive: boolean }>;
      inequalityShade?: {
        shadeMode: 'required' | 'unwanted';
        fillPaths: string[];
        evenOdd: boolean;
      };
    }> = [];

    const toScreenPt = (pt: { x: number; y: number }) =>
      mmToScreen(
        gridMmToPageMm(
          graphToMm(pt, coordSpace),
          config.gridOffsetXmm,
          config.gridOffsetYmm,
        ),
        view,
      );

    for (const { eq, parsed } of parsedEquations) {
      if (!parsed.ok) continue;
      const geom = sampleEquationGeometry(
        parsed,
        visibleRange.xMin,
        visibleRange.xMax,
        visibleRange.yMin,
        visibleRange.yMax,
        520,
      );
      const paths: string[] = [];
      for (const seg of geom.segments) {
        if (seg.length < 2) continue;
        const screenPts = seg.map(toScreenPt);
        const rawPath = buildStraightSvgPath(screenPts);
        paths.push(geom.closedLoop ? `${rawPath} Z` : rawPath);
      }

      const endpoints = geom.endpoints.map((ep) => {
        const s = toScreenPt({ x: ep.x, y: ep.y });
        return { xPx: s.xPx, yPx: s.yPx, inclusive: ep.inclusive };
      });

      let inequalityShade:
        | { shadeMode: 'required' | 'unwanted'; fillPaths: string[]; evenOdd: boolean }
        | undefined;
      let effectiveDashArray = equationLineDashArray(eq.lineStyle, curveStrokePx);

      if (parsed.kind === 'inequality') {
        // Strict inequalities (< or >) always use dashed boundary; <= and >= always use solid boundary
        effectiveDashArray = parsed.strict
          ? equationLineDashArray('dashed', curveStrokePx)
          : undefined;
        const shadeMode = eq.inequalityShadeMode ?? 'required';
        const shadeGeom = buildInequalityShadingGeometry(
          parsed,
          shadeMode,
          visibleRange.xMin,
          visibleRange.xMax,
          visibleRange.yMin,
          visibleRange.yMax,
          320,
        );
        if (shadeGeom.useEvenOddGridCutout) {
          const outer = shadeGeom.useEvenOddGridCutout.outerRect.map(toScreenPt);
          const inner = shadeGeom.useEvenOddGridCutout.innerCircle.map(toScreenPt);
          inequalityShade = {
            shadeMode,
            fillPaths: [`${buildStraightSvgPath(outer)} Z ${buildStraightSvgPath(inner)} Z`],
            evenOdd: true,
          };
        } else {
          const fillPaths = shadeGeom.polygons
            .filter((poly) => poly.length >= 3)
            .map((poly) => `${buildStraightSvgPath(poly.map(toScreenPt))} Z`);
          if (fillPaths.length > 0) {
            inequalityShade = {
              shadeMode,
              fillPaths,
              evenOdd: false,
            };
          }
        }
      }

      if (paths.length > 0 || endpoints.length > 0 || inequalityShade) {
        out.push({
          id: eq.id,
          color: eq.color,
          dashArray: effectiveDashArray,
          paths,
          endpoints,
          inequalityShade,
        });
      }
    }
    return out;
  }, [
    config.gridOffsetXmm,
    config.gridOffsetYmm,
    coordSpace,
    curveStrokePx,
    parsedEquations,
    view,
    visibleRange.xMax,
    visibleRange.xMin,
    visibleRange.yMax,
    visibleRange.yMin,
  ]);

  // Day 10: Transformation Laboratory live curves (faint original + vivid transformed)
  const transformationPreview = useMemo(() => {
    if (!transformationLab.activePreview) return null;
    const origParsed = parseEquation(
      transformationLab.baseExpression,
      transformationLab.angleUnit,
    );
    if (!origParsed.ok) return null;

    const built = buildTransformedEquationText(
      transformationLab.baseExpression,
      transformationLab.a,
      transformationLab.h,
      transformationLab.k,
      transformationLab.angleUnit,
    );
    if (!built.ok) return null;
    const transParsed = parseEquation(
      built.transformedEquation,
      transformationLab.angleUnit,
    );
    if (!transParsed.ok) return null;

    const toScreenPaths = (segs: Array<Array<{ x: number; y: number }>>) =>
      segs
        .filter((s) => s.length >= 2)
        .map((seg) =>
          buildStraightSvgPath(
            seg.map((pt) =>
              mmToScreen(
                gridMmToPageMm(
                  graphToMm(pt, coordSpace),
                  config.gridOffsetXmm,
                  config.gridOffsetYmm,
                ),
                view,
              ),
            ),
          ),
        );

    const origSegs = sampleEquationSegments(
      origParsed,
      visibleRange.xMin,
      visibleRange.xMax,
      visibleRange.yMin,
      visibleRange.yMax,
      440,
    );
    const transSegs = sampleEquationSegments(
      transParsed,
      visibleRange.xMin,
      visibleRange.xMax,
      visibleRange.yMin,
      visibleRange.yMax,
      440,
    );

    return {
      originalPaths: toScreenPaths(origSegs),
      transformedPaths: toScreenPaths(transSegs),
      symbolicForm: built.symbolicForm,
    };
  }, [
    config.gridOffsetXmm,
    config.gridOffsetYmm,
    coordSpace,
    transformationLab.a,
    transformationLab.activePreview,
    transformationLab.angleUnit,
    transformationLab.baseExpression,
    transformationLab.h,
    transformationLab.k,
    view,
    visibleRange.xMax,
    visibleRange.xMin,
    visibleRange.yMax,
    visibleRange.yMin,
  ]);

  const tableJoinPaths = useMemo(() => {
    const dt = page.dataTable;
    if (!dt || !dt.joinVisible || dt.joinMode === 'none') return [];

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

  // Compute Tangent & Normal geometry when active
  const tangentEquationObj = useMemo(
    () =>
      equations.find((e) => e.id === tangentToolState.equationId) ??
      activeAnalysisEquation ??
      equations[0] ??
      null,
    [activeAnalysisEquation, equations, tangentToolState.equationId],
  );

  const tangentGeometry = useMemo(() => {
    if (!tangentEquationObj || tangentToolState.x === null) return null;
    if (!tangentToolState.showTangent && !tangentToolState.showNormal) return null;
    const computed = computeTangentAndNormal(
      tangentEquationObj.expression,
      tangentEquationObj.angleUnit,
      tangentToolState.x,
      config.scaleX,
      config.scaleY,
    );
    if (!computed.ok) return null;

    const xSpan = Math.max(1, visibleRange.xMax - visibleRange.xMin);
    const ySpan = Math.max(1, visibleRange.yMax - visibleRange.yMin);
    const extXMin = visibleRange.xMin - xSpan * 0.5;
    const extXMax = visibleRange.xMax + xSpan * 0.5;
    const extYMin = visibleRange.yMin - ySpan * 0.5;
    const extYMax = visibleRange.yMax + ySpan * 0.5;

    const ptScreen = graphToScreen(computed.point);

    let tangentLine: { a: { xPx: number; yPx: number }; b: { xPx: number; yPx: number } } | null =
      null;
    if (tangentToolState.showTangent) {
      if (computed.tangentIsVertical || computed.tangentSlope === null) {
        tangentLine = {
          a: graphToScreen({ x: computed.point.x, y: extYMin }),
          b: graphToScreen({ x: computed.point.x, y: extYMax }),
        };
      } else {
        const m = computed.tangentSlope;
        const c = computed.point.y - m * computed.point.x;
        tangentLine = {
          a: graphToScreen({ x: extXMin, y: m * extXMin + c }),
          b: graphToScreen({ x: extXMax, y: m * extXMax + c }),
        };
      }
    }

    let normalLine: { a: { xPx: number; yPx: number }; b: { xPx: number; yPx: number } } | null =
      null;
    if (tangentToolState.showNormal) {
      if (computed.normalIsVertical || computed.normalSlope === null) {
        normalLine = {
          a: graphToScreen({ x: computed.point.x, y: extYMin }),
          b: graphToScreen({ x: computed.point.x, y: extYMax }),
        };
      } else {
        const m = computed.normalSlope;
        const c = computed.point.y - m * computed.point.x;
        normalLine = {
          a: graphToScreen({ x: extXMin, y: m * extXMin + c }),
          b: graphToScreen({ x: extXMax, y: m * extXMax + c }),
        };
      }
    }

    // Visual perpendicular square glyph ONLY when scales are equal
    let rightAnglePath: string | null = null;
    if (
      computed.scalesEqual &&
      tangentLine &&
      normalLine &&
      tangentToolState.showTangent &&
      tangentToolState.showNormal
    ) {
      const tdx = tangentLine.b.xPx - tangentLine.a.xPx;
      const tdy = tangentLine.b.yPx - tangentLine.a.yPx;
      const tLen = Math.hypot(tdx, tdy) || 1;
      const ux = (tdx / tLen) * 10;
      const uy = (tdy / tLen) * 10;

      const ndx = normalLine.b.xPx - normalLine.a.xPx;
      const ndy = normalLine.b.yPx - normalLine.a.yPx;
      const nLen = Math.hypot(ndx, ndy) || 1;
      const vx = (ndx / nLen) * 10;
      const vy = (ndy / nLen) * 10;

      rightAnglePath = `M ${(ptScreen.xPx + ux).toFixed(1)} ${(ptScreen.yPx + uy).toFixed(1)} L ${(ptScreen.xPx + ux + vx).toFixed(1)} ${(ptScreen.yPx + uy + vy).toFixed(1)} L ${(ptScreen.xPx + vx).toFixed(1)} ${(ptScreen.yPx + vy).toFixed(1)}`;
    }

    return {
      computed,
      ptScreen,
      tangentLine,
      normalLine,
      rightAnglePath,
    };
  }, [
    config.scaleX,
    config.scaleY,
    coordSpace,
    tangentEquationObj,
    tangentToolState.showNormal,
    tangentToolState.showTangent,
    tangentToolState.x,
    view,
    visibleRange.xMax,
    visibleRange.xMin,
    visibleRange.yMax,
    visibleRange.yMin,
  ]);

  // Compute Trace crosshair geometry
  const traceOverlay = useMemo(() => {
    if (traceState.x === null || traceState.y === null || !traceState.equationId) return null;
    const eq = equations.find((e) => e.id === traceState.equationId);
    if (!eq) return null;
    const pos = graphToScreen({ x: traceState.x, y: traceState.y });
    return {
      eq,
      x: traceState.x,
      y: traceState.y,
      pos,
    };
  }, [coordSpace, equations, traceState.equationId, traceState.x, traceState.y, view]);

  // Compute Gradient Triangle overlay
  const gradientOverlay = useMemo(() => {
    if (!gradientToolState.visible || !gradientToolState.p1) return null;
    const p1 = gradientToolState.p1;
    const p2 = gradientToolState.p2 ?? hoverGradientP2;
    const s1 = graphToScreen(p1);
    if (!p2) {
      return { p1, s1, p2: null, s2: null, sCorner: null, result: null };
    }
    const s2 = graphToScreen(p2);
    const corner: GraphPoint = { x: p2.x, y: p1.y };
    const sCorner = graphToScreen(corner);
    const result = computeTwoPointGradient(p1, p2);
    return { p1, s1, p2, s2, sCorner, result };
  }, [coordSpace, gradientToolState.p1, gradientToolState.p2, gradientToolState.visible, hoverGradientP2, view]);

  const isAnalysisToolCursor =
    activeTool === 'point' ||
    activeTool === 'trace' ||
    activeTool === 'gradient' ||
    activeTool === 'tangent';

  return (
    <svg
      ref={svgRef}
      width={cssWidth}
      height={cssHeight}
      className={`absolute inset-0 block h-full w-full ${
        disablePointerLayer
          ? 'pointer-events-none'
          : isAnalysisToolCursor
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
      aria-label="Cartesian axes, equations, analysis and plotted points layer"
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
        <clipPath id={animSweepClipId}>
          <rect
            x={gridTL.xPx}
            y={gridTL.yPx}
            width={Math.max(0, gridWidthPx * effectiveAnimProgress)}
            height={gridHeightPx}
          />
        </clipPath>
        {equationRenderItems
          .filter((item) => item.inequalityShade?.shadeMode === 'unwanted')
          .map((item) => (
            <pattern
              key={`hatch-${item.id}`}
              id={`unwanted-hatch-${item.id}`}
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="8" height="8" fill={item.color} fillOpacity={0.07} />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke={item.color}
                strokeOpacity={0.38}
                strokeWidth="2.2"
              />
            </pattern>
          ))}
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
            <polygon
              points={`${xAxisEnd.xPx},${originScreen.yPx} ${xAxisEnd.xPx - arrowLen},${originScreen.yPx - arrowHalfW} ${xAxisEnd.xPx - arrowLen},${originScreen.yPx + arrowHalfW}`}
              fill={hoveredTarget === 'x-axis' ? palette.accent : palette.axisColor}
            />
            <text
              x={xAxisEnd.xPx - 2}
              y={originScreen.yPx + (placeXLabelsAbove ? -arrowHalfW - 6 : arrowHalfW + (presentationMode ? 17 : 13))}
              textAnchor="end"
              fill={palette.axisColor}
              fontSize={axisNameFontSizePx}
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
            <polygon
              points={`${originScreen.xPx},${yAxisEnd.yPx} ${originScreen.xPx - arrowHalfW},${yAxisEnd.yPx + arrowLen} ${originScreen.xPx + arrowHalfW},${yAxisEnd.yPx + arrowLen}`}
              fill={hoveredTarget === 'y-axis' ? palette.accent : palette.axisColor}
            />
            <text
              x={originScreen.xPx + (placeYLabelsRight ? arrowHalfW + 7 : -arrowHalfW - 7)}
              y={yAxisEnd.yPx + (presentationMode ? 14 : 11)}
              textAnchor={placeYLabelsRight ? 'start' : 'end'}
              fill={palette.axisColor}
              fontSize={axisNameFontSizePx}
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
                  {tick.showLabel && config.showTickNumbers !== false && (
                    <text
                      x={pt.xPx}
                      y={labelY}
                      textAnchor="middle"
                      fill={palette.axisColor}
                      stroke={config.paperBg ?? palette.paperBg}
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
                  {tick.showLabel && config.showTickNumbers !== false && (
                    <text
                      x={labelX}
                      y={pt.yPx + 4}
                      textAnchor={placeYLabelsRight ? 'start' : 'end'}
                      fill={palette.axisColor}
                      stroke={config.paperBg ?? palette.paperBg}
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
            {config.showTickNumbers !== false && (
            <text
              x={originScreen.xPx + (placeYLabelsRight ? 6 : -6)}
              y={originScreen.yPx + (placeXLabelsAbove ? -6 : 14)}
              textAnchor={placeYLabelsRight ? 'start' : 'end'}
              fill={palette.axisColor}
              stroke={config.paperBg ?? palette.paperBg}
              strokeWidth={3}
              paintOrder="stroke"
              fontSize={labelFontSizePx}
              fontWeight={700}
              style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
            >
              0
            </text>
            )}

            {/* Interactive axis drag hit targets (when Pointer tool active) */}
            {activeTool === 'interact' && !spacePanActive && (
              <>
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
                    if (e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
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
                    if (e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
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
                    if (e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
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

        {/* Equation curves, inequality shading, piecewise endpoints, transformation preview & overlays */}
        <g clipPath={`url(#${gridClipId})`} style={{ pointerEvents: 'none' }}>
          {/* Inequality region shading (drawn underneath curves) */}
          {equationRenderItems.map((item) =>
            item.inequalityShade
              ? item.inequalityShade.fillPaths.map((d, pIdx) => (
                  <path
                    key={`${item.id}-shade-${pIdx}`}
                    d={d}
                    fill={
                      item.inequalityShade!.shadeMode === 'unwanted'
                        ? `url(#unwanted-hatch-${item.id})`
                        : item.color
                    }
                    fillOpacity={item.inequalityShade!.shadeMode === 'unwanted' ? 1 : 0.18}
                    fillRule={item.inequalityShade!.evenOdd ? 'evenodd' : 'nonzero'}
                    stroke="none"
                  />
                ))
              : null,
          )}

          {/* Equation & boundary curves */}
          {equationRenderItems.map((item) => (
            <g key={item.id}>
              {item.paths.map((d, segIdx) => (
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
              ))}
              {item.endpoints.map((ep, epIdx) => (
                <circle
                  key={`${item.id}-ep-${epIdx}`}
                  cx={ep.xPx}
                  cy={ep.yPx}
                  r={4.2}
                  fill={ep.inclusive ? item.color : palette.paperBg}
                  stroke={item.color}
                  strokeWidth={2}
                />
              ))}
            </g>
          ))}

          {/* Day 10: Transformation Laboratory live curves (faint original + solid transformed) */}
          {transformationPreview && (
            <g>
              {transformationPreview.originalPaths.map((d, idx) => (
                <path
                  key={`tr-orig-${idx}`}
                  d={d}
                  fill="none"
                  stroke={palette.textMuted}
                  strokeOpacity={0.5}
                  strokeWidth={curveStrokePx}
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {transformationPreview.transformedPaths.map((d, idx) => (
                <path
                  key={`tr-new-${idx}`}
                  d={d}
                  fill="none"
                  stroke={palette.accent}
                  strokeWidth={curveStrokePx + 0.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </g>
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

          {/* Day 8: Tangent & Normal lines */}
          {tangentGeometry && (
            <g>
              {tangentGeometry.tangentLine && (
                <line
                  x1={tangentGeometry.tangentLine.a.xPx}
                  y1={tangentGeometry.tangentLine.a.yPx}
                  x2={tangentGeometry.tangentLine.b.xPx}
                  y2={tangentGeometry.tangentLine.b.yPx}
                  stroke="#0072B2"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              )}
              {tangentGeometry.normalLine && (
                <line
                  x1={tangentGeometry.normalLine.a.xPx}
                  y1={tangentGeometry.normalLine.a.yPx}
                  x2={tangentGeometry.normalLine.b.xPx}
                  y2={tangentGeometry.normalLine.b.yPx}
                  stroke="#D55E00"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                />
              )}
              {tangentGeometry.rightAnglePath && (
                <path
                  d={tangentGeometry.rightAnglePath}
                  fill="none"
                  stroke={palette.axisColor}
                  strokeWidth={1.4}
                />
              )}
              <circle
                cx={tangentGeometry.ptScreen.xPx}
                cy={tangentGeometry.ptScreen.yPx}
                r={5}
                fill="#0072B2"
                stroke={palette.paperBg}
                strokeWidth={2}
              />
              {!hideCoordinates && (
                <text
                  x={tangentGeometry.ptScreen.xPx + 9}
                  y={tangentGeometry.ptScreen.yPx - 9}
                  fill="#0072B2"
                  stroke={palette.paperBg}
                  strokeWidth={3.2}
                  paintOrder="stroke"
                  fontSize={overlayFontPx}
                  fontWeight={700}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {`T ${formatPointText(tangentGeometry.computed.point)}`}
                </text>
              )}
            </g>
          )}

          {/* Day 8: Analysis feature markers (respecting individual hide/reveal & presentation privacy toggles!) */}
          {activeAnalysis && !hideSolutions && (() => {
            const { equation, result, hiddenMap } = activeAnalysis;
            const eqColor = equation.color;

            if (result.kind === 'vertical') {
              const xIntS = graphToScreen(result.xIntercept);
              const label = formatInterceptLabelRespectingPrivacy(
                'x-int',
                result.xIntercept,
                hideCoordinates,
                hideSolutions,
              );
              return !hiddenMap.xIntercept ? (
                <g>
                  <circle
                    cx={xIntS.xPx}
                    cy={xIntS.yPx}
                    r={5}
                    fill={palette.paperBg}
                    stroke={eqColor}
                    strokeWidth={2.4}
                  />
                  {label && (
                    <text
                      x={xIntS.xPx + 7}
                      y={xIntS.yPx - 7}
                      fill={eqColor}
                      stroke={palette.paperBg}
                      strokeWidth={3}
                      paintOrder="stroke"
                      fontSize={overlayFontPx}
                      fontWeight={700}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {label}
                    </text>
                  )}
                </g>
              ) : null;
            }

            if (result.kind === 'linear') {
              const yS = graphToScreen(result.yIntercept);
              const xS = result.xIntercept ? graphToScreen(result.xIntercept) : null;
              const yLbl = formatInterceptLabelRespectingPrivacy(
                'y-int',
                result.yIntercept,
                hideCoordinates,
                hideSolutions,
              );
              const xLbl = result.xIntercept
                ? formatInterceptLabelRespectingPrivacy(
                    'x-int',
                    result.xIntercept,
                    hideCoordinates,
                    hideSolutions,
                  )
                : null;
              return (
                <g>
                  {!hiddenMap.yIntercept && (
                    <>
                      <circle
                        cx={yS.xPx}
                        cy={yS.yPx}
                        r={5}
                        fill={palette.paperBg}
                        stroke={eqColor}
                        strokeWidth={2.4}
                      />
                      {yLbl && (
                        <text
                          x={yS.xPx + 7}
                          y={yS.yPx - 7}
                          fill={eqColor}
                          stroke={palette.paperBg}
                          strokeWidth={3}
                          paintOrder="stroke"
                          fontSize={overlayFontPx}
                          fontWeight={700}
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {yLbl}
                        </text>
                      )}
                    </>
                  )}
                  {!hiddenMap.xIntercept && xS && result.xIntercept && (
                    <>
                      <circle
                        cx={xS.xPx}
                        cy={xS.yPx}
                        r={5}
                        fill={palette.paperBg}
                        stroke={eqColor}
                        strokeWidth={2.4}
                      />
                      {xLbl && (
                        <text
                          x={xS.xPx + 7}
                          y={xS.yPx + 14}
                          fill={eqColor}
                          stroke={palette.paperBg}
                          strokeWidth={3}
                          paintOrder="stroke"
                          fontSize={overlayFontPx}
                          fontWeight={700}
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {xLbl}
                        </text>
                      )}
                    </>
                  )}
                </g>
              );
            }

            if (result.kind === 'quadratic') {
              const symTop = graphToScreen({ x: result.axisOfSymmetryX, y: visibleRange.yMax + 2 });
              const symBot = graphToScreen({ x: result.axisOfSymmetryX, y: visibleRange.yMin - 2 });
              const tpS = graphToScreen(result.turningPoint);
              const yIntS = graphToScreen(result.yIntercept);
              const yLbl = formatInterceptLabelRespectingPrivacy(
                'y-int',
                result.yIntercept,
                hideCoordinates,
                hideSolutions,
              );
              return (
                <g>
                  {!hiddenMap.axisOfSymmetry && (
                    <line
                      x1={symTop.xPx}
                      y1={symTop.yPx}
                      x2={symBot.xPx}
                      y2={symBot.yPx}
                      stroke={eqColor}
                      strokeOpacity={0.55}
                      strokeWidth={1.4}
                      strokeDasharray="5 4"
                    />
                  )}
                  {!hiddenMap.roots &&
                    result.roots.map((r, i) => {
                      const rs = graphToScreen({ x: r, y: 0 });
                      return (
                        <g key={`qroot-${i}`}>
                          <circle
                            cx={rs.xPx}
                            cy={rs.yPx}
                            r={5.5}
                            fill={palette.paperBg}
                            stroke={eqColor}
                            strokeWidth={2.5}
                          />
                          <circle cx={rs.xPx} cy={rs.yPx} r={2} fill={eqColor} />
                          {!hideCoordinates && (
                            <text
                              x={rs.xPx + 7}
                              y={rs.yPx + (i % 2 === 0 ? -8 : 15)}
                              fill={eqColor}
                              stroke={palette.paperBg}
                              strokeWidth={3}
                              paintOrder="stroke"
                              fontSize={overlayFontPx}
                              fontWeight={700}
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {`Root (${formatExactOrApprox(r).text}, 0)`}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  {!hiddenMap.yIntercept && (
                    <>
                      <circle
                        cx={yIntS.xPx}
                        cy={yIntS.yPx}
                        r={4.5}
                        fill={palette.paperBg}
                        stroke={eqColor}
                        strokeWidth={2.2}
                      />
                      {yLbl && (
                        <text
                          x={yIntS.xPx + 7}
                          y={yIntS.yPx - 7}
                          fill={eqColor}
                          stroke={palette.paperBg}
                          strokeWidth={3}
                          paintOrder="stroke"
                          fontSize={overlayFontPx}
                          fontWeight={700}
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {yLbl}
                        </text>
                      )}
                    </>
                  )}
                  {!hiddenMap.turningPoint && (
                    <>
                      <rect
                        x={tpS.xPx - 4.5}
                        y={tpS.yPx - 4.5}
                        width={9}
                        height={9}
                        transform={`rotate(45 ${tpS.xPx} ${tpS.yPx})`}
                        fill={eqColor}
                        stroke={palette.paperBg}
                        strokeWidth={1.8}
                      />
                      <text
                        x={tpS.xPx + 8}
                        y={tpS.yPx + (result.turningPoint.extremum === 'minimum' ? 16 : -10)}
                        fill={eqColor}
                        stroke={palette.paperBg}
                        strokeWidth={3.2}
                        paintOrder="stroke"
                        fontSize={overlayFontPx}
                        fontWeight={700}
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatPointTextRespectingPrivacy(
                          result.turningPoint,
                          hideCoordinates,
                          result.turningPoint.extremum === 'minimum' ? 'Min' : 'Max',
                        )}
                      </text>
                    </>
                  )}
                </g>
              );
            }

            if (result.kind === 'cubic') {
              const yIntS = graphToScreen(result.yIntercept);
              const infS = graphToScreen(result.inflectionPoint);
              return (
                <g>
                  {!hiddenMap.roots &&
                    result.roots.map((r, i) => {
                      const rs = graphToScreen({ x: r, y: 0 });
                      return (
                        <g key={`croot-${i}`}>
                          <circle
                            cx={rs.xPx}
                            cy={rs.yPx}
                            r={5}
                            fill={palette.paperBg}
                            stroke={eqColor}
                            strokeWidth={2.4}
                          />
                          <circle cx={rs.xPx} cy={rs.yPx} r={2} fill={eqColor} />
                          {!hideCoordinates && (
                            <text
                              x={rs.xPx + 6}
                              y={rs.yPx + (i % 2 === 0 ? -8 : 15)}
                              fill={eqColor}
                              stroke={palette.paperBg}
                              strokeWidth={3}
                              paintOrder="stroke"
                              fontSize={overlayFontPx}
                              fontWeight={700}
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {`Root ${formatExactOrApprox(r).text}`}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  {!hiddenMap.yIntercept && (
                    <>
                      <circle
                        cx={yIntS.xPx}
                        cy={yIntS.yPx}
                        r={4.5}
                        fill={palette.paperBg}
                        stroke={eqColor}
                        strokeWidth={2.2}
                      />
                      {!hideCoordinates && (
                        <text
                          x={yIntS.xPx + 7}
                          y={yIntS.yPx - 7}
                          fill={eqColor}
                          stroke={palette.paperBg}
                          strokeWidth={3}
                          paintOrder="stroke"
                          fontSize={overlayFontPx}
                          fontWeight={700}
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {`y-int ${formatPointText(result.yIntercept)}`}
                        </text>
                      )}
                    </>
                  )}
                  {!hiddenMap.stationaryPoints &&
                    result.stationaryPoints.map((sp, i) => {
                      const spS = graphToScreen(sp);
                      const tag =
                        sp.kind === 'local-maximum'
                          ? 'Max'
                          : sp.kind === 'local-minimum'
                            ? 'Min'
                            : 'Stat';
                      return (
                        <g key={`csp-${i}`}>
                          <rect
                            x={spS.xPx - 4}
                            y={spS.yPx - 4}
                            width={8}
                            height={8}
                            transform={`rotate(45 ${spS.xPx} ${spS.yPx})`}
                            fill={eqColor}
                            stroke={palette.paperBg}
                            strokeWidth={1.6}
                          />
                          <text
                            x={spS.xPx + 7}
                            y={spS.yPx + (sp.kind === 'local-maximum' ? -9 : 15)}
                            fill={eqColor}
                            stroke={palette.paperBg}
                            strokeWidth={3}
                            paintOrder="stroke"
                            fontSize={overlayFontPx}
                            fontWeight={700}
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {formatPointTextRespectingPrivacy(sp, hideCoordinates, tag)}
                          </text>
                        </g>
                      );
                    })}
                  {!hiddenMap.inflectionPoint && (
                    <>
                      <circle
                        cx={infS.xPx}
                        cy={infS.yPx}
                        r={5.5}
                        fill="none"
                        stroke="#009E73"
                        strokeWidth={2.2}
                      />
                      <text
                        x={infS.xPx - 8}
                        y={infS.yPx + 15}
                        textAnchor="end"
                        fill="#009E73"
                        stroke={palette.paperBg}
                        strokeWidth={3}
                        paintOrder="stroke"
                        fontSize={overlayFontPx}
                        fontWeight={700}
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatPointTextRespectingPrivacy(
                          result.inflectionPoint,
                          hideCoordinates,
                          'Inflection',
                        )}
                      </text>
                    </>
                  )}
                </g>
              );
            }

            return null;
          })()}

          {/* Day 8: Rise-and-Run Gradient Triangle */}
          {gradientOverlay && gradientOverlay.p2 && gradientOverlay.s2 && gradientOverlay.sCorner && gradientOverlay.result && (() => {
            const { s1, s2, sCorner, result } = gradientOverlay;
            const runLabelX = (s1.xPx + sCorner.xPx) / 2;
            const runBelow = s2.yPx <= s1.yPx;
            const runLabelY = sCorner.yPx + (runBelow ? 15 : -8);
            const riseOnRight = sCorner.xPx >= s1.xPx;
            const riseLabelX = sCorner.xPx + (riseOnRight ? 8 : -8);
            const riseLabelY = (sCorner.yPx + s2.yPx) / 2 + 4;
            const midHypX = (s1.xPx + s2.xPx) / 2;
            const midHypY = (s1.yPx + s2.yPx) / 2;
            const hasLegs =
              Math.abs(sCorner.xPx - s1.xPx) > 10 && Math.abs(s2.yPx - sCorner.yPx) > 10;
            const sqX = sCorner.xPx > s1.xPx ? -8 : 8;
            const sqY = s2.yPx < sCorner.yPx ? -8 : 8;

            return (
              <g>
                <polygon
                  points={`${s1.xPx},${s1.yPx} ${sCorner.xPx},${sCorner.yPx} ${s2.xPx},${s2.yPx}`}
                  fill="#0072B2"
                  fillOpacity={0.1}
                />
                <line
                  x1={s1.xPx}
                  y1={s1.yPx}
                  x2={sCorner.xPx}
                  y2={sCorner.yPx}
                  stroke="#0072B2"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                />
                <line
                  x1={sCorner.xPx}
                  y1={sCorner.yPx}
                  x2={s2.xPx}
                  y2={s2.yPx}
                  stroke="#D55E00"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                />
                <line
                  x1={s1.xPx}
                  y1={s1.yPx}
                  x2={s2.xPx}
                  y2={s2.yPx}
                  stroke={palette.axisColor}
                  strokeWidth={2.2}
                />
                {hasLegs && (
                  <path
                    d={`M ${sCorner.xPx + sqX} ${sCorner.yPx} L ${sCorner.xPx + sqX} ${sCorner.yPx + sqY} L ${sCorner.xPx} ${sCorner.yPx + sqY}`}
                    fill="none"
                    stroke={palette.axisColor}
                    strokeWidth={1.3}
                  />
                )}
                {!hideSolutions && (
                  <>
                    <text
                      x={runLabelX}
                      y={runLabelY}
                      textAnchor="middle"
                      fill="#0072B2"
                      stroke={palette.paperBg}
                      strokeWidth={3.2}
                      paintOrder="stroke"
                      fontSize={overlayFontPx}
                      fontWeight={700}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {`Run (Δx) = ${formatExactOrApprox(result.dx).text}`}
                    </text>
                    <text
                      x={riseLabelX}
                      y={riseLabelY}
                      textAnchor={riseOnRight ? 'start' : 'end'}
                      fill="#D55E00"
                      stroke={palette.paperBg}
                      strokeWidth={3.2}
                      paintOrder="stroke"
                      fontSize={overlayFontPx}
                      fontWeight={700}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {`Rise (Δy) = ${formatExactOrApprox(result.dy).text}`}
                    </text>
                    <text
                      x={midHypX}
                      y={midHypY - 10}
                      textAnchor="middle"
                      fill={palette.axisColor}
                      stroke={palette.paperBg}
                      strokeWidth={3.5}
                      paintOrder="stroke"
                      fontSize={overlayFontPx + 0.5}
                      fontWeight={800}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {`m = Δy/Δx = ${result.shortText}`}
                    </text>
                  </>
                )}
              </g>
            );
          })()}

          {/* Day 12: Ephemeral Dynamic Gradient Triangle Animation */}
          {dynamicDemoSnapshot?.gradientOverride && (() => {
            const gOv = dynamicDemoSnapshot.gradientOverride;
            const s1 = graphToScreen(gOv.p1);
            const s2 = graphToScreen(gOv.p2);
            const sCorner = graphToScreen({ x: gOv.p2.x, y: gOv.p1.y });
            const runEnd = {
              xPx: s1.xPx + (sCorner.xPx - s1.xPx) * gOv.runFraction,
              yPx: s1.yPx + (sCorner.yPx - s1.yPx) * gOv.runFraction,
            };
            const riseEnd = {
              xPx: sCorner.xPx + (s2.xPx - sCorner.xPx) * gOv.riseFraction,
              yPx: sCorner.yPx + (s2.yPx - sCorner.yPx) * gOv.riseFraction,
            };
            const chordEnd = {
              xPx: s1.xPx + (s2.xPx - s1.xPx) * gOv.chordFraction,
              yPx: s1.yPx + (s2.yPx - s1.yPx) * gOv.chordFraction,
            };
            const gradRes = computeTwoPointGradient(gOv.p1, gOv.p2);
            return (
              <g>
                {gOv.chordFraction > 0.05 && (
                  <polygon
                    points={`${s1.xPx},${s1.yPx} ${sCorner.xPx},${sCorner.yPx} ${s2.xPx},${s2.yPx}`}
                    fill="#0072B2"
                    fillOpacity={0.12 * gOv.chordFraction}
                  />
                )}
                {gOv.runFraction > 0 && (
                  <line
                    x1={s1.xPx}
                    y1={s1.yPx}
                    x2={runEnd.xPx}
                    y2={runEnd.yPx}
                    stroke="#0072B2"
                    strokeWidth={3}
                    strokeDasharray="6 3"
                  />
                )}
                {gOv.riseFraction > 0 && (
                  <line
                    x1={sCorner.xPx}
                    y1={sCorner.yPx}
                    x2={riseEnd.xPx}
                    y2={riseEnd.yPx}
                    stroke="#D55E00"
                    strokeWidth={3}
                    strokeDasharray="6 3"
                  />
                )}
                {gOv.chordFraction > 0 && (
                  <line
                    x1={s1.xPx}
                    y1={s1.yPx}
                    x2={chordEnd.xPx}
                    y2={chordEnd.yPx}
                    stroke={palette.axisColor}
                    strokeWidth={2.8}
                  />
                )}
                <circle cx={s1.xPx} cy={s1.yPx} r={6} fill="#0072B2" stroke={palette.paperBg} strokeWidth={2} />
                <circle cx={s2.xPx} cy={s2.yPx} r={6} fill="#D55E00" stroke={palette.paperBg} strokeWidth={2} />
                {!hideCoordinates && (
                  <>
                    <text
                      x={s1.xPx - 8}
                      y={s1.yPx - 8}
                      textAnchor="end"
                      fill="#0072B2"
                      stroke={palette.paperBg}
                      strokeWidth={3.2}
                      paintOrder="stroke"
                      fontSize={overlayFontPx}
                      fontWeight={700}
                    >
                      {`P₁ ${formatPointText(gOv.p1)}`}
                    </text>
                    <text
                      x={s2.xPx + 8}
                      y={s2.yPx - 8}
                      fill="#D55E00"
                      stroke={palette.paperBg}
                      strokeWidth={3.2}
                      paintOrder="stroke"
                      fontSize={overlayFontPx}
                      fontWeight={700}
                    >
                      {`P₂ ${formatPointText(gOv.p2)}`}
                    </text>
                  </>
                )}
                {gOv.showResult && !hideSolutions && (
                  <text
                    x={(s1.xPx + s2.xPx) / 2}
                    y={(s1.yPx + s2.yPx) / 2 - 12}
                    textAnchor="middle"
                    fill={palette.axisColor}
                    stroke={palette.paperBg}
                    strokeWidth={3.6}
                    paintOrder="stroke"
                    fontSize={overlayFontPx + 1}
                    fontWeight={800}
                  >
                    {`m = Δy/Δx = ${gradRes.shortText}`}
                  </text>
                )}
              </g>
            );
          })()}

          {/* Day 12: Ephemeral Construction Animation (Linear, Quadratic, Simultaneous) */}
          {constructionScene && (() => {
            const sIdx = animState.stepIndex;
            if (constructionScene.kind === 'linear') {
              const linePaths = constructionScene.segments
                .filter((s) => s.length >= 2)
                .map((s) => buildStraightSvgPath(s.map(graphToScreen)));
              const yIntS = graphToScreen(constructionScene.yIntercept);
              const xIntS = constructionScene.xIntercept
                ? graphToScreen(constructionScene.xIntercept)
                : null;
              const g1 = graphToScreen(constructionScene.gradientP1);
              const g2 = graphToScreen(constructionScene.gradientP2);
              const gCorner = graphToScreen({
                x: constructionScene.gradientP2.x,
                y: constructionScene.gradientP1.y,
              });
              const gradRes = computeTwoPointGradient(
                constructionScene.gradientP1,
                constructionScene.gradientP2,
              );

              return (
                <g>
                  {sIdx >= 1 &&
                    constructionScene.tableRows.map((pt, i) => {
                      const ps = graphToScreen(pt);
                      return (
                        <g key={`anim-lin-pt-${i}`} transform={`translate(${ps.xPx}, ${ps.yPx})`}>
                          <line x1={-5} y1={-5} x2={5} y2={5} stroke="#0072B2" strokeWidth={2.5} />
                          <line x1={5} y1={-5} x2={-5} y2={5} stroke="#0072B2" strokeWidth={2.5} />
                          {!hideCoordinates && (
                            <text
                              x={8}
                              y={-8}
                              fill="#0072B2"
                              stroke={palette.paperBg}
                              strokeWidth={3}
                              paintOrder="stroke"
                              fontSize={overlayFontPx}
                              fontWeight={700}
                            >
                              {formatPointText(pt)}
                            </text>
                          )}
                        </g>
                      );
                    })}

                  {sIdx >= 2 && (
                    <g clipPath={sIdx === 2 ? `url(#${animSweepClipId})` : undefined}>
                      {linePaths.map((d, i) => (
                        <path
                          key={`anim-lin-path-${i}`}
                          d={d}
                          fill="none"
                          stroke="#0072B2"
                          strokeWidth={curveStrokePx + 0.8}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  )}

                  {sIdx >= 3 && (
                    <g>
                      <circle cx={yIntS.xPx} cy={yIntS.yPx} r={6} fill={palette.paperBg} stroke="#D55E00" strokeWidth={2.6} />
                      {!hideSolutions && !hideCoordinates && (
                        <text
                          x={yIntS.xPx + 8}
                          y={yIntS.yPx - 8}
                          fill="#D55E00"
                          stroke={palette.paperBg}
                          strokeWidth={3.2}
                          paintOrder="stroke"
                          fontSize={overlayFontPx}
                          fontWeight={700}
                        >
                          {`y-int ${formatPointText(constructionScene.yIntercept)}`}
                        </text>
                      )}
                      {xIntS && constructionScene.xIntercept && (
                        <>
                          <circle cx={xIntS.xPx} cy={xIntS.yPx} r={6} fill={palette.paperBg} stroke="#D55E00" strokeWidth={2.6} />
                          {!hideSolutions && !hideCoordinates && (
                            <text
                              x={xIntS.xPx + 8}
                              y={xIntS.yPx + 15}
                              fill="#D55E00"
                              stroke={palette.paperBg}
                              strokeWidth={3.2}
                              paintOrder="stroke"
                              fontSize={overlayFontPx}
                              fontWeight={700}
                            >
                              {`x-int ${formatPointText(constructionScene.xIntercept)}`}
                            </text>
                          )}
                        </>
                      )}
                    </g>
                  )}

                  {sIdx >= 4 && (
                    <g>
                      <polygon
                        points={`${g1.xPx},${g1.yPx} ${gCorner.xPx},${gCorner.yPx} ${g2.xPx},${g2.yPx}`}
                        fill="#009E73"
                        fillOpacity={0.12}
                      />
                      <line x1={g1.xPx} y1={g1.yPx} x2={gCorner.xPx} y2={gCorner.yPx} stroke="#0072B2" strokeWidth={2.2} strokeDasharray="5 3" />
                      <line x1={gCorner.xPx} y1={gCorner.yPx} x2={g2.xPx} y2={g2.yPx} stroke="#D55E00" strokeWidth={2.2} strokeDasharray="5 3" />
                      {!hideSolutions && (
                        <text
                          x={(g1.xPx + g2.xPx) / 2}
                          y={(g1.yPx + g2.yPx) / 2 - 10}
                          textAnchor="middle"
                          fill="#009E73"
                          stroke={palette.paperBg}
                          strokeWidth={3.4}
                          paintOrder="stroke"
                          fontSize={overlayFontPx + 0.5}
                          fontWeight={800}
                        >
                          {`m = ${gradRes.shortText}`}
                        </text>
                      )}
                    </g>
                  )}
                </g>
              );
            }

            if (constructionScene.kind === 'quadratic') {
              const curvePaths = constructionScene.segments
                .filter((s) => s.length >= 2)
                .map((s) => buildStraightSvgPath(s.map(graphToScreen)));
              const tpS = graphToScreen(constructionScene.turningPoint);
              const symTop = graphToScreen({ x: constructionScene.axisOfSymmetryX, y: visibleRange.yMax + 2 });
              const symBot = graphToScreen({ x: constructionScene.axisOfSymmetryX, y: visibleRange.yMin - 2 });

              return (
                <g>
                  {sIdx >= 0 &&
                    constructionScene.points.map((pt, i) => {
                      const ps = graphToScreen(pt);
                      return (
                        <g key={`anim-quad-pt-${i}`} transform={`translate(${ps.xPx}, ${ps.yPx})`}>
                          <line x1={-4.5} y1={-4.5} x2={4.5} y2={4.5} stroke="#0072B2" strokeWidth={2.2} />
                          <line x1={4.5} y1={-4.5} x2={-4.5} y2={4.5} stroke="#0072B2" strokeWidth={2.2} />
                        </g>
                      );
                    })}

                  {sIdx >= 1 && (
                    <g clipPath={sIdx === 1 ? `url(#${animSweepClipId})` : undefined}>
                      {curvePaths.map((d, i) => (
                        <path
                          key={`anim-quad-path-${i}`}
                          d={d}
                          fill="none"
                          stroke="#0072B2"
                          strokeWidth={curveStrokePx + 0.8}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  )}

                  {sIdx >= 2 && (
                    <g>
                      <rect
                        x={tpS.xPx - 5}
                        y={tpS.yPx - 5}
                        width={10}
                        height={10}
                        transform={`rotate(45 ${tpS.xPx} ${tpS.yPx})`}
                        fill="#D55E00"
                        stroke={palette.paperBg}
                        strokeWidth={2}
                      />
                      {!hideSolutions && (
                        <text
                          x={tpS.xPx + 9}
                          y={tpS.yPx + (constructionScene.turningPoint.extremum === 'minimum' ? 18 : -10)}
                          fill="#D55E00"
                          stroke={palette.paperBg}
                          strokeWidth={3.2}
                          paintOrder="stroke"
                          fontSize={overlayFontPx}
                          fontWeight={800}
                        >
                          {formatPointTextRespectingPrivacy(
                            constructionScene.turningPoint,
                            hideCoordinates,
                            constructionScene.turningPoint.extremum === 'minimum' ? 'Min' : 'Max',
                          )}
                        </text>
                      )}
                    </g>
                  )}

                  {sIdx >= 3 &&
                    constructionScene.roots.map((r, i) => {
                      const rs = graphToScreen({ x: r, y: 0 });
                      return (
                        <g key={`anim-quad-root-${i}`}>
                          <circle cx={rs.xPx} cy={rs.yPx} r={6} fill={palette.paperBg} stroke="#009E73" strokeWidth={2.6} />
                          {!hideSolutions && !hideCoordinates && (
                            <text
                              x={rs.xPx + 7}
                              y={rs.yPx - 9}
                              fill="#009E73"
                              stroke={palette.paperBg}
                              strokeWidth={3}
                              paintOrder="stroke"
                              fontSize={overlayFontPx}
                              fontWeight={700}
                            >
                              {`Root (${formatExactOrApprox(r).text}, 0)`}
                            </text>
                          )}
                        </g>
                      );
                    })}

                  {sIdx >= 4 && (
                    <g>
                      <line
                        x1={symTop.xPx}
                        y1={symTop.yPx}
                        x2={symBot.xPx}
                        y2={symBot.yPx}
                        stroke="#CC79A7"
                        strokeWidth={2}
                        strokeDasharray="6 4"
                      />
                      {!hideSolutions && (
                        <text
                          x={symTop.xPx + 8}
                          y={gridTL.yPx + 22}
                          fill="#CC79A7"
                          stroke={palette.paperBg}
                          strokeWidth={3}
                          paintOrder="stroke"
                          fontSize={overlayFontPx}
                          fontWeight={700}
                        >
                          {`x = ${formatExactOrApprox(constructionScene.axisOfSymmetryX).text}`}
                        </text>
                      )}
                    </g>
                  )}
                </g>
              );
            }

            // Simultaneous construction
            const paths1 = constructionScene.segments1
              .filter((s) => s.length >= 2)
              .map((s) => buildStraightSvgPath(s.map(graphToScreen)));
            const paths2 = constructionScene.segments2
              .filter((s) => s.length >= 2)
              .map((s) => buildStraightSvgPath(s.map(graphToScreen)));
            return (
              <g>
                {sIdx >= 0 && (
                  <g clipPath={sIdx === 0 ? `url(#${animSweepClipId})` : undefined}>
                    {paths1.map((d, i) => (
                      <path
                        key={`anim-sim-1-${i}`}
                        d={d}
                        fill="none"
                        stroke="#0072B2"
                        strokeWidth={curveStrokePx + 0.8}
                        strokeLinecap="round"
                      />
                    ))}
                  </g>
                )}
                {sIdx >= 1 && (
                  <g clipPath={sIdx === 1 ? `url(#${animSweepClipId})` : undefined}>
                    {paths2.map((d, i) => (
                      <path
                        key={`anim-sim-2-${i}`}
                        d={d}
                        fill="none"
                        stroke="#009E73"
                        strokeWidth={curveStrokePx + 0.8}
                        strokeLinecap="round"
                      />
                    ))}
                  </g>
                )}
                {sIdx >= 2 &&
                  constructionScene.intersections.map((ix, i) => {
                    const pScr = graphToScreen(ix);
                    const xAx = graphToScreen({ x: ix.x, y: 0 });
                    const yAx = graphToScreen({ x: 0, y: ix.y });
                    return (
                      <g key={`anim-sim-ix-${i}`}>
                        {sIdx >= 3 && (
                          <>
                            <line x1={pScr.xPx} y1={pScr.yPx} x2={xAx.xPx} y2={xAx.yPx} stroke="#D55E00" strokeWidth={2} strokeDasharray="4 3" />
                            <line x1={pScr.xPx} y1={pScr.yPx} x2={yAx.xPx} y2={yAx.yPx} stroke="#D55E00" strokeWidth={2} strokeDasharray="4 3" />
                          </>
                        )}
                        <circle cx={pScr.xPx} cy={pScr.yPx} r={9} fill="#D55E0022" stroke="#D55E00" strokeWidth={1.8} />
                        <rect
                          x={pScr.xPx - 4.5}
                          y={pScr.yPx - 4.5}
                          width={9}
                          height={9}
                          transform={`rotate(45 ${pScr.xPx} ${pScr.yPx})`}
                          fill="#D55E00"
                          stroke={palette.paperBg}
                          strokeWidth={1.8}
                        />
                        {sIdx >= 4 && !hideSolutions && !hideCoordinates && (
                          <text
                            x={pScr.xPx + 12}
                            y={pScr.yPx - 10}
                            fill="#D55E00"
                            stroke={palette.paperBg}
                            strokeWidth={3.6}
                            paintOrder="stroke"
                            fontSize={overlayFontPx + 1}
                            fontWeight={800}
                          >
                            {`Solution ${formatPointText(ix)}`}
                          </text>
                        )}
                      </g>
                    );
                  })}
              </g>
            );
          })()}

          {/* Day 8: Trace Crosshair */}
          {traceOverlay && (
            <g>
              <line
                x1={gridTL.xPx}
                y1={traceOverlay.pos.yPx}
                x2={gridBR.xPx}
                y2={traceOverlay.pos.yPx}
                stroke={traceOverlay.eq.color}
                strokeOpacity={0.65}
                strokeWidth={1.2}
                strokeDasharray="4 3"
              />
              <line
                x1={traceOverlay.pos.xPx}
                y1={gridTL.yPx}
                x2={traceOverlay.pos.xPx}
                y2={gridBR.yPx}
                stroke={traceOverlay.eq.color}
                strokeOpacity={0.65}
                strokeWidth={1.2}
                strokeDasharray="4 3"
              />
              <circle
                cx={traceOverlay.pos.xPx}
                cy={traceOverlay.pos.yPx}
                r={5.5}
                fill={traceOverlay.eq.color}
                stroke={palette.paperBg}
                strokeWidth={2}
              />
              {!hideCoordinates && (
                <text
                  x={traceOverlay.pos.xPx + (traceOverlay.pos.xPx > gridBR.xPx - 115 ? -10 : 10)}
                  y={traceOverlay.pos.yPx + (traceOverlay.pos.yPx < gridTL.yPx + 24 ? 18 : -10)}
                  textAnchor={traceOverlay.pos.xPx > gridBR.xPx - 115 ? 'end' : 'start'}
                  fill={traceOverlay.eq.color}
                  stroke={palette.paperBg}
                  strokeWidth={3.5}
                  paintOrder="stroke"
                  fontSize={overlayFontPx + 1}
                  fontWeight={800}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatPointText({ x: traceOverlay.x, y: traceOverlay.y })}
                </text>
              )}
            </g>
          )}
          {/* Day 9: Horizontal y = targetY solver guide + Intersection highlights with dotted projections */}
          {solverOverlay.horizontalTargetY !== null &&
            solverOverlay.horizontalTargetY >= visibleRange.yMin - 0.5 &&
            solverOverlay.horizontalTargetY <= visibleRange.yMax + 0.5 && (() => {
              const yLeft = graphToScreen({
                x: visibleRange.xMin,
                y: solverOverlay.horizontalTargetY,
              });
              const yRight = graphToScreen({
                x: visibleRange.xMax,
                y: solverOverlay.horizontalTargetY,
              });
              return (
                <g>
                  <line
                    x1={yLeft.xPx}
                    y1={yLeft.yPx}
                    x2={yRight.xPx}
                    y2={yRight.yPx}
                    stroke="#0072B2"
                    strokeOpacity={0.78}
                    strokeWidth={1.7}
                    strokeDasharray="6 4"
                  />
                  {!hideSolutions && (
                    <text
                      x={gridTL.xPx + 8}
                      y={yLeft.yPx - 6}
                      fill="#0072B2"
                      stroke={palette.paperBg}
                      strokeWidth={3.2}
                      paintOrder="stroke"
                      fontSize={overlayFontPx}
                      fontWeight={700}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {`y = ${formatExactOrApprox(solverOverlay.horizontalTargetY).text}`}
                    </text>
                  )}
                </g>
              );
            })()}

          {intersectionHighlights.map((item, idx) => {
            const pScr = graphToScreen({ x: item.x, y: item.y });
            const xAxisProj = graphToScreen({ x: item.x, y: 0 });
            const yAxisProj = graphToScreen({ x: 0, y: item.y });
            const color = item.isOverlay ? '#0072B2' : '#D55E00';
            const placeLeft = pScr.xPx > gridBR.xPx - 115;
            const placeBelow = pScr.yPx < gridTL.yPx + 28;
            return (
              <g key={`ix-${idx}`}>
                {Math.abs(item.y) > 1e-6 && (
                  <>
                    <line
                      x1={pScr.xPx}
                      y1={pScr.yPx}
                      x2={xAxisProj.xPx}
                      y2={xAxisProj.yPx}
                      stroke={color}
                      strokeOpacity={0.78}
                      strokeWidth={1.6}
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={xAxisProj.xPx}
                      cy={xAxisProj.yPx}
                      r={2.8}
                      fill={color}
                      stroke={palette.paperBg}
                      strokeWidth={1}
                    />
                  </>
                )}

                {Math.abs(item.x) > 1e-6 && (
                  <>
                    <line
                      x1={pScr.xPx}
                      y1={pScr.yPx}
                      x2={yAxisProj.xPx}
                      y2={yAxisProj.yPx}
                      stroke={color}
                      strokeOpacity={0.78}
                      strokeWidth={1.6}
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={yAxisProj.xPx}
                      cy={yAxisProj.yPx}
                      r={2.8}
                      fill={color}
                      stroke={palette.paperBg}
                      strokeWidth={1}
                    />
                  </>
                )}

                <circle
                  cx={pScr.xPx}
                  cy={pScr.yPx}
                  r={8.5}
                  fill={`${color}22`}
                  stroke={color}
                  strokeWidth={1.5}
                />
                <rect
                  x={pScr.xPx - 4}
                  y={pScr.yPx - 4}
                  width={8}
                  height={8}
                  transform={`rotate(45 ${pScr.xPx} ${pScr.yPx})`}
                  fill={color}
                  stroke={palette.paperBg}
                  strokeWidth={1.8}
                />
                {!hideSolutions && !hideCoordinates && (
                  <text
                    x={pScr.xPx + (placeLeft ? -11 : 11)}
                    y={pScr.yPx + (placeBelow ? 18 : -10)}
                    textAnchor={placeLeft ? 'end' : 'start'}
                    fill={color}
                    stroke={palette.paperBg}
                    strokeWidth={3.6}
                    paintOrder="stroke"
                    fontSize={overlayFontPx + 1}
                    fontWeight={800}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {item.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* Interactive Gradient Triangle draggable P1 / P2 handles */}
        {gradientOverlay && (
          <g>
            <g
              transform={`translate(${gradientOverlay.s1.xPx}, ${gradientOverlay.s1.yPx})`}
              className={!disablePointerLayer ? 'cursor-grab active:cursor-grabbing' : ''}
              onPointerDown={(e) => {
                if (disablePointerLayer || e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
                if (activeTool !== 'gradient' && activeTool !== 'interact') return;
                e.stopPropagation();
                svgRef.current?.setPointerCapture(e.pointerId);
                setDragState({ kind: 'gradient-p1', pointerId: e.pointerId });
              }}
            >
              <circle cx={0} cy={0} r={12} fill="transparent" />
              <circle
                cx={0}
                cy={0}
                r={5.5}
                fill="#0072B2"
                stroke={palette.paperBg}
                strokeWidth={2}
              />
              <text
                x={-8}
                y={-8}
                textAnchor="end"
                fill="#0072B2"
                stroke={palette.paperBg}
                strokeWidth={3}
                paintOrder="stroke"
                fontSize={overlayFontPx}
                fontWeight={700}
                style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
              >
                {hideCoordinates ? 'P₁' : `P₁ ${formatPointText(gradientOverlay.p1)}`}
              </text>
            </g>

            {gradientOverlay.p2 && gradientOverlay.s2 && (
              <g
                transform={`translate(${gradientOverlay.s2.xPx}, ${gradientOverlay.s2.yPx})`}
                className={!disablePointerLayer ? 'cursor-grab active:cursor-grabbing' : ''}
                onPointerDown={(e) => {
                  if (disablePointerLayer || e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
                  if (activeTool !== 'gradient' && activeTool !== 'interact') return;
                  e.stopPropagation();
                  svgRef.current?.setPointerCapture(e.pointerId);
                  setDragState({ kind: 'gradient-p2', pointerId: e.pointerId });
                }}
              >
                <circle cx={0} cy={0} r={12} fill="transparent" />
                <circle
                  cx={0}
                  cy={0}
                  r={5.5}
                  fill="#D55E00"
                  stroke={palette.paperBg}
                  strokeWidth={2}
                />
                <text
                  x={8}
                  y={-8}
                  fill="#D55E00"
                  stroke={palette.paperBg}
                  strokeWidth={3}
                  paintOrder="stroke"
                  fontSize={overlayFontPx}
                  fontWeight={700}
                  style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
                >
                  {hideCoordinates ? 'P₂' : `P₂ ${formatPointText(gradientOverlay.p2)}`}
                </text>
              </g>
            )}
          </g>
        )}

        {/* Plotted Points (culled to visible sheet and simplified when >200 points so 2,000 rows stay fast) */}
        <g>
          {(() => {
            const isDensePointSet = points.length > 200;
            const padX = Math.max(1, (visibleRange.xMax - visibleRange.xMin) * 0.15);
            const padY = Math.max(1, (visibleRange.yMax - visibleRange.yMin) * 0.15);
            return points.map((pt) => {
              const isDraggingThis =
                dragState?.kind === 'point' && dragState.pointId === pt.id;
              const drawX = isDraggingThis ? dragState.previewX : pt.x;
              const drawY = isDraggingThis ? dragState.previewY : pt.y;
              const isSelected =
                selectedPointId === pt.id ||
                selectedObjectIds.includes(pt.id) ||
                (pt.tableRowId !== undefined && selectedTableRowId === pt.tableRowId);

              if (
                !isDraggingThis &&
                !isSelected &&
                (drawX < visibleRange.xMin - padX ||
                  drawX > visibleRange.xMax + padX ||
                  drawY < visibleRange.yMin - padY ||
                  drawY > visibleRange.yMax + padY)
              ) {
                return null;
              }

              const pos = graphToScreen({ x: drawX, y: drawY });

              const textParts: string[] = [];
              if (pt.label.trim()) textParts.push(pt.label.trim());
              if (pt.showCoordinates && !hideCoordinates) {
                textParts.push(`(${formatCleanNumber(drawX)}, ${formatCleanNumber(drawY)})`);
              }
              const displayLabel = textParts.join(' ');

              if (isDensePointSet && !isSelected && !isDraggingThis) {
                return (
                  <circle
                    key={pt.id}
                    cx={pos.xPx}
                    cy={pos.yPx}
                    r={3.2}
                    fill={pt.marker === 'circle' ? palette.paperBg : pt.color}
                    stroke={pt.color}
                    strokeWidth={1.6}
                    className={
                      activeTool === 'interact' || activeTool === 'point'
                        ? 'cursor-pointer'
                        : ''
                    }
                    onPointerDown={(e) => {
                      if (disablePointerLayer || e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
                      if (activeTool !== 'interact' && activeTool !== 'point') return;
                      e.stopPropagation();
                      setSelectedPointId(pt.id);
                      setSelectedObjectIds([pt.id]);
                    }}
                  />
                );
              }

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
                    if (disablePointerLayer || e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
                    if (activeTool !== 'interact' && activeTool !== 'point') return;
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
                    if (pt.locked) return;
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
                  <circle cx={0} cy={0} r={14} fill="transparent" />

                  {isSelected && (
                    <circle
                      cx={0}
                      cy={0}
                      r={9.5}
                      fill={pt.locked ? 'rgba(180, 83, 9, 0.14)' : `${pt.color}22`}
                      stroke={pt.locked ? '#B45309' : pt.color}
                      strokeWidth={1.5}
                      strokeDasharray="3 2"
                    />
                  )}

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

                  {displayLabel && (
                    <text
                      x={8}
                      y={-8}
                      fill={pt.color}
                      stroke={palette.paperBg}
                      strokeWidth={3.2}
                      paintOrder="stroke"
                      fontSize={pointLabelFontPx}
                      fontWeight={700}
                      style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
                    >
                      {displayLabel}
                    </text>
                  )}
                </g>
              );
            });
          })()}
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
            {!hideCoordinates && (
              <text
                x={9}
                y={-9}
                fill={palette.accent}
                stroke={palette.paperBg}
                strokeWidth={3}
                paintOrder="stroke"
                fontSize={pointLabelFontPx - 0.5}
                fontWeight={700}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {`(${formatCleanNumber(hoverPointPreview.x)}, ${formatCleanNumber(hoverPointPreview.y)})`}
              </text>
            )}
          </g>
        )}
      </g>
    </svg>
  );
}
