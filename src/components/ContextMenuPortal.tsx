import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Anchor,
  ArrowDown,
  ArrowUp,
  ArrowUpFromLine,
  ArrowDownToLine,
  BringToFront,
  Check,
  ClipboardPaste,
  Compass,
  Copy,
  Crosshair,
  Eraser,
  EyeOff,
  FilePlus2,
  FolderCog,
  Group,
  Hand,
  Highlighter,
  Lock,
  MapPin,
  Maximize,
  Maximize2,
  MessageSquare,
  Minus,
  MousePointerClick,
  Move,
  MoveHorizontal,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pencil,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  SendToBack,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Table2,
  Tag,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  QUICK_TOOLS_STRIP,
  buildContextMenuItems,
  computeContextMenuPosition,
  type ContextMenuIconName,
  type ContextMenuItem,
  type QuickToolStripId,
} from '../core/contextMenu';
import { anchorToPageMm } from '../core/geometry';
import {
  formatCleanNumber,
  snapGraphPointToGrid,
} from '../core/scalesAndAxes';
import { resolveThemePalette } from '../core/themes';
import {
  getViewPanelPrefs,
  resolveWritingFitMode,
  resolveActivePanel,
  resolveActiveWorkspaceView,
} from '../core/workspace';
import {
  EQUATION_PALETTE,
  type EquationLineStyle,
  type EquationObject,
  type PdfCommentAnnotation,
  type PdfRotationDeg,
  type PdfStickyNoteAnnotation,
  type PlottedPointObject,
  type TextObject,
} from '../core/types';
import { useAppStore } from '../state/useAppStore';

const OBJECT_COLOR_SWATCHES = [
  '#1B2A4A',
  '#0072B2',
  '#D55E00',
  '#009E73',
  '#CC79A7',
  '#111827',
  '#B45309',
];

const OBJECT_THICKNESS_OPTIONS_MM = [0.35, 0.55, 0.9, 1.4, 2.2];

const CURVE_STYLE_OPTIONS: Array<{ id: EquationLineStyle; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'dash-dot', label: 'Dash-dot' },
];

const RULED_LINE_SPACING_OPTIONS_MM = [6, 8, 10, 12];

function ContextMenuIcon({ icon }: { icon: ContextMenuIconName }) {
  const cls = 'h-4 w-4 shrink-0';
  switch (icon) {
    case 'cut':
      return <Scissors className={cls} aria-hidden="true" />;
    case 'copy':
      return <Copy className={cls} aria-hidden="true" />;
    case 'paste':
      return <ClipboardPaste className={cls} aria-hidden="true" />;
    case 'duplicate':
      return <FilePlus2 className={cls} aria-hidden="true" />;
    case 'group':
      return <Group className={cls} aria-hidden="true" />;
    case 'ungroup':
      return <Ungroup className={cls} aria-hidden="true" />;
    case 'front':
      return <BringToFront className={cls} aria-hidden="true" />;
    case 'back':
      return <SendToBack className={cls} aria-hidden="true" />;
    case 'lock':
      return <Lock className={cls} aria-hidden="true" />;
    case 'unlock':
      return <Unlock className={cls} aria-hidden="true" />;
    case 'palette':
      return <Palette className={cls} aria-hidden="true" />;
    case 'anchor':
      return <Anchor className={cls} aria-hidden="true" />;
    case 'point':
      return <MapPin className={cls} aria-hidden="true" />;
    case 'origin':
      return <Crosshair className={cls} aria-hidden="true" />;
    case 'text':
      return <Type className={cls} aria-hidden="true" />;
    case 'select-all':
      return <MousePointerClick className={cls} aria-hidden="true" />;
    case 'fit':
      return <Maximize2 className={cls} aria-hidden="true" />;
    case 'sliders':
      return <SlidersHorizontal className={cls} aria-hidden="true" />;
    case 'edit':
      return <Pencil className={cls} aria-hidden="true" />;
    case 'tag':
      return <Tag className={cls} aria-hidden="true" />;
    case 'table':
      return <Table2 className={cls} aria-hidden="true" />;
    case 'projection':
      return <Compass className={cls} aria-hidden="true" />;
    case 'features':
      return <Sparkles className={cls} aria-hidden="true" />;
    case 'tangent':
      return <Activity className={cls} aria-hidden="true" />;
    case 'normal':
      return <Minus className={cls} aria-hidden="true" />;
    case 'hide':
      return <EyeOff className={cls} aria-hidden="true" />;
    case 'spacing':
      return <SlidersHorizontal className={cls} aria-hidden="true" />;
    case 'add-page':
      return <FilePlus2 className={cls} aria-hidden="true" />;
    case 'clear-page':
      return <Eraser className={cls} aria-hidden="true" />;
    case 'row-above':
      return <ArrowUpFromLine className={cls} aria-hidden="true" />;
    case 'row-below':
      return <ArrowDownToLine className={cls} aria-hidden="true" />;
    case 'clear-cells':
      return <Eraser className={cls} aria-hidden="true" />;
    case 'highlighter':
      return <Highlighter className={cls} aria-hidden="true" />;
    case 'comment':
      return <MessageSquare className={cls} aria-hidden="true" />;
    case 'sticky-note':
      return <StickyNote className={cls} aria-hidden="true" />;
    case 'rotate':
      return <RotateCw className={cls} aria-hidden="true" />;
    case 'fit-width':
      return <Maximize className={cls} aria-hidden="true" />;
    case 'rename':
      return <FolderCog className={cls} aria-hidden="true" />;
    case 'move-up':
      return <ArrowUp className={cls} aria-hidden="true" />;
    case 'move-down':
      return <ArrowDown className={cls} aria-hidden="true" />;
    case 'maximise':
      return <Maximize2 className={cls} aria-hidden="true" />;
    case 'dock-left':
      return <PanelLeft className={cls} aria-hidden="true" />;
    case 'dock-right':
      return <PanelRight className={cls} aria-hidden="true" />;
    case 'dock-top':
      return <PanelTop className={cls} aria-hidden="true" />;
    case 'dock-bottom':
      return <PanelBottom className={cls} aria-hidden="true" />;
    case 'float':
      return <Move className={cls} aria-hidden="true" />;
    case 'reset':
      return <RotateCcw className={cls} aria-hidden="true" />;
    case 'panels':
      return <PanelRight className={cls} aria-hidden="true" />;
    case 'trash':
      return <Trash2 className={cls} aria-hidden="true" />;
  }
}

function QuickToolIcon({ id }: { id: QuickToolStripId }) {
  const cls = 'h-3.5 w-3.5';
  switch (id) {
    case 'select':
      return <MousePointerClick className={cls} aria-hidden="true" />;
    case 'hand':
      return <Hand className={cls} aria-hidden="true" />;
    case 'pen':
      return <Pencil className={cls} aria-hidden="true" />;
    case 'highlighter':
      return <Highlighter className={cls} aria-hidden="true" />;
    case 'eraser':
      return <Eraser className={cls} aria-hidden="true" />;
    case 'text':
      return <Type className={cls} aria-hidden="true" />;
    case 'undo':
      return <Undo2 className={cls} aria-hidden="true" />;
    case 'redo':
      return <Redo2 className={cls} aria-hidden="true" />;
    case 'zoom-in':
      return <ZoomIn className={cls} aria-hidden="true" />;
    case 'zoom-out':
      return <ZoomOut className={cls} aria-hidden="true" />;
    case 'fit':
      return <Maximize2 className={cls} aria-hidden="true" />;
    case 'fit-width':
      return <MoveHorizontal className={cls} aria-hidden="true" />;
  }
}

export function ContextMenuPortal() {
  const contextMenu = useAppStore((s) => s.contextMenu);
  const notebook = useAppStore((s) => s.notebook);
  const appearance = useAppStore((s) => s.appearance);
  const layout = useAppStore((s) => s.layout);
  const activeTool = useAppStore((s) => s.activeTool);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const pdfTool = useAppStore((s) => s.pdfTool);
  const undoStack = useAppStore((s) => s.undoStack);
  const redoStack = useAppStore((s) => s.redoStack);
  const referenceUndoStack = useAppStore((s) => s.referenceUndoStack);
  const referenceRedoStack = useAppStore((s) => s.referenceRedoStack);
  const dock = useAppStore((s) => s.dock);
  const teaching = useAppStore((s) => s.teaching);
  const clipboardObjects = useAppStore((s) => s.clipboardObjects);
  const tableClipboardRow = useAppStore((s) => s.tableClipboardRow);
  const selectedAnalysisEquationId = useAppStore((s) => s.selectedAnalysisEquationId);
  const showAnalysisMarkersOnGraph = useAppStore((s) => s.showAnalysisMarkersOnGraph);
  const referenceDoc = useAppStore((s) => s.referenceDoc);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const pointSnapEnabled = useAppStore((s) => s.pointSnapEnabled);
  const dataDrawerMode = useAppStore((s) => s.dataDrawerMode);
  const pdfStrokeColor = useAppStore((s) => s.pdfStrokeColor);
  const pdfStickyColor = useAppStore((s) => s.pdfStickyColor);

  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const zoomPanelByFactor = useAppStore((s) => s.zoomPanelByFactor);
  const updateViewPanelPrefs = useAppStore((s) => s.updateViewPanelPrefs);
  const closeContextMenu = useAppStore((s) => s.closeContextMenu);
  const openConfirmDialog = useAppStore((s) => s.openConfirmDialog);
  const openPointEditModal = useAppStore((s) => s.openPointEditModal);
  const openPageRenameModal = useAppStore((s) => s.openPageRenameModal);
  const openEquationForEdit = useAppStore((s) => s.openEquationForEdit);

  const pasteClipboardObjects = useAppStore((s) => s.pasteClipboardObjects);
  const copySelectedObjects = useAppStore((s) => s.copySelectedObjects);
  const cutSelectedObjects = useAppStore((s) => s.cutSelectedObjects);
  const duplicateSelectedObjects = useAppStore((s) => s.duplicateSelectedObjects);
  const groupSelectedObjects = useAppStore((s) => s.groupSelectedObjects);
  const ungroupSelectedObjects = useAppStore((s) => s.ungroupSelectedObjects);
  const reorderSelectedObjects = useAppStore((s) => s.reorderSelectedObjects);
  const setSelectedObjectsLocked = useAppStore((s) => s.setSelectedObjectsLocked);
  const updateSelectedObjectsStyle = useAppStore((s) => s.updateSelectedObjectsStyle);
  const convertSelectedAnchorSpace = useAppStore((s) => s.convertSelectedAnchorSpace);
  const deletePageObjects = useAppStore((s) => s.deletePageObjects);
  const selectAllPageObjects = useAppStore((s) => s.selectAllPageObjects);
  const addPageObjects = useAppStore((s) => s.addPageObjects);
  const setSelectedObjectIds = useAppStore((s) => s.setSelectedObjectIds);
  const setEditingTextId = useAppStore((s) => s.setEditingTextId);
  const setActiveTool = useAppStore((s) => s.setActiveTool);

  const addPlottedPoint = useAppStore((s) => s.addPlottedPoint);
  const deletePlottedPoint = useAppStore((s) => s.deletePlottedPoint);
  const updateGraphOrigin = useAppStore((s) => s.updateGraphOrigin);
  const fitPanelPage = useAppStore((s) => s.fitPanelPage);
  const fitWritingWidth = useAppStore((s) => s.fitWritingWidth);
  const fitGraphGrid = useAppStore((s) => s.fitGraphGrid);
  const resetPanelView = useAppStore((s) => s.resetPanelView);
  const setActiveModal = useAppStore((s) => s.setActiveModal);

  const showPointInDataTable = useAppStore((s) => s.showPointInDataTable);
  const togglePointProjectionLines = useAppStore((s) => s.togglePointProjectionLines);

  const updateEquation = useAppStore((s) => s.updateEquation);
  const deleteEquation = useAppStore((s) => s.deleteEquation);
  const setSelectedAnalysisEquationId = useAppStore((s) => s.setSelectedAnalysisEquationId);
  const setShowAnalysisMarkersOnGraph = useAppStore((s) => s.setShowAnalysisMarkersOnGraph);
  const setTangentToolState = useAppStore((s) => s.setTangentToolState);

  const updateRuledPageConfig = useAppStore((s) => s.updateRuledPageConfig);
  const addNotebookPage = useAppStore((s) => s.addNotebookPage);
  const duplicateNotebookPage = useAppStore((s) => s.duplicateNotebookPage);
  const reorderNotebookPages = useAppStore((s) => s.reorderNotebookPages);

  const copyDataTableRow = useAppStore((s) => s.copyDataTableRow);
  const cutDataTableRow = useAppStore((s) => s.cutDataTableRow);
  const pasteDataTableRow = useAppStore((s) => s.pasteDataTableRow);
  const insertDataTableRowRelative = useAppStore((s) => s.insertDataTableRowRelative);
  const clearDataTableRowCells = useAppStore((s) => s.clearDataTableRowCells);
  const deleteDataTableRow = useAppStore((s) => s.deleteDataTableRow);

  const setPdfTool = useAppStore((s) => s.setPdfTool);
  const addPdfAnnotation = useAppStore((s) => s.addPdfAnnotation);
  const setPdfSelectedIds = useAppStore((s) => s.setPdfSelectedAnnotationIds);
  const setPdfActiveCommentId = useAppStore((s) => s.setPdfActiveCommentId);
  const setPdfEditingId = useAppStore((s) => s.setPdfEditingAnnotationId);
  const rotateReferenceBy = useAppStore((s) => s.rotateReferenceBy);
  const setReferenceViewState = useAppStore((s) => s.setReferenceViewState);
  const setReferenceLayout = useAppStore((s) => s.setReferenceLayout);
  const setReferenceOpen = useAppStore((s) => s.setReferenceOpen);
  const setReferenceSplitPct = useAppStore((s) => s.setReferenceSplitPct);

  const setViewMode = useAppStore((s) => s.setViewMode);
  const setPanelHidden = useAppStore((s) => s.setPanelHidden);
  const setDataDrawerOpen = useAppStore((s) => s.setDataDrawerOpen);
  const setDataDrawerMode = useAppStore((s) => s.setDataDrawerMode);
  const setDataDrawerCollapsed = useAppStore((s) => s.setDataDrawerCollapsed);
  const setDataDrawerFloatingPos = useAppStore((s) => s.setDataDrawerFloatingPos);
  const setTeachingStudioOpen = useAppStore((s) => s.setTeachingStudioOpen);

  const setDockPosition = useAppStore((s) => s.setDockPosition);
  const resetDockPosition = useAppStore((s) => s.resetDockPosition);

  const activeView = resolveActiveWorkspaceView(layout);
  const activePanelKind = resolveActivePanel(layout, activePageKind);

  const palette = resolveThemePalette(appearance);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [measuredSize, setMeasuredSize] = useState<{ width: number; height: number }>({
    width: 264,
    height: 320,
  });

  const targetPage = useMemo(() => {
    if (!contextMenu) return undefined;
    const t = contextMenu.target;
    if ('pageId' in t) {
      return notebook.pages.find((p) => p.id === t.pageId);
    }
    return undefined;
  }, [contextMenu, notebook.pages]);

  const items = useMemo<ContextMenuItem[]>(() => {
    if (!contextMenu) return [];
    const t = contextMenu.target;

    let pointHasProjection = false;
    if (t.area === 'plotted-point' && targetPage?.kind === 'graph') {
      const pt = targetPage.objects.find(
        (o): o is PlottedPointObject => o.kind === 'point' && o.id === t.pointId,
      );
      if (pt) {
        const ptMm = anchorToPageMm({ x: pt.x, y: pt.y }, 'graph', targetPage.config);
        pointHasProjection = targetPage.objects.some((o) => {
          if (o.kind !== 'shape' || o.shapeType !== 'projection' || o.points.length === 0) {
            return false;
          }
          const projMm = anchorToPageMm(o.points[0], o.anchorSpace, targetPage.config);
          return Math.hypot(projMm.xMm - ptMm.xMm, projMm.yMm - ptMm.yMm) <= 1.5;
        });
      }
    }

    let dataTableRowHasContent = true;
    if (t.area === 'data-table' && targetPage?.kind === 'graph') {
      const row = targetPage.dataTable?.rows.find((r) => r.id === t.rowId);
      dataTableRowHasContent = Boolean(
        row && (row.x.trim() || row.y.trim() || row.label.trim() || row.notes.trim()),
      );
    }

    let panelIsMaximised = false;
    let panelCanHide = true;
    if (t.area === 'panel-header') {
      if (t.panelId === 'graph') {
        panelIsMaximised = layout.viewMode === 'graph-only';
        panelCanHide = !layout.hiddenPanels.writing;
      } else if (t.panelId === 'writing') {
        panelIsMaximised = layout.viewMode === 'writing-only';
        panelCanHide = !layout.hiddenPanels.graph;
      } else if (t.panelId === 'reference') {
        panelIsMaximised = layout.referenceLayout === 'pdf-only';
        panelCanHide = true;
      } else if (t.panelId === 'solver') {
        panelIsMaximised = layout.viewMode === 'graph-and-solver';
        panelCanHide = true;
      } else if (t.panelId === 'equations') {
        panelIsMaximised = dataDrawerMode === 'floating';
        panelCanHide = true;
      } else if (t.panelId === 'teaching') {
        panelIsMaximised = teaching.presentationMode;
        panelCanHide = true;
      }
    }

    return buildContextMenuItems(t, {
      page: targetPage,
      hasObjectClipboard: clipboardObjects.length > 0,
      hasTableClipboard: tableClipboardRow !== null,
      hideCoordinates: teaching.hideCoordinates,
      hideSolutions: teaching.hideSolutions,
      analysisVisibleForEquationId: showAnalysisMarkersOnGraph
        ? selectedAnalysisEquationId
        : null,
      pointHasProjection,
      dataTableRowHasContent,
      referenceCanRotate: Boolean(referenceDoc),
      dockPosition: dock.position,
      panelIsMaximised,
      panelCanHide,
    });
  }, [
    clipboardObjects.length,
    contextMenu,
    dataDrawerMode,
    dock.position,
    layout.hiddenPanels.graph,
    layout.hiddenPanels.writing,
    layout.referenceLayout,
    layout.viewMode,
    referenceDoc,
    selectedAnalysisEquationId,
    showAnalysisMarkersOnGraph,
    tableClipboardRow,
    targetPage,
    teaching.hideCoordinates,
    teaching.hideSolutions,
    teaching.presentationMode,
  ]);

  useLayoutEffect(() => {
    if (!contextMenu || !menuRef.current) return;
    const el = menuRef.current;
    const w = el.offsetWidth || 264;
    const h = el.offsetHeight || 280;
    setMeasuredSize((prev) =>
      Math.abs(prev.width - w) < 2 && Math.abs(prev.height - h) < 2 ? prev : { width: w, height: h },
    );
  }, [contextMenu, items.length]);

  useEffect(() => {
    if (!contextMenu) return;

    requestAnimationFrame(() => {
      const firstEnabled = menuRef.current?.querySelector<HTMLButtonElement>(
        '[data-cm-action="true"]:not(:disabled)',
      );
      firstEnabled?.focus();
    });

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      closeContextMenu();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeContextMenu();
      }
    };

    const onScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      closeContextMenu();
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', closeContextMenu);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', closeContextMenu);
    };
  }, [closeContextMenu, contextMenu]);

  if (!contextMenu || typeof document === 'undefined') {
    return null;
  }

  const pos = computeContextMenuPosition({
    anchorX: contextMenu.clientX,
    anchorY: contextMenu.clientY,
    menuWidth: Math.max(244, measuredSize.width),
    menuHeight: Math.max(120, measuredSize.height),
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    edgeMarginPx: 8,
  });

  const copyTextQuietly = (text: string) => {
    try {
      void navigator.clipboard?.writeText?.(text).catch(() => {});
    } catch {
      // Browser may disallow programmatic clipboard writes in non-gesture contexts
    }
  };

  const handleAction = (actionId: string) => {
    const t = contextMenu.target;
    closeContextMenu();

    switch (actionId) {
      case 'paste-here': {
        if ('pageId' in t && 'pageMm' in t) {
          pasteClipboardObjects(t.pageId, t.pageMm);
        }
        return;
      }

      case 'plot-point-here': {
        if (t.area === 'graph-empty' && targetPage?.kind === 'graph') {
          const snapped = pointSnapEnabled
            ? snapGraphPointToGrid(t.graphPt, targetPage.config)
            : t.graphPt;
          addPlottedPoint(targetPage.id, snapped);
        }
        return;
      }

      case 'move-origin-here': {
        if (t.area === 'graph-empty' && targetPage?.kind === 'graph') {
          updateGraphOrigin(
            targetPage.id,
            {
              x: t.pageMm.xMm - targetPage.config.gridOffsetXmm,
              y: t.pageMm.yMm - targetPage.config.gridOffsetYmm,
            },
            'Move origin here',
          );
        }
        return;
      }

      case 'add-text': {
        if ((t.area === 'graph-empty' || t.area === 'ruled-empty') && targetPage) {
          const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const newText: TextObject = {
            id,
            kind: 'text',
            zIndex: targetPage.objects.length + 1,
            createdAt: new Date().toISOString(),
            anchorSpace: 'paper',
            x: Math.max(2, t.pageMm.xMm),
            y: Math.max(2, t.pageMm.yMm),
            widthMm: 46,
            heightMm: 14,
            text: '',
            fontSizeMm: shapeSettings.fontSizeMm,
            color: shapeSettings.strokeColor,
            backgroundColor: '#FEFEFC',
            borderColor: palette.borderColor,
            opacity: 1,
          };
          addPageObjects(targetPage.id, 'Add text box', [newText]);
          setSelectedObjectIds([id]);
          setEditingTextId(id);
          setActiveTool('interact');
        }
        return;
      }

      case 'select-all': {
        if ('pageId' in t) {
          selectAllPageObjects(t.pageId);
        }
        return;
      }

      case 'fit-page': {
        fitPanelPage('graph');
        return;
      }

      case 'scale-grid-settings': {
        setActiveModal('scales-paper');
        return;
      }

      case 'copy-coordinates': {
        if (t.area === 'plotted-point' && targetPage?.kind === 'graph') {
          const pt = targetPage.objects.find(
            (o): o is PlottedPointObject => o.kind === 'point' && o.id === t.pointId,
          );
          if (pt && !teaching.hideCoordinates) {
            copyTextQuietly(`(${formatCleanNumber(pt.x)}, ${formatCleanNumber(pt.y)})`);
            copySelectedObjects(targetPage.id, [pt.id]);
          }
        }
        return;
      }

      case 'edit-coordinates': {
        if (t.area === 'plotted-point') {
          openPointEditModal(t.pageId, t.pointId, 'coords');
        }
        return;
      }

      case 'edit-point-label': {
        if (t.area === 'plotted-point') {
          openPointEditModal(t.pageId, t.pointId, 'label');
        }
        return;
      }

      case 'show-in-table': {
        if (t.area === 'plotted-point') {
          showPointInDataTable(t.pageId, t.pointId);
        }
        return;
      }

      case 'toggle-projection-lines': {
        if (t.area === 'plotted-point') {
          togglePointProjectionLines(t.pageId, t.pointId);
        }
        return;
      }

      case 'delete-point': {
        if (t.area === 'plotted-point') {
          deletePlottedPoint(t.pageId, t.pointId);
        }
        return;
      }

      case 'copy-equation': {
        if (t.area === 'graph-curve' && targetPage?.kind === 'graph') {
          const eq = targetPage.objects.find(
            (o): o is EquationObject => o.kind === 'equation' && o.id === t.equationId,
          );
          if (eq && !teaching.hideSolutions) {
            copyTextQuietly(eq.expression);
          }
        }
        return;
      }

      case 'edit-equation': {
        if (t.area === 'graph-curve') {
          openEquationForEdit(t.equationId);
        }
        return;
      }

      case 'toggle-curve-features': {
        if (t.area === 'graph-curve') {
          const currentlyShown =
            showAnalysisMarkersOnGraph && selectedAnalysisEquationId === t.equationId;
          if (currentlyShown) {
            setShowAnalysisMarkersOnGraph(false);
          } else {
            setSelectedAnalysisEquationId(t.equationId);
            setShowAnalysisMarkersOnGraph(true);
          }
        }
        return;
      }

      case 'tangent-here':
      case 'normal-here': {
        if (t.area === 'graph-curve') {
          setTangentToolState({
            equationId: t.equationId,
            x: t.graphX,
            showTangent: actionId === 'tangent-here',
            showNormal: actionId === 'normal-here',
          });
          setActiveTool('tangent');
        }
        return;
      }

      case 'hide-curve': {
        if (t.area === 'graph-curve') {
          updateEquation(t.pageId, t.equationId, { visible: false }, 'Hide equation curve');
        }
        return;
      }

      case 'delete-curve': {
        if (t.area === 'graph-curve') {
          deleteEquation(t.pageId, t.equationId);
        }
        return;
      }

      case 'cut-selection': {
        if (t.area === 'drawn-object') {
          cutSelectedObjects(t.pageId, t.objectIds);
        }
        return;
      }

      case 'copy-selection': {
        if (t.area === 'drawn-object') {
          copySelectedObjects(t.pageId, t.objectIds);
        }
        return;
      }

      case 'duplicate-selection': {
        if (t.area === 'drawn-object') {
          duplicateSelectedObjects(t.pageId, t.objectIds);
        }
        return;
      }

      case 'group-selection': {
        if (t.area === 'drawn-object') {
          groupSelectedObjects(t.pageId, t.objectIds);
        }
        return;
      }

      case 'ungroup-selection': {
        if (t.area === 'drawn-object') {
          ungroupSelectedObjects(t.pageId, t.objectIds);
        }
        return;
      }

      case 'bring-to-front': {
        if (t.area === 'drawn-object') {
          reorderSelectedObjects('front', t.pageId, t.objectIds);
        }
        return;
      }

      case 'send-to-back': {
        if (t.area === 'drawn-object') {
          reorderSelectedObjects('back', t.pageId, t.objectIds);
        }
        return;
      }

      case 'lock-selection': {
        if (t.area === 'drawn-object') {
          setSelectedObjectsLocked(true, t.pageId, t.objectIds);
        }
        return;
      }

      case 'unlock-selection': {
        if (t.area === 'drawn-object') {
          setSelectedObjectsLocked(false, t.pageId, t.objectIds);
        }
        return;
      }

      case 'toggle-anchor-space': {
        if (t.area === 'drawn-object' && targetPage?.kind === 'graph') {
          const idSet = new Set(t.objectIds);
          const hasGraphAnchor = targetPage.objects.some(
            (o) =>
              idSet.has(o.id) &&
              (o.kind === 'shape' || o.kind === 'text' || o.kind === 'image') &&
              o.anchorSpace === 'graph',
          );
          convertSelectedAnchorSpace(
            hasGraphAnchor ? 'paper' : 'graph',
            t.pageId,
            t.objectIds,
          );
        }
        return;
      }

      case 'delete-selection': {
        if (t.area === 'drawn-object') {
          deletePageObjects(t.pageId, 'Delete selection', t.objectIds);
        }
        return;
      }

      case 'add-ruled-page': {
        addNotebookPage('ruled');
        return;
      }

      case 'clear-page': {
        if (t.area === 'ruled-empty') {
          openConfirmDialog({
            title: 'Clear ruled page?',
            message:
              'Remove all handwriting, shapes, and text boxes on this page? You can undo this afterwards with Ctrl+Z.',
            confirmLabel: 'Clear page',
            action: { kind: 'clear-page', pageId: t.pageId },
          });
        }
        return;
      }

      case 'table-cut-row': {
        if (t.area === 'data-table') {
          cutDataTableRow(t.pageId, t.rowId);
        }
        return;
      }

      case 'table-copy-row': {
        if (t.area === 'data-table') {
          copyDataTableRow(t.pageId, t.rowId);
        }
        return;
      }

      case 'table-paste-row': {
        if (t.area === 'data-table') {
          pasteDataTableRow(t.pageId, t.rowId);
        }
        return;
      }

      case 'table-insert-above': {
        if (t.area === 'data-table') {
          insertDataTableRowRelative(t.pageId, t.rowId, 'above');
        }
        return;
      }

      case 'table-insert-below': {
        if (t.area === 'data-table') {
          insertDataTableRowRelative(t.pageId, t.rowId, 'below');
        }
        return;
      }

      case 'table-clear-cells': {
        if (t.area === 'data-table') {
          clearDataTableRowCells(t.pageId, t.rowId);
        }
        return;
      }

      case 'table-delete-row': {
        if (t.area === 'data-table') {
          deleteDataTableRow(t.pageId, t.rowId);
        }
        return;
      }

      case 'ref-copy-text': {
        if (t.area === 'reference' && t.selectedText.trim()) {
          copyTextQuietly(t.selectedText);
        }
        return;
      }

      case 'ref-highlight': {
        if (t.area === 'reference') {
          setPdfTool('highlighter');
        }
        return;
      }

      case 'ref-add-comment': {
        if (t.area === 'reference' && referenceDoc) {
          const existingComments = referenceDoc.annotations.filter(
            (a) => a.kind === 'comment',
          ).length;
          const maxZ = referenceDoc.annotations
            .filter((a) => a.pageNumber === t.pageNumber)
            .reduce((acc, a) => Math.max(acc, a.zIndex), 0);
          const now = new Date().toISOString();
          const id = `pdf-comment-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const originRotDeg: PdfRotationDeg =
            t.originRotDeg ?? referenceDoc.userRotation ?? 0;
          const item: PdfCommentAnnotation = {
            id,
            kind: 'comment',
            pageNumber: t.pageNumber,
            zIndex: maxZ + 1,
            createdAt: now,
            updatedAt: now,
            x: t.pdfPoint.x,
            y: t.pdfPoint.y,
            numberLabel: existingComments + 1,
            author: 'Notes',
            text: '',
            resolved: false,
            color: pdfStrokeColor,
            originRotDeg,
          };
          addPdfAnnotation(item);
          setPdfSelectedIds([id]);
          setPdfActiveCommentId(id);
          setPdfEditingId(id);
          setPdfTool('select');
        }
        return;
      }

      case 'ref-add-sticky': {
        if (t.area === 'reference' && referenceDoc) {
          const maxZ = referenceDoc.annotations
            .filter((a) => a.pageNumber === t.pageNumber)
            .reduce((acc, a) => Math.max(acc, a.zIndex), 0);
          const now = new Date().toISOString();
          const id = `pdf-sticky-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const originRotDeg: PdfRotationDeg =
            t.originRotDeg ?? referenceDoc.userRotation ?? 0;
          const item: PdfStickyNoteAnnotation = {
            id,
            kind: 'sticky-note',
            pageNumber: t.pageNumber,
            zIndex: maxZ + 1,
            createdAt: now,
            updatedAt: now,
            x: t.pdfPoint.x,
            y: t.pdfPoint.y,
            text: '',
            color: pdfStickyColor,
            expanded: true,
            originRotDeg,
          };
          addPdfAnnotation(item);
          setPdfSelectedIds([id]);
          setPdfEditingId(id);
          setPdfTool('select');
        }
        return;
      }

      case 'ref-rotate-page': {
        rotateReferenceBy(90);
        return;
      }

      case 'ref-fit-width': {
        setReferenceViewState({ fitMode: 'fit-width' });
        return;
      }

      case 'ref-toggle-panels': {
        const refPrefs = getViewPanelPrefs(layout, 'reference');
        const nextOpen = !refPrefs.sidePanelOpen;
        updateViewPanelPrefs('reference', {
          sidePanelOpen: nextOpen,
          optionsBarCollapsed: !nextOpen,
          dockCollapsed: !nextOpen,
        });
        return;
      }

      case 'thumb-rename': {
        if (t.area === 'page-thumbnail') {
          openPageRenameModal(t.pageId);
        }
        return;
      }

      case 'thumb-duplicate': {
        if (t.area === 'page-thumbnail') {
          duplicateNotebookPage(t.pageId);
        }
        return;
      }

      case 'thumb-move-up': {
        if (t.area === 'page-thumbnail' && t.pageIndex > 0) {
          const ids = notebook.pages.map((p) => p.id);
          const [moved] = ids.splice(t.pageIndex, 1);
          ids.splice(t.pageIndex - 1, 0, moved);
          reorderNotebookPages(ids);
        }
        return;
      }

      case 'thumb-move-down': {
        if (t.area === 'page-thumbnail' && t.pageIndex < notebook.pages.length - 1) {
          const ids = notebook.pages.map((p) => p.id);
          const [moved] = ids.splice(t.pageIndex, 1);
          ids.splice(t.pageIndex + 1, 0, moved);
          reorderNotebookPages(ids);
        }
        return;
      }

      case 'thumb-delete': {
        if (t.area === 'page-thumbnail' && notebook.pages.length > 1) {
          openConfirmDialog({
            title: `Delete "${t.pageTitle}"?`,
            message:
              'Remove this page from your notebook? You can undo this afterwards with Ctrl+Z.',
            confirmLabel: 'Delete page',
            action: { kind: 'delete-page', pageId: t.pageId },
          });
        }
        return;
      }

      case 'panel-maximise': {
        if (t.area !== 'panel-header') return;
        if (t.panelId === 'graph') {
          setViewMode(layout.viewMode === 'graph-only' ? 'split' : 'graph-only');
        } else if (t.panelId === 'writing') {
          setViewMode(layout.viewMode === 'writing-only' ? 'split' : 'writing-only');
        } else if (t.panelId === 'reference') {
          setReferenceLayout(layout.referenceLayout === 'pdf-only' ? 'pdf-left' : 'pdf-only');
        } else if (t.panelId === 'solver') {
          setViewMode(layout.viewMode === 'graph-and-solver' ? 'split' : 'graph-and-solver');
        } else if (t.panelId === 'equations') {
          setDataDrawerMode(dataDrawerMode === 'floating' ? 'docked' : 'floating');
          setDataDrawerCollapsed(false);
        } else if (t.panelId === 'teaching') {
          if (teaching.presentationMode) {
            useAppStore.getState().exitPresentationMode();
          } else {
            useAppStore.getState().enterPresentationMode();
          }
        }
        return;
      }

      case 'panel-hide': {
        if (t.area !== 'panel-header') return;
        if (t.panelId === 'graph') {
          setPanelHidden('graph', true);
        } else if (t.panelId === 'writing') {
          setPanelHidden('writing', true);
        } else if (t.panelId === 'reference') {
          setReferenceOpen(false);
        } else if (t.panelId === 'solver') {
          setViewMode('split');
        } else if (t.panelId === 'equations') {
          setDataDrawerOpen(false);
        } else if (t.panelId === 'teaching') {
          setTeachingStudioOpen(false);
        }
        return;
      }

      case 'panel-reset': {
        if (t.area !== 'panel-header') return;
        if (t.panelId === 'graph' || t.panelId === 'writing') {
          setViewMode('split');
          resetPanelView(t.panelId);
        } else if (t.panelId === 'reference') {
          setReferenceLayout('pdf-left');
          setReferenceSplitPct(45);
          setReferenceViewState({ fitMode: 'fit-page', userRotation: 0 });
        } else if (t.panelId === 'solver') {
          setViewMode('split');
        } else if (t.panelId === 'equations') {
          setDataDrawerMode('docked');
          setDataDrawerCollapsed(false);
          setDataDrawerFloatingPos({ x: 24, y: 76 });
        } else if (t.panelId === 'teaching') {
          setTeachingStudioOpen(true);
        }
        return;
      }

      case 'dock-left':
        setDockPosition('left');
        return;
      case 'dock-right':
        setDockPosition('right');
        return;
      case 'dock-top':
        setDockPosition('top');
        return;
      case 'dock-bottom':
        setDockPosition('bottom');
        return;
      case 'dock-float':
        setDockPosition('floating');
        return;
      case 'dock-reset':
        resetDockPosition();
        return;
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const focusables = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[data-cm-action="true"]:not(:disabled)',
      ) ?? [],
    );
    if (focusables.length === 0) return;
    const idx = focusables.findIndex((el) => el === document.activeElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusables[(idx + 1) % focusables.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusables[(idx - 1 + focusables.length) % focusables.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusables[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      focusables[focusables.length - 1].focus();
    }
  };

  const renderSection = (itemsToRender: ContextMenuItem[]) =>
    itemsToRender.map((item, idx) => {
      const prev = idx > 0 ? itemsToRender[idx - 1] : null;
      const needsSeparator =
        prev !== null &&
        ((prev.section === 'clipboard' && item.section !== 'clipboard') ||
          (item.section === 'destructive' && prev.section !== 'destructive'));

      if (item.kind === 'color-width') {
        const target = contextMenu.target;
        if (target.area !== 'drawn-object') return null;
        return (
          <div key={item.id}>
            {needsSeparator && (
              <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
            )}
            <div className="space-y-1.5 px-2.5 py-1.5">
              <div className="flex items-center gap-2 text-[11px] font-bold" style={{ color: palette.textMuted }}>
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </div>
              {item.canEditColor && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {OBJECT_COLOR_SWATCHES.map((hex) => {
                    const selected = item.color.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          updateSelectedObjectsStyle(
                            { color: hex },
                            target.pageId,
                            target.objectIds,
                          )
                        }
                        aria-label={`Colour ${hex}`}
                        aria-pressed={selected}
                        className="flex h-6 w-6 items-center justify-center rounded-full border-2 transition-transform hover:scale-110"
                        style={{
                          backgroundColor: hex,
                          borderColor: selected ? palette.textPrimary : '#FFFFFF',
                          boxShadow: selected ? `0 0 0 1px ${palette.textPrimary}` : '0 0 0 1px rgba(0,0,0,0.18)',
                        }}
                      >
                        {selected && <Check className="h-3 w-3 text-white" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
              {item.canEditThickness && (
                <div className="flex flex-wrap items-center gap-1">
                  {OBJECT_THICKNESS_OPTIONS_MM.map((wMm) => {
                    const selected = Math.abs(item.thicknessMm - wMm) < 0.08;
                    return (
                      <button
                        key={wMm}
                        type="button"
                        onClick={() =>
                          updateSelectedObjectsStyle(
                            { widthMm: wMm },
                            target.pageId,
                            target.objectIds,
                          )
                        }
                        aria-pressed={selected}
                        className="min-h-[26px] rounded border px-1.5 text-[11px] font-bold tabular-nums"
                        style={
                          selected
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
                        {wMm}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      }

      if (item.kind === 'curve-style') {
        const target = contextMenu.target;
        if (target.area !== 'graph-curve') return null;
        return (
          <div key={item.id}>
            {needsSeparator && (
              <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
            )}
            <div className="space-y-1.5 px-2.5 py-1.5">
              <div className="flex items-center gap-2 text-[11px] font-bold" style={{ color: palette.textMuted }}>
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {EQUATION_PALETTE.map((slot) => {
                  const selected = item.color.toLowerCase() === slot.color.toLowerCase();
                  return (
                    <button
                      key={slot.color}
                      type="button"
                      onClick={() =>
                        updateEquation(
                          target.pageId,
                          target.equationId,
                          { color: slot.color },
                          'Change curve colour',
                        )
                      }
                      aria-label={slot.name}
                      aria-pressed={selected}
                      className="flex h-6 w-6 items-center justify-center rounded-full border-2 transition-transform hover:scale-110"
                      style={{
                        backgroundColor: slot.color,
                        borderColor: selected ? palette.textPrimary : '#FFFFFF',
                      }}
                    >
                      {selected && <Check className="h-3 w-3 text-white" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
              {!item.isInequality && (
                <div className="flex flex-wrap items-center gap-1">
                  {CURVE_STYLE_OPTIONS.map((opt) => {
                    const selected = item.lineStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateEquation(
                            target.pageId,
                            target.equationId,
                            { lineStyle: opt.id },
                            'Change curve line style',
                          )
                        }
                        aria-pressed={selected}
                        className="min-h-[26px] rounded border px-1.5 text-[11px] font-bold"
                        style={
                          selected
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
              )}
            </div>
          </div>
        );
      }

      if (item.kind === 'line-spacing') {
        const target = contextMenu.target;
        if (target.area !== 'ruled-empty') return null;
        return (
          <div key={item.id}>
            {needsSeparator && (
              <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
            )}
            <div className="space-y-1.5 px-2.5 py-1.5">
              <div className="flex items-center gap-2 text-[11px] font-bold" style={{ color: palette.textMuted }}>
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {RULED_LINE_SPACING_OPTIONS_MM.map((sp) => {
                  const selected = Math.abs(item.spacingMm - sp) < 0.25;
                  return (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        updateRuledPageConfig(target.pageId, 'Change line spacing', {
                          lineSpacingMm: sp,
                        });
                        closeContextMenu();
                      }}
                      aria-pressed={selected}
                      className="min-h-[28px] rounded border px-2 text-[11px] font-bold tabular-nums"
                      style={
                        selected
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
                      {sp} mm
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      }

      return (
        <div key={item.id}>
          {needsSeparator && (
            <div className="my-1 border-t" style={{ borderColor: palette.borderColor }} />
          )}
          <button
            type="button"
            role="menuitem"
            data-cm-action="true"
            disabled={item.disabled}
            onClick={() => handleAction(item.id)}
            className="flex min-h-[38px] w-full items-center justify-between gap-3 rounded px-2.5 py-1.5 text-left text-xs font-bold transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--gb-accent)] disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              color: item.destructive
                ? '#B42318'
                : item.active
                  ? palette.accent
                  : palette.textPrimary,
              backgroundColor: item.active ? `${palette.accent}12` : undefined,
            }}
          >
            <span className="flex min-w-0 items-center gap-2">
              <ContextMenuIcon icon={item.icon} />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              {item.active && (
                <Check className="h-3.5 w-3.5" style={{ color: palette.accent }} aria-hidden="true" />
              )}
              {item.shortcut && (
                <kbd
                  className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textMuted,
                  }}
                >
                  {item.shortcut}
                </kbd>
              )}
            </span>
          </button>
        </div>
      );
    });

  const isRefContext =
    activePanelKind === 'reference' || contextMenu.target.area === 'reference';
  const canUndoQuick = isRefContext
    ? referenceUndoStack.length > 0 || undoStack.length > 0
    : undoStack.length > 0;
  const canRedoQuick = isRefContext
    ? referenceRedoStack.length > 0 || redoStack.length > 0
    : redoStack.length > 0;
  const targetSlot: 'graph' | 'writing' =
    activePanelKind === 'writing' ? 'writing' : 'graph';

  const isQuickToolActive = (id: QuickToolStripId): boolean => {
    if (isRefContext) {
      switch (id) {
        case 'select':
          return pdfTool === 'select';
        case 'hand':
          return pdfTool === 'hand';
        case 'pen':
          return pdfTool === 'pen' || pdfTool === 'pencil';
        case 'highlighter':
          return pdfTool === 'highlighter';
        case 'eraser':
          return pdfTool === 'eraser';
        case 'text':
          return pdfTool === 'text';
        default:
          return false;
      }
    }
    switch (id) {
      case 'select':
        return activeTool === 'interact';
      case 'hand':
        return activeTool === 'hand';
      case 'pen':
        return activeTool === 'pen';
      case 'highlighter':
        return activeTool === 'highlighter';
      case 'eraser':
        return activeTool === 'eraser';
      case 'text':
        return activeTool === 'text';
      case 'fit':
        return targetSlot === 'writing' && resolveWritingFitMode(layout) === 'fit-page';
      case 'fit-width':
        return targetSlot === 'writing' && resolveWritingFitMode(layout) === 'fit-width';
      default:
        return false;
    }
  };

  const handleQuickTool = (id: QuickToolStripId) => {
    closeContextMenu();
    if (id === 'undo') {
      undo();
      return;
    }
    if (id === 'redo') {
      redo();
      return;
    }
    if (id === 'zoom-in') {
      if (isRefContext) {
        const baseZoom = referenceDoc?.zoom ?? 1;
        const nextZoom = Math.min(4, Number((baseZoom * 1.2).toFixed(2)));
        setReferenceViewState({ fitMode: 'custom', zoom: nextZoom });
      } else {
        zoomPanelByFactor(targetSlot, 1.2);
      }
      return;
    }
    if (id === 'zoom-out') {
      if (isRefContext) {
        const baseZoom = referenceDoc?.zoom ?? 1;
        const nextZoom = Math.max(0.25, Number((baseZoom / 1.2).toFixed(2)));
        setReferenceViewState({ fitMode: 'custom', zoom: nextZoom });
      } else {
        zoomPanelByFactor(targetSlot, 1 / 1.2);
      }
      return;
    }
    if (id === 'fit') {
      if (isRefContext) {
        setReferenceViewState({ fitMode: 'fit-page' });
      } else {
        fitPanelPage(targetSlot);
      }
      return;
    }
    if (id === 'fit-width') {
      if (isRefContext) {
        setReferenceViewState({ fitMode: 'fit-width' });
      } else if (targetSlot === 'writing') {
        fitWritingWidth({ preserveScroll: true });
      } else {
        fitGraphGrid();
      }
      return;
    }

    if (isRefContext) {
      const pdfMap: Record<'select' | 'hand' | 'pen' | 'highlighter' | 'eraser' | 'text', 'select' | 'hand' | 'pen' | 'highlighter' | 'eraser' | 'text'> = {
        select: 'select',
        hand: 'hand',
        pen: 'pen',
        highlighter: 'highlighter',
        eraser: 'eraser',
        text: 'text',
      };
      setPdfTool(pdfMap[id]);
    } else {
      const canvasMap: Record<'select' | 'hand' | 'pen' | 'highlighter' | 'eraser' | 'text', 'interact' | 'hand' | 'pen' | 'highlighter' | 'eraser' | 'text'> = {
        select: 'interact',
        hand: 'hand',
        pen: 'pen',
        highlighter: 'highlighter',
        eraser: 'eraser',
        text: 'text',
      };
      setActiveTool(canvasMap[id]);
    }
  };

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="Context menu"
      data-context-menu-portal="true"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={handleMenuKeyDown}
      className="fixed z-[90] min-w-[280px] max-w-[336px] overflow-y-auto rounded border p-1.5 shadow-[0_14px_34px_rgba(15,23,42,0.28)]"
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        maxHeight: `${pos.maxHeight}px`,
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      <div
        role="toolbar"
        aria-label="Quick tools"
        className="mb-1.5 flex flex-wrap items-center gap-0.5 border-b pb-1.5"
        style={{ borderColor: palette.borderColor }}
      >
        {QUICK_TOOLS_STRIP.map((qt) => {
          const disabled =
            (qt.id === 'undo' && !canUndoQuick) ||
            (qt.id === 'redo' && !canRedoQuick);
          const active = isQuickToolActive(qt.id);
          return (
            <button
              key={qt.id}
              type="button"
              data-cm-action="true"
              data-quick-tool={qt.id}
              disabled={disabled}
              title={qt.shortcut ? `${qt.label} (${qt.shortcut})` : qt.label}
              aria-label={qt.shortcut ? `${qt.label} (${qt.shortcut})` : qt.label}
              aria-pressed={active || undefined}
              onClick={() => handleQuickTool(qt.id)}
              className="flex h-7 w-7 items-center justify-center rounded border transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-[var(--gb-accent)] disabled:cursor-not-allowed disabled:opacity-35"
              style={
                active
                  ? {
                      backgroundColor: palette.accent,
                      borderColor: palette.accent,
                      color: palette.accentContrast,
                    }
                  : {
                      backgroundColor: 'transparent',
                      borderColor: 'transparent',
                      color: palette.textPrimary,
                    }
              }
            >
              <QuickToolIcon id={qt.id} />
            </button>
          );
        })}
      </div>
      {renderSection(items)}
    </div>,
    document.body,
  );
}
