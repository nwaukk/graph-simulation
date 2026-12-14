import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { graphToMm } from '../../core/coordinates';
import {
  analyzeScaleLab,
  evaluateAxisCandidate,
  extractRangeFromPlottedPoints,
  validateScaleLabRange,
  type AxisScaleEvaluation,
  type ScaleFitStatus,
  type ScaleLabAnalysis,
} from '../../core/scaleLab';
import {
  computePaperGeometry,
  formatCleanNumber,
  validateCustomPaperSize,
  type PaperGeometry,
} from '../../core/scalesAndAxes';
import { resolveThemePalette } from '../../core/themes';
import type { PlottedPointObject } from '../../core/types';
import { resolveActiveGraphPage } from '../../core/notebooks';
import { useAppStore } from '../../state/useAppStore';

type LabTab = 'alternatives' | 'compare' | 'guided';
type LabPaperChoice =
  | 'current'
  | 'a4-portrait'
  | 'a4-landscape'
  | 'a3-portrait'
  | 'a3-landscape'
  | 'custom';

interface CompareSlot {
  id: string;
  title: string;
  xUnitsPerCm: number;
  yUnitsPerCm: number;
}

const GUIDED_STEPS = [
  'Find the ranges',
  'Measure the paper',
  'Divide range by paper',
  'Round up to a convenient scale',
  'Place the axes',
  'Check the fit',
] as const;

function StatusBadge({ status }: { status: ScaleFitStatus }) {
  const styles =
    status === 'Too large'
      ? { bg: '#FEE2E2', border: '#FCA5A5', text: '#991B1B' }
      : status === 'Suitable'
        ? { bg: '#DCFCE7', border: '#86EFAC', text: '#166534' }
        : { bg: '#FEF3C7', border: '#FCD34D', text: '#92400E' };

  return (
    <span
      className="inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap"
      style={{
        backgroundColor: styles.bg,
        borderColor: styles.border,
        color: styles.text,
      }}
    >
      {status}
    </span>
  );
}

interface MiniScalePreviewProps {
  gridWidthMm: number;
  gridHeightMm: number;
  majorStepMm: number;
  xEval: AxisScaleEvaluation;
  yEval: AxisScaleEvaluation;
  range: { xMin: number; xMax: number; yMin: number; yMax: number };
  points: PlottedPointObject[];
  palette: ReturnType<typeof resolveThemePalette>;
}

function MiniScalePreview({
  gridWidthMm,
  gridHeightMm,
  majorStepMm,
  xEval,
  yEval,
  range,
  points,
  palette,
}: MiniScalePreviewProps) {
  const maxBoxW = 210;
  const maxBoxH = 175;
  const ratio = Math.min(maxBoxW / gridWidthMm, maxBoxH / gridHeightMm);
  const svgW = Math.round(gridWidthMm * ratio);
  const svgH = Math.round(gridHeightMm * ratio);

  const originXmm = xEval.recommendedOriginMm;
  const originYmm = yEval.recommendedOriginMm;

  const coordCfg = {
    originXmm,
    originYmm,
    scaleX: xEval.scale,
    scaleY: yEval.scale,
  };

  const pMin = graphToMm({ x: range.xMin, y: range.yMax }, coordCfg);
  const pMax = graphToMm({ x: range.xMax, y: range.yMin }, coordCfg);

  const rectX = pMin.xMm;
  const rectY = pMin.yMm;
  const rectW = Math.max(1, pMax.xMm - pMin.xMm);
  const rectH = Math.max(1, pMax.yMm - pMin.yMm);

  const majorCols = Math.floor(gridWidthMm / majorStepMm);
  const majorRows = Math.floor(gridHeightMm / majorStepMm);
  const bothFit = xEval.fits && yEval.fits;

  return (
    <div className="flex flex-col items-center">
      <svg
        width={svgW}
        height={svgH}
        viewBox={`-16 -16 ${gridWidthMm + 32} ${gridHeightMm + 32}`}
        role="img"
        aria-label={`Mini graph preview: X ${xEval.scaleLabel}, Y ${yEval.scaleLabel}`}
        className="rounded border"
        style={{
          backgroundColor: palette.paperBg,
          borderColor: palette.borderColor,
        }}
      >
        {/* Grid background */}
        <rect
          x={0}
          y={0}
          width={gridWidthMm}
          height={gridHeightMm}
          fill={palette.paperBg}
          stroke={palette.majorGrid}
          strokeWidth={1.6}
        />

        {/* 20 mm major squares */}
        {Array.from({ length: majorCols - 1 }, (_, i) => {
          const x = (i + 1) * majorStepMm;
          return (
            <line
              key={`vx-${x}`}
              x1={x}
              y1={0}
              x2={x}
              y2={gridHeightMm}
              stroke={palette.majorGrid}
              strokeWidth={0.7}
              strokeOpacity={0.55}
            />
          );
        })}
        {Array.from({ length: majorRows - 1 }, (_, i) => {
          const y = (i + 1) * majorStepMm;
          return (
            <line
              key={`hy-${y}`}
              x1={0}
              y1={y}
              x2={gridWidthMm}
              y2={y}
              stroke={palette.majorGrid}
              strokeWidth={0.7}
              strokeOpacity={0.55}
            />
          );
        })}

        {/* Data range box (shows overflow if scale is too large) */}
        <rect
          x={rectX}
          y={rectY}
          width={rectW}
          height={rectH}
          fill={bothFit ? '#1F5FBF' : '#D9534F'}
          fillOpacity={0.14}
          stroke={bothFit ? '#1F5FBF' : '#D9534F'}
          strokeWidth={2}
          strokeDasharray={bothFit ? undefined : '5 3'}
        />

        {/* Placed X and Y axes */}
        {originYmm >= 0 && originYmm <= gridHeightMm && (
          <line
            x1={0}
            y1={originYmm}
            x2={gridWidthMm}
            y2={originYmm}
            stroke={palette.axisColor}
            strokeWidth={1.8}
          />
        )}
        {originXmm >= 0 && originXmm <= gridWidthMm && (
          <line
            x1={originXmm}
            y1={0}
            x2={originXmm}
            y2={gridHeightMm}
            stroke={palette.axisColor}
            strokeWidth={1.8}
          />
        )}

        {/* Origin dot */}
        <circle
          cx={originXmm}
          cy={originYmm}
          r={3.2}
          fill={palette.axisColor}
        />

        {/* Plotted points preview */}
        {points.map((pt) => {
          const pos = graphToMm({ x: pt.x, y: pt.y }, coordCfg);
          const inside =
            pos.xMm >= 0 &&
            pos.xMm <= gridWidthMm &&
            pos.yMm >= 0 &&
            pos.yMm <= gridHeightMm;
          return (
            <circle
              key={pt.id}
              cx={pos.xMm}
              cy={pos.yMm}
              r={3}
              fill={inside ? pt.color : '#D9534F'}
              stroke="#FFFFFF"
              strokeWidth={0.8}
            />
          );
        })}
      </svg>
    </div>
  );
}

function buildDefaultCompareSlots(analysis: ScaleLabAnalysis): CompareSlot[] {
  const xCands = analysis.xReport.candidates;
  const yCands = analysis.yReport.candidates;

  const xRecIdx = Math.max(0, xCands.findIndex((c) => c.isRecommended));
  const yRecIdx = Math.max(0, yCands.findIndex((c) => c.isRecommended));

  const xTooLarge =
    xCands.find((c) => c.status === 'Too large') ??
    xCands[Math.max(0, xRecIdx - 1)] ??
    analysis.xReport.recommended;
  const yTooLarge =
    yCands.find((c) => c.status === 'Too large') ??
    yCands[Math.max(0, yRecIdx - 1)] ??
    analysis.yReport.recommended;

  const xTooSmall =
    xCands.find((c) => c.status === 'Too small') ??
    xCands[Math.min(xCands.length - 1, xRecIdx + 2)] ??
    analysis.xReport.recommended;
  const yTooSmall =
    yCands.find((c) => c.status === 'Too small') ??
    yCands[Math.min(yCands.length - 1, yRecIdx + 2)] ??
    analysis.yReport.recommended;

  return [
    {
      id: 'slot-too-large',
      title: 'Option 1 (Spread / Too large)',
      xUnitsPerCm: xTooLarge.unitsPerCm,
      yUnitsPerCm: yTooLarge.unitsPerCm,
    },
    {
      id: 'slot-recommended',
      title: 'Option 2 (Recommended)',
      xUnitsPerCm: analysis.xReport.recommended.unitsPerCm,
      yUnitsPerCm: analysis.yReport.recommended.unitsPerCm,
    },
    {
      id: 'slot-too-small',
      title: 'Option 3 (Compact / Too small)',
      xUnitsPerCm: xTooSmall.unitsPerCm,
      yUnitsPerCm: yTooSmall.unitsPerCm,
    },
  ];
}

export function ScaleLabDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const appearance = useAppStore((s) => s.appearance);
  const applyScaleLabConfig = useAppStore((s) => s.applyScaleLabConfig);
  const scaleLabPrefillRange = useAppStore((s) => s.scaleLabPrefillRange);
  const clearScaleLabPrefillRange = useAppStore((s) => s.clearScaleLabPrefillRange);

  const palette = resolveThemePalette(appearance);
  const graphPage = resolveActiveGraphPage(notebook, activeGraphPageId);

  const [xMinDraft, setXMinDraft] = useState('-5');
  const [xMaxDraft, setXMaxDraft] = useState('5');
  const [yMinDraft, setYMinDraft] = useState('-20');
  const [yMaxDraft, setYMaxDraft] = useState('20');
  const [pointsNotice, setPointsNotice] = useState<string | null>(null);

  const [paperChoice, setPaperChoice] = useState<LabPaperChoice>('current');
  const [customWidthDraft, setCustomWidthDraft] = useState('210');
  const [customHeightDraft, setCustomHeightDraft] = useState('297');
  const [syncRuledPage, setSyncRuledPage] = useState(true);

  const [activeTab, setActiveTab] = useState<LabTab>('alternatives');
  const [guidedStep, setGuidedStep] = useState(0);
  const [compareSlots, setCompareSlots] = useState<CompareSlot[]>([]);
  const [compareCustomized, setCompareCustomized] = useState(false);

  const plottedPoints = useMemo<PlottedPointObject[]>(() => {
    if (!graphPage || graphPage.kind !== 'graph') return [];
    return graphPage.objects.filter(
      (obj): obj is PlottedPointObject => obj.kind === 'point',
    );
  }, [graphPage]);

  // Reset transient notices (or apply prefilled data bounds) when opened
  useEffect(() => {
    if (activeModal !== 'scale-lab') {
      setPointsNotice((prev) => (prev === null ? prev : null));
      return;
    }
    if (graphPage && graphPage.kind === 'graph') {
      if (scaleLabPrefillRange) {
        setXMinDraft(formatCleanNumber(scaleLabPrefillRange.xMin));
        setXMaxDraft(formatCleanNumber(scaleLabPrefillRange.xMax));
        setYMinDraft(formatCleanNumber(scaleLabPrefillRange.yMin));
        setYMaxDraft(formatCleanNumber(scaleLabPrefillRange.yMax));
        setPointsNotice('Loaded range from your out-of-bounds data points.');
        setCompareCustomized(false);
        clearScaleLabPrefillRange();
      }
      setCustomWidthDraft(formatCleanNumber(graphPage.config.pageWidthMm));
      setCustomHeightDraft(formatCleanNumber(graphPage.config.pageHeightMm));
    }
  }, [activeModal, clearScaleLabPrefillRange, graphPage, scaleLabPrefillRange]);

  const targetPaper = useMemo<{
    geometry: PaperGeometry | null;
    error: string | null;
    label: string;
    isCurrent: boolean;
  }>(() => {
    if (!graphPage || graphPage.kind !== 'graph') {
      return { geometry: null, error: null, label: 'A4 portrait', isCurrent: true };
    }
    const cfg = graphPage.config;
    if (paperChoice === 'current') {
      return {
        geometry: {
          paperPreset: cfg.paperPreset,
          paperOrientation: cfg.paperOrientation,
          pageWidthMm: cfg.pageWidthMm,
          pageHeightMm: cfg.pageHeightMm,
          gridWidthMm: cfg.gridWidthMm,
          gridHeightMm: cfg.gridHeightMm,
          gridOffsetXmm: cfg.gridOffsetXmm,
          gridOffsetYmm: cfg.gridOffsetYmm,
        },
        error: null,
        label: `Current (${cfg.paperPreset === 'large-canvas' ? 'Large canvas' : `${cfg.paperPreset} ${cfg.paperOrientation}`}, ${formatCleanNumber(cfg.gridWidthMm)} × ${formatCleanNumber(cfg.gridHeightMm)} mm grid)`,
        isCurrent: true,
      };
    }
    if (paperChoice === 'a4-portrait') {
      return {
        geometry: computePaperGeometry('A4', 'portrait'),
        error: null,
        label: 'A4 portrait (180 × 260 mm grid)',
        isCurrent: false,
      };
    }
    if (paperChoice === 'a4-landscape') {
      return {
        geometry: computePaperGeometry('A4', 'landscape'),
        error: null,
        label: 'A4 landscape (260 × 180 mm grid)',
        isCurrent: false,
      };
    }
    if (paperChoice === 'a3-portrait') {
      return {
        geometry: computePaperGeometry('A3', 'portrait'),
        error: null,
        label: 'A3 portrait (260 × 380 mm grid)',
        isCurrent: false,
      };
    }
    if (paperChoice === 'a3-landscape') {
      return {
        geometry: computePaperGeometry('A3', 'landscape'),
        error: null,
        label: 'A3 landscape (380 × 260 mm grid)',
        isCurrent: false,
      };
    }
    const res = validateCustomPaperSize(customWidthDraft, customHeightDraft);
    if (!res.ok) {
      return {
        geometry: null,
        error: res.error,
        label: 'Custom paper',
        isCurrent: false,
      };
    }
    const geom = computePaperGeometry(
      'custom',
      res.value.widthMm >= res.value.heightMm ? 'landscape' : 'portrait',
      res.value.widthMm,
      res.value.heightMm,
    );
    return {
      geometry: geom,
      error: null,
      label: `Custom (${formatCleanNumber(geom.gridWidthMm)} × ${formatCleanNumber(geom.gridHeightMm)} mm grid)`,
      isCurrent: false,
    };
  }, [customHeightDraft, customWidthDraft, graphPage, paperChoice]);

  const rangeValidation = useMemo(
    () => validateScaleLabRange(xMinDraft, xMaxDraft, yMinDraft, yMaxDraft),
    [xMinDraft, xMaxDraft, yMinDraft, yMaxDraft],
  );

  const analysis = useMemo<ScaleLabAnalysis | null>(() => {
    if (!graphPage || graphPage.kind !== 'graph') return null;
    if (!rangeValidation.ok || !targetPaper.geometry) return null;
    return analyzeScaleLab(
      rangeValidation.value,
      targetPaper.geometry.gridWidthMm,
      targetPaper.geometry.gridHeightMm,
      graphPage.config.majorStepMm,
    );
  }, [graphPage, rangeValidation, targetPaper.geometry]);

  // Keep default comparison slots synchronised with range/paper until user edits them
  useEffect(() => {
    if (analysis && (!compareCustomized || compareSlots.length === 0)) {
      setCompareSlots(buildDefaultCompareSlots(analysis));
    }
  }, [analysis, compareCustomized, compareSlots.length]);

  if (activeModal !== 'scale-lab' || !graphPage || graphPage.kind !== 'graph') {
    return null;
  }

  const handleUsePlottedPoints = () => {
    const combined: PlottedPointObject[] = [...plottedPoints];
    const seenRowIds = new Set(
      plottedPoints.map((p) => p.tableRowId).filter((id): id is string => Boolean(id)),
    );
    if (graphPage.dataTable) {
      for (const row of graphPage.dataTable.rows) {
        if (!seenRowIds.has(row.id) && row.xNum !== null && row.yNum !== null) {
          combined.push({
            id: `tmp-${row.id}`,
            kind: 'point',
            zIndex: 0,
            createdAt: '',
            x: row.xNum,
            y: row.yNum,
            label: row.label,
            color: '#0072B2',
            marker: 'cross',
            showCoordinates: false,
          });
        }
      }
    }
    const res = extractRangeFromPlottedPoints(combined);
    if (!res.ok) {
      setPointsNotice(res.error);
      return;
    }
    setXMinDraft(formatCleanNumber(res.value.xMin));
    setXMaxDraft(formatCleanNumber(res.value.xMax));
    setYMinDraft(formatCleanNumber(res.value.yMin));
    setYMaxDraft(formatCleanNumber(res.value.yMax));
    setPointsNotice(
      res.value.padded
        ? `Loaded range from ${combined.length} point(s) (single-value axis padded by ±1).`
        : `Loaded range from ${combined.length} point(s).`,
    );
    setCompareCustomized(false);
  };

  const handleApplyScales = (
    scaleX: { cm: number; units: number },
    scaleY: { cm: number; units: number },
    originXmm: number,
    originYmm: number,
    label: string,
  ) => {
    applyScaleLabConfig(graphPage.id, {
      scaleX,
      scaleY,
      originMm: { x: originXmm, y: originYmm },
      paperGeometry: targetPaper.geometry ?? undefined,
      syncRuledPage,
      label,
    });
    setActiveModal('none');
  };

  const handleAddCompareSlot = () => {
    if (!analysis || compareSlots.length >= 3) return;
    setCompareCustomized(true);
    setCompareSlots((prev) => [
      ...prev,
      {
        id: `slot-${Date.now()}`,
        title: `Option ${prev.length + 1}`,
        xUnitsPerCm: analysis.xReport.recommended.unitsPerCm,
        yUnitsPerCm: analysis.yReport.recommended.unitsPerCm,
      },
    ]);
  };

  const handleRemoveCompareSlot = (id: string) => {
    if (compareSlots.length <= 1) return;
    setCompareCustomized(true);
    setCompareSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleResetCompare = () => {
    if (!analysis) return;
    setCompareCustomized(false);
    setCompareSlots(buildDefaultCompareSlots(analysis));
  };

  const updateCompareSlotAxis = (id: string, axis: 'x' | 'y', unitsPerCm: number) => {
    setCompareCustomized(true);
    setCompareSlots((prev) =>
      prev.map((slot) =>
        slot.id === id
          ? {
              ...slot,
              title: 'Custom comparison',
              xUnitsPerCm: axis === 'x' ? unitsPerCm : slot.xUnitsPerCm,
              yUnitsPerCm: axis === 'y' ? unitsPerCm : slot.yUnitsPerCm,
            }
          : slot,
      ),
    );
  };

  const majorCols = targetPaper.geometry
    ? Math.round(targetPaper.geometry.gridWidthMm / graphPage.config.majorStepMm)
    : 9;
  const majorRows = targetPaper.geometry
    ? Math.round(targetPaper.geometry.gridHeightMm / graphPage.config.majorStepMm)
    : 13;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scale laboratory"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-2 sm:p-4"
      onClick={() => setActiveModal('none')}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded border shadow-xl"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5" style={{ color: palette.accent }} aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold">Scale laboratory</h2>
              <p className="text-xs" style={{ color: palette.textMuted }}>
                Find, compare and verify exam-ready scales using 1, 2, 2.5 and 5 × 10ⁿ units per cm
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close scale laboratory"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Workspace */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Task 1: Range & Paper Inputs */}
          <section
            aria-label="Data range and paper inputs"
            className="rounded border p-3.5"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Min / Max X and Y */}
              <div className="lg:col-span-7">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">1. Data range</h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleUsePlottedPoints}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded border px-2.5 text-xs font-bold hover:opacity-90"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.accent,
                      }}
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      Use plotted points ({plottedPoints.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setXMinDraft('-5');
                        setXMaxDraft('5');
                        setYMinDraft('-20');
                        setYMaxDraft('20');
                        setPointsNotice(null);
                        setCompareCustomized(false);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded border px-2.5 text-xs font-bold hover:opacity-90"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    >
                      Example (-5..5, -20..20)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    <span>X minimum</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={xMinDraft}
                      onChange={(e) => {
                        setXMinDraft(e.target.value);
                        setPointsNotice(null);
                        setCompareCustomized(false);
                      }}
                      className="min-h-[42px] rounded border px-2.5 text-sm font-bold tabular-nums"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: !rangeValidation.ok ? '#D9534F' : palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    <span>X maximum</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={xMaxDraft}
                      onChange={(e) => {
                        setXMaxDraft(e.target.value);
                        setPointsNotice(null);
                        setCompareCustomized(false);
                      }}
                      className="min-h-[42px] rounded border px-2.5 text-sm font-bold tabular-nums"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: !rangeValidation.ok ? '#D9534F' : palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    <span>Y minimum</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={yMinDraft}
                      onChange={(e) => {
                        setYMinDraft(e.target.value);
                        setPointsNotice(null);
                        setCompareCustomized(false);
                      }}
                      className="min-h-[42px] rounded border px-2.5 text-sm font-bold tabular-nums"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: !rangeValidation.ok ? '#D9534F' : palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    <span>Y maximum</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={yMaxDraft}
                      onChange={(e) => {
                        setYMaxDraft(e.target.value);
                        setPointsNotice(null);
                        setCompareCustomized(false);
                      }}
                      className="min-h-[42px] rounded border px-2.5 text-sm font-bold tabular-nums"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: !rangeValidation.ok ? '#D9534F' : palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    />
                  </label>
                </div>

                {pointsNotice && (
                  <p className="mt-2 text-xs font-medium" style={{ color: palette.accent }}>
                    {pointsNotice}
                  </p>
                )}

                {!rangeValidation.ok && (
                  <div
                    role="alert"
                    className="mt-2.5 flex items-start gap-2 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-3 py-2 text-xs font-medium text-[#B42318]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{rangeValidation.error}</span>
                  </div>
                )}
              </div>

              {/* Paper Size Selection */}
              <div className="lg:col-span-5">
                <h3 className="mb-2 text-sm font-bold">2. Graph paper size</h3>
                <label className="block text-xs font-bold">
                  <span className="sr-only">Choose paper size</span>
                  <select
                    value={paperChoice}
                    onChange={(e) => {
                      setPaperChoice(e.target.value as LabPaperChoice);
                      setCompareCustomized(false);
                    }}
                    className="min-h-[42px] w-full rounded border px-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: palette.surfaceBg,
                      borderColor: palette.borderColor,
                      color: palette.textPrimary,
                    }}
                  >
                    <option value="current">
                      Current sheet ({graphPage.config.paperPreset === 'large-canvas'
                        ? 'Large canvas'
                        : `${graphPage.config.paperPreset} ${graphPage.config.paperOrientation}`}
                      , {formatCleanNumber(graphPage.config.gridWidthMm)} ×{' '}
                      {formatCleanNumber(graphPage.config.gridHeightMm)} mm grid)
                    </option>
                    <option value="a4-portrait">A4 portrait (180 × 260 mm grid)</option>
                    <option value="a4-landscape">A4 landscape (260 × 180 mm grid)</option>
                    <option value="a3-portrait">A3 portrait (260 × 380 mm grid)</option>
                    <option value="a3-landscape">A3 landscape (380 × 260 mm grid)</option>
                    <option value="custom">Custom size (mm)</option>
                  </select>
                </label>

                {paperChoice === 'custom' && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1 text-xs font-bold">
                      <span>Width (mm)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={customWidthDraft}
                        onChange={(e) => {
                          setCustomWidthDraft(e.target.value);
                          setCompareCustomized(false);
                        }}
                        className="min-h-[38px] rounded border px-2 text-xs font-bold tabular-nums"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: targetPaper.error ? '#D9534F' : palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-bold">
                      <span>Height (mm)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={customHeightDraft}
                        onChange={(e) => {
                          setCustomHeightDraft(e.target.value);
                          setCompareCustomized(false);
                        }}
                        className="min-h-[38px] rounded border px-2 text-xs font-bold tabular-nums"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: targetPaper.error ? '#D9534F' : palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      />
                    </label>
                  </div>
                )}

                {targetPaper.error && (
                  <div
                    role="alert"
                    className="mt-2 flex items-start gap-1.5 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-2.5 py-1.5 text-xs font-medium text-[#B42318]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{targetPaper.error}</span>
                  </div>
                )}

                {!targetPaper.isCurrent && !targetPaper.error && (
                  <label className="mt-2 flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={syncRuledPage}
                      onChange={(e) => setSyncRuledPage(e.target.checked)}
                      className="h-4 w-4 accent-[#1F5FBF]"
                    />
                    Also resize writing page to match paper size
                  </label>
                )}
              </div>
            </div>
          </section>

          {/* Recommendation Banner + Tabs */}
          {analysis && (
            <>
              <section
                aria-label="Recommended scales"
                className="flex flex-wrap items-center justify-between gap-3 rounded border p-3.5"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.accent,
                }}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
                      Recommended scale
                    </span>
                    <StatusBadge status={analysis.xReport.recommended.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold tabular-nums">
                    <span>X: {analysis.xReport.recommended.scaleLabel}</span>
                    <span>Y: {analysis.yReport.recommended.scaleLabel}</span>
                  </div>
                  <p className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
                    Origin on major gridline at ({formatCleanNumber(analysis.xReport.recommended.recommendedOriginMm)} mm,{' '}
                    {formatCleanNumber(analysis.yReport.recommended.recommendedOriginMm)} mm) · Visible range: X{' '}
                    {formatCleanNumber(analysis.xReport.recommended.visibleMin)} to{' '}
                    {formatCleanNumber(analysis.xReport.recommended.visibleMax)}, Y{' '}
                    {formatCleanNumber(analysis.yReport.recommended.visibleMin)} to{' '}
                    {formatCleanNumber(analysis.yReport.recommended.visibleMax)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyScales(
                      analysis.xReport.recommended.scale,
                      analysis.yReport.recommended.scale,
                      analysis.xReport.recommended.recommendedOriginMm,
                      analysis.yReport.recommended.recommendedOriginMm,
                      `Apply Scale Lab recommendation (${analysis.xReport.recommended.scaleLabel}; ${analysis.yReport.recommended.scaleLabel})`,
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded px-4 py-2 text-sm font-bold hover:opacity-95"
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.accentContrast,
                  }}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Apply this scale
                </button>
              </section>

              {/* Mode Tabs */}
              <div
                role="tablist"
                aria-label="Scale laboratory views"
                className="flex flex-wrap gap-1 border-b pb-2"
                style={{ borderColor: palette.borderColor }}
              >
                {(
                  [
                    { id: 'alternatives', label: 'Scale alternatives' },
                    { id: 'compare', label: `Compare (${Math.min(3, compareSlots.length)} of 3)` },
                    { id: 'guided', label: 'Guided demonstration' },
                  ] as Array<{ id: LabTab; label: string }>
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className="min-h-[44px] rounded border px-4 text-xs font-bold transition-colors"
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
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: Alternatives */}
              {activeTab === 'alternatives' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {[analysis.xReport, analysis.yReport].map((report) => (
                    <div
                      key={report.axis}
                      className="rounded border p-3"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                      }}
                    >
                      <div className="mb-2.5 flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-bold">
                          {report.axis === 'x' ? 'Horizontal (X-axis)' : 'Vertical (Y-axis)'} candidates
                        </h3>
                        <span className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
                          Grid: {report.gridCm.toFixed(1)} cm · Data: {formatCleanNumber(report.dataMin)} to{' '}
                          {formatCleanNumber(report.dataMax)}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {report.candidates.map((cand) => (
                          <div
                            key={`${report.axis}-${cand.unitsPerCm}`}
                            className="rounded border p-2.5"
                            style={{
                              backgroundColor: palette.surfaceBg,
                              borderColor: cand.isRecommended ? palette.accent : palette.borderColor,
                            }}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold tabular-nums">{cand.scaleLabel}</span>
                                {cand.isRecommended && (
                                  <span
                                    className="text-[11px] font-bold uppercase"
                                    style={{ color: palette.accent }}
                                  >
                                    Best fit
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold tabular-nums" style={{ color: palette.textMuted }}>
                                  {cand.neededCm.toFixed(1)} cm / {cand.gridCm.toFixed(1)} cm
                                </span>
                                <StatusBadge status={cand.status} />
                              </div>
                            </div>
                            <p className="mt-1 text-xs" style={{ color: palette.textMuted }}>
                              {cand.reason}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 2: Side-by-side comparison (up to 3) */}
              {activeTab === 'compare' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs" style={{ color: palette.textMuted }}>
                      Compare up to three scale choices side by side using your exact range ({formatCleanNumber(analysis.range.xMin)}..{formatCleanNumber(analysis.range.xMax)}, {formatCleanNumber(analysis.range.yMin)}..{formatCleanNumber(analysis.range.yMax)}).
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {compareSlots.length < 3 && (
                        <button
                          type="button"
                          onClick={handleAddCompareSlot}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded border px-3 text-xs font-bold"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                            color: palette.accent,
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add scale
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleResetCompare}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded border px-3 text-xs font-bold"
                        style={{
                          backgroundColor: palette.surfaceAltBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset 3-way example
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {compareSlots.slice(0, 3).map((slot, idx) => {
                      const xEval = evaluateAxisCandidate(
                        'x',
                        analysis.range.xMin,
                        analysis.range.xMax,
                        analysis.xReport.gridCm,
                        analysis.xReport.majorStepCm,
                        slot.xUnitsPerCm,
                        Math.abs(slot.xUnitsPerCm - analysis.xReport.recommended.unitsPerCm) < 1e-9,
                      );
                      const yEval = evaluateAxisCandidate(
                        'y',
                        analysis.range.yMin,
                        analysis.range.yMax,
                        analysis.yReport.gridCm,
                        analysis.yReport.majorStepCm,
                        slot.yUnitsPerCm,
                        Math.abs(slot.yUnitsPerCm - analysis.yReport.recommended.unitsPerCm) < 1e-9,
                      );

                      return (
                        <div
                          key={slot.id}
                          className="flex flex-col justify-between rounded border p-3"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor:
                              xEval.isRecommended && yEval.isRecommended
                                ? palette.accent
                                : palette.borderColor,
                          }}
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold">
                                Scale {idx + 1}
                                {xEval.isRecommended && yEval.isRecommended ? ' · Recommended' : ''}
                              </span>
                              {compareSlots.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCompareSlot(slot.id)}
                                  aria-label={`Remove scale ${idx + 1}`}
                                  className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded hover:opacity-75"
                                  style={{ color: palette.textMuted }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>

                            {/* Axis scale selectors for this comparison slot */}
                            <div className="space-y-1.5 text-xs">
                              <label className="block">
                                <span className="mb-0.5 block font-bold">X scale</span>
                                <select
                                  value={String(slot.xUnitsPerCm)}
                                  onChange={(e) =>
                                    updateCompareSlotAxis(slot.id, 'x', Number(e.target.value))
                                  }
                                  className="min-h-[38px] w-full rounded border px-2 text-xs font-bold"
                                  style={{
                                    backgroundColor: palette.surfaceBg,
                                    borderColor: palette.borderColor,
                                    color: palette.textPrimary,
                                  }}
                                >
                                  {analysis.xReport.candidates.map((c) => (
                                    <option key={c.unitsPerCm} value={String(c.unitsPerCm)}>
                                      {c.scaleLabel} ({c.status})
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="block">
                                <span className="mb-0.5 block font-bold">Y scale</span>
                                <select
                                  value={String(slot.yUnitsPerCm)}
                                  onChange={(e) =>
                                    updateCompareSlotAxis(slot.id, 'y', Number(e.target.value))
                                  }
                                  className="min-h-[38px] w-full rounded border px-2 text-xs font-bold"
                                  style={{
                                    backgroundColor: palette.surfaceBg,
                                    borderColor: palette.borderColor,
                                    color: palette.textPrimary,
                                  }}
                                >
                                  {analysis.yReport.candidates.map((c) => (
                                    <option key={c.unitsPerCm} value={String(c.unitsPerCm)}>
                                      {c.scaleLabel} ({c.status})
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>

                            {/* Scaled mini graph paper preview */}
                            <MiniScalePreview
                              gridWidthMm={analysis.gridWidthMm}
                              gridHeightMm={analysis.gridHeightMm}
                              majorStepMm={analysis.majorStepMm}
                              xEval={xEval}
                              yEval={yEval}
                              range={analysis.range}
                              points={plottedPoints}
                              palette={palette}
                            />

                            {/* Metrics */}
                            <div className="space-y-1.5 text-xs tabular-nums">
                              <div className="flex items-center justify-between gap-2">
                                <span>
                                  X: <strong>{xEval.neededCm.toFixed(1)} cm</strong> ({Math.round(xEval.coveragePct)}%)
                                </span>
                                <StatusBadge status={xEval.status} />
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span>
                                  Y: <strong>{yEval.neededCm.toFixed(1)} cm</strong> ({Math.round(yEval.coveragePct)}%)
                                </span>
                                <StatusBadge status={yEval.status} />
                              </div>
                              <p className="text-[11px]" style={{ color: palette.textMuted }}>
                                Origin: ({formatCleanNumber(xEval.recommendedOriginMm)} mm,{' '}
                                {formatCleanNumber(yEval.recommendedOriginMm)} mm)
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleApplyScales(
                                xEval.scale,
                                yEval.scale,
                                xEval.recommendedOriginMm,
                                yEval.recommendedOriginMm,
                                `Apply compared scale (${xEval.scaleLabel}; ${yEval.scaleLabel})`,
                              )
                            }
                            className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded border px-3 text-xs font-bold hover:opacity-90"
                            style={
                              xEval.fits && yEval.fits
                                ? {
                                    backgroundColor: palette.accent,
                                    borderColor: palette.accent,
                                    color: palette.accentContrast,
                                  }
                                : {
                                    backgroundColor: palette.surfaceBg,
                                    borderColor: palette.borderColor,
                                    color: palette.textPrimary,
                                  }
                            }
                          >
                            {xEval.fits && yEval.fits ? 'Apply this scale' : 'Apply anyway (clips edge)'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: Guided demonstration */}
              {activeTab === 'guided' && (
                <div
                  className="rounded border p-4"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  {/* Step Header & Progress */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: palette.borderColor }}>
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
                        Step {guidedStep + 1} of {GUIDED_STEPS.length}
                      </span>
                      <h3 className="text-base font-bold">{GUIDED_STEPS[guidedStep]}</h3>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {GUIDED_STEPS.map((title, i) => (
                        <button
                          key={title}
                          type="button"
                          onClick={() => setGuidedStep(i)}
                          aria-label={`Go to step ${i + 1}: ${title}`}
                          className="min-h-[34px] min-w-[34px] rounded border px-2 text-xs font-bold tabular-nums"
                          style={
                            guidedStep === i
                              ? {
                                  backgroundColor: palette.accent,
                                  borderColor: palette.accent,
                                  color: palette.accentContrast,
                                }
                              : {
                                  backgroundColor: palette.surfaceBg,
                                  borderColor: palette.borderColor,
                                  color: palette.textPrimary,
                                }
                          }
                        >
                          {i + 1}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step Body */}
                  <div className="mt-4 min-h-[190px] space-y-3 text-sm leading-relaxed tabular-nums">
                    {guidedStep === 0 && (
                      <>
                        <p>
                          First, find how far the values reach on either side of 0 (so the origin and all data fit on the paper):
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded border p-3" style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}>
                            <p className="font-bold">Horizontal (X-axis)</p>
                            <p className="mt-1 text-xs" style={{ color: palette.textMuted }}>
                              From {formatCleanNumber(analysis.range.xMin)} to {formatCleanNumber(analysis.range.xMax)}
                            </p>
                            <p className="mt-1 text-sm font-bold">
                              Negative side: {formatCleanNumber(Math.max(0, -analysis.range.xMin))} units · Positive side:{' '}
                              {formatCleanNumber(Math.max(0, analysis.range.xMax))} units
                            </p>
                            <p className="text-xs">
                              Total span from origin: <strong>{formatCleanNumber(Math.max(0, -analysis.range.xMin) + Math.max(0, analysis.range.xMax))} units</strong>
                            </p>
                          </div>
                          <div className="rounded border p-3" style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}>
                            <p className="font-bold">Vertical (Y-axis)</p>
                            <p className="mt-1 text-xs" style={{ color: palette.textMuted }}>
                              From {formatCleanNumber(analysis.range.yMin)} to {formatCleanNumber(analysis.range.yMax)}
                            </p>
                            <p className="mt-1 text-sm font-bold">
                              Negative side: {formatCleanNumber(Math.max(0, -analysis.range.yMin))} units · Positive side:{' '}
                              {formatCleanNumber(Math.max(0, analysis.range.yMax))} units
                            </p>
                            <p className="text-xs">
                              Total span from origin: <strong>{formatCleanNumber(Math.max(0, -analysis.range.yMin) + Math.max(0, analysis.range.yMax))} units</strong>
                            </p>
                          </div>
                        </div>
                      </>
                    )}

                    {guidedStep === 1 && (
                      <>
                        <p>
                          Count the usable grid area on your <strong>{targetPaper.label}</strong>:
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded border p-3" style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}>
                            <p className="font-bold">Grid width (X)</p>
                            <p className="mt-1 text-lg font-bold" style={{ color: palette.accent }}>
                              {analysis.xReport.gridCm.toFixed(1)} cm ({formatCleanNumber(analysis.gridWidthMm)} mm)
                            </p>
                            <p className="text-xs" style={{ color: palette.textMuted }}>
                              Equals {majorCols} major squares (each 2 cm wide)
                            </p>
                          </div>
                          <div className="rounded border p-3" style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}>
                            <p className="font-bold">Grid height (Y)</p>
                            <p className="mt-1 text-lg font-bold" style={{ color: palette.accent }}>
                              {analysis.yReport.gridCm.toFixed(1)} cm ({formatCleanNumber(analysis.gridHeightMm)} mm)
                            </p>
                            <p className="text-xs" style={{ color: palette.textMuted }}>
                              Equals {majorRows} major squares (each 2 cm tall)
                            </p>
                          </div>
                        </div>
                      </>
                    )}

                    {guidedStep === 2 && (
                      <>
                        <p>
                          Divide each axis&apos;s total unit span by the available centimetres on the grid to find the bare minimum units per centimetre:
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded border p-3" style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}>
                            <p className="font-bold">X minimum units per cm</p>
                            <p className="mt-1 font-mono text-sm">
                              {formatCleanNumber(Math.max(0, -analysis.range.xMin) + Math.max(0, analysis.range.xMax))} units ÷{' '}
                              {analysis.xReport.gridCm.toFixed(1)} cm ={' '}
                              <strong>{analysis.xReport.rawMinUnitsPerCm.toFixed(3)} units/cm</strong>
                            </p>
                          </div>
                          <div className="rounded border p-3" style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}>
                            <p className="font-bold">Y minimum units per cm</p>
                            <p className="mt-1 font-mono text-sm">
                              {formatCleanNumber(Math.max(0, -analysis.range.yMin) + Math.max(0, analysis.range.yMax))} units ÷{' '}
                              {analysis.yReport.gridCm.toFixed(1)} cm ={' '}
                              <strong>{analysis.yReport.rawMinUnitsPerCm.toFixed(3)} units/cm</strong>
                            </p>
                          </div>
                        </div>
                      </>
                    )}

                    {guidedStep === 3 && (
                      <>
                        <p>
                          Always round <strong>up</strong> to a convenient exam value from <strong>1, 2, 2.5 or 5 × 10ⁿ</strong> units per cm so every minor 2 mm square stays easy to read—and verify it still fits with the origin on a 2 cm major gridline:
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {[analysis.xReport, analysis.yReport].map((rep) => (
                            <div
                              key={rep.axis}
                              className="rounded border p-3"
                              style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
                            >
                              <p className="font-bold">
                                {rep.axis.toUpperCase()}-axis (raw ≥ {rep.rawMinUnitsPerCm.toFixed(3)} u/cm)
                              </p>
                              <p className="mt-1 text-base font-bold" style={{ color: palette.accent }}>
                                Chosen: {rep.recommended.scaleLabel}
                              </p>
                              <p className="mt-1 text-xs" style={{ color: palette.textMuted }}>
                                {rep.recommended.reason}
                              </p>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {guidedStep === 4 && (
                      <>
                        <p>
                          Measure how many centimetres each side of 0 needs, then place the origin on a <strong>2 cm (20 mm) major gridline</strong>:
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded border p-3" style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}>
                            <p className="font-bold">Place vertical axis (X = 0)</p>
                            <p className="mt-1 text-xs">
                              Needs <strong>{analysis.xReport.recommended.negNeededCm.toFixed(1)} cm</strong> to the left and{' '}
                              <strong>{analysis.xReport.recommended.posNeededCm.toFixed(1)} cm</strong> to the right.
                            </p>
                            <p className="mt-1 text-sm font-bold" style={{ color: palette.accent }}>
                              Place at X = {formatCleanNumber(analysis.xReport.recommended.recommendedOriginMm / 10)} cm (
                              {formatCleanNumber(analysis.xReport.recommended.recommendedOriginMm)} mm) from left edge
                            </p>
                          </div>
                          <div className="rounded border p-3" style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}>
                            <p className="font-bold">Place horizontal axis (Y = 0)</p>
                            <p className="mt-1 text-xs">
                              Needs <strong>{analysis.yReport.recommended.posNeededCm.toFixed(1)} cm</strong> above and{' '}
                              <strong>{analysis.yReport.recommended.negNeededCm.toFixed(1)} cm</strong> below.
                            </p>
                            <p className="mt-1 text-sm font-bold" style={{ color: palette.accent }}>
                              Place at Y = {formatCleanNumber(analysis.yReport.recommended.recommendedOriginMm / 10)} cm (
                              {formatCleanNumber(analysis.yReport.recommended.recommendedOriginMm)} mm) from top edge
                            </p>
                          </div>
                        </div>
                      </>
                    )}

                    {guidedStep === 5 && (
                      <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <p className="font-bold">Final check before plotting:</p>
                          <ul className="list-disc space-y-1 pl-5 text-xs">
                            <li>
                              <strong>X scale:</strong> {analysis.xReport.recommended.scaleLabel} (covers{' '}
                              {formatCleanNumber(analysis.xReport.recommended.visibleMin)} to{' '}
                              {formatCleanNumber(analysis.xReport.recommended.visibleMax)})
                            </li>
                            <li>
                              <strong>Y scale:</strong> {analysis.yReport.recommended.scaleLabel} (covers{' '}
                              {formatCleanNumber(analysis.yReport.recommended.visibleMin)} to{' '}
                              {formatCleanNumber(analysis.yReport.recommended.visibleMax)})
                            </li>
                            <li>
                              <strong>Origin:</strong> ({formatCleanNumber(analysis.xReport.recommended.recommendedOriginMm)} mm,{' '}
                              {formatCleanNumber(analysis.yReport.recommended.recommendedOriginMm)} mm) on major gridlines
                            </li>
                          </ul>
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyScales(
                                analysis.xReport.recommended.scale,
                                analysis.yReport.recommended.scale,
                                analysis.xReport.recommended.recommendedOriginMm,
                                analysis.yReport.recommended.recommendedOriginMm,
                                `Apply Scale Lab recommendation (${analysis.xReport.recommended.scaleLabel}; ${analysis.yReport.recommended.scaleLabel})`,
                              )
                            }
                            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded px-4 py-2 text-sm font-bold"
                            style={{
                              backgroundColor: palette.accent,
                              color: palette.accentContrast,
                            }}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            Apply this scale
                          </button>
                        </div>

                        <MiniScalePreview
                          gridWidthMm={analysis.gridWidthMm}
                          gridHeightMm={analysis.gridHeightMm}
                          majorStepMm={analysis.majorStepMm}
                          xEval={analysis.xReport.recommended}
                          yEval={analysis.yReport.recommended}
                          range={analysis.range}
                          points={plottedPoints}
                          palette={palette}
                        />
                      </div>
                    )}
                  </div>

                  {/* Back / Next Controls */}
                  <div className="mt-4 flex items-center justify-between border-t pt-3" style={{ borderColor: palette.borderColor }}>
                    <button
                      type="button"
                      onClick={() => setGuidedStep((s) => Math.max(0, s - 1))}
                      disabled={guidedStep === 0}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded border px-4 text-xs font-bold disabled:opacity-40"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      Back
                    </button>
                    <span className="text-xs font-bold tabular-nums" style={{ color: palette.textMuted }}>
                      {guidedStep + 1} / {GUIDED_STEPS.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGuidedStep((s) => Math.min(GUIDED_STEPS.length - 1, s + 1))}
                      disabled={guidedStep === GUIDED_STEPS.length - 1}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded px-4 text-xs font-bold disabled:opacity-40"
                      style={{
                        backgroundColor: palette.accent,
                        color: palette.accentContrast,
                      }}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex justify-end border-t px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="min-h-[44px] rounded border px-4 text-sm font-bold"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
