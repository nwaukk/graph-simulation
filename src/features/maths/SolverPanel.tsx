import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  EyeOff,
  GitCompareArrows,
  Layers,
  LineChart,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { KatexFormula } from '../../components/KatexFormula';
import {
  formatExactOrApprox,
  formatPointText,
  type EquationAnalysisResult,
} from '../../core/analysis';
import { equationToLatex, normaliseEquationInput } from '../../core/equations';
import { resolveActiveGraphPage } from '../../core/notebooks';
import { computeVisibleGraphRange } from '../../core/scalesAndAxes';
import {
  compareTwoEquations,
  solveEquationInInterval,
  solveSimultaneousPair,
  solveSingleVariableEquation,
  solveThreeEquationsSystem,
  solveXFromY,
  solveYFromX,
  type SimultaneousMethod,
} from '../../core/solver';
import { resolveThemePalette, type ThemePalette } from '../../core/themes';
import type { AngleUnit, EquationObject, GraphPage } from '../../core/types';
import { useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import { useAppStore } from '../../state/useAppStore';

type SolverTab = 'simultaneous' | 'values' | 'equations' | 'compare';

function formatAnalysisRoots(
  res: EquationAnalysisResult,
  rawExpr: string,
  angleUnit: AngleUnit,
  visibleRange?: { xMin: number; xMax: number; yMin: number; yMax: number },
): string {
  if (res.kind === 'invalid') return res.error || 'Invalid equation';
  if (res.kind === 'vertical') return `x = ${formatExactOrApprox(res.xConstant).text}`;
  if (res.kind === 'linear') {
    return res.xIntercept ? `x = ${formatExactOrApprox(res.xIntercept.x).text}` : 'None (horizontal)';
  }
  if (res.kind === 'quadratic') {
    return res.roots.length === 0
      ? 'No real roots'
      : res.roots.map((r) => formatExactOrApprox(r).text).join(', ');
  }
  if (res.kind === 'cubic') {
    return res.roots.length === 0
      ? 'None detected'
      : res.roots.map((r) => formatExactOrApprox(r).text).join(', ');
  }
  const xAtZero = solveXFromY(rawExpr, angleUnit, 0, visibleRange);
  return xAtZero.ok && xAtZero.solutions.length > 0
    ? xAtZero.solutions.map((r) => formatExactOrApprox(r).text).join(', ')
    : 'None detected in range';
}

function formatAnalysisYIntercept(res: EquationAnalysisResult): string {
  if (res.kind === 'invalid') return '—';
  if (res.kind === 'vertical') return 'None (vertical line)';
  if (res.kind === 'linear' || res.kind === 'quadratic' || res.kind === 'cubic') {
    return formatPointText(res.yIntercept);
  }
  return res.yIntercept ? formatPointText(res.yIntercept) : 'Undefined at x = 0';
}

function formatAnalysisTurningPoints(res: EquationAnalysisResult): string {
  if (res.kind === 'invalid') return '—';
  if (res.kind === 'linear' || res.kind === 'vertical') return 'None (straight line)';
  if (res.kind === 'quadratic') {
    return `${res.turningPoint.extremum === 'minimum' ? 'Minimum' : 'Maximum'} ${formatPointText(res.turningPoint)}`;
  }
  if (res.kind === 'cubic') {
    const statText =
      res.stationaryPoints.length === 0
        ? 'No stationary points'
        : res.stationaryPoints
            .map((sp) => {
              const tag =
                sp.kind === 'local-maximum'
                  ? 'Local max'
                  : sp.kind === 'local-minimum'
                    ? 'Local min'
                    : 'Horizontal inflection';
              return `${tag} ${formatPointText(sp)}`;
            })
            .join('; ');
    return `${statText} · Inflection ${formatPointText(res.inflectionPoint)}`;
  }
  return res.note || 'Use Trace or Tangent tool for non-polynomial curves';
}

interface StepperListProps {
  steps: string[];
  revealedCount: number;
  onChangeCount: (next: number) => void;
  palette: ThemePalette;
}

function StepperWorking({ steps, revealedCount, onChangeCount, palette }: StepperListProps) {
  if (steps.length === 0) return null;
  const clampedCount = Math.max(1, Math.min(steps.length, revealedCount));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold tabular-nums" style={{ color: palette.textMuted }}>
          Step {clampedCount} of {steps.length}
        </span>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={clampedCount <= 1}
            onClick={() => onChangeCount(Math.max(1, clampedCount - 1))}
            className="inline-flex min-h-[32px] items-center gap-1 rounded border px-2 text-xs font-bold disabled:opacity-40"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </button>
          <button
            type="button"
            disabled={clampedCount >= steps.length}
            onClick={() => onChangeCount(Math.min(steps.length, clampedCount + 1))}
            className="inline-flex min-h-[32px] items-center gap-1 rounded border px-2 text-xs font-bold disabled:opacity-40"
            style={
              clampedCount < steps.length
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
            Next step
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onChangeCount(clampedCount >= steps.length ? 1 : steps.length)}
            className="inline-flex min-h-[32px] items-center rounded border px-2 text-xs font-bold"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            {clampedCount >= steps.length ? 'Restart' : 'Reveal all'}
          </button>
        </div>
      </div>

      <ol className="space-y-1.5">
        {steps.slice(0, clampedCount).map((step, idx) => (
          <li
            key={idx}
            className="flex gap-2 rounded border px-2.5 py-2 text-xs leading-relaxed"
            style={{
              backgroundColor: idx === clampedCount - 1 ? `${palette.accent}12` : palette.surfaceAltBg,
              borderColor: idx === clampedCount - 1 ? palette.accent : palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <span
              className="shrink-0 font-bold tabular-nums"
              style={{ color: idx === clampedCount - 1 ? palette.accent : palette.textMuted }}
            >
              {idx + 1}.
            </span>
            <span className="tabular-nums">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function SolverPanel() {
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const appearance = useAppStore((s) => s.appearance);
  const showIntersectionsOnGraph = useAppStore((s) => s.showIntersectionsOnGraph);
  const setShowIntersectionsOnGraph = useAppStore((s) => s.setShowIntersectionsOnGraph);
  const setSolverOverlay = useAppStore((s) => s.setSolverOverlay);
  const clearSolverOverlay = useAppStore((s) => s.clearSolverOverlay);
  const plotExpressionsFromSolver = useAppStore((s) => s.plotExpressionsFromSolver);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const openContextMenu = useAppStore((s) => s.openContextMenu);
  const hideCoordinates = useAppStore((s) => s.teaching.hideCoordinates);
  const hideSolutions = useAppStore((s) => s.teaching.hideSolutions);

  const headerContextTrigger = useContextMenuTrigger({
    onOpen: ({ clientX, clientY }) => {
      openContextMenu(
        {
          area: 'panel-header',
          panelId: 'solver',
          panelTitle: 'Solver',
        },
        clientX,
        clientY,
      );
    },
  });

  const palette = resolveThemePalette(appearance);

  const graphPage = useMemo(
    () => resolveActiveGraphPage(notebook, activeGraphPageId) ?? null,
    [activeGraphPageId, notebook],
  );
  const plottedEquations = useMemo<EquationObject[]>(
    () =>
      graphPage
        ? graphPage.objects.filter((o): o is EquationObject => o.kind === 'equation')
        : [],
    [graphPage],
  );
  const visibleRange = useMemo(
    () => (graphPage ? computeVisibleGraphRange(graphPage.config) : undefined),
    [graphPage],
  );

  const activeTab = useAppStore((s) => s.activeSolverTab);
  const setActiveTab = useAppStore((s) => s.setActiveSolverTab);
  const [angleUnit, setAngleUnit] = useState<AngleUnit>('deg');

  // Tab 1: Simultaneous state
  const [simEq1, setSimEq1] = useState<string>(() =>
    plottedEquations[0]?.expression ?? '2x + y = 8',
  );
  const [simEq2, setSimEq2] = useState<string>(() =>
    plottedEquations[1]?.expression ?? 'x + y = 5',
  );
  const [useThirdEq, setUseThirdEq] = useState<boolean>(() => plottedEquations.length >= 3);
  const [simEq3, setSimEq3] = useState<string>(() =>
    plottedEquations[2]?.expression ?? 'x - y = 1',
  );
  const [simMethod, setSimMethod] = useState<SimultaneousMethod>('elimination');
  const [revealedStepCount, setRevealedStepCount] = useState<number>(1);
  const [expandedPairIdx, setExpandedPairIdx] = useState<number | null>(0);
  const [pairStepCounts, setPairStepCounts] = useState<Record<number, number>>({
    0: 1,
    1: 1,
    2: 1,
  });

  // Tab 2: Y from X and X from Y
  const [valuesExpr, setValuesExpr] = useState<string>(() =>
    plottedEquations[0]?.expression ?? 'y = x² - 5x + 6',
  );
  const [inputXStr, setInputXStr] = useState<string>('2');
  const [showYWorking, setShowYWorking] = useState<boolean>(false);
  const [inputYStr, setInputYStr] = useState<string>('2');
  const [showXWorking, setShowXWorking] = useState<boolean>(false);
  const [highlightXFromYOnGraph, setHighlightXFromYOnGraph] = useState<boolean>(false);

  // Tab 3: Single-variable equation solver + Numerical interval solver
  const [singleEqInput, setSingleEqInput] = useState<string>('2x² + 3x - 5 = 0');
  const [showSingleWorking, setShowSingleWorking] = useState<boolean>(false);
  const [intervalEqInput, setIntervalEqInput] = useState<string>('cos(x) = x');
  const [intervalMinStr, setIntervalMinStr] = useState<string>('0');
  const [intervalMaxStr, setIntervalMaxStr] = useState<string>('2');
  const [showIntervalWorking, setShowIntervalWorking] = useState<boolean>(false);

  // Tab 4: Compare two equations
  const [cmpEq1, setCmpEq1] = useState<string>(() =>
    plottedEquations[0]?.expression ?? 'y = x² - 5x + 6',
  );
  const [cmpEq2, setCmpEq2] = useState<string>(() =>
    plottedEquations[1]?.expression ?? 'y = 2x - 4',
  );

  // Compute Tab 1 results
  const simPairResult = useMemo(
    () => solveSimultaneousPair(simEq1, simEq2, angleUnit, visibleRange),
    [angleUnit, simEq1, simEq2, visibleRange],
  );
  const simThreeResult = useMemo(
    () =>
      useThirdEq
        ? solveThreeEquationsSystem(simEq1, simEq2, simEq3, angleUnit, visibleRange)
        : null,
    [angleUnit, simEq1, simEq2, simEq3, useThirdEq, visibleRange],
  );

  // Compute Tab 2 results
  const parsedXNum = useMemo(() => {
    const t = inputXStr.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }, [inputXStr]);

  const parsedYNum = useMemo(() => {
    const t = inputYStr.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }, [inputYStr]);

  const yFromXResult = useMemo(
    () =>
      parsedXNum !== null ? solveYFromX(valuesExpr, angleUnit, parsedXNum) : null,
    [angleUnit, parsedXNum, valuesExpr],
  );

  const xFromYResult = useMemo(
    () =>
      parsedYNum !== null
        ? solveXFromY(valuesExpr, angleUnit, parsedYNum, visibleRange)
        : null,
    [angleUnit, parsedYNum, valuesExpr, visibleRange],
  );

  // Compute Tab 3 result
  const singleResult = useMemo(
    () => solveSingleVariableEquation(singleEqInput, angleUnit),
    [angleUnit, singleEqInput],
  );
  const intervalResult = useMemo(() => {
    const a = Number(intervalMinStr.trim());
    const b = Number(intervalMaxStr.trim());
    return solveEquationInInterval(
      intervalEqInput,
      angleUnit,
      Number.isFinite(a) ? a : NaN,
      Number.isFinite(b) ? b : NaN,
    );
  }, [angleUnit, intervalEqInput, intervalMaxStr, intervalMinStr]);

  // Compute Tab 4 comparison
  const comparisonResult = useMemo(
    () => compareTwoEquations(cmpEq1, cmpEq2, angleUnit, visibleRange),
    [angleUnit, cmpEq1, cmpEq2, visibleRange],
  );

  // Sync X-from-Y graph highlight overlay cleanly when toggled on
  useEffect(() => {
    if (
      activeTab === 'values' &&
      highlightXFromYOnGraph &&
      xFromYResult &&
      xFromYResult.ok &&
      parsedYNum !== null
    ) {
      setSolverOverlay({
        horizontalTargetY: parsedYNum,
        points: xFromYResult.points.map((pt) => ({
          x: pt.x,
          y: pt.y,
          label: hideCoordinates || hideSolutions ? undefined : formatPointText(pt),
        })),
      });
    } else if (!highlightXFromYOnGraph || activeTab !== 'values') {
      clearSolverOverlay();
    }
  }, [
    activeTab,
    clearSolverOverlay,
    hideCoordinates,
    hideSolutions,
    highlightXFromYOnGraph,
    parsedYNum,
    setSolverOverlay,
    xFromYResult,
  ]);

  const syncSimultaneousFromPlotted = () => {
    const visible = plottedEquations.filter((e) => e.visible);
    const pool = visible.length >= 2 ? visible : plottedEquations;
    if (pool[0]) setSimEq1(pool[0].expression);
    if (pool[1]) setSimEq2(pool[1].expression);
    if (pool[2]) {
      setUseThirdEq(true);
      setSimEq3(pool[2].expression);
    }
    setRevealedStepCount(1);
  };

  const resetStepsOnEdit = () => {
    setRevealedStepCount(1);
    setPairStepCounts({ 0: 1, 1: 1, 2: 1 });
  };

  return (
    <section
      aria-label="Mathematics solver panel"
      className="flex h-full w-full min-w-0 flex-col overflow-hidden"
      style={{ backgroundColor: palette.surfaceBg, color: palette.textPrimary }}
    >
      {/* Header matching WorkspacePanelFrame height */}
      <div
        {...headerContextTrigger}
        className="flex h-11 shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Calculator className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
          <h2 className="truncate text-xs font-bold tracking-wide" style={{ color: palette.accent }}>
            Solver &amp; Simultaneous Equations
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowIntersectionsOnGraph(!showIntersectionsOnGraph)}
            aria-pressed={showIntersectionsOnGraph}
            title="Show or hide intersection points and dotted axis projections on the graph"
            className="inline-flex min-h-[34px] items-center gap-1 rounded border px-2 text-xs font-bold whitespace-nowrap"
            style={
              showIntersectionsOnGraph
                ? {
                    backgroundColor: `${palette.accent}18`,
                    borderColor: palette.accent,
                    color: palette.accent,
                  }
                : {
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textMuted,
                  }
            }
          >
            {showIntersectionsOnGraph ? (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Intersections</span>
          </button>

          <button
            type="button"
            onClick={() => setAngleUnit((u) => (u === 'deg' ? 'rad' : 'deg'))}
            title="Switch trigonometric angle unit between degrees and radians"
            className="inline-flex min-h-[34px] items-center rounded border px-2 text-xs font-bold uppercase"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            {angleUnit}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('split')}
            title="Return to Graph + Writing split view"
            className="inline-flex min-h-[34px] items-center gap-1 rounded border px-2 text-xs font-bold whitespace-nowrap"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Writing</span>
          </button>
        </div>
      </div>

      {/* Mode tab bar */}
      <div
        role="tablist"
        aria-label="Solver modes"
        className="flex shrink-0 overflow-x-auto border-b px-2 pt-1.5"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        {(
          [
            { id: 'simultaneous', label: 'Simultaneous', icon: Layers },
            { id: 'values', label: 'Y from X / X from Y', icon: LineChart },
            { id: 'equations', label: 'Equations', icon: Calculator },
            { id: 'compare', label: 'Compare', icon: GitCompareArrows },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors"
              style={{
                borderColor: active ? palette.accent : 'transparent',
                color: active ? palette.accent : palette.textMuted,
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable workspace content */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {/* TAB 1: SIMULTANEOUS EQUATIONS */}
        {activeTab === 'simultaneous' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">
                  {useThirdEq ? 'Three Equations System' : 'Two Simultaneous Equations'}
                </h3>
                <p className="text-xs" style={{ color: palette.textMuted }}>
                  Enter lines or curves (e.g. 2x + y = 8, y = x² − 4x + 3) and reveal the steps one at a time.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {plottedEquations.length >= 2 && (
                  <button
                    type="button"
                    onClick={syncSimultaneousFromPlotted}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Use graph equations
                  </button>
                )}
                {graphPage && (
                  <button
                    type="button"
                    onClick={() =>
                      plotExpressionsFromSolver(
                        graphPage.id,
                        useThirdEq ? [simEq1, simEq2, simEq3] : [simEq1, simEq2],
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded px-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentContrast,
                    }}
                  >
                    Plot on graph
                  </button>
                )}
              </div>
            </div>

            {/* Equation inputs */}
            <div className="space-y-2.5">
              {[
                { label: 'Equation (1)', value: simEq1, setter: setSimEq1 },
                { label: 'Equation (2)', value: simEq2, setter: setSimEq2 },
                ...(useThirdEq
                  ? [{ label: 'Equation (3)', value: simEq3, setter: setSimEq3 }]
                  : []),
              ].map((item, idx) => (
                <div
                  key={item.label}
                  className="rounded border p-2.5"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`sim-eq-${idx}`}
                      className="text-xs font-bold"
                    >
                      {item.label}
                    </label>
                    {idx === 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUseThirdEq(false);
                          resetStepsOnEdit();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#B91C1C] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove 3rd equation
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-col gap-1.5 sm:flex-row sm:items-center">
                    <input
                      id={`sim-eq-${idx}`}
                      type="text"
                      value={item.value}
                      onChange={(e) => {
                        item.setter(e.target.value);
                        resetStepsOnEdit();
                      }}
                      placeholder="e.g. 2x + y = 8"
                      className="min-h-[40px] flex-1 rounded border px-2.5 py-1.5 font-mono text-sm"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    />
                    {plottedEquations.length > 0 && (
                      <select
                        aria-label={`Pick plotted equation for ${item.label}`}
                        value=""
                        onChange={(e) => {
                          if (e.target.value) {
                            item.setter(e.target.value);
                            resetStepsOnEdit();
                          }
                        }}
                        className="min-h-[40px] max-w-[170px] rounded border px-2 text-xs font-medium"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      >
                        <option value="">From graph…</option>
                        {plottedEquations.map((peq) => (
                          <option key={peq.id} value={peq.expression}>
                            {peq.label ? `${peq.label}: ${peq.expression}` : peq.expression}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  {item.value.trim() && (
                    <div className="mt-1.5 text-xs" style={{ color: palette.textMuted }}>
                      <KatexFormula
                        latex={equationToLatex(normaliseEquationInput(item.value))}
                        fallbackText={item.value}
                      />
                    </div>
                  )}
                </div>
              ))}

              {!useThirdEq && (
                <button
                  type="button"
                  onClick={() => {
                    setUseThirdEq(true);
                    resetStepsOnEdit();
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded border border-dashed px-3 text-xs font-bold hover:opacity-85"
                  style={{
                    borderColor: palette.borderColor,
                    color: palette.accent,
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add 3rd equation (check common point vs pairwise intersections)
                </button>
              )}

              {/* Quick preset buttons for classroom examples */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold" style={{ color: palette.textMuted }}>
                  Examples:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSimEq1('2x + y = 8');
                    setSimEq2('x + y = 5');
                    setUseThirdEq(false);
                    resetStepsOnEdit();
                  }}
                  className="rounded border px-2 py-1 font-bold hover:opacity-85"
                  style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
                >
                  2x+y=8 &amp; x+y=5
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSimEq1('2x + y = 8');
                    setSimEq2('x + y = 5');
                    setSimEq3('x - y = 1');
                    setUseThirdEq(true);
                    resetStepsOnEdit();
                  }}
                  className="rounded border px-2 py-1 font-bold hover:opacity-85"
                  style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
                >
                  3 lines (common point)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSimEq1('y = 2x + 1');
                    setSimEq2('y = 2x - 3');
                    setUseThirdEq(false);
                    resetStepsOnEdit();
                  }}
                  className="rounded border px-2 py-1 font-bold hover:opacity-85"
                  style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
                >
                  Parallel lines
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSimEq1('x + y = 5');
                    setSimEq2('2x + 2y = 10');
                    setUseThirdEq(false);
                    resetStepsOnEdit();
                  }}
                  className="rounded border px-2 py-1 font-bold hover:opacity-85"
                  style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
                >
                  Coincident lines
                </button>
              </div>
            </div>

            {/* Results: 2 equations */}
            {!useThirdEq && (
              <div
                className="space-y-3 rounded border p-3"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                }}
              >
                {!simPairResult.valid ? (
                  <p className="text-xs font-bold text-[#B91C1C]">{simPairResult.error}</p>
                ) : (
                  <>
                    <div
                      className="rounded border px-3 py-2"
                      style={{
                        backgroundColor:
                          hideSolutions
                            ? palette.surfaceAltBg
                            : simPairResult.kind === 'parallel' || simPairResult.kind === 'none'
                              ? '#FEF2F2'
                              : simPairResult.kind === 'coincident'
                                ? '#EFF6FF'
                                : `${palette.accent}12`,
                        borderColor:
                          hideSolutions
                            ? palette.borderColor
                            : simPairResult.kind === 'parallel' || simPairResult.kind === 'none'
                              ? '#FCA5A5'
                              : palette.accent,
                      }}
                    >
                      <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                        Solution
                      </div>
                      {hideSolutions ? (
                        <div className="mt-0.5 text-sm italic" style={{ color: palette.textMuted }}>
                          Solution hidden while Solutions are hidden
                        </div>
                      ) : (
                        <>
                          <div className="mt-0.5 text-sm font-bold tabular-nums">
                            {hideCoordinates && simPairResult.intersections.length > 0
                              ? 'Intersection exists (coordinates hidden)'
                              : simPairResult.summary}
                          </div>
                          {simPairResult.intersections.length > 0 && !hideCoordinates && (
                            <div className="mt-1 flex flex-wrap gap-3 text-xs font-bold tabular-nums" style={{ color: palette.accent }}>
                              {simPairResult.intersections.map((pt, i) => (
                                <span key={i}>
                                  x = {formatExactOrApprox(pt.x).text}, y = {formatExactOrApprox(pt.y).text}
                                </span>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Method tabs */}
                    <div>
                      <div className="mb-2 flex flex-wrap items-center gap-1">
                        {(
                          [
                            { id: 'graphical', label: 'Graphical' },
                            { id: 'substitution', label: 'Substitution' },
                            { id: 'elimination', label: 'Elimination' },
                          ] as const
                        ).map((m) => {
                          const active = simMethod === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setSimMethod(m.id);
                                setRevealedStepCount(1);
                              }}
                              className="min-h-[36px] rounded border px-3 text-xs font-bold"
                              style={
                                active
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
                              {m.label}
                            </button>
                          );
                        })}
                      </div>

                      {hideSolutions ? (
                        <p className="rounded border p-2.5 text-xs italic" style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor, color: palette.textMuted }}>
                          Step-by-step working hidden while Solutions are hidden.
                        </p>
                      ) : (
                        <StepperWorking
                          steps={simPairResult.methods[simMethod]}
                          revealedCount={revealedStepCount}
                          onChangeCount={setRevealedStepCount}
                          palette={palette}
                        />
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Results: 3 equations */}
            {useThirdEq && simThreeResult && (
              <div
                className="space-y-3 rounded border p-3"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                }}
              >
                {!simThreeResult.valid ? (
                  <p className="text-xs font-bold text-[#B91C1C]">{simThreeResult.error}</p>
                ) : hideSolutions ? (
                  <p className="text-xs italic" style={{ color: palette.textMuted }}>
                    Three-equation solutions and pairwise steps hidden while Solutions are hidden.
                  </p>
                ) : (
                  <>
                    <div
                      className="rounded border px-3 py-2"
                      style={{
                        backgroundColor:
                          simThreeResult.kind === 'common-point'
                            ? `${palette.accent}12`
                            : '#FEF3C7',
                        borderColor:
                          simThreeResult.kind === 'common-point' ? palette.accent : '#D97706',
                      }}
                    >
                      <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                        Three-Equation Result
                      </div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-[#111827]">
                        {hideCoordinates ? 'Result calculated (coordinates hidden)' : simThreeResult.summary}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                        Pairwise Intersections
                      </h4>
                      {simThreeResult.pairwise.map((pair, idx) => {
                        const pairSolve = solveSimultaneousPair(
                          pair.eqA,
                          pair.eqB,
                          angleUnit,
                          visibleRange,
                        );
                        const isOpen = expandedPairIdx === idx;
                        return (
                          <div
                            key={pair.pairLabel}
                            className="rounded border p-2.5"
                            style={{
                              backgroundColor: palette.surfaceAltBg,
                              borderColor: palette.borderColor,
                            }}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold">{pair.pairLabel}</div>
                                <div className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
                                  {hideCoordinates ? 'Coordinates hidden' : pair.summary}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPairIdx((prev) => (prev === idx ? null : idx))
                                }
                                className="min-h-[32px] rounded border px-2 text-xs font-bold"
                                style={{
                                  backgroundColor: palette.surfaceBg,
                                  borderColor: palette.borderColor,
                                }}
                              >
                                {isOpen ? 'Hide steps' : 'Show steps'}
                              </button>
                            </div>

                            {isOpen && pairSolve.valid && (
                              <div className="mt-2.5 border-t pt-2.5" style={{ borderColor: palette.borderColor }}>
                                <div className="mb-2 flex flex-wrap gap-1">
                                  {(['graphical', 'substitution', 'elimination'] as SimultaneousMethod[]).map(
                                    (m) => (
                                      <button
                                        key={m}
                                        type="button"
                                        onClick={() => {
                                          setSimMethod(m);
                                          setPairStepCounts((c) => ({ ...c, [idx]: 1 }));
                                        }}
                                        className="rounded border px-2 py-1 text-[11px] font-bold capitalize"
                                        style={
                                          simMethod === m
                                            ? {
                                                backgroundColor: palette.accent,
                                                borderColor: palette.accent,
                                                color: palette.accentContrast,
                                              }
                                            : {
                                                backgroundColor: palette.surfaceBg,
                                                borderColor: palette.borderColor,
                                              }
                                        }
                                      >
                                        {m}
                                      </button>
                                    ),
                                  )}
                                </div>
                                <StepperWorking
                                  steps={pairSolve.methods[simMethod]}
                                  revealedCount={pairStepCounts[idx] ?? 1}
                                  onChangeCount={(next) =>
                                    setPairStepCounts((c) => ({ ...c, [idx]: next }))
                                  }
                                  palette={palette}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Y FROM X & X FROM Y */}
        {activeTab === 'values' && (
          <div className="space-y-4">
            <div
              className="rounded border p-3"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="values-eq-input" className="text-xs font-bold">
                  Equation
                </label>
                {graphPage && (
                  <button
                    type="button"
                    onClick={() => plotExpressionsFromSolver(graphPage.id, [valuesExpr])}
                    className="inline-flex min-h-[32px] items-center rounded px-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentContrast,
                    }}
                  >
                    Plot on graph
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex flex-col gap-1.5 sm:flex-row sm:items-center">
                <input
                  id="values-eq-input"
                  type="text"
                  value={valuesExpr}
                  onChange={(e) => setValuesExpr(e.target.value)}
                  placeholder="e.g. y = x² - 5x + 6"
                  className="min-h-[40px] flex-1 rounded border px-2.5 py-1.5 font-mono text-sm"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
                {plottedEquations.length > 0 && (
                  <select
                    aria-label="Pick plotted equation"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setValuesExpr(e.target.value);
                    }}
                    className="min-h-[40px] max-w-[170px] rounded border px-2 text-xs font-medium"
                    style={{
                      backgroundColor: palette.surfaceBg,
                      borderColor: palette.borderColor,
                      color: palette.textPrimary,
                    }}
                  >
                    <option value="">From graph…</option>
                    {plottedEquations.map((peq) => (
                      <option key={peq.id} value={peq.expression}>
                        {peq.label ? `${peq.label}: ${peq.expression}` : peq.expression}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {valuesExpr.trim() && (
                <div className="mt-1.5 text-xs" style={{ color: palette.textMuted }}>
                  <KatexFormula
                    latex={equationToLatex(normaliseEquationInput(valuesExpr))}
                    fallbackText={valuesExpr}
                  />
                </div>
              )}
            </div>

            {/* Y from X */}
            <div
              className="space-y-2.5 rounded border p-3"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Find Y from X</h3>
                <button
                  type="button"
                  onClick={() => setShowYWorking((v) => !v)}
                  aria-expanded={showYWorking}
                  className="min-h-[34px] rounded border px-2.5 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  {showYWorking ? 'Hide working' : 'Show working'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="solver-x-input" className="text-xs font-bold">
                  x =
                </label>
                <input
                  id="solver-x-input"
                  type="text"
                  value={inputXStr}
                  onChange={(e) => setInputXStr(e.target.value)}
                  className="min-h-[40px] w-28 rounded border px-2.5 py-1.5 font-mono text-sm tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
                <div className="text-sm font-bold tabular-nums" style={{ color: palette.accent }}>
                  {hideSolutions || hideCoordinates
                    ? 'Hidden'
                    : parsedXNum === null
                      ? 'Enter a valid number for x'
                      : yFromXResult?.ok
                        ? `y = ${yFromXResult.formattedY}`
                        : yFromXResult?.error}
                </div>
              </div>

              {showYWorking && !hideSolutions && yFromXResult && yFromXResult.working.length > 0 && (
                <ol className="space-y-1 border-t pt-2 text-xs" style={{ borderColor: palette.borderColor }}>
                  {yFromXResult.working.map((line, i) => (
                    <li key={i} className="tabular-nums">
                      <span className="font-bold" style={{ color: palette.textMuted }}>
                        {i + 1}.{' '}
                      </span>
                      {line}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* X from Y (all solutions) */}
            <div
              className="space-y-2.5 rounded border p-3"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Find X from Y (all solutions)</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHighlightXFromYOnGraph((v) => !v)}
                    aria-pressed={highlightXFromYOnGraph}
                    className="min-h-[34px] rounded border px-2.5 text-xs font-bold"
                    style={
                      highlightXFromYOnGraph
                        ? {
                            backgroundColor: palette.accent,
                            borderColor: palette.accent,
                            color: palette.accentContrast,
                          }
                        : {
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                          }
                    }
                  >
                    {highlightXFromYOnGraph ? 'Hide on graph' : 'Highlight on graph'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowXWorking((v) => !v)}
                    aria-expanded={showXWorking}
                    className="min-h-[34px] rounded border px-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                    }}
                  >
                    {showXWorking ? 'Hide working' : 'Show working'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="solver-y-input" className="text-xs font-bold">
                  y =
                </label>
                <input
                  id="solver-y-input"
                  type="text"
                  value={inputYStr}
                  onChange={(e) => setInputYStr(e.target.value)}
                  className="min-h-[40px] w-28 rounded border px-2.5 py-1.5 font-mono text-sm tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
                <div className="text-sm font-bold tabular-nums" style={{ color: palette.accent }}>
                  {hideSolutions || hideCoordinates
                    ? 'Hidden'
                    : parsedYNum === null
                      ? 'Enter a valid number for y'
                      : xFromYResult?.ok
                        ? xFromYResult.summary
                        : xFromYResult?.error}
                </div>
              </div>

              {!hideSolutions && !hideCoordinates && xFromYResult && xFromYResult.ok && xFromYResult.points.length > 0 && (
                <div className="flex flex-wrap gap-2 text-xs tabular-nums" style={{ color: palette.textMuted }}>
                  {xFromYResult.points.map((pt, i) => (
                    <span
                      key={i}
                      className="rounded border px-2 py-0.5 font-bold"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    >
                      {formatPointText(pt)}
                    </span>
                  ))}
                </div>
              )}

              {showXWorking && !hideSolutions && xFromYResult && xFromYResult.working.length > 0 && (
                <ol className="space-y-1 border-t pt-2 text-xs" style={{ borderColor: palette.borderColor }}>
                  {xFromYResult.working.map((line, i) => (
                    <li key={i} className="tabular-nums">
                      <span className="font-bold" style={{ color: palette.textMuted }}>
                        {i + 1}.{' '}
                      </span>
                      {line}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SINGLE-VARIABLE EQUATION SOLVER */}
        {activeTab === 'equations' && (
          <div className="space-y-4">
            <div
              className="space-y-2 rounded border p-3"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <label htmlFor="single-eq-input" className="block text-xs font-bold">
                Equation in x (linear, quadratic, cubic, higher polynomial or general)
              </label>
              <input
                id="single-eq-input"
                type="text"
                value={singleEqInput}
                onChange={(e) => setSingleEqInput(e.target.value)}
                placeholder="e.g. 2x² + 3x - 5 = 0"
                className="min-h-[42px] w-full rounded border px-2.5 py-1.5 font-mono text-sm"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              />
              {singleEqInput.trim() && (
                <div className="text-xs" style={{ color: palette.textMuted }}>
                  <KatexFormula
                    latex={equationToLatex(normaliseEquationInput(singleEqInput))}
                    fallbackText={singleEqInput}
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSingleEqInput('3x - 7 = 5')}
                  className="rounded border px-2 py-1 font-bold"
                  style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
                >
                  Linear: 3x − 7 = 5
                </button>
                <button
                  type="button"
                  onClick={() => setSingleEqInput('2x² + 3x - 5 = 0')}
                  className="rounded border px-2 py-1 font-bold"
                  style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
                >
                  Quadratic: 2x² + 3x − 5 = 0
                </button>
                <button
                  type="button"
                  onClick={() => setSingleEqInput('x³ - 2x + 1 = 0')}
                  className="rounded border px-2 py-1 font-bold"
                  style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
                >
                  Cubic: x³ − 2x + 1 = 0
                </button>
                <button
                  type="button"
                  onClick={() => setSingleEqInput('x⁴ - 5x² + 4 = 0')}
                  className="rounded border px-2 py-1 font-bold"
                  style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
                >
                  Quartic: x⁴ − 5x² + 4 = 0
                </button>
              </div>
            </div>

            <div
              className="space-y-3 rounded border p-3"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
              }}
            >
              {!singleResult.ok ? (
                <p className="text-xs font-bold text-[#B91C1C]">{singleResult.error}</p>
              ) : hideSolutions ? (
                <p className="text-xs italic" style={{ color: palette.textMuted }}>
                  Solution and working hidden while Solutions are hidden.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span
                        className="text-[11px] font-bold uppercase tracking-wide"
                        style={{ color: palette.textMuted }}
                      >
                        {singleResult.family === 'higher-polynomial' && singleResult.degree
                          ? `Degree-${singleResult.degree} polynomial`
                          : singleResult.family}{' '}
                        · {singleResult.normalisedEquation}
                      </span>
                      <div className="mt-0.5 text-base font-bold tabular-nums" style={{ color: palette.accent }}>
                        {singleResult.summary}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowSingleWorking((v) => !v)}
                      aria-expanded={showSingleWorking}
                      className="min-h-[36px] rounded border px-3 text-xs font-bold"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                      }}
                    >
                      {showSingleWorking ? 'Hide working' : 'Show working'}
                    </button>
                  </div>

                  {/* Quadratic properties card */}
                  {singleResult.quadratic && (
                    <div
                      className="grid grid-cols-1 gap-2 rounded border p-2.5 sm:grid-cols-2"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                      }}
                    >
                      <div>
                        <div className="text-[11px] font-bold" style={{ color: palette.textMuted }}>
                          Discriminant (Δ = b² − 4ac)
                        </div>
                        <div className="text-sm font-bold tabular-nums">
                          {formatExactOrApprox(singleResult.quadratic.discriminant).text}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-bold" style={{ color: palette.textMuted }}>
                          Nature of roots
                        </div>
                        <div className="text-xs font-bold">{singleResult.quadratic.natureLabel}</div>
                      </div>
                      <div>
                        <div className="text-[11px] font-bold" style={{ color: palette.textMuted }}>
                          Sum of roots (−b / a)
                        </div>
                        <div className="text-sm font-bold tabular-nums">
                          {formatExactOrApprox(singleResult.quadratic.sumOfRoots).text}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-bold" style={{ color: palette.textMuted }}>
                          Product of roots (c / a)
                        </div>
                        <div className="text-sm font-bold tabular-nums">
                          {formatExactOrApprox(singleResult.quadratic.productOfRoots).text}
                        </div>
                      </div>
                      <div className="sm:col-span-2 border-t pt-2" style={{ borderColor: palette.borderColor }}>
                        <div className="text-[11px] font-bold" style={{ color: palette.textMuted }}>
                          Rational factorisation
                        </div>
                        <div className="mt-0.5 text-sm font-bold">
                          {singleResult.quadratic.factorisation
                            ? singleResult.quadratic.factorisation
                            : 'No rational factors (discriminant is not a rational square)'}
                        </div>
                      </div>
                    </div>
                  )}

                  {showSingleWorking && singleResult.working.length > 0 && (
                    <ol className="space-y-1.5 border-t pt-2.5 text-xs" style={{ borderColor: palette.borderColor }}>
                      {singleResult.working.map((step, i) => (
                        <li
                          key={i}
                          className="rounded border px-2.5 py-2 tabular-nums"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                          }}
                        >
                          <span className="font-bold" style={{ color: palette.textMuted }}>
                            {i + 1}.{' '}
                          </span>
                          {step}
                        </li>
                      ))}
                    </ol>
                  )}
                </>
              )}
            </div>

            {/* Day 10: Numerical Solving Over a Stated Interval */}
            <div
              className="space-y-3 rounded border p-3"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">Numerical Solver Over a Stated Interval</h3>
                  <p className="text-xs" style={{ color: palette.textMuted }}>
                    For equations without exact solutions (such as trig, exponential, or logarithmic).
                  </p>
                </div>
                {graphPage && intervalEqInput.includes('=') && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = intervalEqInput.split('=');
                      if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
                        plotExpressionsFromSolver(graphPage.id, [
                          `y = ${parts[0].trim()}`,
                          `y = ${parts[1].trim()}`,
                        ]);
                      }
                    }}
                    className="inline-flex min-h-[32px] items-center rounded px-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentContrast,
                    }}
                  >
                    Plot LHS &amp; RHS
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="interval-eq-input" className="block text-xs font-bold">
                  Equation
                </label>
                <input
                  id="interval-eq-input"
                  type="text"
                  value={intervalEqInput}
                  onChange={(e) => setIntervalEqInput(e.target.value)}
                  placeholder="e.g. cos(x) = x or 2^x = x + 3"
                  className="min-h-[40px] w-full rounded border px-2.5 py-1.5 font-mono text-sm"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    <span>Interval from (min x)</span>
                    <input
                      type="text"
                      value={intervalMinStr}
                      onChange={(e) => setIntervalMinStr(e.target.value)}
                      className="min-h-[38px] rounded border px-2.5 font-mono text-sm tabular-nums"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    <span>Interval to (max x)</span>
                    <input
                      type="text"
                      value={intervalMaxStr}
                      onChange={(e) => setIntervalMaxStr(e.target.value)}
                      className="min-h-[38px] rounded border px-2.5 font-mono text-sm tabular-nums"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setAngleUnit('rad');
                      setIntervalEqInput('cos(x) = x');
                      setIntervalMinStr('0');
                      setIntervalMaxStr('2');
                    }}
                    className="rounded border px-2 py-1 font-bold"
                    style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
                  >
                    cos(x) = x on [0, 2] rad
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIntervalEqInput('2^x = x + 3');
                      setIntervalMinStr('-5');
                      setIntervalMaxStr('5');
                    }}
                    className="rounded border px-2 py-1 font-bold"
                    style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
                  >
                    2ˣ = x + 3 on [−5, 5]
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAngleUnit('deg');
                      setIntervalEqInput('sin(x) = 0.5');
                      setIntervalMinStr('0');
                      setIntervalMaxStr('360');
                    }}
                    className="rounded border px-2 py-1 font-bold"
                    style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
                  >
                    sin(x) = 0.5 on [0°, 360°]
                  </button>
                </div>
              </div>

              <div
                className="space-y-2.5 rounded border p-3"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                }}
              >
                {!intervalResult.ok ? (
                  <p className="text-xs font-bold text-[#B91C1C]">{intervalResult.error}</p>
                ) : hideSolutions ? (
                  <p className="text-xs italic" style={{ color: palette.textMuted }}>
                    Numerical solutions and working hidden while Solutions are hidden.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                          Numerical Solutions ({angleUnit === 'deg' ? 'Degrees' : 'Radians'})
                        </div>
                        <div className="mt-0.5 text-sm font-bold tabular-nums" style={{ color: palette.accent }}>
                          {intervalResult.summary}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowIntervalWorking((v) => !v)}
                        aria-expanded={showIntervalWorking}
                        className="min-h-[34px] rounded border px-2.5 text-xs font-bold"
                        style={{
                          backgroundColor: palette.surfaceAltBg,
                          borderColor: palette.borderColor,
                        }}
                      >
                        {showIntervalWorking ? 'Hide working' : 'Show working'}
                      </button>
                    </div>

                    <div
                      role="note"
                      className="rounded border px-2.5 py-1.5 text-xs font-bold"
                      style={{
                        backgroundColor: '#FFFBEB',
                        borderColor: '#F59E0B',
                        color: '#92400E',
                      }}
                    >
                      {intervalResult.intervalNotice}
                    </div>

                    {showIntervalWorking && intervalResult.working.length > 0 && (
                      <ol className="space-y-1 border-t pt-2 text-xs" style={{ borderColor: palette.borderColor }}>
                        {intervalResult.working.map((line, i) => (
                          <li key={i} className="tabular-nums">
                            <span className="font-bold" style={{ color: palette.textMuted }}>
                              {i + 1}.{' '}
                            </span>
                            {line}
                          </li>
                        ))}
                      </ol>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: COMPARE TWO EQUATIONS */}
        {activeTab === 'compare' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs" style={{ color: palette.textMuted }}>
                Compare intersections, roots, y-intercepts, turning points, and gradients side by side.
              </p>
              {graphPage && (
                <button
                  type="button"
                  onClick={() => plotExpressionsFromSolver(graphPage.id, [cmpEq1, cmpEq2])}
                  className="inline-flex min-h-[34px] items-center rounded px-2.5 text-xs font-bold"
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.accentContrast,
                  }}
                >
                  Plot both on graph
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                { label: 'Equation 1', val: cmpEq1, setVal: setCmpEq1 },
                { label: 'Equation 2', val: cmpEq2, setVal: setCmpEq2 },
              ].map((item, idx) => (
                <div
                  key={item.label}
                  className="rounded border p-2.5"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <label htmlFor={`cmp-eq-${idx}`} className="block text-xs font-bold">
                    {item.label}
                  </label>
                  <input
                    id={`cmp-eq-${idx}`}
                    type="text"
                    value={item.val}
                    onChange={(e) => item.setVal(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded border px-2 py-1 font-mono text-xs"
                    style={{
                      backgroundColor: palette.surfaceBg,
                      borderColor: palette.borderColor,
                      color: palette.textPrimary,
                    }}
                  />
                  {plottedEquations.length > 0 && (
                    <select
                      aria-label={`Select plotted curve for ${item.label}`}
                      value=""
                      onChange={(e) => {
                        if (e.target.value) item.setVal(e.target.value);
                      }}
                      className="mt-1.5 min-h-[34px] w-full rounded border px-2 text-xs"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    >
                      <option value="">Choose from graph…</option>
                      {plottedEquations.map((peq) => (
                        <option key={peq.id} value={peq.expression}>
                          {peq.label ? `${peq.label}: ${peq.expression}` : peq.expression}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </div>

            {/* Intersections banner */}
            <div
              className="rounded border p-3"
              style={{
                backgroundColor: hideSolutions ? palette.surfaceAltBg : `${palette.accent}10`,
                borderColor: hideSolutions ? palette.borderColor : palette.accent,
              }}
            >
              <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                Intersections
              </div>
              {hideSolutions ? (
                <div className="mt-0.5 text-sm italic" style={{ color: palette.textMuted }}>
                  Hidden while Solutions are hidden
                </div>
              ) : (
                <>
                  <div className="mt-0.5 text-sm font-bold tabular-nums">
                    {hideCoordinates ? 'Coordinates hidden' : comparisonResult.simultaneous.summary}
                  </div>
                  {comparisonResult.gradientsAtIntersections.length > 0 && !hideCoordinates && (
                    <ul className="mt-2 space-y-1 text-xs tabular-nums">
                      {comparisonResult.gradientsAtIntersections.map((g, i) => (
                        <li key={i}>
                          At {formatPointText(g.point)}: Eq 1 gradient{' '}
                          <span className="font-bold">
                            {g.m1 !== null ? formatExactOrApprox(g.m1).text : 'undefined'}
                          </span>
                          {' · '}Eq 2 gradient{' '}
                          <span className="font-bold">
                            {g.m2 !== null ? formatExactOrApprox(g.m2).text : 'undefined'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>

            {/* Side-by-side comparison grid */}
            <div className="overflow-x-auto rounded border" style={{ borderColor: palette.borderColor }}>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr style={{ backgroundColor: palette.surfaceAltBg }}>
                    <th className="border-b px-2.5 py-2 font-bold" style={{ borderColor: palette.borderColor }}>
                      Feature
                    </th>
                    <th className="border-b px-2.5 py-2 font-bold" style={{ borderColor: palette.borderColor }}>
                      Equation 1
                    </th>
                    <th className="border-b px-2.5 py-2 font-bold" style={{ borderColor: palette.borderColor }}>
                      Equation 2
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  <tr>
                    <td className="border-b px-2.5 py-2 font-bold" style={{ borderColor: palette.borderColor }}>
                      Roots (x-intercepts)
                    </td>
                    <td className="border-b px-2.5 py-2" style={{ borderColor: palette.borderColor }}>
                      {hideSolutions
                        ? 'Hidden'
                        : formatAnalysisRoots(comparisonResult.analysis1, cmpEq1, angleUnit, visibleRange)}
                    </td>
                    <td className="border-b px-2.5 py-2" style={{ borderColor: palette.borderColor }}>
                      {hideSolutions
                        ? 'Hidden'
                        : formatAnalysisRoots(comparisonResult.analysis2, cmpEq2, angleUnit, visibleRange)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border-b px-2.5 py-2 font-bold" style={{ borderColor: palette.borderColor }}>
                      y-intercept
                    </td>
                    <td className="border-b px-2.5 py-2" style={{ borderColor: palette.borderColor }}>
                      {hideSolutions || hideCoordinates
                        ? 'Hidden'
                        : formatAnalysisYIntercept(comparisonResult.analysis1)}
                    </td>
                    <td className="border-b px-2.5 py-2" style={{ borderColor: palette.borderColor }}>
                      {hideSolutions || hideCoordinates
                        ? 'Hidden'
                        : formatAnalysisYIntercept(comparisonResult.analysis2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border-b px-2.5 py-2 font-bold" style={{ borderColor: palette.borderColor }}>
                      Turning points
                    </td>
                    <td className="border-b px-2.5 py-2" style={{ borderColor: palette.borderColor }}>
                      {hideSolutions || hideCoordinates
                        ? 'Hidden'
                        : formatAnalysisTurningPoints(comparisonResult.analysis1)}
                    </td>
                    <td className="border-b px-2.5 py-2" style={{ borderColor: palette.borderColor }}>
                      {hideSolutions || hideCoordinates
                        ? 'Hidden'
                        : formatAnalysisTurningPoints(comparisonResult.analysis2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-2 font-bold">Gradient</td>
                    <td className="px-2.5 py-2">
                      {hideSolutions ? 'Hidden' : comparisonResult.gradientsSummary1}
                    </td>
                    <td className="px-2.5 py-2">
                      {hideSolutions ? 'Hidden' : comparisonResult.gradientsSummary2}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
