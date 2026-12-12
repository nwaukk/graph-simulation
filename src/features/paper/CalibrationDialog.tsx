import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, RotateCcw, Ruler, X } from 'lucide-react';
import { DEFAULT_PX_PER_MM } from '../../core/coordinates';
import { computeCalibratedPxPerMm } from '../../core/scalesAndAxes';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

export function CalibrationDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const pxPerMm = useAppStore((s) => s.pxPerMm);
  const setCalibratedPxPerMm = useAppStore((s) => s.setCalibratedPxPerMm);
  const appearance = useAppStore((s) => s.appearance);

  const palette = resolveThemePalette(appearance);
  const [measuredDraft, setMeasuredDraft] = useState('100');
  const [error, setError] = useState<string | null>(null);
  const [appliedMessage, setAppliedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal === 'calibration') {
      setMeasuredDraft('100');
      setError(null);
      setAppliedMessage(null);
    }
  }, [activeModal]);

  if (activeModal !== 'calibration') {
    return null;
  }

  const lineWidthPx = Math.round(100 * pxPerMm);
  const effectiveDpi = pxPerMm * 25.4;

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const res = computeCalibratedPxPerMm(pxPerMm, measuredDraft);
    if (!res.ok) {
      setError(res.error);
      setAppliedMessage(null);
      return;
    }
    setError(null);
    setCalibratedPxPerMm(res.value);
    setMeasuredDraft('100');
    setAppliedMessage(
      `Calibration updated (${res.value.toFixed(3)} px/mm, ${(res.value * 25.4).toFixed(1)} DPI).`,
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Screen ruler calibration"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4"
      onClick={() => setActiveModal('none')}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded border shadow-xl"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="flex items-center gap-2">
            <Ruler className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
            <h2 className="text-base font-bold">Screen calibration (100 mm)</h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close screen calibration"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4 text-sm">
          <p style={{ color: palette.textMuted }}>
            Hold a physical ruler against your screen to measure the line below from left tick to right tick. At 100% zoom, true-size paper will match your ruler.
          </p>

          {/* 100 mm Calibration line (scrollable horizontally if viewport is narrower than 100 mm, never scaled down) */}
          <div
            className="overflow-x-auto rounded border p-4"
            style={{
              backgroundColor: palette.paperBg,
              borderColor: palette.borderColor,
            }}
          >
            <div style={{ width: `${lineWidthPx + 24}px` }} className="mx-auto">
              <svg
                width={lineWidthPx + 24}
                height={52}
                aria-label="100 millimetre calibration reference line"
                className="block"
              >
                <line
                  x1={12}
                  y1={28}
                  x2={12 + lineWidthPx}
                  y2={28}
                  stroke={palette.inkColor}
                  strokeWidth={2}
                />
                {Array.from({ length: 11 }, (_, cm) => {
                  const x = 12 + cm * 10 * pxPerMm;
                  const isEnd = cm === 0 || cm === 10;
                  return (
                    <g key={cm}>
                      <line
                        x1={x}
                        y1={isEnd ? 12 : 20}
                        x2={x}
                        y2={isEnd ? 40 : 34}
                        stroke={palette.inkColor}
                        strokeWidth={isEnd ? 2 : 1.2}
                      />
                      {(isEnd || cm === 5) && (
                        <text
                          x={x}
                          y={10}
                          textAnchor="middle"
                          fontSize={10.5}
                          fontWeight={700}
                          fill={palette.inkColor}
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {`${cm * 10} mm`}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs tabular-nums"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <span>
              Current density: <strong>{pxPerMm.toFixed(4)} px/mm</strong> ({effectiveDpi.toFixed(1)} DPI)
            </span>
            <span style={{ color: palette.textMuted }}>
              Line width: {lineWidthPx} CSS px
            </span>
          </div>

          <form onSubmit={handleApply} className="space-y-3">
            <label className="block text-xs font-bold">
              <span>Measured length with your real ruler (mm):</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={measuredDraft}
                  onChange={(e) => {
                    setMeasuredDraft(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. 98.5"
                  className="min-h-[44px] w-32 rounded border px-3 text-sm font-bold tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: error ? '#D9534F' : palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
                <span className="text-xs font-bold">mm</span>
                <button
                  type="submit"
                  className="min-h-[44px] rounded px-4 text-xs font-bold"
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.accentContrast,
                  }}
                >
                  Apply calibration
                </button>
              </div>
            </label>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-1.5 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-3 py-2 text-xs font-medium text-[#B42318]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {appliedMessage && (
              <div
                role="status"
                className="flex items-start gap-1.5 rounded border border-[#3F8F6B]/50 bg-[#3F8F6B]/10 px-3 py-2 text-xs font-bold"
                style={{ color: palette.textPrimary }}
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3F8F6B]" aria-hidden="true" />
                <span>{appliedMessage}</span>
              </div>
            )}
          </form>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <button
            type="button"
            onClick={() => {
              setCalibratedPxPerMm(DEFAULT_PX_PER_MM);
              setMeasuredDraft('100');
              setError(null);
              setAppliedMessage(
                `Reset to standard 96 DPI (${DEFAULT_PX_PER_MM.toFixed(4)} px/mm).`,
              );
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded border px-3 text-xs font-bold"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to 96 DPI
          </button>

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
