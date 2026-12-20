export type ViewMode = 'split' | 'graph-only' | 'writing-only' | 'graph-and-solver';

export type ActiveWorkspaceView = 'graph' | 'writing' | 'reference' | 'split';

export type ReferenceScrollMode = 'single' | 'continuous';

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
  viewMode: ViewMode;
  activeView?: ActiveWorkspaceView;
  focusMode?: boolean;
  referenceScrollMode?: ReferenceScrollMode;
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
}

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
      sidePanelOpen: true,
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

export function resolveActiveWorkspaceView(layout: WorkspaceLayoutConfig): ActiveWorkspaceView {
  if (
    layout.activeView === 'graph' ||
    layout.activeView === 'writing' ||
    layout.activeView === 'reference' ||
    layout.activeView === 'split'
  ) {
    return layout.activeView;
  }
  if (layout.referenceOpen && (layout.referenceLayout === 'pdf-only' || layout.referenceLayout === 'pdf-annotate')) {
    return 'reference';
  }
  if (layout.viewMode === 'writing-only') return 'writing';
  if (layout.viewMode === 'graph-only') return 'graph';
  return 'split';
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

export function createDefaultWorkspaceLayout(): WorkspaceLayoutConfig {
  return {
    viewMode: 'split',
    activeView: 'split',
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
    referenceSplitPct: 45,
  };
}

export function clampFloatingDockPosition(
  pos: { x: number; y: number },
  dockSize: DockRectSize,
  bounds: WindowBounds,
): { x: number; y: number } {
  const margin = bounds.edgeMarginPx ?? 8;
  const topInset = bounds.topInsetPx ?? 64;

  const minX = margin;
  const maxX = Math.max(minX, bounds.width - dockSize.width - margin);

  const minY = Math.max(margin, topInset);
  const maxY = Math.max(minY, bounds.height - dockSize.height - margin);

  return {
    x: Math.round(Math.max(minX, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(minY, Math.min(maxY, pos.y))),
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
