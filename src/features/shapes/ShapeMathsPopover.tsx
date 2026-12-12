import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Compass,
  DraftingCompass,
  Minus,
  Ruler,
  Shapes,
  Type,
  X,
} from 'lucide-react';
import { resolveThemePalette } from '../../core/themes';
import type {
  AnchorSpace,
  MathsToolKind,
  ShapeKind,
  StrokeDashStyle,
} from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface ShapeMathsPopoverProps {
  open: boolean;
  onClose: () => void;
}

const SHAPE_CHOICES: Array<{ id: ShapeKind; label: string }> = [
  { id: 'line', label: 'Line' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'double-arrow', label: '2-way Arrow' },
  { id: 'polyline', label: 'Polyline' },
  { id: 'curve', label: 'Curve' },
  { id: 'polygon', label: 'Polygon' },
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'circle', label: 'Circle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'arc', label: 'Arc' },
];

const MATHS_TOOL_CHOICES: Array<{ id: MathsToolKind; label: string }> = [
  { id: 'rule-x-axis', label: 'Rule X-axis' },
  { id: 'rule-y-axis', label: 'Rule Y-axis' },
  { id: 'parallel', label: 'Parallel line' },
  { id: 'perpendicular', label: 'Perpendicular' },
  { id: 'projection', label: 'Axis projections' },
  { id: 'coordinate-label', label: 'Coord label' },
  { id: 'intercept-mark', label: 'Intercept mark' },
  { id: 'angle-mark', label: 'Angle mark' },
];

const COLOUR_SWATCHES = [
  '#1B2A4A',
  '#0072B2',
  '#D55E00',
  '#009E73',
  '#CC79A7',
  '#E69F00',
  '#111827',
] as const;

const WIDTH_PRESETS_MM = [0.35, 0.5, 0.9, 1.4] as const;

export function ShapeMathsPopover({ open, onClose }: ShapeMathsPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const appearance = useAppStore((s) => s.appearance);
  const activeTool = useAppStore((s) => s.activeTool);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const activeMathsTool = useAppStore((s) => s.activeMathsTool);
  const instruments = useAppStore((s) => s.instruments);
  const activePageKind = useAppStore((s) => s.activePageKind);

  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const updateShapeSettings = useAppStore((s) => s.updateShapeSettings);
  const setActiveMathsTool = useAppStore((s) => s.setActiveMathsTool);
  const toggleInstrument = useAppStore((s) => s.toggleInstrument);

  const palette = resolveThemePalette(appearance);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-shape-popover-trigger="true"]')) return;
        onClose();
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [onClose, open]);

  if (!open || typeof document === 'undefined') return null;

  const node = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Shapes, styles, maths tools and geometry instruments"
      className="fixed left-1/2 top-16 z-[60] max-h-[calc(100vh-80px)] w-[360px] max-w-[calc(100vw-16px)] -translate-x-1/2 overflow-y-auto rounded border p-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.24)]"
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
          <Shapes className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
          Shapes, Maths &amp; Instruments
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close shapes and instruments options"
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
          style={{ color: palette.textMuted }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 space-y-3 text-xs">
        {/* Shapes selector */}
        <section
          className="rounded border p-2.5"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="font-bold">Shape / Line</span>
            <button
              type="button"
              onClick={() => setActiveTool('text')}
              className="inline-flex min-h-[30px] items-center gap-1 rounded border px-2 font-bold"
              style={
                activeTool === 'text'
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
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              Text box
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {SHAPE_CHOICES.map((sc) => {
              const isSelected =
                (activeTool === 'line' && sc.id === 'line') ||
                (activeTool === 'shape' && shapeSettings.shapeType === sc.id);
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    updateShapeSettings({ shapeType: sc.id });
                    setActiveTool(sc.id === 'line' ? 'line' : 'shape');
                  }}
                  className="min-h-[34px] rounded border px-1.5 py-1 text-[11px] font-bold"
                  style={
                    isSelected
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
                  {sc.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Stroke style, colour & width */}
        <section
          className="rounded border p-2.5"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <p className="mb-1.5 font-bold">Stroke style &amp; colour</p>
          <div className="flex flex-wrap gap-1.5">
            {COLOUR_SWATCHES.map((hex) => {
              const selected = shapeSettings.strokeColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => updateShapeSettings({ strokeColor: hex })}
                  aria-label={`Stroke colour ${hex}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded border-2"
                  style={{
                    backgroundColor: hex,
                    borderColor: selected ? palette.accent : '#FFFFFF',
                    boxShadow: selected ? `0 0 0 1px ${palette.accent}` : '0 0 0 1px rgba(0,0,0,0.2)',
                  }}
                >
                  {selected && <Check className="h-3 w-3 text-white" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1">
            {(['solid', 'dashed', 'dotted'] as StrokeDashStyle[]).map((style) => {
              const active = shapeSettings.dashStyle === style;
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => updateShapeSettings({ dashStyle: style })}
                  className="min-h-[34px] rounded border px-2 text-[11px] font-bold capitalize"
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

          <div className="mt-2 grid grid-cols-4 gap-1">
            {WIDTH_PRESETS_MM.map((w) => {
              const active = Math.abs(shapeSettings.strokeWidthMm - w) < 1e-4;
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() => updateShapeSettings({ strokeWidthMm: w })}
                  className="min-h-[32px] rounded border px-1 text-[11px] font-bold tabular-nums"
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
                  {w} mm
                </button>
              );
            })}
          </div>
        </section>

        {/* Fill, two-colour gradient & opacity */}
        <section
          className="rounded border p-2.5"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <p className="mb-1.5 font-bold">Fill &amp; opacity</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateShapeSettings({ fillColor: null, useGradientFill: false })}
              className="inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-bold"
              style={
                shapeSettings.fillColor === null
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
              <Minus className="h-3 w-3" aria-hidden="true" />
              None
            </button>
            {COLOUR_SWATCHES.slice(0, 6).map((hex) => {
              const selected =
                shapeSettings.fillColor?.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={`fill-${hex}`}
                  type="button"
                  onClick={() => updateShapeSettings({ fillColor: hex })}
                  aria-label={`Fill colour ${hex}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded border-2"
                  style={{
                    backgroundColor: hex,
                    borderColor: selected ? palette.accent : '#FFFFFF',
                    boxShadow: selected ? `0 0 0 1px ${palette.accent}` : '0 0 0 1px rgba(0,0,0,0.2)',
                  }}
                >
                  {selected && <Check className="h-3 w-3 text-white" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {shapeSettings.fillColor && (
            <div className="mt-2 space-y-2 border-t pt-2" style={{ borderColor: palette.borderColor }}>
              <label className="flex cursor-pointer items-center justify-between gap-2 font-bold">
                <span>Two-colour gradient fill</span>
                <input
                  type="checkbox"
                  checked={shapeSettings.useGradientFill}
                  onChange={(e) =>
                    updateShapeSettings({ useGradientFill: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#1F5FBF]"
                />
              </label>

              {shapeSettings.useGradientFill && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px]" style={{ color: palette.textMuted }}>
                      2nd colour:
                    </span>
                    {COLOUR_SWATCHES.slice(0, 6).map((hex) => {
                      const selected =
                        shapeSettings.gradientColor2.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={`g2-${hex}`}
                          type="button"
                          onClick={() => updateShapeSettings({ gradientColor2: hex })}
                          aria-label={`Gradient second colour ${hex}`}
                          className="h-6 w-6 rounded border-2"
                          style={{
                            backgroundColor: hex,
                            borderColor: selected ? palette.accent : '#FFFFFF',
                            boxShadow: selected
                              ? `0 0 0 1px ${palette.accent}`
                              : '0 0 0 1px rgba(0,0,0,0.2)',
                          }}
                        />
                      );
                    })}
                  </div>
                  <label className="flex items-center justify-between gap-2 text-[11px]">
                    <span>Angle ({shapeSettings.gradientAngleDeg}°)</span>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={15}
                      value={shapeSettings.gradientAngleDeg}
                      onChange={(e) =>
                        updateShapeSettings({ gradientAngleDeg: Number(e.target.value) })
                      }
                      className="w-32 accent-[#1F5FBF]"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          <label className="mt-2 flex items-center justify-between gap-2 font-bold">
            <span className="tabular-nums">
              Opacity ({Math.round(shapeSettings.opacity * 100)}%)
            </span>
            <input
              type="range"
              min={15}
              max={100}
              step={5}
              value={Math.round(shapeSettings.opacity * 100)}
              onChange={(e) =>
                updateShapeSettings({ opacity: Number(e.target.value) / 100 })
              }
              className="w-36 accent-[#1F5FBF]"
            />
          </label>
        </section>

        {/* Anchoring (Paper vs Graph) & Grid Snap */}
        <section
          className="rounded border p-2.5"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <p className="mb-1.5 font-bold">Anchor new shapes &amp; labels to</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'paper', label: 'Paper (fixed mm)' },
                { id: 'graph', label: 'Graph (moves with axes)' },
              ] as Array<{ id: AnchorSpace; label: string }>
            ).map((opt) => {
              const disabled = activePageKind === 'writing' && opt.id === 'graph';
              const active = shapeSettings.defaultAnchorSpace === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => updateShapeSettings({ defaultAnchorSpace: opt.id })}
                  className="min-h-[36px] rounded border px-2 py-1 text-[11px] font-bold disabled:opacity-45"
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
                  {opt.label}
                </button>
              );
            })}
          </div>

          <label className="mt-2 flex cursor-pointer items-center justify-between gap-2 font-bold">
            <span>Snap shape points to gridlines</span>
            <input
              type="checkbox"
              checked={shapeSettings.gridSnap}
              onChange={(e) => updateShapeSettings({ gridSnap: e.target.checked })}
              className="h-4 w-4 accent-[#1F5FBF]"
            />
          </label>
        </section>

        {/* Maths Construction Tools */}
        <section
          className="rounded border p-2.5"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <p className="mb-1.5 font-bold">Maths construction tools</p>
          <div className="grid grid-cols-2 gap-1">
            {MATHS_TOOL_CHOICES.map((mt) => {
              const active = activeTool === 'maths-tool' && activeMathsTool === mt.id;
              return (
                <button
                  key={mt.id}
                  type="button"
                  onClick={() => {
                    setActiveMathsTool(mt.id);
                    setActiveTool('maths-tool');
                  }}
                  className="min-h-[34px] rounded border px-2 py-1 text-left text-[11px] font-bold"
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
                  {mt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Virtual Instruments */}
        <section
          className="rounded border p-2.5"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <p className="mb-1.5 font-bold">Geometry instruments (on active page)</p>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => toggleInstrument('ruler')}
              aria-pressed={instruments.ruler.visible}
              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded border px-2 font-bold"
              style={
                instruments.ruler.visible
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
              <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
              Ruler
            </button>
            <button
              type="button"
              onClick={() => toggleInstrument('protractor')}
              aria-pressed={instruments.protractor.visible}
              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded border px-2 font-bold"
              style={
                instruments.protractor.visible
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
              <DraftingCompass className="h-3.5 w-3.5" aria-hidden="true" />
              Protractor
            </button>
            <button
              type="button"
              onClick={() => toggleInstrument('compass')}
              aria-pressed={instruments.compass.visible}
              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded border px-2 font-bold"
              style={
                instruments.compass.visible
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
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Compass
            </button>
          </div>
        </section>
      </div>
    </div>
  );

  return createPortal(node, document.body);
}
