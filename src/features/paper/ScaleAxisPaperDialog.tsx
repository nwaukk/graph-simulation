import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Check, FlaskConical, Maximize2, Sliders, X } from 'lucide-react';
import {
  computePaperGeometry,
  computeVisibleGraphRange,
  formatCleanNumber,
  formatScaleLabel,
  formatVisibleRangePair,
  SCALE_PRESETS,
  scalesEqual,
  validateCustomPaperSize,
  validateScaleInput,
  type OriginPresetId,
} from '../../core/scalesAndAxes';
import { resolveActiveGraphPage } from '../../core/notebooks';
import { resolveThemePalette } from '../../core/themes';
import type { AxisScale, PaperOrientation, PaperPresetId } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface AxisScaleColumnProps {
  axis: 'x' | 'y';
  currentScale: AxisScale;
  palette: ReturnType<typeof resolveThemePalette>;
  onSelectScale: (scale: AxisScale) => void;
}

function AxisScaleColumn({
  axis,
  currentScale,
  palette,
  onSelectScale,
}: AxisScaleColumnProps) {
  const [cmDraft, setCmDraft] = useState(formatCleanNumber(currentScale.cm));
  const [unitsDraft, setUnitsDraft] = useState(formatCleanNumber(currentScale.units));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCmDraft(formatCleanNumber(currentScale.cm));
    setUnitsDraft(formatCleanNumber(currentScale.units));
    setError(null);
  }, [currentScale.cm, currentScale.units]);

  const prominentPresets = SCALE_PRESETS.filter((p) => p.prominent);
  const standardPresets = SCALE_PRESETS.filter((p) => !p.prominent);

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateScaleInput(cmDraft, unitsDraft);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    onSelectScale(res.value);
  };

  return (
    <div
      className="rounded border p-3"
      style={{
        backgroundColor: palette.surfaceAltBg,
        borderColor: palette.borderColor,
      }}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold">{axis.toUpperCase()}-axis scale</h3>
        <span className="text-xs font-bold tabular-nums" style={{ color: palette.accent }}>
          {formatScaleLabel(currentScale)}
        </span>
      </div>

      {/* Prominent core exam scales */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {prominentPresets.map((preset) => {
          const active = scalesEqual(currentScale, preset.scale);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setError(null);
                onSelectScale(preset.scale);
              }}
              aria-pressed={active}
              className="flex min-h-[46px] items-center justify-between gap-2 rounded border px-3 py-2 text-left text-xs font-bold transition-colors"
              style={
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
                    }
              }
            >
              <span>{preset.label}</span>
              {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* Standard secondary presets */}
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {standardPresets.map((preset) => {
          const active = scalesEqual(currentScale, preset.scale);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setError(null);
                onSelectScale(preset.scale);
              }}
              aria-pressed={active}
              className="flex min-h-[44px] flex-col items-start justify-center rounded border px-2.5 py-1.5 text-left text-xs transition-colors"
              style={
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
                    }
              }
            >
              <span className="font-bold">{preset.label}</span>
              {preset.secondaryLabel && (
                <span
                  className="text-[11px]"
                  style={{ opacity: active ? 0.9 : 0.72 }}
                >
                  ({preset.secondaryLabel})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Custom scale input with validation */}
      <form onSubmit={handleApplyCustom} className="mt-3 border-t pt-2.5" style={{ borderColor: palette.borderColor }}>
        <p className="mb-1.5 text-xs font-bold">Custom {axis.toUpperCase()} scale</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor={`custom-${axis}-cm`}>
            {axis.toUpperCase()} scale centimetres
          </label>
          <input
            id={`custom-${axis}-cm`}
            type="text"
            inputMode="decimal"
            value={cmDraft}
            onChange={(e) => {
              setCmDraft(e.target.value);
              if (error) setError(null);
            }}
            placeholder="cm"
            className="min-h-[40px] w-16 rounded border px-2 text-xs font-bold tabular-nums"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: error ? '#D9534F' : palette.borderColor,
              color: palette.textPrimary,
            }}
          />
          <span className="text-xs font-bold">cm to</span>
          <label className="sr-only" htmlFor={`custom-${axis}-units`}>
            {axis.toUpperCase()} scale units
          </label>
          <input
            id={`custom-${axis}-units`}
            type="text"
            inputMode="decimal"
            value={unitsDraft}
            onChange={(e) => {
              setUnitsDraft(e.target.value);
              if (error) setError(null);
            }}
            placeholder="units"
            className="min-h-[40px] w-20 rounded border px-2 text-xs font-bold tabular-nums"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: error ? '#D9534F' : palette.borderColor,
              color: palette.textPrimary,
            }}
          />
          <span className="text-xs font-bold">units</span>
          <button
            type="submit"
            className="ml-auto min-h-[40px] rounded border px-3 text-xs font-bold"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.accent,
            }}
          >
            Apply
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-2 flex items-start gap-1.5 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-2.5 py-1.5 text-xs font-medium text-[#B42318]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </form>
    </div>
  );
}

export function ScaleAxisPaperDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const appearance = useAppStore((s) => s.appearance);
  const updateGraphScale = useAppStore((s) => s.updateGraphScale);
  const applyOriginPreset = useAppStore((s) => s.applyOriginPreset);
  const updateGraphAxisDisplay = useAppStore((s) => s.updateGraphAxisDisplay);
  const updatePaperFormat = useAppStore((s) => s.updatePaperFormat);

  const palette = resolveThemePalette(appearance);
  const graphPage = resolveActiveGraphPage(notebook, activeGraphPageId);

  const [customW, setCustomW] = useState(
    graphPage?.kind === 'graph' ? String(graphPage.config.pageWidthMm) : '210',
  );
  const [customH, setCustomH] = useState(
    graphPage?.kind === 'graph' ? String(graphPage.config.pageHeightMm) : '297',
  );
  const [paperError, setPaperError] = useState<string | null>(null);
  const [syncRuled, setSyncRuled] = useState(true);

  useEffect(() => {
    if (graphPage && graphPage.kind === 'graph') {
      setCustomW(formatCleanNumber(graphPage.config.pageWidthMm));
      setCustomH(formatCleanNumber(graphPage.config.pageHeightMm));
      setPaperError(null);
    }
  }, [graphPage]);

  if (activeModal !== 'scales-paper' || !graphPage || graphPage.kind !== 'graph') {
    return null;
  }

  const { config } = graphPage;
  const visibleRange = computeVisibleGraphRange(config);

  const handlePaperPreset = (
    preset: PaperPresetId,
    orientation: PaperOrientation = config.paperOrientation,
  ) => {
    setPaperError(null);
    if (preset === 'custom') {
      const res = validateCustomPaperSize(customW, customH);
      if (!res.ok) {
        setPaperError(res.error);
        return;
      }
      const geom = computePaperGeometry('custom', orientation, res.value.widthMm, res.value.heightMm);
      updatePaperFormat(graphPage.id, geom, syncRuled);
      return;
    }
    const geom = computePaperGeometry(preset, orientation);
    updatePaperFormat(graphPage.id, geom, syncRuled);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scales, axes and paper settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4"
      onClick={() => setActiveModal('none')}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded border shadow-xl"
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
            <Sliders className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
            <h2 className="text-base font-bold">Scales, axes and paper</h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close scales and paper settings"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="space-y-4 overflow-y-auto p-4">
          {/* Visible Range & Current Scales summary banner */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs tabular-nums"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <div>
              <span className="font-bold">Visible range: </span>
              <span>
                X {formatVisibleRangePair(visibleRange.xMin, visibleRange.xMax)} · Y{' '}
                {formatVisibleRangePair(visibleRange.yMin, visibleRange.yMax)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span style={{ color: palette.textMuted }}>
                Origin ({formatCleanNumber(config.originMm.x)}, {formatCleanNumber(config.originMm.y)} mm)
              </span>
              <button
                type="button"
                onClick={() => setActiveModal('scale-lab')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded border px-2.5 text-xs font-bold hover:opacity-90"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.accent,
                }}
              >
                <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                Open Scale lab
              </button>
            </div>
          </div>

          {/* Separate X & Y Scale Selectors */}
          <section aria-label="Axis scales">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                Independent X and Y scales
              </p>
              <button
                type="button"
                onClick={() => updateGraphScale(graphPage.id, 'y', config.scaleX)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 text-xs font-bold hover:opacity-85"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Match Y to X
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <AxisScaleColumn
                axis="x"
                currentScale={config.scaleX}
                palette={palette}
                onSelectScale={(scale) => updateGraphScale(graphPage.id, 'x', scale)}
              />
              <AxisScaleColumn
                axis="y"
                currentScale={config.scaleY}
                palette={palette}
                onSelectScale={(scale) => updateGraphScale(graphPage.id, 'y', scale)}
              />
            </div>
          </section>

          {/* Axes & Origin Presets */}
          <section
            aria-label="Axes and origin"
            className="rounded border p-3"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold">Axes and origin</h3>
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={config.showAxes}
                  onChange={(e) =>
                    updateGraphAxisDisplay(graphPage.id, { showAxes: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#1F5FBF]"
                />
                Show axes
              </label>
            </div>

            <p className="mt-1 text-xs" style={{ color: palette.textMuted }}>
              Drag either axis line directly on the graph to reposition (snaps to gridlines; hold Shift for 2 cm major gridlines).
            </p>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                [
                  { id: 'four-quadrants', label: 'Four quadrants', sub: 'Major gridline default' },
                  { id: 'centre', label: 'Centre', sub: 'Middle of grid' },
                  { id: 'bottom-left', label: 'Bottom-left', sub: 'First quadrant focus' },
                ] as Array<{ id: OriginPresetId; label: string; sub: string }>
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyOriginPreset(graphPage.id, preset.id)}
                  className="flex min-h-[44px] flex-col items-start justify-center rounded border px-3 py-1.5 text-left text-xs hover:opacity-90"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                >
                  <span className="font-bold">{preset.label}</span>
                  <span className="text-[11px]" style={{ color: palette.textMuted }}>
                    {preset.sub}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs font-bold">
                <span>Horizontal name:</span>
                <input
                  type="text"
                  maxLength={6}
                  value={config.axisNames.x}
                  onChange={(e) =>
                    updateGraphAxisDisplay(graphPage.id, {
                      axisNames: { ...config.axisNames, x: e.target.value },
                    })
                  }
                  className="min-h-[36px] w-16 rounded border px-2 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>

              <label className="flex items-center gap-1.5 text-xs font-bold">
                <span>Vertical name:</span>
                <input
                  type="text"
                  maxLength={6}
                  value={config.axisNames.y}
                  onChange={(e) =>
                    updateGraphAxisDisplay(graphPage.id, {
                      axisNames: { ...config.axisNames, y: e.target.value },
                    })
                  }
                  className="min-h-[36px] w-16 rounded border px-2 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>
            </div>
          </section>

          {/* Paper Size & Orientation */}
          <section
            aria-label="Paper size and orientation"
            className="rounded border p-3"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Maximize2 className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
                <h3 className="text-sm font-bold">Paper size and orientation</h3>
              </div>
              <span className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
                {formatCleanNumber(config.pageWidthMm)} × {formatCleanNumber(config.pageHeightMm)} mm (grid{' '}
                {formatCleanNumber(config.gridWidthMm)} × {formatCleanNumber(config.gridHeightMm)} mm)
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(
                [
                  { id: 'A4', label: 'A4', sub: '210 × 297 mm' },
                  { id: 'A3', label: 'A3', sub: '297 × 420 mm' },
                  { id: 'large-canvas', label: 'Large canvas', sub: '640 × 640 mm' },
                  { id: 'custom', label: 'Custom', sub: 'Set mm' },
                ] as Array<{ id: PaperPresetId; label: string; sub: string }>
              ).map((item) => {
                const active = config.paperPreset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handlePaperPreset(item.id)}
                    aria-pressed={active}
                    className="flex min-h-[46px] flex-col items-start justify-center rounded border px-2.5 py-1.5 text-left text-xs transition-colors"
                    style={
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
                          }
                    }
                  >
                    <span className="font-bold">{item.label}</span>
                    <span className="text-[11px] tabular-nums" style={{ opacity: active ? 0.9 : 0.72 }}>
                      {item.sub}
                    </span>
                  </button>
                );
              })}
            </div>

            {(config.paperPreset === 'A4' || config.paperPreset === 'A3') && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold">Orientation:</span>
                {(['portrait', 'landscape'] as PaperOrientation[]).map((ori) => {
                  const active = config.paperOrientation === ori;
                  return (
                    <button
                      key={ori}
                      type="button"
                      onClick={() => handlePaperPreset(config.paperPreset, ori)}
                      aria-pressed={active}
                      className="min-h-[38px] rounded border px-3 text-xs font-bold capitalize"
                      style={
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
                            }
                      }
                    >
                      {ori}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-xs font-bold">
                <span>Width (mm):</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={customW}
                  onChange={(e) => {
                    setCustomW(e.target.value);
                    if (paperError) setPaperError(null);
                  }}
                  className="min-h-[38px] w-20 rounded border px-2 text-xs font-bold tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: paperError ? '#D9534F' : palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>
              <label className="flex items-center gap-1 text-xs font-bold">
                <span>Height (mm):</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={customH}
                  onChange={(e) => {
                    setCustomH(e.target.value);
                    if (paperError) setPaperError(null);
                  }}
                  className="min-h-[38px] w-20 rounded border px-2 text-xs font-bold tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: paperError ? '#D9534F' : palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => handlePaperPreset('custom')}
                className="min-h-[38px] rounded border px-3 text-xs font-bold"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.accent,
                }}
              >
                Apply custom size
              </button>
            </div>

            {paperError && (
              <div
                role="alert"
                className="mt-2 flex items-start gap-1.5 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-2.5 py-1.5 text-xs font-medium text-[#B42318]"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{paperError}</span>
              </div>
            )}

            <label className="mt-2.5 flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-bold">
              <input
                type="checkbox"
                checked={syncRuled}
                onChange={(e) => setSyncRuled(e.target.checked)}
                className="h-4 w-4 accent-[#1F5FBF]"
              />
              Also resize writing page to match A4, A3 or custom dimensions
            </label>
          </section>
        </div>

        <div
          className="flex justify-end border-t px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="min-h-[44px] rounded px-4 text-sm font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
