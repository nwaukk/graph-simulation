import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GripVertical,
  Minimize2,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Undo2,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CatalogIcon } from '../../core/catalogIcons';
import { computeAnchoredMenuRect, type ComputedMenuLayout } from '../../core/menuPositioning';
import { resolveThemePalette } from '../../core/themes';
import { useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import {
  MAX_PINNED_TOOLS,
  findDockToolById,
  getDockToolsByGroupForView,
  getVisibleDockGroupsForView,
  normalizePinnedTools,
  resolveActiveDockToolId,
  resolveGroupLastTool,
  type DockGroupMeta,
  type DockToolEntry,
  type ToolGroupId,
} from '../../core/toolCatalog';
import type { PdfAnnotationTool, PdfShapeSubKind } from '../../core/types';
import {
  clampFloatingDockPosition,
  getPanelZoomPct,
  resolveActivePanel,
  resolveDockOrientation,
  resolveToolDockDomain,
  type DockPosition,
} from '../../core/workspace';

const DOCK_ID_TO_PDF_TOOL: Record<string, { tool: PdfAnnotationTool; shape?: PdfShapeSubKind }> = {
  'select-click': { tool: 'select' },
  'select-lasso': { tool: 'lasso' },
  'select-hand': { tool: 'hand' },
  'write-fountain': { tool: 'pen' },
  'write-ballpoint': { tool: 'pencil' },
  'write-highlighter': { tool: 'highlighter' },
  'erase-stroke': { tool: 'eraser' },
  'shape-line': { tool: 'line' },
  'shape-arrow': { tool: 'arrow' },
  'shape-rectangle': { tool: 'shape', shape: 'rectangle' },
  'shape-triangle': { tool: 'shape', shape: 'triangle' },
  'shape-circle': { tool: 'shape', shape: 'ellipse' },
  'shape-ellipse': { tool: 'shape', shape: 'ellipse' },
  'shape-text': { tool: 'text' },
};

function mapPdfToolToDockId(tool: PdfAnnotationTool, shape: PdfShapeSubKind): string | null {
  switch (tool) {
    case 'select':
    case 'text-select':
      return 'select-click';
    case 'lasso':
      return 'select-lasso';
    case 'hand':
      return 'select-hand';
    case 'pen':
      return 'write-fountain';
    case 'pencil':
      return 'write-ballpoint';
    case 'highlighter':
      return 'write-highlighter';
    case 'eraser':
      return 'erase-stroke';
    case 'line':
      return 'shape-line';
    case 'arrow':
      return 'shape-arrow';
    case 'shape':
      return shape === 'triangle' ? 'shape-triangle' : shape === 'ellipse' ? 'shape-ellipse' : 'shape-rectangle';
    case 'text':
      return 'shape-text';
    default:
      return null;
  }
}
import { useAppStore } from '../../state/useAppStore';
import { ActiveToolSettingsPopover } from './ActiveToolSettingsPopover';

interface ToolDockProps {
  slot: DockPosition;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export function ToolDock({ slot }: ToolDockProps) {
  const dock = useAppStore((s) => s.dock);
  const layout = useAppStore((s) => s.layout);
  const appearance = useAppStore((s) => s.appearance);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const activeTool = useAppStore((s) => s.activeTool);
  const selectionMode = useAppStore((s) => s.selectionMode);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const activeMathsTool = useAppStore((s) => s.activeMathsTool);
  const tangentToolState = useAppStore((s) => s.tangentToolState);
  const instruments = useAppStore((s) => s.instruments);
  const rulerVisible = useAppStore((s) => s.rulerVisible);
  const views = useAppStore((s) => s.views);
  const referenceDoc = useAppStore((s) => s.referenceDoc);
  const setReferenceViewState = useAppStore((s) => s.setReferenceViewState);
  const undoStack = useAppStore((s) => s.undoStack);
  const redoStack = useAppStore((s) => s.redoStack);
  const referenceUndoStack = useAppStore((s) => s.referenceUndoStack);
  const referenceRedoStack = useAppStore((s) => s.referenceRedoStack);
  const openMenuId = useAppStore((s) => s.openMenuId);
  const pdfTool = useAppStore((s) => s.pdfTool);
  const pdfShapeType = useAppStore((s) => s.pdfShapeType);
  const setPdfTool = useAppStore((s) => s.setPdfTool);
  const setPdfShapeType = useAppStore((s) => s.setPdfShapeType);

  const setOpenMenuId = useAppStore((s) => s.setOpenMenuId);
  const activateDockTool = useAppStore((s) => s.activateDockTool);
  const togglePinnedTool = useAppStore((s) => s.togglePinnedTool);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const zoomPanelByFactor = useAppStore((s) => s.zoomPanelByFactor);
  const openContextMenu = useAppStore((s) => s.openContextMenu);

  const activePanel = resolveActivePanel(layout, activePageKind);
  const dockDomain = resolveToolDockDomain(activePanel);
  const isReferenceView = dockDomain === 'reference';
  const zoomTargetPanel: 'graph' | 'writing' = activePanel === 'writing' ? 'writing' : 'graph';

  const handleActivateToolForCurrentView = (toolId: string) => {
    if (isReferenceView) {
      const mapped = DOCK_ID_TO_PDF_TOOL[toolId];
      if (mapped) {
        if (mapped.shape) setPdfShapeType(mapped.shape);
        setPdfTool(mapped.tool);
      }
      return;
    }
    activateDockTool(toolId);
  };

  const dockContextTrigger = useContextMenuTrigger({
    onOpen: ({ clientX, clientY, target, source }) => {
      if (
        source === 'touch' &&
        target instanceof Element &&
        target.closest('[data-dock-group-btn="true"]')
      ) {
        return;
      }
      openContextMenu({ area: 'tool-dock' }, clientX, clientY);
    },
  });
  const fitPanelPage = useAppStore((s) => s.fitPanelPage);
  const setDockPosition = useAppStore((s) => s.setDockPosition);
  const setDockOrientation = useAppStore((s) => s.setDockOrientation);
  const setDockDensity = useAppStore((s) => s.setDockDensity);
  const setDockCollapsed = useAppStore((s) => s.setDockCollapsed);
  const setDockFloatingPos = useAppStore((s) => s.setDockFloatingPos);
  const resetDockPosition = useAppStore((s) => s.resetDockPosition);

  const palette = resolveThemePalette(appearance);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const groupMenuRef = useRef<HTMLDivElement | null>(null);
  const optionsMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const optionsBtnRef = useRef<HTMLButtonElement | null>(null);
  const groupArrowRefs = useRef<Partial<Record<ToolGroupId, HTMLButtonElement | null>>>({});
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef<boolean>(false);

  const [dragSnapHint, setDragSnapHint] = useState<DockPosition | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1366, height: 768 },
  );
  const [groupMenuLayout, setGroupMenuLayout] = useState<ComputedMenuLayout | null>(null);
  const [optionsMenuLayout, setOptionsMenuLayout] = useState<ComputedMenuLayout | null>(null);

  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isPhone = viewport.width < 640;
  // On phones, docked bars automatically sit in the horizontal bottom bar slot;
  // floating docks stay floating so users/tests can position near any corner.
  const effectiveSlot: DockPosition =
    isPhone && dock.position !== 'floating' ? 'bottom' : dock.position;
  const isThisSlotActive = effectiveSlot === slot;
  const isFloating = effectiveSlot === 'floating';
  const effectiveOrientation =
    isPhone && !isFloating
      ? 'horizontal'
      : resolveDockOrientation({ ...dock, position: effectiveSlot });
  const isHorizontal = effectiveOrientation === 'horizontal';
  const isCompact = dock.density === 'compact' || isPhone;

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    movedOutOfDock: boolean;
  } | null>(null);

  const activeGroupMenu: ToolGroupId | null = openMenuId?.startsWith('dock:')
    ? ((['select', 'write', 'shapes', 'erase', 'instruments', 'graph'] as ToolGroupId[]).find(
        (g) => openMenuId === `dock:${g}`,
      ) ?? null)
    : null;
  const optionsMenuOpen = openMenuId === 'dock:options';

  const clampCurrentFloating = () => {
    if (!dockRef.current || useAppStore.getState().dock.position !== 'floating') return;
    const rect = dockRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const current = useAppStore.getState().dock.floatingPos;
    const clamped = clampFloatingDockPosition(
      current,
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight, topInsetPx: 64, edgeMarginPx: 8 },
    );
    if (clamped.x !== current.x || clamped.y !== current.y) {
      setDockFloatingPos(clamped);
    }
  };

  useLayoutEffect(() => {
    if (!isThisSlotActive || !isFloating) return;
    clampCurrentFloating();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isThisSlotActive,
    isFloating,
    dock.collapsed,
    dock.density,
    dock.orientation,
    dock.pinnedTools.length,
    viewport.width,
    viewport.height,
  ]);

  useEffect(() => {
    if (!isThisSlotActive || !isFloating) return;
    const handleResize = () => clampCurrentFloating();
    window.addEventListener('resize', handleResize);
    const ro = dockRef.current ? new ResizeObserver(handleResize) : null;
    if (dockRef.current && ro) ro.observe(dockRef.current);
    return () => {
      window.removeEventListener('resize', handleResize);
      ro?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isThisSlotActive, isFloating, dock.collapsed, dock.density, dock.orientation]);

  // Compute portal coordinates for open group menu
  useLayoutEffect(() => {
    if (!isThisSlotActive || !activeGroupMenu || typeof window === 'undefined') {
      setGroupMenuLayout(null);
      return;
    }
    const updatePos = () => {
      const trigger = groupArrowRefs.current[activeGroupMenu];
      const rect = trigger?.getBoundingClientRect() ??
        dockRef.current?.getBoundingClientRect() ?? {
          left: 16,
          top: 80,
          right: 64,
          bottom: 124,
          width: 48,
          height: 44,
        };
      const itemsCount = getDockToolsByGroupForView(activeGroupMenu, dockDomain).length;
      setGroupMenuLayout(
        computeAnchoredMenuRect({
          anchorRect: rect,
          menuSize: {
            width: 304,
            height: Math.min(460, 72 + itemsCount * 54),
          },
          viewport: { width: window.innerWidth, height: window.innerHeight },
          dockPosition: effectiveSlot,
          phoneBreakpointPx: 640,
          edgeMarginPx: 8,
          gapPx: 8,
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
  }, [activeGroupMenu, dockDomain, effectiveSlot, isThisSlotActive]);

  // Compute portal coordinates for Dock Options menu
  useLayoutEffect(() => {
    if (!isThisSlotActive || !optionsMenuOpen || typeof window === 'undefined') {
      setOptionsMenuLayout(null);
      return;
    }
    const updatePos = () => {
      const rect = optionsBtnRef.current?.getBoundingClientRect() ??
        dockRef.current?.getBoundingClientRect() ?? {
          left: 16,
          top: 80,
          right: 64,
          bottom: 124,
          width: 48,
          height: 44,
        };
      setOptionsMenuLayout(
        computeAnchoredMenuRect({
          anchorRect: rect,
          menuSize: { width: 280, height: 390 },
          viewport: { width: window.innerWidth, height: window.innerHeight },
          dockPosition: effectiveSlot,
          phoneBreakpointPx: 640,
          edgeMarginPx: 8,
          gapPx: 8,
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
  }, [effectiveSlot, isThisSlotActive, optionsMenuOpen]);

  // Outside click & Escape handling for group menu & dock options
  useEffect(() => {
    if (!isThisSlotActive || (!activeGroupMenu && !optionsMenuOpen)) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (activeGroupMenu && groupMenuRef.current?.contains(target)) return;
      if (optionsMenuOpen && optionsMenuRef.current?.contains(target)) return;
      if (target instanceof HTMLElement && target.closest('[data-dock-menu-trigger="true"]')) {
        return;
      }
      setOpenMenuId(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const prevGroup = activeGroupMenu;
        const wasOptions = optionsMenuOpen;
        setOpenMenuId(null);
        if (prevGroup) {
          groupArrowRefs.current[prevGroup]?.focus();
        } else if (wasOptions) {
          optionsBtnRef.current?.focus();
        }
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeGroupMenu, isThisSlotActive, optionsMenuOpen, setOpenMenuId]);

  // Focus first item when opening a group menu
  useEffect(() => {
    if (!isThisSlotActive || !activeGroupMenu) return;
    requestAnimationFrame(() => {
      const firstItem = groupMenuRef.current?.querySelector<HTMLButtonElement>(
        '[data-group-menuitem="true"]',
      );
      firstItem?.focus();
    });
  }, [activeGroupMenu, isThisSlotActive]);

  if (!isThisSlotActive) {
    return null;
  }

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const computeEdgeSnap = (clientX: number, clientY: number): DockPosition => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (clientX <= 36) return 'left';
    if (clientX >= w - 36) return 'right';
    if (clientY >= 56 && clientY <= 96) return 'top';
    if (clientY >= h - 40) return 'bottom';
    return 'floating';
  };

  const handleGripPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || (e.buttons & 2) !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = dockRef.current?.getBoundingClientRect();
    const startPos = isFloating
      ? dock.floatingPos
      : {
          x: rect ? rect.left : 24,
          y: rect ? Math.max(64, rect.top) : 72,
        };

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: startPos.x,
      origY: startPos.y,
      movedOutOfDock: isFloating,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleGripPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const ds = dragStateRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;

    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    if (!ds.movedOutOfDock && Math.hypot(dx, dy) < 10) {
      return;
    }

    if (!ds.movedOutOfDock) {
      ds.movedOutOfDock = true;
      setDockPosition('floating');
    }

    const rect = dockRef.current?.getBoundingClientRect() ?? { width: 220, height: 56 };
    const clamped = clampFloatingDockPosition(
      { x: ds.origX + dx, y: ds.origY + dy },
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight, topInsetPx: 64, edgeMarginPx: 8 },
    );
    setDockFloatingPos(clamped);
    setDragSnapHint(computeEdgeSnap(e.clientX, e.clientY));
  };

  const handleGripPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const ds = dragStateRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (ds.movedOutOfDock && dragSnapHint && dragSnapHint !== 'floating') {
      setDockPosition(dragSnapHint);
    }
    dragStateRef.current = null;
    setDragSnapHint(null);
  };

  const activeDockToolId = isReferenceView
    ? mapPdfToolToDockId(pdfTool, pdfShapeType)
    : resolveActiveDockToolId({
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

  const anyInstrumentVisible =
    !isReferenceView &&
    (instruments.ruler.visible ||
      rulerVisible ||
      (dockDomain !== 'writing' && (instruments.protractor.visible || instruments.compass.visible)));

  const isToolActive = (tool: DockToolEntry): boolean => {
    if (!isReferenceView) {
      if (tool.id === 'inst-ruler') return instruments.ruler.visible;
      if (tool.id === 'inst-cm-ruler') return rulerVisible;
      if (tool.id === 'inst-protractor') return instruments.protractor.visible;
      if (tool.id === 'inst-compass') return instruments.compass.visible;
    }
    return activeDockToolId === tool.id;
  };

  const isGroupActive = (groupId: ToolGroupId): boolean => {
    if (groupId === 'instruments') return anyInstrumentVisible;
    return activeToolEntry?.group === groupId;
  };

  const visibleGroups: DockGroupMeta[] = getVisibleDockGroupsForView(dockDomain).filter(
    (g) => !dock.hiddenGroups.includes(g.id),
  );
  const allowedInViewIds = new Set(
    visibleGroups.flatMap((g) => getDockToolsByGroupForView(g.id, dockDomain).map((t) => t.id)),
  );
  const pinnedTools: DockToolEntry[] = normalizePinnedTools(dock.pinnedTools)
    .filter((id) => allowedInViewIds.has(id))
    .map((id) => findDockToolById(id))
    .filter((entry): entry is DockToolEntry => Boolean(entry));

  const canUndo = isReferenceView
    ? referenceUndoStack.length > 0 || undoStack.length > 0
    : undoStack.length > 0 || referenceUndoStack.length > 0;
  const canRedo = isReferenceView
    ? referenceRedoStack.length > 0 || redoStack.length > 0
    : redoStack.length > 0 || referenceRedoStack.length > 0;
  const zoomPct = getPanelZoomPct(activePanel, views, referenceDoc?.zoom ?? 1);

  const handleDockZoomStep = (factor: number) => {
    if (isReferenceView) {
      const current = referenceDoc?.zoom ?? 1;
      const next = Math.max(0.25, Math.min(4, Number((current * factor).toFixed(2))));
      setReferenceViewState({ zoom: next, fitMode: 'custom' });
      return;
    }
    zoomPanelByFactor(zoomTargetPanel, factor);
  };

  const handleDockFitPage = () => {
    if (isReferenceView) {
      setReferenceViewState({ fitMode: 'fit-page' });
      return;
    }
    fitPanelPage(zoomTargetPanel);
  };

  const showLabel = !isCompact && (isHorizontal || !isPhone);

  // Subtle colour swatch shown on the active-tool settings button
  const activeColorHint: string | null =
    activeDockToolId === 'write-fountain' || activeDockToolId === 'write-ballpoint'
      ? inkSettings.penColor
      : activeDockToolId === 'write-highlighter'
        ? inkSettings.highlighterColor
        : activeToolEntry?.group === 'shapes' ||
            (activeToolEntry?.group === 'graph' &&
              activeDockToolId !== 'graph-point' &&
              activeDockToolId !== 'graph-gradient' &&
              activeDockToolId !== 'graph-tangent' &&
              activeDockToolId !== 'graph-normal' &&
              activeDockToolId !== 'graph-trace')
          ? shapeSettings.strokeColor
          : null;

  const renderGroupArrowIcon = () => {
    if (effectiveSlot === 'left') return <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />;
    if (effectiveSlot === 'right') return <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />;
    if (effectiveSlot === 'bottom') return <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />;
    return <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />;
  };

  const dockContainerClass = isFloating
    ? `fixed z-40 flex rounded border p-1 shadow-[0_10px_28px_rgba(15,23,42,0.20)] ${
        isHorizontal
          ? 'max-w-[calc(100vw-16px)] flex-row items-center gap-1 overflow-x-auto'
          : 'max-h-[calc(100vh-80px)] flex-col items-stretch gap-1 overflow-y-auto'
      }`
    : isHorizontal
      ? 'flex w-full shrink-0 flex-row items-center gap-1 overflow-x-auto border-b px-1.5 py-1'
      : 'flex h-full shrink-0 flex-col items-stretch gap-1 overflow-y-auto overflow-x-hidden border-r px-1 py-1.5';

  const dockContainerStyle: React.CSSProperties = isFloating
    ? {
        left: `${dock.floatingPos.x}px`,
        top: `${dock.floatingPos.y}px`,
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }
    : {
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      };

  const renderGroupMenuPortal = () => {
    if (!activeGroupMenu || !groupMenuLayout || typeof document === 'undefined') return null;
    const meta = visibleGroups.find((g) => g.id === activeGroupMenu);
    const tools = getDockToolsByGroupForView(activeGroupMenu, dockDomain);
    const isSheet = groupMenuLayout.mode === 'bottom-sheet';

    const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const items = Array.from(
        groupMenuRef.current?.querySelectorAll<HTMLButtonElement>('[data-group-menuitem="true"]') ??
          [],
      );
      if (items.length === 0) return;
      const currentIdx = items.findIndex((el) => el === document.activeElement);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(currentIdx + 1) % items.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(currentIdx - 1 + items.length) % items.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1].focus();
      }
    };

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
          ref={groupMenuRef}
          data-menu-portal="true"
          role="menu"
          aria-label={`${meta?.label ?? activeGroupMenu} tools`}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={handleMenuKeyDown}
          className={
            isSheet
              ? 'fixed inset-x-0 bottom-0 z-[60] flex flex-col rounded-t-lg border-t p-3 shadow-[0_-10px_30px_rgba(15,23,42,0.22)]'
              : 'fixed z-[60] flex flex-col rounded border p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.24)]'
          }
          style={
            isSheet
              ? {
                  maxHeight: `${groupMenuLayout.maxHeight}px`,
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }
              : {
                  left: `${groupMenuLayout.left}px`,
                  top: `${groupMenuLayout.top}px`,
                  width: `${groupMenuLayout.width}px`,
                  maxHeight: `${groupMenuLayout.maxHeight}px`,
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }
          }
        >
          <div
            className="flex shrink-0 items-center justify-between gap-2 border-b px-2 pb-2"
            style={{ borderColor: palette.borderColor }}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{meta?.label ?? activeGroupMenu}</p>
              <p className="truncate text-[11px]" style={{ color: palette.textMuted }}>
                Tap a tool to choose · ★ Pin up to {MAX_PINNED_TOOLS}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpenMenuId(null);
                groupArrowRefs.current[activeGroupMenu]?.focus();
              }}
              aria-label={`Close ${meta?.label ?? 'tool'} menu`}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded hover:opacity-80"
              style={{ color: palette.textMuted }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-1.5 flex-1 space-y-1 overflow-y-auto">
            {tools.map((tool) => {
              const active = isToolActive(tool);
              const pinned = dock.pinnedTools.includes(tool.id);
              const pinDisabled = !pinned && dock.pinnedTools.length >= MAX_PINNED_TOOLS;

              return (
                <div
                  key={tool.id}
                  className="flex items-center gap-1 rounded"
                  style={
                    active
                      ? { backgroundColor: palette.surfaceAltBg }
                      : undefined
                  }
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-group-menuitem="true"
                    onClick={() => {
                      handleActivateToolForCurrentView(tool.id);
                      setOpenMenuId(null);
                    }}
                    className="flex min-h-[44px] flex-1 items-center gap-2.5 rounded px-2 py-1.5 text-left hover:opacity-85"
                  >
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border"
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
                      <CatalogIcon id={tool.icon} className="h-4 w-4" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <span className="truncate">{tool.label}</span>
                        {active && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: palette.accent }}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span
                        className="block truncate text-[11px]"
                        style={{ color: palette.textMuted }}
                      >
                        {tool.description}
                      </span>
                    </span>

                    {tool.shortcut && (
                      <kbd
                        className="shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: palette.surfaceAltBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      >
                        {tool.shortcut}
                      </kbd>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={pinDisabled}
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePinnedTool(tool.id);
                    }}
                    title={
                      pinned
                        ? `Unpin ${tool.label}`
                        : pinDisabled
                          ? `Maximum ${MAX_PINNED_TOOLS} pinned tools reached`
                          : `Pin ${tool.label} to dock`
                    }
                    aria-label={
                      pinned ? `Unpin ${tool.label}` : `Pin ${tool.label} to dock`
                    }
                    aria-pressed={pinned}
                    className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded hover:opacity-80 disabled:opacity-30"
                    style={{
                      color: pinned ? palette.accent : palette.textMuted,
                    }}
                  >
                    <Star
                      className="h-4 w-4"
                      fill={pinned ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </>,
      document.body,
    );
  };

  const renderDockOptionsPortal = () => {
    if (!optionsMenuOpen || !optionsMenuLayout || typeof document === 'undefined') return null;
    const isSheet = optionsMenuLayout.mode === 'bottom-sheet';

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
          ref={optionsMenuRef}
          data-menu-portal="true"
          role="dialog"
          aria-label="Tool dock layout options"
          onPointerDown={(e) => e.stopPropagation()}
          className={
            isSheet
              ? 'fixed inset-x-0 bottom-0 z-[60] flex flex-col rounded-t-lg border-t p-3.5 shadow-[0_-10px_30px_rgba(15,23,42,0.22)]'
              : 'fixed z-[60] flex flex-col rounded border p-3 shadow-[0_12px_32px_rgba(15,23,42,0.24)]'
          }
          style={
            isSheet
              ? {
                  maxHeight: `${optionsMenuLayout.maxHeight}px`,
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }
              : {
                  left: `${optionsMenuLayout.left}px`,
                  top: `${optionsMenuLayout.top}px`,
                  width: `${optionsMenuLayout.width}px`,
                  maxHeight: `${optionsMenuLayout.maxHeight}px`,
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }
          }
        >
          <div
            className="flex items-center justify-between border-b pb-2"
            style={{ borderColor: palette.borderColor }}
          >
            <span className="text-sm font-bold">Dock layout</span>
            <button
              type="button"
              onClick={() => {
                setOpenMenuId(null);
                optionsBtnRef.current?.focus();
              }}
              aria-label="Close dock layout options"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
              style={{ color: palette.textMuted }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2.5 space-y-3 overflow-y-auto text-xs">
            <div>
              <p className="mb-1.5 font-bold">Dock position</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['left', 'right', 'top', 'bottom', 'floating'] as DockPosition[]).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => {
                      setDockPosition(pos);
                      setOpenMenuId(null);
                    }}
                    className="min-h-[44px] rounded border px-2 font-bold capitalize"
                    style={
                      dock.position === pos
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
                    {pos}
                  </button>
                ))}
              </div>
              {isPhone && dock.position !== 'floating' && (
                <p className="mt-1 text-[11px]" style={{ color: palette.textMuted }}>
                  On phones, docked bars stay along the bottom edge for extra page room.
                </p>
              )}
            </div>

            {dock.position === 'floating' && (
              <div>
                <p className="mb-1.5 font-bold">Floating shape</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['horizontal', 'vertical'] as const).map((ori) => (
                    <button
                      key={ori}
                      type="button"
                      onClick={() => setDockOrientation(ori)}
                      className="min-h-[44px] rounded border px-2 font-bold capitalize"
                      style={
                        dock.orientation === ori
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
                      {ori}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-1.5 font-bold">Button labels</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'compact', label: 'Icons only' },
                    { id: 'expanded', label: 'With names' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDockDensity(d.id)}
                    className="min-h-[44px] rounded border px-2 font-bold"
                    style={
                      dock.density === d.id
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
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 border-t pt-2.5" style={{ borderColor: palette.borderColor }}>
              <button
                type="button"
                onClick={() => {
                  setDockCollapsed(!dock.collapsed);
                  setOpenMenuId(null);
                }}
                className="min-h-[44px] rounded border px-2 font-bold"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                {dock.collapsed ? 'Expand dock' : 'Collapse dock'}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetDockPosition();
                  setOpenMenuId(null);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded border px-2 font-bold"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset dock
              </button>
            </div>
          </div>
        </div>
      </>,
      document.body,
    );
  };

  if (layout.focusMode) {
    return null;
  }

  if (dock.collapsed) {
    if (!isFloating && (effectiveSlot === 'left' || effectiveSlot === 'right')) {
      return (
        <aside
          ref={dockRef}
          {...dockContextTrigger}
          role="toolbar"
          aria-label="Collapsed tool dock"
          onPointerDown={(e) => e.stopPropagation()}
          className={`flex w-10 shrink-0 flex-col items-center py-2 ${
            effectiveSlot === 'left' ? 'border-r' : 'border-l'
          }`}
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <button
            type="button"
            onClick={() => setDockCollapsed(false)}
            aria-label="Expand tool dock"
            title="Expand tool dock"
            className="inline-flex h-8 w-8 items-center justify-center rounded border hover:opacity-90"
            style={{
              backgroundColor: palette.accent,
              borderColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            <Wrench className="h-4 w-4" aria-hidden="true" />
          </button>
        </aside>
      );
    }

    return (
      <div
        ref={dockRef}
        {...dockContextTrigger}
        data-menu-portal="true"
        role="toolbar"
        aria-label="Collapsed tool dock"
        onPointerDown={(e) => e.stopPropagation()}
        className={`flex items-center gap-1 rounded border p-1 shadow-md ${
          isFloating ? 'fixed z-40' : 'm-1'
        }`}
        style={
          isFloating
            ? {
                left: `${dock.floatingPos.x}px`,
                top: `${dock.floatingPos.y}px`,
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }
            : {
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }
        }
      >
        <button
          type="button"
          onPointerDown={handleGripPointerDown}
          onPointerMove={handleGripPointerMove}
          onPointerUp={handleGripPointerUp}
          onPointerCancel={handleGripPointerUp}
          title="Drag to move or snap dock"
          aria-label="Drag collapsed dock"
          className="inline-flex min-h-[44px] min-w-[44px] cursor-grab items-center justify-center rounded active:cursor-grabbing"
          style={{ touchAction: 'none', color: palette.textMuted }}
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setDockCollapsed(false)}
          aria-label="Expand tool dock"
          title="Expand tool dock"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded px-3 text-xs font-bold"
          style={{
            backgroundColor: palette.accent,
            color: palette.accentContrast,
          }}
        >
          <Wrench className="h-4 w-4" aria-hidden="true" />
          <span>Tools</span>
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        ref={dockRef}
        {...dockContextTrigger}
        role="toolbar"
        aria-label="Drawing and maths tool dock"
        aria-orientation={isHorizontal ? 'horizontal' : 'vertical'}
        data-dock-slot={effectiveSlot}
        onPointerDown={(e) => e.stopPropagation()}
        className={dockContainerClass}
        style={dockContainerStyle}
      >
        {/* Drag handle + Dock options */}
        <div
          className={`flex shrink-0 items-center justify-between gap-0.5 border-b pb-1 ${
            isHorizontal ? 'border-b-0 border-r pb-0 pr-1' : ''
          }`}
          style={{ borderColor: palette.borderColor }}
        >
          <button
            type="button"
            onPointerDown={handleGripPointerDown}
            onPointerMove={handleGripPointerMove}
            onPointerUp={handleGripPointerUp}
            onPointerCancel={handleGripPointerUp}
            title="Drag dock to left, right, top, bottom or float"
            aria-label="Move tool dock"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-grab items-center justify-center rounded hover:opacity-80 active:cursor-grabbing"
            style={{ touchAction: 'none', color: palette.textMuted }}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            ref={optionsBtnRef}
            type="button"
            data-dock-menu-trigger="true"
            onClick={() =>
              setOpenMenuId(optionsMenuOpen ? null : 'dock:options')
            }
            aria-haspopup="dialog"
            aria-expanded={optionsMenuOpen}
            title="Dock position and label settings"
            aria-label="Dock position and label settings"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{
              backgroundColor: optionsMenuOpen ? palette.accent : 'transparent',
              color: optionsMenuOpen ? palette.accentContrast : palette.textMuted,
            }}
          >
            <Wrench className="h-4 w-4" aria-hidden="true" />
          </button>

          {!isPhone && (
            <button
              type="button"
              onClick={() => setDockCollapsed(true)}
              title="Collapse tool dock"
              aria-label="Collapse tool dock"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
              style={{ color: palette.textMuted }}
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Always-visible: Undo, Redo */}
        <div
          className={`flex shrink-0 items-center gap-0.5 border-b pb-1 ${
            isHorizontal ? 'flex-row border-b-0 border-r pb-0 pr-1' : 'flex-col'
          }`}
          style={{ borderColor: palette.borderColor }}
          role="group"
          aria-label="Undo and redo"
        >
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo (Ctrl+Z)"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-35"
            style={{ color: palette.textPrimary }}
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo (Ctrl+Y)"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-35"
            style={{ color: palette.textPrimary }}
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Always-visible: Zoom controls */}
        <div
          className={`flex shrink-0 items-center gap-0.5 border-b pb-1 ${
            isHorizontal ? 'flex-row border-b-0 border-r pb-0 pr-1' : 'flex-col'
          }`}
          style={{ borderColor: palette.borderColor }}
          role="group"
          aria-label="Zoom controls"
        >
          <button
            type="button"
            onClick={() => handleDockZoomStep(1 / 1.2)}
            title="Zoom out (-)"
            aria-label="Zoom out"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-85"
            style={{ color: palette.textPrimary }}
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleDockFitPage}
            title="Fit page to window (0)"
            aria-label={`Zoom ${zoomPct}%, click to fit page`}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded px-1 text-[11px] font-bold tabular-nums hover:opacity-85"
            style={{
              backgroundColor: palette.surfaceAltBg,
              color: palette.textPrimary,
            }}
          >
            {zoomPct}%
          </button>

          <button
            type="button"
            onClick={() => handleDockZoomStep(1.2)}
            title="Zoom in (+)"
            aria-label="Zoom in"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-85"
            style={{ color: palette.textPrimary }}
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Pinned Favourite Tools (up to 6) */}
        {pinnedTools.length > 0 && (
          <div
            className={`flex shrink-0 items-center gap-1 border-b pb-1 ${
              isHorizontal ? 'flex-row border-b-0 border-r pb-0 pr-1' : 'flex-col'
            }`}
            style={{ borderColor: palette.borderColor }}
            role="group"
            aria-label="Pinned favourite tools"
          >
            {pinnedTools.map((tool) => {
              const active = isToolActive(tool);
              return (
                <button
                  key={`pin-${tool.id}`}
                  type="button"
                  onClick={() => handleActivateToolForCurrentView(tool.id)}
                  title={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ''} — Pinned favourite`}
                  aria-label={`${tool.label} (Pinned favourite)`}
                  aria-pressed={active}
                  className={`relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border text-xs font-bold transition-colors ${
                    showLabel ? 'gap-1.5 px-2' : ''
                  }`}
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
                  <CatalogIcon id={tool.icon} className="h-4 w-4" />
                  {showLabel && (
                    <span className="max-w-[96px] truncate">{tool.shortLabel}</span>
                  )}
                  <Star
                    className="absolute right-0.5 top-0.5 h-2.5 w-2.5"
                    fill="currentColor"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        )}

        {/* 6 Grouped Hands-On Tool Buttons (one button per non-empty group + attached submenu arrow) */}
        <div
          className={`flex shrink-0 items-stretch gap-1 border-b pb-1 ${
            isHorizontal ? 'flex-row border-b-0 border-r pb-0 pr-1' : 'flex-col'
          }`}
          style={{ borderColor: palette.borderColor }}
          role="group"
          aria-label="Tool groups"
        >
          {visibleGroups.map((group) => {
            const active = isGroupActive(group.id);
            const displayedTool =
              active && activeToolEntry && activeToolEntry.group === group.id
                ? activeToolEntry
                : resolveGroupLastTool(group.id, dock.lastUsedByGroup);
            const isOpen = activeGroupMenu === group.id;

            return (
              <div
                key={group.id}
                role="group"
                aria-label={group.label}
                className={`flex shrink-0 items-stretch overflow-hidden rounded border ${
                  isHorizontal ? 'flex-row' : showLabel ? 'flex-row' : 'flex-col'
                }`}
                style={{
                  borderColor: active || isOpen ? palette.accent : palette.borderColor,
                }}
              >
                <button
                  type="button"
                  data-dock-group-btn="true"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (e.button !== 0 || (e.buttons & 2) !== 0) return;
                    longPressFiredRef.current = false;
                    clearLongPressTimer();
                    longPressTimerRef.current = window.setTimeout(() => {
                      longPressFiredRef.current = true;
                      setOpenMenuId(`dock:${group.id}`);
                    }, 450);
                  }}
                  onPointerUp={() => clearLongPressTimer()}
                  onPointerLeave={() => clearLongPressTimer()}
                  onPointerCancel={() => clearLongPressTimer()}
                  onClick={() => {
                    if (longPressFiredRef.current) {
                      longPressFiredRef.current = false;
                      return;
                    }
                    handleActivateToolForCurrentView(displayedTool.id);
                  }}
                  title={`${displayedTool.label}${displayedTool.shortcut ? ` (${displayedTool.shortcut})` : ''} — ${group.label} (hold or tap arrow for more)`}
                  aria-label={`${group.shortLabel}: ${displayedTool.label}`}
                  aria-pressed={active}
                  className={`inline-flex min-h-[44px] min-w-[44px] flex-1 items-center text-xs font-bold transition-colors ${
                    showLabel ? 'justify-start gap-1.5 px-2' : 'justify-center px-1.5'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: palette.accent,
                          color: palette.accentContrast,
                        }
                      : {
                          backgroundColor: palette.surfaceBg,
                          color: palette.textPrimary,
                        }
                  }
                >
                  <CatalogIcon id={displayedTool.icon} className="h-4 w-4 shrink-0" />
                  {showLabel && (
                    <span className="truncate">{displayedTool.shortLabel}</span>
                  )}
                </button>

                <button
                  ref={(el) => {
                    groupArrowRefs.current[group.id] = el;
                  }}
                  type="button"
                  data-dock-menu-trigger="true"
                  onClick={() => {
                    setOpenMenuId(isOpen ? null : `dock:${group.id}`);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setOpenMenuId(`dock:${group.id}`);
                    }
                  }}
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  aria-label={`Choose ${group.label} tool`}
                  title={`More ${group.label} tools`}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border-l hover:opacity-85"
                  style={{
                    borderColor: active || isOpen ? palette.accent : palette.borderColor,
                    borderLeftWidth: isHorizontal || showLabel ? '1px' : '0px',
                    borderTopWidth: !isHorizontal && !showLabel ? '1px' : '0px',
                    backgroundColor: isOpen
                      ? palette.accent
                      : active
                        ? palette.surfaceAltBg
                        : palette.surfaceAltBg,
                    color: isOpen ? palette.accentContrast : palette.textPrimary,
                  }}
                >
                  {renderGroupArrowIcon()}
                </button>
              </div>
            );
          })}
        </div>

        {/* Single Contextual Active-Tool Settings Trigger */}
        <button
          ref={settingsBtnRef}
          type="button"
          data-active-settings-trigger="true"
          onClick={() =>
            setOpenMenuId(openMenuId === 'dock:active-settings' ? null : 'dock:active-settings')
          }
          aria-haspopup="dialog"
          aria-expanded={openMenuId === 'dock:active-settings'}
          title={`Options for ${activeToolEntry?.label ?? 'active tool'}`}
          aria-label={`Active tool settings (${activeToolEntry?.label ?? 'Tool'})`}
          className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded border text-xs font-bold transition-colors ${
            showLabel ? 'gap-1.5 px-2.5' : 'px-1.5'
          }`}
          style={
            openMenuId === 'dock:active-settings'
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
          {activeColorHint ? (
            <span
              className="h-4 w-4 shrink-0 rounded-full border border-white/80 shadow-sm"
              style={{ backgroundColor: activeColorHint }}
              aria-hidden="true"
            />
          ) : (
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {showLabel && <span>Settings</span>}
        </button>
      </div>

      {/* Portal: Group Tool Picker Menu */}
      {renderGroupMenuPortal()}

      {/* Portal: Dock Layout Options */}
      {renderDockOptionsPortal()}

      {/* Portal: Contextual Settings for Active Tool Only */}
      <ActiveToolSettingsPopover
        anchorEl={settingsBtnRef.current}
        dockPosition={effectiveSlot}
      />

      {/* Snap preview banner while dragging dock */}
      {dragSnapHint && dragSnapHint !== 'floating' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pointer-events-none fixed left-1/2 top-16 z-[70] -translate-x-1/2 rounded border px-3 py-1 text-xs font-bold shadow"
            style={{
              backgroundColor: palette.accent,
              borderColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            Release to dock: {dragSnapHint}
          </div>,
          document.body,
        )}
    </>
  );
}
