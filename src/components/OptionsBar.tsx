import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
import {
  INK_ERASER_RADII_MM,
  INK_HIGHLIGHTER_SWATCHES,
  INK_HIGHLIGHTER_WIDTHS_MM,
  INK_PEN_SWATCHES,
  INK_PEN_WIDTHS_MM,
  clampInkOpacity,
} from '../core/ink';
import { resolveThemePalette } from '../core/themes';
import {
  getViewPanelPrefs,
  resolveActivePanel,
  resolveActiveWorkspaceView,
  resolveToolDockDomain,
} from '../core/workspace';
import type { EraserMode, PdfShapeSubKind, StrokeDashStyle } from '../core/types';
import { useAppStore } from '../state/useAppStore';

const SHAPE_SWATCHES = ['#1B2A4A', '#0072B2', '#D55E00', '#009E73', '#CC79A7', '#111827'];
const PDF_STICKY_COLORS = ['#FEF08A', '#BBF7D0', '#BFDBFE', '#FBCFE8'];

const ERASER_MODES: ReadonlyArray<{ id: EraserMode; label: string }> = [
  { id: 'stroke', label: 'Stroke' },
  { id: 'point', label: 'Partial' },
  { id: 'object', label: 'Object' },
  { id: 'rectangle', label: 'Box' },
  { id: 'lasso', label: 'Lasso' },
];

export function OptionsBar() {
  const appearance = useAppStore((s) => s.appearance);
  const layout = useAppStore((s) => s.layout);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const activeTool = useAppStore((s) => s.activeTool);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const updateInkSettings = useAppStore((s) => s.updateInkSettings);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const updateShapeSettings = useAppStore((s) => s.updateShapeSettings);
  const updateViewPanelPrefs = useAppStore((s) => s.updateViewPanelPrefs);

  const pdfTool = useAppStore((s) => s.pdfTool);
  const pdfStrokeColor = useAppStore((s) => s.pdfStrokeColor);
  const pdfHighlighterColor = useAppStore((s) => s.pdfHighlighterColor);
  const pdfStrokeWidthPt = useAppStore((s) => s.pdfStrokeWidthPt);
  const pdfStrokeOpacity = useAppStore((s) => s.pdfStrokeOpacity);
  const pdfStickyColor = useAppStore((s) => s.pdfStickyColor);
  const pdfShapeType = useAppStore((s) => s.pdfShapeType);
  const pdfFontSizePt = useAppStore((s) => s.pdfFontSizePt);
  const setPdfStrokeColor = useAppStore((s) => s.setPdfStrokeColor);
  const setPdfHighlighterColor = useAppStore((s) => s.setPdfHighlighterColor);
  const setPdfStrokeWidthPt = useAppStore((s) => s.setPdfStrokeWidthPt);
  const setPdfStrokeOpacity = useAppStore((s) => s.setPdfStrokeOpacity);
  const setPdfStickyColor = useAppStore((s) => s.setPdfStickyColor);
  const setPdfShapeType = useAppStore((s) => s.setPdfShapeType);
  const setPdfFontSizePt = useAppStore((s) => s.setPdfFontSizePt);

  const palette = resolveThemePalette(appearance);
  const activeView = resolveActiveWorkspaceView(layout);
  const activePanel = resolveActivePanel(layout, activePageKind);
  const dockDomain = resolveToolDockDomain(activePanel);
  const panelPrefs = getViewPanelPrefs(layout, activeView);
  const penOpacity = clampInkOpacity(inkSettings.penOpacity);

  if (layout.focusMode) return null;

  if (panelPrefs.optionsBarCollapsed) {
    return (
      <div
        className="flex h-6 shrink-0 items-center justify-center border-b px-2"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
          color: palette.textMuted,
        }}
      >
        <button
          type="button"
          onClick={() =>
            updateViewPanelPrefs(activeView, { optionsBarCollapsed: false })
          }
          title="Show tool options bar"
          aria-label="Show tool options bar"
          className="inline-flex h-5 items-center gap-1 rounded px-2 text-[10px] font-bold hover:opacity-90"
          style={{ color: palette.textPrimary }}
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          <span>Options</span>
          <ChevronDown className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const renderColorDots = (
    swatches: ReadonlyArray<{ label: string; hex: string }>,
    currentHex: string,
    onPick: (hex: string) => void,
    groupLabel: string,
  ) => (
    <div className="flex items-center gap-1" role="group" aria-label={groupLabel}>
      {swatches.map((sw) => {
        const selected = currentHex.toLowerCase() === sw.hex.toLowerCase();
        return (
          <button
            key={sw.hex}
            type="button"
            onClick={() => onPick(sw.hex)}
            title={sw.label}
            aria-label={sw.label}
            aria-pressed={selected}
            className="h-6 w-6 shrink-0 rounded-full border-2 transition-transform hover:scale-105"
            style={{
              backgroundColor: sw.hex,
              borderColor: selected ? palette.accent : palette.borderColor,
              boxShadow: selected ? `0 0 0 2px ${palette.surfaceBg} inset` : undefined,
            }}
          />
        );
      })}
    </div>
  );

  const renderOpacityControl = (value: number, onChange: (v: number) => void) => (
    <label className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: palette.textMuted }}>
      <span>Opacity</span>
      <input
        type="range"
        min={0.15}
        max={1}
        step={0.05}
        value={value}
        aria-label="Stroke opacity"
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-16 sm:w-20 accent-[#1F5FBF]"
      />
      <span className="w-8 text-right tabular-nums" style={{ color: palette.textPrimary }}>
        {Math.round(value * 100)}%
      </span>
    </label>
  );

  const renderReferenceControls = () => {
    switch (pdfTool) {
      case 'pen':
      case 'pencil':
      case 'line':
      case 'arrow':
        return (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
              {pdfTool === 'pencil' ? 'Pencil' : pdfTool === 'pen' ? 'Pen' : pdfTool === 'arrow' ? 'Arrow' : 'Line'}
            </span>
            {renderColorDots(INK_PEN_SWATCHES, pdfStrokeColor, setPdfStrokeColor, 'Ink colour')}
            <div className="flex items-center gap-1" role="group" aria-label="Stroke thickness">
              {[1.2, 2.2, 3.6, 5.5].map((pt) => {
                const active = Math.abs(pdfStrokeWidthPt - pt) < 0.3;
                return (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setPdfStrokeWidthPt(pt)}
                    aria-pressed={active}
                    className="rounded border px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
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
                    {pt}pt
                  </button>
                );
              })}
            </div>
            {renderOpacityControl(pdfStrokeOpacity, setPdfStrokeOpacity)}
          </>
        );
      case 'highlighter':
        return (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
              Highlighter
            </span>
            {renderColorDots(INK_HIGHLIGHTER_SWATCHES, pdfHighlighterColor, setPdfHighlighterColor, 'Highlighter colour')}
            <span className="text-[11px] tabular-nums" style={{ color: palette.textMuted }}>
              {pdfStrokeWidthPt.toFixed(1)} pt
            </span>
          </>
        );
      case 'shape':
        return (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
              Shape
            </span>
            {(['rectangle', 'ellipse', 'triangle'] as PdfShapeSubKind[]).map((sk) => (
              <button
                key={sk}
                type="button"
                onClick={() => setPdfShapeType(sk)}
                aria-pressed={pdfShapeType === sk}
                className="rounded border px-2 py-0.5 text-[11px] font-bold capitalize"
                style={
                  pdfShapeType === sk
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
                {sk}
              </button>
            ))}
            {renderColorDots(INK_PEN_SWATCHES, pdfStrokeColor, setPdfStrokeColor, 'Shape colour')}
            {renderOpacityControl(pdfStrokeOpacity, setPdfStrokeOpacity)}
          </>
        );
      case 'text':
        return (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
              Text
            </span>
            {renderColorDots(INK_PEN_SWATCHES, pdfStrokeColor, setPdfStrokeColor, 'Text colour')}
            <label className="flex items-center gap-1 text-[11px] font-bold" style={{ color: palette.textMuted }}>
              <span>Size</span>
              <input
                type="range"
                min={9}
                max={28}
                step={1}
                value={pdfFontSizePt}
                aria-label="Text font size"
                onChange={(e) => setPdfFontSizePt(Number(e.target.value))}
                className="w-16 accent-[#1F5FBF]"
              />
              <span className="tabular-nums" style={{ color: palette.textPrimary }}>{pdfFontSizePt}pt</span>
            </label>
          </>
        );
      case 'sticky-note':
        return (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
              Sticky note
            </span>
            <div className="flex items-center gap-1" role="group" aria-label="Note colour">
              {PDF_STICKY_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setPdfStickyColor(hex)}
                  aria-label={`Sticky note colour ${hex}`}
                  aria-pressed={pdfStickyColor === hex}
                  className="h-6 w-6 rounded border-2"
                  style={{
                    backgroundColor: hex,
                    borderColor: pdfStickyColor === hex ? palette.accent : palette.borderColor,
                  }}
                />
              ))}
            </div>
          </>
        );
      default:
        return (
          <span className="text-xs font-bold" style={{ color: palette.textMuted }}>
            Reference tool: <span style={{ color: palette.textPrimary }} className="capitalize">{pdfTool.replace('-', ' ')}</span>
            {' · '}
            {pdfTool === 'hand'
              ? 'Drag to pan the document'
              : pdfTool === 'text-select'
                ? 'Select PDF text to copy'
                : pdfTool === 'comment'
                  ? 'Click anywhere to add a numbered comment'
                  : pdfTool === 'eraser'
                    ? 'Click an annotation to remove it'
                    : 'Click or lasso annotations to select'}
          </span>
        );
    }
  };

  const renderCanvasControls = () => {
    switch (activeTool) {
      case 'pen':
        return (
          <>
            <div className="flex items-center gap-1" role="group" aria-label="Pen nib style">
              {(['fountain', 'ballpoint'] as const).map((nib) => (
                <button
                  key={nib}
                  type="button"
                  onClick={() => updateInkSettings({ penStyle: nib })}
                  aria-pressed={inkSettings.penStyle === nib}
                  className="rounded border px-2 py-0.5 text-[11px] font-bold capitalize"
                  style={
                    inkSettings.penStyle === nib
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
                  {nib}
                </button>
              ))}
            </div>
            {renderColorDots(
              INK_PEN_SWATCHES,
              inkSettings.penColor,
              (hex) => updateInkSettings({ penColor: hex }),
              'Pen colour',
            )}
            <div className="flex items-center gap-1" role="group" aria-label="Pen thickness">
              {INK_PEN_WIDTHS_MM.map((w) => {
                const active = Math.abs(inkSettings.penWidthMm - w.mm) < 0.08;
                return (
                  <button
                    key={w.mm}
                    type="button"
                    onClick={() => updateInkSettings({ penWidthMm: w.mm })}
                    aria-pressed={active}
                    title={`${w.label} (${w.mm} mm)`}
                    className="rounded border px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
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
                    {w.label}
                  </button>
                );
              })}
            </div>
            {renderOpacityControl(penOpacity, (v) => updateInkSettings({ penOpacity: v }))}
          </>
        );
      case 'highlighter':
        return (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
              Highlighter
            </span>
            {renderColorDots(
              INK_HIGHLIGHTER_SWATCHES,
              inkSettings.highlighterColor,
              (hex) => updateInkSettings({ highlighterColor: hex }),
              'Highlighter colour',
            )}
            <div className="flex items-center gap-1" role="group" aria-label="Highlighter width">
              {INK_HIGHLIGHTER_WIDTHS_MM.map((w) => {
                const active = Math.abs(inkSettings.highlighterWidthMm - w.mm) < 0.2;
                return (
                  <button
                    key={w.mm}
                    type="button"
                    onClick={() => updateInkSettings({ highlighterWidthMm: w.mm })}
                    aria-pressed={active}
                    className="rounded border px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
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
                    {w.label}
                  </button>
                );
              })}
            </div>
          </>
        );
      case 'eraser':
        return (
          <>
            <div className="flex items-center gap-1" role="group" aria-label="Eraser mode">
              {ERASER_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateInkSettings({ eraserMode: m.id })}
                  aria-pressed={inkSettings.eraserMode === m.id}
                  className="rounded border px-1.5 py-0.5 text-[11px] font-bold"
                  style={
                    inkSettings.eraserMode === m.id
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
                  {m.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Eraser size">
              {INK_ERASER_RADII_MM.map((r) => {
                const active = Math.abs(inkSettings.eraserRadiusMm - r.mm) < 0.4;
                return (
                  <button
                    key={r.mm}
                    type="button"
                    onClick={() => updateInkSettings({ eraserRadiusMm: r.mm })}
                    aria-pressed={active}
                    className="rounded border px-1.5 py-0.5 text-[11px] font-bold"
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
                    {r.label}
                  </button>
                );
              })}
            </div>
          </>
        );
      case 'line':
      case 'shape':
        return (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
              {activeTool === 'line' ? 'Line' : shapeSettings.shapeType.replace('-', ' ')}
            </span>
            {renderColorDots(
              SHAPE_SWATCHES.map((hex) => ({ label: `Colour ${hex}`, hex })),
              shapeSettings.strokeColor,
              (hex) => updateShapeSettings({ strokeColor: hex }),
              'Shape colour',
            )}
            <div className="flex items-center gap-1" role="group" aria-label="Dash style">
              {(['solid', 'dashed', 'dotted'] as StrokeDashStyle[]).map((ds) => (
                <button
                  key={ds}
                  type="button"
                  onClick={() => updateShapeSettings({ dashStyle: ds })}
                  aria-pressed={shapeSettings.dashStyle === ds}
                  className="rounded border px-1.5 py-0.5 text-[11px] font-bold capitalize"
                  style={
                    shapeSettings.dashStyle === ds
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
                  {ds}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1 text-[11px] font-bold" style={{ color: palette.textMuted }}>
              <span>Width</span>
              <input
                type="range"
                min={0.25}
                max={2.5}
                step={0.1}
                value={shapeSettings.strokeWidthMm}
                aria-label="Shape stroke width in mm"
                onChange={(e) => updateShapeSettings({ strokeWidthMm: Number(e.target.value) })}
                className="w-16 accent-[#1F5FBF]"
              />
              <span className="tabular-nums" style={{ color: palette.textPrimary }}>
                {shapeSettings.strokeWidthMm.toFixed(1)}mm
              </span>
            </label>
          </>
        );
      case 'text':
        return (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
              Text box
            </span>
            {renderColorDots(
              SHAPE_SWATCHES.map((hex) => ({ label: `Text colour ${hex}`, hex })),
              shapeSettings.strokeColor,
              (hex) => updateShapeSettings({ strokeColor: hex }),
              'Text colour',
            )}
            <label className="flex items-center gap-1 text-[11px] font-bold" style={{ color: palette.textMuted }}>
              <span>Size</span>
              <input
                type="range"
                min={3}
                max={12}
                step={0.5}
                value={shapeSettings.fontSizeMm}
                aria-label="Text size in millimetres"
                onChange={(e) => updateShapeSettings({ fontSizeMm: Number(e.target.value) })}
                className="w-16 accent-[#1F5FBF]"
              />
              <span className="tabular-nums" style={{ color: palette.textPrimary }}>
                {shapeSettings.fontSizeMm}mm
              </span>
            </label>
          </>
        );
      default:
        return (
          <span className="text-xs font-bold" style={{ color: palette.textMuted }}>
            Active tool:{' '}
            <span style={{ color: palette.textPrimary }} className="capitalize">
              {activeTool === 'interact' ? 'Select' : activeTool.replace('-', ' ')}
            </span>
            {' · '}
            {activeTool === 'hand'
              ? 'Drag page to pan (or hold Space)'
              : activeTool === 'interact'
                ? 'Click, drag, resize or rotate objects · Right-click for quick menu'
                : 'Click on the paper to use this tool'}
          </span>
        );
    }
  };

  return (
    <div
      role="toolbar"
      aria-label="Active tool options"
      onPointerDown={(e) => e.stopPropagation()}
      className="flex min-h-[38px] shrink-0 items-center gap-2 border-b px-3 py-1 overflow-hidden"
      style={{
        backgroundColor: palette.surfaceAltBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto whitespace-nowrap">
        {dockDomain === 'reference' ? renderReferenceControls() : renderCanvasControls()}
      </div>
      <button
        type="button"
        onClick={() => updateViewPanelPrefs(activeView, { optionsBarCollapsed: true })}
        title="Collapse options bar"
        aria-label="Collapse options bar"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border hover:opacity-80"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textMuted,
        }}
      >
        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
