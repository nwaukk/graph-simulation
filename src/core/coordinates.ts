import type { AxisScale } from './types';

export const DEFAULT_PX_PER_MM = 96 / 25.4;

export interface GraphPoint {
  x: number;
  y: number;
}

export interface MmPoint {
  xMm: number;
  yMm: number;
}

export interface ScreenPoint {
  xPx: number;
  yPx: number;
}

export interface CoordinateSpaceConfig {
  originXmm: number;
  originYmm: number;
  scaleX: AxisScale;
  scaleY: AxisScale;
}

export interface ViewTransform {
  panX: number;
  panY: number;
  zoom: number;
  pxPerMm: number;
}

export interface GridGeometrySummary {
  majorCols: number;
  majorRows: number;
  minorPerMajorSide: number;
  middlePerMajorSide: number;
  totalMinorCols: number;
  totalMinorRows: number;
}

function assertFinitePositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive finite number (received ${String(value)}).`);
  }
}

export function getMmPerUnit(scale: AxisScale): number {
  assertFinitePositive(scale.cm, 'scale.cm');
  assertFinitePositive(scale.units, 'scale.units');
  return (10 * scale.cm) / scale.units;
}

export function graphToMm(point: GraphPoint, config: CoordinateSpaceConfig): MmPoint {
  const mmPerUnitX = getMmPerUnit(config.scaleX);
  const mmPerUnitY = getMmPerUnit(config.scaleY);

  return {
    xMm: config.originXmm + point.x * mmPerUnitX,
    yMm: config.originYmm - point.y * mmPerUnitY,
  };
}

export function mmToGraph(point: MmPoint, config: CoordinateSpaceConfig): GraphPoint {
  const mmPerUnitX = getMmPerUnit(config.scaleX);
  const mmPerUnitY = getMmPerUnit(config.scaleY);

  return {
    x: (point.xMm - config.originXmm) / mmPerUnitX,
    y: (config.originYmm - point.yMm) / mmPerUnitY,
  };
}

export function mmToScreen(point: MmPoint, view: ViewTransform): ScreenPoint {
  assertFinitePositive(view.zoom, 'view.zoom');
  assertFinitePositive(view.pxPerMm, 'view.pxPerMm');

  const scale = view.pxPerMm * view.zoom;
  return {
    xPx: view.panX + point.xMm * scale,
    yPx: view.panY + point.yMm * scale,
  };
}

export function screenToMm(point: ScreenPoint, view: ViewTransform): MmPoint {
  assertFinitePositive(view.zoom, 'view.zoom');
  assertFinitePositive(view.pxPerMm, 'view.pxPerMm');

  const scale = view.pxPerMm * view.zoom;
  return {
    xMm: (point.xPx - view.panX) / scale,
    yMm: (point.yPx - view.panY) / scale,
  };
}

export function graphToScreen(
  point: GraphPoint,
  config: CoordinateSpaceConfig,
  view: ViewTransform,
): ScreenPoint {
  return mmToScreen(graphToMm(point, config), view);
}

export function screenToGraph(
  point: ScreenPoint,
  config: CoordinateSpaceConfig,
  view: ViewTransform,
): GraphPoint {
  return mmToGraph(screenToMm(point, view), config);
}

export function gridMmToPageMm(
  point: MmPoint,
  offsetXmm: number,
  offsetYmm: number,
): MmPoint {
  return {
    xMm: point.xMm + offsetXmm,
    yMm: point.yMm + offsetYmm,
  };
}

export function pageMmToGridMm(
  point: MmPoint,
  offsetXmm: number,
  offsetYmm: number,
): MmPoint {
  return {
    xMm: point.xMm - offsetXmm,
    yMm: point.yMm - offsetYmm,
  };
}

export function computeGridGeometry(
  widthMm: number,
  heightMm: number,
  majorStepMm: number,
  middleStepMm: number,
  minorStepMm: number,
): GridGeometrySummary {
  assertFinitePositive(widthMm, 'widthMm');
  assertFinitePositive(heightMm, 'heightMm');
  assertFinitePositive(majorStepMm, 'majorStepMm');
  assertFinitePositive(middleStepMm, 'middleStepMm');
  assertFinitePositive(minorStepMm, 'minorStepMm');

  const majorCols = Math.round(widthMm / majorStepMm);
  const majorRows = Math.round(heightMm / majorStepMm);
  const minorPerMajorSide = Math.round(majorStepMm / minorStepMm);
  const middlePerMajorSide = Math.round(majorStepMm / middleStepMm);

  return {
    majorCols,
    majorRows,
    minorPerMajorSide,
    middlePerMajorSide,
    totalMinorCols: Math.round(widthMm / minorStepMm),
    totalMinorRows: Math.round(heightMm / minorStepMm),
  };
}

export const MIN_VIEW_ZOOM = 0.25;
export const MAX_VIEW_ZOOM = 6;

export function clampZoom(zoom: number, minZoom = MIN_VIEW_ZOOM, maxZoom = MAX_VIEW_ZOOM): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(minZoom, Math.min(maxZoom, zoom));
}

export const MAX_ABS_PAN_PX = 100000;

export function sanitizeViewTransform(
  view: Partial<ViewTransform> | null | undefined,
  fallbackPxPerMm = DEFAULT_PX_PER_MM,
): ViewTransform {
  const safePxPerMm =
    typeof fallbackPxPerMm === 'number' &&
    Number.isFinite(fallbackPxPerMm) &&
    fallbackPxPerMm >= 1 &&
    fallbackPxPerMm <= 20
      ? fallbackPxPerMm
      : DEFAULT_PX_PER_MM;

  const pxPerMm =
    typeof view?.pxPerMm === 'number' &&
    Number.isFinite(view.pxPerMm) &&
    view.pxPerMm >= 1 &&
    view.pxPerMm <= 20
      ? view.pxPerMm
      : safePxPerMm;

  const zoom =
    typeof view?.zoom === 'number' && Number.isFinite(view.zoom) && view.zoom > 0
      ? clampZoom(view.zoom, 0.15, MAX_VIEW_ZOOM)
      : 1;

  const panX =
    typeof view?.panX === 'number' && Number.isFinite(view.panX)
      ? Math.max(-MAX_ABS_PAN_PX, Math.min(MAX_ABS_PAN_PX, view.panX))
      : 0;

  const panY =
    typeof view?.panY === 'number' && Number.isFinite(view.panY)
      ? Math.max(-MAX_ABS_PAN_PX, Math.min(MAX_ABS_PAN_PX, view.panY))
      : 0;

  return { panX, panY, zoom, pxPerMm };
}

export function zoomViewAtScreenPoint(
  currentView: ViewTransform,
  nextZoom: number,
  anchorScreen: ScreenPoint,
  minZoom = MIN_VIEW_ZOOM,
  maxZoom = MAX_VIEW_ZOOM,
): ViewTransform {
  const clampedZoom = clampZoom(nextZoom, minZoom, maxZoom);
  const mmAtAnchor = screenToMm(anchorScreen, currentView);
  const scale = currentView.pxPerMm * clampedZoom;

  return {
    panX: anchorScreen.xPx - mmAtAnchor.xMm * scale,
    panY: anchorScreen.yPx - mmAtAnchor.yMm * scale,
    zoom: clampedZoom,
    pxPerMm: currentView.pxPerMm,
  };
}

export function computeFitBoxView(
  viewportWidthPx: number,
  viewportHeightPx: number,
  boxXmm: number,
  boxYmm: number,
  boxWidthMm: number,
  boxHeightMm: number,
  pxPerMm: number,
  paddingPx = 20,
): ViewTransform {
  assertFinitePositive(boxWidthMm, 'boxWidthMm');
  assertFinitePositive(boxHeightMm, 'boxHeightMm');
  assertFinitePositive(pxPerMm, 'pxPerMm');

  const safeW = Math.max(60, viewportWidthPx - paddingPx * 2);
  const safeH = Math.max(60, viewportHeightPx - paddingPx * 2);

  const zoomX = safeW / (boxWidthMm * pxPerMm);
  const zoomY = safeH / (boxHeightMm * pxPerMm);
  const zoom = clampZoom(Math.min(zoomX, zoomY), 0.15, MAX_VIEW_ZOOM);
  const scale = pxPerMm * zoom;

  const boxCentreMmX = boxXmm + boxWidthMm / 2;
  const boxCentreMmY = boxYmm + boxHeightMm / 2;

  return {
    panX: viewportWidthPx / 2 - boxCentreMmX * scale,
    panY: viewportHeightPx / 2 - boxCentreMmY * scale,
    zoom,
    pxPerMm,
  };
}

export function computeFitPageView(
  viewportWidthPx: number,
  viewportHeightPx: number,
  pageWidthMm: number,
  pageHeightMm: number,
  pxPerMm: number,
  paddingPx = 20,
): ViewTransform {
  return computeFitBoxView(
    viewportWidthPx,
    viewportHeightPx,
    0,
    0,
    pageWidthMm,
    pageHeightMm,
    pxPerMm,
    paddingPx,
  );
}

export const WRITING_FIT_MARGIN_PX = 16;
export const WRITING_FIT_MIN_ZOOM = 0.25;
export const WRITING_FIT_MAX_ZOOM = 5;

/**
 * Computes a Fit Width view for the Writing panel:
 * - zoom = (panelInnerWidth - 2 * marginPx) / (pageWidthMm * pxPerMm), clamped to 25%–500%.
 * - Horizontally centred when the fitted page fits within the panel; otherwise anchored at left margin so sideways scrolling works.
 * - Starts at the top of the panel with marginPx, or preserves the same vertical page position when refitting from previousView.
 */
export function computeFitWidthView(
  viewportWidthPx: number,
  viewportHeightPx: number,
  pageWidthMm: number,
  pageHeightMm: number,
  pxPerMm: number,
  marginPx = WRITING_FIT_MARGIN_PX,
  previousView?: ViewTransform | null,
): ViewTransform {
  assertFinitePositive(pageWidthMm, 'pageWidthMm');
  assertFinitePositive(pageHeightMm, 'pageHeightMm');
  assertFinitePositive(pxPerMm, 'pxPerMm');

  const safeViewportW = Math.max(1, viewportWidthPx);
  const safeViewportH = Math.max(1, viewportHeightPx);
  const usableW = Math.max(1, safeViewportW - marginPx * 2);
  const baseWidthPx = pageWidthMm * pxPerMm;
  const zoom = clampZoom(
    usableW / baseWidthPx,
    WRITING_FIT_MIN_ZOOM,
    WRITING_FIT_MAX_ZOOM,
  );
  const scale = pxPerMm * zoom;
  const pageScreenW = pageWidthMm * scale;
  const pageScreenH = pageHeightMm * scale;

  const panX =
    pageScreenW <= safeViewportW - marginPx * 2 + 0.5
      ? (safeViewportW - pageScreenW) / 2
      : marginPx;

  let panY = marginPx;
  if (
    previousView &&
    Number.isFinite(previousView.zoom) &&
    previousView.zoom > 0 &&
    Number.isFinite(previousView.pxPerMm) &&
    previousView.pxPerMm > 0 &&
    Number.isFinite(previousView.panY)
  ) {
    const prevTopMm = screenToMm({ xPx: 0, yPx: marginPx }, previousView).yMm;
    if (prevTopMm > 0.01) {
      const maxTopMm = Math.max(
        0,
        (pageScreenH - Math.max(0, safeViewportH - marginPx * 2)) / scale,
      );
      const clampedTopMm = Math.min(pageHeightMm, Math.max(0, Math.min(prevTopMm, maxTopMm)));
      panY = marginPx - clampedTopMm * scale;
    }
  }

  return {
    panX,
    panY,
    zoom,
    pxPerMm,
  };
}
