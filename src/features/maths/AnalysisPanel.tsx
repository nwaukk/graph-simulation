import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Eye,
  EyeOff,
  Info,
  Sigma,
  Spline,
  Trash2,
  Triangle,
} from 'lucide-react';
import { KatexFormula } from '../../components/KatexFormula';
import {
  analyseEquation,
  computeTangentAndNormal,
  computeTwoPointGradient,
  formatExactOrApprox,
  formatPointText,
} from '../../core/analysis';
import { equationToLatex } from '../../core/equations';
import {
  formatGradientHudRespectingPrivacy,
  formatPointTextRespectingPrivacy,
  formatTraceHudRespectingPrivacy,
} from '../../core/teaching';
import type { ThemePalette } from '../../core/themes';
import type { EquationObject, GraphPage } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface AnalysisPanelProps {
  graphPage: GraphPage;
  palette: ThemePalette;
}

interface ResultRowProps {
  label: string;
  hidden: boolean;
  onToggleHidden: () => void;
  palette: ThemePalette;
  children: React.ReactNode;
}

function ResultRow({
  label,
  hidden,
  onToggleHidden,
  palette,
  children,
}: ResultRowProps) {
  return (
    <div
      className="flex items-start justify-between gap-2 border-t py-2 first:border-t-0"
      style={{ borderColor: palette.borderColor }}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
          {label}
        </div>
        {hidden ? (
          <div className="mt-0.5 text-xs italic" style={{ color: palette.textMuted }}>
            Hidden — click Reveal to check
          </div>
        ) : (
          <div className="mt-0.5 text-xs font-medium tabular-nums" style={{ color: palette.textPrimary }}>
            {children}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onToggleHidden}
        aria-pressed={!hidden}
        aria-label={hidden ? `Reveal ${label}` : `Hide ${label}`}
        className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded border px-2 text-[11px] font-bold hover:opacity-85"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
          color: hidden ? palette.accent : palette.textMuted,
        }}
      >
        {hidden ? (
          <>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Reveal
          </>
        ) : (
          <>
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            Hide
          </>
        )}
      </button>
    </div>
  );
}

export function AnalysisPanel({ graphPage, palette }: AnalysisPanelProps) {
  const activeTool = useAppStore((s) => s.activeTool);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const setDataDrawerTab = useAppStore((s) => s.setDataDrawerTab);

  const selectedAnalysisEquationId = useAppStore((s) => s.selectedAnalysisEquationId);
  const setSelectedAnalysisEquationId = useAppStore((s) => s.setSelectedAnalysisEquationId);
  const showAnalysisMarkersOnGraph = useAppStore((s) => s.showAnalysisMarkersOnGraph);
  const setShowAnalysisMarkersOnGraph = useAppStore((s) => s.setShowAnalysisMarkersOnGraph);
  const analysisHiddenItems = useAppStore((s) => s.analysisHiddenItems);
  const toggleAnalysisItemHidden = useAppStore((s) => s.toggleAnalysisItemHidden);
  const setAllAnalysisItemsHidden = useAppStore((s) => s.setAllAnalysisItemsHidden);

  const hideCoordinates = useAppStore((s) => s.teaching.hideCoordinates);
  const hideSolutions = useAppStore((s) => s.teaching.hideSolutions);

  const traceState = useAppStore((s) => s.traceState);
  const setTraceState = useAppStore((s) => s.setTraceState);

  const gradientToolState = useAppStore((s) => s.gradientToolState);
  const setGradientToolState = useAppStore((s) => s.setGradientToolState);
  const clearGradientTool = useAppStore((s) => s.clearGradientTool);

  const tangentToolState = useAppStore((s) => s.tangentToolState);
  const setTangentToolState = useAppStore((s) => s.setTangentToolState);

  const equations = useMemo(
    () => graphPage.objects.filter((o): o is EquationObject => o.kind === 'equation'),
    [graphPage.objects],
  );

  const selectedEq = useMemo(
    () =>
      equations.find((e) => e.id === selectedAnalysisEquationId) ??
      equations.find((e) => e.visible) ??
      equations[0] ??
      null,
    [equations, selectedAnalysisEquationId],
  );

  const analysis = useMemo(
    () =>
      selectedEq
        ? analyseEquation(selectedEq.expression, selectedEq.angleUnit)
        : null,
    [selectedEq],
  );

  const hiddenMap = selectedEq ? analysisHiddenItems[selectedEq.id] ?? {} : {};
  const isItemHidden = (key: string) => hideSolutions || Boolean(hiddenMap[key]);
  const ptText = (pt: { x: number; y: number }) =>
    hideCoordinates ? formatPointTextRespectingPrivacy(pt, true) : formatPointText(pt);

  // Tangent X input draft
  const [tangentXInput, setTangentXInput] = useState<string>(
    tangentToolState.x !== null ? String(tangentToolState.x) : '1',
  );
  useEffect(() => {
    if (tangentToolState.x !== null) {
      setTangentXInput(String(tangentToolState.x));
    }
  }, [tangentToolState.x]);

  // Gradient manual point drafts
  const [p1x, setP1x] = useState('0');
  const [p1y, setP1y] = useState('0');
  const [p2x, setP2x] = useState('2');
  const [p2y, setP2y] = useState('4');

  useEffect(() => {
    if (gradientToolState.p1) {
      setP1x(String(gradientToolState.p1.x));
      setP1y(String(gradientToolState.p1.y));
    }
    if (gradientToolState.p2) {
      setP2x(String(gradientToolState.p2.x));
      setP2y(String(gradientToolState.p2.y));
    }
  }, [gradientToolState.p1, gradientToolState.p2]);

  const gradientComputed = useMemo(() => {
    if (!gradientToolState.p1 || !gradientToolState.p2) return null;
    return computeTwoPointGradient(gradientToolState.p1, gradientToolState.p2);
  }, [gradientToolState.p1, gradientToolState.p2]);

  const tangentTargetEq = useMemo(
    () =>
      equations.find((e) => e.id === tangentToolState.equationId) ??
      selectedEq ??
      null,
    [equations, selectedEq, tangentToolState.equationId],
  );

  const tangentComputed = useMemo(() => {
    if (!tangentTargetEq || tangentToolState.x === null) return null;
    return computeTangentAndNormal(
      tangentTargetEq.expression,
      tangentTargetEq.angleUnit,
      tangentToolState.x,
      graphPage.config.scaleX,
      graphPage.config.scaleY,
    );
  }, [
    graphPage.config.scaleX,
    graphPage.config.scaleY,
    tangentTargetEq,
    tangentToolState.x,
  ]);

  const handleApplyGradientInputs = (e: React.FormEvent) => {
    e.preventDefault();
    const x1 = Number(p1x);
    const y1 = Number(p1y);
    const x2 = Number(p2x);
    const y2 = Number(p2y);
    if (![x1, y1, x2, y2].every(Number.isFinite)) return;
    setGradientToolState({
      p1: { x: x1, y: y1 },
      p2: { x: x2, y: y2 },
      visible: true,
    });
  };

  const handleApplyTangentX = (e: React.FormEvent) => {
    e.preventDefault();
    const xVal = Number(tangentXInput);
    if (!Number.isFinite(xVal) || !tangentTargetEq) return;
    setTangentToolState({
      equationId: tangentTargetEq.id,
      x: xVal,
    });
  };

  const toolBtnStyle = (active: boolean) =>
    active
      ? {
          backgroundColor: palette.accent,
          borderColor: palette.accent,
          color: palette.accentContrast,
        }
      : {
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        };

  return (
    <div className="flex flex-col gap-3">
      {/* Interactive Tools Launcher */}
      <div
        className="rounded border p-2.5"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="mb-2 text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
          Graph tools
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTool(activeTool === 'trace' ? 'interact' : 'trace')}
            aria-pressed={activeTool === 'trace'}
            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded border px-2 text-xs font-bold"
            style={toolBtnStyle(activeTool === 'trace')}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Trace
          </button>

          <button
            type="button"
            onClick={() => setActiveTool(activeTool === 'gradient' ? 'interact' : 'gradient')}
            aria-pressed={activeTool === 'gradient'}
            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded border px-2 text-xs font-bold"
            style={toolBtnStyle(activeTool === 'gradient')}
          >
            <Triangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Gradient
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeTool === 'tangent') {
                setActiveTool('interact');
              } else {
                if (selectedEq && !tangentToolState.equationId) {
                  setTangentToolState({ equationId: selectedEq.id });
                }
                setActiveTool('tangent');
              }
            }}
            aria-pressed={activeTool === 'tangent'}
            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded border px-2 text-xs font-bold"
            style={toolBtnStyle(activeTool === 'tangent')}
          >
            <Spline className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Tangent
          </button>
        </div>

        {/* Live Trace readout if active */}
        {(activeTool === 'trace' || (traceState.x !== null && traceState.y !== null)) && (
          <div
            className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs"
            style={{ borderColor: palette.borderColor }}
          >
            <div className="tabular-nums">
              <span className="font-bold">Trace: </span>
              {traceState.x !== null && traceState.y !== null ? (
                <span className="font-bold" style={{ color: palette.accent }}>
                  {formatTraceHudRespectingPrivacy(
                    { x: traceState.x, y: traceState.y },
                    hideCoordinates,
                  )}
                </span>
              ) : (
                <span style={{ color: palette.textMuted }}>
                  Move or click along a curve
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {traceState.x !== null && (
                <>
                  <button
                    type="button"
                    onClick={() => setTraceState({ pinned: !traceState.pinned })}
                    className="rounded border px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: palette.surfaceBg,
                      borderColor: palette.borderColor,
                    }}
                  >
                    {traceState.pinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTraceState({ x: null, y: null, pinned: false })}
                    className="rounded border px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: palette.surfaceBg,
                      borderColor: palette.borderColor,
                      color: palette.textMuted,
                    }}
                  >
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Equation Analysis Section */}
      <section
        aria-label="Curve feature analysis"
        className="rounded border p-3"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
            Equation analysis
          </h3>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
            <input
              type="checkbox"
              checked={showAnalysisMarkersOnGraph}
              onChange={(e) => setShowAnalysisMarkersOnGraph(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#1F5FBF]"
            />
            Mark on graph
          </label>
        </div>

        {equations.length === 0 ? (
          <div
            className="space-y-2 rounded border p-3 text-center text-xs"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textMuted,
            }}
          >
            <p>Add an equation first to analyse intercepts, roots, turning points and tangents.</p>
            <button
              type="button"
              onClick={() => setDataDrawerTab('equations')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded px-3 text-xs font-bold"
              style={{
                backgroundColor: palette.accent,
                color: palette.accentContrast,
              }}
            >
              <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
              Add equation
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Select equation to analyse"
                value={selectedEq?.id ?? ''}
                onChange={(e) => setSelectedAnalysisEquationId(e.target.value)}
                className="min-h-[38px] flex-1 rounded border px-2 text-xs font-bold"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                {equations.map((eq, idx) => (
                  <option key={eq.id} value={eq.id}>
                    {hideSolutions
                      ? eq.label
                        ? `${eq.label} (hidden)`
                        : `Function ${idx + 1} (hidden)`
                      : eq.label
                        ? `${eq.label}: ${eq.expression}`
                        : eq.expression}
                    {eq.visible ? '' : ' (off)'}
                  </option>
                ))}
              </select>

              {selectedEq && (
                <>
                  <button
                    type="button"
                    onClick={() => setAllAnalysisItemsHidden(selectedEq.id, false)}
                    className="min-h-[36px] rounded border px-2 text-[11px] font-bold hover:opacity-85"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                    }}
                  >
                    Reveal all
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllAnalysisItemsHidden(selectedEq.id, true)}
                    className="min-h-[36px] rounded border px-2 text-[11px] font-bold hover:opacity-85"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                      color: palette.textMuted,
                    }}
                  >
                    Hide all
                  </button>
                </>
              )}
            </div>

            {selectedEq && (
              <div
                className="flex items-center gap-2 rounded border px-2.5 py-1.5"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: selectedEq.color }}
                />
                <div className="min-w-0 overflow-x-auto text-sm">
                  {hideSolutions ? (
                    <span className="text-xs italic" style={{ color: palette.textMuted }}>
                      Equation hidden while Solutions are hidden
                    </span>
                  ) : (
                    <KatexFormula
                      latex={equationToLatex(selectedEq.expression)}
                      fallbackText={selectedEq.expression}
                    />
                  )}
                </div>
              </div>
            )}

            {/* Analysed features by curve family */}
            {selectedEq && analysis && (
              <div>
                {analysis.kind === 'invalid' && (
                  <div className="flex items-start gap-2 text-xs text-[#B42318]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{analysis.error}</span>
                  </div>
                )}

                {analysis.kind === 'vertical' && (
                  <div>
                    <ResultRow
                      label="Equation"
                      hidden={isItemHidden('equation')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'equation')}
                      palette={palette}
                    >
                      <KatexFormula
                        latex={analysis.canonicalLatex}
                        fallbackText={analysis.canonicalEquation}
                      />
                    </ResultRow>
                    <ResultRow
                      label="Gradient"
                      hidden={isItemHidden('gradient')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'gradient')}
                      palette={palette}
                    >
                      <span className="font-bold">Undefined</span> (vertical line; Δx = 0)
                    </ResultRow>
                    <ResultRow
                      label="X-intercept"
                      hidden={isItemHidden('xIntercept')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'xIntercept')}
                      palette={palette}
                    >
                      {ptText(analysis.xIntercept)}
                    </ResultRow>
                    <ResultRow
                      label="Y-intercept"
                      hidden={isItemHidden('yIntercept')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'yIntercept')}
                      palette={palette}
                    >
                      {analysis.yInterceptNote}
                    </ResultRow>
                    <ResultRow
                      label="Working"
                      hidden={isItemHidden('working')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'working')}
                      palette={palette}
                    >
                      <ol className="list-decimal space-y-1 pl-4">
                        {analysis.working.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </ResultRow>
                  </div>
                )}

                {analysis.kind === 'linear' && (
                  <div>
                    <ResultRow
                      label="Equation (y = mx + c)"
                      hidden={isItemHidden('equation')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'equation')}
                      palette={palette}
                    >
                      <KatexFormula
                        latex={analysis.canonicalLatex}
                        fallbackText={analysis.canonicalEquation}
                      />
                    </ResultRow>
                    <ResultRow
                      label="Gradient (m)"
                      hidden={isItemHidden('gradient')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'gradient')}
                      palette={palette}
                    >
                      <span className="font-bold">{formatExactOrApprox(analysis.m).text}</span>{' '}
                      <span style={{ color: palette.textMuted }}>
                        ({analysis.gradientType === 'zero'
                          ? 'zero gradient — horizontal line'
                          : analysis.gradientType === 'positive'
                            ? 'positive'
                            : 'negative'})
                      </span>
                    </ResultRow>
                    <ResultRow
                      label="Y-intercept"
                      hidden={isItemHidden('yIntercept')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'yIntercept')}
                      palette={palette}
                    >
                      {hideCoordinates
                        ? `Hidden (c = ${formatExactOrApprox(analysis.c).text})`
                        : `${formatPointText(analysis.yIntercept)} (c = ${formatExactOrApprox(analysis.c).text})`}
                    </ResultRow>
                    <ResultRow
                      label="X-intercept"
                      hidden={isItemHidden('xIntercept')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'xIntercept')}
                      palette={palette}
                    >
                      {analysis.xIntercept
                        ? hideCoordinates
                          ? `Hidden (x = ${formatExactOrApprox(analysis.xIntercept.x).text})`
                          : `${formatPointText(analysis.xIntercept)} (x = ${formatExactOrApprox(analysis.xIntercept.x).text})`
                        : analysis.xInterceptNote}
                    </ResultRow>
                    <ResultRow
                      label="Working"
                      hidden={isItemHidden('working')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'working')}
                      palette={palette}
                    >
                      <ol className="list-decimal space-y-1 pl-4">
                        {analysis.working.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </ResultRow>
                  </div>
                )}

                {analysis.kind === 'quadratic' && (
                  <div>
                    <ResultRow
                      label="Real roots (X-intercepts)"
                      hidden={isItemHidden('roots')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'roots')}
                      palette={palette}
                    >
                      {!analysis.hasRealRoots ? (
                        <span className="font-bold text-[#B42318]">
                          No real roots (Δ = {formatExactOrApprox(analysis.discriminant).text} &lt; 0)
                        </span>
                      ) : (
                        <span>
                          x ={' '}
                          {analysis.roots
                            .map((r) => formatExactOrApprox(r).text)
                            .join(' and ')}
                        </span>
                      )}
                    </ResultRow>
                    <ResultRow
                      label="Y-intercept"
                      hidden={isItemHidden('yIntercept')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'yIntercept')}
                      palette={palette}
                    >
                      {ptText(analysis.yIntercept)}
                    </ResultRow>
                    <ResultRow
                      label="Turning point (vertex)"
                      hidden={isItemHidden('turningPoint')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'turningPoint')}
                      palette={palette}
                    >
                      <span className="font-bold">{ptText(analysis.turningPoint)}</span>{' '}
                      <span className="capitalize" style={{ color: palette.textMuted }}>
                        ({analysis.turningPoint.extremum})
                      </span>
                    </ResultRow>
                    <ResultRow
                      label="Axis of symmetry"
                      hidden={isItemHidden('axisOfSymmetry')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'axisOfSymmetry')}
                      palette={palette}
                    >
                      x = {formatExactOrApprox(analysis.axisOfSymmetryX).text}
                    </ResultRow>
                    <ResultRow
                      label="Working"
                      hidden={isItemHidden('working')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'working')}
                      palette={palette}
                    >
                      <ol className="list-decimal space-y-1 pl-4">
                        {analysis.working.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </ResultRow>
                  </div>
                )}

                {analysis.kind === 'cubic' && (
                  <div>
                    <ResultRow
                      label="Real roots"
                      hidden={isItemHidden('roots')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'roots')}
                      palette={palette}
                    >
                      x = {analysis.roots.map((r) => formatExactOrApprox(r).text).join(', ')}
                    </ResultRow>
                    <ResultRow
                      label="Y-intercept"
                      hidden={isItemHidden('yIntercept')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'yIntercept')}
                      palette={palette}
                    >
                      {ptText(analysis.yIntercept)}
                    </ResultRow>
                    <ResultRow
                      label="Stationary points"
                      hidden={isItemHidden('stationaryPoints')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'stationaryPoints')}
                      palette={palette}
                    >
                      {analysis.stationaryPoints.length === 0 ? (
                        <span>None (f&apos;(x) = 0 has no real roots)</span>
                      ) : (
                        <ul className="space-y-0.5">
                          {analysis.stationaryPoints.map((sp, i) => (
                            <li key={i}>
                              {sp.kind === 'local-maximum'
                                ? 'Local maximum: '
                                : sp.kind === 'local-minimum'
                                  ? 'Local minimum: '
                                  : 'Stationary inflection: '}
                              <span className="font-bold">{ptText(sp)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </ResultRow>
                    <ResultRow
                      label="Point of inflection"
                      hidden={isItemHidden('inflectionPoint')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'inflectionPoint')}
                      palette={palette}
                    >
                      {ptText(analysis.inflectionPoint)}
                    </ResultRow>
                    <ResultRow
                      label="Working"
                      hidden={isItemHidden('working')}
                      onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'working')}
                      palette={palette}
                    >
                      <ol className="list-decimal space-y-1 pl-4">
                        {analysis.working.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </ResultRow>
                  </div>
                )}

                {analysis.kind === 'general' && (
                  <div className="space-y-1.5 pt-1 text-xs">
                    {analysis.yIntercept && (
                      <ResultRow
                        label="Y-intercept"
                        hidden={isItemHidden('yIntercept')}
                        onToggleHidden={() => toggleAnalysisItemHidden(selectedEq.id, 'yIntercept')}
                        palette={palette}
                      >
                        {ptText(analysis.yIntercept)}
                      </ResultRow>
                    )}
                    <p style={{ color: palette.textMuted }}>{analysis.note}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Gradient Tool (Two-point Rise & Run) Section */}
      <section
        aria-label="Gradient triangle calculator"
        className="rounded border p-3"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
            Gradient (rise / run)
          </h3>
          <div className="flex items-center gap-1.5">
            {gradientToolState.p1 && (
              <button
                type="button"
                onClick={clearGradientTool}
                className="inline-flex min-h-[28px] items-center gap-1 rounded border px-2 text-[11px] font-bold hover:opacity-85"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textMuted,
                }}
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span style={{ color: palette.textMuted }}>Click two points on the graph or enter below:</span>
          <select
            aria-label="Gradient point snap mode"
            value={gradientToolState.snapMode}
            onChange={(e) =>
              setGradientToolState({
                snapMode: e.target.value as 'curve-or-grid' | 'grid' | 'free',
              })
            }
            className="min-h-[28px] rounded border px-1.5 text-[11px] font-bold"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <option value="curve-or-grid">Snap: Curve or grid</option>
            <option value="grid">Snap: Grid only</option>
            <option value="free">Snap: Free</option>
          </select>
        </div>

        <form onSubmit={handleApplyGradientInputs} className="grid grid-cols-5 items-end gap-1.5 text-[11px]">
          <label className="flex flex-col gap-0.5 font-bold">
            <span>x₁</span>
            <input
              type="text"
              inputMode="decimal"
              value={p1x}
              onChange={(e) => setP1x(e.target.value)}
              className="min-h-[32px] w-full rounded border px-1.5 text-xs tabular-nums"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </label>
          <label className="flex flex-col gap-0.5 font-bold">
            <span>y₁</span>
            <input
              type="text"
              inputMode="decimal"
              value={p1y}
              onChange={(e) => setP1y(e.target.value)}
              className="min-h-[32px] w-full rounded border px-1.5 text-xs tabular-nums"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </label>
          <label className="flex flex-col gap-0.5 font-bold">
            <span>x₂</span>
            <input
              type="text"
              inputMode="decimal"
              value={p2x}
              onChange={(e) => setP2x(e.target.value)}
              className="min-h-[32px] w-full rounded border px-1.5 text-xs tabular-nums"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </label>
          <label className="flex flex-col gap-0.5 font-bold">
            <span>y₂</span>
            <input
              type="text"
              inputMode="decimal"
              value={p2y}
              onChange={(e) => setP2y(e.target.value)}
              className="min-h-[32px] w-full rounded border px-1.5 text-xs tabular-nums"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </label>
          <button
            type="submit"
            className="min-h-[32px] rounded px-2 text-xs font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            Draw
          </button>
        </form>

        {gradientComputed ? (
          hideSolutions ? (
            <div
              className="mt-2.5 rounded border p-2 text-xs italic"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textMuted,
              }}
            >
              {formatGradientHudRespectingPrivacy(
                gradientToolState.p1,
                gradientToolState.p2,
                hideCoordinates,
                hideSolutions,
              )}
            </div>
          ) : (
            <div
              className="mt-2.5 space-y-1 rounded border p-2 text-xs tabular-nums"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong style={{ color: '#D55E00' }}>Rise (Δy):</strong>{' '}
                  {formatExactOrApprox(gradientComputed.dy).text}
                </span>
                <span>
                  <strong style={{ color: '#0072B2' }}>Run (Δx):</strong>{' '}
                  {formatExactOrApprox(gradientComputed.dx).text}
                </span>
              </div>
              <div className="font-bold">
                {hideCoordinates
                  ? `m = ${gradientComputed.shortText}`
                  : gradientComputed.formulaText}
              </div>
              <div className="text-[11px] capitalize" style={{ color: palette.textMuted }}>
                Classification: {gradientComputed.kind} gradient
              </div>
            </div>
          )
        ) : (
          <p className="mt-2 text-[11px]" style={{ color: palette.textMuted }}>
            {gradientToolState.p1
              ? `P₁ ${ptText(gradientToolState.p1)} set — click a 2nd point on the graph.`
              : 'No triangle drawn yet.'}
          </p>
        )}
      </section>

      {/* Tangent & Normal Section */}
      <section
        aria-label="Tangent and normal at a point"
        className="rounded border p-3"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
            Tangent &amp; normal
          </h3>
          {tangentToolState.x !== null && (
            <button
              type="button"
              onClick={() => setTangentToolState({ x: null })}
              className="rounded border px-2 py-0.5 text-[11px] font-bold"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textMuted,
              }}
            >
              Clear
            </button>
          )}
        </div>

        {equations.length === 0 ? (
          <p className="text-xs" style={{ color: palette.textMuted }}>
            Plot an equation first to construct a tangent and normal.
          </p>
        ) : (
          <div className="space-y-2">
            <form onSubmit={handleApplyTangentX} className="flex flex-wrap items-end gap-1.5">
              <label className="flex flex-1 flex-col gap-0.5 text-[11px] font-bold">
                <span>Curve</span>
                <select
                  value={tangentTargetEq?.id ?? ''}
                  onChange={(e) => setTangentToolState({ equationId: e.target.value })}
                  className="min-h-[34px] rounded border px-2 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                >
                  {equations.map((eq, idx) => (
                    <option key={eq.id} value={eq.id}>
                      {hideSolutions
                        ? eq.label
                          ? `${eq.label} (hidden)`
                          : `Function ${idx + 1} (hidden)`
                        : eq.label
                          ? `${eq.label}: ${eq.expression}`
                          : eq.expression}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex w-20 flex-col gap-0.5 text-[11px] font-bold">
                <span>At x =</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tangentXInput}
                  onChange={(e) => setTangentXInput(e.target.value)}
                  className="min-h-[34px] w-full rounded border px-2 text-xs tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>

              <button
                type="submit"
                className="min-h-[34px] rounded px-3 text-xs font-bold"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentContrast,
                }}
              >
                Show
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={tangentToolState.showTangent}
                  onChange={(e) => setTangentToolState({ showTangent: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#0072B2]"
                />
                <span style={{ color: '#0072B2' }}>Show tangent</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={tangentToolState.showNormal}
                  onChange={(e) => setTangentToolState({ showNormal: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#D55E00]"
                />
                <span style={{ color: '#D55E00' }}>Show normal</span>
              </label>
            </div>

            {tangentComputed && (
              tangentComputed.ok ? (
                hideSolutions ? (
                  <div
                    className="rounded border p-2.5 text-xs italic"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                      color: palette.textMuted,
                    }}
                  >
                    Tangent &amp; normal results hidden while Solutions are hidden.
                  </div>
                ) : (
                  <div
                    className="space-y-1.5 rounded border p-2.5 text-xs tabular-nums"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                    }}
                  >
                    <div>
                      <span className="font-bold">Point: </span>
                      {ptText(tangentComputed.point)}
                    </div>

                    {tangentToolState.showTangent && (
                      <div>
                        <span className="font-bold" style={{ color: '#0072B2' }}>
                          Tangent (m ={' '}
                          {tangentComputed.tangentSlope === null
                            ? 'undefined'
                            : formatExactOrApprox(tangentComputed.tangentSlope).text}
                          ):{' '}
                        </span>
                        <KatexFormula
                          latex={tangentComputed.tangentLatex}
                          fallbackText={tangentComputed.tangentEquation}
                        />
                      </div>
                    )}

                    {tangentToolState.showNormal && (
                      <div>
                        <span className="font-bold" style={{ color: '#D55E00' }}>
                          Normal (m ={' '}
                          {tangentComputed.normalSlope === null
                            ? 'undefined'
                            : formatExactOrApprox(tangentComputed.normalSlope).text}
                          ):{' '}
                        </span>
                        <KatexFormula
                          latex={tangentComputed.normalLatex}
                          fallbackText={tangentComputed.normalEquation}
                        />
                      </div>
                    )}

                    {!tangentComputed.scalesEqual && tangentToolState.showNormal && (
                      <div
                        role="note"
                        className="flex items-start gap-1.5 rounded border px-2 py-1.5 text-[11px] leading-snug"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: '#D97706',
                          color: palette.textPrimary,
                        }}
                      >
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" aria-hidden="true" />
                        <span>{tangentComputed.scaleNote}</span>
                      </div>
                    )}
                  </div>
                )
              ) : (
                <div className="flex items-start gap-1.5 text-xs text-[#B42318]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tangentComputed.error}</span>
                </div>
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
}
