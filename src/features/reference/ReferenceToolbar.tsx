import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Download,
  Eraser,
  EyeOff,
  FileText,
  FolderOpen,
  Hand,
  Highlighter,
  Lasso,
  LayoutGrid,
  Maximize,
  MessageSquare,
  Minimize,
  Minus,
  MoreHorizontal,
  MousePointer2,
  PanelLeft,
  Pencil,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Rows3,
  Search,
  Square,
  StickyNote,
  TextSelect,
  Trash2,
  Triangle,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { computeAnchoredMenuRect, type ComputedMenuLayout } from '../../core/menuPositioning';
import type { ThemePalette } from '../../core/themes';
import type {
  PdfAnnotationTool,
  PdfRotationDeg,
  PdfShapeSubKind,
} from '../../core/types';
import {
  WORKSPACE_LAYOUT_PRESETS,
  type ReferenceGroupToolId,
  type ReferenceScrollMode,
  type ReferenceToolGroupId,
  type ReferenceToolbarPrefs,
  type WorkspaceLayoutPresetId,
} from '../../core/workspace';

const INK_SWATCHES = ['#1F5FBF', '#1B2A4A', '#D9534F', '#009E73', '#D55E00', '#7C3AED'];
const HIGHLIGHTER_SWATCHES = ['#FDE047', '#86EFAC', '#93C5FD', '#F9A8D4', '#FDBA74'];
const STICKY_SWATCHES = ['#FEF08A', '#BAE6FD', '#BBF7D0', '#FBCFE8'];

const STROKE_WIDTH_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: 'Thin', value: 1.5 },
  { label: 'Medium', value: 2.2 },
  { label: 'Bold', value: 4 },
];

const ZOOM_MENU_PRESETS: ReadonlyArray<{ id: string; label: string; zoom?: number; fitMode?: 'fit-page' | 'fit-width' }> = [
  { id: 'fit-page', label: 'Fit page', fitMode: 'fit-page' },
  { id: 'fit-width', label: 'Fit width', fitMode: 'fit-width' },
  { id: 'z-50', label: '50%', zoom: 0.5 },
  { id: 'z-100', label: '100%', zoom: 1 },
  { id: 'z-200', label: '200%', zoom: 2 },
];

interface RefToolOption {
  id: ReferenceGroupToolId;
  label: string;
  shortLabel: string;
  shortcut: string;
  icon: typeof MousePointer2;
  pdfOnly?: boolean;
}

interface RefToolGroupDef {
  id: ReferenceToolGroupId;
  label: string;
  tools: ReadonlyArray<RefToolOption>;
}

const REF_TOOL_GROUPS: ReadonlyArray<RefToolGroupDef> = [
  {
    id: 'select',
    label: 'Select',
    tools: [
      { id: 'select', label: 'Select object', shortLabel: 'Select', shortcut: 'V', icon: MousePointer2 },
      { id: 'text-select', label: 'Text select', shortLabel: 'Text sel', shortcut: 'T', icon: TextSelect, pdfOnly: true },
      { id: 'lasso', label: 'Lasso select', shortLabel: 'Lasso', shortcut: 'L', icon: Lasso },
      { id: 'hand', label: 'Hand pan', shortLabel: 'Hand', shortcut: 'Space', icon: Hand },
    ],
  },
  {
    id: 'mark',
    label: 'Mark',
    tools: [
      { id: 'pen', label: 'Pen', shortLabel: 'Pen', shortcut: 'P', icon: PenTool },
      { id: 'pencil', label: 'Pencil', shortLabel: 'Pencil', shortcut: 'B', icon: Pencil },
      { id: 'highlighter', label: 'Highlighter', shortLabel: 'Highlight', shortcut: 'H', icon: Highlighter },
    ],
  },
  {
    id: 'add',
    label: 'Add',
    tools: [
      { id: 'text', label: 'Text box', shortLabel: 'Text', shortcut: 'X', icon: Type },
      { id: 'sticky-note', label: 'Sticky note', shortLabel: 'Sticky', shortcut: 'N', icon: StickyNote },
      { id: 'comment', label: 'Comment', shortLabel: 'Comment', shortcut: 'C', icon: MessageSquare },
    ],
  },
  {
    id: 'draw',
    label: 'Draw',
    tools: [
      { id: 'line', label: 'Line', shortLabel: 'Line', shortcut: 'I', icon: Minus },
      { id: 'arrow', label: 'Arrow', shortLabel: 'Arrow', shortcut: 'A', icon: ArrowRight },
      { id: 'shape', label: 'Shape', shortLabel: 'Shape', shortcut: 'S', icon: Square },
    ],
  },
  {
    id: 'erase',
    label: 'Erase',
    tools: [{ id: 'eraser', label: 'Eraser', shortLabel: 'Erase', shortcut: 'E', icon: Eraser }],
  },
];

const DRAWING_TOOLS = new Set<PdfAnnotationTool>([
  'pen',
  'pencil',
  'highlighter',
  'text',
  'sticky-note',
  'comment',
  'line',
  'arrow',
  'shape',
]);

type OpenPopoverId =
  | null
  | 'file'
  | 'zoom'
  | 'rotate'
  | 'layout'
  | 'overflow'
  | 'style'
  | `group:${ReferenceToolGroupId}`;

function findToolMeta(toolId: PdfAnnotationTool): {
  group: ReferenceToolGroupId;
  option: RefToolOption;
} {
  for (const g of REF_TOOL_GROUPS) {
    const found = g.tools.find((t) => t.id === toolId);
    if (found) return { group: g.id, option: found };
  }
  return { group: 'select', option: REF_TOOL_GROUPS[0].tools[0] };
}

function handleToolbarRowKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
  const target = e.target as HTMLElement;
  if (target.tagName === 'INPUT' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    return;
  }
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') {
    return;
  }
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLElement>(
      'button:not([disabled]):not([data-hidden="true"]), input:not([disabled])',
    ),
  ).filter((el) => el.offsetParent !== null);
  if (items.length === 0) return;
  const idx = items.indexOf(target);
  if (idx < 0) return;
  e.preventDefault();
  if (e.key === 'Home') {
    items[0].focus();
  } else if (e.key === 'End') {
    items[items.length - 1].focus();
  } else if (e.key === 'ArrowRight') {
    items[(idx + 1) % items.length].focus();
  } else {
    items[(idx - 1 + items.length) % items.length].focus();
  }
}

export interface ReferenceToolbarProps {
  palette: ThemePalette;
  isActivePanel: boolean;
  hasDocument: boolean;
  isPdf: boolean;
  pageCount: number;
  currentPage: number;
  pageInput: string;
  setPageInput: (v: string) => void;
  onGoToPage: (pageNumber: number) => void;
  zoomPct: number;
  fitMode: 'fit-page' | 'fit-width' | 'custom';
  onZoomBy: (factor: number) => void;
  onSetZoomPreset: (preset: { zoom?: number; fitMode?: 'fit-page' | 'fit-width' }) => void;
  effectiveRotation: PdfRotationDeg;
  onRotateBy: (delta: -90 | 90) => void;
  scrollMode: ReferenceScrollMode;
  onToggleScrollMode: () => void;
  thumbnailsOpen: boolean;
  onToggleThumbnails: () => void;
  searchActive: boolean;
  onToggleSearch: () => void;
  notesActive: boolean;
  notesCount: number;
  onToggleNotes: () => void;
  activePreset: WorkspaceLayoutPresetId;
  onSelectLayoutPreset: (preset: WorkspaceLayoutPresetId) => void;
  exporting: boolean;
  onOpenFile: () => void;
  onExportPdf: () => void;
  onRemoveFile: () => void;
  panelFullscreen: boolean;
  onTogglePanelFullscreen?: () => void;
  onClosePanel: () => void;
  onHeaderDoubleClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  headerContextTrigger: React.HTMLAttributes<HTMLDivElement>;
  // Annotation props
  toolbarPrefs: ReferenceToolbarPrefs;
  onUpdateToolbarPrefs: (patch: Partial<ReferenceToolbarPrefs>) => void;
  onToggleBarsShortcut: () => void;
  pdfTool: PdfAnnotationTool;
  onSelectPdfTool: (tool: PdfAnnotationTool) => void;
  pdfShapeType: PdfShapeSubKind;
  onSelectPdfShapeType: (shape: PdfShapeSubKind) => void;
  pdfStrokeColor: string;
  pdfHighlighterColor: string;
  pdfStickyColor: string;
  onSelectColor: (hex: string) => void;
  pdfStrokeWidthPt: number;
  onSelectStrokeWidthPt: (width: number) => void;
  pdfFontSizePt: number;
  onSelectFontSizePt: (size: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  selectedCount: number;
  onDeleteSelected: () => void;
  currentPageAnnotationCount: number;
  onClearCurrentPage: () => void;
}

export function ReferenceToolbar(props: ReferenceToolbarProps) {
  const {
    palette,
    isActivePanel,
    hasDocument,
    isPdf,
    pageCount,
    currentPage,
    pageInput,
    setPageInput,
    onGoToPage,
    zoomPct,
    fitMode,
    onZoomBy,
    onSetZoomPreset,
    effectiveRotation,
    onRotateBy,
    scrollMode,
    onToggleScrollMode,
    thumbnailsOpen,
    onToggleThumbnails,
    searchActive,
    onToggleSearch,
    notesActive,
    notesCount,
    onToggleNotes,
    activePreset,
    onSelectLayoutPreset,
    exporting,
    onOpenFile,
    onExportPdf,
    onRemoveFile,
    panelFullscreen,
    onTogglePanelFullscreen,
    onClosePanel,
    onHeaderDoubleClick,
    headerContextTrigger,
    toolbarPrefs,
    onUpdateToolbarPrefs,
    pdfTool,
    onSelectPdfTool,
    pdfShapeType,
    onSelectPdfShapeType,
    pdfStrokeColor,
    pdfHighlighterColor,
    pdfStickyColor,
    onSelectColor,
    pdfStrokeWidthPt,
    onSelectStrokeWidthPt,
    pdfFontSizePt,
    onSelectFontSizePt,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    selectedCount,
    onDeleteSelected,
    currentPageAnnotationCount,
    onClearCurrentPage,
  } = props;

  const [openPopover, setOpenPopover] = useState<OpenPopoverId>(null);
  const [confirmClearPage, setConfirmClearPage] = useState(false);
  const [autoHideRevealed, setAutoHideRevealed] = useState(false);
  const autoHideTimerRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const anchorRefs = useRef<Record<string, HTMLElement | null>>({});
  const [menuLayout, setMenuLayout] = useState<ComputedMenuLayout | null>(null);

  const isAnnotateMode = toolbarPrefs.mode === 'annotate';
  const showReadingBar =
    !toolbarPrefs.readingBarCollapsed && (!toolbarPrefs.autoHide || autoHideRevealed);
  const showAnnotationBar =
    hasDocument &&
    isAnnotateMode &&
    !toolbarPrefs.annotationBarCollapsed &&
    (!toolbarPrefs.autoHide || autoHideRevealed);
  const isAllHiddenOrCollapsed = !showReadingBar && !showAnnotationBar;

  const activeToolMeta = findToolMeta(pdfTool);
  const showDrawingStyleButton = hasDocument && DRAWING_TOOLS.has(pdfTool);

  const activeColor =
    pdfTool === 'highlighter'
      ? pdfHighlighterColor
      : pdfTool === 'sticky-note'
        ? pdfStickyColor
        : pdfStrokeColor;

  const activeSwatches = useMemo(() => {
    if (pdfTool === 'highlighter') return HIGHLIGHTER_SWATCHES;
    if (pdfTool === 'sticky-note') return STICKY_SWATCHES;
    return INK_SWATCHES;
  }, [pdfTool]);

  const widthLabel =
    pdfTool === 'text'
      ? `${pdfFontSizePt}pt`
      : pdfStrokeWidthPt >= 3.2
        ? 'Bold'
        : pdfStrokeWidthPt <= 1.8
          ? 'Thin'
          : 'Med';

  const setAnchor = (key: string) => (el: HTMLElement | null) => {
    anchorRefs.current[key] = el;
  };

  // Close popover on outside click / Escape
  useEffect(() => {
    if (!openPopover) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (target instanceof HTMLElement && target.closest('[data-ref-menu-trigger="true"]')) {
        return;
      }
      setOpenPopover(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const prev = openPopover;
        setOpenPopover(null);
        anchorRefs.current[prev]?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openPopover]);

  // Reset confirmClearPage when popover closes or page changes
  useEffect(() => {
    setConfirmClearPage(false);
  }, [currentPage, openPopover]);

  // Clear auto-hide timer on unmount
  useEffect(() => {
    return () => {
      if (autoHideTimerRef.current !== null) {
        window.clearTimeout(autoHideTimerRef.current);
      }
    };
  }, []);

  // Compute portal coordinates for active menu/flyout
  useLayoutEffect(() => {
    if (!openPopover || typeof window === 'undefined') {
      setMenuLayout(null);
      return;
    }
    const updatePos = () => {
      const anchor = anchorRefs.current[openPopover];
      const rect = anchor?.getBoundingClientRect() ?? {
        left: 16,
        top: 96,
        right: 120,
        bottom: 96,
        width: 80,
        height: 44,
      };
      const estSize =
        openPopover === 'overflow'
          ? { width: 256, height: 420 }
          : openPopover === 'style'
            ? { width: 244, height: 220 }
            : openPopover === 'layout'
              ? { width: 232, height: 320 }
              : { width: 204, height: 220 };
      setMenuLayout(
        computeAnchoredMenuRect({
          anchorRect: rect,
          menuSize: estSize,
          viewport: { width: window.innerWidth, height: window.innerHeight },
          preferredSide: 'bottom',
          phoneBreakpointPx: 420,
          edgeMarginPx: 8,
          gapPx: 4,
        }),
      );
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [openPopover]);

  const scheduleAutoHide = () => {
    if (!toolbarPrefs.autoHide || openPopover) return;
    if (autoHideTimerRef.current !== null) window.clearTimeout(autoHideTimerRef.current);
    autoHideTimerRef.current = window.setTimeout(() => {
      setAutoHideRevealed(false);
    }, 350);
  };

  const cancelAutoHide = () => {
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    if (toolbarPrefs.autoHide) {
      setAutoHideRevealed(true);
    }
  };

  const toggleMenu = (id: Exclude<OpenPopoverId, null>) => {
    setOpenPopover((prev) => (prev === id ? null : id));
  };

  const selectGroupTool = (groupId: ReferenceToolGroupId, toolId: ReferenceGroupToolId) => {
    onSelectPdfTool(toolId);
    onUpdateToolbarPrefs({
      lastToolByGroup: { [groupId]: toolId },
    });
    setOpenPopover(null);
  };

  const handleRestoreAll = () => {
    onUpdateToolbarPrefs({
      readingBarCollapsed: false,
      annotationBarCollapsed: toolbarPrefs.mode === 'annotate' ? false : toolbarPrefs.annotationBarCollapsed,
    });
    if (toolbarPrefs.autoHide) {
      setAutoHideRevealed(true);
    }
  };

  const Divider = () => (
    <span
      aria-hidden="true"
      className="mx-0.5 h-5 w-px shrink-0"
      style={{ backgroundColor: palette.borderColor }}
    />
  );

  const btnBase =
    'inline-flex min-h-[44px] min-w-[36px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded px-1 text-xs font-bold transition-colors hover:opacity-85 disabled:opacity-35 sm:min-w-[40px]';

  const renderPortalMenu = () => {
    if (!openPopover || !menuLayout || typeof document === 'undefined') return null;

    const menuItemClass =
      'flex min-h-[40px] w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs font-bold hover:opacity-85 disabled:opacity-40';

    const content = (() => {
      if (openPopover === 'file') {
        return (
          <>
            <button
              type="button"
              role="menuitem"
              className={menuItemClass}
              onClick={() => {
                setOpenPopover(null);
                onOpenFile();
              }}
            >
              <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">Open PDF or image</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!hasDocument || exporting}
              className={menuItemClass}
              onClick={() => {
                setOpenPopover(null);
                onExportPdf();
              }}
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">{exporting ? 'Exporting…' : 'Export PDF'}</span>
            </button>
            <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
            <button
              type="button"
              role="menuitem"
              disabled={!hasDocument}
              className={`${menuItemClass} text-[#B42318]`}
              onClick={() => {
                setOpenPopover(null);
                onRemoveFile();
              }}
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">Remove file</span>
            </button>
          </>
        );
      }

      if (openPopover === 'zoom') {
        return ZOOM_MENU_PRESETS.map((z) => {
          const isCurrent = z.fitMode
            ? fitMode === z.fitMode
            : fitMode === 'custom' && z.zoom !== undefined && Math.abs(zoomPct - z.zoom * 100) <= 1;
          return (
            <button
              key={z.id}
              type="button"
              role="menuitem"
              className={menuItemClass}
              style={
                isCurrent
                  ? { backgroundColor: palette.surfaceAltBg, color: palette.accent }
                  : undefined
              }
              onClick={() => {
                onSetZoomPreset({ zoom: z.zoom, fitMode: z.fitMode });
                setOpenPopover(null);
              }}
            >
              <span className="flex-1">{z.label}</span>
              {isCurrent && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            </button>
          );
        });
      }

      if (openPopover === 'rotate') {
        return (
          <>
            <button
              type="button"
              role="menuitem"
              disabled={!hasDocument}
              className={menuItemClass}
              onClick={() => {
                onRotateBy(-90);
                setOpenPopover(null);
              }}
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">Rotate 90° left</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!hasDocument}
              className={menuItemClass}
              onClick={() => {
                onRotateBy(90);
                setOpenPopover(null);
              }}
            >
              <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">Rotate 90° right</span>
            </button>
            {effectiveRotation !== 0 && (
              <div
                className="px-2.5 py-1 text-[11px] tabular-nums"
                style={{ color: palette.textMuted }}
              >
                Current rotation: {effectiveRotation}°
              </div>
            )}
          </>
        );
      }

      if (openPopover === 'layout') {
        return (
          <>
            {WORKSPACE_LAYOUT_PRESETS.map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="menuitem"
                  className={menuItemClass}
                  style={
                    active
                      ? { backgroundColor: palette.surfaceAltBg, color: palette.accent }
                      : undefined
                  }
                  onClick={() => {
                    onSelectLayoutPreset(preset.id);
                    setOpenPopover(null);
                  }}
                >
                  <span className="flex-1">{preset.label}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  {preset.shortcut && (
                    <kbd
                      className="rounded border px-1 py-0.5 text-[10px]"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                        color: palette.textMuted,
                      }}
                    >
                      {preset.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })}
          </>
        );
      }

      if (openPopover === 'style') {
        return (
          <div className="space-y-2.5 p-2">
            <div>
              <div className="mb-1.5 text-[11px] font-bold" style={{ color: palette.textMuted }}>
                Colour
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeSwatches.map((hex) => {
                  const selected = activeColor.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onSelectColor(hex)}
                      aria-label={`Select colour ${hex}`}
                      aria-pressed={selected}
                      className="h-7 w-7 rounded-full border-2 transition-transform hover:scale-105"
                      style={{
                        backgroundColor: hex,
                        borderColor: selected ? palette.textPrimary : '#FFFFFF',
                        boxShadow: selected
                          ? `0 0 0 1px ${palette.textPrimary}`
                          : '0 0 0 1px rgba(0,0,0,0.2)',
                      }}
                    />
                  );
                })}
              </div>
            </div>

            {toolbarPrefs.recentColors.length > 0 && (
              <div>
                <div className="mb-1.5 text-[11px] font-bold" style={{ color: palette.textMuted }}>
                  Recent colours
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {toolbarPrefs.recentColors.map((hex) => {
                    const selected = activeColor.toUpperCase() === hex.toUpperCase();
                    return (
                      <button
                        key={`recent-${hex}`}
                        type="button"
                        onClick={() => onSelectColor(hex)}
                        aria-label={`Recent colour ${hex}`}
                        aria-pressed={selected}
                        className="h-6 w-6 rounded-full border-2"
                        style={{
                          backgroundColor: hex,
                          borderColor: selected ? palette.textPrimary : '#FFFFFF',
                          boxShadow: '0 0 0 1px rgba(0,0,0,0.2)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {pdfTool === 'text' ? (
              <div>
                <div className="mb-1 text-[11px] font-bold" style={{ color: palette.textMuted }}>
                  Text size
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[11, 13, 16, 20].map((sz) => {
                    const active = pdfFontSizePt === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onSelectFontSizePt(sz)}
                        aria-pressed={active}
                        className="min-h-[34px] rounded border text-xs font-bold"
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
                        {sz}pt
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-1 text-[11px] font-bold" style={{ color: palette.textMuted }}>
                  Thickness
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {STROKE_WIDTH_PRESETS.map((w) => {
                    const active = Math.abs(pdfStrokeWidthPt - w.value) < 0.2;
                    return (
                      <button
                        key={w.label}
                        type="button"
                        onClick={() => onSelectStrokeWidthPt(w.value)}
                        aria-pressed={active}
                        className="flex min-h-[36px] flex-col items-center justify-center rounded border px-1 text-[11px] font-bold"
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
                        <span
                          aria-hidden="true"
                          className="mb-0.5 block w-6 rounded-full"
                          style={{
                            height: `${Math.max(1.5, Math.min(5, w.value))}px`,
                            backgroundColor: 'currentColor',
                          }}
                        />
                        <span>{w.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {pdfTool === 'shape' && (
              <div>
                <div className="mb-1 text-[11px] font-bold" style={{ color: palette.textMuted }}>
                  Shape
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'rectangle', label: 'Rect', icon: Square },
                      { id: 'ellipse', label: 'Ellipse', icon: Circle },
                      { id: 'triangle', label: 'Triangle', icon: Triangle },
                    ] as ReadonlyArray<{ id: PdfShapeSubKind; label: string; icon: typeof Square }>
                  ).map((sh) => {
                    const ShIcon = sh.icon;
                    const active = pdfShapeType === sh.id;
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => onSelectPdfShapeType(sh.id)}
                        aria-pressed={active}
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded border text-[11px] font-bold"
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
                        <ShIcon className="h-3 w-3" aria-hidden="true" />
                        <span>{sh.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      }

      if (openPopover.startsWith('group:')) {
        const groupId = openPopover.slice('group:'.length) as ReferenceToolGroupId;
        const group = REF_TOOL_GROUPS.find((g) => g.id === groupId);
        if (!group) return null;
        const visibleTools = group.tools.filter((t) => !t.pdfOnly || isPdf);
        return (
          <>
            <div
              className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide"
              style={{ color: palette.textMuted }}
            >
              {group.label}
            </div>
            {visibleTools.map((tool) => {
              const Icon = tool.icon;
              const active = pdfTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  role="menuitem"
                  className={menuItemClass}
                  style={
                    active
                      ? { backgroundColor: palette.surfaceAltBg, color: palette.accent }
                      : undefined
                  }
                  onClick={() => selectGroupTool(group.id, tool.id)}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{tool.label}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  <kbd
                    className="rounded border px-1 py-0.5 text-[10px]"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                      color: palette.textMuted,
                    }}
                  >
                    {tool.shortcut}
                  </kbd>
                </button>
              );
            })}
            {group.id === 'draw' && (
              <>
                <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
                <div
                  className="px-2.5 py-1 text-[11px] font-bold"
                  style={{ color: palette.textMuted }}
                >
                  Shape kind
                </div>
                <div className="grid grid-cols-3 gap-1 px-1.5 pb-1">
                  {(
                    [
                      { id: 'rectangle', label: 'Rect', icon: Square },
                      { id: 'ellipse', label: 'Ellipse', icon: Circle },
                      { id: 'triangle', label: 'Tri', icon: Triangle },
                    ] as ReadonlyArray<{ id: PdfShapeSubKind; label: string; icon: typeof Square }>
                  ).map((sh) => {
                    const ShIcon = sh.icon;
                    const active = pdfTool === 'shape' && pdfShapeType === sh.id;
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => {
                          onSelectPdfShapeType(sh.id);
                          selectGroupTool('draw', 'shape');
                        }}
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded border text-[11px] font-bold"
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
                        <ShIcon className="h-3 w-3" aria-hidden="true" />
                        <span>{sh.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </>
        );
      }

      // Overflow "⋯" menu: gives narrow & medium panels 100% access to every control
      return (
        <>
          {hasDocument && (
            <>
              <div className="px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                Mode
              </div>
              <div className="grid grid-cols-2 gap-1 px-1.5 py-1">
                {(['read', 'annotate'] as const).map((m) => {
                  const active = toolbarPrefs.mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onUpdateToolbarPrefs({
                          mode: m,
                          annotationBarCollapsed: m === 'annotate' ? false : toolbarPrefs.annotationBarCollapsed,
                        });
                        setOpenPopover(null);
                      }}
                      aria-pressed={active}
                      className="min-h-[36px] rounded border text-xs font-bold capitalize"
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
                      {m === 'read' ? 'Read' : 'Annotate'}
                    </button>
                  );
                })}
              </div>
              <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
            </>
          )}

          {hasDocument && (
            <>
              <div className="px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                View
              </div>
              {isPdf && (
                <button
                  type="button"
                  role="menuitem"
                  className={menuItemClass}
                  onClick={() => {
                    onToggleThumbnails();
                    setOpenPopover(null);
                  }}
                >
                  <PanelLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">Thumbnails</span>
                  {thumbnailsOpen && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className={menuItemClass}
                onClick={() => {
                  onRotateBy(-90);
                  setOpenPopover(null);
                }}
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1">Rotate left</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={menuItemClass}
                onClick={() => {
                  onRotateBy(90);
                  setOpenPopover(null);
                }}
              >
                <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1">Rotate right</span>
              </button>
              {isPdf && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    className={menuItemClass}
                    onClick={() => {
                      onToggleScrollMode();
                      setOpenPopover(null);
                    }}
                  >
                    <Rows3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1">
                      {scrollMode === 'continuous' ? 'Single page view' : 'Continuous scroll'}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={menuItemClass}
                    onClick={() => {
                      onToggleSearch();
                      setOpenPopover(null);
                    }}
                  >
                    <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1">Search PDF text</span>
                    {searchActive && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                </>
              )}
              <button
                type="button"
                role="menuitem"
                className={menuItemClass}
                onClick={() => {
                  onToggleNotes();
                  setOpenPopover(null);
                }}
              >
                <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1">Notes ({notesCount})</span>
                {notesActive && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
              <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
            </>
          )}

          <div className="px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
            Layout
          </div>
          {WORKSPACE_LAYOUT_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={`ov-${preset.id}`}
                type="button"
                role="menuitem"
                className={menuItemClass}
                style={
                  active
                    ? { backgroundColor: palette.surfaceAltBg, color: palette.accent }
                    : undefined
                }
                onClick={() => {
                  onSelectLayoutPreset(preset.id);
                  setOpenPopover(null);
                }}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="flex-1">{preset.label}</span>
                {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            );
          })}

          <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
          <button
            type="button"
            role="menuitem"
            className={menuItemClass}
            onClick={() => {
              onUpdateToolbarPrefs({ autoHide: !toolbarPrefs.autoHide });
              if (toolbarPrefs.autoHide) setAutoHideRevealed(true);
              setOpenPopover(null);
            }}
          >
            <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">Auto-hide bars</span>
            {toolbarPrefs.autoHide && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>

          {hasDocument && isAnnotateMode && currentPageAnnotationCount > 0 && (
            <>
              <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
              {selectedCount > 0 && (
                <button
                  type="button"
                  role="menuitem"
                  className={`${menuItemClass} text-[#B42318]`}
                  onClick={() => {
                    onDeleteSelected();
                    setOpenPopover(null);
                  }}
                >
                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">Delete selected ({selectedCount})</span>
                </button>
              )}
              {!confirmClearPage ? (
                <button
                  type="button"
                  role="menuitem"
                  className={menuItemClass}
                  onClick={() => setConfirmClearPage(true)}
                >
                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">Clear page annotations</span>
                </button>
              ) : (
                <div className="flex gap-1 px-1.5 py-1">
                  <button
                    type="button"
                    className="min-h-[36px] flex-1 rounded bg-[#B42318] px-2 text-xs font-bold text-white"
                    onClick={() => {
                      onClearCurrentPage();
                      setConfirmClearPage(false);
                      setOpenPopover(null);
                    }}
                  >
                    Confirm clear
                  </button>
                  <button
                    type="button"
                    className="min-h-[36px] rounded border px-2 text-xs font-bold"
                    style={{ borderColor: palette.borderColor }}
                    onClick={() => setConfirmClearPage(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}

          <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
          {onTogglePanelFullscreen && (
            <button
              type="button"
              role="menuitem"
              className={menuItemClass}
              onClick={() => {
                onTogglePanelFullscreen();
                setOpenPopover(null);
              }}
            >
              {panelFullscreen ? (
                <Minimize className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Maximize className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="flex-1">{panelFullscreen ? 'Exit fullscreen' : 'Fullscreen panel'}</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className={menuItemClass}
            onClick={() => {
              onClosePanel();
              setOpenPopover(null);
            }}
          >
            <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">Close Reference panel</span>
          </button>
        </>
      );
    })();

    return createPortal(
      <div
        ref={menuRef}
        data-menu-portal="true"
        role="menu"
        aria-label="Reference menu"
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed z-[70] flex flex-col overflow-y-auto rounded border p-1 shadow-[0_12px_32px_rgba(15,23,42,0.24)]"
        style={{
          left: `${menuLayout.left}px`,
          top: `${menuLayout.top}px`,
          width: `${menuLayout.width}px`,
          maxHeight: `${menuLayout.maxHeight}px`,
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        {content}
      </div>,
      document.body,
    );
  };

  return (
    <div
      className="relative shrink-0"
      onPointerEnter={cancelAutoHide}
      onPointerLeave={scheduleAutoHide}
    >
      {/* Slim collapsed / auto-hide strip */}
      {isAllHiddenOrCollapsed && (
        <div
          role="toolbar"
          aria-label="Reference collapsed toolbar strip"
          onClick={handleRestoreAll}
          onDoubleClick={onHeaderDoubleClick}
          {...headerContextTrigger}
          className="flex h-7 w-full cursor-pointer items-center justify-between gap-2 border-b px-2.5 text-[11px] font-bold transition-colors hover:opacity-90"
          style={{
            backgroundColor: isActivePanel ? palette.surfaceBg : palette.surfaceAltBg,
            borderColor: isActivePanel ? palette.accent : palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              aria-hidden="true"
              style={{
                backgroundColor: isActivePanel ? palette.accent : 'transparent',
                border: isActivePanel ? undefined : `1px solid ${palette.borderColor}`,
              }}
            />
            <span className="truncate">
              {hasDocument ? `${activeToolMeta.option.shortLabel}` : 'Reference'}
            </span>
            {hasDocument && isPdf && (
              <span className="tabular-nums" style={{ color: palette.textMuted }}>
                {currentPage} / {pageCount}
              </span>
            )}
            {hasDocument && (
              <span className="tabular-nums" style={{ color: palette.textMuted }}>
                {zoomPct}%
              </span>
            )}
            {toolbarPrefs.autoHide && (
              <span className="hidden sm:inline text-[10px]" style={{ color: palette.textMuted }}>
                Auto-hide
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleRestoreAll();
            }}
            title="Show Reference bars (Alt+T)"
            aria-label="Show Reference bars (Alt+T)"
            className="inline-flex h-6 w-8 items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textPrimary }}
          >
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Row 1: Reading bar — always ONE 44px row, never wraps */}
      {showReadingBar && (
        <div
          role="toolbar"
          aria-label="Reference reading bar"
          onKeyDown={handleToolbarRowKeyDown}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('button, input, select')) return;
            onHeaderDoubleClick(e);
          }}
          {...headerContextTrigger}
          className="flex h-[44px] max-h-[44px] w-full flex-nowrap items-center gap-0.5 overflow-hidden border-b px-1"
          style={{
            backgroundColor: isActivePanel ? palette.surfaceBg : palette.surfaceAltBg,
            borderColor: isActivePanel ? palette.accent : palette.borderColor,
          }}
        >
          {/* Active panel indicator */}
          <span
            className="ref-only-med ml-0.5 h-2 w-2 shrink-0 rounded-full"
            aria-hidden="true"
            style={{
              backgroundColor: isActivePanel ? palette.accent : 'transparent',
              border: isActivePanel ? undefined : `1px solid ${palette.borderColor}`,
            }}
          />

          {/* Cluster 1: File menu */}
          <button
            ref={setAnchor('file')}
            type="button"
            data-ref-menu-trigger="true"
            onClick={() => toggleMenu('file')}
            aria-haspopup="menu"
            aria-expanded={openPopover === 'file'}
            title="File: Open PDF or image, Export PDF, Remove file"
            aria-label="File menu"
            className={btnBase}
            style={{
              backgroundColor: openPopover === 'file' ? palette.accent : 'transparent',
              color: openPopover === 'file' ? palette.accentContrast : palette.textPrimary,
            }}
          >
            <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="ref-file-inline-label">File</span>
            <ChevronDown className="ref-only-wide h-3 w-3 shrink-0" aria-hidden="true" />
          </button>

          {/* Cluster 2: Pages (thumbnails toggle, prev, page box, next) */}
          {hasDocument && isPdf && (
            <>
              <Divider />
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={onToggleThumbnails}
                  aria-pressed={thumbnailsOpen}
                  title="Toggle page thumbnails"
                  aria-label="Toggle page thumbnails"
                  className={`ref-only-med ${btnBase}`}
                  style={
                    thumbnailsOpen
                      ? { backgroundColor: palette.accent, color: palette.accentContrast }
                      : { color: palette.textPrimary }
                  }
                >
                  <PanelLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => onGoToPage(currentPage - 1)}
                  title="Previous page (PageUp)"
                  aria-label="Previous PDF page"
                  className={btnBase}
                  style={{ color: palette.textPrimary }}
                >
                  <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = parseInt(pageInput, 10);
                    if (Number.isFinite(n)) onGoToPage(n);
                  }}
                  className="flex shrink-0 items-center gap-0.5 text-xs tabular-nums"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Page number"
                    title="Current page number"
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    onBlur={() => {
                      const n = parseInt(pageInput, 10);
                      if (Number.isFinite(n)) onGoToPage(n);
                      else setPageInput(String(currentPage));
                    }}
                    className="h-9 w-8 rounded border px-0.5 text-center text-xs font-bold"
                    style={{
                      backgroundColor: palette.paperBg,
                      borderColor: palette.borderColor,
                      color: palette.textPrimary,
                    }}
                  />
                  <span className="text-[11px] font-bold" style={{ color: palette.textMuted }}>
                    /{pageCount}
                  </span>
                </form>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() => onGoToPage(currentPage + 1)}
                  title="Next page (PageDown)"
                  aria-label="Next PDF page"
                  className={btnBase}
                  style={{ color: palette.textPrimary }}
                >
                  <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </>
          )}

          {/* Cluster 3: Zoom (−, % menu, +) */}
          {hasDocument && (
            <>
              <Divider />
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onZoomBy(1 / 1.15)}
                  title="Zoom out (−)"
                  aria-label="Zoom out PDF"
                  className={`ref-only-zoom-step ${btnBase}`}
                  style={{ color: palette.textPrimary }}
                >
                  <Minus className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <button
                  ref={setAnchor('zoom')}
                  type="button"
                  data-ref-menu-trigger="true"
                  onClick={() => toggleMenu('zoom')}
                  aria-haspopup="menu"
                  aria-expanded={openPopover === 'zoom'}
                  title="Zoom presets (Fit page, Fit width, 50%, 100%, 200%)"
                  aria-label={`Zoom ${zoomPct}%, open zoom menu`}
                  className="inline-flex min-h-[44px] min-w-[54px] shrink-0 items-center justify-center gap-0.5 rounded px-1 text-xs font-bold tabular-nums hover:opacity-85"
                  style={{
                    backgroundColor: openPopover === 'zoom' ? palette.accent : 'transparent',
                    color: openPopover === 'zoom' ? palette.accentContrast : palette.textPrimary,
                  }}
                >
                  <span>{zoomPct}%</span>
                  <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onZoomBy(1.15)}
                  title="Zoom in (+)"
                  aria-label="Zoom in PDF"
                  className={`ref-only-zoom-step ${btnBase}`}
                  style={{ color: palette.textPrimary }}
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </>
          )}

          {/* Cluster 4: View (rotate, single/continuous, search, Notes with count) — wide only inline, else in overflow menu */}
          {hasDocument && (
            <div className="ref-only-wide shrink-0 items-center gap-0.5">
              <Divider />
              <button
                ref={setAnchor('rotate')}
                type="button"
                data-ref-menu-trigger="true"
                onClick={() => toggleMenu('rotate')}
                aria-haspopup="menu"
                aria-expanded={openPopover === 'rotate'}
                title="Rotate page"
                aria-label="Rotate page"
                className={btnBase}
                style={{ color: palette.textPrimary }}
              >
                <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
              {isPdf && (
                <>
                  <button
                    type="button"
                    onClick={onToggleScrollMode}
                    aria-pressed={scrollMode === 'continuous'}
                    title={
                      scrollMode === 'continuous'
                        ? 'Switch to single page view'
                        : 'Switch to continuous scroll'
                    }
                    aria-label={
                      scrollMode === 'continuous'
                        ? 'Switch to single page view'
                        : 'Switch to continuous scroll'
                    }
                    className={btnBase}
                    style={
                      scrollMode === 'continuous'
                        ? { backgroundColor: palette.accent, color: palette.accentContrast }
                        : { color: palette.textPrimary }
                    }
                  >
                    <Rows3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="ref-label-wide">
                      {scrollMode === 'continuous' ? 'Scroll' : 'Single'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSearch}
                    aria-pressed={searchActive}
                    title="Search PDF text"
                    aria-label="Search PDF text"
                    className={btnBase}
                    style={
                      searchActive
                        ? { backgroundColor: palette.accent, color: palette.accentContrast }
                        : { color: palette.textPrimary }
                    }
                  >
                    <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onToggleNotes}
                aria-pressed={notesActive}
                title={`Notes and comments (${notesCount})`}
                aria-label={`Notes (${notesCount})`}
                className={`${btnBase} tabular-nums`}
                style={
                  notesActive
                    ? { backgroundColor: palette.accent, color: palette.accentContrast }
                    : { color: palette.textPrimary }
                }
              >
                <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="text-[11px]">{notesCount}</span>
              </button>
            </div>
          )}

          <div className="min-w-0 flex-1" />

          {/* Read | Annotate switch (inline at >= 540px, inside ⋯ menu on narrow) */}
          {hasDocument && (
            <div
              role="group"
              aria-label="Reading or Annotate mode"
              className="ref-mode-switch-inline shrink-0 items-center rounded border p-0.5"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              {(['read', 'annotate'] as const).map((m) => {
                const active = toolbarPrefs.mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      onUpdateToolbarPrefs({
                        mode: m,
                        annotationBarCollapsed:
                          m === 'annotate' ? false : toolbarPrefs.annotationBarCollapsed,
                      })
                    }
                    aria-pressed={active}
                    title={m === 'read' ? 'Read mode' : 'Annotate mode — show annotation bar'}
                    className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded px-2 text-[11px] font-bold transition-colors"
                    style={
                      active
                        ? { backgroundColor: palette.accent, color: palette.accentContrast }
                        : { color: palette.textPrimary }
                    }
                  >
                    {m === 'read' ? 'Read' : 'Annotate'}
                  </button>
                );
              })}
            </div>
          )}

          {/* Cluster 5: Layout menu (shared WORKSPACE_LAYOUT_PRESETS) — wide only inline */}
          <div className="ref-only-wide shrink-0 items-center gap-0.5">
            <Divider />
            <button
              ref={setAnchor('layout')}
              type="button"
              data-ref-menu-trigger="true"
              onClick={() => toggleMenu('layout')}
              aria-haspopup="menu"
              aria-expanded={openPopover === 'layout'}
              title="Switch workspace layout"
              aria-label="Layout menu"
              className={btnBase}
              style={{
                backgroundColor: openPopover === 'layout' ? palette.accent : 'transparent',
                color: openPopover === 'layout' ? palette.accentContrast : palette.textPrimary,
              }}
            >
              <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="ref-label-wide">Layout</span>
              <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Cluster 6: Auto-hide, Fullscreen, Close — wide only inline */}
          <div className="ref-only-wide shrink-0 items-center gap-0.5">
            <Divider />
            <button
              type="button"
              onClick={() => {
                onUpdateToolbarPrefs({ autoHide: !toolbarPrefs.autoHide });
                if (toolbarPrefs.autoHide) setAutoHideRevealed(true);
              }}
              aria-pressed={toolbarPrefs.autoHide}
              title={
                toolbarPrefs.autoHide
                  ? 'Disable auto-hide bars'
                  : 'Auto-hide bars while reading (hover top edge or tap strip to show)'
              }
              aria-label="Auto-hide Reference bars"
              className={btnBase}
              style={
                toolbarPrefs.autoHide
                  ? { backgroundColor: palette.accent, color: palette.accentContrast }
                  : { color: palette.textPrimary }
              }
            >
              <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
            {onTogglePanelFullscreen && (
              <button
                type="button"
                onClick={onTogglePanelFullscreen}
                title={panelFullscreen ? 'Exit fullscreen' : 'Fullscreen reference panel'}
                aria-label={panelFullscreen ? 'Exit fullscreen' : 'Fullscreen reference panel'}
                className={btnBase}
                style={
                  panelFullscreen
                    ? { backgroundColor: palette.accent, color: palette.accentContrast }
                    : { color: palette.textPrimary }
                }
              >
                {panelFullscreen ? (
                  <Minimize className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Maximize className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClosePanel}
              title="Close Reference panel"
              aria-label="Close Reference panel"
              className={btnBase}
              style={{ color: palette.textMuted }}
            >
              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Overflow "⋯" menu for narrow & medium panel widths */}
          <button
            ref={setAnchor('overflow')}
            type="button"
            data-ref-menu-trigger="true"
            onClick={() => toggleMenu('overflow')}
            aria-haspopup="menu"
            aria-expanded={openPopover === 'overflow'}
            title="More Reference options (View, Layout, Auto-hide, Fullscreen, Close)"
            aria-label="More Reference options"
            className={`ref-only-narrow ${btnBase}`}
            style={{
              backgroundColor: openPopover === 'overflow' ? palette.accent : 'transparent',
              color: openPopover === 'overflow' ? palette.accentContrast : palette.textPrimary,
            }}
          >
            <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>

          {/* Reading bar collapse chevron */}
          <button
            type="button"
            onClick={() => onUpdateToolbarPrefs({ readingBarCollapsed: true })}
            title="Collapse reading bar (Alt+T)"
            aria-label="Collapse reading bar (Alt+T)"
            className={btnBase}
            style={{ color: palette.textMuted }}
          >
            <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Row 2: Annotation bar — ONE 44px row, shown when Annotate mode is active */}
      {showAnnotationBar && (
        <div
          role="toolbar"
          aria-label="PDF annotation bar"
          onKeyDown={handleToolbarRowKeyDown}
          className="flex h-[44px] max-h-[44px] w-full flex-nowrap items-center gap-0.5 overflow-hidden border-b px-1"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          {REF_TOOL_GROUPS.map((group) => {
            const visibleTools = group.tools.filter((t) => !t.pdfOnly || isPdf);
            const remembered = toolbarPrefs.lastToolByGroup[group.id];
            const fallbackTool = visibleTools[0];
            const activeInGroup = visibleTools.find((t) => t.id === pdfTool);
            const shownTool =
              activeInGroup ??
              visibleTools.find((t) => t.id === remembered) ??
              fallbackTool;
            if (!shownTool) return null;
            const Icon = shownTool.icon;
            const isGroupActive = Boolean(activeInGroup);
            const isFlyoutOpen = openPopover === `group:${group.id}`;
            const hasFlyout = visibleTools.length > 1 || group.id === 'draw';

            return (
              <div
                key={group.id}
                className="flex shrink-0 items-center overflow-hidden rounded border"
                style={{
                  borderColor: isGroupActive || isFlyoutOpen ? palette.accent : palette.borderColor,
                  backgroundColor: isGroupActive ? palette.accent : palette.surfaceBg,
                  color: isGroupActive ? palette.accentContrast : palette.textPrimary,
                }}
              >
                <button
                  type="button"
                  onClick={() => selectGroupTool(group.id, shownTool.id)}
                  aria-pressed={isGroupActive}
                  title={`${shownTool.label} (${shownTool.shortcut}) — ${group.label}`}
                  aria-label={`${group.label}: ${shownTool.label} (${shownTool.shortcut})`}
                  className="inline-flex min-h-[40px] min-w-[28px] items-center justify-center gap-1 px-1 text-xs font-bold hover:opacity-90 sm:min-w-[38px] sm:px-1.5"
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="ref-label-wide">{shownTool.shortLabel}</span>
                </button>
                {hasFlyout && (
                  <button
                    ref={setAnchor(`group:${group.id}`)}
                    type="button"
                    data-ref-menu-trigger="true"
                    onClick={() => toggleMenu(`group:${group.id}`)}
                    aria-haspopup="menu"
                    aria-expanded={isFlyoutOpen}
                    title={`More ${group.label} tools`}
                    aria-label={`More ${group.label} tools`}
                    className="inline-flex min-h-[40px] min-w-[14px] items-center justify-center border-l px-0 hover:opacity-80 sm:min-w-[18px] sm:px-0.5"
                    style={{
                      borderColor: isGroupActive
                        ? 'rgba(255,255,255,0.28)'
                        : palette.borderColor,
                    }}
                  >
                    <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Compact Colour & Thickness popover (ONLY while a drawing/adding tool is active) */}
          {showDrawingStyleButton && (
            <>
              <Divider />
              <button
                ref={setAnchor('style')}
                type="button"
                data-ref-menu-trigger="true"
                onClick={() => toggleMenu('style')}
                aria-haspopup="menu"
                aria-expanded={openPopover === 'style'}
                title={`Colour and thickness (${widthLabel})`}
                aria-label={`Colour and thickness, currently ${widthLabel}`}
                className="inline-flex min-h-[38px] min-w-[36px] shrink-0 items-center justify-center gap-1 rounded border px-1.5 text-xs font-bold hover:opacity-90"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: openPopover === 'style' ? palette.accent : palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-full border"
                  style={{
                    backgroundColor: activeColor,
                    borderColor: 'rgba(15,23,42,0.28)',
                  }}
                />
                <span className="ref-label-wide">{widthLabel}</span>
              </button>
            </>
          )}

          <div className="min-w-0 flex-1" />

          {/* Right end: Undo, Redo (always visible) + collapse chevron */}
          <div className="flex shrink-0 items-center gap-0.5">
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={onDeleteSelected}
                title={`Delete ${selectedCount} selected`}
                aria-label={`Delete ${selectedCount} selected annotations`}
                className={`ref-only-wide ${btnBase} text-[#B42318]`}
              >
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>({selectedCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo annotation (Ctrl+Z)"
              aria-label="Undo PDF annotation"
              className="inline-flex min-h-[44px] min-w-[32px] shrink-0 items-center justify-center rounded hover:opacity-85 disabled:opacity-35 sm:min-w-[40px]"
              style={{ color: palette.textPrimary }}
            >
              <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo annotation (Ctrl+Y)"
              aria-label="Redo PDF annotation"
              className="inline-flex min-h-[44px] min-w-[32px] shrink-0 items-center justify-center rounded hover:opacity-85 disabled:opacity-35 sm:min-w-[40px]"
              style={{ color: palette.textPrimary }}
            >
              <Redo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateToolbarPrefs({ annotationBarCollapsed: true })}
              title="Collapse annotation bar"
              aria-label="Collapse annotation bar"
              className="inline-flex min-h-[44px] min-w-[28px] shrink-0 items-center justify-center rounded hover:opacity-85 sm:min-w-[36px]"
              style={{ color: palette.textMuted }}
            >
              <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Restore annotation bar micro-row ONLY when Reading bar is visible and Annotation bar was individually collapsed in Annotate mode */}
      {showReadingBar && hasDocument && isAnnotateMode && toolbarPrefs.annotationBarCollapsed && (
        <div
          className="flex h-6 w-full items-center justify-between border-b px-2 text-[11px] font-bold"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textMuted,
          }}
        >
          <span>Annotate · {activeToolMeta.option.shortLabel}</span>
          <button
            type="button"
            onClick={() => onUpdateToolbarPrefs({ annotationBarCollapsed: false })}
            title="Show annotation bar"
            aria-label="Show annotation bar"
            className="inline-flex h-5 items-center gap-1 rounded px-1.5 hover:opacity-80"
            style={{ color: palette.textPrimary }}
          >
            <span>Tools</span>
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {renderPortalMenu()}
    </div>
  );
}
