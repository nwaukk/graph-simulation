export const LAYOUT_SCHEMA_VERSION = 3;

export type ViewMode = 'split' | 'graph-only' | 'writing-only' | 'graph-and-solver';

export type ActiveWorkspaceView = 'graph' | 'writing' | 'reference' | 'split';

export type WorkspacePanelKind = 'graph' | 'writing' | 'reference' | 'solver';

export type WorkspaceLayoutPresetId =
  | 'graph-only'
  | 'writing-only'
  | 'reference-only'
  | 'graph-writing'
  | 'reference-writing'
  | 'reference-graph'
  | 'graph-solver';

export type ReferencePlacement = 'left' | 'right' | 'above' | 'below';
export type SplitOrientation = 'horizontal' | 'vertical';

export interface SplitLayoutNode {
  orientation: SplitOrientation;
  panels: readonly [WorkspacePanelKind] | readonly [WorkspacePanelKind, WorkspacePanelKind];
  /** Percentage of the first panel (20–80). Ignored for single-panel layouts. */
  firstPct: number;
}

export interface LayoutSlotRect {
  visible: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LayoutSeparatorSpec {
  orientation: 'vertical' | 'horizontal';
  left: number;
  top: number;
  width: number;
  height: number;
  valueNow: number;
  valueMin: number;
  valueMax: number;
}

export type ReferenceScrollMode = 'single' | 'continuous';
export type WritingFitMode = 'fit-width' | 'fit-page' | 'manual';

export interface ViewPanelPrefs {
  dockCollapsed: boolean;
  optionsBarCollapsed: boolean;
  sidePanelOpen: boolean;
  sidePanelWidthPx: number;
  activeTab: string;
}

export type ReferenceLayoutMode =
  | 'pdf-left'
  | 'pdf-above'
  | 'pdf-both-pages'
  | 'pdf-only'
  | 'pdf-annotate';

export type ReferenceToolGroupId = 'select' | 'mark' | 'add' | 'draw' | 'erase';

export type ReferenceGroupToolId =
  | 'select'
  | 'text-select'
  | 'lasso'
  | 'hand'
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'text'
  | 'sticky-note'
  | 'comment'
  | 'line'
  | 'arrow'
  | 'shape'
  | 'eraser';

export interface ReferenceToolbarPrefs {
  mode: 'read' | 'annotate';
  readingBarCollapsed: boolean;
  annotationBarCollapsed: boolean;
  autoHide: boolean;
  lastToolByGroup: Partial<Record<ReferenceToolGroupId, ReferenceGroupToolId>>;
  recentColors: string[];
}

export type DockPosition = 'left' | 'right' | 'top' | 'bottom' | 'floating';
export type DockOrientation = 'horizontal' | 'vertical';
export type DockDensity = 'compact' | 'expanded';
export type DockToolGroupId =
  | 'select'
  | 'write'
  | 'shapes'
  | 'erase'
  | 'instruments'
  | 'graph';
export type ActiveTool =
  | 'interact'
  | 'hand'
  | 'point'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'line'
  | 'shape'
  | 'text'
  | 'maths-tool'
  | 'trace'
  | 'gradient'
  | 'tangent'
  | 'pointer';

export interface DockRectSize {
  width: number;
  height: number;
}

export interface WindowBounds {
  width: number;
  height: number;
  topInsetPx?: number;
  edgeMarginPx?: number;
}

export interface DockConfig {
  position: DockPosition;
  orientation: DockOrientation;
  density: DockDensity;
  collapsed: boolean;
  floatingPos: { x: number; y: number };
  hiddenGroups: DockToolGroupId[];
  pinnedTools: string[];
  lastUsedByGroup: Partial<Record<DockToolGroupId, string>>;
}

export interface WorkspaceLayoutConfig {
  layoutVersion?: number;
  viewMode: ViewMode;
  activeView?: ActiveWorkspaceView;
  layoutPreset?: WorkspaceLayoutPresetId;
  activePanel?: WorkspacePanelKind;
  referencePlacement?: ReferencePlacement;
  splitOrderSwapped?: boolean;
  maximizedPanel?: WorkspacePanelKind | null;
  focusMode?: boolean;
  referenceScrollMode?: ReferenceScrollMode;
  writingFitMode?: WritingFitMode;
  panelPrefsByView?: Partial<Record<ActiveWorkspaceView, ViewPanelPrefs>>;
  splitSizes: {
    graph: number;
    writing: number;
  };
  hiddenPanels: {
    graph: boolean;
    writing: boolean;
  };
  mobileActiveTab: 'graph' | 'writing' | 'solver' | 'reference';
  referenceOpen?: boolean;
  referenceLayout?: ReferenceLayoutMode;
  referenceBookletFocus?: 'graph' | 'writing';
  referenceSplitPct?: number;
  referenceToolbar?: ReferenceToolbarPrefs;
}

export const WORKSPACE_LAYOUT_PRESETS: ReadonlyArray<{
  id: WorkspaceLayoutPresetId;
  label: string;
  shortLabel: string;
  shortcut?: string;
  isSplit: boolean;
}> = [
  { id: 'graph-only', label: 'Graph', shortLabel: 'Graph', shortcut: 'Alt+1', isSplit: false },
  { id: 'writing-only', label: 'Writing', shortLabel: 'Writing', shortcut: 'Alt+2', isSplit: false },
  { id: 'reference-only', label: 'Reference', shortLabel: 'Ref', shortcut: 'Alt+3', isSplit: false },
  { id: 'graph-writing', label: 'Graph + Writing', shortLabel: 'G + W', shortcut: 'Alt+4', isSplit: true },
  { id: 'reference-writing', label: 'Reference + Writing', shortLabel: 'R + W', shortcut: 'Alt+5', isSplit: true },
  { id: 'reference-graph', label: 'Reference + Graph', shortLabel: 'R + G', shortcut: 'Alt+6', isSplit: true },
  { id: 'graph-solver', label: 'Graph and solver', shortLabel: 'G + S', shortcut: 'Alt+7', isSplit: true },
];

export function createDefaultDockConfig(): DockConfig {
  return {
    position: 'left',
    orientation: 'vertical',
    density: 'compact',
    collapsed: false,
    floatingPos: { x: 20, y: 72 },
    hiddenGroups: [],
    pinnedTools: [],
    lastUsedByGroup: {
      select: 'select-click',
      write: 'write-fountain',
      shapes: 'shape-line',
      erase: 'erase-stroke',
      instruments: 'inst-ruler',
      graph: 'graph-point',
    },
  };
}

export function createDefaultViewPanelPrefs(): Record<ActiveWorkspaceView, ViewPanelPrefs> {
  return {
    graph: {
      dockCollapsed: false,
      optionsBarCollapsed: false,
      sidePanelOpen: false,
      sidePanelWidthPx: 272,
      activeTab: 'pages',
    },
    writing: {
      dockCollapsed: false,
      optionsBarCollapsed: false,
      sidePanelOpen: true,
      sidePanelWidthPx: 280,
      activeTab: 'pages',
    },
    reference: {
      dockCollapsed: false,
      optionsBarCollapsed: false,
      sidePanelOpen: false,
      sidePanelWidthPx: 288,
      activeTab: 'thumbnails',
    },
    split: {
      dockCollapsed: false,
      optionsBarCollapsed: false,
      sidePanelOpen: false,
      sidePanelWidthPx: 272,
      activeTab: 'pages',
    },
  };
}

export function resolveLayoutPreset(layout: WorkspaceLayoutConfig): WorkspaceLayoutPresetId {
  if (
    layout.layoutPreset === 'graph-only' ||
    layout.layoutPreset === 'writing-only' ||
    layout.layoutPreset === 'reference-only' ||
    layout.layoutPreset === 'graph-writing' ||
    layout.layoutPreset === 'reference-writing' ||
    layout.layoutPreset === 'reference-graph' ||
    layout.layoutPreset === 'graph-solver'
  ) {
    return layout.layoutPreset;
  }

  // Derive cleanly from legacy v1/v2 fields
  if (layout.referenceOpen) {
    if (layout.referenceLayout === 'pdf-only' || layout.referenceLayout === 'pdf-annotate') {
      return 'reference-only';
    }
    return layout.referenceBookletFocus === 'writing'
      ? 'reference-writing'
      : 'reference-graph';
  }
  if (layout.viewMode === 'graph-only') return 'graph-only';
  if (layout.viewMode === 'writing-only') return 'writing-only';
  if (layout.viewMode === 'graph-and-solver') return 'graph-solver';
  if (layout.activeView === 'reference') return 'reference-only';
  if (layout.activeView === 'graph') return 'graph-only';
  if (layout.activeView === 'writing') return 'writing-only';
  return 'graph-writing';
}

export function resolveActiveWorkspaceView(layout: WorkspaceLayoutConfig): ActiveWorkspaceView {
  const preset = resolveLayoutPreset(layout);
  if (preset === 'graph-only') return 'graph';
  if (preset === 'writing-only') return 'writing';
  if (preset === 'reference-only') return 'reference';
  return 'split';
}

/**
 * Single data-driven layout spec builder for every single and split layout.
 * No separate hard-coded screen branches needed.
 */
export function buildLayoutSpec(layout: WorkspaceLayoutConfig): SplitLayoutNode {
  const preset = resolveLayoutPreset(layout);
  const placement: ReferencePlacement =
    layout.referencePlacement === 'right' ||
    layout.referencePlacement === 'above' ||
    layout.referencePlacement === 'below'
      ? layout.referencePlacement
      : 'left';
  const swapped = Boolean(layout.splitOrderSwapped);
  const bookletSplit = sanitizeSplitSizes(layout.splitSizes);
  const refPct = sanitizeFiniteNumber(layout.referenceSplitPct, 50, 20, 80);

  let node: SplitLayoutNode;

  switch (preset) {
    case 'graph-only':
      node = { orientation: 'horizontal', panels: ['graph'], firstPct: 100 };
      break;
    case 'writing-only':
      node = { orientation: 'horizontal', panels: ['writing'], firstPct: 100 };
      break;
    case 'reference-only':
      node = { orientation: 'horizontal', panels: ['reference'], firstPct: 100 };
      break;
    case 'graph-solver':
      node = {
        orientation: 'horizontal',
        panels: swapped ? ['solver', 'graph'] : ['graph', 'solver'],
        firstPct: swapped ? sanitizeFiniteNumber(bookletSplit.writing, 50, 20, 80) : sanitizeFiniteNumber(bookletSplit.graph, 50, 20, 80),
      };
      break;
    case 'reference-writing':
    case 'reference-graph': {
      const other: WorkspacePanelKind = preset === 'reference-writing' ? 'writing' : 'graph';
      const orientation: SplitOrientation =
        placement === 'above' || placement === 'below' ? 'vertical' : 'horizontal';
      const refFirst = placement === 'left' || placement === 'above';
      const effectiveRefFirst = swapped ? !refFirst : refFirst;
      node = {
        orientation,
        panels: effectiveRefFirst ? ['reference', other] : [other, 'reference'],
        firstPct: effectiveRefFirst
          ? refPct
          : Math.round((100 - refPct) * 10) / 10,
      };
      break;
    }
    case 'graph-writing':
    default:
      node = {
        orientation: 'horizontal',
        panels: swapped ? ['writing', 'graph'] : ['graph', 'writing'],
        firstPct: swapped
          ? sanitizeFiniteNumber(bookletSplit.writing, 50, 20, 80)
          : sanitizeFiniteNumber(bookletSplit.graph, 50, 20, 80),
      };
      break;
  }

  // Support double-clicking any split panel header to maximise & restore
  if (
    layout.maximizedPanel &&
    node.panels.length === 2 &&
    (node.panels[0] === layout.maximizedPanel || node.panels[1] === layout.maximizedPanel)
  ) {
    return {
      orientation: node.orientation,
      panels: [layout.maximizedPanel],
      firstPct: 100,
    };
  }

  return node;
}

/**
 * Pure geometry solver converting a SplitLayoutNode into exact absolute rects
 * for all 4 persistently mounted panels plus an optional resize separator.
 */
export function computeSplitSlotRects(
  spec: SplitLayoutNode,
  stageWidth: number,
  stageHeight: number,
  separatorPx: number,
  lastGoodSizes: Record<WorkspacePanelKind, { width: number; height: number }>,
): {
  slots: Record<WorkspacePanelKind, LayoutSlotRect>;
  separator: LayoutSeparatorSpec | null;
} {
  const W = Math.max(240, Math.round(sanitizeFiniteNumber(stageWidth, 1200, 240, 16384)));
  const H = Math.max(240, Math.round(sanitizeFiniteNumber(stageHeight, 720, 240, 16384)));
  const sep = Math.max(4, Math.min(20, Math.round(separatorPx)));

  const hidden = (id: WorkspacePanelKind): LayoutSlotRect => ({
    visible: false,
    left: 0,
    top: 0,
    width: Math.max(240, Math.round(sanitizeFiniteNumber(lastGoodSizes[id]?.width, 480, 240, 16384))),
    height: Math.max(240, Math.round(sanitizeFiniteNumber(lastGoodSizes[id]?.height, 480, 240, 16384))),
  });

  const slots: Record<WorkspacePanelKind, LayoutSlotRect> = {
    graph: hidden('graph'),
    writing: hidden('writing'),
    reference: hidden('reference'),
    solver: hidden('solver'),
  };

  if (spec.panels.length === 1) {
    const only = spec.panels[0];
    slots[only] = { visible: true, left: 0, top: 0, width: W, height: H };
    return { slots, separator: null };
  }

  const [first, second] = spec.panels;
  const pct = Math.max(20, Math.min(80, sanitizeFiniteNumber(spec.firstPct, 50, 20, 80)));

  if (spec.orientation === 'vertical') {
    const usableH = Math.max(240, H - sep);
    const firstH = Math.max(120, Math.min(usableH - 120, Math.round((usableH * pct) / 100)));
    const secondH = Math.max(120, usableH - firstH);
    slots[first] = { visible: true, left: 0, top: 0, width: W, height: firstH };
    slots[second] = { visible: true, left: 0, top: firstH + sep, width: W, height: secondH };
    return {
      slots,
      separator: {
        orientation: 'horizontal',
        left: 0,
        top: firstH,
        width: W,
        height: sep,
        valueNow: Math.round(pct),
        valueMin: 20,
        valueMax: 80,
      },
    };
  }

  const usableW = Math.max(240, W - sep);
  const firstW = Math.max(120, Math.min(usableW - 120, Math.round((usableW * pct) / 100)));
  const secondW = Math.max(120, usableW - firstW);
  slots[first] = { visible: true, left: 0, top: 0, width: firstW, height: H };
  slots[second] = { visible: true, left: firstW + sep, top: 0, width: secondW, height: H };
  return {
    slots,
    separator: {
      orientation: 'vertical',
      left: firstW,
      top: 0,
      width: sep,
      height: H,
      valueNow: Math.round(pct),
      valueMin: 20,
      valueMax: 80,
    },
  };
}

/**
 * Single source of truth for which panel is currently active inside the layout.
 */
export function resolveActivePanel(
  layout: WorkspaceLayoutConfig,
  fallbackPageKind: 'graph' | 'writing' = 'graph',
): WorkspacePanelKind {
  const spec = buildLayoutSpec(layout);
  if (layout.activePanel && (spec.panels as ReadonlyArray<WorkspacePanelKind>).includes(layout.activePanel)) {
    return layout.activePanel;
  }
  if ((spec.panels as ReadonlyArray<WorkspacePanelKind>).includes(fallbackPageKind)) {
    return fallbackPageKind;
  }
  return spec.panels[0];
}

/**
 * Maps an active panel to the tool-dock domain so Writing and Reference never
 * display Graph-only tools.
 */
export function resolveToolDockDomain(panel: WorkspacePanelKind): 'graph' | 'writing' | 'reference' {
  if (panel === 'reference') return 'reference';
  if (panel === 'writing') return 'writing';
  return 'graph';
}

/**
 * Single source of truth for displayed zoom percentage across ToolDock,
 * TopBar, StatusBar and every Panel Header.
 */
export function getPanelZoomPct(
  panel: WorkspacePanelKind,
  views: { graph: { zoom: number }; writing: { zoom: number } },
  referenceZoom: number,
): number {
  const raw =
    panel === 'reference'
      ? referenceZoom
      : panel === 'writing'
        ? views.writing.zoom
        : views.graph.zoom;
  const safe = Number.isFinite(raw) && raw > 0 ? raw : 1;
  return Math.round(safe * 100);
}

export function getViewPanelPrefs(
  layout: WorkspaceLayoutConfig,
  view: ActiveWorkspaceView,
): ViewPanelPrefs {
  const defaults = createDefaultViewPanelPrefs()[view];
  const saved = layout.panelPrefsByView?.[view];
  if (!saved) return defaults;
  return {
    dockCollapsed: typeof saved.dockCollapsed === 'boolean' ? saved.dockCollapsed : defaults.dockCollapsed,
    optionsBarCollapsed:
      typeof saved.optionsBarCollapsed === 'boolean'
        ? saved.optionsBarCollapsed
        : defaults.optionsBarCollapsed,
    sidePanelOpen: typeof saved.sidePanelOpen === 'boolean' ? saved.sidePanelOpen : defaults.sidePanelOpen,
    sidePanelWidthPx:
      typeof saved.sidePanelWidthPx === 'number' && Number.isFinite(saved.sidePanelWidthPx)
        ? Math.max(220, Math.min(440, Math.round(saved.sidePanelWidthPx)))
        : defaults.sidePanelWidthPx,
    activeTab: typeof saved.activeTab === 'string' && saved.activeTab ? saved.activeTab : defaults.activeTab,
  };
}

export function createDefaultReferenceToolbarPrefs(): ReferenceToolbarPrefs {
  return {
    mode: 'read',
    readingBarCollapsed: false,
    annotationBarCollapsed: false,
    autoHide: false,
    lastToolByGroup: {
      select: 'select',
      mark: 'pen',
      add: 'text',
      draw: 'line',
      erase: 'eraser',
    },
    recentColors: [],
  };
}

const VALID_REF_GROUP_TOOLS: Record<ReferenceToolGroupId, ReadonlyArray<ReferenceGroupToolId>> = {
  select: ['select', 'text-select', 'lasso', 'hand'],
  mark: ['pen', 'pencil', 'highlighter'],
  add: ['text', 'sticky-note', 'comment'],
  draw: ['line', 'arrow', 'shape'],
  erase: ['eraser'],
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export function recordRecentColor(colors: ReadonlyArray<string>, hex: string, max = 6): string[] {
  const trimmed = hex.trim().toUpperCase();
  if (!HEX_COLOR_RE.test(trimmed)) return [...colors].slice(0, max);
  const next = [trimmed, ...colors.map((c) => c.trim().toUpperCase()).filter((c) => c !== trimmed && HEX_COLOR_RE.test(c))];
  return next.slice(0, max);
}

export function sanitizeReferenceToolbarPrefs(raw: unknown): ReferenceToolbarPrefs {
  const defaults = createDefaultReferenceToolbarPrefs();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const rec = raw as Record<string, unknown>;
  const mode: 'read' | 'annotate' = rec.mode === 'annotate' ? 'annotate' : 'read';
  const rawLast =
    rec.lastToolByGroup && typeof rec.lastToolByGroup === 'object'
      ? (rec.lastToolByGroup as Record<string, unknown>)
      : {};
  const lastToolByGroup: Partial<Record<ReferenceToolGroupId, ReferenceGroupToolId>> = {
    ...defaults.lastToolByGroup,
  };
  (Object.keys(VALID_REF_GROUP_TOOLS) as ReferenceToolGroupId[]).forEach((group) => {
    const candidate = rawLast[group];
    if (
      typeof candidate === 'string' &&
      (VALID_REF_GROUP_TOOLS[group] as ReadonlyArray<string>).includes(candidate)
    ) {
      lastToolByGroup[group] = candidate as ReferenceGroupToolId;
    }
  });
  const recentColors = Array.isArray(rec.recentColors)
    ? rec.recentColors
        .filter((c): c is string => typeof c === 'string' && HEX_COLOR_RE.test(c.trim()))
        .map((c) => c.trim().toUpperCase())
        .filter((c, i, arr) => arr.indexOf(c) === i)
        .slice(0, 6)
    : [];

  return {
    mode,
    readingBarCollapsed: rec.readingBarCollapsed === true,
    annotationBarCollapsed: rec.annotationBarCollapsed === true,
    autoHide: rec.autoHide === true,
    lastToolByGroup,
    recentColors,
  };
}

export function getReferenceToolbarPrefs(layout: WorkspaceLayoutConfig): ReferenceToolbarPrefs {
  if (!layout.referenceToolbar) return createDefaultReferenceToolbarPrefs();
  return sanitizeReferenceToolbarPrefs(layout.referenceToolbar);
}

/**
 * Alt+T behaviour: if any Reference bar is currently visible, collapse both;
 * otherwise restore the Reading bar (and Annotation bar when in Annotate mode).
 */
export function toggleReferenceToolbarBarsState(
  prefs: ReferenceToolbarPrefs,
): ReferenceToolbarPrefs {
  const readingVisible = !prefs.readingBarCollapsed;
  const annotateVisible = prefs.mode === 'annotate' && !prefs.annotationBarCollapsed;
  if (readingVisible || annotateVisible) {
    return {
      ...prefs,
      readingBarCollapsed: true,
      annotationBarCollapsed: true,
    };
  }
  return {
    ...prefs,
    readingBarCollapsed: false,
    annotationBarCollapsed: prefs.mode === 'annotate' ? false : prefs.annotationBarCollapsed,
  };
}

export function createDefaultWorkspaceLayout(): WorkspaceLayoutConfig {
  return {
    layoutVersion: LAYOUT_SCHEMA_VERSION,
    viewMode: 'split',
    activeView: 'split',
    layoutPreset: 'graph-writing',
    activePanel: 'graph',
    referencePlacement: 'left',
    splitOrderSwapped: false,
    maximizedPanel: null,
    focusMode: false,
    referenceScrollMode: 'single',
    panelPrefsByView: createDefaultViewPanelPrefs(),
    splitSizes: {
      graph: 50,
      writing: 50,
    },
    hiddenPanels: {
      graph: false,
      writing: false,
    },
    mobileActiveTab: 'graph',
    referenceOpen: false,
    referenceLayout: 'pdf-left',
    referenceBookletFocus: 'graph',
    referenceSplitPct: 50,
    referenceToolbar: createDefaultReferenceToolbarPrefs(),
    writingFitMode: 'fit-width',
  };
}

export function resolveWritingFitMode(layout: WorkspaceLayoutConfig): WritingFitMode {
  return layout.writingFitMode === 'fit-page' || layout.writingFitMode === 'manual'
    ? layout.writingFitMode
    : 'fit-width';
}

const VALID_VIEW_MODES: ReadonlyArray<ViewMode> = [
  'split',
  'graph-only',
  'writing-only',
  'graph-and-solver',
];
const VALID_ACTIVE_VIEWS: ReadonlyArray<ActiveWorkspaceView> = [
  'graph',
  'writing',
  'reference',
  'split',
];
const VALID_LAYOUT_PRESETS: ReadonlyArray<WorkspaceLayoutPresetId> = [
  'graph-only',
  'writing-only',
  'reference-only',
  'graph-writing',
  'reference-writing',
  'reference-graph',
  'graph-solver',
];
const VALID_PANEL_KINDS: ReadonlyArray<WorkspacePanelKind> = [
  'graph',
  'writing',
  'reference',
  'solver',
];
const VALID_REF_PLACEMENTS: ReadonlyArray<ReferencePlacement> = [
  'left',
  'right',
  'above',
  'below',
];
const VALID_REF_LAYOUTS: ReadonlyArray<ReferenceLayoutMode> = [
  'pdf-left',
  'pdf-above',
  'pdf-both-pages',
  'pdf-only',
  'pdf-annotate',
];
const VALID_MOBILE_TABS: ReadonlyArray<WorkspaceLayoutConfig['mobileActiveTab']> = [
  'graph',
  'writing',
  'solver',
  'reference',
];

export function sanitizeFiniteNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeSplitSizes(raw: unknown): { graph: number; writing: number } {
  if (!raw || typeof raw !== 'object') {
    return { graph: 50, writing: 50 };
  }
  const obj = raw as Record<string, unknown>;
  const gRaw = obj.graph;
  const wRaw = obj.writing;
  if (
    typeof gRaw !== 'number' ||
    typeof wRaw !== 'number' ||
    !Number.isFinite(gRaw) ||
    !Number.isFinite(wRaw) ||
    gRaw <= 0 ||
    wRaw <= 0
  ) {
    return { graph: 50, writing: 50 };
  }
  const total = gRaw + wRaw;
  if (!Number.isFinite(total) || total <= 0) {
    return { graph: 50, writing: 50 };
  }
  const graph = Math.max(15, Math.min(85, Math.round((gRaw / total) * 1000) / 10));
  return {
    graph,
    writing: Math.round((100 - graph) * 10) / 10,
  };
}

export function sanitizePanelSize(
  width: number,
  height: number,
): { width: number; height: number } | null {
  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }
  return {
    width: Math.max(1, Math.min(16384, width)),
    height: Math.max(1, Math.min(16384, height)),
  };
}

export interface SanitizeLayoutResult {
  layout: WorkspaceLayoutConfig;
  migrated: boolean;
  recovered: boolean;
}

export function sanitizeWorkspaceLayout(raw: unknown): SanitizeLayoutResult {
  const defaults = createDefaultWorkspaceLayout();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { layout: defaults, migrated: true, recovered: raw !== undefined && raw !== null };
  }

  const rec = raw as Record<string, unknown>;
  let recovered = false;
  const version = typeof rec.layoutVersion === 'number' ? rec.layoutVersion : 0;
  const migrated = version < LAYOUT_SCHEMA_VERSION;

  const viewMode: ViewMode = VALID_VIEW_MODES.includes(rec.viewMode as ViewMode)
    ? (rec.viewMode as ViewMode)
    : (rec.viewMode !== undefined ? (recovered = true, defaults.viewMode) : defaults.viewMode);

  const splitSizes = sanitizeSplitSizes(rec.splitSizes);
  if (rec.splitSizes !== undefined && typeof rec.splitSizes !== 'object') {
    recovered = true;
  }

  const rawHidden = rec.hiddenPanels && typeof rec.hiddenPanels === 'object'
    ? (rec.hiddenPanels as Record<string, unknown>)
    : {};
  let hideGraph = rawHidden.graph === true;
  let hideWriting = rawHidden.writing === true;
  if (hideGraph && hideWriting) {
    hideGraph = false;
    hideWriting = false;
    recovered = true;
  }

  const referenceOpen = typeof rec.referenceOpen === 'boolean' ? rec.referenceOpen : false;
  const referenceLayout: ReferenceLayoutMode = VALID_REF_LAYOUTS.includes(
    rec.referenceLayout as ReferenceLayoutMode,
  )
    ? (rec.referenceLayout as ReferenceLayoutMode)
    : (rec.referenceLayout !== undefined
        ? (recovered = true, defaults.referenceLayout ?? 'pdf-left')
        : defaults.referenceLayout ?? 'pdf-left');

  const referenceBookletFocus: 'graph' | 'writing' =
    rec.referenceBookletFocus === 'writing' ? 'writing' : 'graph';

  const referenceSplitPct = sanitizeFiniteNumber(rec.referenceSplitPct, 50, 20, 80);
  if (
    rec.referenceSplitPct !== undefined &&
    (typeof rec.referenceSplitPct !== 'number' || !Number.isFinite(rec.referenceSplitPct))
  ) {
    recovered = true;
  }

  const mobileActiveTab: WorkspaceLayoutConfig['mobileActiveTab'] = VALID_MOBILE_TABS.includes(
    rec.mobileActiveTab as WorkspaceLayoutConfig['mobileActiveTab'],
  )
    ? (rec.mobileActiveTab as WorkspaceLayoutConfig['mobileActiveTab'])
    : (rec.mobileActiveTab !== undefined
        ? (recovered = true, defaults.mobileActiveTab)
        : defaults.mobileActiveTab);

  const candidateActiveView: ActiveWorkspaceView | undefined = VALID_ACTIVE_VIEWS.includes(
    rec.activeView as ActiveWorkspaceView,
  )
    ? (rec.activeView as ActiveWorkspaceView)
    : undefined;
  if (rec.activeView !== undefined && !candidateActiveView) {
    recovered = true;
  }

  const candidatePreset: WorkspaceLayoutPresetId | undefined = VALID_LAYOUT_PRESETS.includes(
    rec.layoutPreset as WorkspaceLayoutPresetId,
  )
    ? (rec.layoutPreset as WorkspaceLayoutPresetId)
    : undefined;
  if (rec.layoutPreset !== undefined && !candidatePreset) {
    recovered = true;
  }

  const referencePlacement: ReferencePlacement = VALID_REF_PLACEMENTS.includes(
    rec.referencePlacement as ReferencePlacement,
  )
    ? (rec.referencePlacement as ReferencePlacement)
    : referenceLayout === 'pdf-above'
      ? 'above'
      : 'left';

  const candidateActivePanel: WorkspacePanelKind | undefined = VALID_PANEL_KINDS.includes(
    rec.activePanel as WorkspacePanelKind,
  )
    ? (rec.activePanel as WorkspacePanelKind)
    : undefined;

  const maximizedPanel: WorkspacePanelKind | null = VALID_PANEL_KINDS.includes(
    rec.maximizedPanel as WorkspacePanelKind,
  )
    ? (rec.maximizedPanel as WorkspacePanelKind)
    : null;

  const partialLayout: WorkspaceLayoutConfig = {
    layoutVersion: LAYOUT_SCHEMA_VERSION,
    viewMode,
    activeView: candidateActiveView,
    layoutPreset: candidatePreset,
    activePanel: candidateActivePanel,
    referencePlacement,
    splitOrderSwapped: rec.splitOrderSwapped === true,
    maximizedPanel,
    focusMode: Boolean(rec.focusMode),
    referenceScrollMode: rec.referenceScrollMode === 'continuous' ? 'continuous' : 'single',
    writingFitMode:
      rec.writingFitMode === 'fit-page' || rec.writingFitMode === 'manual'
        ? rec.writingFitMode
        : 'fit-width',
    splitSizes,
    hiddenPanels: { graph: hideGraph, writing: hideWriting },
    mobileActiveTab,
    referenceOpen,
    referenceLayout,
    referenceBookletFocus,
    referenceSplitPct,
    referenceToolbar: rec.referenceToolbar
      ? sanitizeReferenceToolbarPrefs(rec.referenceToolbar)
      : {
          ...createDefaultReferenceToolbarPrefs(),
          mode: referenceLayout === 'pdf-annotate' ? 'annotate' : 'read',
        },
  };

  const resolvedPreset = resolveLayoutPreset(partialLayout);
  partialLayout.layoutPreset = resolvedPreset;
  partialLayout.activeView = resolveActiveWorkspaceView(partialLayout);

  // Keep legacy fields coherent with layoutPreset
  switch (resolvedPreset) {
    case 'graph-only':
      partialLayout.referenceOpen = false;
      partialLayout.viewMode = 'graph-only';
      partialLayout.hiddenPanels = { graph: false, writing: true };
      break;
    case 'writing-only':
      partialLayout.referenceOpen = false;
      partialLayout.viewMode = 'writing-only';
      partialLayout.hiddenPanels = { graph: true, writing: false };
      break;
    case 'reference-only':
      partialLayout.referenceOpen = true;
      partialLayout.referenceLayout = 'pdf-only';
      partialLayout.hiddenPanels = { graph: false, writing: false };
      break;
    case 'reference-writing':
      partialLayout.referenceOpen = true;
      partialLayout.referenceBookletFocus = 'writing';
      partialLayout.referenceLayout = referencePlacement === 'above' || referencePlacement === 'below' ? 'pdf-above' : 'pdf-left';
      partialLayout.hiddenPanels = { graph: false, writing: false };
      break;
    case 'reference-graph':
      partialLayout.referenceOpen = true;
      partialLayout.referenceBookletFocus = 'graph';
      partialLayout.referenceLayout = referencePlacement === 'above' || referencePlacement === 'below' ? 'pdf-above' : 'pdf-left';
      partialLayout.hiddenPanels = { graph: false, writing: false };
      break;
    case 'graph-solver':
      partialLayout.referenceOpen = false;
      partialLayout.viewMode = 'graph-and-solver';
      partialLayout.hiddenPanels = { graph: false, writing: false };
      break;
    case 'graph-writing':
    default:
      partialLayout.referenceOpen = false;
      partialLayout.viewMode = 'split';
      partialLayout.hiddenPanels = { graph: false, writing: false };
      break;
  }

  partialLayout.activePanel = resolveActivePanel(partialLayout);

  const defaultPrefs = createDefaultViewPanelPrefs();
  const rawPrefsByView =
    rec.panelPrefsByView && typeof rec.panelPrefsByView === 'object'
      ? (rec.panelPrefsByView as Partial<Record<ActiveWorkspaceView, ViewPanelPrefs>>)
      : undefined;
  const panelPrefsByView = createDefaultViewPanelPrefs();
  for (const v of VALID_ACTIVE_VIEWS) {
    panelPrefsByView[v] = getViewPanelPrefs(
      { ...partialLayout, panelPrefsByView: rawPrefsByView ?? defaultPrefs },
      v,
    );
  }
  partialLayout.panelPrefsByView = panelPrefsByView;

  return { layout: partialLayout, migrated, recovered };
}

export function clampFloatingDockPosition(
  pos: { x: number; y: number },
  dockSize: DockRectSize,
  bounds: WindowBounds,
): { x: number; y: number } {
  const margin = bounds.edgeMarginPx ?? 8;
  const topInset = bounds.topInsetPx ?? 64;

  const safeW = Number.isFinite(bounds.width) && bounds.width > 0 ? bounds.width : 1024;
  const safeH = Number.isFinite(bounds.height) && bounds.height > 0 ? bounds.height : 768;
  const safeX = Number.isFinite(pos.x) ? pos.x : margin;
  const safeY = Number.isFinite(pos.y) ? pos.y : topInset;

  const minX = margin;
  const maxX = Math.max(minX, safeW - dockSize.width - margin);

  const minY = Math.max(margin, topInset);
  const maxY = Math.max(minY, safeH - dockSize.height - margin);

  return {
    x: Math.round(Math.max(minX, Math.min(maxX, safeX))),
    y: Math.round(Math.max(minY, Math.min(maxY, safeY))),
  };
}

export function resolveDockOrientation(config: DockConfig): DockOrientation {
  if (config.position === 'top' || config.position === 'bottom') {
    return 'horizontal';
  }
  if (config.position === 'left' || config.position === 'right') {
    return 'vertical';
  }
  return config.orientation;
}
