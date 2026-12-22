import type {
  EraserMode,
  MathsToolKind,
  PenNibStyle,
  SelectionMode,
  ShapeKind,
} from './types';
import type { ActiveTool, ActiveWorkspaceView } from './workspace';

export type ToolGroupId =
  | 'select'
  | 'write'
  | 'shapes'
  | 'erase'
  | 'instruments'
  | 'graph';

export type TopMenuId =
  | 'file'
  | 'view'
  | 'page-scale'
  | 'equations-solver'
  | 'teach'
  | 'help';

export const MAX_PINNED_TOOLS = 6;

export type CatalogIconId =
  | 'mouse-pointer'
  | 'box-select'
  | 'lasso'
  | 'hand'
  | 'pen-fountain'
  | 'pen-ballpoint'
  | 'highlighter'
  | 'slash'
  | 'arrow-up-right'
  | 'move-horizontal'
  | 'spline'
  | 'wave-curve'
  | 'pentagon'
  | 'rectangle'
  | 'triangle'
  | 'circle'
  | 'ellipse'
  | 'arc'
  | 'text'
  | 'eraser'
  | 'eraser-partial'
  | 'eraser-object'
  | 'eraser-rect'
  | 'eraser-lasso'
  | 'ruler'
  | 'ruler-cm'
  | 'protractor'
  | 'compass'
  | 'axis-x'
  | 'axis-y'
  | 'crosshair'
  | 'tag'
  | 'projection'
  | 'intercept'
  | 'angle'
  | 'parallel'
  | 'perpendicular'
  | 'gradient'
  | 'tangent'
  | 'normal'
  | 'trace'
  | 'book'
  | 'file-plus'
  | 'folder-open'
  | 'upload'
  | 'download'
  | 'printer'
  | 'columns'
  | 'panel-left'
  | 'panel-right'
  | 'calculator'
  | 'file-text'
  | 'sigma'
  | 'play'
  | 'maximize'
  | 'zoom-in'
  | 'zoom-out'
  | 'scan'
  | 'expand'
  | 'rotate-ccw'
  | 'palette'
  | 'sliders'
  | 'grid'
  | 'align-justify'
  | 'map-pin'
  | 'scaling'
  | 'flask'
  | 'table'
  | 'activity'
  | 'sliders-horizontal'
  | 'presentation'
  | 'pointer'
  | 'list-checks'
  | 'book-marked'
  | 'search'
  | 'keyboard'
  | 'help-circle'
  | 'check-square'
  | 'alert-circle';

export interface DockGroupMeta {
  id: ToolGroupId;
  label: string;
  shortLabel: string;
  description: string;
  icon: CatalogIconId;
}

export interface DockToolEntry {
  id: string;
  group: ToolGroupId;
  label: string;
  shortLabel: string;
  description: string;
  shortcut?: string;
  keywords: string[];
  icon: CatalogIconId;
  built: boolean;
  /** 'mode' tools switch active canvas mode; 'toggle' tools toggle overlays like instruments */
  kind: 'mode' | 'toggle';
}

export interface TopMenuMeta {
  id: TopMenuId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface TopMenuCommandEntry {
  id: string;
  menu: TopMenuId;
  label: string;
  description: string;
  shortcut?: string;
  keywords: string[];
  icon: CatalogIconId;
  built: boolean;
  dividerBefore?: boolean;
}

export const DOCK_GROUP_ORDER: ToolGroupId[] = [
  'select',
  'write',
  'shapes',
  'erase',
  'instruments',
  'graph',
];

export const DOCK_GROUP_META: Record<ToolGroupId, DockGroupMeta> = {
  select: {
    id: 'select',
    label: 'Select & Pan',
    shortLabel: 'Select',
    description: 'Click, marquee or lasso selection, move, resize, rotate, and pan',
    icon: 'mouse-pointer',
  },
  write: {
    id: 'write',
    label: 'Write & Highlight',
    shortLabel: 'Write',
    description: 'Handwriting pens and highlighter',
    icon: 'pen-fountain',
  },
  shapes: {
    id: 'shapes',
    label: 'Shapes & Text',
    shortLabel: 'Shapes',
    description: 'Lines, arrows, curves, polygons, shapes, and text boxes',
    icon: 'rectangle',
  },
  erase: {
    id: 'erase',
    label: 'Erase',
    shortLabel: 'Erase',
    description: 'Whole stroke, partial, object, rectangle, and lasso erasers',
    icon: 'eraser',
  },
  instruments: {
    id: 'instruments',
    label: 'Instruments',
    shortLabel: 'Tools',
    description: 'Straightedge ruler, centimetre ruler, protractor, and compass',
    icon: 'ruler',
  },
  graph: {
    id: 'graph',
    label: 'Graph Constructions',
    shortLabel: 'Graph',
    description: 'Axes, plotted points, projections, parallel/perpendicular, gradient, tangent, normal, and trace',
    icon: 'crosshair',
  },
};

export const DEFAULT_LAST_USED_BY_GROUP: Record<ToolGroupId, string> = {
  select: 'select-click',
  write: 'write-fountain',
  shapes: 'shape-line',
  erase: 'erase-stroke',
  instruments: 'inst-ruler',
  graph: 'graph-point',
};

export const DOCK_TOOL_CATALOG: ReadonlyArray<DockToolEntry> = [
  // 1. SELECT (Built: click select + move/resize/rotate handles, rectangle marquee, lasso, hand pan)
  {
    id: 'select-click',
    group: 'select',
    label: 'Click select & handles',
    shortLabel: 'Select',
    description: 'Click or tap objects to select, move, resize, and rotate using handles',
    shortcut: 'V',
    keywords: [
      'select',
      'click',
      'interact',
      'move',
      'drag',
      'resize',
      'scale',
      'rotate',
      'handles',
      'transform',
      'pointer',
    ],
    icon: 'mouse-pointer',
    built: true,
    kind: 'mode',
  },
  {
    id: 'select-rectangle',
    group: 'select',
    label: 'Rectangle select',
    shortLabel: 'Box sel',
    description: 'Drag a rectangular marquee to select multiple shapes, text or points',
    keywords: ['rectangle', 'box', 'marquee', 'select', 'multi-select', 'move', 'resize', 'rotate'],
    icon: 'box-select',
    built: true,
    kind: 'mode',
  },
  {
    id: 'select-lasso',
    group: 'select',
    label: 'Lasso select',
    shortLabel: 'Lasso',
    description: 'Draw a freehand loop to select objects inside it',
    keywords: ['lasso', 'freehand', 'loop', 'select', 'move', 'resize', 'rotate'],
    icon: 'lasso',
    built: true,
    kind: 'mode',
  },
  {
    id: 'select-hand',
    group: 'select',
    label: 'Hand (pan)',
    shortLabel: 'Hand',
    description: 'Drag to pan around the page without moving objects',
    shortcut: 'Space',
    keywords: ['hand', 'pan', 'scroll', 'move page', 'navigate'],
    icon: 'hand',
    built: true,
    kind: 'mode',
  },

  // 2. WRITE (Built: fountain pen, ballpoint pen, highlighter; pencil & brush are not built so excluded)
  {
    id: 'write-fountain',
    group: 'write',
    label: 'Fountain pen',
    shortLabel: 'Pen',
    description: 'Pressure-sensitive handwriting pen (includes Marker 1.4 mm width in settings)',
    shortcut: 'P',
    keywords: ['pen', 'fountain', 'write', 'handwriting', 'ink', 'stylus', 'marker'],
    icon: 'pen-fountain',
    built: true,
    kind: 'mode',
  },
  {
    id: 'write-ballpoint',
    group: 'write',
    label: 'Ballpoint pen',
    shortLabel: 'Ballpoint',
    description: 'Smooth even-width ballpoint ink pen (includes Marker 1.4 mm width in settings)',
    shortcut: 'P',
    keywords: ['ballpoint', 'pen', 'write', 'handwriting', 'ink', 'marker'],
    icon: 'pen-ballpoint',
    built: true,
    kind: 'mode',
  },
  {
    id: 'write-highlighter',
    group: 'write',
    label: 'Highlighter',
    shortLabel: 'Highlight',
    description: 'Translucent highlighter for marking equations, notes, and working',
    shortcut: 'H',
    keywords: ['highlighter', 'highlight', 'mark', 'yellow', 'ink'],
    icon: 'highlighter',
    built: true,
    kind: 'mode',
  },

  // 3. SHAPES (Built: line, arrow, double-arrow, polyline, curve, polygon, rectangle, triangle, circle, ellipse, arc, text)
  {
    id: 'shape-line',
    group: 'shapes',
    label: 'Line segment',
    shortLabel: 'Line',
    description: 'Straight line segment between two points',
    shortcut: 'L',
    keywords: ['line', 'segment', 'straight', 'shape'],
    icon: 'slash',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-arrow',
    group: 'shapes',
    label: 'Arrow',
    shortLabel: 'Arrow',
    description: 'Directed vector or pointer arrow',
    keywords: ['arrow', 'vector', 'ray', 'direction', 'shape'],
    icon: 'arrow-up-right',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-double-arrow',
    group: 'shapes',
    label: 'Two-way arrow',
    shortLabel: '2-way',
    description: 'Double-headed arrow for distances or axes',
    keywords: ['double arrow', 'two-way arrow', '2-way', 'dimension', 'shape'],
    icon: 'move-horizontal',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-polyline',
    group: 'shapes',
    label: 'Polyline',
    shortLabel: 'Polyline',
    description: 'Connected multi-segment open path (double-click to finish)',
    keywords: ['polyline', 'segments', 'path', 'chain', 'shape'],
    icon: 'spline',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-curve',
    group: 'shapes',
    label: 'Smooth curve',
    shortLabel: 'Curve',
    description: 'Free-form multi-point smooth spline curve',
    keywords: ['curve', 'spline', 'bezier', 'freeform', 'shape'],
    icon: 'wave-curve',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-polygon',
    group: 'shapes',
    label: 'Polygon',
    shortLabel: 'Polygon',
    description: 'Closed multi-sided polygon (click vertices, double-click to close)',
    keywords: ['polygon', 'closed', 'pentagon', 'hexagon', 'shape'],
    icon: 'pentagon',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-rectangle',
    group: 'shapes',
    label: 'Rectangle',
    shortLabel: 'Rectangle',
    description: 'Axis-aligned rectangle or square',
    keywords: ['rectangle', 'square', 'box', 'quadrilateral', 'shape'],
    icon: 'rectangle',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-triangle',
    group: 'shapes',
    label: 'Triangle',
    shortLabel: 'Triangle',
    description: 'Three-sided triangle diagram',
    keywords: ['triangle', 'geometry', 'shape'],
    icon: 'triangle',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-circle',
    group: 'shapes',
    label: 'Circle',
    shortLabel: 'Circle',
    description: 'Exact circle centred on drag start or bounding box',
    keywords: ['circle', 'radius', 'round', 'shape'],
    icon: 'circle',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-ellipse',
    group: 'shapes',
    label: 'Ellipse',
    shortLabel: 'Ellipse',
    description: 'Oval or stretched ellipse',
    keywords: ['ellipse', 'oval', 'shape'],
    icon: 'ellipse',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-arc',
    group: 'shapes',
    label: 'Arc',
    shortLabel: 'Arc',
    description: 'Circular or elliptical arc segment',
    keywords: ['arc', 'sector', 'angle', 'curve', 'shape'],
    icon: 'arc',
    built: true,
    kind: 'mode',
  },
  {
    id: 'shape-text',
    group: 'shapes',
    label: 'Text box',
    shortLabel: 'Text',
    description: 'Editable text label or working note anchored to paper or graph',
    keywords: ['text', 'label', 'note', 'typing', 'annotation'],
    icon: 'text',
    built: true,
    kind: 'mode',
  },

  // 4. ERASE (Built: stroke, partial/point, object, rectangle, lasso)
  {
    id: 'erase-stroke',
    group: 'erase',
    label: 'Stroke eraser',
    shortLabel: 'Stroke',
    description: 'Removes an entire pen or highlighter stroke in one touch',
    shortcut: 'E',
    keywords: ['erase', 'eraser', 'whole stroke', 'ink', 'delete'],
    icon: 'eraser',
    built: true,
    kind: 'mode',
  },
  {
    id: 'erase-point',
    group: 'erase',
    label: 'Partial eraser',
    shortLabel: 'Partial',
    description: 'Erases only the section inside the eraser radius and splits strokes cleanly',
    shortcut: 'E',
    keywords: ['partial', 'point radius', 'erase', 'eraser', 'rub out'],
    icon: 'eraser-partial',
    built: true,
    kind: 'mode',
  },
  {
    id: 'erase-object',
    group: 'erase',
    label: 'Object eraser',
    shortLabel: 'Object',
    description: 'Deletes a shape, text box, plotted point, or stroke on click',
    shortcut: 'E',
    keywords: ['object', 'shape', 'erase', 'eraser', 'delete'],
    icon: 'eraser-object',
    built: true,
    kind: 'mode',
  },
  {
    id: 'erase-rectangle',
    group: 'erase',
    label: 'Rectangle eraser',
    shortLabel: 'Box erase',
    description: 'Drag a rectangle to erase any objects or strokes touching it',
    shortcut: 'E',
    keywords: ['rectangle', 'box', 'area', 'erase', 'eraser'],
    icon: 'eraser-rect',
    built: true,
    kind: 'mode',
  },
  {
    id: 'erase-lasso',
    group: 'erase',
    label: 'Lasso eraser',
    shortLabel: 'Lasso er.',
    description: 'Draw a freehand loop to erase enclosed objects or strokes',
    shortcut: 'E',
    keywords: ['lasso', 'loop', 'area', 'erase', 'eraser'],
    icon: 'eraser-lasso',
    built: true,
    kind: 'mode',
  },

  // 5. INSTRUMENTS (Built: movable snap straightedge ruler, calibrated cm screen ruler, protractor, compass)
  {
    id: 'inst-ruler',
    group: 'instruments',
    label: 'Straightedge ruler',
    shortLabel: 'Ruler',
    description: 'Movable geometry ruler on the page that snaps pen and line strokes',
    keywords: ['ruler', 'straightedge', 'snap', 'instrument', 'measure'],
    icon: 'ruler',
    built: true,
    kind: 'toggle',
  },
  {
    id: 'inst-cm-ruler',
    group: 'instruments',
    label: 'Centimetre scale ruler',
    shortLabel: 'cm ruler',
    description: 'Calibrated horizontal/vertical centimetre screen ruler overlay',
    keywords: ['centimetre', 'cm ruler', 'scale ruler', 'screen ruler', 'measure'],
    icon: 'ruler-cm',
    built: true,
    kind: 'toggle',
  },
  {
    id: 'inst-protractor',
    group: 'instruments',
    label: 'Protractor',
    shortLabel: 'Protractor',
    description: '180°/360° draggable and rotatable protractor for measuring angles',
    keywords: ['protractor', 'angle', 'degrees', 'instrument', 'geometry'],
    icon: 'protractor',
    built: true,
    kind: 'toggle',
  },
  {
    id: 'inst-compass',
    group: 'instruments',
    label: 'Compass',
    shortLabel: 'Compass',
    description: 'Pair of compasses to set exact radius in cm and sweep circles or arcs',
    keywords: ['compass', 'circle', 'arc', 'radius', 'instrument', 'geometry'],
    icon: 'compass',
    built: true,
    kind: 'toggle',
  },

  // 6. GRAPH CONSTRUCTIONS (Built: rule axes, plot point, coord label, projections, intercept & angle marks, parallel, perp, gradient, tangent, normal, trace)
  {
    id: 'graph-rule-x-axis',
    group: 'graph',
    label: 'Rule X-axis',
    shortLabel: 'X-axis',
    description: 'Draw a ruled horizontal axis arrow on the paper',
    keywords: ['rule', 'x axis', 'horizontal', 'axis', 'graph'],
    icon: 'axis-x',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-rule-y-axis',
    group: 'graph',
    label: 'Rule Y-axis',
    shortLabel: 'Y-axis',
    description: 'Draw a ruled vertical axis arrow on the paper',
    keywords: ['rule', 'y axis', 'vertical', 'axis', 'graph'],
    icon: 'axis-y',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-point',
    group: 'graph',
    label: 'Plot point',
    shortLabel: 'Point',
    description: 'Click on the graph grid to plot a labelled coordinate point',
    keywords: ['plot', 'point', 'coordinate', 'cross', 'dot', 'graph'],
    icon: 'crosshair',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-coordinate-label',
    group: 'graph',
    label: 'Coordinate label',
    shortLabel: '(x, y)',
    description: 'Place an exact (x, y) coordinate label at a clicked position',
    keywords: ['coordinate', 'label', 'x, y', 'callout', 'graph'],
    icon: 'tag',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-projection',
    group: 'graph',
    label: 'Projection lines',
    shortLabel: 'Project',
    description: 'Drop dashed perpendicular projection lines from a point to the axes',
    keywords: ['projection', 'dashed', 'drop lines', 'read off', 'axes'],
    icon: 'projection',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-intercept-mark',
    group: 'graph',
    label: 'Intercept mark',
    shortLabel: 'Intercept',
    description: 'Mark an x- or y-intercept crossing with label on the grid',
    keywords: ['intercept', 'root', 'crossing', 'mark', 'graph'],
    icon: 'intercept',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-angle-mark',
    group: 'graph',
    label: 'Angle mark',
    shortLabel: 'Angle',
    description: 'Click three points to draw and label an interior or right-angle mark',
    keywords: ['angle', 'right angle', 'arc', 'degrees', 'mark'],
    icon: 'angle',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-parallel',
    group: 'graph',
    label: 'Parallel line',
    shortLabel: 'Parallel',
    description: 'Click a reference line, then click a point to construct a parallel line',
    keywords: ['parallel', 'construction', 'line', 'geometry'],
    icon: 'parallel',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-perpendicular',
    group: 'graph',
    label: 'Perpendicular line',
    shortLabel: 'Perp.',
    description: 'Click a reference line, then click a point to construct a perpendicular line',
    keywords: ['perpendicular', 'normal', 'right angle', 'construction'],
    icon: 'perpendicular',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-gradient',
    group: 'graph',
    label: 'Gradient triangle',
    shortLabel: 'Gradient',
    description: 'Click two points to construct a rise/run gradient triangle',
    keywords: ['gradient', 'slope', 'rise', 'run', 'triangle', 'm'],
    icon: 'gradient',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-tangent',
    group: 'graph',
    label: 'Tangent line',
    shortLabel: 'Tangent',
    description: 'Click on a plotted curve to draw its tangent line and equation',
    keywords: ['tangent', 'derivative', 'curve', 'slope', 'calculus'],
    icon: 'tangent',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-normal',
    group: 'graph',
    label: 'Normal line',
    shortLabel: 'Normal',
    description: 'Click on a plotted curve to draw the perpendicular normal line',
    keywords: ['normal', 'perpendicular tangent', 'curve', 'calculus'],
    icon: 'normal',
    built: true,
    kind: 'mode',
  },
  {
    id: 'graph-trace',
    group: 'graph',
    label: 'Trace curve',
    shortLabel: 'Trace',
    description: 'Move crosshair along any plotted curve and click to pin (x, y)',
    keywords: ['trace', 'crosshair', 'inspect', 'curve', 'values'],
    icon: 'trace',
    built: true,
    kind: 'mode',
  },
];

export const TOP_MENU_ORDER: TopMenuId[] = [
  'file',
  'view',
  'page-scale',
  'equations-solver',
  'teach',
  'help',
];

export const TOP_MENU_META: Record<TopMenuId, TopMenuMeta> = {
  file: {
    id: 'file',
    label: 'File',
    shortLabel: 'File',
    description: 'Notebooks, pages, blank graph paper, project backups, export & true-size print',
  },
  view: {
    id: 'view',
    label: 'View',
    shortLabel: 'View',
    description: 'Page layouts, panels, zoom controls, and colour themes',
  },
  'page-scale': {
    id: 'page-scale',
    label: 'Page & Scale',
    shortLabel: 'Page & Scale',
    description: 'X/Y scales, axes, ruling, paper size, gridlines, calibration & Scale Lab',
  },
  'equations-solver': {
    id: 'equations-solver',
    label: 'Equations & Solver',
    shortLabel: 'Eqns & Solver',
    description: 'Equation input, data tables, graph analysis, solvers & transformations',
  },
  teach: {
    id: 'teach',
    label: 'Teach',
    shortLabel: 'Teach',
    description: 'Presentation mode, construction animations, laser pointer, checklist & formulas',
  },
  help: {
    id: 'help',
    label: 'Help',
    shortLabel: 'Help',
    description: 'Find a tool, keyboard shortcuts, user guide, offline install & self-test',
  },
};

export const TOP_MENU_COMMANDS: ReadonlyArray<TopMenuCommandEntry> = [
  // FILE
  {
    id: 'cmd-file-notebooks',
    menu: 'file',
    label: 'Notebooks & pages…',
    description: 'Create, rename, switch or delete notebooks and reorder pages',
    keywords: ['notebooks', 'pages', 'booklet', 'navigator', 'add page', 'duplicate', 'delete'],
    icon: 'book',
    built: true,
  },
  {
    id: 'cmd-file-blank-paper',
    menu: 'file',
    label: 'Blank paper generator…',
    description: 'Generate custom blank A4/A3 graph paper or ruled sheets',
    keywords: ['blank', 'paper', 'generator', 'graph paper', 'template'],
    icon: 'file-plus',
    built: true,
  },
  {
    id: 'cmd-file-open-pdf',
    menu: 'file',
    label: 'Open Reference PDF / image…',
    description: 'Open or view a past paper, worksheet PDF or reference image',
    keywords: ['pdf', 'worksheet', 'image', 'open', 'reference', 'import pdf'],
    icon: 'folder-open',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-file-import-backup',
    menu: 'file',
    label: 'Import project backup…',
    description: 'Restore all notebooks, preferences and attached PDF from a .json backup file',
    keywords: ['import', 'restore', 'backup', 'load', 'json'],
    icon: 'upload',
    built: true,
  },
  {
    id: 'cmd-file-save-backup',
    menu: 'file',
    label: 'Save project backup (.json)',
    description: 'Download a complete backup containing all notebooks and attached PDFs',
    keywords: ['save', 'backup', 'project', 'download', 'json'],
    icon: 'download',
    built: true,
  },
  {
    id: 'cmd-file-export-print',
    menu: 'file',
    label: 'Export & true-size print…',
    description: 'Print A4/A3 at 100% scale or export PDF, PNG, JPEG, SVG & CSV',
    keywords: ['export', 'print', 'a4', 'a3', 'pdf', 'png', 'jpeg', 'svg', 'csv', 'actual size'],
    icon: 'printer',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-file-export-annotated-pdf',
    menu: 'file',
    label: 'Export annotated PDF',
    description: 'Save the open reference PDF with all drawings, highlights and notes embedded',
    keywords: ['export', 'annotated pdf', 'reference', 'annotations', 'download pdf'],
    icon: 'file-text',
    built: true,
  },

  // VIEW
  {
    id: 'cmd-view-graph-only',
    menu: 'view',
    label: 'Graph',
    description: 'Focus solely on the graph page',
    shortcut: 'Alt+1',
    keywords: ['graph only', 'layout', 'view'],
    icon: 'panel-left',
    built: true,
  },
  {
    id: 'cmd-view-writing-only',
    menu: 'view',
    label: 'Writing',
    description: 'Focus solely on the ruled writing page',
    shortcut: 'Alt+2',
    keywords: ['writing only', 'ruled only', 'layout', 'view'],
    icon: 'panel-right',
    built: true,
  },
  {
    id: 'cmd-view-reference-panel',
    menu: 'view',
    label: 'Reference',
    description: 'Open the full Reference PDF workspace',
    shortcut: 'Alt+3',
    keywords: ['pdf', 'reference', 'panel', 'worksheet'],
    icon: 'file-text',
    built: true,
  },
  {
    id: 'cmd-view-split',
    menu: 'view',
    label: 'Graph + Writing',
    description: 'Show graph page and ruled writing page side by side',
    shortcut: 'Alt+4',
    keywords: ['split', 'layout', 'both pages', 'view', 'graph writing'],
    icon: 'columns',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-view-reference-writing',
    menu: 'view',
    label: 'Reference + Writing',
    description: 'Show Reference PDF alongside the full Writing view',
    shortcut: 'Alt+5',
    keywords: ['reference writing', 'pdf writing', 'split', 'layout'],
    icon: 'columns',
    built: true,
  },
  {
    id: 'cmd-view-reference-graph',
    menu: 'view',
    label: 'Reference + Graph',
    description: 'Show Reference PDF alongside the full Graph view',
    shortcut: 'Alt+6',
    keywords: ['reference graph', 'pdf graph', 'split', 'layout'],
    icon: 'columns',
    built: true,
  },
  {
    id: 'cmd-view-graph-solver',
    menu: 'view',
    label: 'Graph and solver',
    description: 'Show graph page beside the step-by-step algebra solver',
    shortcut: 'Alt+7',
    keywords: ['graph and solver', 'solver panel', 'layout', 'view'],
    icon: 'calculator',
    built: true,
  },
  {
    id: 'cmd-view-ref-left',
    menu: 'view',
    label: 'Reference on left',
    description: 'Place the Reference PDF panel on the left in split layouts',
    keywords: ['reference left', 'pdf left', 'placement'],
    icon: 'panel-left',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-view-ref-right',
    menu: 'view',
    label: 'Reference on right',
    description: 'Place the Reference PDF panel on the right in split layouts',
    keywords: ['reference right', 'pdf right', 'placement'],
    icon: 'panel-right',
    built: true,
  },
  {
    id: 'cmd-view-ref-above',
    menu: 'view',
    label: 'Reference above',
    description: 'Stack the Reference PDF panel above the other panel',
    keywords: ['reference above', 'pdf top', 'stacked', 'placement'],
    icon: 'columns',
    built: true,
  },
  {
    id: 'cmd-view-ref-below',
    menu: 'view',
    label: 'Reference below',
    description: 'Stack the Reference PDF panel below the other panel',
    keywords: ['reference below', 'pdf bottom', 'stacked', 'placement'],
    icon: 'columns',
    built: true,
  },
  {
    id: 'cmd-view-swap-sides',
    menu: 'view',
    label: 'Swap sides',
    description: 'Swap the positions of the two panels in a split layout',
    keywords: ['swap sides', 'flip panels', 'reverse split'],
    icon: 'parallel',
    built: true,
  },
  {
    id: 'cmd-view-reset-split-50',
    menu: 'view',
    label: 'Reset split to 50/50',
    description: 'Reset the divider evenly between both panels',
    keywords: ['50/50', 'equal split', 'reset divider'],
    icon: 'rotate-ccw',
    built: true,
  },
  {
    id: 'cmd-view-equations-drawer',
    menu: 'view',
    label: 'Equations & table drawer',
    description: 'Toggle the Equations, Data Table, Analysis & Transformation drawer',
    keywords: ['equations', 'table', 'drawer', 'panel'],
    icon: 'sigma',
    built: true,
  },
  {
    id: 'cmd-view-teaching-drawer',
    menu: 'view',
    label: 'Teaching Studio drawer',
    description: 'Toggle Teaching Studio for construction animations, checklist & formulas',
    keywords: ['teaching studio', 'teach', 'drawer', 'panel'],
    icon: 'play',
    built: true,
  },
  {
    id: 'cmd-view-fullscreen',
    menu: 'view',
    label: 'Toggle fullscreen',
    description: 'Expand GraphBook Pro to fill the entire screen',
    keywords: ['fullscreen', 'expand', 'window'],
    icon: 'maximize',
    built: true,
  },
  {
    id: 'cmd-view-zoom-in',
    menu: 'view',
    label: 'Zoom in',
    description: 'Zoom in on the active booklet page',
    shortcut: '+',
    keywords: ['zoom in', 'magnify', 'closer'],
    icon: 'zoom-in',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-view-zoom-out',
    menu: 'view',
    label: 'Zoom out',
    description: 'Zoom out on the active booklet page',
    shortcut: '−',
    keywords: ['zoom out', 'smaller'],
    icon: 'zoom-out',
    built: true,
  },
  {
    id: 'cmd-view-fit-page',
    menu: 'view',
    label: 'Fit page to window',
    description: 'Zoom and centre the active sheet inside the panel',
    shortcut: '0',
    keywords: ['fit page', 'reset zoom', 'centre'],
    icon: 'scan',
    built: true,
  },
  {
    id: 'cmd-view-fit-graph',
    menu: 'view',
    label: 'Fit graph grid',
    description: 'Zoom to fit the 180 × 260 mm graph grid area',
    keywords: ['fit graph', 'grid', 'zoom'],
    icon: 'expand',
    built: true,
  },
  {
    id: 'cmd-view-reset-zoom',
    menu: 'view',
    label: 'Zoom 100% (actual)',
    description: 'Set zoom to 100% calibrated screen scale',
    keywords: ['100%', 'actual size', 'zoom'],
    icon: 'rotate-ccw',
    built: true,
  },
  {
    id: 'cmd-view-themes',
    menu: 'view',
    label: 'Themes & colours…',
    description: 'Choose Classic, Light, Dark or High-contrast theme, font size & colours',
    keywords: ['theme', 'colours', 'dark', 'contrast', 'appearance', 'font size'],
    icon: 'palette',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-view-reset-layout',
    menu: 'view',
    label: 'Reset panel layout',
    description: 'Restore the default 50/50 Split graph and writing arrangement',
    keywords: ['reset layout', 'default layout'],
    icon: 'rotate-ccw',
    built: true,
  },
  {
    id: 'cmd-view-reset-dock',
    menu: 'view',
    label: 'Reset dock position',
    description: 'Dock the Tool Dock back to the left edge',
    keywords: ['reset dock', 'toolbar position'],
    icon: 'rotate-ccw',
    built: true,
  },

  // PAGE & SCALE
  {
    id: 'cmd-page-scales-axes',
    menu: 'page-scale',
    label: 'X & Y scales, axes & origin…',
    description: 'Configure independent cm-to-unit scales, axis names and origin presets',
    keywords: ['scales', 'x scale', 'y scale', 'axes', 'origin', 'quadrants'],
    icon: 'sliders',
    built: true,
  },
  {
    id: 'cmd-page-paper-size',
    menu: 'page-scale',
    label: 'Paper size & orientation…',
    description: 'Switch between A4, A3, Large canvas, portrait, landscape or custom mm',
    keywords: ['paper size', 'a4', 'a3', 'landscape', 'portrait', 'large canvas', 'custom'],
    icon: 'maximize',
    built: true,
  },
  {
    id: 'cmd-page-grid-settings',
    menu: 'page-scale',
    label: 'Gridlines & ticks…',
    description: 'Configure minor (2 mm), middle (1 cm) and major (2 cm) grid visibility & style',
    keywords: ['grid', 'gridlines', 'minor', 'major', 'ticks', 'numbers'],
    icon: 'grid',
    built: true,
  },
  {
    id: 'cmd-page-ruled-settings',
    menu: 'page-scale',
    label: 'Ruled page settings…',
    description: 'Configure line spacing, margin line, header title and date on the writing page',
    keywords: ['ruled', 'writing page', 'lines', 'margin', 'spacing', 'ruling'],
    icon: 'align-justify',
    built: true,
  },
  {
    id: 'cmd-page-plotted-points',
    menu: 'page-scale',
    label: 'Plotted points list…',
    description: 'Add, edit, style or remove individual plotted coordinate points',
    keywords: ['points', 'coordinates', 'table of points', 'markers'],
    icon: 'map-pin',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-page-calibration',
    menu: 'page-scale',
    label: 'Screen calibration (100 mm)…',
    description: 'Match on-screen centimetre dimensions to a physical ruler',
    keywords: ['calibrate', 'calibration', '100 mm', 'true size', 'dpi'],
    icon: 'scaling',
    built: true,
  },
  {
    id: 'cmd-page-scale-lab',
    menu: 'page-scale',
    label: 'Scale laboratory…',
    description: 'Automatically recommend clean 1, 2 or 5 × 10ⁿ scales for any data range',
    keywords: ['scale lab', 'laboratory', 'recommend scale', 'fit range'],
    icon: 'flask',
    built: true,
  },

  // EQUATIONS & SOLVER
  {
    id: 'cmd-eq-input',
    menu: 'equations-solver',
    label: 'Equation input & keypad',
    description: 'Plot linear, quadratic, trig, exponential, log, circle, piecewise & inequalities',
    keywords: ['equation', 'plot', 'formula', 'keypad', 'inequality', 'circle', 'trig'],
    icon: 'sigma',
    built: true,
  },
  {
    id: 'cmd-eq-data-table',
    menu: 'equations-solver',
    label: 'Data table & CSV import',
    description: 'Generate tables of values, edit coordinates, or paste/import CSV',
    keywords: ['table', 'data table', 'values', 'csv', 'rows', 'x y'],
    icon: 'table',
    built: true,
  },
  {
    id: 'cmd-eq-analysis',
    menu: 'equations-solver',
    label: 'Graph analysis',
    description: 'Inspect roots, y-intercepts, turning points, symmetry & asymptotes',
    keywords: ['analysis', 'roots', 'intercepts', 'turning point', 'vertex', 'asymptote'],
    icon: 'activity',
    built: true,
  },
  {
    id: 'cmd-eq-transform-lab',
    menu: 'equations-solver',
    label: 'Transformation laboratory',
    description: 'Explore y = a·f(x − h) + k with live sliders over a faint base curve',
    keywords: ['transformation', 'sliders', 'shift', 'stretch', 'reflect', 'a h k'],
    icon: 'sliders-horizontal',
    built: true,
  },
  {
    id: 'cmd-solver-simultaneous',
    menu: 'equations-solver',
    label: 'Simultaneous equations solver',
    description: 'Solve 2 or 3 simultaneous equations graphically, by substitution & elimination',
    keywords: ['simultaneous', 'system', 'intersection', 'elimination', 'substitution'],
    icon: 'calculator',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-solver-values',
    menu: 'equations-solver',
    label: 'Solve Y from X / X from Y',
    description: 'Evaluate y for a given x or solve x for a target y height',
    keywords: ['y from x', 'x from y', 'evaluate', 'substitute', 'read off'],
    icon: 'crosshair',
    built: true,
  },
  {
    id: 'cmd-solver-equations',
    menu: 'equations-solver',
    label: 'Equation & interval solver',
    description: 'Solve quadratics (Δ, factorisation) or find numerical roots in [a, b]',
    keywords: ['quadratic', 'polynomial', 'numerical', 'interval', 'solve equation', 'roots'],
    icon: 'sigma',
    built: true,
  },
  {
    id: 'cmd-solver-compare',
    menu: 'equations-solver',
    label: 'Compare two equations',
    description: 'Compare gradients, intercepts and intersection points side by side',
    keywords: ['compare', 'two equations', 'intersection', 'differences'],
    icon: 'columns',
    built: true,
  },

  // TEACH
  {
    id: 'cmd-teach-presentation',
    menu: 'teach',
    label: 'Presentation mode',
    description: 'Distraction-free board view with larger labels, strong grid & answer masking',
    keywords: ['presentation', 'board', 'classroom', 'projector', 'hide answers'],
    icon: 'presentation',
    built: true,
  },
  {
    id: 'cmd-teach-animations',
    menu: 'teach',
    label: 'Construction & scale animations',
    description: 'Play or step through linear, quadratic, simultaneous, axis & scale demos',
    keywords: ['animation', 'construction', 'step', 'play', 'linear', 'quadratic'],
    icon: 'play',
    built: true,
  },
  {
    id: 'cmd-teach-pointer',
    menu: 'teach',
    label: 'Teaching laser pointer',
    description: 'Red laser pointer visible across both Graph and Writing pages',
    keywords: ['laser', 'pointer', 'teaching pointer', 'highlight'],
    icon: 'pointer',
    built: true,
  },
  {
    id: 'cmd-teach-checklist',
    menu: 'teach',
    label: '12-step graphing checklist',
    description: 'Classroom step-by-step checklist from identifying variables to conclusion',
    keywords: ['checklist', '12 step', 'steps', 'marking', 'rubric'],
    icon: 'list-checks',
    built: true,
  },
  {
    id: 'cmd-teach-formulas',
    menu: 'teach',
    label: 'Formula reference',
    description: 'Quick KaTeX reference for gradients, straight lines, quadratics & geometry',
    keywords: ['formulas', 'reference', 'katex', 'cheat sheet'],
    icon: 'book-marked',
    built: true,
  },

  // HELP
  {
    id: 'cmd-help-find-tool',
    menu: 'help',
    label: 'Find a tool…',
    description: 'Search every drawing tool, instrument, command and shortcut',
    shortcut: 'Ctrl+K',
    keywords: ['find', 'search', 'command palette', 'tool', 'lookup'],
    icon: 'search',
    built: true,
  },
  {
    id: 'cmd-help-shortcuts',
    menu: 'help',
    label: 'Keyboard shortcuts…',
    description: 'View all keyboard shortcuts (V, P, H, E, L, Space, Ctrl+Z, Ctrl+K…)',
    keywords: ['shortcuts', 'keyboard', 'hotkeys', 'keys'],
    icon: 'keyboard',
    built: true,
  },
  {
    id: 'cmd-help-user-guide',
    menu: 'help',
    label: 'User guide…',
    description: 'One-page guide covering graphing, handwriting, PDF worksheets and printing',
    keywords: ['user guide', 'manual', 'help', 'documentation'],
    icon: 'help-circle',
    built: true,
  },
  {
    id: 'cmd-help-install-app',
    menu: 'help',
    label: 'Install app (offline)',
    description: 'Install GraphBook Pro on this device for full offline classroom use',
    keywords: ['install', 'pwa', 'offline', 'app', 'home screen'],
    icon: 'download',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-help-self-test',
    menu: 'help',
    label: 'Run self-test…',
    description: 'Verify coordinate maths, plotting, solver, PDF export & menus',
    keywords: ['self-test', 'test', 'audit', 'verify', 'diagnostics'],
    icon: 'check-square',
    built: true,
  },
  {
    id: 'cmd-help-error-log',
    menu: 'help',
    label: 'Error log…',
    description: 'View the last 20 recorded errors with the panel and view each came from',
    keywords: ['error', 'log', 'crash', 'blank', 'diagnostics', 'debug'],
    icon: 'alert-circle',
    built: true,
  },
  {
    id: 'cmd-help-troubleshooting',
    menu: 'help',
    label: 'Troubleshooting…',
    description: 'Open logs folder, open developer tools, or turn off hardware acceleration',
    keywords: ['troubleshooting', 'logs', 'developer tools', 'hardware acceleration', 'gpu', 'crash'],
    icon: 'sliders',
    built: true,
    dividerBefore: true,
  },
  {
    id: 'cmd-help-about',
    menu: 'help',
    label: 'About GraphBook Pro…',
    description: 'View app version and check for updates',
    keywords: ['about', 'version', 'update', 'release', 'check for updates'],
    icon: 'help-circle',
    built: true,
  },
];

const REFERENCE_ALLOWED_TOOL_IDS = new Set<string>([
  'select-click',
  'select-lasso',
  'select-hand',
  'write-fountain',
  'write-ballpoint',
  'write-highlighter',
  'shape-line',
  'shape-arrow',
  'shape-rectangle',
  'shape-triangle',
  'shape-circle',
  'shape-ellipse',
  'shape-text',
  'erase-stroke',
]);

export function getDockToolsByGroup(group: ToolGroupId): DockToolEntry[] {
  return DOCK_TOOL_CATALOG.filter((t) => t.built && t.group === group);
}

export function getDockToolsByGroupForView(
  group: ToolGroupId,
  view: ActiveWorkspaceView,
): DockToolEntry[] {
  if (view === 'writing') {
    if (group === 'graph') return [];
    if (group === 'instruments') {
      return DOCK_TOOL_CATALOG.filter(
        (t) => t.built && t.group === 'instruments' && (t.id === 'inst-ruler' || t.id === 'inst-cm-ruler'),
      );
    }
    return getDockToolsByGroup(group);
  }
  if (view === 'reference') {
    if (group === 'graph' || group === 'instruments') return [];
    return DOCK_TOOL_CATALOG.filter(
      (t) => t.built && t.group === group && REFERENCE_ALLOWED_TOOL_IDS.has(t.id),
    );
  }
  return getDockToolsByGroup(group);
}

export function getVisibleDockGroups(): DockGroupMeta[] {
  return DOCK_GROUP_ORDER.filter((group) => getDockToolsByGroup(group).length > 0).map(
    (group) => DOCK_GROUP_META[group],
  );
}

export function getVisibleDockGroupsForView(view: ActiveWorkspaceView): DockGroupMeta[] {
  return DOCK_GROUP_ORDER.filter(
    (group) => getDockToolsByGroupForView(group, view).length > 0,
  ).map((group) => DOCK_GROUP_META[group]);
}

export function findDockToolById(id: string | null | undefined): DockToolEntry | undefined {
  if (!id) return undefined;
  return DOCK_TOOL_CATALOG.find((t) => t.built && t.id === id);
}

export function findTopMenuCommandById(
  id: string | null | undefined,
): TopMenuCommandEntry | undefined {
  if (!id) return undefined;
  return TOP_MENU_COMMANDS.find((c) => c.built && c.id === id);
}

export function getTopMenuCommands(menu: TopMenuId): TopMenuCommandEntry[] {
  return TOP_MENU_COMMANDS.filter((c) => c.built && c.menu === menu);
}

export function getDefaultToolForGroup(group: ToolGroupId): DockToolEntry {
  const preferred = findDockToolById(DEFAULT_LAST_USED_BY_GROUP[group]);
  if (preferred && preferred.group === group) return preferred;
  const list = getDockToolsByGroup(group);
  return list[0];
}

export function resolveGroupLastTool(
  group: ToolGroupId,
  lastUsedByGroup?: Partial<Record<ToolGroupId, string>>,
): DockToolEntry {
  const savedId = lastUsedByGroup?.[group];
  const saved = findDockToolById(savedId);
  if (saved && saved.group === group) {
    return saved;
  }
  return getDefaultToolForGroup(group);
}

export function normalizePinnedTools(rawIds: unknown): string[] {
  if (!Array.isArray(rawIds)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawIds) {
    if (typeof item !== 'string') continue;
    const entry = findDockToolById(item);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    out.push(entry.id);
    if (out.length >= MAX_PINNED_TOOLS) break;
  }
  return out;
}

export function normalizeLastUsedByGroup(
  raw: unknown,
): Partial<Record<ToolGroupId, string>> {
  const result: Partial<Record<ToolGroupId, string>> = {
    ...DEFAULT_LAST_USED_BY_GROUP,
  };
  if (!raw || typeof raw !== 'object') {
    return result;
  }
  const candidate = raw as Record<string, unknown>;
  for (const group of DOCK_GROUP_ORDER) {
    const val = candidate[group];
    if (typeof val === 'string') {
      const entry = findDockToolById(val);
      if (entry && entry.group === group) {
        result[group] = entry.id;
      }
    }
  }
  return result;
}

const SHAPE_KIND_TO_DOCK_ID: Partial<Record<ShapeKind, string>> = {
  line: 'shape-line',
  arrow: 'shape-arrow',
  'double-arrow': 'shape-double-arrow',
  polyline: 'shape-polyline',
  curve: 'shape-curve',
  polygon: 'shape-polygon',
  rectangle: 'shape-rectangle',
  triangle: 'shape-triangle',
  circle: 'shape-circle',
  ellipse: 'shape-ellipse',
  arc: 'shape-arc',
};

const ERASER_MODE_TO_DOCK_ID: Record<EraserMode, string> = {
  stroke: 'erase-stroke',
  point: 'erase-point',
  object: 'erase-object',
  rectangle: 'erase-rectangle',
  lasso: 'erase-lasso',
};

const MATHS_TOOL_TO_DOCK_ID: Record<MathsToolKind, string> = {
  'rule-x-axis': 'graph-rule-x-axis',
  'rule-y-axis': 'graph-rule-y-axis',
  parallel: 'graph-parallel',
  perpendicular: 'graph-perpendicular',
  projection: 'graph-projection',
  'coordinate-label': 'graph-coordinate-label',
  'intercept-mark': 'graph-intercept-mark',
  'angle-mark': 'graph-angle-mark',
};

export interface ActiveToolMappingSnapshot {
  activeTool: ActiveTool;
  selectionMode: SelectionMode;
  penStyle: PenNibStyle;
  eraserMode: EraserMode;
  shapeType: ShapeKind;
  activeMathsTool: MathsToolKind;
  tangentShowTangent: boolean;
  tangentShowNormal: boolean;
}

/**
 * Resolves the store's active mode flags into a canonical dock tool ID,
 * or null when in a non-dock overlay mode like teaching laser pointer.
 */
export function resolveActiveDockToolId(snap: ActiveToolMappingSnapshot): string | null {
  switch (snap.activeTool) {
    case 'interact':
      if (snap.selectionMode === 'rectangle') return 'select-rectangle';
      if (snap.selectionMode === 'lasso') return 'select-lasso';
      return 'select-click';
    case 'hand':
      return 'select-hand';
    case 'pen':
      return snap.penStyle === 'ballpoint' ? 'write-ballpoint' : 'write-fountain';
    case 'highlighter':
      return 'write-highlighter';
    case 'eraser':
      return ERASER_MODE_TO_DOCK_ID[snap.eraserMode] ?? 'erase-stroke';
    case 'line':
      return 'shape-line';
    case 'shape':
      return SHAPE_KIND_TO_DOCK_ID[snap.shapeType] ?? 'shape-rectangle';
    case 'text':
      return 'shape-text';
    case 'point':
      return 'graph-point';
    case 'maths-tool':
      return MATHS_TOOL_TO_DOCK_ID[snap.activeMathsTool] ?? 'graph-parallel';
    case 'gradient':
      return 'graph-gradient';
    case 'tangent':
      return !snap.tangentShowTangent && snap.tangentShowNormal
        ? 'graph-normal'
        : 'graph-tangent';
    case 'trace':
      return 'graph-trace';
    case 'pointer':
      return null;
    default:
      return null;
  }
}

export type CatalogSearchResult =
  | {
      kind: 'dock-tool';
      entry: DockToolEntry;
      groupLabel: string;
      score: number;
    }
  | {
      kind: 'menu-command';
      entry: TopMenuCommandEntry;
      menuLabel: string;
      score: number;
    };

function scoreEntryText(
  q: string,
  label: string,
  description: string,
  groupLabel: string,
  keywords: ReadonlyArray<string>,
  shortcut?: string,
): number {
  if (!q) return 1;
  const lLower = label.toLowerCase();
  const sLower = (shortcut ?? '').toLowerCase();
  const gLower = groupLabel.toLowerCase();
  const dLower = description.toLowerCase();
  const kLower = keywords.map((k) => k.toLowerCase());

  if (lLower === q || sLower === q) return 120;
  if (lLower.startsWith(q)) return 100;
  if (kLower.some((k) => k === q)) return 95;
  if (lLower.includes(q)) return 85;
  if (kLower.some((k) => k.startsWith(q))) return 75;
  if (kLower.some((k) => k.includes(q))) return 65;
  if (sLower.includes(q)) return 60;
  if (gLower.includes(q)) return 50;
  if (dLower.includes(q)) return 40;

  // Multi-word AND match across combined searchable text
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    const haystack = `${lLower} ${gLower} ${dLower} ${sLower} ${kLower.join(' ')}`;
    if (tokens.every((t) => haystack.includes(t))) {
      return 55;
    }
  }
  return 0;
}

export function searchToolAndCommandCatalog(
  query: string,
  options?: { installAvailable?: boolean; desktopAvailable?: boolean },
): CatalogSearchResult[] {
  const q = query.trim().toLowerCase();
  const results: CatalogSearchResult[] = [];

  for (const tool of DOCK_TOOL_CATALOG) {
    if (!tool.built) continue;
    const groupMeta = DOCK_GROUP_META[tool.group];
    const score = scoreEntryText(
      q,
      tool.label,
      tool.description,
      groupMeta.label,
      tool.keywords,
      tool.shortcut,
    );
    if (score > 0) {
      results.push({
        kind: 'dock-tool',
        entry: tool,
        groupLabel: groupMeta.shortLabel,
        score,
      });
    }
  }

  for (const cmd of TOP_MENU_COMMANDS) {
    if (!cmd.built) continue;
    if (cmd.id === 'cmd-help-install-app' && !options?.installAvailable) continue;
    if (
      (cmd.id === 'cmd-help-troubleshooting' || cmd.id === 'cmd-help-about') &&
      !options?.desktopAvailable
    ) {
      continue;
    }
    const menuMeta = TOP_MENU_META[cmd.menu];
    const score = scoreEntryText(
      q,
      cmd.label,
      cmd.description,
      menuMeta.label,
      cmd.keywords,
      cmd.shortcut,
    );
    if (score > 0) {
      results.push({
        kind: 'menu-command',
        entry: cmd,
        menuLabel: menuMeta.label,
        score,
      });
    }
  }

  if (q) {
    results.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aName = a.entry.label;
      const bName = b.entry.label;
      return aName.localeCompare(bName);
    });
  }

  return results;
}
