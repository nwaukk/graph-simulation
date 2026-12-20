import { getStroke, type StrokeOptions } from 'perfect-freehand';
import type {
  EraserMode,
  InkStrokeObject,
  InkStrokePoint,
  InkToolSettings,
  PenNibStyle,
} from './types';

// Internal multiplier so perfect-freehand's heuristic constants (e.g. F - b < 3)
// operate at 0.05 mm resolution instead of coarsening 0.35 mm strokes.
export const INK_INTERNAL_SCALE = 20;

export const INK_PEN_SWATCHES = [
  { label: 'Classic blue-black ink', hex: '#1B2A4A' },
  { label: 'Royal blue', hex: '#0072B2' },
  { label: 'Vermilion red', hex: '#D55E00' },
  { label: 'Emerald green', hex: '#009E73' },
  { label: 'Plum violet', hex: '#CC79A7' },
  { label: 'Graphite black', hex: '#111827' },
] as const;

export const INK_HIGHLIGHTER_SWATCHES = [
  { label: 'Sunflower yellow', hex: '#FACC15' },
  { label: 'Mint green', hex: '#4ADE80' },
  { label: 'Sky blue', hex: '#60A5FA' },
  { label: 'Rose pink', hex: '#F472B6' },
  { label: 'Amber orange', hex: '#FB923C' },
] as const;

export const INK_PEN_WIDTHS_MM = [
  { label: 'Fine', mm: 0.35 },
  { label: 'Medium', mm: 0.55 },
  { label: 'Bold', mm: 0.9 },
  { label: 'Marker', mm: 1.4 },
] as const;

export const INK_HIGHLIGHTER_WIDTHS_MM = [
  { label: 'Narrow', mm: 3.5 },
  { label: 'Standard', mm: 5.5 },
  { label: 'Wide', mm: 8.0 },
] as const;

export const INK_ERASER_RADII_MM = [
  { label: 'Small', mm: 2.0 },
  { label: 'Medium', mm: 4.5 },
  { label: 'Large', mm: 8.0 },
] as const;

export function clampInkOpacity(raw: number | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  return Math.max(0.15, Math.min(1, Number(raw.toFixed(2))));
}

export function createDefaultInkSettings(): InkToolSettings {
  return {
    penStyle: 'fountain',
    penColor: '#1B2A4A',
    penWidthMm: 0.55,
    penOpacity: 1,
    highlighterColor: '#FACC15',
    highlighterWidthMm: 5.5,
    eraserMode: 'stroke',
    eraserRadiusMm: 4.5,
    stylusOnly: false,
    allowMouseWithStylusOnly: true,
  };
}

export function shouldAcceptInkPointer(
  pointerType: string,
  settings: Pick<InkToolSettings, 'stylusOnly' | 'allowMouseWithStylusOnly'>,
): boolean {
  if (!settings.stylusOnly) {
    return pointerType === 'pen' || pointerType === 'mouse' || pointerType === 'touch' || pointerType === '';
  }
  if (pointerType === 'pen') {
    return true;
  }
  if (pointerType === 'mouse') {
    return settings.allowMouseWithStylusOnly;
  }
  // Reject 'touch' (finger / palm) when stylus-only mode is active
  return false;
}

export function clampPressure(rawPressure: number | undefined): number {
  if (typeof rawPressure !== 'number' || !Number.isFinite(rawPressure) || rawPressure <= 0) {
    return 0.5;
  }
  return Math.max(0.05, Math.min(1, rawPressure));
}

export function computeEffectivePressure(
  pt: InkStrokePoint,
  tool: 'pen' | 'highlighter',
  penStyle: PenNibStyle,
): number {
  const base = clampPressure(pt.pressure);
  if (tool === 'highlighter') {
    return 0.5;
  }
  const tiltMag = Math.min(1, Math.hypot(pt.tiltX ?? 0, pt.tiltY ?? 0) / 65);
  if (penStyle === 'fountain') {
    return Math.min(1, base + tiltMag * 0.16);
  }
  return Math.min(1, base * 0.85 + 0.08 + tiltMag * 0.05);
}

export function getStrokeOutlineMm(
  stroke: Pick<InkStrokeObject, 'points' | 'tool' | 'penStyle' | 'widthMm' | 'hasHardwarePressure'>,
  isComplete = true,
): Array<[number, number]> {
  if (stroke.points.length === 0) return [];

  const penStyle: PenNibStyle = stroke.penStyle ?? 'fountain';
  const scaledPoints = stroke.points.map((pt) => [
    pt.xMm * INK_INTERNAL_SCALE,
    pt.yMm * INK_INTERNAL_SCALE,
    computeEffectivePressure(pt, stroke.tool, penStyle),
  ]);

  const size = Math.max(0.2, stroke.widthMm) * INK_INTERNAL_SCALE;
  const simulate = stroke.tool === 'highlighter' ? false : !stroke.hasHardwarePressure;

  let options: StrokeOptions;
  if (stroke.tool === 'highlighter') {
    options = {
      size,
      thinning: 0,
      smoothing: 0.65,
      streamline: 0.55,
      simulatePressure: false,
      start: { cap: true, taper: 0 },
      end: { cap: true, taper: 0 },
      last: isComplete,
    };
  } else if (penStyle === 'ballpoint') {
    options = {
      size,
      thinning: 0.18,
      smoothing: 0.5,
      streamline: 0.5,
      simulatePressure: simulate,
      start: { cap: true, taper: 3 },
      end: { cap: true, taper: 5 },
      last: isComplete,
    };
  } else {
    options = {
      size,
      thinning: 0.62,
      smoothing: 0.6,
      streamline: 0.55,
      simulatePressure: simulate,
      start: {
        cap: true,
        taper: 12,
        easing: (t) => t * (2 - t),
      },
      end: {
        cap: true,
        taper: 18,
        easing: (t) => --t * t * t + 1,
      },
      last: isComplete,
    };
  }

  const outline = getStroke(scaledPoints, options);
  return outline.map(([x, y]) => [x / INK_INTERNAL_SCALE, y / INK_INTERNAL_SCALE]);
}

function distPointToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const rx = px - projX;
  const ry = py - projY;
  return rx * rx + ry * ry;
}

function isPointNearEraserPathMm(
  xMm: number,
  yMm: number,
  eraserPathMm: ReadonlyArray<{ xMm: number; yMm: number }>,
  thresholdSq: number,
): boolean {
  if (eraserPathMm.length === 0) return false;
  if (eraserPathMm.length === 1) {
    const dx = xMm - eraserPathMm[0].xMm;
    const dy = yMm - eraserPathMm[0].yMm;
    return dx * dx + dy * dy <= thresholdSq;
  }
  for (let i = 1; i < eraserPathMm.length; i++) {
    const a = eraserPathMm[i - 1];
    const b = eraserPathMm[i];
    if (distPointToSegmentSq(xMm, yMm, a.xMm, a.yMm, b.xMm, b.yMm) <= thresholdSq) {
      return true;
    }
  }
  return false;
}

function segmentCrossesCircle(
  a: InkStrokePoint,
  b: InkStrokePoint,
  cx: number,
  cy: number,
  thresholdSq: number,
): boolean {
  return distPointToSegmentSq(cx, cy, a.xMm, a.yMm, b.xMm, b.yMm) <= thresholdSq;
}

export function doesPathIntersectStrokeMm(
  stroke: InkStrokeObject,
  eraserPathMm: ReadonlyArray<{ xMm: number; yMm: number }>,
  radiusMm: number,
): boolean {
  if (stroke.points.length === 0 || eraserPathMm.length === 0) return false;
  const effRadius = radiusMm + stroke.widthMm * 0.45;
  const rSq = effRadius * effRadius;

  // Quick bounding-box reject
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of stroke.points) {
    if (pt.xMm < minX) minX = pt.xMm;
    if (pt.xMm > maxX) maxX = pt.xMm;
    if (pt.yMm < minY) minY = pt.yMm;
    if (pt.yMm > maxY) maxY = pt.yMm;
  }

  let eMinX = Infinity;
  let eMaxX = -Infinity;
  let eMinY = Infinity;
  let eMaxY = -Infinity;
  for (const e of eraserPathMm) {
    if (e.xMm < eMinX) eMinX = e.xMm;
    if (e.xMm > eMaxX) eMaxX = e.xMm;
    if (e.yMm < eMinY) eMinY = e.yMm;
    if (e.yMm > eMaxY) eMaxY = e.yMm;
  }

  if (
    eMaxX + effRadius < minX ||
    eMinX - effRadius > maxX ||
    eMaxY + effRadius < minY ||
    eMinY - effRadius > maxY
  ) {
    return false;
  }

  // Point-in-eraser-capsule check
  for (const pt of stroke.points) {
    if (isPointNearEraserPathMm(pt.xMm, pt.yMm, eraserPathMm, rSq)) {
      return true;
    }
  }

  // Segment-to-eraser-vertex check (handles fast eraser crossing long straight stroke segment)
  for (let i = 1; i < stroke.points.length; i++) {
    const a = stroke.points[i - 1];
    const b = stroke.points[i];
    for (const e of eraserPathMm) {
      if (segmentCrossesCircle(a, b, e.xMm, e.yMm, rSq)) {
        return true;
      }
    }
  }

  return false;
}

function densifyStrokeForPointErase(
  points: InkStrokePoint[],
  stepMm: number,
): InkStrokePoint[] {
  if (points.length <= 1) return points;
  const result: InkStrokePoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const dist = Math.hypot(curr.xMm - prev.xMm, curr.yMm - prev.yMm);
    if (dist > stepMm) {
      const steps = Math.min(48, Math.ceil(dist / stepMm));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        result.push({
          xMm: prev.xMm + (curr.xMm - prev.xMm) * t,
          yMm: prev.yMm + (curr.yMm - prev.yMm) * t,
          pressure: prev.pressure + (curr.pressure - prev.pressure) * t,
          tiltX: prev.tiltX,
          tiltY: prev.tiltY,
          t:
            prev.t !== undefined && curr.t !== undefined
              ? Math.round(prev.t + (curr.t - prev.t) * t)
              : undefined,
        });
      }
    }
    result.push(curr);
  }
  return result;
}

export function eraseStrokeByPointRadiusMm(
  stroke: InkStrokeObject,
  eraserPathMm: ReadonlyArray<{ xMm: number; yMm: number }>,
  radiusMm: number,
  idFactory: () => string,
): { changed: boolean; surviving: InkStrokeObject[] } {
  if (!doesPathIntersectStrokeMm(stroke, eraserPathMm, radiusMm)) {
    return { changed: false, surviving: [stroke] };
  }

  const effRadius = radiusMm + stroke.widthMm * 0.32;
  const rSq = effRadius * effRadius;
  const dense = densifyStrokeForPointErase(
    stroke.points,
    Math.max(0.45, radiusMm * 0.35),
  );

  const chunks: InkStrokePoint[][] = [];
  let current: InkStrokePoint[] = [];
  let erasedAny = false;

  for (const pt of dense) {
    const inside = isPointNearEraserPathMm(pt.xMm, pt.yMm, eraserPathMm, rSq);
    if (inside) {
      erasedAny = true;
      if (current.length >= 2) {
        chunks.push(current);
      }
      current = [];
    } else {
      current.push(pt);
    }
  }

  if (current.length >= 2 || (!erasedAny && current.length > 0)) {
    chunks.push(current);
  }

  if (!erasedAny) {
    return { changed: false, surviving: [stroke] };
  }

  const surviving: InkStrokeObject[] = chunks.map((pts, idx) => ({
    ...stroke,
    id: idx === 0 && chunks.length === 1 ? stroke.id : idFactory(),
    points: pts,
  }));

  return { changed: true, surviving };
}

export function applyEraserToStrokesMm(
  strokes: InkStrokeObject[],
  eraserPathMm: ReadonlyArray<{ xMm: number; yMm: number }>,
  mode: EraserMode,
  radiusMm: number,
  idFactory: () => string,
): { changed: boolean; nextStrokes: InkStrokeObject[] } {
  if (strokes.length === 0 || eraserPathMm.length === 0) {
    return { changed: false, nextStrokes: strokes };
  }

  let changed = false;
  const nextStrokes: InkStrokeObject[] = [];

  for (const stroke of strokes) {
    if (stroke.locked) {
      nextStrokes.push(stroke);
      continue;
    }
    if (mode === 'stroke') {
      if (doesPathIntersectStrokeMm(stroke, eraserPathMm, radiusMm)) {
        changed = true;
      } else {
        nextStrokes.push(stroke);
      }
    } else {
      const res = eraseStrokeByPointRadiusMm(stroke, eraserPathMm, radiusMm, idFactory);
      if (res.changed) {
        changed = true;
        nextStrokes.push(...res.surviving);
      } else {
        nextStrokes.push(stroke);
      }
    }
  }

  return { changed, nextStrokes: changed ? nextStrokes : strokes };
}
