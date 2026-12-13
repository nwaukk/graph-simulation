import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Eraser, Highlighter, PenTool, RotateCcw, Trash2, X } from 'lucide-react';
import {
  INK_ERASER_RADII_MM,
  INK_HIGHLIGHTER_SWATCHES,
  INK_HIGHLIGHTER_WIDTHS_MM,
  INK_PEN_SWATCHES,
  INK_PEN_WIDTHS_MM,
} from '../../core/ink';
import { resolveActiveGraphPage, resolveActiveRuledPage } from '../../core/notebooks';
import { resolveThemePalette } from '../../core/themes';
import type { EraserMode, PenNibStyle } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface InkControlsPopoverProps {
  open: boolean;
  onClose: () => void;
}

export function InkControlsPopover({ open, onClose }: InkControlsPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const appearance = useAppStore((s) => s.appearance);
  const activeTool = useAppStore((s) => s.activeTool);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const updateInkSettings = useAppStore((s) => s.updateInkSettings);
  const clearPageInkStrokes = useAppStore((s) => s.clearPageInkStrokes);

  const palette = resolveThemePalette(appearance);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-ink-popover-trigger="true"]')) return;
        onClose();
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [onClose, open]);

  if (!open || typeof document === 'undefined') return null;

  const activePage =
    activePageKind === 'writing'
      ? resolveActiveRuledPage(notebook, activeRuledPageId)
      : resolveActiveGraphPage(notebook, activeGraphPageId);

  const strokeCount = activePage
    ? activePage.objects.filter((o) => o.kind === 'stroke').length
    : 0;

  const node = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Pen, highlighter and stylus options"
      className="fixed left-1/2 top-16 z-[60] max-h-[calc(100vh-80px)] w-[340px] max-w-[calc(100vw-16px)] -translate-x-1/2 overflow-y-auto rounded border p-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.24)]"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      <div
        className="flex items-center justify-between border-b pb-2"
        style={{ borderColor: palette.borderColor }}
      >
        <span className="flex items-center gap-1.5 text-sm font-bold">
          <PenTool className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
          Handwriting &amp; stylus options
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close handwriting options"
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
          style={{ color: palette.textMuted }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 space-y-3.5 text-xs">
        {/* Pen section */}
        <section
          className="rounded border p-2.5"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: activeTool === 'pen' ? palette.accent : palette.borderColor,
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="font-bold">Pen (P)</span>
            <div className="flex gap-1">
              {(['fountain', 'ballpoint'] as PenNibStyle[]).map((style) => {
                const active = inkSettings.penStyle === style;
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => {
                      updateInkSettings({ penStyle: style });
                      setActiveTool('pen');
                    }}
                    className="min-h-[30px] rounded border px-2 py-0.5 text-[11px] font-bold capitalize"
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
                    {style}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mb-1.5 text-[11px]" style={{ color: palette.textMuted }}>
            Colour
          </p>
          <div className="flex flex-wrap gap-1.5">
            {INK_PEN_SWATCHES.map((swatch) => {
              const selected = inkSettings.penColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => {
                    updateInkSettings({ penColor: swatch.hex });
                    setActiveTool('pen');
                  }}
                  title={swatch.label}
                  aria-label={`Pen colour: ${swatch.label}`}
                  aria-pressed={selected}
                  className="inline-flex h-8 w-8 items-center justify-center rounded border-2"
                  style={{
                    backgroundColor: swatch.hex,
                    borderColor: selected ? palette.accent : '#FFFFFF',
                    boxShadow: selected ? `0 0 0 1px ${palette.accent}` : '0 0 0 1px rgba(0,0,0,0.2)',
                  }}
                >
                  {selected && <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <p className="mb-1.5 mt-2.5 text-[11px]" style={{ color: palette.textMuted }}>
            Width (mm on paper)
          </p>
          <div className="grid grid-cols-4 gap-1">
            {INK_PEN_WIDTHS_MM.map((preset) => {
              const active = Math.abs(inkSettings.penWidthMm - preset.mm) < 1e-4;
              return (
                <button
                  key={preset.mm}
                  type="button"
                  onClick={() => {
                    updateInkSettings({ penWidthMm: preset.mm });
                    setActiveTool('pen');
                  }}
                  className="flex min-h-[36px] flex-col items-center justify-center rounded border px-1 py-1 text-[11px] font-bold tabular-nums"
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
                  <span className="text-[10px] opacity-80">{preset.mm} mm</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Highlighter section */}
        <section
          className="rounded border p-2.5"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: activeTool === 'highlighter' ? palette.accent : palette.borderColor,
          }}
        >
          <div className="mb-2 flex items-center gap-1.5 font-bold">
            <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Highlighter (H)</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {INK_HIGHLIGHTER_SWATCHES.map((swatch) => {
              const selected =
                inkSettings.highlighterColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => {
                    updateInkSettings({ highlighterColor: swatch.hex });
                    setActiveTool('highlighter');
                  }}
                  title={swatch.label}
                  aria-label={`Highlighter colour: ${swatch.label}`}
                  aria-pressed={selected}
                  className="inline-flex h-8 w-8 items-center justify-center rounded border-2"
                  style={{
                    backgroundColor: swatch.hex,
                    borderColor: selected ? palette.accent : '#FFFFFF',
                    boxShadow: selected ? `0 0 0 1px ${palette.accent}` : '0 0 0 1px rgba(0,0,0,0.2)',
                  }}
                >
                  {selected && <Check className="h-3.5 w-3.5 text-slate-900" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1">
            {INK_HIGHLIGHTER_WIDTHS_MM.map((preset) => {
              const active = Math.abs(inkSettings.highlighterWidthMm - preset.mm) < 1e-4;
              return (
                <button
                  key={preset.mm}
                  type="button"
                  onClick={() => {
                    updateInkSettings({ highlighterWidthMm: preset.mm });
                    setActiveTool('highlighter');
                  }}
                  className="min-h-[34px] rounded border px-1.5 py-1 text-[11px] font-bold tabular-nums"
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
                  {preset.label} ({preset.mm} mm)
                </button>
              );
            })}
          </div>
        </section>

        {/* Eraser section */}
        <section
          className="rounded border p-2.5"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: activeTool === 'eraser' ? palette.accent : palette.borderColor,
          }}
        >
          <div className="mb-2 flex items-center gap-1.5 font-bold">
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Eraser (E)</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'stroke', label: 'Whole stroke' },
                { id: 'point', label: 'Point radius' },
                { id: 'object', label: 'Object' },
                { id: 'rectangle', label: 'Rectangle' },
                { id: 'lasso', label: 'Lasso' },
              ] as Array<{ id: EraserMode; label: string }>
            ).map((mode) => {
              const active = inkSettings.eraserMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    updateInkSettings({ eraserMode: mode.id });
                    setActiveTool('eraser');
                  }}
                  className="min-h-[36px] rounded border px-2 py-1 text-xs font-bold"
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
                  {mode.label}
                </button>
              );
            })}
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1">
            {INK_ERASER_RADII_MM.map((preset) => {
              const active = Math.abs(inkSettings.eraserRadiusMm - preset.mm) < 1e-4;
              return (
                <button
                  key={preset.mm}
                  type="button"
                  onClick={() => {
                    updateInkSettings({ eraserRadiusMm: preset.mm });
                    setActiveTool('eraser');
                  }}
                  className="min-h-[34px] rounded border px-1.5 py-1 text-[11px] font-bold tabular-nums"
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
                  {preset.label} ({preset.mm} mm)
                </button>
              );
            })}
          </div>
        </section>

        {/* Palm rejection & stylus support */}
        <section
          className="rounded border p-2.5"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <p className="mb-1.5 font-bold">Stylus &amp; palm rejection</p>
          <label className="flex min-h-[34px] cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              checked={inkSettings.stylusOnly}
              onChange={(e) => updateInkSettings({ stylusOnly: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#1F5FBF]"
            />
            <span>
              <strong>Stylus-only mode</strong> (reject touch &amp; palm so fingers pan/scroll)
            </span>
          </label>

          {inkSettings.stylusOnly && (
            <label className="mt-1.5 flex min-h-[32px] cursor-pointer items-start gap-2 pl-6">
              <input
                type="checkbox"
                checked={inkSettings.allowMouseWithStylusOnly}
                onChange={(e) =>
                  updateInkSettings({ allowMouseWithStylusOnly: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#1F5FBF]"
              />
              <span>Also allow mouse alongside stylus</span>
            </label>
          )}
        </section>

        {/* Clear page handwriting (with confirmation, undoable) */}
        {activePage && (
          <div className="flex items-center justify-between gap-2 pt-1">
            {!confirmClear ? (
              <button
                type="button"
                disabled={strokeCount === 0}
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded border px-3 font-bold text-[#B42318] disabled:opacity-40"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear {activePageKind === 'writing' ? 'writing' : 'graph'} ink ({strokeCount})
              </button>
            ) : (
              <div className="flex w-full gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    clearPageInkStrokes(activePage.id);
                    setConfirmClear(false);
                  }}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded bg-[#D9534F] px-2.5 font-bold text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded border px-3 font-bold"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(node, document.body);
}
