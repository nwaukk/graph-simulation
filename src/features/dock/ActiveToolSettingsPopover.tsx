import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Minus, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  INK_ERASER_RADII_MM,
  INK_HIGHLIGHTER_SWATCHES,
  INK_HIGHLIGHTER_WIDTHS_MM,
  INK_PEN_SWATCHES,
  INK_PEN_WIDTHS_MM,
} from '../../core/ink';
import { computeAnchoredMenuRect, type ComputedMenuLayout } from '../../core/menuPositioning';
import { resolveActiveGraphPage, resolveActiveRuledPage } from '../../core/notebooks';
import { resolveThemePalette } from '../../core/themes';
import { findDockToolById, resolveActiveDockToolId } from '../../core/toolCatalog';
import type { AnchorSpace, EraserMode, PenNibStyle, SelectionMode, StrokeDashStyle } from '../../core/types';
import type { DockPosition } from '../../core/workspace';
import { useAppStore } from '../../state/useAppStore';

interface ActiveToolSettingsPopoverProps {
  anchorEl: HTMLElement | null;
  dockPosition: DockPosition;
}

const SHAPE_COLOUR_SWATCHES = [
  '#1B2A4A',
  '#0072B2',
  '#D55E00',
  '#009E73',
  '#CC79A7',
  '#E69F00',
  '#111827',
] as const;

const SHAPE_WIDTH_PRESETS_MM = [0.35, 0.5, 0.9, 1.4] as const;
const TEXT_FONT_SIZES_MM = [3, 4.5, 6, 8] as const;

const FILLABLE_SHAPE_TOOL_IDS = new Set([
  'shape-polygon',
  'shape-rectangle',
  'shape-triangle',
  'shape-circle',
  'shape-ellipse',
]);

export function ActiveToolSettingsPopover({
  anchorEl,
  dockPosition,
}: ActiveToolSettingsPopoverProps) {
  const openMenuId = useAppStore((s) => s.openMenuId);
  const setOpenMenuId = useAppStore((s) => s.setOpenMenuId);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const activeTool = useAppStore((s) => s.activeTool);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);

  const selectionMode = useAppStore((s) => s.selectionMode);
  const selectedObjectIds = useAppStore((s) => s.selectedObjectIds);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const activeMathsTool = useAppStore((s) => s.activeMathsTool);
  const pointSnapEnabled = useAppStore((s) => s.pointSnapEnabled);
  const gradientToolState = useAppStore((s) => s.gradientToolState);
  const tangentToolState = useAppStore((s) => s.tangentToolState);
  const traceState = useAppStore((s) => s.traceState);

  const activateDockTool = useAppStore((s) => s.activateDockTool);
  const updateInkSettings = useAppStore((s) => s.updateInkSettings);
  const updateShapeSettings = useAppStore((s) => s.updateShapeSettings);
  const clearPageInkStrokes = useAppStore((s) => s.clearPageInkStrokes);
  const setPointSnapEnabled = useAppStore((s) => s.setPointSnapEnabled);
  const setGradientToolState = useAppStore((s) => s.setGradientToolState);
  const clearGradientTool = useAppStore((s) => s.clearGradientTool);
  const setTangentToolState = useAppStore((s) => s.setTangentToolState);
  const setTraceState = useAppStore((s) => s.setTraceState);
  const fitPanelPage = useAppStore((s) => s.fitPanelPage);
  const fitGraphGrid = useAppStore((s) => s.fitGraphGrid);
  const resetPanelView = useAppStore((s) => s.resetPanelView);

  const open = openMenuId === 'dock:active-settings';
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [confirmClearInk, setConfirmClearInk] = useState(false);
  const [layoutBox, setLayoutBox] = useState<ComputedMenuLayout | null>(null);

  const palette = resolveThemePalette(appearance);

  const activeDockToolId = resolveActiveDockToolId({
    activeTool,
    selectionMode,
    penStyle: inkSettings.penStyle,
    eraserMode: inkSettings.eraserMode,
    shapeType: shapeSettings.shapeType,
    activeMathsTool,
    tangentShowTangent: tangentToolState.showTangent,
    tangentShowNormal: tangentToolState.showNormal,
  });
  const activeToolEntry = findDockToolById(activeDockToolId);

  useEffect(() => {
    if (!open) {
      setConfirmClearInk(false);
    }
  }, [open]);

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') {
      setLayoutBox(null);
      return;
    }

    const computePos = () => {
      const rect = anchorEl?.getBoundingClientRect() ?? {
        left: 16,
        top: 80,
        right: 64,
        bottom: 124,
        width: 48,
        height: 44,
      };
      setLayoutBox(
        computeAnchoredMenuRect({
          anchorRect: rect,
          menuSize: { width: 320, height: 420 },
          viewport: { width: window.innerWidth, height: window.innerHeight },
          dockPosition,
          phoneBreakpointPx: 640,
          edgeMarginPx: 8,
          gapPx: 8,
        }),
      );
    };

    computePos();
    window.addEventListener('resize', computePos);
    window.addEventListener('scroll', computePos, true);
    return () => {
      window.removeEventListener('resize', computePos);
      window.removeEventListener('scroll', computePos, true);
    };
  }, [anchorEl, dockPosition, open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (popoverRef.current?.contains(target)) return;
      if (target?.closest('[data-active-settings-trigger="true"]')) return;
      setOpenMenuId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpenMenuId(null);
        anchorEl?.focus();
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [anchorEl, open, setOpenMenuId]);

  if (!open || typeof document === 'undefined' || !layoutBox) return null;

  const activePage =
    activePageKind === 'writing'
      ? resolveActiveRuledPage(notebook, activeRuledPageId)
      : resolveActiveGraphPage(notebook, activeGraphPageId);
  const strokeCount = activePage
    ? activePage.objects.filter((o) => o.kind === 'stroke').length
    : 0;

  const toolGroup = activeToolEntry?.group ?? 'select';
  const isPen =
    activeDockToolId === 'write-fountain' || activeDockToolId === 'write-ballpoint';
  const isHighlighter = activeDockToolId === 'write-highlighter';
  const isEraser = toolGroup === 'erase';
  const isText = activeDockToolId === 'shape-text';
  const isShapeOrConstruction =
    (toolGroup === 'shapes' && !isText) ||
    (toolGroup === 'graph' &&
      activeDockToolId !== 'graph-point' &&
      activeDockToolId !== 'graph-gradient' &&
      activeDockToolId !== 'graph-tangent' &&
      activeDockToolId !== 'graph-normal' &&
      activeDockToolId !== 'graph-trace');
  const isFillableShape =
    activeDockToolId !== null && FILLABLE_SHAPE_TOOL_IDS.has(activeDockToolId);

  const isSelectCursor =
    activeDockToolId === 'select-click' ||
    activeDockToolId === 'select-rectangle' ||
    activeDockToolId === 'select-lasso';

  const closeMenu = () => {
    setOpenMenuId(null);
    anchorEl?.focus();
  };

  const renderClearInkBlock = () =>
    activePage ? (
      <div className="border-t pt-2.5" style={{ borderColor: palette.borderColor }}>
        {!confirmClearInk ? (
          <button
            type="button"
            disabled={strokeCount === 0}
            onClick={() => setConfirmClearInk(true)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded border px-3 text-xs font-bold text-[#B42318] disabled:opacity-40"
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
                setConfirmClearInk(false);
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded bg-[#B42318] px-2.5 text-xs font-bold text-white"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Confirm clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearInk(false)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded border px-3 text-xs font-bold"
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
    ) : null;

  const body = (
    <div className="space-y-3 text-xs">
      {/* PEN SETTINGS */}
      {isPen && (
        <>
          <div>
            <p className="mb-1.5 font-bold">Nib style</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(['fountain', 'ballpoint'] as PenNibStyle[]).map((style) => {
                const active = inkSettings.penStyle === style;
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() =>
                      activateDockTool(
                        style === 'fountain' ? 'write-fountain' : 'write-ballpoint',
                      )
                    }
                    className="min-h-[44px] rounded border px-2 text-xs font-bold capitalize"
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
                    {style}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-bold">Pen colour</p>
            <div className="flex flex-wrap gap-2">
              {INK_PEN_SWATCHES.map((swatch) => {
                const selected =
                  inkSettings.penColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => updateInkSettings({ penColor: swatch.hex })}
                    title={swatch.label}
                    aria-label={`Pen colour: ${swatch.label}`}
                    aria-pressed={selected}
                    className="inline-flex h-11 w-11 items-center justify-center rounded border-2"
                    style={{
                      backgroundColor: swatch.hex,
                      borderColor: selected ? palette.accent : '#FFFFFF',
                      boxShadow: selected
                        ? `0 0 0 1px ${palette.accent}`
                        : '0 0 0 1px rgba(0,0,0,0.2)',
                    }}
                  >
                    {selected && <Check className="h-4 w-4 text-white" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-bold">Thickness (mm on paper)</p>
            <div className="grid grid-cols-2 gap-1.5">
              {INK_PEN_WIDTHS_MM.map((preset) => {
                const active = Math.abs(inkSettings.penWidthMm - preset.mm) < 1e-4;
                return (
                  <button
                    key={preset.mm}
                    type="button"
                    onClick={() => updateInkSettings({ penWidthMm: preset.mm })}
                    className="flex min-h-[44px] items-center justify-between rounded border px-2.5 text-xs font-bold tabular-nums"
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
                    <span>{preset.label}</span>
                    <span className="opacity-85">{preset.mm} mm</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="rounded border p-2.5"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <label className="flex min-h-[36px] cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={inkSettings.stylusOnly}
                onChange={(e) => updateInkSettings({ stylusOnly: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#1F5FBF]"
              />
              <span>
                <strong>Stylus-only</strong> (palm rejection: fingers pan/scroll)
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
                <span>Also allow mouse</span>
              </label>
            )}
          </div>

          {renderClearInkBlock()}
        </>
      )}

      {/* HIGHLIGHTER SETTINGS */}
      {isHighlighter && (
        <>
          <div>
            <p className="mb-1.5 font-bold">Highlighter colour</p>
            <div className="flex flex-wrap gap-2">
              {INK_HIGHLIGHTER_SWATCHES.map((swatch) => {
                const selected =
                  inkSettings.highlighterColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => updateInkSettings({ highlighterColor: swatch.hex })}
                    title={swatch.label}
                    aria-label={`Highlighter colour: ${swatch.label}`}
                    aria-pressed={selected}
                    className="inline-flex h-11 w-11 items-center justify-center rounded border-2"
                    style={{
                      backgroundColor: swatch.hex,
                      borderColor: selected ? palette.accent : '#FFFFFF',
                      boxShadow: selected
                        ? `0 0 0 1px ${palette.accent}`
                        : '0 0 0 1px rgba(0,0,0,0.2)',
                    }}
                  >
                    {selected && <Check className="h-4 w-4 text-slate-900" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-bold">Highlighter width (mm)</p>
            <div className="grid grid-cols-3 gap-1.5">
              {INK_HIGHLIGHTER_WIDTHS_MM.map((preset) => {
                const active = Math.abs(inkSettings.highlighterWidthMm - preset.mm) < 1e-4;
                return (
                  <button
                    key={preset.mm}
                    type="button"
                    onClick={() => updateInkSettings({ highlighterWidthMm: preset.mm })}
                    className="min-h-[44px] rounded border px-1.5 text-xs font-bold tabular-nums"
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
                    {preset.label} ({preset.mm})
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="rounded border p-2.5"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <label className="flex min-h-[36px] cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={inkSettings.stylusOnly}
                onChange={(e) => updateInkSettings({ stylusOnly: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#1F5FBF]"
              />
              <span>
                <strong>Stylus-only</strong> (palm rejection)
              </span>
            </label>
          </div>

          {renderClearInkBlock()}
        </>
      )}

      {/* ERASER SETTINGS */}
      {isEraser && (
        <>
          <div>
            <p className="mb-1.5 font-bold">Eraser mode</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'stroke', label: 'Whole stroke' },
                  { id: 'point', label: 'Partial radius' },
                  { id: 'object', label: 'Object' },
                  { id: 'rectangle', label: 'Rectangle' },
                  { id: 'lasso', label: 'Lasso' },
                ] as Array<{ id: EraserMode; label: string }>
              ).map((m) => {
                const active = inkSettings.eraserMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => activateDockTool(`erase-${m.id}`)}
                    className="min-h-[44px] rounded border px-2 text-xs font-bold"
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
          </div>

          {(inkSettings.eraserMode === 'stroke' || inkSettings.eraserMode === 'point') && (
            <div>
              <p className="mb-1.5 font-bold">Eraser size</p>
              <div className="grid grid-cols-3 gap-1.5">
                {INK_ERASER_RADII_MM.map((preset) => {
                  const active = Math.abs(inkSettings.eraserRadiusMm - preset.mm) < 1e-4;
                  return (
                    <button
                      key={preset.mm}
                      type="button"
                      onClick={() => updateInkSettings({ eraserRadiusMm: preset.mm })}
                      className="min-h-[44px] rounded border px-1.5 text-xs font-bold tabular-nums"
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
                      {preset.label} ({preset.mm} mm)
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {renderClearInkBlock()}
        </>
      )}

      {/* TEXT BOX SETTINGS */}
      {isText && (
        <>
          <div>
            <p className="mb-1.5 font-bold">Text colour</p>
            <div className="flex flex-wrap gap-2">
              {SHAPE_COLOUR_SWATCHES.map((hex) => {
                const selected = shapeSettings.strokeColor.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => updateShapeSettings({ strokeColor: hex })}
                    aria-label={`Text colour ${hex}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded border-2"
                    style={{
                      backgroundColor: hex,
                      borderColor: selected ? palette.accent : '#FFFFFF',
                      boxShadow: selected
                        ? `0 0 0 1px ${palette.accent}`
                        : '0 0 0 1px rgba(0,0,0,0.2)',
                    }}
                  >
                    {selected && <Check className="h-4 w-4 text-white" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-bold tabular-nums">
              Text size ({shapeSettings.fontSizeMm.toFixed(1)} mm)
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {TEXT_FONT_SIZES_MM.map((sz) => {
                const active = Math.abs(shapeSettings.fontSizeMm - sz) < 0.05;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => updateShapeSettings({ fontSizeMm: sz })}
                    className="min-h-[44px] rounded border px-1.5 text-xs font-bold tabular-nums"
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
                    {sz} mm
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-bold">Anchor new text box to</p>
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
                    className="min-h-[44px] rounded border px-2 text-xs font-bold disabled:opacity-45"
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
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* SHAPE & GRAPH CONSTRUCTION TOOL SETTINGS */}
      {isShapeOrConstruction && (
        <>
          <div>
            <p className="mb-1.5 font-bold">Line colour</p>
            <div className="flex flex-wrap gap-2">
              {SHAPE_COLOUR_SWATCHES.map((hex) => {
                const selected = shapeSettings.strokeColor.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => updateShapeSettings({ strokeColor: hex })}
                    aria-label={`Stroke colour ${hex}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded border-2"
                    style={{
                      backgroundColor: hex,
                      borderColor: selected ? palette.accent : '#FFFFFF',
                      boxShadow: selected
                        ? `0 0 0 1px ${palette.accent}`
                        : '0 0 0 1px rgba(0,0,0,0.2)',
                    }}
                  >
                    {selected && <Check className="h-4 w-4 text-white" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-bold">Line style</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(['solid', 'dashed', 'dotted'] as StrokeDashStyle[]).map((style) => {
                const active = shapeSettings.dashStyle === style;
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => updateShapeSettings({ dashStyle: style })}
                    className="min-h-[44px] rounded border px-2 text-xs font-bold capitalize"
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
                    {style}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-bold">Thickness (mm)</p>
            <div className="grid grid-cols-4 gap-1.5">
              {SHAPE_WIDTH_PRESETS_MM.map((w) => {
                const active = Math.abs(shapeSettings.strokeWidthMm - w) < 1e-4;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => updateShapeSettings({ strokeWidthMm: w })}
                    className="min-h-[44px] rounded border px-1 text-xs font-bold tabular-nums"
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
                    {w}
                  </button>
                );
              })}
            </div>
          </div>

          {isFillableShape && (
            <div
              className="space-y-2 rounded border p-2.5"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <p className="font-bold">Fill colour</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateShapeSettings({ fillColor: null, useGradientFill: false })
                  }
                  className="inline-flex min-h-[44px] items-center gap-1 rounded border px-2.5 text-xs font-bold"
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
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  None
                </button>
                {SHAPE_COLOUR_SWATCHES.slice(0, 6).map((hex) => {
                  const selected =
                    shapeSettings.fillColor?.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={`fill-${hex}`}
                      type="button"
                      onClick={() => updateShapeSettings({ fillColor: hex })}
                      aria-label={`Fill colour ${hex}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded border-2"
                      style={{
                        backgroundColor: hex,
                        borderColor: selected ? palette.accent : '#FFFFFF',
                        boxShadow: selected
                          ? `0 0 0 1px ${palette.accent}`
                          : '0 0 0 1px rgba(0,0,0,0.2)',
                      }}
                    >
                      {selected && <Check className="h-4 w-4 text-white" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              {shapeSettings.fillColor && (
                <div className="space-y-2 border-t pt-2" style={{ borderColor: palette.borderColor }}>
                  <label className="flex min-h-[32px] cursor-pointer items-center justify-between gap-2 font-bold">
                    <span>Two-colour gradient</span>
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
                        {SHAPE_COLOUR_SWATCHES.slice(0, 6).map((hex) => {
                          const selected =
                            shapeSettings.gradientColor2.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={`g2-${hex}`}
                              type="button"
                              onClick={() => updateShapeSettings({ gradientColor2: hex })}
                              aria-label={`Second gradient colour ${hex}`}
                              className="h-8 w-8 rounded border-2"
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
                      <label className="flex items-center justify-between gap-2">
                        <span>Angle ({shapeSettings.gradientAngleDeg}°)</span>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={15}
                          value={shapeSettings.gradientAngleDeg}
                          onChange={(e) =>
                            updateShapeSettings({
                              gradientAngleDeg: Number(e.target.value),
                            })
                          }
                          className="w-32 accent-[#1F5FBF]"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <label className="flex items-center justify-between gap-2 font-bold">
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

          <div
            className="space-y-2 rounded border p-2.5"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'paper', label: 'Anchor: Paper' },
                  { id: 'graph', label: 'Anchor: Graph' },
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
                    className="min-h-[44px] rounded border px-2 text-xs font-bold disabled:opacity-45"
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

            <label className="flex min-h-[32px] cursor-pointer items-center justify-between gap-2 font-bold">
              <span>Snap to gridlines</span>
              <input
                type="checkbox"
                checked={shapeSettings.gridSnap}
                onChange={(e) => updateShapeSettings({ gridSnap: e.target.checked })}
                className="h-4 w-4 accent-[#1F5FBF]"
              />
            </label>
          </div>
        </>
      )}

      {/* SELECT SETTINGS */}
      {isSelectCursor && (
        <>
          <div>
            <p className="mb-1.5 font-bold">Selection mode</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'click', toolId: 'select-click', label: 'Click' },
                  { id: 'rectangle', toolId: 'select-rectangle', label: 'Rectangle' },
                  { id: 'lasso', toolId: 'select-lasso', label: 'Lasso' },
                ] as Array<{ id: SelectionMode; toolId: string; label: string }>
              ).map((m) => {
                const active = selectionMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => activateDockTool(m.toolId)}
                    className="min-h-[44px] rounded border px-2 text-xs font-bold"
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
          </div>

          <p style={{ color: palette.textMuted }}>
            Click or draw around marks and shapes, then drag to move, drag corners to resize, or use the top handle to rotate.
          </p>

          {selectedObjectIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearSelection();
                closeMenu();
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded border px-3 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Clear selection ({selectedObjectIds.length})
            </button>
          )}
        </>
      )}

      {/* HAND / PAN SETTINGS */}
      {activeDockToolId === 'select-hand' && (
        <div className="space-y-2.5">
          <p style={{ color: palette.textMuted }}>
            Drag anywhere on the active sheet to pan smoothly. Tip: hold{' '}
            <strong>Space</strong> while using any tool to pan temporarily.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => fitPanelPage(activePageKind)}
              className="min-h-[44px] rounded border px-2 font-bold"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Fit page (0)
            </button>
            <button
              type="button"
              onClick={() => resetPanelView(activePageKind)}
              className="min-h-[44px] rounded border px-2 font-bold"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Zoom 100%
            </button>
          </div>
          {activePageKind === 'graph' && (
            <button
              type="button"
              onClick={() => fitGraphGrid()}
              className="min-h-[44px] w-full rounded border px-2 font-bold"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Fit graph grid area
            </button>
          )}
        </div>
      )}

      {/* PLOT POINT SETTINGS */}
      {activeDockToolId === 'graph-point' && (
        <div className="space-y-2.5">
          <label
            className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded border px-3 font-bold"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <span>Snap points to gridlines</span>
            <input
              type="checkbox"
              checked={pointSnapEnabled}
              onChange={(e) => setPointSnapEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#1F5FBF]"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setOpenMenuId(null);
              setActiveModal('points');
            }}
            className="min-h-[44px] w-full rounded border px-3 font-bold"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            Open plotted points list…
          </button>
        </div>
      )}

      {/* GRADIENT TRIANGLE SETTINGS */}
      {activeDockToolId === 'graph-gradient' && (
        <div className="space-y-2.5">
          <div>
            <p className="mb-1.5 font-bold">Point snap mode</p>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  { id: 'curve-or-grid', label: 'Snap to curve or grid' },
                  { id: 'grid', label: 'Snap to gridlines only' },
                  { id: 'free', label: 'Free coordinates' },
                ] as const
              ).map((m) => {
                const active = gradientToolState.snapMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setGradientToolState({ snapMode: m.id })}
                    className="min-h-[44px] rounded border px-3 text-left text-xs font-bold"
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
          </div>
          {gradientToolState.visible && (
            <button
              type="button"
              onClick={() => clearGradientTool()}
              className="min-h-[44px] w-full rounded border px-3 font-bold text-[#B42318]"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              Clear gradient triangle
            </button>
          )}
        </div>
      )}

      {/* TANGENT / NORMAL SETTINGS */}
      {(activeDockToolId === 'graph-tangent' || activeDockToolId === 'graph-normal') && (
        <div
          className="space-y-2 rounded border p-2.5"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <p className="font-bold">Display at contact point</p>
          <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 font-bold">
            <span>Show tangent line</span>
            <input
              type="checkbox"
              checked={tangentToolState.showTangent}
              onChange={(e) =>
                setTangentToolState({ showTangent: e.target.checked })
              }
              className="h-4 w-4 accent-[#1F5FBF]"
            />
          </label>
          <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 font-bold">
            <span>Show normal line</span>
            <input
              type="checkbox"
              checked={tangentToolState.showNormal}
              onChange={(e) =>
                setTangentToolState({ showNormal: e.target.checked })
              }
              className="h-4 w-4 accent-[#1F5FBF]"
            />
          </label>
        </div>
      )}

      {/* TRACE SETTINGS */}
      {activeDockToolId === 'graph-trace' && (
        <div className="space-y-2.5">
          <p style={{ color: palette.textMuted }}>
            Move along a curve to read exact coordinates. Click on a curve to pin or unpin the trace marker.
          </p>
          {traceState.pinned && (
            <button
              type="button"
              onClick={() =>
                setTraceState({ equationId: null, x: null, y: null, pinned: false })
              }
              className="min-h-[44px] w-full rounded border px-3 font-bold"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Unpin trace marker
            </button>
          )}
        </div>
      )}

      {activeDockToolId === null && (
        <p style={{ color: palette.textMuted }}>
          Teaching laser pointer is active. Move your pointer across the graph or writing page to highlight work.
        </p>
      )}
    </div>
  );

  const isSheet = layoutBox.mode === 'bottom-sheet';

  return createPortal(
    <>
      {isSheet && (
        <div
          data-menu-portal="true"
          className="fixed inset-0 z-[59] bg-black/30"
          onPointerDown={(e) => {
            e.stopPropagation();
            setOpenMenuId(null);
          }}
        />
      )}
      <div
        ref={popoverRef}
        data-menu-portal="true"
        role="dialog"
        aria-label={`${activeToolEntry?.label ?? 'Active tool'} settings`}
        onPointerDown={(e) => e.stopPropagation()}
        className={
          isSheet
            ? 'fixed inset-x-0 bottom-0 z-[60] flex flex-col rounded-t-lg border-t p-3.5 shadow-[0_-10px_30px_rgba(15,23,42,0.22)]'
            : 'fixed z-[60] flex flex-col rounded border p-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.24)]'
        }
        style={
          isSheet
            ? {
                maxHeight: `${layoutBox.maxHeight}px`,
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }
            : {
                left: `${layoutBox.left}px`,
                top: `${layoutBox.top}px`,
                width: `${layoutBox.width}px`,
                maxHeight: `${layoutBox.maxHeight}px`,
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }
        }
      >
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b pb-2"
          style={{ borderColor: palette.borderColor }}
        >
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold">
            <SlidersHorizontal
              className="h-4 w-4 shrink-0"
              style={{ color: palette.accent }}
              aria-hidden="true"
            />
            <span className="truncate">
              {activeToolEntry?.label ?? 'Teaching Pointer'} options
            </span>
          </span>
          <button
            type="button"
            onClick={closeMenu}
            aria-label="Close tool settings"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 overflow-y-auto pr-0.5">{body}</div>
      </div>
    </>,
    document.body,
  );
}
