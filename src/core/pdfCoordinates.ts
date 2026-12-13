import getStroke from 'perfect-freehand';
import type {
  PdfAnnotation,
  PdfPoint,
  PdfRotationDeg,
  PdfStrokeAnnotation,
} from './types';

export interface PdfPageTransform {
  viewBox: [number, number, number, number];
  scale: number;
  rotationDeg: PdfRotationDeg;
  width: number;
  height: number;
  /** 2D affine matrix [a, b, c, d, e, f] mapping PDF (x, y) -> viewport (vx, vy) */
  transform: [number, number, number, number, number, number];
  pdfToViewport: (pt: PdfPoint) => { x: number; y: number };
  viewportToPdf: (pt: { x: number; y: number }) => PdfPoint;
}

export function normalizePdfRotation(deg: number): PdfRotationDeg {
  const norm = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (norm === 90 || norm === 180 || norm === 270) return norm;
  return 0;
}

/**
 * Pure TypeScript equivalent of PDF.js PageViewport transformation for any viewBox,
 * zoom scale, and total clockwise page rotation (inherent + user rotation).
 */
export function createPdfPageTransform(
  viewBox: [number, number, number, number],
  scale: number,
  rotationDeg: number,
): PdfPageTransform {
  const [vxMin, vyMin, vxMax, vyMax] = viewBox;
  const rot = normalizePdfRotation(rotationDeg);
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;

  const boxW = Math.max(1, vxMax - vxMin);
  const boxH = Math.max(1, vyMax - vyMin);

  let m: [number, number, number, number, number, number];
  let width: number;
  let height: number;

  if (rot === 90) {
    m = [0, s, s, 0, -vyMin * s, -vxMin * s];
    width = boxH * s;
    height = boxW * s;
  } else if (rot === 180) {
    m = [-s, 0, 0, s, vxMax * s, -vyMin * s];
    width = boxW * s;
    height = boxH * s;
  } else if (rot === 270) {
    m = [0, -s, -s, 0, vyMax * s, vxMax * s];
    width = boxH * s;
    height = boxW * s;
  } else {
    m = [s, 0, 0, -s, -vxMin * s, vyMax * s];
    width = boxW * s;
    height = boxH * s;
  }

  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;

  return {
    viewBox: [vxMin, vyMin, vxMax, vyMax],
    scale: s,
    rotationDeg: rot,
    width,
    height,
    transform: m,
    pdfToViewport: (pt) => ({
      x: a * pt.x + c * pt.y + e,
      y: b * pt.x + d * pt.y + f,
    }),
    viewportToPdf: (pt) => {
      const tx = pt.x - e;
      const ty = pt.y - f;
      return {
        x: (d * tx - c * ty) / det,
        y: (-b * tx + a * ty) / det,
      };
    },
  };
}

/**
 * Computes unit direction vectors in canonical unrotated PDF user space for a viewer
 * rotated by `originRotDeg` clockwise.
 * - `right` moves visually right (+x screen)
 * - `down` moves visually down (+y screen)
 */
export function getPdfVisualBasis(originRotDeg: number): {
  right: { dx: number; dy: number };
  down: { dx: number; dy: number };
} {
  const rot = normalizePdfRotation(originRotDeg);
  if (rot === 90) {
    return { right: { dx: 0, dy: 1 }, down: { dx: 1, dy: 0 } };
  }
  if (rot === 180) {
    return { right: { dx: -1, dy: 0 }, down: { dx: 0, dy: 1 } };
  }
  if (rot === 270) {
    return { right: { dx: 0, dy: -1 }, down: { dx: -1, dy: 0 } };
  }
  return { right: { dx: 1, dy: 0 }, down: { dx: 0, dy: -1 } };
}

/**
 * Computes the perfect-freehand outline polygon in canonical PDF page points
 * so live rendering and pdf-lib export use the exact same stroke geometry.
 */
export function getPdfInkOutlinePolygon(stroke: PdfStrokeAnnotation): PdfPoint[] {
  if (stroke.points.length === 0) return [];

  if (stroke.points.length === 1) {
    const p = stroke.points[0];
    const r = Math.max(0.5, stroke.widthPt / 2);
    const circle: PdfPoint[] = [];
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      circle.push({ x: p.x + Math.cos(th) * r, y: p.y + Math.sin(th) * r });
    }
    return circle;
  }

  const inputPts = stroke.points.map((p) => [p.x, p.y, p.pressure ?? 0.5]);
  const hasRealPressure = stroke.points.some(
    (p) => typeof p.pressure === 'number' && Math.abs(p.pressure - 0.5) > 0.03,
  );

  const outline = getStroke(inputPts, {
    size: stroke.widthPt,
    thinning: stroke.kind === 'highlighter' ? 0 : stroke.kind === 'pencil' ? 0.55 : 0.42,
    smoothing: stroke.kind === 'pencil' ? 0.35 : 0.55,
    streamline: stroke.kind === 'pencil' ? 0.3 : 0.45,
    simulatePressure: !hasRealPressure && stroke.kind !== 'highlighter',
    start: { taper: stroke.kind === 'highlighter' ? 0 : stroke.widthPt * 0.6 },
    end: { taper: stroke.kind === 'highlighter' ? 0 : stroke.widthPt * 0.6 },
  });

  return outline.map(([x, y]) => ({ x, y }));
}

export function triangleVerticesForShapePdf(
  shape: {
    x: number;
    y: number;
    width: number;
    height: number;
    originRotDeg: PdfRotationDeg;
  },
): [PdfPoint, PdfPoint, PdfPoint] {
  const x0 = shape.x;
  const x1 = shape.x + shape.width;
  const y0 = shape.y;
  const y1 = shape.y + shape.height;
  const xm = (x0 + x1) / 2;
  const ym = (y0 + y1) / 2;

  const rot = normalizePdfRotation(shape.originRotDeg);
  if (rot === 90) {
    // Visual up = +x? Wait: for 90 CW, screen up is -y... wait:
    // screen right is +y, screen down is +x -> screen up is -x!
    // Left-bottom visual = (x1, y0), right-bottom visual = (x1, y1), top-apex visual = (x0, ym)
    return [
      { x: x0, y: ym },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
    ];
  }
  if (rot === 180) {
    return [
      { x: xm, y: y0 },
      { x: x0, y: y1 },
      { x: x1, y: y1 },
    ];
  }
  if (rot === 270) {
    return [
      { x: x1, y: ym },
      { x: x0, y: y0 },
      { x: x0, y: y1 },
    ];
  }
  // 0 deg: apex at top (y1), base at bottom (y0)
  return [
    { x: xm, y: y1 },
    { x: x0, y: y0 },
    { x: x1, y: y0 },
  ];
}

function distToSegment(p: PdfPoint, a: PdfPoint, b: PdfPoint): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq));
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
}

export function isPointInPolygonPdf(pt: PdfPoint, poly: PdfPoint[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function estimateTextHeightPt(text: string, widthPt: number, fontSizePt: number): number {
  const charsPerLine = Math.max(8, Math.floor(widthPt / (fontSizePt * 0.56)));
  const rawLines = (text || 'Text').split(/\r?\n/);
  let totalLines = 0;
  for (const line of rawLines) {
    totalLines += Math.max(1, Math.ceil(Math.max(1, line.length) / charsPerLine));
  }
  return Math.max(fontSizePt * 1.4, totalLines * fontSizePt * 1.32 + 8);
}

export const STICKY_NOTE_SIZE_PT = { width: 132, height: 84 };
export const COMMENT_PIN_RADIUS_PT = 11;

export function getPdfAnnotationBoundsPdf(annot: PdfAnnotation): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  switch (annot.kind) {
    case 'pen':
    case 'pencil':
    case 'highlighter': {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of annot.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = annot.widthPt / 2;
      if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
      return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
    }
    case 'line':
    case 'arrow': {
      const pad = Math.max(4, annot.widthPt);
      return {
        minX: Math.min(annot.start.x, annot.end.x) - pad,
        minY: Math.min(annot.start.y, annot.end.y) - pad,
        maxX: Math.max(annot.start.x, annot.end.x) + pad,
        maxY: Math.max(annot.start.y, annot.end.y) + pad,
      };
    }
    case 'shape':
      return {
        minX: annot.x,
        minY: annot.y,
        maxX: annot.x + annot.width,
        maxY: annot.y + annot.height,
      };
    case 'text': {
      const h = estimateTextHeightPt(annot.text, annot.widthPt, annot.fontSizePt);
      const { right, down } = getPdfVisualBasis(annot.originRotDeg);
      const c0 = { x: annot.x, y: annot.y };
      const c1 = { x: annot.x + right.dx * annot.widthPt, y: annot.y + right.dy * annot.widthPt };
      const c2 = { x: annot.x + down.dx * h, y: annot.y + down.dy * h };
      const c3 = { x: c1.x + down.dx * h, y: c1.y + down.dy * h };
      const xs = [c0.x, c1.x, c2.x, c3.x];
      const ys = [c0.y, c1.y, c2.y, c3.y];
      return {
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
      };
    }
    case 'sticky-note': {
      const w = annot.expanded ? STICKY_NOTE_SIZE_PT.width : 28;
      const h = annot.expanded ? STICKY_NOTE_SIZE_PT.height : 28;
      const { right, down } = getPdfVisualBasis(annot.originRotDeg);
      const corners = [
        { x: annot.x, y: annot.y },
        { x: annot.x + right.dx * w, y: annot.y + right.dy * w },
        { x: annot.x + down.dx * h, y: annot.y + down.dy * h },
        { x: annot.x + right.dx * w + down.dx * h, y: annot.y + right.dy * w + down.dy * h },
      ];
      return {
        minX: Math.min(...corners.map((c) => c.x)),
        minY: Math.min(...corners.map((c) => c.y)),
        maxX: Math.max(...corners.map((c) => c.x)),
        maxY: Math.max(...corners.map((c) => c.y)),
      };
    }
    case 'comment':
      return {
        minX: annot.x - COMMENT_PIN_RADIUS_PT,
        minY: annot.y - COMMENT_PIN_RADIUS_PT,
        maxX: annot.x + COMMENT_PIN_RADIUS_PT,
        maxY: annot.y + COMMENT_PIN_RADIUS_PT,
      };
  }
}

export function hitTestPdfAnnotation(
  annot: PdfAnnotation,
  pt: PdfPoint,
  hitRadiusPt = 8,
): boolean {
  switch (annot.kind) {
    case 'pen':
    case 'pencil':
    case 'highlighter': {
      const r = hitRadiusPt + annot.widthPt * 0.55;
      for (let i = 0; i < annot.points.length; i++) {
        const a = annot.points[i];
        if (i === 0 && Math.hypot(pt.x - a.x, pt.y - a.y) <= r) return true;
        if (i > 0 && distToSegment(pt, annot.points[i - 1], a) <= r) return true;
      }
      return false;
    }
    case 'line':
    case 'arrow':
      return distToSegment(pt, annot.start, annot.end) <= hitRadiusPt + annot.widthPt * 0.6;
    case 'shape': {
      const b = getPdfAnnotationBoundsPdf(annot);
      return (
        pt.x >= b.minX - hitRadiusPt &&
        pt.x <= b.maxX + hitRadiusPt &&
        pt.y >= b.minY - hitRadiusPt &&
        pt.y <= b.maxY + hitRadiusPt
      );
    }
    case 'text':
    case 'sticky-note':
    case 'comment': {
      const b = getPdfAnnotationBoundsPdf(annot);
      return (
        pt.x >= b.minX - hitRadiusPt &&
        pt.x <= b.maxX + hitRadiusPt &&
        pt.y >= b.minY - hitRadiusPt &&
        pt.y <= b.maxY + hitRadiusPt
      );
    }
  }
}

export function doesPdfAnnotationIntersectLasso(
  annot: PdfAnnotation,
  lassoPdf: PdfPoint[],
): boolean {
  if (lassoPdf.length < 3) return false;
  if (annot.kind === 'pen' || annot.kind === 'pencil' || annot.kind === 'highlighter') {
    if (annot.points.some((p) => isPointInPolygonPdf(p, lassoPdf))) return true;
  }
  const b = getPdfAnnotationBoundsPdf(annot);
  const samples: PdfPoint[] = [
    { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 },
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.minY },
    { x: b.minX, y: b.maxY },
    { x: b.maxX, y: b.maxY },
  ];
  return (
    samples.some((s) => isPointInPolygonPdf(s, lassoPdf)) ||
    lassoPdf.some((lp) => hitTestPdfAnnotation(annot, lp, 4))
  );
}

export function translatePdfAnnotation(
  annot: PdfAnnotation,
  dxPdf: number,
  dyPdf: number,
): PdfAnnotation {
  const now = new Date().toISOString();
  switch (annot.kind) {
    case 'pen':
    case 'pencil':
    case 'highlighter':
      return {
        ...annot,
        updatedAt: now,
        points: annot.points.map((p) => ({ ...p, x: p.x + dxPdf, y: p.y + dyPdf })),
      };
    case 'line':
    case 'arrow':
      return {
        ...annot,
        updatedAt: now,
        start: { ...annot.start, x: annot.start.x + dxPdf, y: annot.start.y + dyPdf },
        end: { ...annot.end, x: annot.end.x + dxPdf, y: annot.end.y + dyPdf },
      };
    case 'shape':
    case 'text':
    case 'sticky-note':
    case 'comment':
      return {
        ...annot,
        updatedAt: now,
        x: annot.x + dxPdf,
        y: annot.y + dyPdf,
      };
  }
}
