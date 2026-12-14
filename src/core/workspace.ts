export type ViewMode = 'split' | 'graph-only' | 'writing-only' | 'graph-and-solver';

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

export function createDefaultWorkspaceLayout(): WorkspaceLayoutConfig {
  return {
    viewMode: 'split',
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
