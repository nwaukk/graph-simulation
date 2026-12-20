export const SCHEMA_VERSION = 1;

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const A3_WIDTH_MM = 297;
export const A3_HEIGHT_MM = 420;
export const LARGE_CANVAS_SIZE_MM = 640;
export const LARGE_CANVAS_GRID_MM = 600;

export const GRAPH_GRID_WIDTH_MM = 180;
export const GRAPH_GRID_HEIGHT_MM = 260;
export const GRAPH_GRID_OFFSET_X_MM = (A4_WIDTH_MM - GRAPH_GRID_WIDTH_MM) / 2; // 15 mm
export const GRAPH_GRID_OFFSET_Y_MM = (A4_HEIGHT_MM - GRAPH_GRID_HEIGHT_MM) / 2; // 18.5 mm

export const GRAPH_MINOR_STEP_MM = 2;
export const GRAPH_MIDDLE_STEP_MM = 10;
export const GRAPH_MAJOR_STEP_MM = 20;

export const DEFAULT_RULED_SPACING_MM = 8;
export const DEFAULT_RULED_MARGIN_X_MM = 28;
export const DEFAULT_RULED_TOP_HEADER_MM = 36;
export const DEFAULT_RULED_BOTTOM_MARGIN_MM = 13;

export const GRAPH_OBJECT_COLORS = [
  '#0072B2',
  '#D55E00',
  '#009E73',
  '#CC79A7',
  '#E69F00',
  '#1B2A4A',
] as const;

export type PaperPresetId = 'A4' | 'A3' | 'custom' | 'large-canvas';
export type PaperOrientation = 'portrait' | 'landscape';
export type PointMarkerStyle = 'cross' | 'dot' | 'circle';
export type AngleUnit = 'deg' | 'rad';
export type EquationLineStyle = 'solid' | 'dashed' | 'dotted' | 'dash-dot' | 'long-dash';

export const EQUATION_PALETTE: ReadonlyArray<{
  color: string;
  lineStyle: EquationLineStyle;
  name: string;
}> = [
  { color: '#0072B2', lineStyle: 'solid', name: 'Blue · Solid' },
  { color: '#D55E00', lineStyle: 'dashed', name: 'Vermilion · Dashed' },
  { color: '#009E73', lineStyle: 'dotted', name: 'Green · Dotted' },
  { color: '#CC79A7', lineStyle: 'dash-dot', name: 'Purple · Dash-dot' },
  { color: '#E69F00', lineStyle: 'long-dash', name: 'Amber · Long-dash' },
];

export interface AxisScale {
  cm: number;
  units: number;
}

export interface GridLineStyle {
  visible: boolean;
  color: string;
  opacity: number;
  thicknessMm: number;
}

export interface GridSettings {
  minor: GridLineStyle;
  middle: GridLineStyle;
  major: GridLineStyle;
}

export interface PageObjectBase {
  id: string;
  kind: string;
  zIndex: number;
  createdAt: string;
  locked?: boolean;
}

export type PenNibStyle = 'fountain' | 'ballpoint';
export type EraserMode = 'stroke' | 'point' | 'object' | 'rectangle' | 'lasso';
export type SelectionMode = 'click' | 'rectangle' | 'lasso';
export type AnchorSpace = 'paper' | 'graph';
export type StrokeDashStyle = 'solid' | 'dashed' | 'dotted';

export type ShapeKind =
  | 'line'
  | 'arrow'
  | 'double-arrow'
  | 'polyline'
  | 'curve'
  | 'polygon'
  | 'rectangle'
  | 'triangle'
  | 'circle'
  | 'ellipse'
  | 'arc'
  | 'axis-x-ruled'
  | 'axis-y-ruled'
  | 'projection'
  | 'angle-mark'
  | 'intercept-mark';

export type MathsToolKind =
  | 'rule-x-axis'
  | 'rule-y-axis'
  | 'parallel'
  | 'perpendicular'
  | 'projection'
  | 'coordinate-label'
  | 'intercept-mark'
  | 'angle-mark';

export interface InkToolSettings {
  penStyle: PenNibStyle;
  penColor: string;
  penWidthMm: number;
  penOpacity?: number;
  highlighterColor: string;
  highlighterWidthMm: number;
  eraserMode: EraserMode;
  eraserRadiusMm: number;
  stylusOnly: boolean;
  allowMouseWithStylusOnly: boolean;
}

export interface InkStrokePoint {
  xMm: number;
  yMm: number;
  pressure: number;
  tiltX?: number;
  tiltY?: number;
  t?: number;
}

export interface InkStrokeObject extends PageObjectBase {
  kind: 'stroke';
  groupId?: string;
  tool: 'pen' | 'highlighter';
  penStyle?: PenNibStyle;
  color: string;
  opacity: number;
  widthMm: number;
  hasHardwarePressure?: boolean;
  points: InkStrokePoint[];
}

export interface ShapeFillGradient {
  color1: string;
  color2: string;
  angleDeg: number;
}

export interface AnchorPoint {
  x: number;
  y: number;
}

export interface ShapeObject extends PageObjectBase {
  kind: 'shape';
  groupId?: string;
  shapeType: ShapeKind;
  anchorSpace: AnchorSpace;
  points: AnchorPoint[];
  rx?: number;
  ry?: number;
  startAngleDeg?: number;
  endAngleDeg?: number;
  rotationDeg?: number;
  strokeColor: string;
  strokeWidthMm: number;
  dashStyle: StrokeDashStyle;
  fillColor?: string | null;
  fillGradient?: ShapeFillGradient | null;
  opacity: number;
  label?: string;
}

export interface TextObject extends PageObjectBase {
  kind: 'text';
  groupId?: string;
  anchorSpace: AnchorSpace;
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  rotationDeg?: number;
  text: string;
  fontSizeMm: number;
  color: string;
  backgroundColor?: string | null;
  borderColor?: string | null;
  opacity: number;
}

export interface ImageObject extends PageObjectBase {
  kind: 'image';
  groupId?: string;
  anchorSpace: AnchorSpace;
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  rotationDeg?: number;
  dataUrl: string;
  mimeType: string;
  naturalWidth: number;
  naturalHeight: number;
  opacity: number;
}

export type InequalityShadeMode = 'required' | 'unwanted';

export type GraphFamilyId =
  | 'reciprocal'
  | 'exponential'
  | 'logarithmic'
  | 'trigonometric'
  | 'circle'
  | 'polynomial'
  | 'piecewise'
  | 'parametric'
  | 'inequality';

export interface EquationObject extends PageObjectBase {
  kind: 'equation';
  groupId?: string;
  expression: string;
  label: string;
  color: string;
  lineStyle: EquationLineStyle;
  visible: boolean;
  angleUnit: AngleUnit;
  showLegend: boolean;
  inequalityShadeMode?: InequalityShadeMode;
}

export type TableRowSource = 'manual' | 'generated' | 'generated-edited';
export type TableJoinMode = 'none' | 'straight' | 'smooth';

export interface DataTableRow {
  id: string;
  x: string;
  y: string;
  xNum: number | null;
  yNum: number | null;
  label: string;
  notes: string;
  source: TableRowSource;
  equationId?: string;
}

export interface DataTableState {
  rows: DataTableRow[];
  autoPlot: boolean;
  joinMode: TableJoinMode;
  joinColor: string;
  joinLineStyle: EquationLineStyle;
  joinVisible: boolean;
  genStart: string;
  genEnd: string;
  genStep: string;
  genEquationId: string | null;
}

export interface PlottedPointObject extends PageObjectBase {
  kind: 'point';
  groupId?: string;
  x: number;
  y: number;
  label: string;
  color: string;
  marker: PointMarkerStyle;
  showCoordinates: boolean;
  tableRowId?: string;
}

export interface UnknownPageObject extends PageObjectBase {
  kind: 'generic';
  groupId?: string;
  payload?: unknown;
}

export type PageObject =
  | PlottedPointObject
  | InkStrokeObject
  | ShapeObject
  | TextObject
  | ImageObject
  | EquationObject
  | UnknownPageObject;

export interface GraphPageConfig {
  paperPreset: PaperPresetId;
  paperOrientation: PaperOrientation;
  pageWidthMm: number;
  pageHeightMm: number;
  gridWidthMm: number;
  gridHeightMm: number;
  gridOffsetXmm: number;
  gridOffsetYmm: number;
  minorStepMm: number;
  middleStepMm: number;
  majorStepMm: number;
  originMm: {
    x: number;
    y: number;
  };
  scaleX: AxisScale;
  scaleY: AxisScale;
  axisNames: {
    x: string;
    y: string;
  };
  showAxes: boolean;
  showTickNumbers?: boolean;
  scaleHeaderText?: string;
  customTitle?: string;
  paperBg?: string;
  gridSettings: GridSettings;
}

export interface RuledPageConfig {
  pageWidthMm?: number;
  pageHeightMm?: number;
  lineSpacingMm: number;
  marginXmm: number;
  showMargin: boolean;
  topHeaderMm: number;
  title: string;
  date: string;
  paperBg?: string;
  lineColor?: string;
  marginColor?: string;
}

export interface GraphPage {
  id: string;
  kind: 'graph';
  pageNumber: number;
  config: GraphPageConfig;
  objects: PageObject[];
  dataTable?: DataTableState;
}

export interface RuledPage {
  id: string;
  kind: 'ruled';
  pageNumber: number;
  config: RuledPageConfig;
  objects: PageObject[];
}

export type BookletPage = GraphPage | RuledPage;

export interface Notebook {
  schemaVersion: number;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  pages: BookletPage[];
}

// Day 11: PDF and Reference Workspace types (all coordinates stored in canonical PDF page points, tied to pageNumber)

export type PdfRotationDeg = 0 | 90 | 180 | 270;
export type PdfFitMode = 'custom' | 'fit-page' | 'fit-width';

export type PdfAnnotationTool =
  | 'select'
  | 'hand'
  | 'text-select'
  | 'lasso'
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'text'
  | 'line'
  | 'arrow'
  | 'shape'
  | 'comment'
  | 'sticky-note'
  | 'eraser';

export type PdfShapeSubKind = 'rectangle' | 'ellipse' | 'triangle';

export interface PdfPoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface PdfAnnotationBase {
  id: string;
  pageNumber: number; // 1-indexed PDF page number (1 for single image)
  zIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface PdfStrokeAnnotation extends PdfAnnotationBase {
  kind: 'pen' | 'pencil' | 'highlighter';
  points: PdfPoint[];
  color: string;
  widthPt: number;
  opacity: number;
}

export interface PdfLineAnnotation extends PdfAnnotationBase {
  kind: 'line' | 'arrow';
  start: PdfPoint;
  end: PdfPoint;
  color: string;
  widthPt: number;
  opacity: number;
}

export interface PdfShapeAnnotation extends PdfAnnotationBase {
  kind: 'shape';
  shapeType: PdfShapeSubKind;
  x: number; // canonical PDF minX
  y: number; // canonical PDF minY
  width: number; // canonical PDF deltaX >= 0
  height: number; // canonical PDF deltaY >= 0
  color: string;
  fillColor: string | null;
  widthPt: number;
  opacity: number;
  originRotDeg: PdfRotationDeg;
}

export interface PdfTextAnnotation extends PdfAnnotationBase {
  kind: 'text';
  x: number; // canonical PDF point corresponding to top-left at originRotDeg
  y: number;
  widthPt: number;
  text: string;
  fontSizePt: number;
  color: string;
  backgroundColor: string | null;
  originRotDeg: PdfRotationDeg;
}

export interface PdfStickyNoteAnnotation extends PdfAnnotationBase {
  kind: 'sticky-note';
  x: number; // canonical PDF point corresponding to top-left at originRotDeg
  y: number;
  text: string;
  color: string;
  expanded: boolean;
  originRotDeg: PdfRotationDeg;
}

export interface PdfCommentAnnotation extends PdfAnnotationBase {
  kind: 'comment';
  x: number; // canonical PDF point for anchor pin
  y: number;
  numberLabel: number;
  author: string;
  text: string;
  resolved: boolean;
  color: string;
  originRotDeg: PdfRotationDeg;
}

export type PdfAnnotation =
  | PdfStrokeAnnotation
  | PdfLineAnnotation
  | PdfShapeAnnotation
  | PdfTextAnnotation
  | PdfStickyNoteAnnotation
  | PdfCommentAnnotation;

export interface PdfPageMetadata {
  pageNumber: number;
  viewBox: [number, number, number, number]; // [xMin, yMin, xMax, yMax]
  inherentRotation: PdfRotationDeg;
}

export interface ReferenceDocumentRecord {
  schemaVersion: number;
  id: string;
  sourceKind: 'pdf' | 'image';
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  pageCount: number;
  currentPage: number;
  zoom: number;
  fitMode: PdfFitMode;
  userRotation: PdfRotationDeg;
  imageWidthPx?: number;
  imageHeightPx?: number;
  annotations: PdfAnnotation[];
  updatedAt: string;
}

