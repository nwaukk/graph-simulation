import { create } from 'zustand';
import {
  applyCommand,
  clonePageObject,
  createAddEquationCommand,
  createAddInkStrokeCommand,
  createAddPageObjectsCommand,
  createAddPointCommand,
  createClearPageCommand,
  createClearPointsCommand,
  createDeleteEquationCommand,
  createDeletePageObjectsCommand,
  createDeletePointCommand,
  createRenamePageCommand,
  createReorderPageObjectsCommand,
  createReplacePageStrokesCommand,
  createResetGridSettingsCommand,
  createUpdateDataTableCommand,
  createUpdateEquationCommand,
  createUpdateGraphConfigCommand,
  createUpdateGridSettingsCommand,
  createUpdatePageObjectsCommand,
  createUpdatePaperAndRuledCommand,
  createUpdatePointCommand,
  createUpdateRuledConfigCommand,
  redoNextCommand,
  undoLastCommand,
  type NotebookCommand,
} from '../core/commands';
import {
  getSelectionGroupBoundsMm,
  anchorToPageMm,
  convertObjectAnchorSpace,
  createDefaultInstruments,
  pageMmToAnchor,
  translateObjectMm,
  type CompassInstrumentState,
  type MmPoint,
  type ProtractorInstrumentState,
  type RulerInstrumentState,
} from '../core/geometry';
import type { ContextMenuTarget } from '../core/contextMenu';
import {
  clampZoom,
  computeFitBoxView,
  computeFitPageView,
  computeFitWidthView,
  DEFAULT_PX_PER_MM,
  sanitizeViewTransform,
  WRITING_FIT_MARGIN_PX,
  zoomViewAtScreenPoint,
  type ScreenPoint,
  type ViewTransform,
} from '../core/coordinates';
import { registerActiveViewProvider } from '../core/errorLog';
import {
  buildSyncedTablePlottedPoints,
  formatTableCellNumber,
} from '../core/dataTable';
import {
  createDefaultDataTableState,
  createDefaultNotebook,
} from '../core/defaults';
import {
  computeOriginForPreset,
  nextPointLabel,
  snapMmToGridline,
  type OriginPresetId,
  type PaperGeometry,
} from '../core/scalesAndAxes';
import {
  createAddPageCommand,
  createBlankGraphPage,
  createBlankRuledPage,
  createDeletePageCommand,
  createDuplicatePageCommand,
  createNewNotebook,
  createReorderPagesCommand,
  resolveActiveGraphPage,
  resolveActiveRuledPage,
} from '../core/notebooks';
import {
  parseAndValidateProjectBackup,
  serializeProjectBackup,
} from '../core/projectBackup';
import { runSelfTests, type SelfTestSuiteResult } from '../core/selfTest';
import {
  clearAllAppStorage,
  clearPrimaryReferenceDocument,
  createDefaultWorkspacePreferences,
  deleteNotebookFromDb,
  ensureNotebookHasGraphAndRuledPages,
  flushNotebookSaveQueue,
  listAllNotebooks,
  listNotebookSummaries,
  loadNotebookById,
  loadPrimaryNotebook,
  loadPrimaryReferenceDocument,
  loadWorkspacePreferences,
  replaceAllAppStorage,
  resetPrimaryNotebook,
  saveNotebook,
  saveReferenceBinaryFile,
  saveReferenceDocRecord,
  saveWorkspacePreferences,
  summarizeNotebook,
  type NotebookSummary,
  type WorkspacePreferences,
} from '../core/storage';
import {
  createDefaultAppearance,
  resolveThemePalette,
  THEME_PRESETS,
  type AppearanceSettings,
  type CustomAppearanceOverrides,
  type ThemeId,
} from '../core/themes';
import { clampInkOpacity, createDefaultInkSettings } from '../core/ink';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  EQUATION_PALETTE,
  GRAPH_OBJECT_COLORS,
  type AnchorSpace,
  type AngleUnit,
  type AxisScale,
  type BookletPage,
  type DataTableRow,
  type DataTableState,
  type EquationLineStyle,
  type EquationObject,
  type EraserMode,
  type GraphPage,
  type GridSettings,
  type InequalityShadeMode,
  type InkStrokeObject,
  type InkToolSettings,
  type MathsToolKind,
  type Notebook,
  type PageObject,
  type PdfAnnotation,
  type PdfAnnotationTool,
  type PdfFitMode,
  type PdfRotationDeg,
  type PdfShapeSubKind,
  type PlottedPointObject,
  type PointMarkerStyle,
  type ReferenceDocumentRecord,
  type RuledPage,
  type RuledPageConfig,
  type SelectionMode,
  type ShapeKind,
  type StrokeDashStyle,
  SCHEMA_VERSION,
} from '../core/types';
import type { PdfLoadErrorInfo } from '../core/pdfErrorMessages';
import { normalizePdfRotation } from '../core/pdfCoordinates';
import {
  MAX_PINNED_TOOLS,
  findDockToolById,
  normalizePinnedTools,
  resolveActiveDockToolId,
} from '../core/toolCatalog';
import {
  buildLayoutSpec,
  createDefaultDockConfig,
  createDefaultViewPanelPrefs,
  createDefaultWorkspaceLayout,
  getReferenceToolbarPrefs,
  getViewPanelPrefs,
  recordRecentColor,
  resolveActivePanel,
  resolveActiveWorkspaceView,
  resolveLayoutPreset,
  resolveWritingFitMode,
  sanitizeFiniteNumber,
  sanitizePanelSize,
  sanitizeReferenceToolbarPrefs,
  sanitizeSplitSizes,
  sanitizeWorkspaceLayout,
  toggleReferenceToolbarBarsState,
  type ActiveTool,
  type ActiveWorkspaceView,
  type DockConfig,
  type DockDensity,
  type DockOrientation,
  type DockPosition,
  type DockToolGroupId,
  type ReferenceLayoutMode,
  type ReferencePlacement,
  type ReferenceScrollMode,
  type ReferenceToolbarPrefs,
  type ViewMode,
  type ViewPanelPrefs,
  type WorkspaceLayoutConfig,
  type WorkspaceLayoutPresetId,
  type WorkspacePanelKind,
  type WritingFitMode,
} from '../core/workspace';
import { normaliseEquationInput, parseEquation } from '../core/equations';
import {
  getAnimationStepCount,
  type TeachingAnimationKind,
  type TeachingAnimationSpeed,
} from '../core/teaching';
import { buildTransformedEquationText } from '../core/transformations';

export type TeachingStudioTab = 'animate' | 'presentation' | 'checklist' | 'formulas';
export type SolverTab = 'simultaneous' | 'values' | 'equations' | 'compare';
export type NotebooksDialogTab = 'notebooks' | 'backup';
export type UserGuideFocus = 'top' | 'shortcuts';

export interface TeachingState {
  studioOpen: boolean;
  studioTab: TeachingStudioTab;
  presentationMode: boolean;
  teachingPointerEnabled: boolean;
  strongGridlines: boolean;
  hideCoordinates: boolean;
  hideSolutions: boolean;
  stepWithoutMotion: boolean;
  checklistCompleted: Record<string, boolean>;
  animation: {
    active: boolean;
    kind: TeachingAnimationKind;
    playing: boolean;
    stepIndex: number;
    progress: number;
    speed: TeachingAnimationSpeed;
  };
}

export function createDefaultTeachingState(): TeachingState {
  return {
    studioOpen: false,
    studioTab: 'animate',
    presentationMode: false,
    teachingPointerEnabled: false,
    strongGridlines: false,
    hideCoordinates: false,
    hideSolutions: false,
    stepWithoutMotion: false,
    checklistCompleted: {},
    animation: {
      active: false,
      kind: 'linear',
      playing: false,
      stepIndex: 0,
      progress: 1,
      speed: 1,
    },
  };
}

export interface ShapeToolSettings {
  shapeType: ShapeKind;
  strokeColor: string;
  strokeWidthMm: number;
  dashStyle: StrokeDashStyle;
  fillColor: string | null;
  useGradientFill: boolean;
  gradientColor2: string;
  gradientAngleDeg: number;
  opacity: number;
  defaultAnchorSpace: AnchorSpace;
  fontSizeMm: number;
  gridSnap: boolean;
}

export function createDefaultShapeSettings(): ShapeToolSettings {
  return {
    shapeType: 'rectangle',
    strokeColor: '#1B2A4A',
    strokeWidthMm: 0.5,
    dashStyle: 'solid',
    fillColor: null,
    useGradientFill: false,
    gradientColor2: '#0072B2',
    gradientAngleDeg: 45,
    opacity: 1,
    defaultAnchorSpace: 'paper',
    fontSizeMm: 4.5,
    gridSnap: false,
  };
}

export type ActivePanel =
  | 'none'
  | 'grid-settings'
  | 'ruled-settings'
  | 'scales-paper'
  | 'scale-lab'
  | 'points'
  | 'calibration'
  | 'appearance'
  | 'notebooks'
  | 'export-print'
  | 'blank-paper'
  | 'self-test'
  | 'user-guide'
  | 'error-log'
  | 'desktop-troubleshooting'
  | 'desktop-about';

export type PanelId = 'graph' | 'writing';

export interface PanelViewportSize {
  width: number;
  height: number;
}

interface AppState {
  notebook: Notebook;
  notebookSummaries: NotebookSummary[];
  activeGraphPageId: string | null;
  activeRuledPageId: string | null;
  undoStack: NotebookCommand[];
  redoStack: NotebookCommand[];

  loading: boolean;
  loadError: string | null;
  saveError: string | null;

  pxPerMm: number;
  activePageKind: PanelId;
  activeTool: ActiveTool;
  spacePanActive: boolean;
  pointSnapEnabled: boolean;
  selectedPointId: string | null;
  rulerVisible: boolean;
  rulerOrientation: 'horizontal' | 'vertical';

  panelSizesPx: Record<PanelId, PanelViewportSize>;
  views: Record<PanelId, ViewTransform>;
  fitZooms: Record<PanelId, number>;
  pageViewsById: Record<string, ViewTransform>;

  layout: WorkspaceLayoutConfig;
  dock: DockConfig;
  appearance: AppearanceSettings;
  inkSettings: InkToolSettings;

  // Day 6: Shapes, Selection, Maths tools & Virtual instruments
  selectionMode: SelectionMode;
  selectedObjectIds: string[];
  clipboardObjects: PageObject[];
  editingTextId: string | null;
  shapeSettings: ShapeToolSettings;
  activeMathsTool: MathsToolKind;
  instruments: {
    ruler: RulerInstrumentState;
    protractor: ProtractorInstrumentState;
    compass: CompassInstrumentState;
  };

  // Day 7 / 10: Equations, Data Table, Analysis & Transformation Drawer
  dataDrawerOpen: boolean;
  dataDrawerTab: 'equations' | 'table' | 'analysis' | 'transform';
  dataDrawerMode: 'docked' | 'floating';
  dataDrawerCollapsed: boolean;
  dataDrawerFloatingPos: { x: number; y: number };
  selectedTableRowId: string | null;
  scaleLabPrefillRange: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
  } | null;

  // Day 10: Transformation Laboratory
  transformationLab: {
    activePreview: boolean;
    baseExpression: string;
    angleUnit: AngleUnit;
    a: number;
    h: number;
    k: number;
  };

  // Day 8: Graph Analysis, Trace, Gradient Triangle & Tangent/Normal
  selectedAnalysisEquationId: string | null;
  showAnalysisMarkersOnGraph: boolean;
  analysisHiddenItems: Record<string, Record<string, boolean>>;
  traceState: {
    equationId: string | null;
    x: number | null;
    y: number | null;
    pinned: boolean;
  };
  gradientToolState: {
    p1: { x: number; y: number } | null;
    p2: { x: number; y: number } | null;
    snapMode: 'curve-or-grid' | 'grid' | 'free';
    visible: boolean;
    equationId: string | null;
  };
  tangentToolState: {
    equationId: string | null;
    x: number | null;
    showTangent: boolean;
    showNormal: boolean;
  };

  // Day 9: Simultaneous Equations & Solver
  showIntersectionsOnGraph: boolean;
  solverOverlay: {
    points: Array<{ x: number; y: number; label?: string }>;
    horizontalTargetY: number | null;
  };

  // Day 11: Reference PDF & Image Workspace
  referenceDoc: ReferenceDocumentRecord | null;
  referenceBytes: Uint8Array | null;
  referenceWarning: string | null;
  referenceError: PdfLoadErrorInfo | null;
  referenceUndoStack: PdfAnnotation[][];
  referenceRedoStack: PdfAnnotation[][];
  lastEditDomain: 'booklet' | 'reference';
  pdfTool: PdfAnnotationTool;
  pdfShapeType: PdfShapeSubKind;
  pdfStrokeColor: string;
  pdfHighlighterColor: string;
  pdfStickyColor: string;
  pdfStrokeWidthPt: number;
  pdfStrokeOpacity: number;
  pdfFontSizePt: number;
  pdfSelectedAnnotationIds: string[];
  pdfActiveCommentId: string | null;
  pdfEditingAnnotationId: string | null;
  referenceExportRequestNonce: number;

  // Day 12: Ephemeral Teaching Mode, Animations & Presentation (never persisted into saved notebook)
  teaching: TeachingState;

  activeModal: ActivePanel;
  selfTestResult: SelfTestSuiteResult | null;
  openMenuId: string | null;
  findToolOpen: boolean;
  activeSolverTab: SolverTab;
  notebooksDialogTab: NotebooksDialogTab;
  userGuideFocus: UserGuideFocus;

  // Context menu, confirm dialog & quick edit modals
  contextMenu: { target: ContextMenuTarget; clientX: number; clientY: number } | null;
  confirmDialog: {
    title: string;
    message: string;
    confirmLabel: string;
    action: { kind: 'clear-page'; pageId: string } | { kind: 'delete-page'; pageId: string };
  } | null;
  pointEditModal: {
    pageId: string;
    pointId: string;
    initialFocus: 'coords' | 'label';
  } | null;
  pageRenameModal: {
    pageId: string;
    currentTitle: string;
  } | null;
  editingEquationId: string | null;
  tableClipboardRow: DataTableRow | null;
  lastPointerPageMm: Record<PanelId, { pageId: string; xMm: number; yMm: number } | null>;
  clipboardMarkerText: string | null;

  initialize: () => Promise<void>;
  retryLoad: () => Promise<void>;
  resetNotebookToDefault: () => Promise<void>;
  dismissSaveError: () => void;

  setActivePageKind: (kind: PanelId) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setSpacePanActive: (active: boolean) => void;
  setPointSnapEnabled: (enabled: boolean) => void;
  setSelectedPointId: (pointId: string | null) => void;
  setRulerVisible: (visible: boolean) => void;
  toggleRulerVisible: () => void;
  setRulerOrientation: (orientation: 'horizontal' | 'vertical') => void;
  setActiveModal: (panel: ActivePanel) => void;
  openUserGuide: (focus?: UserGuideFocus) => void;
  setOpenMenuId: (menuId: string | null) => void;
  setFindToolOpen: (open: boolean) => void;
  setActiveSolverTab: (tab: SolverTab) => void;
  setNotebooksDialogTab: (tab: NotebooksDialogTab) => void;
  activateDockTool: (toolId: string) => void;
  togglePinnedTool: (toolId: string) => void;
  setCalibratedPxPerMm: (nextPxPerMm: number) => void;

  // Panel & Layout actions
  setViewMode: (mode: ViewMode) => void;
  setActiveWorkspaceView: (view: ActiveWorkspaceView) => void;
  setLayoutPreset: (preset: WorkspaceLayoutPresetId) => void;
  setActivePanel: (panel: WorkspacePanelKind) => void;
  setReferencePlacement: (placement: ReferencePlacement) => void;
  swapSplitSides: () => void;
  toggleMaximizedPanel: (panel: WorkspacePanelKind) => void;
  resetActiveSplitRatio: () => void;
  setFocusMode: (enabled: boolean) => void;
  toggleFocusMode: () => void;
  updateViewPanelPrefs: (view: ActiveWorkspaceView, patch: Partial<ViewPanelPrefs>) => void;
  setReferenceScrollMode: (mode: ReferenceScrollMode) => void;
  updateReferenceToolbarPrefs: (patch: Partial<ReferenceToolbarPrefs>) => void;
  toggleReferenceToolbarBars: () => void;
  addReferenceRecentColor: (hex: string) => void;
  setSplitSizes: (graphPct: number, writingPct: number) => void;
  setPanelHidden: (panel: PanelId, hidden: boolean) => void;
  setMobileActiveTab: (tab: 'graph' | 'writing' | 'solver' | 'reference') => void;
  resetWorkspaceLayout: () => void;
  setReferenceOpen: (open: boolean) => void;
  setReferenceLayout: (layoutMode: ReferenceLayoutMode) => void;
  setReferenceBookletFocus: (focus: 'graph' | 'writing') => void;
  setReferenceSplitPct: (pct: number) => void;

  // Viewport zoom & pan actions
  registerPanelViewportSize: (panel: PanelId, width: number, height: number) => void;
  setPanelView: (panel: PanelId, view: ViewTransform) => void;
  panPanelBy: (panel: PanelId, deltaX: number, deltaY: number) => void;
  zoomPanelAtPoint: (panel: PanelId, nextZoom: number, anchor: ScreenPoint) => void;
  zoomPanelByFactor: (panel: PanelId, factor: number, anchor?: ScreenPoint) => void;
  fitPanelPage: (panel: PanelId) => void;
  fitWritingWidth: (options?: { preserveScroll?: boolean }) => void;
  setWritingFitMode: (mode: WritingFitMode) => void;
  applyWritingFitMode: (options?: { preserveScroll?: boolean }) => void;
  fitGraphGrid: () => void;
  resetPanelView: (panel: PanelId) => void;

  // Dock actions
  setDockPosition: (position: DockPosition) => void;
  setDockOrientation: (orientation: DockOrientation) => void;
  setDockDensity: (density: DockDensity) => void;
  setDockCollapsed: (collapsed: boolean) => void;
  setDockFloatingPos: (pos: { x: number; y: number }) => void;
  toggleDockGroupHidden: (group: DockToolGroupId) => void;
  resetDockPosition: () => void;

  // Theme & appearance actions
  setThemeId: (themeId: ThemeId) => void;
  setFontSizePx: (sizePx: number) => void;
  setAppearanceOverride: (key: keyof CustomAppearanceOverrides, color: string | null) => void;
  resetAppearance: () => void;

  // Notebook command actions
  executeNotebookCommand: (command: NotebookCommand) => void;
  undo: () => void;
  redo: () => void;
  updateGraphGridSettings: (pageId: string, label: string, next: GridSettings) => void;
  resetGraphGridSettings: (pageId: string) => void;
  updateRuledPageConfig: (
    pageId: string,
    label: string,
    patch: Partial<RuledPageConfig>,
  ) => void;

  // Day 3: Scales, Origin, Paper & Points
  updateGraphScale: (pageId: string, axis: 'x' | 'y', nextScale: AxisScale) => void;
  updateGraphOrigin: (
    pageId: string,
    nextOriginMm: { x: number; y: number },
    label?: string,
  ) => void;
  applyOriginPreset: (pageId: string, preset: OriginPresetId) => void;
  updateGraphAxisDisplay: (
    pageId: string,
    patch: { showAxes?: boolean; axisNames?: { x: string; y: string } },
  ) => void;
  updatePaperFormat: (
    graphPageId: string,
    geometry: PaperGeometry,
    syncRuledPage: boolean,
  ) => void;
  applyScaleLabConfig: (
    graphPageId: string,
    input: {
      scaleX: AxisScale;
      scaleY: AxisScale;
      originMm: { x: number; y: number };
      paperGeometry?: PaperGeometry;
      syncRuledPage?: boolean;
      label?: string;
    },
  ) => void;
  addPlottedPoint: (
    pageId: string,
    input: {
      x: number;
      y: number;
      label?: string;
      color?: string;
      marker?: PointMarkerStyle;
      showCoordinates?: boolean;
    },
  ) => PlottedPointObject | null;
  updatePlottedPoint: (
    pageId: string,
    pointId: string,
    patch: Partial<Omit<PlottedPointObject, 'id' | 'kind' | 'createdAt'>>,
    label?: string,
  ) => void;
  deletePlottedPoint: (pageId: string, pointId: string) => void;
  clearPlottedPoints: (pageId: string) => void;

  // Day 5: Handwriting & Stylus Ink
  updateInkSettings: (patch: Partial<InkToolSettings>) => void;
  addInkStroke: (pageId: string, stroke: InkStrokeObject) => void;
  replacePageInkStrokes: (
    pageId: string,
    label: string,
    nextStrokes: InkStrokeObject[],
  ) => void;
  clearPageInkStrokes: (pageId: string) => void;

  // Day 6: Shapes, Selection, Erasers, Maths tools & Instruments
  setSelectionMode: (mode: SelectionMode) => void;
  setSelectedObjectIds: (ids: string[]) => void;
  clearSelection: () => void;
  setEditingTextId: (id: string | null) => void;
  updateShapeSettings: (patch: Partial<ShapeToolSettings>) => void;
  setActiveMathsTool: (tool: MathsToolKind) => void;
  toggleInstrument: (kind: 'ruler' | 'protractor' | 'compass') => void;
  updateRulerInstrument: (patch: Partial<RulerInstrumentState>) => void;
  updateProtractorInstrument: (patch: Partial<ProtractorInstrumentState>) => void;
  updateCompassInstrument: (patch: Partial<CompassInstrumentState>) => void;
  addPageObjects: (pageId: string, label: string, objects: PageObject[]) => void;
  updatePageObjects: (
    pageId: string,
    label: string,
    prevObjects: PageObject[],
    nextObjects: PageObject[],
  ) => void;
  deletePageObjects: (pageId: string, label: string, targetIds: string[]) => void;
  duplicateSelectedObjects: (pageId?: string, targetIds?: string[]) => void;
  copySelectedObjects: (pageId?: string, targetIds?: string[]) => string | null;
  cutSelectedObjects: (pageId?: string, targetIds?: string[]) => string | null;
  pasteClipboardObjects: (targetPageId?: string, targetPageMm?: MmPoint) => void;
  selectAllPageObjects: (pageId?: string) => void;
  setSelectedObjectsLocked: (locked: boolean, pageId?: string, targetIds?: string[]) => void;
  updateSelectedObjectsStyle: (
    patch: { color?: string; widthMm?: number },
    pageId?: string,
    targetIds?: string[],
  ) => void;
  groupSelectedObjects: (pageId?: string, targetIds?: string[]) => void;
  ungroupSelectedObjects: (pageId?: string, targetIds?: string[]) => void;
  convertSelectedAnchorSpace: (
    targetSpace: AnchorSpace,
    pageId?: string,
    targetIds?: string[],
  ) => void;
  reorderSelectedObjects: (
    direction: 'forward' | 'backward' | 'front' | 'back',
    pageId?: string,
    targetIds?: string[],
  ) => void;

  // Day 7 / 10: Equations, Data Table & Transformation Lab
  setDataDrawerOpen: (open: boolean) => void;
  setDataDrawerTab: (tab: 'equations' | 'table' | 'analysis' | 'transform') => void;
  setDataDrawerMode: (mode: 'docked' | 'floating') => void;
  setDataDrawerCollapsed: (collapsed: boolean) => void;
  setDataDrawerFloatingPos: (pos: { x: number; y: number }) => void;
  openScaleLabWithRange: (range: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
  }) => void;
  clearScaleLabPrefillRange: () => void;
  addEquation: (
    pageId: string,
    input: {
      expression: string;
      label?: string;
      color?: string;
      lineStyle?: EquationLineStyle;
      angleUnit?: AngleUnit;
      visible?: boolean;
      showLegend?: boolean;
      inequalityShadeMode?: InequalityShadeMode;
    },
  ) => EquationObject | null;
  updateEquation: (
    pageId: string,
    equationId: string,
    patch: Partial<Omit<EquationObject, 'id' | 'kind' | 'createdAt'>>,
    label?: string,
  ) => void;
  setTransformationLab: (
    patch: Partial<{
      activePreview: boolean;
      baseExpression: string;
      angleUnit: AngleUnit;
      a: number;
      h: number;
      k: number;
    }>,
  ) => void;
  resetTransformationLab: () => void;
  commitTransformationToGraph: (pageId: string, includeOriginalDashed?: boolean) => void;
  deleteEquation: (pageId: string, equationId: string) => void;
  updateDataTable: (
    pageId: string,
    label: string,
    updater: (prev: DataTableState) => DataTableState,
    forceSyncPoints?: boolean,
  ) => void;
  plotTablePointsNow: (pageId: string) => void;
  selectTableRow: (pageId: string, rowId: string | null) => void;

  // Day 8: Graph Analysis, Trace, Gradient & Tangent/Normal
  setSelectedAnalysisEquationId: (equationId: string | null) => void;
  openAnalysisForEquation: (equationId: string) => void;
  setShowAnalysisMarkersOnGraph: (show: boolean) => void;
  toggleAnalysisItemHidden: (equationId: string, itemKey: string) => void;
  setAllAnalysisItemsHidden: (equationId: string, hidden: boolean) => void;
  setTraceState: (
    patch: Partial<{
      equationId: string | null;
      x: number | null;
      y: number | null;
      pinned: boolean;
    }>,
  ) => void;
  setGradientToolState: (
    patch: Partial<{
      p1: { x: number; y: number } | null;
      p2: { x: number; y: number } | null;
      snapMode: 'curve-or-grid' | 'grid' | 'free';
      visible: boolean;
      equationId: string | null;
    }>,
  ) => void;
  clearGradientTool: () => void;
  setTangentToolState: (
    patch: Partial<{
      equationId: string | null;
      x: number | null;
      showTangent: boolean;
      showNormal: boolean;
    }>,
  ) => void;

  // Day 9: Simultaneous Equations & Solver actions
  setShowIntersectionsOnGraph: (show: boolean) => void;
  setSolverOverlay: (overlay: {
    points: Array<{ x: number; y: number; label?: string }>;
    horizontalTargetY: number | null;
  }) => void;
  clearSolverOverlay: () => void;
  plotExpressionsFromSolver: (pageId: string, expressions: string[]) => void;

  // Day 11: Reference PDF & Image actions
  openReferenceDocument: (params: {
    sourceKind: 'pdf' | 'image';
    fileName: string;
    mimeType: string;
    bytes: Uint8Array;
    pageCount: number;
    imageWidthPx?: number;
    imageHeightPx?: number;
    warning?: string | null;
  }) => void;
  setReferenceError: (error: PdfLoadErrorInfo | null) => void;
  setReferenceWarning: (warning: string | null) => void;
  closeReferenceDocument: () => void;
  setReferencePage: (pageNumber: number) => void;
  setReferenceViewState: (patch: {
    zoom?: number;
    fitMode?: PdfFitMode;
    userRotation?: PdfRotationDeg;
    pageCount?: number;
  }) => void;
  rotateReferenceBy: (deltaDeg: 90 | -90) => void;
  setPdfTool: (tool: PdfAnnotationTool) => void;
  setPdfShapeType: (shapeType: PdfShapeSubKind) => void;
  setPdfStrokeColor: (color: string) => void;
  setPdfHighlighterColor: (color: string) => void;
  setPdfStickyColor: (color: string) => void;
  setPdfStrokeWidthPt: (widthPt: number) => void;
  setPdfStrokeOpacity: (opacity: number) => void;
  setPdfFontSizePt: (fontSizePt: number) => void;
  setPdfSelectedAnnotationIds: (ids: string[]) => void;
  setPdfActiveCommentId: (id: string | null) => void;
  setPdfEditingAnnotationId: (id: string | null) => void;
  requestExportAnnotatedPdf: () => void;
  addPdfAnnotation: (annotation: PdfAnnotation) => void;
  updatePdfAnnotation: (id: string, patch: Partial<PdfAnnotation>, recordUndo?: boolean) => void;
  replacePdfAnnotations: (nextAnnotations: PdfAnnotation[], recordUndo?: boolean) => void;
  deletePdfAnnotations: (ids: string[]) => void;
  clearCurrentPdfPageAnnotations: () => void;
  undoPdfAnnotation: () => void;
  redoPdfAnnotation: () => void;

  // Day 12: Teaching Mode, Construction Animations, Presentation & Checklist actions
  setTeachingStudioOpen: (open: boolean) => void;
  setTeachingStudioTab: (tab: TeachingStudioTab) => void;
  enterPresentationMode: () => void;
  exitPresentationMode: () => void;
  resetPresentationMode: () => void;
  setTeachingPointerEnabled: (enabled: boolean) => void;
  setStrongGridlines: (enabled: boolean) => void;
  setHideCoordinates: (hidden: boolean) => void;
  setHideSolutions: (hidden: boolean) => void;
  setStepWithoutMotion: (enabled: boolean) => void;
  toggleChecklistStep: (stepId: string) => void;
  resetChecklist: () => void;
  startTeachingAnimation: (kind: TeachingAnimationKind, autoPlay?: boolean) => void;
  stopTeachingAnimation: () => void;
  setAnimationPlaying: (playing: boolean) => void;
  setAnimationSpeed: (speed: TeachingAnimationSpeed) => void;
  setAnimationStep: (stepIndex: number, progress?: number) => void;
  stepAnimationForward: () => void;
  stepAnimationBack: () => void;
  restartTeachingAnimation: () => void;
  setAnimationProgress: (progress: number) => void;

  executeSelfTests: () => void;

  // Day 13: Multi-notebook management, Page navigator, Backup & Clear
  setActiveGraphPage: (pageId: string) => void;
  setActiveRuledPage: (pageId: string) => void;
  refreshNotebookSummaries: () => Promise<void>;
  createAndOpenNotebook: (title: string) => Promise<void>;
  renameNotebookById: (notebookId: string, title: string) => Promise<void>;
  switchToNotebook: (notebookId: string) => Promise<void>;
  deleteNotebookById: (notebookId: string) => Promise<boolean>;
  addNotebookPage: (
    kind: 'graph' | 'ruled',
    customPage?: BookletPage,
    insertIndex?: number,
  ) => void;
  duplicateNotebookPage: (pageId: string) => void;
  deleteNotebookPage: (pageId: string) => boolean;
  reorderNotebookPages: (nextOrderIds: string[]) => void;
  exportCompleteProjectJson: () => Promise<{
    jsonText: string;
    notebookCount: number;
    hasReference: boolean;
  }>;
  importCompleteProjectJson: (
    jsonText: string,
  ) => Promise<
    | { ok: true; notebookCount: number; hasReference: boolean }
    | { ok: false; error: string }
  >;
  clearAllAppData: () => Promise<void>;

  // Right-click context menu & quick-action helpers
  openContextMenu: (target: ContextMenuTarget, clientX: number, clientY: number) => void;
  closeContextMenu: () => void;
  openConfirmDialog: (dialog: {
    title: string;
    message: string;
    confirmLabel: string;
    action: { kind: 'clear-page'; pageId: string } | { kind: 'delete-page'; pageId: string };
  }) => void;
  closeConfirmDialog: () => void;
  executeConfirmDialogAction: () => void;
  openPointEditModal: (
    pageId: string,
    pointId: string,
    initialFocus?: 'coords' | 'label',
  ) => void;
  closePointEditModal: () => void;
  openPageRenameModal: (pageId: string) => void;
  closePageRenameModal: () => void;
  setEditingEquationId: (equationId: string | null) => void;
  openEquationForEdit: (equationId: string) => void;
  setLastPointerPageMm: (
    panel: PanelId,
    pos: { pageId: string; xMm: number; yMm: number } | null,
  ) => void;
  clearPageContents: (pageId: string) => void;
  renamePageById: (pageId: string, nextTitle: string) => void;
  togglePointProjectionLines: (pageId: string, pointId: string) => void;
  showPointInDataTable: (pageId: string, pointId: string) => void;
  copyDataTableRow: (pageId: string, rowId: string) => void;
  cutDataTableRow: (pageId: string, rowId: string) => void;
  pasteDataTableRow: (pageId: string, targetRowId: string) => void;
  insertDataTableRowRelative: (
    pageId: string,
    rowId: string,
    where: 'above' | 'below',
  ) => void;
  clearDataTableRowCells: (pageId: string, rowId: string) => void;
  deleteDataTableRow: (pageId: string, rowId: string) => void;
}

function getGraphPage(notebook: Notebook, pageId: string): GraphPage | undefined {
  const page = notebook.pages.find((p) => p.id === pageId);
  return page && page.kind === 'graph' ? page : undefined;
}

function getRuledPage(notebook: Notebook, pageId: string): RuledPage | undefined {
  const page = notebook.pages.find((p) => p.id === pageId);
  return page && page.kind === 'ruled' ? page : undefined;
}

function getPageDimensionsMm(
  notebook: Notebook,
  panel: PanelId,
  activeGraphPageId: string | null,
  activeRuledPageId: string | null,
): { widthMm: number; heightMm: number; isLargeCanvas: boolean } {
  if (panel === 'graph') {
    const graphPage = resolveActiveGraphPage(notebook, activeGraphPageId);
    if (graphPage) {
      return {
        widthMm: graphPage.config.pageWidthMm ?? A4_WIDTH_MM,
        heightMm: graphPage.config.pageHeightMm ?? A4_HEIGHT_MM,
        isLargeCanvas: graphPage.config.paperPreset === 'large-canvas',
      };
    }
  } else {
    const ruledPage = resolveActiveRuledPage(notebook, activeRuledPageId);
    if (ruledPage) {
      return {
        widthMm: ruledPage.config.pageWidthMm ?? A4_WIDTH_MM,
        heightMm: ruledPage.config.pageHeightMm ?? A4_HEIGHT_MM,
        isLargeCanvas: false,
      };
    }
  }
  return { widthMm: A4_WIDTH_MM, heightMm: A4_HEIGHT_MM, isLargeCanvas: false };
}

function buildPreferencesSnapshot(state: AppState): WorkspacePreferences {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'workspace-primary',
    activeNotebookId: state.notebook.id,
    pxPerMm: state.pxPerMm,
    layout: state.layout,
    dock: state.dock,
    appearance: state.appearance,
    ink: state.inkSettings,
  };
}

function upsertNotebookSummaryInList(
  summaries: ReadonlyArray<NotebookSummary>,
  notebook: Notebook,
): NotebookSummary[] {
  const nextSummary = summarizeNotebook(notebook);
  const filtered = summaries.filter((s) => s.id !== notebook.id);
  return [nextSummary, ...filtered].sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || ''),
  );
}

function persistPrefs(state: AppState): void {
  void saveWorkspacePreferences(buildPreferencesSnapshot(state));
}

function createInitialView(pxPerMm: number): ViewTransform {
  return {
    panX: 16,
    panY: 16,
    zoom: 0.75,
    pxPerMm,
  };
}

const MM_TO_PT = 72 / 25.4;

function findChangedPageIdForHistory(
  prevPages: BookletPage[],
  nextPages: BookletPage[],
): string | null {
  const prevById = new Map<string, BookletPage>();
  for (const p of prevPages) prevById.set(p.id, p);

  // Page added by undo/redo
  for (const np of nextPages) {
    if (!prevById.has(np.id)) return np.id;
  }
  // Page with modified objects, config, or data table
  for (const np of nextPages) {
    const pp = prevById.get(np.id);
    if (!pp) continue;
    if (pp.objects !== np.objects || pp.config !== np.config || (pp.kind === 'graph' && np.kind === 'graph' && pp.dataTable !== np.dataTable)) {
      return np.id;
    }
  }
  return null;
}

export const useAppStore = create<AppState>((set, get) => {
  const defaults = createDefaultWorkspacePreferences();
  const initialNotebook = createDefaultNotebook();

  return {
    notebook: initialNotebook,
    notebookSummaries: [summarizeNotebook(initialNotebook)],
    activeGraphPageId: resolveActiveGraphPage(initialNotebook, null)?.id ?? null,
    activeRuledPageId: resolveActiveRuledPage(initialNotebook, null)?.id ?? null,
    undoStack: [],
    redoStack: [],

    loading: true,
    loadError: null,
    saveError: null,

    pxPerMm: defaults.pxPerMm,
    activePageKind: 'graph',
    activeTool: 'interact',
    spacePanActive: false,
    pointSnapEnabled: true,
    selectedPointId: null,
    rulerVisible: false,
    rulerOrientation: 'horizontal',

    panelSizesPx: {
      graph: { width: 0, height: 0 },
      writing: { width: 0, height: 0 },
    },
    views: {
      graph: createInitialView(defaults.pxPerMm),
      writing: createInitialView(defaults.pxPerMm),
    },
    pageViewsById: {},
    fitZooms: {
      graph: 0.75,
      writing: 0.75,
    },

    layout: defaults.layout,
    dock: defaults.dock,
    appearance: defaults.appearance,
    inkSettings: defaults.ink ?? createDefaultInkSettings(),

    selectionMode: 'click',
    selectedObjectIds: [],
    clipboardObjects: [],
    editingTextId: null,
    shapeSettings: createDefaultShapeSettings(),
    activeMathsTool: 'parallel',
    instruments: createDefaultInstruments(),

    dataDrawerOpen: false,
    dataDrawerTab: 'equations',
    dataDrawerMode: 'docked',
    dataDrawerCollapsed: false,
    dataDrawerFloatingPos: { x: 24, y: 76 },
    selectedTableRowId: null,
    scaleLabPrefillRange: null,

    transformationLab: {
      activePreview: false,
      baseExpression: 'y = x^2',
      angleUnit: 'deg',
      a: 1,
      h: 0,
      k: 0,
    },

    selectedAnalysisEquationId: null,
    showAnalysisMarkersOnGraph: true,
    analysisHiddenItems: {},
    traceState: {
      equationId: null,
      x: null,
      y: null,
      pinned: false,
    },
    gradientToolState: {
      p1: null,
      p2: null,
      snapMode: 'curve-or-grid',
      visible: true,
      equationId: null,
    },
    tangentToolState: {
      equationId: null,
      x: null,
      showTangent: true,
      showNormal: true,
    },

    showIntersectionsOnGraph: true,
    solverOverlay: {
      points: [],
      horizontalTargetY: null,
    },

    referenceDoc: null,
    referenceBytes: null,
    referenceWarning: null,
    referenceError: null,
    referenceUndoStack: [],
    referenceRedoStack: [],
    lastEditDomain: 'booklet',
    pdfTool: 'select',
    pdfShapeType: 'rectangle',
    pdfStrokeColor: (defaults.ink ?? createDefaultInkSettings()).penColor,
    pdfHighlighterColor: (defaults.ink ?? createDefaultInkSettings()).highlighterColor,
    pdfStickyColor: '#FEF08A',
    pdfStrokeWidthPt: Number(
      Math.max(0.8, Math.min(12, (defaults.ink ?? createDefaultInkSettings()).penWidthMm * MM_TO_PT)).toFixed(1),
    ),
    pdfStrokeOpacity: clampInkOpacity((defaults.ink ?? createDefaultInkSettings()).penOpacity),
    pdfFontSizePt: 13,
    pdfSelectedAnnotationIds: [],
    pdfActiveCommentId: null,
    pdfEditingAnnotationId: null,
    referenceExportRequestNonce: 0,

    teaching: createDefaultTeachingState(),

    activeModal: 'none',
    selfTestResult: null,
    openMenuId: null,
    findToolOpen: false,
    activeSolverTab: 'simultaneous',
    notebooksDialogTab: 'notebooks',
    userGuideFocus: 'top',

    contextMenu: null,
    confirmDialog: null,
    pointEditModal: null,
    pageRenameModal: null,
    editingEquationId: null,
    tableClipboardRow: null,
    lastPointerPageMm: {
      graph: null,
      writing: null,
    },
    clipboardMarkerText: null,

    initialize: async () => {
      set({ loading: true, loadError: null });
      try {
        const [loadedPrefs, loadedRef] = await Promise.all([
          loadWorkspacePreferences(),
          loadPrimaryReferenceDocument(),
        ]);
        const rawNotebook = await loadPrimaryNotebook(loadedPrefs.activeNotebookId);
        const loadedNotebook = ensureNotebookHasGraphAndRuledPages(rawNotebook);
        const pagesRepaired = loadedNotebook.pages.length !== rawNotebook.pages.length;
        if (pagesRepaired) {
          void saveNotebook(loadedNotebook);
        }
        const summaries = await listNotebookSummaries();

        const pxPerMm = sanitizeFiniteNumber(loadedPrefs.pxPerMm, DEFAULT_PX_PER_MM, 1, 20);
        const current = get();
        const nextViews = {
          graph: sanitizeViewTransform({ ...current.views.graph, pxPerMm }, pxPerMm),
          writing: sanitizeViewTransform({ ...current.views.writing, pxPerMm }, pxPerMm),
        };

        const activeGraphPageId = resolveActiveGraphPage(loadedNotebook, null)?.id ?? null;
        const activeRuledPageId = resolveActiveRuledPage(loadedNotebook, null)?.id ?? null;

        const resolvedInk = loadedPrefs.ink ?? createDefaultInkSettings();
        const resolvedOpacity = clampInkOpacity(resolvedInk.penOpacity);
        const { layout: sanitizedLayout } = sanitizeWorkspaceLayout(loadedPrefs.layout);
        const resolvedView = resolveActiveWorkspaceView(sanitizedLayout);
        const { layout: nextLayoutWithView } = sanitizeWorkspaceLayout({
          ...sanitizedLayout,
          activeView: resolvedView,
          referenceOpen:
            resolvedView === 'reference' ? true : sanitizedLayout.referenceOpen,
          referenceLayout:
            resolvedView === 'reference'
              ? 'pdf-only'
              : sanitizedLayout.referenceLayout,
        });

        set({
          notebook: loadedNotebook,
          notebookSummaries:
            summaries.length > 0
              ? upsertNotebookSummaryInList(summaries, loadedNotebook)
              : [summarizeNotebook(loadedNotebook)],
          activeGraphPageId,
          activeRuledPageId,
          activePageKind: resolvedView === 'writing' ? 'writing' : 'graph',
          pxPerMm,
          views: nextViews,
          pageViewsById: {},
          layout: nextLayoutWithView,
          dock: loadedPrefs.dock,
          appearance: loadedPrefs.appearance,
          inkSettings: { ...resolvedInk, penOpacity: resolvedOpacity },
          pdfStrokeColor: resolvedInk.penColor,
          pdfHighlighterColor: resolvedInk.highlighterColor,
          pdfStrokeWidthPt: Number(
            Math.max(0.8, Math.min(12, resolvedInk.penWidthMm * MM_TO_PT)).toFixed(1),
          ),
          pdfStrokeOpacity: resolvedOpacity,
          referenceDoc: loadedRef.record,
          referenceBytes: loadedRef.bytes,
          referenceUndoStack: [],
          referenceRedoStack: [],
          undoStack: [],
          redoStack: [],
          loading: false,
          loadError: null,
        });

        if (loadedPrefs.activeNotebookId !== loadedNotebook.id || pagesRepaired) {
          persistPrefs(get());
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to load saved notebook from browser storage.';
        set({
          loading: false,
          loadError: message,
        });
      }
    },

    retryLoad: async () => {
      await get().initialize();
    },

    resetNotebookToDefault: async () => {
      try {
        const fresh = await resetPrimaryNotebook();
        const summaries = await listNotebookSummaries();
        set((state) => {
          const nextState = {
            ...state,
            notebook: fresh,
            notebookSummaries: upsertNotebookSummaryInList(summaries, fresh),
            activeGraphPageId: resolveActiveGraphPage(fresh, null)?.id ?? null,
            activeRuledPageId: resolveActiveRuledPage(fresh, null)?.id ?? null,
            undoStack: [],
            redoStack: [],
            selectedPointId: null,
            selectedObjectIds: [],
            selectedTableRowId: null,
            editingTextId: null,
            selectedAnalysisEquationId: null,
            analysisHiddenItems: {},
            traceState: { equationId: null, x: null, y: null, pinned: false },
            gradientToolState: {
              p1: null,
              p2: null,
              snapMode: 'curve-or-grid' as const,
              visible: true,
              equationId: null,
            },
            tangentToolState: {
              equationId: null,
              x: null,
              showTangent: true,
              showNormal: true,
            },
            solverOverlay: { points: [], horizontalTargetY: null },
            loadError: null,
            saveError: null,
          };
          persistPrefs(nextState);
          return nextState;
        });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Could not reset notebook in browser storage.';
        set({ saveError: message });
      }
    },

    dismissSaveError: () => set({ saveError: null }),

    setActivePageKind: (kind) =>
      set((state) => {
        if (
          state.activePageKind === kind &&
          state.layout.activePanel === kind &&
          state.lastEditDomain === 'booklet'
        ) {
          return state;
        }
        return {
          activePageKind: kind,
          lastEditDomain: 'booklet',
          layout: {
            ...state.layout,
            activePanel: kind,
          },
        };
      }),
    setActiveTool: (tool) =>
      set((state) => {
        const nextResolvedId = resolveActiveDockToolId({
          activeTool: tool,
          selectionMode: state.selectionMode,
          penStyle: state.inkSettings.penStyle,
          eraserMode: state.inkSettings.eraserMode,
          shapeType: state.shapeSettings.shapeType,
          activeMathsTool: state.activeMathsTool,
          tangentShowTangent: state.tangentToolState.showTangent,
          tangentShowNormal: state.tangentToolState.showNormal,
        });
        const entry = findDockToolById(nextResolvedId);
        let nextDock = state.dock;
        if (entry && state.dock.lastUsedByGroup[entry.group] !== entry.id) {
          nextDock = {
            ...state.dock,
            lastUsedByGroup: {
              ...state.dock.lastUsedByGroup,
              [entry.group]: entry.id,
            },
          };
          persistPrefs({ ...state, dock: nextDock });
        }
        return {
          activeTool: tool,
          editingTextId: tool === 'interact' ? state.editingTextId : null,
          dock: nextDock,
        };
      }),
    setSpacePanActive: (active) => set({ spacePanActive: active }),
    setPointSnapEnabled: (enabled) => set({ pointSnapEnabled: enabled }),
    setSelectedPointId: (pointId) => {
      if (!pointId) {
        set({ selectedPointId: null, selectedTableRowId: null });
        return;
      }
      const state = get();
      const gp = resolveActiveGraphPage(state.notebook, state.activeGraphPageId);
      const pt = gp
        ? gp.objects.find(
            (o): o is PlottedPointObject => o.id === pointId && o.kind === 'point',
          )
        : undefined;
      set({
        selectedPointId: pointId,
        selectedTableRowId: pt?.tableRowId ?? null,
      });
    },
    setRulerVisible: (visible) => set({ rulerVisible: visible }),
    toggleRulerVisible: () => set((s) => ({ rulerVisible: !s.rulerVisible })),
    setRulerOrientation: (orientation) => set({ rulerOrientation: orientation }),

    setActiveModal: (panel) => {
      if (panel === 'self-test') {
        const result = runSelfTests();
        set({ activeModal: panel, selfTestResult: result, openMenuId: null });
        return;
      }
      if (panel === 'notebooks') {
        void get().refreshNotebookSummaries();
      }
      set({ activeModal: panel, openMenuId: null });
    },

    openUserGuide: (focus = 'top') =>
      set({
        userGuideFocus: focus,
        activeModal: 'user-guide',
        openMenuId: null,
      }),

    setOpenMenuId: (menuId) =>
      set((s) => ({ openMenuId: menuId, contextMenu: menuId ? null : s.contextMenu })),
    setFindToolOpen: (open) => set({ findToolOpen: open, openMenuId: null, contextMenu: null }),
    setActiveSolverTab: (tab) => set({ activeSolverTab: tab }),
    setNotebooksDialogTab: (tab) => set({ notebooksDialogTab: tab }),

    activateDockTool: (toolId) => {
      const entry = findDockToolById(toolId);
      if (!entry) return;
      const state = get();

      // Always record as last-used tool in its group and persist across reloads
      if (state.dock.lastUsedByGroup[entry.group] !== entry.id) {
        const nextDock: DockConfig = {
          ...state.dock,
          lastUsedByGroup: {
            ...state.dock.lastUsedByGroup,
            [entry.group]: entry.id,
          },
        };
        set({ dock: nextDock, openMenuId: null });
        persistPrefs({ ...state, dock: nextDock });
      } else if (state.openMenuId !== null) {
        set({ openMenuId: null });
      }

      switch (entry.id) {
        case 'select-click':
          state.setSelectionMode('click');
          state.setActiveTool('interact');
          return;
        case 'select-rectangle':
          state.setSelectionMode('rectangle');
          state.setActiveTool('interact');
          return;
        case 'select-lasso':
          state.setSelectionMode('lasso');
          state.setActiveTool('interact');
          return;
        case 'select-hand':
          state.setActiveTool('hand');
          return;

        case 'write-fountain':
          state.updateInkSettings({ penStyle: 'fountain' });
          state.setActiveTool('pen');
          return;
        case 'write-ballpoint':
          state.updateInkSettings({ penStyle: 'ballpoint' });
          state.setActiveTool('pen');
          return;
        case 'write-highlighter':
          state.setActiveTool('highlighter');
          return;

        case 'shape-line':
          state.updateShapeSettings({ shapeType: 'line' });
          state.setActiveTool('line');
          return;
        case 'shape-arrow':
        case 'shape-double-arrow':
        case 'shape-polyline':
        case 'shape-curve':
        case 'shape-polygon':
        case 'shape-rectangle':
        case 'shape-triangle':
        case 'shape-circle':
        case 'shape-ellipse':
        case 'shape-arc': {
          const shapeType = entry.id.slice('shape-'.length) as ShapeKind;
          state.updateShapeSettings({ shapeType });
          state.setActiveTool('shape');
          return;
        }
        case 'shape-text':
          state.setActiveTool('text');
          return;

        case 'erase-stroke':
        case 'erase-point':
        case 'erase-object':
        case 'erase-rectangle':
        case 'erase-lasso': {
          const eraserMode = entry.id.slice('erase-'.length) as EraserMode;
          state.updateInkSettings({ eraserMode });
          state.setActiveTool('eraser');
          return;
        }

        case 'inst-ruler':
          state.toggleInstrument('ruler');
          return;
        case 'inst-cm-ruler':
          state.toggleRulerVisible();
          return;
        case 'inst-protractor':
          state.toggleInstrument('protractor');
          return;
        case 'inst-compass':
          state.toggleInstrument('compass');
          return;

        case 'graph-rule-x-axis':
        case 'graph-rule-y-axis':
        case 'graph-parallel':
        case 'graph-perpendicular':
        case 'graph-projection':
        case 'graph-coordinate-label':
        case 'graph-intercept-mark':
        case 'graph-angle-mark': {
          const mathsTool = entry.id.slice('graph-'.length) as MathsToolKind;
          state.setActiveMathsTool(mathsTool);
          state.setActiveTool('maths-tool');
          return;
        }
        case 'graph-point':
          state.setActiveTool('point');
          return;
        case 'graph-gradient':
          state.setActiveTool('gradient');
          return;
        case 'graph-tangent':
          state.setTangentToolState({ showTangent: true, showNormal: false });
          state.setActiveTool('tangent');
          return;
        case 'graph-normal':
          state.setTangentToolState({ showTangent: false, showNormal: true });
          state.setActiveTool('tangent');
          return;
        case 'graph-trace':
          state.setActiveTool('trace');
          return;
      }
    },

    togglePinnedTool: (toolId) => {
      const entry = findDockToolById(toolId);
      if (!entry) return;
      set((state) => {
        const current = normalizePinnedTools(state.dock.pinnedTools);
        const exists = current.includes(entry.id);
        let nextPinned: string[];
        if (exists) {
          nextPinned = current.filter((id) => id !== entry.id);
        } else if (current.length >= MAX_PINNED_TOOLS) {
          return state;
        } else {
          nextPinned = [...current, entry.id];
        }
        const nextDock: DockConfig = {
          ...state.dock,
          pinnedTools: nextPinned,
        };
        persistPrefs({ ...state, dock: nextDock });
        return { dock: nextDock };
      });
    },

    setCalibratedPxPerMm: (nextPxPerMm) => {
      if (!Number.isFinite(nextPxPerMm) || nextPxPerMm <= 0) return;
      set((state) => {
        const nextViews = {
          graph: { ...state.views.graph, pxPerMm: nextPxPerMm },
          writing: { ...state.views.writing, pxPerMm: nextPxPerMm },
        };
        const graphDims = getPageDimensionsMm(
          state.notebook,
          'graph',
          state.activeGraphPageId,
          state.activeRuledPageId,
        );
        const writingDims = getPageDimensionsMm(
          state.notebook,
          'writing',
          state.activeGraphPageId,
          state.activeRuledPageId,
        );
        const gSize = state.panelSizesPx.graph;
        const wSize = state.panelSizesPx.writing;

        const nextFitZooms = {
          graph:
            gSize.width > 0 && gSize.height > 0
              ? computeFitPageView(
                  gSize.width,
                  gSize.height,
                  graphDims.widthMm,
                  graphDims.heightMm,
                  nextPxPerMm,
                  20,
                ).zoom
              : state.fitZooms.graph,
          writing:
            wSize.width > 0 && wSize.height > 0
              ? computeFitPageView(
                  wSize.width,
                  wSize.height,
                  writingDims.widthMm,
                  writingDims.heightMm,
                  nextPxPerMm,
                  20,
                ).zoom
              : state.fitZooms.writing,
        };

        const nextState = {
          ...state,
          pxPerMm: nextPxPerMm,
          views: nextViews,
          fitZooms: nextFitZooms,
        };
        persistPrefs(nextState);
        return {
          pxPerMm: nextPxPerMm,
          views: nextViews,
          fitZooms: nextFitZooms,
        };
      });
    },

    setViewMode: (mode) => {
      const preset: WorkspaceLayoutPresetId =
        mode === 'writing-only'
          ? 'writing-only'
          : mode === 'graph-only'
            ? 'graph-only'
            : mode === 'graph-and-solver'
              ? 'graph-solver'
              : 'graph-writing';
      get().setLayoutPreset(preset);
    },

    setActiveWorkspaceView: (view) => {
      const preset: WorkspaceLayoutPresetId =
        view === 'graph'
          ? 'graph-only'
          : view === 'writing'
            ? 'writing-only'
            : view === 'reference'
              ? 'reference-only'
              : 'graph-writing';
      get().setLayoutPreset(preset);
    },

    setLayoutPreset: (preset) => {
      set((state) => {
        const placement: ReferencePlacement = state.layout.referencePlacement ?? 'left';
        const isRefVertical = placement === 'above' || placement === 'below';
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          layoutVersion: 3,
          layoutPreset: preset,
          maximizedPanel: null,
          activeView:
            preset === 'graph-only'
              ? 'graph'
              : preset === 'writing-only'
                ? 'writing'
                : preset === 'reference-only'
                  ? 'reference'
                  : 'split',
          viewMode:
            preset === 'graph-only'
              ? 'graph-only'
              : preset === 'writing-only'
                ? 'writing-only'
                : preset === 'graph-solver'
                  ? 'graph-and-solver'
                  : 'split',
          hiddenPanels:
            preset === 'graph-only'
              ? { graph: false, writing: true }
              : preset === 'writing-only'
                ? { graph: true, writing: false }
                : { graph: false, writing: false },
          referenceOpen:
            preset === 'reference-only' ||
            preset === 'reference-writing' ||
            preset === 'reference-graph',
          referenceLayout:
            preset === 'reference-only'
              ? 'pdf-only'
              : preset === 'reference-writing' || preset === 'reference-graph'
                ? isRefVertical
                  ? 'pdf-above'
                  : 'pdf-left'
                : state.layout.referenceLayout === 'pdf-only'
                  ? 'pdf-left'
                  : state.layout.referenceLayout ?? 'pdf-left',
          referenceBookletFocus:
            preset === 'reference-writing'
              ? 'writing'
              : preset === 'reference-graph'
                ? 'graph'
                : state.layout.referenceBookletFocus ?? 'graph',
          mobileActiveTab:
            preset === 'reference-only'
              ? 'reference'
              : preset === 'writing-only'
                ? 'writing'
                : preset === 'reference-writing'
                  ? state.layout.mobileActiveTab === 'reference'
                    ? 'reference'
                    : 'writing'
                  : preset === 'reference-graph'
                    ? state.layout.mobileActiveTab === 'reference'
                      ? 'reference'
                      : 'graph'
                    : preset === 'graph-solver'
                      ? state.layout.mobileActiveTab === 'solver'
                        ? 'solver'
                        : 'graph'
                      : state.layout.mobileActiveTab === 'writing'
                        ? 'writing'
                        : 'graph',
        };
        const nextActivePanel = resolveActivePanel(
          nextLayout,
          preset === 'writing-only' || preset === 'reference-writing'
            ? 'writing'
            : 'graph',
        );
        nextLayout.activePanel = nextActivePanel;
        persistPrefs({ ...state, layout: nextLayout });
        return {
          layout: nextLayout,
          activePageKind:
            nextActivePanel === 'writing'
              ? 'writing'
              : nextActivePanel === 'graph' || nextActivePanel === 'solver'
                ? 'graph'
                : state.activePageKind,
          lastEditDomain: nextActivePanel === 'reference' ? 'reference' : 'booklet',
        };
      });
    },

    setActivePanel: (panel) => {
      set((state) => {
        const nextPageKind: PanelId =
          panel === 'writing' ? 'writing' : panel === 'graph' ? 'graph' : state.activePageKind;
        const nextDomain: 'booklet' | 'reference' =
          panel === 'reference' ? 'reference' : 'booklet';
        if (
          state.layout.activePanel === panel &&
          state.activePageKind === nextPageKind &&
          state.lastEditDomain === nextDomain
        ) {
          return state;
        }
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          activePanel: panel,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return {
          layout: nextLayout,
          activePageKind: nextPageKind,
          lastEditDomain: nextDomain,
        };
      });
    },

    setReferencePlacement: (placement) => {
      set((state) => {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          referencePlacement: placement,
          splitOrderSwapped: false,
          maximizedPanel: null,
          referenceLayout:
            placement === 'above' || placement === 'below' ? 'pdf-above' : 'pdf-left',
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    swapSplitSides: () => {
      set((state) => {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          splitOrderSwapped: !state.layout.splitOrderSwapped,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    toggleMaximizedPanel: (panel) => {
      set((state) => {
        const currentPreset = resolveLayoutPreset(state.layout);
        if (
          currentPreset === 'graph-only' ||
          currentPreset === 'writing-only' ||
          currentPreset === 'reference-only'
        ) {
          return state;
        }
        const nextMax = state.layout.maximizedPanel === panel ? null : panel;
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          maximizedPanel: nextMax,
          activePanel: panel,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    resetActiveSplitRatio: () => {
      set((state) => {
        const preset = resolveLayoutPreset(state.layout);
        const isRefSplit = preset === 'reference-writing' || preset === 'reference-graph';
        const nextLayout: WorkspaceLayoutConfig = isRefSplit
          ? { ...state.layout, referenceSplitPct: 50 }
          : { ...state.layout, splitSizes: { graph: 50, writing: 50 } };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    setFocusMode: (enabled) => {
      set((state) => {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          focusMode: enabled,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    toggleFocusMode: () => {
      const current = Boolean(get().layout.focusMode);
      get().setFocusMode(!current);
    },

    updateViewPanelPrefs: (view, patch) => {
      set((state) => {
        const current = getViewPanelPrefs(state.layout, view);
        const updated: ViewPanelPrefs = {
          ...current,
          ...patch,
          sidePanelWidthPx:
            typeof patch.sidePanelWidthPx === 'number' && Number.isFinite(patch.sidePanelWidthPx)
              ? Math.max(220, Math.min(440, Math.round(patch.sidePanelWidthPx)))
              : current.sidePanelWidthPx,
        };
        const nextPrefsByView: Partial<Record<ActiveWorkspaceView, ViewPanelPrefs>> = {
          ...createDefaultViewPanelPrefs(),
          ...(state.layout.panelPrefsByView ?? {}),
          [view]: updated,
        };
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          panelPrefsByView: nextPrefsByView,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    setReferenceScrollMode: (mode) => {
      set((state) => {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          referenceScrollMode: mode,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    updateReferenceToolbarPrefs: (patch) => {
      set((state) => {
        const current = getReferenceToolbarPrefs(state.layout);
        const merged = sanitizeReferenceToolbarPrefs({
          ...current,
          ...patch,
          lastToolByGroup: patch.lastToolByGroup
            ? { ...current.lastToolByGroup, ...patch.lastToolByGroup }
            : current.lastToolByGroup,
          recentColors: patch.recentColors ?? current.recentColors,
        });
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          referenceToolbar: merged,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    toggleReferenceToolbarBars: () => {
      set((state) => {
        const current = getReferenceToolbarPrefs(state.layout);
        const nextToolbar = toggleReferenceToolbarBarsState(current);
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          referenceToolbar: nextToolbar,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    addReferenceRecentColor: (hex) => {
      set((state) => {
        const current = getReferenceToolbarPrefs(state.layout);
        const nextColors = recordRecentColor(current.recentColors, hex, 6);
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          referenceToolbar: { ...current, recentColors: nextColors },
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    setSplitSizes: (graphPct, writingPct) => {
      set((state) => {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          splitSizes: sanitizeSplitSizes({ graph: graphPct, writing: writingPct }),
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    setPanelHidden: (panel, hidden) => {
      set((state) => {
        const hiddenPanels = {
          ...state.layout.hiddenPanels,
          [panel]: hidden,
        };
        // Never allow both main panels to end up hidden simultaneously
        if (hiddenPanels.graph && hiddenPanels.writing) {
          const other: PanelId = panel === 'graph' ? 'writing' : 'graph';
          hiddenPanels[other] = false;
        }
        let viewMode: ViewMode =
          state.layout.viewMode === 'graph-and-solver' ? 'graph-and-solver' : 'split';
        if (!hiddenPanels.graph && hiddenPanels.writing) {
          viewMode = 'graph-only';
        } else if (hiddenPanels.graph && !hiddenPanels.writing) {
          viewMode = 'writing-only';
        }
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          hiddenPanels,
          viewMode,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    setMobileActiveTab: (tab) => {
      set((state) => {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          mobileActiveTab: tab,
          activePanel: tab,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return {
          layout: nextLayout,
          activePageKind: tab === 'writing' ? 'writing' : tab === 'graph' ? 'graph' : state.activePageKind,
          lastEditDomain: tab === 'reference' ? 'reference' : 'booklet',
        };
      });
    },

    resetWorkspaceLayout: () => {
      set((state) => {
        const nextLayout = createDefaultWorkspaceLayout();
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout, activePageKind: 'graph', lastEditDomain: 'booklet' };
      });
    },

    setReferenceOpen: (open) => {
      if (!open) {
        get().setLayoutPreset('graph-writing');
        return;
      }
      const focus = get().layout.referenceBookletFocus === 'writing' ? 'writing' : 'graph';
      const layoutMode = get().layout.referenceLayout;
      if (layoutMode === 'pdf-only' || layoutMode === 'pdf-annotate') {
        get().setLayoutPreset('reference-only');
      } else {
        get().setLayoutPreset(focus === 'writing' ? 'reference-writing' : 'reference-graph');
      }
    },

    setReferenceLayout: (layoutMode) => {
      const state = get();
      if (layoutMode === 'pdf-only' || layoutMode === 'pdf-annotate') {
        set((prev) => {
          const nextLayout: WorkspaceLayoutConfig = {
            ...prev.layout,
            layoutPreset: 'reference-only',
            activeView: 'reference',
            activePanel: 'reference',
            referenceOpen: true,
            referenceLayout: layoutMode,
            maximizedPanel: null,
          };
          persistPrefs({ ...prev, layout: nextLayout });
          return { layout: nextLayout, lastEditDomain: 'reference' };
        });
        return;
      }
      const placement: ReferencePlacement = layoutMode === 'pdf-above' ? 'above' : 'left';
      const focus = state.layout.referenceBookletFocus === 'writing' ? 'writing' : 'graph';
      set((prev) => {
        const nextPreset: WorkspaceLayoutPresetId =
          focus === 'writing' ? 'reference-writing' : 'reference-graph';
        const nextLayout: WorkspaceLayoutConfig = {
          ...prev.layout,
          layoutPreset: nextPreset,
          activeView: 'split',
          referenceOpen: true,
          referenceLayout: layoutMode,
          referencePlacement: placement,
          splitOrderSwapped: false,
          maximizedPanel: null,
        };
        const activePanel = resolveActivePanel(nextLayout, focus);
        nextLayout.activePanel = activePanel;
        persistPrefs({ ...prev, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    setReferenceBookletFocus: (focus) => {
      get().setLayoutPreset(focus === 'writing' ? 'reference-writing' : 'reference-graph');
    },

    setReferenceSplitPct: (pct) => {
      set((state) => {
        const clamped = Math.round(sanitizeFiniteNumber(pct, 48, 20, 80) * 10) / 10;
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          referenceSplitPct: clamped,
        };
        persistPrefs({ ...state, layout: nextLayout });
        return { layout: nextLayout };
      });
    },

    registerPanelViewportSize: (panel, width, height) => {
      const safeSize = sanitizePanelSize(width, height);
      if (!safeSize) return;
      const safeW = safeSize.width;
      const safeH = safeSize.height;
      const state = get();
      const prevSize = state.panelSizesPx[panel];
      const dims = getPageDimensionsMm(
        state.notebook,
        panel,
        state.activeGraphPageId,
        state.activeRuledPageId,
      );
      const safePxPerMm = sanitizeFiniteNumber(state.pxPerMm, DEFAULT_PX_PER_MM, 1, 20);
      const fitView = sanitizeViewTransform(
        computeFitPageView(
          safeW,
          safeH,
          dims.widthMm,
          dims.heightMm,
          safePxPerMm,
          panel === 'writing' ? WRITING_FIT_MARGIN_PX : 20,
        ),
        safePxPerMm,
      );

      const wasUninitialized = prevSize.width <= 0 || prevSize.height <= 0;
      const prevFitZoom = sanitizeFiniteNumber(state.fitZooms[panel], fitView.zoom, 0.25, 8);
      const currentView = sanitizeViewTransform(state.views[panel], safePxPerMm);
      const wasAtFit = Math.abs(currentView.zoom - prevFitZoom) < 0.025;

      let initialOrUpdatedView = currentView;
      if (panel === 'writing') {
        const writingMode = resolveWritingFitMode(state.layout);
        if (writingMode === 'fit-width') {
          initialOrUpdatedView = sanitizeViewTransform(
            computeFitWidthView(
              safeW,
              safeH,
              dims.widthMm,
              dims.heightMm,
              safePxPerMm,
              WRITING_FIT_MARGIN_PX,
              wasUninitialized ? null : currentView,
            ),
            safePxPerMm,
          );
        } else if (writingMode === 'fit-page') {
          initialOrUpdatedView = fitView;
        } else if (wasUninitialized) {
          initialOrUpdatedView = sanitizeViewTransform(
            computeFitWidthView(
              safeW,
              safeH,
              dims.widthMm,
              dims.heightMm,
              safePxPerMm,
              WRITING_FIT_MARGIN_PX,
              null,
            ),
            safePxPerMm,
          );
        }
      } else if (wasUninitialized) {
        if (dims.isLargeCanvas) {
          // For large scrolling canvas, start at 100% zoom centred on the grid origin
          const graphPage = resolveActiveGraphPage(state.notebook, state.activeGraphPageId);
          const ox = graphPage
            ? graphPage.config.gridOffsetXmm + graphPage.config.originMm.x
            : dims.widthMm / 2;
          const oy = graphPage
            ? graphPage.config.gridOffsetYmm + graphPage.config.originMm.y
            : dims.heightMm / 2;
          initialOrUpdatedView = sanitizeViewTransform(
            {
              panX: Math.round(safeW / 2 - ox * safePxPerMm),
              panY: Math.round(safeH / 2 - oy * safePxPerMm),
              zoom: 1,
              pxPerMm: safePxPerMm,
            },
            safePxPerMm,
          );
        } else {
          initialOrUpdatedView = fitView;
        }
      } else if (wasAtFit && !dims.isLargeCanvas) {
        initialOrUpdatedView = fitView;
      }

      const sizeUnchanged =
        Math.abs(prevSize.width - safeW) < 0.01 &&
        Math.abs(prevSize.height - safeH) < 0.01;
      if (
        sizeUnchanged &&
        Math.abs(fitView.zoom - prevFitZoom) < 1e-6 &&
        initialOrUpdatedView === currentView
      ) {
        return;
      }

      set({
        panelSizesPx: {
          ...state.panelSizesPx,
          [panel]: { width: safeW, height: safeH },
        },
        fitZooms: {
          ...state.fitZooms,
          [panel]: fitView.zoom,
        },
        views: {
          ...state.views,
          [panel]: initialOrUpdatedView,
        },
      });
    },

    setPanelView: (panel, view) => {
      set((state) => ({
        views: {
          ...state.views,
          [panel]: sanitizeViewTransform(view, state.pxPerMm),
        },
      }));
    },

    panPanelBy: (panel, deltaX, deltaY) => {
      if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return;
      set((state) => {
        const current = sanitizeViewTransform(state.views[panel], state.pxPerMm);
        return {
          views: {
            ...state.views,
            [panel]: sanitizeViewTransform(
              {
                ...current,
                panX: current.panX + deltaX,
                panY: current.panY + deltaY,
              },
              state.pxPerMm,
            ),
          },
        };
      });
    },

    zoomPanelAtPoint: (panel, nextZoom, anchor) => {
      set((state) => {
        const current = state.views[panel];
        const nextView = zoomViewAtScreenPoint(current, nextZoom, anchor);
        if (panel === 'writing' && resolveWritingFitMode(state.layout) !== 'manual') {
          const nextLayout: WorkspaceLayoutConfig = {
            ...state.layout,
            writingFitMode: 'manual',
          };
          persistPrefs({ ...state, layout: nextLayout });
          return {
            layout: nextLayout,
            views: {
              ...state.views,
              [panel]: nextView,
            },
          };
        }
        return {
          views: {
            ...state.views,
            [panel]: nextView,
          },
        };
      });
    },

    zoomPanelByFactor: (panel, factor, anchor) => {
      const state = get();
      const size = state.panelSizesPx[panel];
      const current = state.views[panel];
      const targetAnchor: ScreenPoint = anchor ?? {
        xPx: size.width > 0 ? size.width / 2 : 200,
        yPx: size.height > 0 ? size.height / 2 : 200,
      };
      const nextZoom = clampZoom(current.zoom * factor);
      const nextView = zoomViewAtScreenPoint(current, nextZoom, targetAnchor);
      if (panel === 'writing' && resolveWritingFitMode(state.layout) !== 'manual') {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          writingFitMode: 'manual',
        };
        persistPrefs({ ...state, layout: nextLayout });
        set({
          layout: nextLayout,
          views: {
            ...state.views,
            [panel]: nextView,
          },
        });
        return;
      }
      set({
        views: {
          ...state.views,
          [panel]: nextView,
        },
      });
    },

    fitPanelPage: (panel) => {
      const state = get();
      const size = state.panelSizesPx[panel];
      const isWriting = panel === 'writing';
      const nextLayout: WorkspaceLayoutConfig | null =
        isWriting && resolveWritingFitMode(state.layout) !== 'fit-page'
          ? { ...state.layout, writingFitMode: 'fit-page' }
          : null;
      if (nextLayout) {
        persistPrefs({ ...state, layout: nextLayout });
      }
      if (size.width <= 0 || size.height <= 0) {
        if (nextLayout) set({ layout: nextLayout });
        return;
      }
      const dims = getPageDimensionsMm(
        state.notebook,
        panel,
        state.activeGraphPageId,
        state.activeRuledPageId,
      );
      const fit = computeFitPageView(
        size.width,
        size.height,
        dims.widthMm,
        dims.heightMm,
        state.pxPerMm,
        isWriting ? WRITING_FIT_MARGIN_PX : 20,
      );
      set({
        ...(nextLayout ? { layout: nextLayout } : {}),
        fitZooms: { ...state.fitZooms, [panel]: fit.zoom },
        views: { ...state.views, [panel]: fit },
      });
    },

    fitWritingWidth: (options) => {
      const state = get();
      const size = state.panelSizesPx.writing;
      const nextLayout: WorkspaceLayoutConfig | null =
        resolveWritingFitMode(state.layout) !== 'fit-width'
          ? { ...state.layout, writingFitMode: 'fit-width' }
          : null;
      if (nextLayout) {
        persistPrefs({ ...state, layout: nextLayout });
      }
      if (size.width <= 0 || size.height <= 0) {
        if (nextLayout) set({ layout: nextLayout });
        return;
      }
      const dims = getPageDimensionsMm(
        state.notebook,
        'writing',
        state.activeGraphPageId,
        state.activeRuledPageId,
      );
      const safePxPerMm = sanitizeFiniteNumber(state.pxPerMm, DEFAULT_PX_PER_MM, 1, 20);
      const prevView =
        options?.preserveScroll === false
          ? null
          : sanitizeViewTransform(state.views.writing, safePxPerMm);
      const fit = sanitizeViewTransform(
        computeFitWidthView(
          size.width,
          size.height,
          dims.widthMm,
          dims.heightMm,
          safePxPerMm,
          WRITING_FIT_MARGIN_PX,
          prevView,
        ),
        safePxPerMm,
      );
      set({
        ...(nextLayout ? { layout: nextLayout } : {}),
        views: { ...state.views, writing: fit },
      });
    },

    setWritingFitMode: (mode) => {
      const state = get();
      if (mode === 'fit-width') {
        get().fitWritingWidth({ preserveScroll: true });
        return;
      }
      if (mode === 'fit-page') {
        get().fitPanelPage('writing');
        return;
      }
      if (resolveWritingFitMode(state.layout) !== 'manual') {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          writingFitMode: 'manual',
        };
        persistPrefs({ ...state, layout: nextLayout });
        set({ layout: nextLayout });
      }
    },

    applyWritingFitMode: (options) => {
      const state = get();
      const mode = resolveWritingFitMode(state.layout);
      if (mode === 'fit-width') {
        get().fitWritingWidth({ preserveScroll: options?.preserveScroll ?? false });
      } else if (mode === 'fit-page') {
        get().fitPanelPage('writing');
      }
    },

    fitGraphGrid: () => {
      const state = get();
      const size = state.panelSizesPx.graph;
      const graphPage = resolveActiveGraphPage(state.notebook, state.activeGraphPageId);
      if (size.width <= 0 || size.height <= 0 || !graphPage) {
        return;
      }
      const { gridOffsetXmm, gridOffsetYmm, gridWidthMm, gridHeightMm } = graphPage.config;
      const fit = computeFitBoxView(
        size.width,
        size.height,
        gridOffsetXmm,
        gridOffsetYmm,
        gridWidthMm,
        gridHeightMm,
        state.pxPerMm,
        16,
      );
      set({
        views: { ...state.views, graph: fit },
      });
    },

    resetPanelView: (panel) => {
      if (panel === 'writing') {
        get().fitWritingWidth({ preserveScroll: false });
        return;
      }
      const state = get();
      const size = state.panelSizesPx[panel];
      const dims = getPageDimensionsMm(
        state.notebook,
        panel,
        state.activeGraphPageId,
        state.activeRuledPageId,
      );
      const view =
        size.width > 0 && size.height > 0
          ? computeFitBoxView(
              size.width,
              size.height,
              0,
              0,
              dims.widthMm,
              dims.heightMm,
              state.pxPerMm,
              20,
            )
          : createInitialView(state.pxPerMm);

      if (size.width > 0 && size.height > 0) {
        const zoom100 = 1;
        const scale = state.pxPerMm * zoom100;
        const centered100: ViewTransform = {
          panX: Math.round((size.width - dims.widthMm * scale) / 2),
          panY: Math.max(16, Math.round((size.height - dims.heightMm * scale) / 2)),
          zoom: zoom100,
          pxPerMm: state.pxPerMm,
        };
        set({
          views: { ...state.views, [panel]: centered100 },
        });
        return;
      }

      set({
        views: { ...state.views, [panel]: view },
      });
    },

    setDockPosition: (position) => {
      set((state) => {
        const orientation: DockOrientation =
          position === 'top' || position === 'bottom'
            ? 'horizontal'
            : position === 'left' || position === 'right'
              ? 'vertical'
              : state.dock.orientation;
        const nextDock: DockConfig = {
          ...state.dock,
          position,
          orientation,
        };
        persistPrefs({ ...state, dock: nextDock });
        return { dock: nextDock };
      });
    },

    setDockOrientation: (orientation) => {
      set((state) => {
        const nextDock: DockConfig = { ...state.dock, orientation };
        persistPrefs({ ...state, dock: nextDock });
        return { dock: nextDock };
      });
    },

    setDockDensity: (density) => {
      set((state) => {
        const nextDock: DockConfig = { ...state.dock, density };
        persistPrefs({ ...state, dock: nextDock });
        return { dock: nextDock };
      });
    },

    setDockCollapsed: (collapsed) => {
      set((state) => {
        const nextDock: DockConfig = { ...state.dock, collapsed };
        persistPrefs({ ...state, dock: nextDock });
        return { dock: nextDock };
      });
    },

    setDockFloatingPos: (pos) => {
      set((state) => {
        if (state.dock.floatingPos.x === pos.x && state.dock.floatingPos.y === pos.y) {
          return state;
        }
        const nextDock: DockConfig = { ...state.dock, floatingPos: pos };
        persistPrefs({ ...state, dock: nextDock });
        return { dock: nextDock };
      });
    },

    toggleDockGroupHidden: (group) => {
      set((state) => {
        const exists = state.dock.hiddenGroups.includes(group);
        const hiddenGroups = exists
          ? state.dock.hiddenGroups.filter((g) => g !== group)
          : [...state.dock.hiddenGroups, group];
        const nextDock: DockConfig = { ...state.dock, hiddenGroups };
        persistPrefs({ ...state, dock: nextDock });
        return { dock: nextDock };
      });
    },

    resetDockPosition: () => {
      set((state) => {
        const defaults = createDefaultDockConfig();
        const nextDock: DockConfig = {
          ...defaults,
          pinnedTools: state.dock.pinnedTools,
          lastUsedByGroup: state.dock.lastUsedByGroup,
        };
        persistPrefs({ ...state, dock: nextDock });
        return { dock: nextDock };
      });
    },

    setThemeId: (themeId) => {
      set((state) => {
        const nextAppearance: AppearanceSettings = {
          ...state.appearance,
          themeId,
        };
        const preset = THEME_PRESETS[themeId];
        // Also update the active graph page's grid colours if they match a preset or user switches theme
        const updatedNotebook: Notebook = {
          ...state.notebook,
          pages: state.notebook.pages.map((p) => {
            if (p.kind !== 'graph') return p;
            return {
              ...p,
              config: {
                ...p.config,
                gridSettings: {
                  minor: {
                    ...p.config.gridSettings.minor,
                    color: nextAppearance.overrides.minorGrid ?? preset.minorGrid,
                  },
                  middle: {
                    ...p.config.gridSettings.middle,
                    color: nextAppearance.overrides.middleGrid ?? preset.middleGrid,
                  },
                  major: {
                    ...p.config.gridSettings.major,
                    color: nextAppearance.overrides.majorGrid ?? preset.majorGrid,
                  },
                },
              },
            };
          }),
        };
        persistPrefs({ ...state, appearance: nextAppearance });
        void saveNotebook(updatedNotebook);
        return { appearance: nextAppearance, notebook: updatedNotebook };
      });
    },

    setFontSizePx: (sizePx) => {
      set((state) => {
        const clamped = Math.max(13, Math.min(22, Math.round(sizePx)));
        const nextAppearance: AppearanceSettings = {
          ...state.appearance,
          fontSizePx: clamped,
        };
        persistPrefs({ ...state, appearance: nextAppearance });
        return { appearance: nextAppearance };
      });
    },

    setAppearanceOverride: (key, color) => {
      set((state) => {
        const nextAppearance: AppearanceSettings = {
          ...state.appearance,
          overrides: {
            ...state.appearance.overrides,
            [key]: color,
          },
        };
        const palette = resolveThemePalette(nextAppearance);

        let nextNotebook = state.notebook;
        if (key === 'minorGrid' || key === 'middleGrid' || key === 'majorGrid') {
          nextNotebook = {
            ...state.notebook,
            pages: state.notebook.pages.map((p) => {
              if (p.kind !== 'graph') return p;
              return {
                ...p,
                config: {
                  ...p.config,
                  gridSettings: {
                    minor: { ...p.config.gridSettings.minor, color: palette.minorGrid },
                    middle: { ...p.config.gridSettings.middle, color: palette.middleGrid },
                    major: { ...p.config.gridSettings.major, color: palette.majorGrid },
                  },
                },
              };
            }),
          };
          void saveNotebook(nextNotebook);
        }

        persistPrefs({ ...state, appearance: nextAppearance });
        return { appearance: nextAppearance, notebook: nextNotebook };
      });
    },

    resetAppearance: () => {
      set((state) => {
        const nextAppearance = createDefaultAppearance();
        const preset = THEME_PRESETS.classic;
        const nextNotebook: Notebook = {
          ...state.notebook,
          pages: state.notebook.pages.map((p) => {
            if (p.kind !== 'graph') return p;
            return {
              ...p,
              config: {
                ...p.config,
                gridSettings: {
                  minor: { ...p.config.gridSettings.minor, color: preset.minorGrid },
                  middle: { ...p.config.gridSettings.middle, color: preset.middleGrid },
                  major: { ...p.config.gridSettings.major, color: preset.majorGrid },
                },
              },
            };
          }),
        };
        persistPrefs({ ...state, appearance: nextAppearance });
        void saveNotebook(nextNotebook);
        return { appearance: nextAppearance, notebook: nextNotebook };
      });
    },

    executeNotebookCommand: (command) => {
      const state = get();
      const stamped: NotebookCommand = {
        ...command,
        notebookId: command.notebookId ?? state.notebook.id,
      };
      if (stamped.notebookId !== state.notebook.id) {
        return;
      }
      const nextHistory = applyCommand(
        {
          notebook: state.notebook,
          undoStack: state.undoStack,
          redoStack: state.redoStack,
        },
        stamped,
      );

      const nextActiveGraph = resolveActiveGraphPage(
        nextHistory.notebook,
        state.activeGraphPageId,
      );
      const nextActiveRuled = resolveActiveRuledPage(
        nextHistory.notebook,
        state.activeRuledPageId,
      );

      set({
        notebook: nextHistory.notebook,
        notebookSummaries: upsertNotebookSummaryInList(
          state.notebookSummaries,
          nextHistory.notebook,
        ),
        activeGraphPageId: nextActiveGraph?.id ?? null,
        activeRuledPageId: nextActiveRuled?.id ?? null,
        undoStack: nextHistory.undoStack,
        redoStack: nextHistory.redoStack,
        lastEditDomain: 'booklet',
        saveError: null,
      });

      void saveNotebook(nextHistory.notebook).catch((error) => {
        const message =
          error instanceof Error
            ? error.message
            : 'Autosave to browser storage failed. Check available storage space.';
        set({ saveError: message });
      });
    },

    undo: () => {
      const state = get();
      const activeIsReference = state.layout.activePanel === 'reference';
      const preferReference = activeIsReference
        ? state.referenceUndoStack.length > 0
        : state.lastEditDomain === 'reference' &&
          state.undoStack.length === 0 &&
          state.referenceUndoStack.length > 0;
      if (preferReference) {
        get().undoPdfAnnotation();
        return;
      }
      if (state.undoStack.length === 0) {
        if (state.referenceUndoStack.length > 0) {
          get().undoPdfAnnotation();
        }
        return;
      }

      const nextHistory = undoLastCommand({
        notebook: state.notebook,
        undoStack: state.undoStack,
        redoStack: state.redoStack,
      });

      const validIds = new Set(
        nextHistory.notebook.pages.flatMap((p) => p.objects.map((o) => o.id)),
      );
      const changedPageId = findChangedPageIdForHistory(
        state.notebook.pages,
        nextHistory.notebook.pages,
      );
      const changedPage = changedPageId
        ? nextHistory.notebook.pages.find((p) => p.id === changedPageId) ?? null
        : null;
      const nextActiveGraph = resolveActiveGraphPage(
        nextHistory.notebook,
        changedPage?.kind === 'graph' ? changedPage.id : state.activeGraphPageId,
      );
      const nextActiveRuled = resolveActiveRuledPage(
        nextHistory.notebook,
        changedPage?.kind === 'ruled' ? changedPage.id : state.activeRuledPageId,
      );

      const nextPageViews = { ...state.pageViewsById };
      if (state.activeGraphPageId) nextPageViews[state.activeGraphPageId] = state.views.graph;
      if (state.activeRuledPageId) nextPageViews[state.activeRuledPageId] = state.views.writing;
      const nextViews = { ...state.views };
      if (changedPage?.kind === 'graph' && nextPageViews[changedPage.id]) {
        nextViews.graph = nextPageViews[changedPage.id];
      }
      if (changedPage?.kind === 'ruled' && nextPageViews[changedPage.id]) {
        nextViews.writing = nextPageViews[changedPage.id];
      }

      set({
        notebook: nextHistory.notebook,
        notebookSummaries: upsertNotebookSummaryInList(
          state.notebookSummaries,
          nextHistory.notebook,
        ),
        activeGraphPageId: nextActiveGraph?.id ?? null,
        activeRuledPageId: nextActiveRuled?.id ?? null,
        activePageKind: changedPage
          ? changedPage.kind === 'ruled'
            ? 'writing'
            : 'graph'
          : state.activePageKind,
        pageViewsById: nextPageViews,
        views: nextViews,
        undoStack: nextHistory.undoStack,
        redoStack: nextHistory.redoStack,
        selectedObjectIds: state.selectedObjectIds.filter((id) => validIds.has(id)),
        editingTextId:
          state.editingTextId && validIds.has(state.editingTextId) ? state.editingTextId : null,
        saveError: null,
      });

      void saveNotebook(nextHistory.notebook).catch((error) => {
        const message =
          error instanceof Error
            ? error.message
            : 'Autosave to browser storage failed after undo.';
        set({ saveError: message });
      });
    },

    redo: () => {
      const state = get();
      const activeIsReference = state.layout.activePanel === 'reference';
      const preferReference = activeIsReference
        ? state.referenceRedoStack.length > 0
        : state.lastEditDomain === 'reference' &&
          state.redoStack.length === 0 &&
          state.referenceRedoStack.length > 0;
      if (preferReference) {
        get().redoPdfAnnotation();
        return;
      }
      if (state.redoStack.length === 0) {
        if (state.referenceRedoStack.length > 0) {
          get().redoPdfAnnotation();
        }
        return;
      }

      const nextHistory = redoNextCommand({
        notebook: state.notebook,
        undoStack: state.undoStack,
        redoStack: state.redoStack,
      });

      const validIds = new Set(
        nextHistory.notebook.pages.flatMap((p) => p.objects.map((o) => o.id)),
      );
      const changedPageId = findChangedPageIdForHistory(
        state.notebook.pages,
        nextHistory.notebook.pages,
      );
      const changedPage = changedPageId
        ? nextHistory.notebook.pages.find((p) => p.id === changedPageId) ?? null
        : null;
      const nextActiveGraph = resolveActiveGraphPage(
        nextHistory.notebook,
        changedPage?.kind === 'graph' ? changedPage.id : state.activeGraphPageId,
      );
      const nextActiveRuled = resolveActiveRuledPage(
        nextHistory.notebook,
        changedPage?.kind === 'ruled' ? changedPage.id : state.activeRuledPageId,
      );

      const nextPageViews = { ...state.pageViewsById };
      if (state.activeGraphPageId) nextPageViews[state.activeGraphPageId] = state.views.graph;
      if (state.activeRuledPageId) nextPageViews[state.activeRuledPageId] = state.views.writing;
      const nextViews = { ...state.views };
      if (changedPage?.kind === 'graph' && nextPageViews[changedPage.id]) {
        nextViews.graph = nextPageViews[changedPage.id];
      }
      if (changedPage?.kind === 'ruled' && nextPageViews[changedPage.id]) {
        nextViews.writing = nextPageViews[changedPage.id];
      }

      set({
        notebook: nextHistory.notebook,
        notebookSummaries: upsertNotebookSummaryInList(
          state.notebookSummaries,
          nextHistory.notebook,
        ),
        activeGraphPageId: nextActiveGraph?.id ?? null,
        activeRuledPageId: nextActiveRuled?.id ?? null,
        activePageKind: changedPage
          ? changedPage.kind === 'ruled'
            ? 'writing'
            : 'graph'
          : state.activePageKind,
        pageViewsById: nextPageViews,
        views: nextViews,
        undoStack: nextHistory.undoStack,
        redoStack: nextHistory.redoStack,
        selectedObjectIds: state.selectedObjectIds.filter((id) => validIds.has(id)),
        editingTextId:
          state.editingTextId && validIds.has(state.editingTextId) ? state.editingTextId : null,
        saveError: null,
      });

      void saveNotebook(nextHistory.notebook).catch((error) => {
        const message =
          error instanceof Error
            ? error.message
            : 'Autosave to browser storage failed after redo.';
        set({ saveError: message });
      });
    },

    updateGraphGridSettings: (pageId, label, next) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const cmd = createUpdateGridSettingsCommand(
        pageId,
        label,
        graphPage.config.gridSettings,
        next,
      );
      get().executeNotebookCommand(cmd);
    },

    resetGraphGridSettings: (pageId) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const cmd = createResetGridSettingsCommand(
        pageId,
        graphPage.config.gridSettings,
      );
      get().executeNotebookCommand(cmd);
    },

    updateRuledPageConfig: (pageId, label, patch) => {
      const ruledPage = getRuledPage(get().notebook, pageId);
      if (!ruledPage) return;

      const prevPatch: Partial<RuledPageConfig> = {};
      for (const key of Object.keys(patch) as Array<keyof RuledPageConfig>) {
        (prevPatch as Record<string, unknown>)[key] = ruledPage.config[key];
      }

      const cmd = createUpdateRuledConfigCommand(pageId, label, prevPatch, patch);
      get().executeNotebookCommand(cmd);
    },

    updateGraphScale: (pageId, axis, nextScale) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const key = axis === 'x' ? 'scaleX' : 'scaleY';
      const prevPatch = { [key]: graphPage.config[key] };
      const nextPatch = { [key]: { cm: nextScale.cm, units: nextScale.units } };
      const cmd = createUpdateGraphConfigCommand(
        pageId,
        `Change ${axis.toUpperCase()} scale`,
        prevPatch,
        nextPatch,
      );
      get().executeNotebookCommand(cmd);
    },

    updateGraphOrigin: (pageId, nextOriginMm, label = 'Move axes origin') => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const clamped = {
        x: snapMmToGridline(
          nextOriginMm.x,
          graphPage.config.minorStepMm,
          graphPage.config.gridWidthMm,
        ),
        y: snapMmToGridline(
          nextOriginMm.y,
          graphPage.config.minorStepMm,
          graphPage.config.gridHeightMm,
        ),
      };
      const cmd = createUpdateGraphConfigCommand(
        pageId,
        label,
        { originMm: graphPage.config.originMm },
        { originMm: clamped },
      );
      get().executeNotebookCommand(cmd);
    },

    applyOriginPreset: (pageId, preset) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const nextOrigin = computeOriginForPreset(preset, graphPage.config);
      const label =
        preset === 'four-quadrants'
          ? 'Set origin: Four quadrants'
          : preset === 'centre'
            ? 'Set origin: Centre'
            : 'Set origin: Bottom-left';
      const cmd = createUpdateGraphConfigCommand(
        pageId,
        label,
        { originMm: graphPage.config.originMm },
        { originMm: nextOrigin },
      );
      get().executeNotebookCommand(cmd);
    },

    updateGraphAxisDisplay: (pageId, patch) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const prevPatch: { showAxes?: boolean; axisNames?: { x: string; y: string } } = {};
      if (patch.showAxes !== undefined) prevPatch.showAxes = graphPage.config.showAxes;
      if (patch.axisNames !== undefined) prevPatch.axisNames = graphPage.config.axisNames;
      const cmd = createUpdateGraphConfigCommand(
        pageId,
        'Update axis display',
        prevPatch,
        patch,
      );
      get().executeNotebookCommand(cmd);
    },

    updatePaperFormat: (graphPageId, geometry, syncRuledPage) => {
      const state = get();
      const graphPage = getGraphPage(state.notebook, graphPageId);
      if (!graphPage) return;

      // Re-anchor origin proportionally or cleanly onto a major gridline inside the new paper
      const nextOrigin = computeOriginForPreset('four-quadrants', {
        gridWidthMm: geometry.gridWidthMm,
        gridHeightMm: geometry.gridHeightMm,
        majorStepMm: graphPage.config.majorStepMm,
        middleStepMm: graphPage.config.middleStepMm,
      });

      const prevGraphPatch = {
        paperPreset: graphPage.config.paperPreset,
        paperOrientation: graphPage.config.paperOrientation,
        pageWidthMm: graphPage.config.pageWidthMm,
        pageHeightMm: graphPage.config.pageHeightMm,
        gridWidthMm: graphPage.config.gridWidthMm,
        gridHeightMm: graphPage.config.gridHeightMm,
        gridOffsetXmm: graphPage.config.gridOffsetXmm,
        gridOffsetYmm: graphPage.config.gridOffsetYmm,
        originMm: graphPage.config.originMm,
      };
      const nextGraphPatch = {
        ...geometry,
        originMm: nextOrigin,
      };

      const ruledPage = resolveActiveRuledPage(state.notebook, state.activeRuledPageId);
      const shouldSyncRuled =
        syncRuledPage &&
        ruledPage !== undefined &&
        geometry.paperPreset !== 'large-canvas';

      const cmd = createUpdatePaperAndRuledCommand(
        graphPageId,
        shouldSyncRuled ? ruledPage.id : null,
        `Change paper to ${geometry.paperPreset === 'large-canvas' ? 'Large canvas' : `${geometry.paperPreset} ${geometry.paperOrientation}`}`,
        prevGraphPatch,
        nextGraphPatch,
        shouldSyncRuled
          ? {
              pageWidthMm: ruledPage.config.pageWidthMm ?? A4_WIDTH_MM,
              pageHeightMm: ruledPage.config.pageHeightMm ?? A4_HEIGHT_MM,
            }
          : null,
        shouldSyncRuled
          ? {
              pageWidthMm: geometry.pageWidthMm,
              pageHeightMm: geometry.pageHeightMm,
            }
          : null,
      );
      get().executeNotebookCommand(cmd);

      // Update view nicely for the new paper size
      const gSize = get().panelSizesPx.graph;
      if (gSize.width > 0 && gSize.height > 0) {
        if (geometry.paperPreset === 'large-canvas') {
          const ox = geometry.gridOffsetXmm + nextOrigin.x;
          const oy = geometry.gridOffsetYmm + nextOrigin.y;
          const fit = computeFitPageView(
            gSize.width,
            gSize.height,
            geometry.pageWidthMm,
            geometry.pageHeightMm,
            state.pxPerMm,
            20,
          );
          set({
            fitZooms: { ...get().fitZooms, graph: fit.zoom },
            views: {
              ...get().views,
              graph: {
                panX: Math.round(gSize.width / 2 - ox * state.pxPerMm),
                panY: Math.round(gSize.height / 2 - oy * state.pxPerMm),
                zoom: 1,
                pxPerMm: state.pxPerMm,
              },
            },
          });
        } else {
          get().fitPanelPage('graph');
        }
      }
      if (shouldSyncRuled) {
        get().applyWritingFitMode({ preserveScroll: false });
      }
    },

    applyScaleLabConfig: (graphPageId, input) => {
      const state = get();
      const graphPage = getGraphPage(state.notebook, graphPageId);
      if (!graphPage) return;

      const geom = input.paperGeometry;
      const targetGridW = geom ? geom.gridWidthMm : graphPage.config.gridWidthMm;
      const targetGridH = geom ? geom.gridHeightMm : graphPage.config.gridHeightMm;

      const snappedOrigin = {
        x: snapMmToGridline(input.originMm.x, graphPage.config.minorStepMm, targetGridW),
        y: snapMmToGridline(input.originMm.y, graphPage.config.minorStepMm, targetGridH),
      };

      const nextScaleX = { cm: input.scaleX.cm, units: input.scaleX.units };
      const nextScaleY = { cm: input.scaleY.cm, units: input.scaleY.units };

      const paperChanged =
        geom !== undefined &&
        (geom.paperPreset !== graphPage.config.paperPreset ||
          geom.paperOrientation !== graphPage.config.paperOrientation ||
          Math.abs(geom.pageWidthMm - graphPage.config.pageWidthMm) > 1e-6 ||
          Math.abs(geom.pageHeightMm - graphPage.config.pageHeightMm) > 1e-6 ||
          Math.abs(geom.gridWidthMm - graphPage.config.gridWidthMm) > 1e-6 ||
          Math.abs(geom.gridHeightMm - graphPage.config.gridHeightMm) > 1e-6);

      const actionLabel = input.label ?? 'Apply Scale Laboratory scales';

      if (paperChanged && geom) {
        const prevGraphPatch = {
          paperPreset: graphPage.config.paperPreset,
          paperOrientation: graphPage.config.paperOrientation,
          pageWidthMm: graphPage.config.pageWidthMm,
          pageHeightMm: graphPage.config.pageHeightMm,
          gridWidthMm: graphPage.config.gridWidthMm,
          gridHeightMm: graphPage.config.gridHeightMm,
          gridOffsetXmm: graphPage.config.gridOffsetXmm,
          gridOffsetYmm: graphPage.config.gridOffsetYmm,
          originMm: graphPage.config.originMm,
          scaleX: graphPage.config.scaleX,
          scaleY: graphPage.config.scaleY,
        };
        const nextGraphPatch = {
          ...geom,
          originMm: snappedOrigin,
          scaleX: nextScaleX,
          scaleY: nextScaleY,
        };

        const ruledPage = resolveActiveRuledPage(state.notebook, state.activeRuledPageId);
        const shouldSyncRuled =
          Boolean(input.syncRuledPage ?? true) &&
          ruledPage !== undefined &&
          geom.paperPreset !== 'large-canvas';

        const cmd = createUpdatePaperAndRuledCommand(
          graphPageId,
          shouldSyncRuled ? ruledPage.id : null,
          actionLabel,
          prevGraphPatch,
          nextGraphPatch,
          shouldSyncRuled
            ? {
                pageWidthMm: ruledPage.config.pageWidthMm ?? A4_WIDTH_MM,
                pageHeightMm: ruledPage.config.pageHeightMm ?? A4_HEIGHT_MM,
              }
            : null,
          shouldSyncRuled
            ? {
                pageWidthMm: geom.pageWidthMm,
                pageHeightMm: geom.pageHeightMm,
              }
            : null,
        );
        get().executeNotebookCommand(cmd);

        const gSize = get().panelSizesPx.graph;
        if (gSize.width > 0 && gSize.height > 0) {
          get().fitPanelPage('graph');
        }
        if (shouldSyncRuled) {
          get().applyWritingFitMode({ preserveScroll: false });
        }
      } else {
        const prevPatch = {
          scaleX: graphPage.config.scaleX,
          scaleY: graphPage.config.scaleY,
          originMm: graphPage.config.originMm,
        };
        const nextPatch = {
          scaleX: nextScaleX,
          scaleY: nextScaleY,
          originMm: snappedOrigin,
        };
        const cmd = createUpdateGraphConfigCommand(
          graphPageId,
          actionLabel,
          prevPatch,
          nextPatch,
        );
        get().executeNotebookCommand(cmd);
      }
    },

    addPlottedPoint: (pageId, input) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return null;
      const point: PlottedPointObject = {
        id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'point',
        zIndex: graphPage.objects.length + 1,
        createdAt: new Date().toISOString(),
        x: input.x,
        y: input.y,
        label: input.label !== undefined ? input.label : nextPointLabel(graphPage.objects),
        color: input.color ?? GRAPH_OBJECT_COLORS[0],
        marker: input.marker ?? 'cross',
        showCoordinates: input.showCoordinates ?? true,
      };
      const cmd = createAddPointCommand(pageId, point);
      get().executeNotebookCommand(cmd);
      set({ selectedPointId: point.id });
      return point;
    },

    updatePlottedPoint: (pageId, pointId, patch, label = 'Update plotted point') => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const existing = graphPage.objects.find(
        (obj): obj is PlottedPointObject => obj.id === pointId && obj.kind === 'point',
      );
      if (!existing) return;
      const next: PlottedPointObject = {
        ...existing,
        ...patch,
      };
      if (existing.tableRowId) {
        const prevTable = graphPage.dataTable ?? createDefaultDataTableState();
        const prevTablePoints = graphPage.objects.filter(
          (o): o is PlottedPointObject => o.kind === 'point' && Boolean(o.tableRowId),
        );
        const nextRows = prevTable.rows.map((row) => {
          if (row.id !== existing.tableRowId) return row;
          const xMoved = patch.x !== undefined && patch.x !== existing.x;
          const yMoved = patch.y !== undefined && patch.y !== existing.y;
          const nextX = patch.x ?? row.xNum;
          const nextY = patch.y ?? row.yNum;
          return {
            ...row,
            x: nextX !== null ? formatTableCellNumber(nextX) : row.x,
            y: nextY !== null ? formatTableCellNumber(nextY) : row.y,
            xNum: nextX,
            yNum: nextY,
            label: patch.label !== undefined ? patch.label : row.label,
            source:
              (xMoved || yMoved) && row.source === 'generated'
                ? ('generated-edited' as const)
                : row.source,
          };
        });
        const nextTable = { ...prevTable, rows: nextRows };
        const nextTablePoints = prevTablePoints.map((p) => (p.id === pointId ? next : p));
        const cmd = createUpdateDataTableCommand(pageId, label, prevTable, nextTable, {
          prevTablePoints,
          nextTablePoints,
        });
        get().executeNotebookCommand(cmd);
        return;
      }
      const cmd = createUpdatePointCommand(pageId, pointId, label, existing, next);
      get().executeNotebookCommand(cmd);
    },

    deletePlottedPoint: (pageId, pointId) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const index = graphPage.objects.findIndex(
        (obj) => obj.id === pointId && obj.kind === 'point',
      );
      if (index < 0) return;
      const existing = graphPage.objects[index];
      if (existing.kind !== 'point') return;
      const cmd = createDeletePointCommand(pageId, existing, index);
      get().executeNotebookCommand(cmd);
      if (get().selectedPointId === pointId) {
        set({ selectedPointId: null });
      }
    },

    clearPlottedPoints: (pageId) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const points = graphPage.objects.filter(
        (obj): obj is PlottedPointObject => obj.kind === 'point',
      );
      if (points.length === 0) return;
      const cmd = createClearPointsCommand(pageId, points);
      get().executeNotebookCommand(cmd);
      set({ selectedPointId: null });
    },

    updateInkSettings: (patch) => {
      set((state) => {
        const nextOpacity =
          patch.penOpacity !== undefined
            ? clampInkOpacity(patch.penOpacity)
            : clampInkOpacity(state.inkSettings.penOpacity);
        const nextInk: InkToolSettings = {
          ...state.inkSettings,
          ...patch,
          penOpacity: nextOpacity,
        };
        const syncedPdf: Partial<AppState> = {};
        if (patch.penColor !== undefined) syncedPdf.pdfStrokeColor = patch.penColor;
        if (patch.highlighterColor !== undefined) syncedPdf.pdfHighlighterColor = patch.highlighterColor;
        if (patch.penWidthMm !== undefined) {
          syncedPdf.pdfStrokeWidthPt = Number(
            Math.max(0.8, Math.min(12, patch.penWidthMm * MM_TO_PT)).toFixed(1),
          );
        }
        if (patch.penOpacity !== undefined) syncedPdf.pdfStrokeOpacity = nextOpacity;
        persistPrefs({ ...state, inkSettings: nextInk });
        return { inkSettings: nextInk, ...syncedPdf };
      });
    },

    addInkStroke: (pageId, stroke) => {
      const page = get().notebook.pages.find((p) => p.id === pageId);
      if (!page || stroke.points.length === 0) return;
      const cmd = createAddInkStrokeCommand(pageId, stroke);
      get().executeNotebookCommand(cmd);
    },

    replacePageInkStrokes: (pageId, label, nextStrokes) => {
      const page = get().notebook.pages.find((p) => p.id === pageId);
      if (!page) return;
      const prevStrokes = page.objects.filter(
        (obj): obj is InkStrokeObject => obj.kind === 'stroke',
      );
      const cmd = createReplacePageStrokesCommand(pageId, label, prevStrokes, nextStrokes);
      get().executeNotebookCommand(cmd);
    },

    clearPageInkStrokes: (pageId) => {
      const page = get().notebook.pages.find((p) => p.id === pageId);
      if (!page) return;
      const prevStrokes = page.objects.filter(
        (obj): obj is InkStrokeObject => obj.kind === 'stroke',
      );
      if (prevStrokes.length === 0) return;
      const cmd = createReplacePageStrokesCommand(
        pageId,
        'Clear handwriting on page',
        prevStrokes,
        [],
      );
      get().executeNotebookCommand(cmd);
    },

    setSelectionMode: (mode) => set({ selectionMode: mode }),
    setSelectedObjectIds: (ids) => set({ selectedObjectIds: ids }),
    clearSelection: () => set({ selectedObjectIds: [], editingTextId: null }),
    setEditingTextId: (id) => set({ editingTextId: id }),

    updateShapeSettings: (patch) =>
      set((state) => ({
        shapeSettings: {
          ...state.shapeSettings,
          ...patch,
        },
      })),

    setActiveMathsTool: (tool) => set({ activeMathsTool: tool }),

    toggleInstrument: (kind) =>
      set((state) => ({
        instruments: {
          ...state.instruments,
          [kind]: {
            ...state.instruments[kind],
            visible: !state.instruments[kind].visible,
          },
        },
      })),

    updateRulerInstrument: (patch) =>
      set((state) => ({
        instruments: {
          ...state.instruments,
          ruler: { ...state.instruments.ruler, ...patch },
        },
      })),

    updateProtractorInstrument: (patch) =>
      set((state) => ({
        instruments: {
          ...state.instruments,
          protractor: { ...state.instruments.protractor, ...patch },
        },
      })),

    updateCompassInstrument: (patch) =>
      set((state) => ({
        instruments: {
          ...state.instruments,
          compass: { ...state.instruments.compass, ...patch },
        },
      })),

    addPageObjects: (pageId, label, objects) => {
      const page = get().notebook.pages.find((p) => p.id === pageId);
      if (!page || objects.length === 0) return;
      const cmd = createAddPageObjectsCommand(pageId, label, objects);
      get().executeNotebookCommand(cmd);
    },

    updatePageObjects: (pageId, label, prevObjects, nextObjects) => {
      if (nextObjects.length === 0) return;
      const baseCmd = createUpdatePageObjectsCommand(pageId, label, prevObjects, nextObjects);
      const graphPage = getGraphPage(get().notebook, pageId);
      const movedTablePts = nextObjects.filter(
        (o): o is PlottedPointObject => o.kind === 'point' && Boolean(o.tableRowId),
      );
      if (graphPage && movedTablePts.length > 0 && graphPage.dataTable) {
        const prevTable = graphPage.dataTable;
        const ptByRowId = new Map(movedTablePts.map((p) => [p.tableRowId!, p]));
        const nextTable: DataTableState = {
          ...prevTable,
          rows: prevTable.rows.map((row) => {
            const mp = ptByRowId.get(row.id);
            if (!mp) return row;
            const changed = row.xNum !== mp.x || row.yNum !== mp.y;
            return {
              ...row,
              x: formatTableCellNumber(mp.x),
              y: formatTableCellNumber(mp.y),
              xNum: mp.x,
              yNum: mp.y,
              label: mp.label,
              source: changed && row.source === 'generated' ? 'generated-edited' : row.source,
            };
          }),
        };
        const tblCmd = createUpdateDataTableCommand(pageId, label, prevTable, nextTable);
        get().executeNotebookCommand({
          id: baseCmd.id,
          label,
          timestamp: baseCmd.timestamp,
          execute: (nb) => tblCmd.execute(baseCmd.execute(nb)),
          undo: (nb) => baseCmd.undo(tblCmd.undo(nb)),
        });
        return;
      }
      get().executeNotebookCommand(baseCmd);
    },

    deletePageObjects: (pageId, label, targetIds) => {
      const page = get().notebook.pages.find((p) => p.id === pageId);
      if (!page || targetIds.length === 0) return;
      const targetSet = new Set(targetIds);
      const unlockedIds = page.objects
        .filter((o) => targetSet.has(o.id) && !o.locked)
        .map((o) => o.id);
      if (unlockedIds.length === 0) return;
      const cmd = createDeletePageObjectsCommand(pageId, label, page.objects, unlockedIds);
      const removed = new Set(unlockedIds);
      get().executeNotebookCommand(cmd);
      set((s) => ({
        selectedObjectIds: s.selectedObjectIds.filter((id) => !removed.has(id)),
        editingTextId: s.editingTextId && removed.has(s.editingTextId) ? null : s.editingTextId,
      }));
    },

    duplicateSelectedObjects: (pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length === 0) return;
      const idSet = new Set(rawIds);
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
      if (!targetPage) return;

      const sourceObjs = targetPage.objects.filter((o) => idSet.has(o.id));
      if (sourceObjs.length === 0) return;

      const graphCfg = targetPage.kind === 'graph' ? targetPage.config : undefined;
      const groupMap = new Map<string, string>();
      const clones: PageObject[] = sourceObjs.map((obj, idx) => {
        const cloned = clonePageObject(obj);
        if (cloned.kind === 'point') {
          delete cloned.tableRowId;
        }
        delete cloned.locked;
        const shifted = translateObjectMm(cloned, 6, 6, graphCfg);
        let nextGroupId = obj.groupId;
        if (obj.groupId) {
          if (!groupMap.has(obj.groupId)) {
            groupMap.set(
              obj.groupId,
              `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            );
          }
          nextGroupId = groupMap.get(obj.groupId);
        }
        return {
          ...shifted,
          id: `obj-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          zIndex: targetPage.objects.length + idx + 1,
          createdAt: new Date().toISOString(),
          groupId: nextGroupId,
        };
      });

      const cmd = createAddPageObjectsCommand(targetPage.id, 'Duplicate selection', clones);
      get().executeNotebookCommand(cmd);
      set({ selectedObjectIds: clones.map((c) => c.id) });
    },

    copySelectedObjects: (pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length === 0) return null;
      const idSet = new Set(rawIds);
      const collected: PageObject[] = [];
      const pagesToScan = pageId
        ? state.notebook.pages.filter((p) => p.id === pageId)
        : state.notebook.pages;
      for (const page of pagesToScan) {
        for (const obj of page.objects) {
          if (idSet.has(obj.id)) {
            collected.push(clonePageObject(obj));
          }
        }
      }
      if (collected.length > 0) {
        const marker = `[GraphBook:${collected.length}:${Date.now()}]`;
        set({ clipboardObjects: collected, clipboardMarkerText: marker });
        return marker;
      }
      return null;
    },

    cutSelectedObjects: (pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length === 0) return null;
      const idSet = new Set(rawIds);
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
      if (!targetPage) return null;

      const cuttable = targetPage.objects.filter((o) => idSet.has(o.id) && !o.locked);
      if (cuttable.length === 0) return null;
      const collected = cuttable.map(clonePageObject);
      const marker = `[GraphBook:${collected.length}:${Date.now()}]`;
      set({ clipboardObjects: collected, clipboardMarkerText: marker });

      const removedIds = cuttable.map((o) => o.id);
      const removedSet = new Set(removedIds);
      const cmd = createDeletePageObjectsCommand(
        targetPage.id,
        'Cut selection',
        targetPage.objects,
        removedIds,
      );
      get().executeNotebookCommand(cmd);
      set((s) => ({
        selectedObjectIds: s.selectedObjectIds.filter((id) => !removedSet.has(id)),
        editingTextId: s.editingTextId && removedSet.has(s.editingTextId) ? null : s.editingTextId,
      }));
      return marker;
    },

    pasteClipboardObjects: (targetPageId, targetPageMm) => {
      const state = get();
      if (state.clipboardObjects.length === 0) return;
      const targetPage = targetPageId
        ? state.notebook.pages.find((p) => p.id === targetPageId)
        : state.activePageKind === 'writing'
          ? resolveActiveRuledPage(state.notebook, state.activeRuledPageId)
          : resolveActiveGraphPage(state.notebook, state.activeGraphPageId);
      if (!targetPage) return;

      const graphCfg = targetPage.kind === 'graph' ? targetPage.config : undefined;
      const preShift: PageObject[] = state.clipboardObjects.map((obj) => {
        let copy = clonePageObject(obj);
        delete copy.locked;
        if (copy.kind === 'point') {
          delete copy.tableRowId;
        }
        // Convert graph-anchored objects to paper-anchored if pasted onto a ruled page
        if (
          targetPage.kind === 'ruled' &&
          (copy.kind === 'shape' || copy.kind === 'text' || copy.kind === 'image')
        ) {
          if (copy.anchorSpace === 'graph') {
            const sourceGraph = resolveActiveGraphPage(state.notebook, state.activeGraphPageId);
            if (sourceGraph) {
              copy = convertObjectAnchorSpace(copy, 'paper', sourceGraph.config);
            } else {
              copy = { ...copy, anchorSpace: 'paper' };
            }
          }
        }
        if (targetPage.kind === 'ruled' && copy.kind === 'point') {
          const sourceGraph = resolveActiveGraphPage(state.notebook, state.activeGraphPageId);
          const ptMm = sourceGraph
            ? anchorToPageMm({ x: copy.x, y: copy.y }, 'graph', sourceGraph.config)
            : { xMm: 40, yMm: 40 };
          copy = {
            id: copy.id,
            kind: 'shape',
            zIndex: copy.zIndex,
            createdAt: copy.createdAt,
            shapeType: 'circle',
            anchorSpace: 'paper',
            points: [{ x: ptMm.xMm, y: ptMm.yMm }],
            rx: 2,
            ry: 2,
            strokeColor: copy.color,
            strokeWidthMm: 0.5,
            dashStyle: 'solid',
            fillColor: copy.color,
            fillGradient: null,
            opacity: 1,
          };
        }
        return copy;
      });

      let dxMm = 8;
      let dyMm = 8;
      if (targetPageMm) {
        const groupBox = getSelectionGroupBoundsMm(preShift, graphCfg);
        if (groupBox) {
          dxMm = targetPageMm.xMm - groupBox.cx;
          dyMm = targetPageMm.yMm - groupBox.cy;
        }
      }

      const groupMap = new Map<string, string>();
      const pasted: PageObject[] = preShift.map((copy, idx) => {
        const shifted = translateObjectMm(copy, dxMm, dyMm, graphCfg);
        let nextGroupId = copy.groupId;
        if (copy.groupId) {
          if (!groupMap.has(copy.groupId)) {
            groupMap.set(
              copy.groupId,
              `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            );
          }
          nextGroupId = groupMap.get(copy.groupId);
        }
        return {
          ...shifted,
          id: `obj-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          zIndex: targetPage.objects.length + idx + 1,
          createdAt: new Date().toISOString(),
          groupId: nextGroupId,
        };
      });

      const cmd = createAddPageObjectsCommand(targetPage.id, 'Paste selection', pasted);
      get().executeNotebookCommand(cmd);
      set({
        selectedObjectIds: pasted.map((p) => p.id),
        selectedPointId: pasted.length === 1 && pasted[0].kind === 'point' ? pasted[0].id : null,
      });
    },

    selectAllPageObjects: (pageId) => {
      const state = get();
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.activePageKind === 'writing'
          ? resolveActiveRuledPage(state.notebook, state.activeRuledPageId)
          : resolveActiveGraphPage(state.notebook, state.activeGraphPageId);
      if (!targetPage) return;
      const selectableIds = targetPage.objects
        .filter((o) => o.kind !== 'equation')
        .map((o) => o.id);
      set({
        selectedObjectIds: selectableIds,
        selectedPointId: null,
        editingTextId: null,
      });
    },

    setSelectedObjectsLocked: (locked, pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length === 0) return;
      const idSet = new Set(rawIds);
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
      if (!targetPage) return;

      const prevObjs = targetPage.objects.filter(
        (o) => idSet.has(o.id) && Boolean(o.locked) !== locked,
      );
      if (prevObjs.length === 0) return;
      const nextObjs = prevObjs.map((o) => {
        const copy = clonePageObject(o);
        if (locked) {
          copy.locked = true;
        } else {
          delete copy.locked;
        }
        return copy;
      });
      const cmd = createUpdatePageObjectsCommand(
        targetPage.id,
        locked ? 'Lock objects' : 'Unlock objects',
        prevObjs,
        nextObjs,
      );
      get().executeNotebookCommand(cmd);
    },

    updateSelectedObjectsStyle: (patch, pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length === 0) return;
      const idSet = new Set(rawIds);
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
      if (!targetPage) return;

      const prevObjs = targetPage.objects.filter((o) => idSet.has(o.id) && !o.locked);
      if (prevObjs.length === 0) return;
      const nextObjs: PageObject[] = prevObjs.map((obj) => {
        const copy = clonePageObject(obj);
        if (copy.kind === 'stroke') {
          if (patch.color !== undefined) copy.color = patch.color;
          if (patch.widthMm !== undefined) copy.widthMm = patch.widthMm;
        } else if (copy.kind === 'shape') {
          if (patch.color !== undefined) copy.strokeColor = patch.color;
          if (patch.widthMm !== undefined) copy.strokeWidthMm = patch.widthMm;
        } else if (copy.kind === 'text') {
          if (patch.color !== undefined) copy.color = patch.color;
        } else if (copy.kind === 'point') {
          if (patch.color !== undefined) copy.color = patch.color;
        }
        return copy;
      });
      get().updatePageObjects(targetPage.id, 'Update object colour and thickness', prevObjs, nextObjs);
    },

    groupSelectedObjects: (pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length < 2) return;
      const idSet = new Set(rawIds);
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
      if (!targetPage) return;

      const prevObjs = targetPage.objects.filter((o) => idSet.has(o.id));
      if (prevObjs.length < 2) return;
      const newGroupId = `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nextObjs = prevObjs.map((o) => ({ ...clonePageObject(o), groupId: newGroupId }));
      const cmd = createUpdatePageObjectsCommand(
        targetPage.id,
        'Group objects',
        prevObjs,
        nextObjs,
      );
      get().executeNotebookCommand(cmd);
    },

    ungroupSelectedObjects: (pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length === 0) return;
      const idSet = new Set(rawIds);
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
      if (!targetPage) return;

      const prevObjs = targetPage.objects.filter((o) => idSet.has(o.id) && o.groupId);
      if (prevObjs.length === 0) return;
      const nextObjs = prevObjs.map((o) => ({ ...clonePageObject(o), groupId: undefined }));
      const cmd = createUpdatePageObjectsCommand(
        targetPage.id,
        'Ungroup objects',
        prevObjs,
        nextObjs,
      );
      get().executeNotebookCommand(cmd);
    },

    convertSelectedAnchorSpace: (targetSpace, pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length === 0) return;
      const idSet = new Set(rawIds);
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
      if (!targetPage || targetPage.kind !== 'graph') return;

      const prevObjs = targetPage.objects.filter(
        (o) =>
          idSet.has(o.id) &&
          !o.locked &&
          (o.kind === 'shape' || o.kind === 'text' || o.kind === 'image') &&
          o.anchorSpace !== targetSpace,
      );
      if (prevObjs.length === 0) return;

      const nextObjs = prevObjs.map((o) =>
        convertObjectAnchorSpace(o, targetSpace, targetPage.config),
      );
      const cmd = createUpdatePageObjectsCommand(
        targetPage.id,
        `Anchor selection to ${targetSpace === 'graph' ? 'Graph' : 'Paper'}`,
        prevObjs,
        nextObjs,
      );
      get().executeNotebookCommand(cmd);
    },

    reorderSelectedObjects: (direction, pageId, targetIds) => {
      const state = get();
      const rawIds = targetIds ?? state.selectedObjectIds;
      if (rawIds.length === 0) return;
      const idSet = new Set(rawIds);
      const targetPage = pageId
        ? state.notebook.pages.find((p) => p.id === pageId)
        : state.notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
      if (!targetPage) return;

      const toFront = direction === 'forward' || direction === 'front';
      const prevOrder = targetPage.objects.map((o) => o.id);
      const selected = prevOrder.filter((id) => idSet.has(id));
      const rest = prevOrder.filter((id) => !idSet.has(id));
      const nextOrder = toFront ? [...rest, ...selected] : [...selected, ...rest];

      if (prevOrder.every((id, i) => id === nextOrder[i])) return;
      const cmd = createReorderPageObjectsCommand(
        targetPage.id,
        toFront ? 'Bring to front' : 'Send to back',
        prevOrder,
        nextOrder,
      );
      get().executeNotebookCommand(cmd);
    },

    setDataDrawerOpen: (open) => set({ dataDrawerOpen: open }),
    setDataDrawerTab: (tab) =>
      set((s) => ({
        dataDrawerTab: tab,
        dataDrawerOpen: true,
        dataDrawerCollapsed: false,
        transformationLab:
          tab === 'transform'
            ? { ...s.transformationLab, activePreview: true }
            : s.transformationLab,
      })),
    setDataDrawerMode: (mode) => set({ dataDrawerMode: mode }),
    setDataDrawerCollapsed: (collapsed) => set({ dataDrawerCollapsed: collapsed }),
    setDataDrawerFloatingPos: (pos) =>
      set((state) =>
        state.dataDrawerFloatingPos.x === pos.x && state.dataDrawerFloatingPos.y === pos.y
          ? state
          : { dataDrawerFloatingPos: pos },
      ),

    openScaleLabWithRange: (range) =>
      set({
        scaleLabPrefillRange: range,
        activeModal: 'scale-lab',
      }),
    clearScaleLabPrefillRange: () => set({ scaleLabPrefillRange: null }),

    addEquation: (pageId, input) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return null;
      const eqCount = graphPage.objects.filter((o) => o.kind === 'equation').length;
      const styleSlot = EQUATION_PALETTE[eqCount % EQUATION_PALETTE.length];
      const angleUnit = input.angleUnit ?? 'deg';
      const parsed = parseEquation(input.expression, angleUnit);
      const inferredShadeMode: InequalityShadeMode | undefined =
        parsed.ok && parsed.kind === 'inequality'
          ? (input.inequalityShadeMode ?? 'required')
          : input.inequalityShadeMode;
      const eq: EquationObject = {
        id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'equation',
        zIndex: graphPage.objects.length + 1,
        createdAt: new Date().toISOString(),
        expression: input.expression,
        label: input.label ?? '',
        color: input.color ?? styleSlot.color,
        lineStyle: input.lineStyle ?? styleSlot.lineStyle,
        visible: input.visible ?? true,
        angleUnit,
        showLegend: input.showLegend ?? true,
        ...(inferredShadeMode ? { inequalityShadeMode: inferredShadeMode } : {}),
      };
      const cmd = createAddEquationCommand(pageId, eq);
      get().executeNotebookCommand(cmd);
      return eq;
    },

    updateEquation: (pageId, equationId, patch, label = 'Update equation') => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const existing = graphPage.objects.find(
        (o): o is EquationObject => o.id === equationId && o.kind === 'equation',
      );
      if (!existing) return;
      const next: EquationObject = { ...existing, ...patch };
      const cmd = createUpdateEquationCommand(pageId, equationId, label, existing, next);
      get().executeNotebookCommand(cmd);
    },

    setTransformationLab: (patch) =>
      set((s) => ({
        transformationLab: { ...s.transformationLab, ...patch },
      })),

    resetTransformationLab: () =>
      set((s) => ({
        transformationLab: {
          ...s.transformationLab,
          a: 1,
          h: 0,
          k: 0,
        },
      })),

    commitTransformationToGraph: (pageId, includeOriginalDashed = true) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const lab = get().transformationLab;
      const built = buildTransformedEquationText(
        lab.baseExpression,
        lab.a,
        lab.h,
        lab.k,
        lab.angleUnit,
      );
      if (!built.ok) return;

      const existingEqs = graphPage.objects.filter(
        (o): o is EquationObject => o.kind === 'equation',
      );
      const normOrig = normaliseEquationInput(built.originalEquation).replace(/\s+/g, '');
      const hasOrig = existingEqs.some(
        (e) => normaliseEquationInput(e.expression).replace(/\s+/g, '') === normOrig,
      );

      const cmds: NotebookCommand[] = [];
      let zOffset = graphPage.objects.length + 1;

      if (includeOriginalDashed && !hasOrig) {
        const origEq: EquationObject = {
          id: `eq-${Date.now()}-orig-${Math.random().toString(36).slice(2, 5)}`,
          kind: 'equation',
          zIndex: zOffset++,
          createdAt: new Date().toISOString(),
          expression: built.originalEquation,
          label: 'Original f(x)',
          color: '#64748B',
          lineStyle: 'dashed',
          visible: true,
          angleUnit: lab.angleUnit,
          showLegend: true,
        };
        cmds.push(createAddEquationCommand(pageId, origEq));
      }

      const slot = EQUATION_PALETTE[(existingEqs.length + cmds.length) % EQUATION_PALETTE.length];
      const transEq: EquationObject = {
        id: `eq-${Date.now()}-trans-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'equation',
        zIndex: zOffset,
        createdAt: new Date().toISOString(),
        expression: built.transformedEquation,
        label: built.symbolicForm,
        color: slot.color,
        lineStyle: 'solid',
        visible: true,
        angleUnit: lab.angleUnit,
        showLegend: true,
      };
      cmds.push(createAddEquationCommand(pageId, transEq));

      if (cmds.length === 1) {
        get().executeNotebookCommand(cmds[0]);
      } else {
        get().executeNotebookCommand({
          id: `cmd-transform-${Date.now()}`,
          label: `Plot transformed ${built.transformedEquation}`,
          timestamp: new Date().toISOString(),
          execute: (nb) => cmds.reduce((acc, c) => c.execute(acc), nb),
          undo: (nb) => [...cmds].reverse().reduce((acc, c) => c.undo(acc), nb),
        });
      }
    },

    deleteEquation: (pageId, equationId) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const idx = graphPage.objects.findIndex(
        (o) => o.id === equationId && o.kind === 'equation',
      );
      if (idx < 0) return;
      const existing = graphPage.objects[idx];
      if (existing.kind !== 'equation') return;
      const cmd = createDeleteEquationCommand(pageId, existing, idx);
      get().executeNotebookCommand(cmd);
    },

    updateDataTable: (pageId, label, updater, forceSyncPoints = false) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const prevTable = graphPage.dataTable ?? createDefaultDataTableState();
      const nextTable = updater(prevTable);
      const shouldSync = nextTable.autoPlot || forceSyncPoints;

      const prevTablePoints = graphPage.objects.filter(
        (o): o is PlottedPointObject => o.kind === 'point' && Boolean(o.tableRowId),
      );
      const nextTablePoints = shouldSync
        ? buildSyncedTablePlottedPoints(
            nextTable.rows,
            prevTablePoints,
            nextTable.joinColor || EQUATION_PALETTE[0].color,
            graphPage.objects.length + 1,
          )
        : undefined;

      const cmd = createUpdateDataTableCommand(
        pageId,
        label,
        prevTable,
        nextTable,
        nextTablePoints !== undefined
          ? { prevTablePoints, nextTablePoints }
          : undefined,
      );
      get().executeNotebookCommand(cmd);

      const selRowId = get().selectedTableRowId;
      if (selRowId && !nextTable.rows.some((r) => r.id === selRowId)) {
        set({ selectedTableRowId: null });
      }
    },

    plotTablePointsNow: (pageId) => {
      const graphPage = getGraphPage(get().notebook, pageId);
      if (!graphPage) return;
      const prevTable = graphPage.dataTable ?? createDefaultDataTableState();
      const prevTablePoints = graphPage.objects.filter(
        (o): o is PlottedPointObject => o.kind === 'point' && Boolean(o.tableRowId),
      );
      const nextTablePoints = buildSyncedTablePlottedPoints(
        prevTable.rows,
        prevTablePoints,
        prevTable.joinColor || EQUATION_PALETTE[0].color,
        graphPage.objects.length + 1,
      );
      const cmd = createUpdateDataTableCommand(
        pageId,
        'Plot table points',
        prevTable,
        prevTable,
        { prevTablePoints, nextTablePoints },
      );
      get().executeNotebookCommand(cmd);
    },

    selectTableRow: (pageId, rowId) => {
      if (!rowId) {
        set({ selectedTableRowId: null, selectedPointId: null, selectedObjectIds: [] });
        return;
      }
      const graphPage = getGraphPage(get().notebook, pageId);
      const matchPt =
        graphPage?.objects.find(
          (o): o is PlottedPointObject => o.kind === 'point' && o.tableRowId === rowId,
        ) ?? null;
      set({
        selectedTableRowId: rowId,
        selectedPointId: matchPt ? matchPt.id : null,
        selectedObjectIds: matchPt ? [matchPt.id] : [],
      });
    },

    setSelectedAnalysisEquationId: (equationId) =>
      set((s) => ({
        selectedAnalysisEquationId: equationId,
        tangentToolState: {
          ...s.tangentToolState,
          equationId: equationId ?? s.tangentToolState.equationId,
        },
        traceState: {
          ...s.traceState,
          equationId: equationId ?? s.traceState.equationId,
        },
      })),

    openAnalysisForEquation: (equationId) =>
      set((s) => ({
        selectedAnalysisEquationId: equationId,
        dataDrawerTab: 'analysis',
        dataDrawerOpen: true,
        dataDrawerCollapsed: false,
        tangentToolState: {
          ...s.tangentToolState,
          equationId,
        },
        traceState: {
          ...s.traceState,
          equationId,
        },
      })),

    setShowAnalysisMarkersOnGraph: (show) => set({ showAnalysisMarkersOnGraph: show }),

    toggleAnalysisItemHidden: (equationId, itemKey) =>
      set((s) => {
        const prevMap = s.analysisHiddenItems[equationId] ?? {};
        return {
          analysisHiddenItems: {
            ...s.analysisHiddenItems,
            [equationId]: {
              ...prevMap,
              [itemKey]: !prevMap[itemKey],
            },
          },
        };
      }),

    setAllAnalysisItemsHidden: (equationId, hidden) =>
      set((s) => ({
        analysisHiddenItems: {
          ...s.analysisHiddenItems,
          [equationId]: {
            equation: hidden,
            gradient: hidden,
            yIntercept: hidden,
            xIntercept: hidden,
            roots: hidden,
            turningPoint: hidden,
            axisOfSymmetry: hidden,
            stationaryPoints: hidden,
            inflectionPoint: hidden,
            working: hidden,
          },
        },
      })),

    setTraceState: (patch) =>
      set((s) => ({
        traceState: { ...s.traceState, ...patch },
      })),

    setGradientToolState: (patch) =>
      set((s) => ({
        gradientToolState: { ...s.gradientToolState, ...patch },
      })),

    clearGradientTool: () =>
      set((s) => ({
        gradientToolState: {
          ...s.gradientToolState,
          p1: null,
          p2: null,
        },
      })),

    setTangentToolState: (patch) =>
      set((s) => ({
        tangentToolState: { ...s.tangentToolState, ...patch },
      })),

    setShowIntersectionsOnGraph: (show) => set({ showIntersectionsOnGraph: show }),

    setSolverOverlay: (overlay) => set({ solverOverlay: overlay }),

    clearSolverOverlay: () =>
      set((state) =>
        state.solverOverlay.points.length === 0 && state.solverOverlay.horizontalTargetY === null
          ? state
          : { solverOverlay: { points: [], horizontalTargetY: null } },
      ),

    plotExpressionsFromSolver: (pageId, expressions) => {
      const gp = getGraphPage(get().notebook, pageId);
      if (!gp) return;

      const existingEqs = gp.objects.filter(
        (o): o is EquationObject => o.kind === 'equation',
      );

      for (const raw of expressions) {
        const trimmed = raw.trim();
        if (!trimmed) continue;
        const normTarget = normaliseEquationInput(trimmed).replace(/\s+/g, '');
        const match = existingEqs.find(
          (e) => normaliseEquationInput(e.expression).replace(/\s+/g, '') === normTarget,
        );
        if (match) {
          if (!match.visible) {
            get().updateEquation(pageId, match.id, { visible: true }, 'Show solver equation');
          }
        } else {
          const added = get().addEquation(pageId, { expression: trimmed });
          if (added) existingEqs.push(added);
        }
      }
      set({ showIntersectionsOnGraph: true });
    },

    openReferenceDocument: ({
      sourceKind,
      fileName,
      mimeType,
      bytes,
      pageCount,
      imageWidthPx,
      imageHeightPx,
      warning = null,
    }) => {
      const now = new Date().toISOString();
      const record: ReferenceDocumentRecord = {
        schemaVersion: SCHEMA_VERSION,
        id: 'reference-primary',
        sourceKind,
        fileName,
        mimeType,
        fileSizeBytes: bytes.byteLength,
        pageCount: Math.max(1, pageCount),
        currentPage: 1,
        zoom: 1,
        fitMode: 'fit-width',
        userRotation: 0,
        imageWidthPx,
        imageHeightPx,
        annotations: [],
        updatedAt: now,
      };
      const bytesCopy = bytes.slice();
      set((state) => {
        const nextLayout: WorkspaceLayoutConfig = {
          ...state.layout,
          referenceOpen: true,
          referenceLayout: state.layout.referenceLayout ?? 'pdf-left',
        };
        persistPrefs({ ...state, layout: nextLayout });
        return {
          layout: nextLayout,
          referenceDoc: record,
          referenceBytes: bytesCopy,
          referenceWarning: warning,
          referenceError: null,
          referenceUndoStack: [],
          referenceRedoStack: [],
          pdfSelectedAnnotationIds: [],
          pdfActiveCommentId: null,
          pdfEditingAnnotationId: null,
        };
      });
      void saveReferenceBinaryFile(record, bytesCopy).catch((error) => {
        const message =
          error instanceof Error
            ? error.message
            : 'Could not save reference file in browser storage.';
        set({ saveError: message });
      });
    },

    setReferenceError: (error) => set({ referenceError: error }),
    setReferenceWarning: (warning) => set({ referenceWarning: warning }),

    closeReferenceDocument: () => {
      set({
        referenceDoc: null,
        referenceBytes: null,
        referenceWarning: null,
        referenceError: null,
        referenceUndoStack: [],
        referenceRedoStack: [],
        pdfSelectedAnnotationIds: [],
        pdfActiveCommentId: null,
        pdfEditingAnnotationId: null,
      });
      void clearPrimaryReferenceDocument();
    },

    setReferencePage: (pageNumber) => {
      set((state) => {
        if (!state.referenceDoc) return {};
        const clamped = Math.max(1, Math.min(state.referenceDoc.pageCount, Math.round(pageNumber)));
        if (clamped === state.referenceDoc.currentPage) return {};
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          currentPage: clamped,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return {
          referenceDoc: nextDoc,
          pdfSelectedAnnotationIds: [],
          pdfEditingAnnotationId: null,
        };
      });
    },

    setReferenceViewState: (patch) => {
      set((state) => {
        if (!state.referenceDoc) return {};
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          ...patch,
          zoom:
            patch.zoom !== undefined
              ? Math.max(0.25, Math.min(4, Math.round(patch.zoom * 1000) / 1000))
              : state.referenceDoc.zoom,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return { referenceDoc: nextDoc };
      });
    },

    rotateReferenceBy: (deltaDeg) => {
      set((state) => {
        if (!state.referenceDoc) return {};
        const nextRot = normalizePdfRotation(state.referenceDoc.userRotation + deltaDeg);
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          userRotation: nextRot,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return { referenceDoc: nextDoc };
      });
    },

    setPdfTool: (tool) =>
      set({
        pdfTool: tool,
        pdfEditingAnnotationId: tool === 'select' ? null : null,
      }),
    setPdfShapeType: (shapeType) => set({ pdfShapeType: shapeType }),
    setPdfStrokeColor: (color) =>
      set((state) => {
        const nextInk = { ...state.inkSettings, penColor: color };
        persistPrefs({ ...state, inkSettings: nextInk });
        return { pdfStrokeColor: color, inkSettings: nextInk };
      }),
    setPdfHighlighterColor: (color) =>
      set((state) => {
        const nextInk = { ...state.inkSettings, highlighterColor: color };
        persistPrefs({ ...state, inkSettings: nextInk });
        return { pdfHighlighterColor: color, inkSettings: nextInk };
      }),
    setPdfStickyColor: (color) => set({ pdfStickyColor: color }),
    setPdfStrokeWidthPt: (widthPt) =>
      set((state) => {
        const clampedPt = Math.max(0.6, Math.min(16, widthPt));
        const nextWidthMm = Number(Math.max(0.2, Math.min(3.5, clampedPt / MM_TO_PT)).toFixed(2));
        const nextInk = { ...state.inkSettings, penWidthMm: nextWidthMm };
        persistPrefs({ ...state, inkSettings: nextInk });
        return { pdfStrokeWidthPt: clampedPt, inkSettings: nextInk };
      }),
    setPdfStrokeOpacity: (opacity) =>
      set((state) => {
        const clamped = clampInkOpacity(opacity);
        const nextInk = { ...state.inkSettings, penOpacity: clamped };
        persistPrefs({ ...state, inkSettings: nextInk });
        return { pdfStrokeOpacity: clamped, inkSettings: nextInk };
      }),
    setPdfFontSizePt: (fontSizePt) => set({ pdfFontSizePt: fontSizePt }),
    setPdfSelectedAnnotationIds: (ids) => set({ pdfSelectedAnnotationIds: ids }),
    setPdfActiveCommentId: (id) => set({ pdfActiveCommentId: id }),
    setPdfEditingAnnotationId: (id) => set({ pdfEditingAnnotationId: id }),
    requestExportAnnotatedPdf: () =>
      set((state) => ({ referenceExportRequestNonce: state.referenceExportRequestNonce + 1 })),

    addPdfAnnotation: (annotation) => {
      set((state) => {
        if (!state.referenceDoc) return {};
        const prevAnnots = state.referenceDoc.annotations;
        const nextAnnots = [...prevAnnots, annotation];
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          annotations: nextAnnots,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return {
          referenceDoc: nextDoc,
          referenceUndoStack: [...state.referenceUndoStack.slice(-59), prevAnnots],
          referenceRedoStack: [],
          lastEditDomain: 'reference',
        };
      });
    },

    updatePdfAnnotation: (id, patch, recordUndo = true) => {
      set((state) => {
        if (!state.referenceDoc) return {};
        const prevAnnots = state.referenceDoc.annotations;
        const nextAnnots = prevAnnots.map((a) =>
          a.id === id
            ? ({
                ...a,
                ...patch,
                updatedAt: new Date().toISOString(),
              } as PdfAnnotation)
            : a,
        );
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          annotations: nextAnnots,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return {
          referenceDoc: nextDoc,
          ...(recordUndo
            ? {
                referenceUndoStack: [...state.referenceUndoStack.slice(-59), prevAnnots],
                referenceRedoStack: [],
                lastEditDomain: 'reference' as const,
              }
            : {}),
        };
      });
    },

    replacePdfAnnotations: (nextAnnotations, recordUndo = true) => {
      set((state) => {
        if (!state.referenceDoc) return {};
        const prevAnnots = state.referenceDoc.annotations;
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          annotations: nextAnnotations,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return {
          referenceDoc: nextDoc,
          ...(recordUndo
            ? {
                referenceUndoStack: [...state.referenceUndoStack.slice(-59), prevAnnots],
                referenceRedoStack: [],
                lastEditDomain: 'reference' as const,
              }
            : {}),
        };
      });
    },

    deletePdfAnnotations: (ids) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      set((state) => {
        if (!state.referenceDoc) return {};
        const prevAnnots = state.referenceDoc.annotations;
        const nextAnnots = prevAnnots.filter((a) => !idSet.has(a.id));
        if (nextAnnots.length === prevAnnots.length) return {};
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          annotations: nextAnnots,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return {
          referenceDoc: nextDoc,
          referenceUndoStack: [...state.referenceUndoStack.slice(-59), prevAnnots],
          referenceRedoStack: [],
          lastEditDomain: 'reference',
          pdfSelectedAnnotationIds: state.pdfSelectedAnnotationIds.filter((x) => !idSet.has(x)),
          pdfActiveCommentId:
            state.pdfActiveCommentId && idSet.has(state.pdfActiveCommentId)
              ? null
              : state.pdfActiveCommentId,
          pdfEditingAnnotationId:
            state.pdfEditingAnnotationId && idSet.has(state.pdfEditingAnnotationId)
              ? null
              : state.pdfEditingAnnotationId,
        };
      });
    },

    clearCurrentPdfPageAnnotations: () => {
      set((state) => {
        if (!state.referenceDoc) return {};
        const pageNum = state.referenceDoc.currentPage;
        const prevAnnots = state.referenceDoc.annotations;
        const nextAnnots = prevAnnots.filter((a) => a.pageNumber !== pageNum);
        if (nextAnnots.length === prevAnnots.length) return {};
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          annotations: nextAnnots,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return {
          referenceDoc: nextDoc,
          referenceUndoStack: [...state.referenceUndoStack.slice(-59), prevAnnots],
          referenceRedoStack: [],
          lastEditDomain: 'reference',
          pdfSelectedAnnotationIds: [],
          pdfActiveCommentId: null,
          pdfEditingAnnotationId: null,
        };
      });
    },

    undoPdfAnnotation: () => {
      set((state) => {
        if (!state.referenceDoc || state.referenceUndoStack.length === 0) return {};
        const prev = state.referenceUndoStack[state.referenceUndoStack.length - 1];
        const nextUndo = state.referenceUndoStack.slice(0, -1);
        const nextRedo = [...state.referenceRedoStack, state.referenceDoc.annotations];
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          annotations: prev,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return {
          referenceDoc: nextDoc,
          referenceUndoStack: nextUndo,
          referenceRedoStack: nextRedo,
          lastEditDomain: 'reference',
          pdfSelectedAnnotationIds: [],
          pdfEditingAnnotationId: null,
        };
      });
    },

    redoPdfAnnotation: () => {
      set((state) => {
        if (!state.referenceDoc || state.referenceRedoStack.length === 0) return {};
        const next = state.referenceRedoStack[state.referenceRedoStack.length - 1];
        const nextRedo = state.referenceRedoStack.slice(0, -1);
        const nextUndo = [...state.referenceUndoStack, state.referenceDoc.annotations];
        const nextDoc: ReferenceDocumentRecord = {
          ...state.referenceDoc,
          annotations: next,
          updatedAt: new Date().toISOString(),
        };
        void saveReferenceDocRecord(nextDoc);
        return {
          referenceDoc: nextDoc,
          referenceUndoStack: nextUndo,
          referenceRedoStack: nextRedo,
          lastEditDomain: 'reference',
          pdfSelectedAnnotationIds: [],
          pdfEditingAnnotationId: null,
        };
      });
    },

    // Day 12: Ephemeral Teaching Mode & Animation Actions (zero mutation to notebook)
    setTeachingStudioOpen: (open) =>
      set((state) => ({
        teaching: { ...state.teaching, studioOpen: open },
      })),

    setTeachingStudioTab: (tab) =>
      set((state) => ({
        teaching: { ...state.teaching, studioOpen: true, studioTab: tab },
      })),

    enterPresentationMode: () =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          presentationMode: true,
          strongGridlines: true,
        },
        layout: {
          ...state.layout,
          referenceOpen: false,
        },
      })),

    exitPresentationMode: () =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          presentationMode: false,
          teachingPointerEnabled: false,
        },
        activeTool: state.activeTool === 'pointer' ? 'interact' : state.activeTool,
      })),

    resetPresentationMode: () =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          teachingPointerEnabled: false,
          strongGridlines: state.teaching.presentationMode,
          hideCoordinates: false,
          hideSolutions: false,
          animation: {
            ...state.teaching.animation,
            active: false,
            playing: false,
            stepIndex: 0,
            progress: 1,
          },
        },
        activeTool: state.activeTool === 'pointer' ? 'interact' : state.activeTool,
      })),

    setTeachingPointerEnabled: (enabled) =>
      set((state) => ({
        teaching: { ...state.teaching, teachingPointerEnabled: enabled },
        activeTool: enabled
          ? 'pointer'
          : state.activeTool === 'pointer'
            ? 'interact'
            : state.activeTool,
      })),

    setStrongGridlines: (enabled) =>
      set((state) => ({
        teaching: { ...state.teaching, strongGridlines: enabled },
      })),

    setHideCoordinates: (hidden) =>
      set((state) => ({
        teaching: { ...state.teaching, hideCoordinates: hidden },
      })),

    setHideSolutions: (hidden) =>
      set((state) => ({
        teaching: { ...state.teaching, hideSolutions: hidden },
      })),

    setStepWithoutMotion: (enabled) =>
      set((state) => ({
        teaching: { ...state.teaching, stepWithoutMotion: enabled },
      })),

    toggleChecklistStep: (stepId) =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          checklistCompleted: {
            ...state.teaching.checklistCompleted,
            [stepId]: !state.teaching.checklistCompleted[stepId],
          },
        },
      })),

    resetChecklist: () =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          checklistCompleted: {},
        },
      })),

    startTeachingAnimation: (kind, autoPlay = false) =>
      set((state) => {
        const isDynamic =
          kind === 'axis-movement' ||
          kind === 'scale-change' ||
          kind === 'gradient-triangle';
        return {
          teaching: {
            ...state.teaching,
            animation: {
              ...state.teaching.animation,
              active: true,
              kind,
              playing: autoPlay,
              stepIndex: 0,
              progress: autoPlay && !state.teaching.stepWithoutMotion ? (isDynamic ? 0 : 0.05) : 1,
            },
          },
        };
      }),

    stopTeachingAnimation: () =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          animation: {
            ...state.teaching.animation,
            active: false,
            playing: false,
            stepIndex: 0,
            progress: 1,
          },
        },
      })),

    setAnimationPlaying: (playing) =>
      set((state) => {
        const total = getAnimationStepCount(state.teaching.animation.kind);
        const atVeryEnd =
          playing &&
          state.teaching.animation.stepIndex >= total - 1 &&
          state.teaching.animation.progress >= 0.99;
        return {
          teaching: {
            ...state.teaching,
            animation: {
              ...state.teaching.animation,
              active: true,
              playing,
              stepIndex: atVeryEnd ? 0 : state.teaching.animation.stepIndex,
              progress: atVeryEnd ? 0 : state.teaching.animation.progress,
            },
          },
        };
      }),

    setAnimationSpeed: (speed) =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          animation: {
            ...state.teaching.animation,
            speed,
          },
        },
      })),

    setAnimationStep: (stepIndex, progress = 1) =>
      set((state) => {
        const total = getAnimationStepCount(state.teaching.animation.kind);
        const clamped = Math.max(0, Math.min(total - 1, Math.round(stepIndex)));
        return {
          teaching: {
            ...state.teaching,
            animation: {
              ...state.teaching.animation,
              active: true,
              playing: false,
              stepIndex: clamped,
              progress: Math.max(0, Math.min(1, progress)),
            },
          },
        };
      }),

    stepAnimationForward: () =>
      set((state) => {
        const total = getAnimationStepCount(state.teaching.animation.kind);
        const nextStep = Math.min(total - 1, state.teaching.animation.stepIndex + 1);
        return {
          teaching: {
            ...state.teaching,
            animation: {
              ...state.teaching.animation,
              active: true,
              playing: false,
              stepIndex: nextStep,
              progress: 1,
            },
          },
        };
      }),

    stepAnimationBack: () =>
      set((state) => {
        const prevStep = Math.max(0, state.teaching.animation.stepIndex - 1);
        return {
          teaching: {
            ...state.teaching,
            animation: {
              ...state.teaching.animation,
              active: true,
              playing: false,
              stepIndex: prevStep,
              progress: 1,
            },
          },
        };
      }),

    restartTeachingAnimation: () =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          animation: {
            ...state.teaching.animation,
            active: true,
            playing: false,
            stepIndex: 0,
            progress: state.teaching.stepWithoutMotion ? 1 : 1,
          },
        },
      })),

    setAnimationProgress: (progress) =>
      set((state) => ({
        teaching: {
          ...state.teaching,
          animation: {
            ...state.teaching.animation,
            progress: Math.max(0, Math.min(1, progress)),
          },
        },
      })),

    executeSelfTests: () => {
      const result = runSelfTests();
      set({ selfTestResult: result });
    },

    setActiveGraphPage: (pageId) => {
      const state = get();
      const matched = state.notebook.pages.find(
        (p) => p.id === pageId && p.kind === 'graph',
      );
      if (!matched) return;
      const nextPageViews = { ...state.pageViewsById };
      if (state.activeGraphPageId) {
        nextPageViews[state.activeGraphPageId] = state.views.graph;
      }
      const savedView = nextPageViews[matched.id];
      set({
        activeGraphPageId: matched.id,
        activePageKind: 'graph',
        pageViewsById: nextPageViews,
        views: savedView ? { ...state.views, graph: savedView } : state.views,
        selectedPointId: null,
        selectedTableRowId: null,
        selectedObjectIds: [],
        editingTextId: null,
        selectedAnalysisEquationId: null,
        traceState: { equationId: null, x: null, y: null, pinned: false },
        gradientToolState: {
          ...state.gradientToolState,
          p1: null,
          p2: null,
          equationId: null,
        },
        tangentToolState: {
          ...state.tangentToolState,
          equationId: null,
          x: null,
        },
        solverOverlay: { points: [], horizontalTargetY: null },
      });
      if (!savedView) {
        get().fitPanelPage('graph');
      }
    },

    setActiveRuledPage: (pageId) => {
      const state = get();
      const matched = state.notebook.pages.find(
        (p) => p.id === pageId && p.kind === 'ruled',
      );
      if (!matched) return;
      const nextPageViews = { ...state.pageViewsById };
      if (state.activeRuledPageId) {
        nextPageViews[state.activeRuledPageId] = state.views.writing;
      }
      const savedView = nextPageViews[matched.id];
      set({
        activeRuledPageId: matched.id,
        activePageKind: 'writing',
        pageViewsById: nextPageViews,
        views: savedView ? { ...state.views, writing: savedView } : state.views,
        selectedObjectIds: [],
        editingTextId: null,
      });
      if (!savedView) {
        get().applyWritingFitMode({ preserveScroll: false });
      } else if (resolveWritingFitMode(get().layout) !== 'manual') {
        get().applyWritingFitMode({ preserveScroll: true });
      }
    },

    refreshNotebookSummaries: async () => {
      try {
        const summaries = await listNotebookSummaries();
        const active = get().notebook;
        set({
          notebookSummaries: upsertNotebookSummaryInList(summaries, active),
        });
      } catch {
        // Keep current summaries if DB read fails transiently
      }
    },

    createAndOpenNotebook: async (title) => {
      const state = get();
      await saveNotebook(state.notebook);
      await flushNotebookSaveQueue();

      const fresh = createNewNotebook(title);
      await saveNotebook(fresh);
      await flushNotebookSaveQueue();

      const summaries = await listNotebookSummaries();
      const activeGraphPageId = resolveActiveGraphPage(fresh, null)?.id ?? null;
      const activeRuledPageId = resolveActiveRuledPage(fresh, null)?.id ?? null;

      set((prev) => {
        const nextState = {
          ...prev,
          notebook: fresh,
          notebookSummaries: upsertNotebookSummaryInList(summaries, fresh),
          activeGraphPageId,
          activeRuledPageId,
          undoStack: [],
          redoStack: [],
          selectedPointId: null,
          selectedTableRowId: null,
          selectedObjectIds: [],
          editingTextId: null,
          selectedAnalysisEquationId: null,
          analysisHiddenItems: {},
          traceState: { equationId: null, x: null, y: null, pinned: false },
          gradientToolState: {
            p1: null,
            p2: null,
            snapMode: 'curve-or-grid' as const,
            visible: true,
            equationId: null,
          },
          tangentToolState: {
            equationId: null,
            x: null,
            showTangent: true,
            showNormal: true,
          },
          solverOverlay: { points: [], horizontalTargetY: null },
          saveError: null,
        };
        persistPrefs(nextState);
        return nextState;
      });
      get().fitPanelPage('graph');
      get().applyWritingFitMode({ preserveScroll: false });
    },

    renameNotebookById: async (notebookId, title) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const state = get();
      const now = new Date().toISOString();
      if (state.notebook.id === notebookId) {
        const updated: Notebook = {
          ...state.notebook,
          title: cleanTitle,
          updatedAt: now,
        };
        set((prev) => ({
          notebook: updated,
          notebookSummaries: upsertNotebookSummaryInList(prev.notebookSummaries, updated),
        }));
        await saveNotebook(updated);
        await flushNotebookSaveQueue();
        return;
      }

      const target = await loadNotebookById(notebookId);
      if (!target) return;
      const updated: Notebook = {
        ...target,
        title: cleanTitle,
        updatedAt: now,
      };
      await saveNotebook(updated);
      await flushNotebookSaveQueue();
      await get().refreshNotebookSummaries();
    },

    switchToNotebook: async (notebookId) => {
      const state = get();
      if (notebookId === state.notebook.id) return;

      await saveNotebook(state.notebook);
      await flushNotebookSaveQueue();

      const target = await loadNotebookById(notebookId);
      if (!target) return;

      const summaries = await listNotebookSummaries();
      const activeGraphPageId = resolveActiveGraphPage(target, null)?.id ?? null;
      const activeRuledPageId = resolveActiveRuledPage(target, null)?.id ?? null;

      set((prev) => {
        const nextState = {
          ...prev,
          notebook: target,
          notebookSummaries: upsertNotebookSummaryInList(summaries, target),
          activeGraphPageId,
          activeRuledPageId,
          undoStack: [],
          redoStack: [],
          selectedPointId: null,
          selectedTableRowId: null,
          selectedObjectIds: [],
          editingTextId: null,
          selectedAnalysisEquationId: null,
          analysisHiddenItems: {},
          traceState: { equationId: null, x: null, y: null, pinned: false },
          gradientToolState: {
            p1: null,
            p2: null,
            snapMode: 'curve-or-grid' as const,
            visible: true,
            equationId: null,
          },
          tangentToolState: {
            equationId: null,
            x: null,
            showTangent: true,
            showNormal: true,
          },
          solverOverlay: { points: [], horizontalTargetY: null },
          saveError: null,
        };
        persistPrefs(nextState);
        return nextState;
      });
      get().fitPanelPage('graph');
      get().applyWritingFitMode({ preserveScroll: false });
    },

    deleteNotebookById: async (notebookId) => {
      const state = get();
      const all = await listAllNotebooks();
      if (all.length <= 1) {
        return false;
      }

      await flushNotebookSaveQueue();
      await deleteNotebookFromDb(notebookId);

      const remaining = all.filter((n) => n.id !== notebookId);
      if (state.notebook.id === notebookId) {
        const fallback = remaining[0];
        if (!fallback) return false;
        const activeGraphPageId = resolveActiveGraphPage(fallback, null)?.id ?? null;
        const activeRuledPageId = resolveActiveRuledPage(fallback, null)?.id ?? null;
        set((prev) => {
          const nextState = {
            ...prev,
            notebook: fallback,
            notebookSummaries: remaining.map(summarizeNotebook),
            activeGraphPageId,
            activeRuledPageId,
            undoStack: [],
            redoStack: [],
            selectedPointId: null,
            selectedTableRowId: null,
            selectedObjectIds: [],
            editingTextId: null,
            selectedAnalysisEquationId: null,
            analysisHiddenItems: {},
            solverOverlay: { points: [], horizontalTargetY: null },
          };
          persistPrefs(nextState);
          return nextState;
        });
        get().fitPanelPage('graph');
        get().applyWritingFitMode({ preserveScroll: false });
      } else {
        set({
          notebookSummaries: remaining.map(summarizeNotebook),
        });
      }
      return true;
    },

    addNotebookPage: (kind, customPage, insertIndex) => {
      const state = get();
      const nextNum = state.notebook.pages.length + 1;
      const newPage: BookletPage =
        customPage ??
        (kind === 'graph'
          ? createBlankGraphPage(nextNum)
          : createBlankRuledPage(nextNum));

      const insertIdx =
        typeof insertIndex === 'number' && Number.isFinite(insertIndex)
          ? Math.max(0, Math.min(state.notebook.pages.length, Math.round(insertIndex)))
          : state.notebook.pages.length;
      const cmd = createAddPageCommand(
        newPage,
        insertIdx,
        `Add ${newPage.kind === 'graph' ? 'graph' : 'ruled'} page`,
      );
      const nextPageViews = { ...state.pageViewsById };
      if (state.activeGraphPageId) nextPageViews[state.activeGraphPageId] = state.views.graph;
      if (state.activeRuledPageId) nextPageViews[state.activeRuledPageId] = state.views.writing;
      get().executeNotebookCommand(cmd);

      if (newPage.kind === 'graph') {
        set({
          activeGraphPageId: newPage.id,
          activePageKind: 'graph',
          pageViewsById: nextPageViews,
          selectedPointId: null,
          selectedTableRowId: null,
          selectedObjectIds: [],
        });
        get().fitPanelPage('graph');
      } else {
        set({
          activeRuledPageId: newPage.id,
          activePageKind: 'writing',
          pageViewsById: nextPageViews,
          selectedObjectIds: [],
        });
        get().applyWritingFitMode({ preserveScroll: false });
      }
    },

    duplicateNotebookPage: (pageId) => {
      const state = get();
      const source = state.notebook.pages.find((p) => p.id === pageId);
      if (!source) return;
      const cmd = createDuplicatePageCommand(source);
      const prevIds = new Set(state.notebook.pages.map((p) => p.id));
      get().executeNotebookCommand(cmd);

      const added = get().notebook.pages.find((p) => !prevIds.has(p.id));
      if (added) {
        if (added.kind === 'graph') {
          set({ activeGraphPageId: added.id, activePageKind: 'graph' });
          get().fitPanelPage('graph');
        } else {
          set({ activeRuledPageId: added.id, activePageKind: 'writing' });
          get().applyWritingFitMode({ preserveScroll: false });
        }
      }
    },

    deleteNotebookPage: (pageId) => {
      const state = get();
      if (state.notebook.pages.length <= 1) return false;
      const index = state.notebook.pages.findIndex((p) => p.id === pageId);
      if (index < 0) return false;
      const target = state.notebook.pages[index];
      const cmd = createDeletePageCommand(target, index);
      get().executeNotebookCommand(cmd);
      return true;
    },

    reorderNotebookPages: (nextOrderIds) => {
      const state = get();
      const prevOrderIds = state.notebook.pages.map((p) => p.id);
      if (
        prevOrderIds.length === nextOrderIds.length &&
        prevOrderIds.every((id, i) => id === nextOrderIds[i])
      ) {
        return;
      }
      const cmd = createReorderPagesCommand(prevOrderIds, nextOrderIds);
      get().executeNotebookCommand(cmd);
    },

    exportCompleteProjectJson: async () => {
      const state = get();
      await saveNotebook(state.notebook);
      await flushNotebookSaveQueue();

      const storedNotebooks = await listAllNotebooks();
      const byId = new Map<string, Notebook>();
      for (const nb of storedNotebooks) {
        byId.set(nb.id, nb);
      }
      byId.set(state.notebook.id, state.notebook);
      const notebooks = Array.from(byId.values());

      const jsonText = serializeProjectBackup({
        notebooks,
        activeNotebookId: state.notebook.id,
        preferences: buildPreferencesSnapshot(state),
        referenceDoc: state.referenceDoc,
        referenceBytes: state.referenceBytes,
      });
      return {
        jsonText,
        notebookCount: notebooks.length,
        hasReference: Boolean(state.referenceDoc && state.referenceBytes),
      };
    },

    importCompleteProjectJson: async (jsonText) => {
      const parsed = parseAndValidateProjectBackup(jsonText);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      const restored = parsed.value;
      await replaceAllAppStorage({
        notebooks: restored.notebooks,
        preferences: restored.preferences,
        reference: restored.reference,
      });

      const activeNotebook =
        restored.notebooks.find((n) => n.id === restored.activeNotebookId) ??
        restored.notebooks[0];
      const pxPerMm = restored.preferences.pxPerMm || DEFAULT_PX_PER_MM;

      set((prev) => ({
        notebook: activeNotebook,
        notebookSummaries: restored.notebooks.map(summarizeNotebook),
        activeGraphPageId: resolveActiveGraphPage(activeNotebook, null)?.id ?? null,
        activeRuledPageId: resolveActiveRuledPage(activeNotebook, null)?.id ?? null,
        undoStack: [],
        redoStack: [],
        pxPerMm,
        views: {
          graph: { ...prev.views.graph, pxPerMm },
          writing: { ...prev.views.writing, pxPerMm },
        },
        layout: restored.preferences.layout,
        dock: restored.preferences.dock,
        appearance: restored.preferences.appearance,
        inkSettings: restored.preferences.ink ?? createDefaultInkSettings(),
        referenceDoc: restored.reference ? restored.reference.record : null,
        referenceBytes: restored.reference ? restored.reference.bytes : null,
        referenceWarning: null,
        referenceError: null,
        referenceUndoStack: [],
        referenceRedoStack: [],
        pdfSelectedAnnotationIds: [],
        pdfActiveCommentId: null,
        pdfEditingAnnotationId: null,
        selectedPointId: null,
        selectedTableRowId: null,
        selectedObjectIds: [],
        editingTextId: null,
        selectedAnalysisEquationId: null,
        analysisHiddenItems: {},
        solverOverlay: { points: [], horizontalTargetY: null },
        saveError: null,
      }));

      get().fitPanelPage('graph');
      get().applyWritingFitMode({ preserveScroll: false });

      return {
        ok: true,
        notebookCount: restored.notebooks.length,
        hasReference: Boolean(restored.reference),
      };
    },

    clearAllAppData: async () => {
      const { notebook: fresh, preferences: freshPrefs } = await clearAllAppStorage();
      set((prev) => ({
        notebook: fresh,
        notebookSummaries: [summarizeNotebook(fresh)],
        activeGraphPageId: resolveActiveGraphPage(fresh, null)?.id ?? null,
        activeRuledPageId: resolveActiveRuledPage(fresh, null)?.id ?? null,
        undoStack: [],
        redoStack: [],
        pxPerMm: freshPrefs.pxPerMm,
        views: {
          graph: { ...prev.views.graph, pxPerMm: freshPrefs.pxPerMm },
          writing: { ...prev.views.writing, pxPerMm: freshPrefs.pxPerMm },
        },
        layout: freshPrefs.layout,
        dock: freshPrefs.dock,
        appearance: freshPrefs.appearance,
        inkSettings: freshPrefs.ink ?? createDefaultInkSettings(),
        referenceDoc: null,
        referenceBytes: null,
        referenceWarning: null,
        referenceError: null,
        referenceUndoStack: [],
        referenceRedoStack: [],
        pdfSelectedAnnotationIds: [],
        pdfActiveCommentId: null,
        pdfEditingAnnotationId: null,
        selectedPointId: null,
        selectedTableRowId: null,
        selectedObjectIds: [],
        editingTextId: null,
        selectedAnalysisEquationId: null,
        analysisHiddenItems: {},
        traceState: { equationId: null, x: null, y: null, pinned: false },
        gradientToolState: {
          p1: null,
          p2: null,
          snapMode: 'curve-or-grid',
          visible: true,
          equationId: null,
        },
        tangentToolState: {
          equationId: null,
          x: null,
          showTangent: true,
          showNormal: true,
        },
        solverOverlay: { points: [], horizontalTargetY: null },
        saveError: null,
      }));
      get().fitPanelPage('graph');
      get().applyWritingFitMode({ preserveScroll: false });
    },

    openContextMenu: (target, clientX, clientY) =>
      set({
        contextMenu: { target, clientX, clientY },
        openMenuId: null,
      }),

    closeContextMenu: () =>
      set((s) => (s.contextMenu ? { contextMenu: null } : s)),

    openConfirmDialog: (dialog) =>
      set({
        confirmDialog: dialog,
        contextMenu: null,
      }),

    closeConfirmDialog: () =>
      set((s) => (s.confirmDialog ? { confirmDialog: null } : s)),

    executeConfirmDialogAction: () => {
      const dialog = get().confirmDialog;
      if (!dialog) return;
      set({ confirmDialog: null });
      if (dialog.action.kind === 'clear-page') {
        get().clearPageContents(dialog.action.pageId);
      } else if (dialog.action.kind === 'delete-page') {
        get().deleteNotebookPage(dialog.action.pageId);
      }
    },

    openPointEditModal: (pageId, pointId, initialFocus = 'coords') =>
      set({
        pointEditModal: { pageId, pointId, initialFocus },
        contextMenu: null,
      }),

    closePointEditModal: () =>
      set((s) => (s.pointEditModal ? { pointEditModal: null } : s)),

    openPageRenameModal: (pageId) => {
      const page = get().notebook.pages.find((p) => p.id === pageId);
      if (!page) return;
      const currentTitle =
        page.kind === 'ruled' ? page.config.title : (page.config.customTitle ?? '');
      set({
        pageRenameModal: { pageId, currentTitle },
        contextMenu: null,
      });
    },

    closePageRenameModal: () =>
      set((s) => (s.pageRenameModal ? { pageRenameModal: null } : s)),

    setEditingEquationId: (equationId) => set({ editingEquationId: equationId }),

    openEquationForEdit: (equationId) =>
      set({
        editingEquationId: equationId,
        dataDrawerTab: 'equations',
        dataDrawerOpen: true,
        dataDrawerCollapsed: false,
        contextMenu: null,
      }),

    setLastPointerPageMm: (panel, pos) =>
      set((s) => ({
        lastPointerPageMm: {
          ...s.lastPointerPageMm,
          [panel]: pos,
        },
      })),

    clearPageContents: (pageId) => {
      const page = get().notebook.pages.find((p) => p.id === pageId);
      if (!page) return;
      if (page.objects.length === 0 && (page.kind !== 'graph' || (page.dataTable?.rows.length ?? 0) === 0)) {
        return;
      }
      const cmd = createClearPageCommand(
        pageId,
        page.objects,
        page.kind === 'graph' ? page.dataTable : undefined,
        'Clear page',
      );
      get().executeNotebookCommand(cmd);
      set({
        selectedObjectIds: [],
        selectedPointId: null,
        selectedTableRowId: null,
        editingTextId: null,
      });
    },

    renamePageById: (pageId, nextTitle) => {
      const page = get().notebook.pages.find((p) => p.id === pageId);
      if (!page) return;
      const prevTitle =
        page.kind === 'ruled' ? page.config.title : (page.config.customTitle ?? '');
      const cleanNext = nextTitle.trim();
      if (cleanNext === prevTitle) return;
      const cmd = createRenamePageCommand(pageId, prevTitle, cleanNext);
      get().executeNotebookCommand(cmd);
    },

    togglePointProjectionLines: (pageId, pointId) => {
      const gp = getGraphPage(get().notebook, pageId);
      if (!gp) return;
      const pt = gp.objects.find(
        (o): o is PlottedPointObject => o.kind === 'point' && o.id === pointId,
      );
      if (!pt) return;
      const ptMm = anchorToPageMm({ x: pt.x, y: pt.y }, 'graph', gp.config);
      const matchingProjIds = gp.objects
        .filter((o) => {
          if (o.kind !== 'shape' || o.shapeType !== 'projection' || o.locked || o.points.length === 0) {
            return false;
          }
          const projMm = anchorToPageMm(o.points[0], o.anchorSpace, gp.config);
          return Math.hypot(projMm.xMm - ptMm.xMm, projMm.yMm - ptMm.yMm) <= 1.5;
        })
        .map((o) => o.id);

      if (matchingProjIds.length > 0) {
        get().deletePageObjects(pageId, 'Remove projection lines', matchingProjIds);
        return;
      }

      const proj: PageObject = {
        id: `shp-proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'shape',
        zIndex: gp.objects.length + 1,
        createdAt: new Date().toISOString(),
        shapeType: 'projection',
        anchorSpace: 'graph',
        points: [{ x: pt.x, y: pt.y }],
        strokeColor: pt.color,
        strokeWidthMm: 0.45,
        dashStyle: 'dashed',
        fillColor: null,
        fillGradient: null,
        opacity: 0.9,
      };
      get().addPageObjects(pageId, 'Add projection lines', [proj]);
    },

    showPointInDataTable: (pageId, pointId) => {
      const gp = getGraphPage(get().notebook, pageId);
      if (!gp) return;
      const pt = gp.objects.find(
        (o): o is PlottedPointObject => o.kind === 'point' && o.id === pointId,
      );
      if (!pt) return;

      const prevTable = gp.dataTable ?? createDefaultDataTableState();
      if (pt.tableRowId && prevTable.rows.some((r) => r.id === pt.tableRowId)) {
        get().selectTableRow(pageId, pt.tableRowId);
        get().setDataDrawerTab('table');
        return;
      }

      const rowId = `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const newRow: DataTableRow = {
        id: rowId,
        x: formatTableCellNumber(pt.x),
        y: formatTableCellNumber(pt.y),
        xNum: pt.x,
        yNum: pt.y,
        label: pt.label,
        notes: '',
        source: 'manual',
      };
      const nextTable: DataTableState = {
        ...prevTable,
        rows: [...prevTable.rows, newRow],
      };
      const prevPt = clonePageObject(pt);
      const nextPt: PlottedPointObject = { ...pt, tableRowId: rowId };
      const tblCmd = createUpdateDataTableCommand(pageId, 'Add point to data table', prevTable, nextTable);
      const ptCmd = createUpdatePageObjectsCommand(pageId, 'Link point to data table', [prevPt], [nextPt]);
      get().executeNotebookCommand({
        id: `cmd-link-pt-tbl-${Date.now()}`,
        label: 'Show point in data table',
        timestamp: new Date().toISOString(),
        execute: (nb) => ptCmd.execute(tblCmd.execute(nb)),
        undo: (nb) => tblCmd.undo(ptCmd.undo(nb)),
      });
      get().selectTableRow(pageId, rowId);
      get().setDataDrawerTab('table');
    },

    copyDataTableRow: (pageId, rowId) => {
      const gp = getGraphPage(get().notebook, pageId);
      const row = gp?.dataTable?.rows.find((r) => r.id === rowId);
      if (!row) return;
      set({ tableClipboardRow: { ...row } });
    },

    cutDataTableRow: (pageId, rowId) => {
      const gp = getGraphPage(get().notebook, pageId);
      const row = gp?.dataTable?.rows.find((r) => r.id === rowId);
      if (!row) return;
      set({ tableClipboardRow: { ...row } });
      get().deleteDataTableRow(pageId, rowId);
    },

    pasteDataTableRow: (pageId, targetRowId) => {
      const copied = get().tableClipboardRow;
      if (!copied) return;
      get().updateDataTable(pageId, 'Paste table row', (prev) => ({
        ...prev,
        rows: prev.rows.map((r) =>
          r.id === targetRowId
            ? {
                ...r,
                x: copied.x,
                y: copied.y,
                xNum: copied.xNum,
                yNum: copied.yNum,
                label: copied.label,
                notes: copied.notes,
                source: r.source === 'generated' ? 'generated-edited' : 'manual',
              }
            : r,
        ),
      }));
    },

    insertDataTableRowRelative: (pageId, rowId, where) => {
      const newId = `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const blankRow: DataTableRow = {
        id: newId,
        x: '',
        y: '',
        xNum: null,
        yNum: null,
        label: '',
        notes: '',
        source: 'manual',
      };
      get().updateDataTable(
        pageId,
        where === 'above' ? 'Insert table row above' : 'Insert table row below',
        (prev) => {
          const idx = prev.rows.findIndex((r) => r.id === rowId);
          if (idx < 0) return { ...prev, rows: [...prev.rows, blankRow] };
          const nextRows = [...prev.rows];
          nextRows.splice(where === 'above' ? idx : idx + 1, 0, blankRow);
          return { ...prev, rows: nextRows };
        },
      );
      get().selectTableRow(pageId, newId);
    },

    clearDataTableRowCells: (pageId, rowId) => {
      get().updateDataTable(pageId, 'Clear table row cells', (prev) => ({
        ...prev,
        rows: prev.rows.map((r) =>
          r.id === rowId
            ? {
                ...r,
                x: '',
                y: '',
                xNum: null,
                yNum: null,
                label: '',
                notes: '',
                source: r.source === 'generated' ? 'generated-edited' : r.source,
              }
            : r,
        ),
      }));
    },

    deleteDataTableRow: (pageId, rowId) => {
      get().updateDataTable(pageId, 'Delete table row', (prev) => ({
        ...prev,
        rows: prev.rows.filter((r) => r.id !== rowId),
      }));
    },
  };
});

registerActiveViewProvider(() => {
  try {
    return resolveActiveWorkspaceView(useAppStore.getState().layout);
  } catch {
    return 'unknown';
  }
});
