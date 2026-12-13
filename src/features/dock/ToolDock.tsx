import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlignJustify,
  BookOpen,
  BoxSelect,
  Calculator,
  Columns2,
  Compass,
  Crosshair,
  DraftingCompass,
  Eraser,
  Expand,
  FilePlus2,
  FileText,
  FlaskConical,
  Grid,
  GripVertical,
  Hand,
  Highlighter,
  Lasso,
  LocateFixed,
  MapPin,
  Maximize,
  Minimize2,
  MousePointer2,
  MousePointerClick,
  Palette,
  PanelLeft,
  PanelRight,
  PenTool,
  Play,
  Presentation,
  Printer,
  Redo2,
  RotateCcw,
  Ruler,
  Scan,
  Scaling,
  Settings2,
  Shapes,
  Sigma,
  Slash,
  Sliders,
  SlidersHorizontal,
  Spline,
  Table2,
  Tablet,
  Triangle,
  Type,
  Undo2,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveThemePalette } from '../../core/themes';
import { InkControlsPopover } from '../ink/InkControlsPopover';
import { ShapeMathsPopover } from '../shapes/ShapeMathsPopover';
import {
  clampFloatingDockPosition,
  resolveDockOrientation,
  type DockPosition,
  type DockToolGroupId,
} from '../../core/workspace';
import { useAppStore } from '../../state/useAppStore';

const GROUP_LABELS: Record<DockToolGroupId, string> = {
  ink: 'Handwriting & Stylus',
  shapes: 'Shapes, Maths & Instruments',
  navigation: 'Navigation & Selection',
  maths: 'Equations, Table, Scales & Ruler',
  history: 'Undo & Redo',
  view: 'View Modes',
  page: 'Notebooks, Print & Theme',
};

interface ToolDockProps {
  slot: DockPosition;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function ToolDock({ slot, isFullscreen, onToggleFullscreen }: ToolDockProps) {
  const dock = useAppStore((s) => s.dock);
  const layout = useAppStore((s) => s.layout);
  const appearance = useAppStore((s) => s.appearance);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const activeTool = useAppStore((s) => s.activeTool);
  const activeModal = useAppStore((s) => s.activeModal);
  const undoStack = useAppStore((s) => s.undoStack);
  const redoStack = useAppStore((s) => s.redoStack);
  const referenceUndoStack = useAppStore((s) => s.referenceUndoStack);
  const referenceRedoStack = useAppStore((s) => s.referenceRedoStack);

  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const selectionMode = useAppStore((s) => s.selectionMode);
  const setSelectionMode = useAppStore((s) => s.setSelectionMode);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const instruments = useAppStore((s) => s.instruments);
  const toggleInstrument = useAppStore((s) => s.toggleInstrument);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const updateInkSettings = useAppStore((s) => s.updateInkSettings);
  const rulerVisible = useAppStore((s) => s.rulerVisible);
  const toggleRulerVisible = useAppStore((s) => s.toggleRulerVisible);
  const zoomPanelByFactor = useAppStore((s) => s.zoomPanelByFactor);
  const fitPanelPage = useAppStore((s) => s.fitPanelPage);
  const fitGraphGrid = useAppStore((s) => s.fitGraphGrid);
  const resetPanelView = useAppStore((s) => s.resetPanelView);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const setReferenceOpen = useAppStore((s) => s.setReferenceOpen);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const dataDrawerOpen = useAppStore((s) => s.dataDrawerOpen);
  const dataDrawerTab = useAppStore((s) => s.dataDrawerTab);
  const setDataDrawerOpen = useAppStore((s) => s.setDataDrawerOpen);
  const setDataDrawerTab = useAppStore((s) => s.setDataDrawerTab);

  const setDockPosition = useAppStore((s) => s.setDockPosition);
  const setDockOrientation = useAppStore((s) => s.setDockOrientation);
  const setDockDensity = useAppStore((s) => s.setDockDensity);
  const setDockCollapsed = useAppStore((s) => s.setDockCollapsed);
  const setDockFloatingPos = useAppStore((s) => s.setDockFloatingPos);
  const toggleDockGroupHidden = useAppStore((s) => s.toggleDockGroupHidden);
  const resetDockPosition = useAppStore((s) => s.resetDockPosition);

  const teaching = useAppStore((s) => s.teaching);
  const setTeachingStudioOpen = useAppStore((s) => s.setTeachingStudioOpen);
  const enterPresentationMode = useAppStore((s) => s.enterPresentationMode);
  const exitPresentationMode = useAppStore((s) => s.exitPresentationMode);
  const setTeachingPointerEnabled = useAppStore((s) => s.setTeachingPointerEnabled);

  const palette = resolveThemePalette(appearance);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [inkMenuOpen, setInkMenuOpen] = useState(false);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [dragSnapHint, setDragSnapHint] = useState<DockPosition | null>(null);
  const [isNarrow, setIsNarrow] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  useEffect(() => {
    const onResize = () => setIsNarrow(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    movedOutOfDock: boolean;
  } | null>(null);

  const isThisSlotActive = dock.position === slot;
  const isFloating = dock.position === 'floating';
  const effectiveOrientation = resolveDockOrientation(dock);
  const isHorizontal = effectiveOrientation === 'horizontal';
  const isCompact = dock.density === 'compact';

  const clampCurrentFloating = () => {
    if (!dockRef.current || useAppStore.getState().dock.position !== 'floating') return;
    const rect = dockRef.current.getBoundingClientRect();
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

  // Clamp floating dock on mount, layout changes, and window resize (360 / 1366 / 3440 px)
  useLayoutEffect(() => {
    if (!isThisSlotActive || !isFloating) return;
    clampCurrentFloating();
  });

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
  }, [isThisSlotActive, isFloating, dock.collapsed, dock.density, dock.orientation, dock.hiddenGroups.length]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        dockRef.current &&
        !dockRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [menuOpen]);

  if (!isThisSlotActive) {
    return null;
  }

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
    e.preventDefault();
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

    const rect = dockRef.current?.getBoundingClientRect() ?? { width: 240, height: 56 };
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

  const isGroupVisible = (g: DockToolGroupId) => !dock.hiddenGroups.includes(g);
  const canUndo = undoStack.length > 0 || referenceUndoStack.length > 0;
  const canRedo = redoStack.length > 0 || referenceRedoStack.length > 0;

  const buttonClass = (_active = false) =>
    `inline-flex min-h-[44px] ${
      isCompact || (!isHorizontal && isNarrow)
        ? 'min-w-[44px] justify-center px-2'
        : isHorizontal
          ? 'items-center gap-1.5 px-2.5'
          : 'w-full items-center justify-start gap-2 px-2.5'
    } shrink-0 items-center rounded text-xs font-bold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40`;

  const buttonStyle = (active = false) =>
    active
      ? { backgroundColor: palette.accent, color: palette.accentContrast }
      : { color: palette.textPrimary };

  const showLabel = !isCompact && (isHorizontal || !isNarrow);

  const renderDockContent = () => {
    if (dock.collapsed) {
      return (
        <div
          ref={dockRef}
          role="toolbar"
          aria-label="Collapsed tool dock"
          className={`flex items-center gap-1 rounded border p-1 shadow-md ${
            isFloating ? 'fixed z-50' : 'm-1.5'
          }`}
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            ...(isFloating
              ? {
                  left: `${dock.floatingPos.x}px`,
                  top: `${dock.floatingPos.y}px`,
                }
              : {}),
          }}
        >
          <button
            type="button"
            onPointerDown={handleGripPointerDown}
            onPointerMove={handleGripPointerMove}
            onPointerUp={handleGripPointerUp}
            aria-label="Drag tool dock"
            title="Drag to move or dock"
            className="inline-flex min-h-[44px] min-w-[36px] cursor-grab touch-none items-center justify-center rounded active:cursor-grabbing"
            style={{ color: palette.textMuted }}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setDockCollapsed(false)}
            aria-label="Expand tool dock"
            title="Expand tool dock"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded font-bold"
            style={{ backgroundColor: palette.accent, color: palette.accentContrast }}
          >
            <Wrench className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      );
    }

    const dividerClass = isHorizontal
      ? 'h-7 w-px shrink-0 self-center'
      : 'h-px w-full shrink-0';

    const containerLayoutClass = isHorizontal
      ? 'flex-row items-center overflow-x-auto max-w-full'
      : 'flex-col items-stretch overflow-y-auto max-h-full';

    const dockedBorderClass =
      slot === 'left'
        ? 'h-full border-r'
        : slot === 'right'
          ? 'h-full border-l'
          : slot === 'top'
            ? 'w-full border-b'
            : slot === 'bottom'
              ? 'w-full border-t'
              : 'rounded border shadow-[0_10px_28px_rgba(15,23,42,0.22)]';

    return (
      <div
        ref={dockRef}
        role="toolbar"
        aria-label="Workspace tool dock"
        aria-orientation={effectiveOrientation}
        className={`flex gap-1.5 p-1.5 ${containerLayoutClass} ${dockedBorderClass} ${
          isFloating ? 'fixed z-50 max-w-[calc(100vw-16px)] max-h-[calc(100vh-80px)]' : 'shrink-0'
        }`}
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          ...(isFloating
            ? {
                left: `${dock.floatingPos.x}px`,
                top: `${dock.floatingPos.y}px`,
              }
            : {}),
        }}
      >
        {/* Drag handle & dock settings trigger */}
        <div className={`flex shrink-0 items-center gap-1 ${isHorizontal ? 'flex-row' : 'flex-col sm:flex-row justify-between'}`}>
          <button
            type="button"
            onPointerDown={handleGripPointerDown}
            onPointerMove={handleGripPointerMove}
            onPointerUp={handleGripPointerUp}
            aria-label="Drag tool dock"
            title="Drag to float or snap to an edge"
            className="inline-flex min-h-[44px] min-w-[40px] cursor-grab touch-none items-center justify-center rounded active:cursor-grabbing"
            style={{ color: palette.textMuted }}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label="Dock options"
            title="Dock position, density and groups"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{
              backgroundColor: menuOpen ? palette.accent : 'transparent',
              color: menuOpen ? palette.accentContrast : palette.textMuted,
            }}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setDockCollapsed(true)}
            aria-label="Collapse tool dock to icon"
            title="Collapse dock"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Day 5 Handwriting & Stylus group */}
        {isGroupVisible('ink') && (
          <>
            <div className={dividerClass} style={{ backgroundColor: palette.borderColor }} aria-hidden="true" />
            <div
              role="group"
              aria-label="Handwriting and stylus tools"
              className={`flex gap-1 ${isHorizontal ? 'flex-row items-center' : 'flex-col'}`}
            >
              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'pen' ? 'interact' : 'pen')}
                aria-pressed={activeTool === 'pen'}
                title="Pen tool (P)"
                aria-label="Pen tool (P)"
                className={buttonClass(activeTool === 'pen')}
                style={buttonStyle(activeTool === 'pen')}
              >
                <span className="relative inline-flex shrink-0 items-center justify-center">
                  <PenTool className="h-4 w-4" aria-hidden="true" />
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full border border-white"
                    style={{ backgroundColor: inkSettings.penColor }}
                  />
                </span>
                {showLabel && <span>Pen</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveTool(activeTool === 'highlighter' ? 'interact' : 'highlighter')
                }
                aria-pressed={activeTool === 'highlighter'}
                title="Highlighter tool (H)"
                aria-label="Highlighter tool (H)"
                className={buttonClass(activeTool === 'highlighter')}
                style={buttonStyle(activeTool === 'highlighter')}
              >
                <span className="relative inline-flex shrink-0 items-center justify-center">
                  <Highlighter className="h-4 w-4" aria-hidden="true" />
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full border border-white"
                    style={{ backgroundColor: inkSettings.highlighterColor }}
                  />
                </span>
                {showLabel && <span>Highlight</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'eraser' ? 'interact' : 'eraser')}
                aria-pressed={activeTool === 'eraser'}
                title="Eraser tool (E)"
                aria-label="Eraser tool (E)"
                className={buttonClass(activeTool === 'eraser')}
                style={buttonStyle(activeTool === 'eraser')}
              >
                <Eraser className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Eraser</span>}
              </button>

              <button
                type="button"
                data-ink-popover-trigger="true"
                onClick={() => setInkMenuOpen((prev) => !prev)}
                aria-expanded={inkMenuOpen}
                title="Ink colours, nib style, width & eraser mode"
                aria-label="Ink options"
                className={buttonClass(inkMenuOpen)}
                style={buttonStyle(inkMenuOpen)}
              >
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-white shadow-xs"
                  style={{
                    backgroundColor:
                      activeTool === 'highlighter'
                        ? inkSettings.highlighterColor
                        : inkSettings.penColor,
                  }}
                />
                {showLabel && <span>Ink style</span>}
              </button>

              <button
                type="button"
                onClick={() => updateInkSettings({ stylusOnly: !inkSettings.stylusOnly })}
                aria-pressed={inkSettings.stylusOnly}
                title={
                  inkSettings.stylusOnly
                    ? 'Stylus-only on: touch pans while stylus/mouse writes'
                    : 'Stylus-only off: touch, mouse and stylus can write'
                }
                aria-label="Stylus-only palm rejection"
                className={buttonClass(inkSettings.stylusOnly)}
                style={buttonStyle(inkSettings.stylusOnly)}
              >
                <Tablet className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Stylus only</span>}
              </button>
            </div>
          </>
        )}

        {/* Day 6 Shapes, Text, Maths Constructions & Instruments group */}
        {isGroupVisible('shapes') && (
          <>
            <div className={dividerClass} style={{ backgroundColor: palette.borderColor }} aria-hidden="true" />
            <div
              role="group"
              aria-label="Shapes, text and geometry instruments"
              className={`flex gap-1 ${isHorizontal ? 'flex-row items-center' : 'flex-col'}`}
            >
              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'line' ? 'interact' : 'line')}
                aria-pressed={activeTool === 'line'}
                title="Line segment tool (L)"
                aria-label="Line tool (L)"
                className={buttonClass(activeTool === 'line')}
                style={buttonStyle(activeTool === 'line')}
              >
                <Slash className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Line</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'shape' ? 'interact' : 'shape')}
                aria-pressed={activeTool === 'shape'}
                title={`Shape tool (${shapeSettings.shapeType})`}
                aria-label="Shape tool"
                className={buttonClass(activeTool === 'shape')}
                style={buttonStyle(activeTool === 'shape')}
              >
                <Shapes className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Shapes</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'text' ? 'interact' : 'text')}
                aria-pressed={activeTool === 'text'}
                title="Text box tool"
                aria-label="Text box tool"
                className={buttonClass(activeTool === 'text')}
                style={buttonStyle(activeTool === 'text')}
              >
                <Type className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Text</span>}
              </button>

              <button
                type="button"
                data-shape-popover-trigger="true"
                onClick={() => setShapeMenuOpen((prev) => !prev)}
                aria-expanded={shapeMenuOpen}
                title="Shapes, fill/gradient, maths tools & geometry instruments"
                aria-label="Shapes and instruments options"
                className={buttonClass(shapeMenuOpen || activeTool === 'maths-tool')}
                style={buttonStyle(shapeMenuOpen || activeTool === 'maths-tool')}
              >
                <DraftingCompass className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Tools</span>}
              </button>

              <button
                type="button"
                onClick={() => toggleInstrument('ruler')}
                aria-pressed={instruments.ruler.visible}
                title="Movable straightedge ruler (pen & lines snap to edge)"
                aria-label="Geometry straightedge ruler"
                className={buttonClass(instruments.ruler.visible)}
                style={buttonStyle(instruments.ruler.visible)}
              >
                <Ruler className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Straightedge</span>}
              </button>

              <button
                type="button"
                onClick={() => toggleInstrument('compass')}
                aria-pressed={instruments.compass.visible}
                title="Toggle compass (circle & arc drawer)"
                aria-label="Compass"
                className={buttonClass(instruments.compass.visible)}
                style={buttonStyle(instruments.compass.visible)}
              >
                <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Compass</span>}
              </button>
            </div>
          </>
        )}

        {/* Navigation & Selection group */}
        {isGroupVisible('navigation') && (
          <>
            <div className={dividerClass} style={{ backgroundColor: palette.borderColor }} aria-hidden="true" />
            <div
              role="group"
              aria-label="Navigation, selection and zoom"
              className={`flex gap-1 ${isHorizontal ? 'flex-row items-center' : 'flex-col'}`}
            >
              <button
                type="button"
                onClick={() => {
                  setSelectionMode('click');
                  setActiveTool('interact');
                }}
                aria-pressed={activeTool === 'interact' && selectionMode === 'click'}
                title="Pointer / Click select (V)"
                aria-label="Click select tool (V)"
                className={buttonClass(activeTool === 'interact' && selectionMode === 'click')}
                style={buttonStyle(activeTool === 'interact' && selectionMode === 'click')}
              >
                <MousePointer2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Select</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectionMode('rectangle');
                  setActiveTool('interact');
                }}
                aria-pressed={activeTool === 'interact' && selectionMode === 'rectangle'}
                title="Rectangle marquee select"
                aria-label="Rectangle selection tool"
                className={buttonClass(activeTool === 'interact' && selectionMode === 'rectangle')}
                style={buttonStyle(activeTool === 'interact' && selectionMode === 'rectangle')}
              >
                <BoxSelect className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Box sel</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectionMode('lasso');
                  setActiveTool('interact');
                }}
                aria-pressed={activeTool === 'interact' && selectionMode === 'lasso'}
                title="Lasso freehand select"
                aria-label="Lasso selection tool"
                className={buttonClass(activeTool === 'interact' && selectionMode === 'lasso')}
                style={buttonStyle(activeTool === 'interact' && selectionMode === 'lasso')}
              >
                <Lasso className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Lasso</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveTool('hand')}
                aria-pressed={activeTool === 'hand'}
                title="Hand tool (or hold Space to pan)"
                aria-label="Hand pan tool"
                className={buttonClass(activeTool === 'hand')}
                style={buttonStyle(activeTool === 'hand')}
              >
                <Hand className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Hand</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setTeachingPointerEnabled(
                    !(teaching.teachingPointerEnabled || activeTool === 'pointer'),
                  )
                }
                aria-pressed={teaching.teachingPointerEnabled || activeTool === 'pointer'}
                title="Teaching laser pointer across Graph and Writing pages"
                aria-label="Teaching laser pointer"
                className={buttonClass(teaching.teachingPointerEnabled || activeTool === 'pointer')}
                style={buttonStyle(teaching.teachingPointerEnabled || activeTool === 'pointer')}
              >
                <MousePointerClick className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Pointer</span>}
              </button>

              <button
                type="button"
                onClick={() => zoomPanelByFactor(activePageKind, 1.2)}
                title="Zoom in (+)"
                aria-label="Zoom in (+)"
                className={buttonClass(false)}
                style={buttonStyle(false)}
              >
                <ZoomIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Zoom in</span>}
              </button>

              <button
                type="button"
                onClick={() => zoomPanelByFactor(activePageKind, 1 / 1.2)}
                title="Zoom out (-)"
                aria-label="Zoom out (-)"
                className={buttonClass(false)}
                style={buttonStyle(false)}
              >
                <ZoomOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Zoom out</span>}
              </button>

              <button
                type="button"
                onClick={() => fitPanelPage(activePageKind)}
                title="Fit page to window (0)"
                aria-label="Fit page (0)"
                className={buttonClass(false)}
                style={buttonStyle(false)}
              >
                <Scan className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Fit page</span>}
              </button>

              <button
                type="button"
                onClick={fitGraphGrid}
                title="Fit graph grid"
                aria-label="Fit graph grid"
                className={buttonClass(false)}
                style={buttonStyle(false)}
              >
                <Expand className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Fit graph</span>}
              </button>

              <button
                type="button"
                onClick={() => resetPanelView(activePageKind)}
                title="Reset view to 100%"
                aria-label="Reset zoom to 100%"
                className={buttonClass(false)}
                style={buttonStyle(false)}
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>100%</span>}
              </button>
            </div>
          </>
        )}

        {/* Day 3 Maths group: Point tool, Points list, Scales & Paper, Ruler, Calibrate */}
        {isGroupVisible('maths') && (
          <>
            <div className={dividerClass} style={{ backgroundColor: palette.borderColor }} aria-hidden="true" />
            <div
              role="group"
              aria-label="Scales, points and ruler"
              className={`flex gap-1 ${isHorizontal ? 'flex-row items-center' : 'flex-col'}`}
            >
              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'point' ? 'interact' : 'point')}
                aria-pressed={activeTool === 'point'}
                title="Plot point by clicking on the grid"
                aria-label="Point tool"
                className={buttonClass(activeTool === 'point')}
                style={buttonStyle(activeTool === 'point')}
              >
                <Crosshair className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Point</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (dataDrawerOpen && dataDrawerTab === 'equations') {
                    setDataDrawerOpen(false);
                  } else {
                    setDataDrawerTab('equations');
                  }
                }}
                aria-pressed={dataDrawerOpen && dataDrawerTab === 'equations'}
                title="Equations & maths keypad"
                aria-label="Equations"
                className={buttonClass(dataDrawerOpen && dataDrawerTab === 'equations')}
                style={buttonStyle(dataDrawerOpen && dataDrawerTab === 'equations')}
              >
                <Sigma className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Equations</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (dataDrawerOpen && dataDrawerTab === 'table') {
                    setDataDrawerOpen(false);
                  } else {
                    setDataDrawerTab('table');
                  }
                }}
                aria-pressed={dataDrawerOpen && dataDrawerTab === 'table'}
                title="Data table, CSV import & value generator"
                aria-label="Data table"
                className={buttonClass(dataDrawerOpen && dataDrawerTab === 'table')}
                style={buttonStyle(dataDrawerOpen && dataDrawerTab === 'table')}
              >
                <Table2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Table</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (dataDrawerOpen && dataDrawerTab === 'analysis') {
                    setDataDrawerOpen(false);
                  } else {
                    setDataDrawerTab('analysis');
                  }
                }}
                aria-pressed={dataDrawerOpen && dataDrawerTab === 'analysis'}
                title="Graph analysis: roots, intercepts, turning points, gradients & tangents"
                aria-label="Graph analysis"
                className={buttonClass(dataDrawerOpen && dataDrawerTab === 'analysis')}
                style={buttonStyle(dataDrawerOpen && dataDrawerTab === 'analysis')}
              >
                <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Analysis</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (dataDrawerOpen && dataDrawerTab === 'transform') {
                    setDataDrawerOpen(false);
                  } else {
                    setDataDrawerTab('transform');
                  }
                }}
                aria-pressed={dataDrawerOpen && dataDrawerTab === 'transform'}
                title="Transformation laboratory: y = a·f(x − h) + k"
                aria-label="Transformations"
                className={buttonClass(dataDrawerOpen && dataDrawerTab === 'transform')}
                style={buttonStyle(dataDrawerOpen && dataDrawerTab === 'transform')}
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Transform</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'trace' ? 'interact' : 'trace')}
                aria-pressed={activeTool === 'trace'}
                title="Trace curve with live crosshair (x, y)"
                aria-label="Trace curve tool"
                className={buttonClass(activeTool === 'trace')}
                style={buttonStyle(activeTool === 'trace')}
              >
                <LocateFixed className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Trace</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'gradient' ? 'interact' : 'gradient')}
                aria-pressed={activeTool === 'gradient'}
                title="Gradient rise/run triangle between two points"
                aria-label="Gradient triangle tool"
                className={buttonClass(activeTool === 'gradient')}
                style={buttonStyle(activeTool === 'gradient')}
              >
                <Triangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Gradient</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveTool(activeTool === 'tangent' ? 'interact' : 'tangent')}
                aria-pressed={activeTool === 'tangent'}
                title="Draw tangent and normal at a chosen point on a curve"
                aria-label="Tangent and normal tool"
                className={buttonClass(activeTool === 'tangent')}
                style={buttonStyle(activeTool === 'tangent')}
              >
                <Spline className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Tangent</span>}
              </button>

              <button
                type="button"
                onClick={() => setActiveModal(activeModal === 'points' ? 'none' : 'points')}
                aria-pressed={activeModal === 'points'}
                title="Plotted points & exact coordinates"
                aria-label="Plotted points"
                className={buttonClass(activeModal === 'points')}
                style={buttonStyle(activeModal === 'points')}
              >
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Points</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'scales-paper' ? 'none' : 'scales-paper')
                }
                aria-pressed={activeModal === 'scales-paper'}
                title="X/Y scales, axes origin and paper size"
                aria-label="Scales and paper"
                className={buttonClass(activeModal === 'scales-paper')}
                style={buttonStyle(activeModal === 'scales-paper')}
              >
                <Sliders className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Scales</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'scale-lab' ? 'none' : 'scale-lab')
                }
                aria-pressed={activeModal === 'scale-lab'}
                title="Scale laboratory: recommend, compare and demonstrate scales"
                aria-label="Scale laboratory"
                className={buttonClass(activeModal === 'scale-lab')}
                style={buttonStyle(activeModal === 'scale-lab')}
              >
                <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Scale lab</span>}
              </button>

              <button
                type="button"
                onClick={toggleRulerVisible}
                aria-pressed={rulerVisible}
                title="Toggle on-screen centimetre ruler"
                aria-label="On-screen cm ruler"
                className={buttonClass(rulerVisible)}
                style={buttonStyle(rulerVisible)}
              >
                <Ruler className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Ruler</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'calibration' ? 'none' : 'calibration')
                }
                aria-pressed={activeModal === 'calibration'}
                title="Calibrate screen scale (100 mm line)"
                aria-label="Calibrate screen"
                className={buttonClass(activeModal === 'calibration')}
                style={buttonStyle(activeModal === 'calibration')}
              >
                <Scaling className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Calibrate</span>}
              </button>
            </div>
          </>
        )}

        {/* History group */}
        {isGroupVisible('history') && (
          <>
            <div className={dividerClass} style={{ backgroundColor: palette.borderColor }} aria-hidden="true" />
            <div
              role="group"
              aria-label="History"
              className={`flex gap-1 ${isHorizontal ? 'flex-row items-center' : 'flex-col'}`}
            >
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo (Ctrl+Z)"
                className={buttonClass(false)}
                style={buttonStyle(false)}
              >
                <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Undo</span>}
              </button>

              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                title="Redo (Ctrl+Y)"
                aria-label="Redo (Ctrl+Y)"
                className={buttonClass(false)}
                style={buttonStyle(false)}
              >
                <Redo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Redo</span>}
              </button>
            </div>
          </>
        )}

        {/* View modes group */}
        {isGroupVisible('view') && (
          <>
            <div className={dividerClass} style={{ backgroundColor: palette.borderColor }} aria-hidden="true" />
            <div
              role="group"
              aria-label="View modes"
              className={`flex gap-1 ${isHorizontal ? 'flex-row items-center' : 'flex-col'}`}
            >
              <button
                type="button"
                onClick={() => setViewMode('split')}
                aria-pressed={layout.viewMode === 'split'}
                title="Split view (Graph + Writing)"
                aria-label="Split view"
                className={buttonClass(layout.viewMode === 'split')}
                style={buttonStyle(layout.viewMode === 'split')}
              >
                <Columns2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Split</span>}
              </button>

              <button
                type="button"
                onClick={() => setViewMode('graph-only')}
                aria-pressed={layout.viewMode === 'graph-only'}
                title="Graph page only"
                aria-label="Graph page only"
                className={buttonClass(layout.viewMode === 'graph-only')}
                style={buttonStyle(layout.viewMode === 'graph-only')}
              >
                <PanelLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Graph only</span>}
              </button>

              <button
                type="button"
                onClick={() => setViewMode('writing-only')}
                aria-pressed={layout.viewMode === 'writing-only'}
                title="Writing page only"
                aria-label="Writing page only"
                className={buttonClass(layout.viewMode === 'writing-only')}
                style={buttonStyle(layout.viewMode === 'writing-only')}
              >
                <PanelRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Writing only</span>}
              </button>

              <button
                type="button"
                onClick={() => setViewMode('graph-and-solver')}
                aria-pressed={layout.viewMode === 'graph-and-solver'}
                title="Graph and solver view mode"
                aria-label="Graph and solver"
                className={buttonClass(layout.viewMode === 'graph-and-solver')}
                style={buttonStyle(layout.viewMode === 'graph-and-solver')}
              >
                <Calculator className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Graph &amp; solver</span>}
              </button>

              <button
                type="button"
                onClick={() => setReferenceOpen(!layout.referenceOpen)}
                aria-pressed={Boolean(layout.referenceOpen)}
                title="Open or hide Reference PDF & image workspace"
                aria-label="Reference PDF workspace"
                className={buttonClass(Boolean(layout.referenceOpen))}
                style={buttonStyle(Boolean(layout.referenceOpen))}
              >
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>PDF / Ref</span>}
              </button>

              <button
                type="button"
                onClick={() => setTeachingStudioOpen(!teaching.studioOpen)}
                aria-pressed={teaching.studioOpen}
                title="Teaching Studio: animations, 12-step checklist & formulas"
                aria-label="Teaching Studio"
                className={buttonClass(teaching.studioOpen)}
                style={buttonStyle(teaching.studioOpen)}
              >
                <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Teach</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  teaching.presentationMode ? exitPresentationMode() : enterPresentationMode()
                }
                aria-pressed={teaching.presentationMode}
                title="Classroom presentation mode"
                aria-label="Presentation mode"
                className={buttonClass(teaching.presentationMode)}
                style={buttonStyle(teaching.presentationMode)}
              >
                <Presentation className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Present</span>}
              </button>

              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-pressed={isFullscreen}
                title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className={buttonClass(isFullscreen)}
                style={buttonStyle(isFullscreen)}
              >
                <Maximize className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>{isFullscreen ? 'Exit full' : 'Fullscreen'}</span>}
              </button>
            </div>
          </>
        )}

        {/* Page & Theme group */}
        {isGroupVisible('page') && (
          <>
            <div className={dividerClass} style={{ backgroundColor: palette.borderColor }} aria-hidden="true" />
            <div
              role="group"
              aria-label="Page and appearance"
              className={`flex gap-1 ${isHorizontal ? 'flex-row items-center' : 'flex-col'}`}
            >
              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'grid-settings' ? 'none' : 'grid-settings')
                }
                aria-pressed={activeModal === 'grid-settings'}
                title="Grid settings"
                aria-label="Grid settings"
                className={buttonClass(activeModal === 'grid-settings')}
                style={buttonStyle(activeModal === 'grid-settings')}
              >
                <Grid className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Grid</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'ruled-settings' ? 'none' : 'ruled-settings')
                }
                aria-pressed={activeModal === 'ruled-settings'}
                title="Ruled page settings"
                aria-label="Ruled page settings"
                className={buttonClass(activeModal === 'ruled-settings')}
                style={buttonStyle(activeModal === 'ruled-settings')}
              >
                <AlignJustify className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Ruled</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'notebooks' ? 'none' : 'notebooks')
                }
                aria-pressed={activeModal === 'notebooks'}
                title="Notebooks, page navigator & backup"
                aria-label="Notebooks and page navigator"
                className={buttonClass(activeModal === 'notebooks')}
                style={buttonStyle(activeModal === 'notebooks')}
              >
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Notebooks</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'export-print' ? 'none' : 'export-print')
                }
                aria-pressed={activeModal === 'export-print'}
                title="True-size A4/A3 print, PDF, PNG, JPEG, SVG & CSV export"
                aria-label="Export and print"
                className={buttonClass(activeModal === 'export-print')}
                style={buttonStyle(activeModal === 'export-print')}
              >
                <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Print / Export</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'blank-paper' ? 'none' : 'blank-paper')
                }
                aria-pressed={activeModal === 'blank-paper'}
                title="Blank graph paper and ruled sheet generator"
                aria-label="Blank paper generator"
                className={buttonClass(activeModal === 'blank-paper')}
                style={buttonStyle(activeModal === 'blank-paper')}
              >
                <FilePlus2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Blank paper</span>}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveModal(activeModal === 'appearance' ? 'none' : 'appearance')
                }
                aria-pressed={activeModal === 'appearance'}
                title="Themes and colours"
                aria-label="Themes and colours"
                className={buttonClass(activeModal === 'appearance')}
                style={buttonStyle(activeModal === 'appearance')}
              >
                <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
                {showLabel && <span>Theme</span>}
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  // Top-level Dock Options popover rendered via portal so nothing clips it
  const renderOptionsMenu = () => {
    if (!menuOpen || typeof document === 'undefined') return null;

    const menuNode = (
      <div
        ref={menuRef}
        role="dialog"
        aria-label="Dock settings"
        className="fixed left-1/2 top-16 z-[60] w-[300px] max-w-[calc(100vw-16px)] -translate-x-1/2 rounded border p-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.24)]"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: palette.borderColor }}>
          <span className="flex items-center gap-1.5 text-sm font-bold">
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Tool dock options
          </span>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close dock options"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 space-y-3 text-xs">
          <div>
            <p className="mb-1.5 font-bold">Position</p>
            <div className="grid grid-cols-3 gap-1">
              {(['left', 'right', 'top', 'bottom', 'floating'] as DockPosition[]).map((pos) => {
                const active = dock.position === pos;
                return (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setDockPosition(pos)}
                    className="min-h-[36px] rounded border px-2 py-1 font-bold capitalize"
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
                    {pos}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="mb-1 font-bold">Size</p>
              <div className="flex gap-1">
                {(['compact', 'expanded'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDockDensity(d)}
                    className="min-h-[36px] flex-1 rounded border px-2 py-1 font-bold capitalize"
                    style={
                      dock.density === d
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
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1 font-bold">Orientation</p>
              <div className="flex gap-1">
                {(['horizontal', 'vertical'] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    disabled={!isFloating}
                    onClick={() => setDockOrientation(o)}
                    title={isFloating ? `Set ${o}` : 'Orientation follows docked edge'}
                    className="min-h-[36px] flex-1 rounded border px-1.5 py-1 font-bold capitalize disabled:opacity-45"
                    style={
                      effectiveOrientation === o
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
                    {o === 'horizontal' ? 'Horiz' : 'Vert'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <p className="mb-1 font-bold">Tool groups</p>
            <div className="space-y-1">
              {(Object.keys(GROUP_LABELS) as DockToolGroupId[]).map((g) => {
                const visible = !dock.hiddenGroups.includes(g);
                return (
                  <label
                    key={g}
                    className="flex min-h-[32px] cursor-pointer items-center justify-between"
                  >
                    <span>{GROUP_LABELS[g]}</span>
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() => toggleDockGroupHidden(g)}
                      className="h-4 w-4 accent-[#1F5FBF]"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetDockPosition();
              setMenuOpen(false);
            }}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded border px-3 py-1.5 font-bold hover:opacity-90"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset dock position
          </button>
        </div>
      </div>
    );

    return createPortal(menuNode, document.body);
  };

  // Edge snap indicator overlay while dragging
  const renderSnapHint = () => {
    if (!dragSnapHint || dragSnapHint === 'floating' || typeof document === 'undefined') {
      return null;
    }
    const hintPosClass =
      dragSnapHint === 'left'
        ? 'left-1 top-16 bottom-2 w-10'
        : dragSnapHint === 'right'
          ? 'right-1 top-16 bottom-2 w-10'
          : dragSnapHint === 'top'
            ? 'left-2 right-2 top-15 h-10'
            : 'left-2 right-2 bottom-1 h-10';

    return createPortal(
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed z-40 rounded border-2 border-dashed ${hintPosClass}`}
        style={{
          borderColor: palette.accent,
          backgroundColor: `${palette.accent}22`,
        }}
      />,
      document.body,
    );
  };

  const dockNode = renderDockContent();

  // Floating dock renders in a top-level portal on document.body so no parent can clip it
  if (isFloating && typeof document !== 'undefined') {
    return (
      <>
        {createPortal(dockNode, document.body)}
        {renderOptionsMenu()}
        {renderSnapHint()}
        <InkControlsPopover open={inkMenuOpen} onClose={() => setInkMenuOpen(false)} />
        <ShapeMathsPopover open={shapeMenuOpen} onClose={() => setShapeMenuOpen(false)} />
      </>
    );
  }

  return (
    <>
      {dockNode}
      {renderOptionsMenu()}
      {renderSnapHint()}
      <InkControlsPopover open={inkMenuOpen} onClose={() => setInkMenuOpen(false)} />
      <ShapeMathsPopover open={shapeMenuOpen} onClose={() => setShapeMenuOpen(false)} />
    </>
  );
}
