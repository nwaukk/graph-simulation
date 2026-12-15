import {
  getMmPerUnit,
  graphToMm,
  gridMmToPageMm,
  mmToGraph,
  pageMmToGridMm,
} from './coordinates';
import { doesPathIntersectStrokeMm } from './ink';
import type {
  AnchorPoint,
  AnchorSpace,
  GraphPageConfig,
  InkStrokeObject,
  PageObject,
  PlottedPointObject,
  ShapeObject,
  TextObject,
} from './types';

export interface MmPoint {
  xMm: number;
  yMm: number;
}

export interface MmBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface RulerInstrumentState {
  visible: boolean;
  xMm: number; // Top-left corner of ruler at 0°
  yMm: number;
  angleDeg: number;
  lengthMm: number;
  widthMm: number;
}

export interface ProtractorInstrumentState {
  visible: boolean;
  cxMm: number;
  cyMm: number;
  angleDeg: number;
  radiusMm: number;
}

export interface CompassInstrumentState {
  visible: boolean;
  cxMm: number;
  cyMm: number;
  radiusMm: number;
  angleDeg: number;
  drawMode: 'arc' | 'circle';
}

export function createDefaultInstruments(): {
  ruler: RulerInstrumentState;
  protractor: ProtractorInstrumentState;
  compass: CompassInstrumentState;
} {
  return {
    ruler: {
      visible: false,
      xMm: 28,
      yMm: 140,
      angleDeg: 0,
      lengthMm: 150,
      widthMm: 22,
    },
    protractor: {
      visible: false,
      cxMm: 105,
      cyMm: 165,
      angleDeg: 0,
      radiusMm: 54,
    },
    compass: {
      visible: false,
      cxMm: 105,
      cyMm: 135,
      radiusMm: 35,
      angleDeg: -25,
      drawMode: 'circle',
    },
  };
}

export function anchorToPageMm(
  pt: AnchorPoint,
  space: AnchorSpace,
  config?: GraphPageConfig,
): MmPoint {
  if (space === 'paper' || !config) {
    return { xMm: pt.x, yMm: pt.y };
  }
  const gMm = graphToMm(pt, {
    originXmm: config.originMm.x,
    originYmm: config.originMm.y,
    scaleX: config.scaleX,
    scaleY: config.scaleY,
  });
  return gridMmToPageMm(gMm, config.gridOffsetXmm, config.gridOffsetYmm);
}

export function pageMmToAnchor(
  mm: MmPoint,
  space: AnchorSpace,
  config?: GraphPageConfig,
): AnchorPoint {
  if (space === 'paper' || !config) {
    return { x: Number(mm.xMm.toFixed(4)), y: Number(mm.yMm.toFixed(4)) };
  }
  const gridMm = pageMmToGridMm(mm, config.gridOffsetXmm, config.gridOffsetYmm);
  const g = mmToGraph(gridMm, {
    originXmm: config.originMm.x,
    originYmm: config.originMm.y,
    scaleX: config.scaleX,
    scaleY: config.scaleY,
  });
  return { x: Number(g.x.toFixed(6)), y: Number(g.y.toFixed(6)) };
}

export function shapeRadiiToMm(
  shape: Pick<ShapeObject, 'anchorSpace' | 'rx' | 'ry' | 'shapeType'>,
  config?: GraphPageConfig,
): { rxMm: number; ryMm: number } {
  const rx = shape.rx ?? 0;
  const ry = shape.ry ?? rx;
  if (shape.shapeType === 'angle-mark' || shape.anchorSpace === 'paper' || !config) {
    return { rxMm: rx, ryMm: ry };
  }
  return {
    rxMm: rx * getMmPerUnit(config.scaleX),
    ryMm: ry * getMmPerUnit(config.scaleY),
  };
}

export function mmRadiiToAnchor(
  rxMm: number,
  ryMm: number,
  space: AnchorSpace,
  shapeType: ShapeObject['shapeType'],
  config?: GraphPageConfig,
): { rx: number; ry: number } {
  if (shapeType === 'angle-mark' || space === 'paper' || !config) {
    return { rx: Number(rxMm.toFixed(4)), ry: Number(ryMm.toFixed(4)) };
  }
  return {
    rx: Number((rxMm / getMmPerUnit(config.scaleX)).toFixed(6)),
    ry: Number((ryMm / getMmPerUnit(config.scaleY)).toFixed(6)),
  };
}

export function convertObjectAnchorSpace(
  obj: PageObject,
  targetSpace: AnchorSpace,
  config?: GraphPageConfig,
): PageObject {
  if (!config) return obj;
  if (obj.kind === 'shape') {
    if (obj.anchorSpace === targetSpace) return obj;
    const ptsMm = obj.points.map((p) => anchorToPageMm(p, obj.anchorSpace, config));
    const nextPoints = ptsMm.map((mm) => pageMmToAnchor(mm, targetSpace, config));
    const { rxMm, ryMm } = shapeRadiiToMm(obj, config);
    const nextRadii = mmRadiiToAnchor(rxMm, ryMm, targetSpace, obj.shapeType, config);
    return {
      ...obj,
      anchorSpace: targetSpace,
      points: nextPoints,
      rx: obj.rx !== undefined ? nextRadii.rx : undefined,
      ry: obj.ry !== undefined ? nextRadii.ry : undefined,
    };
  }
  if (obj.kind === 'text' || obj.kind === 'image') {
    if (obj.anchorSpace === targetSpace) return obj;
    const posMm = anchorToPageMm({ x: obj.x, y: obj.y }, obj.anchorSpace, config);
    const nextPos = pageMmToAnchor(posMm, targetSpace, config);
    return {
      ...obj,
      anchorSpace: targetSpace,
      x: nextPos.x,
      y: nextPos.y,
    };
  }
  return obj;
}

export function rotatePointAroundMm(
  pt: MmPoint,
  center: MmPoint,
  angleDeg: number,
): MmPoint {
  if (Math.abs(angleDeg) < 1e-9) return pt;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.xMm - center.xMm;
  const dy = pt.yMm - center.yMm;
  return {
    xMm: center.xMm + dx * cos - dy * sin,
    yMm: center.yMm + dx * sin + dy * cos,
  };
}

export function getShapeVerticesMm(
  shape: ShapeObject,
  config?: GraphPageConfig,
): MmPoint[] {
  const pts = shape.points.map((p) => anchorToPageMm(p, shape.anchorSpace, config));
  if (pts.length === 0) return [];

  if (shape.shapeType === 'rectangle' && pts.length >= 2) {
    const x1 = Math.min(pts[0].xMm, pts[1].xMm);
    const x2 = Math.max(pts[0].xMm, pts[1].xMm);
    const y1 = Math.min(pts[0].yMm, pts[1].yMm);
    const y2 = Math.max(pts[0].yMm, pts[1].yMm);
    return [
      { xMm: x1, yMm: y1 },
      { xMm: x2, yMm: y1 },
      { xMm: x2, yMm: y2 },
      { xMm: x1, yMm: y2 },
    ];
  }

  if (shape.shapeType === 'projection' && pts.length >= 1 && config) {
    const ptAnchor = shape.points[0];
    const gPt =
      shape.anchorSpace === 'graph'
        ? ptAnchor
        : pageMmToAnchor(pts[0], 'graph', config);
    const ptMm = anchorToPageMm(gPt, 'graph', config);
    const xAxisProj = anchorToPageMm({ x: gPt.x, y: 0 }, 'graph', config);
    const yAxisProj = anchorToPageMm({ x: 0, y: gPt.y }, 'graph', config);
    return [xAxisProj, ptMm, yAxisProj];
  }

  return pts;
}

export function getObjectBoundsMm(
  obj: PageObject,
  config?: GraphPageConfig,
): MmBox | null {
  if (obj.kind === 'point') {
    if (!config) return null;
    const gMm = graphToMm(
      { x: obj.x, y: obj.y },
      {
        originXmm: config.originMm.x,
        originYmm: config.originMm.y,
        scaleX: config.scaleX,
        scaleY: config.scaleY,
      },
    );
    const pMm = gridMmToPageMm(gMm, config.gridOffsetXmm, config.gridOffsetYmm);
    const pad = 4;
    return {
      minX: pMm.xMm - pad,
      minY: pMm.yMm - pad,
      maxX: pMm.xMm + pad,
      maxY: pMm.yMm + pad,
      width: pad * 2,
      height: pad * 2,
      cx: pMm.xMm,
      cy: pMm.yMm,
    };
  }

  if (obj.kind === 'stroke') {
    if (obj.points.length === 0) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of obj.points) {
      if (pt.xMm < minX) minX = pt.xMm;
      if (pt.xMm > maxX) maxX = pt.xMm;
      if (pt.yMm < minY) minY = pt.yMm;
      if (pt.yMm > maxY) maxY = pt.yMm;
    }
    const pad = Math.max(1, obj.widthMm / 2);
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(0.5, maxX - minX),
      height: Math.max(0.5, maxY - minY),
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    };
  }

  if (obj.kind === 'text' || obj.kind === 'image') {
    const pos = anchorToPageMm({ x: obj.x, y: obj.y }, obj.anchorSpace, config);
    const w = Math.max(8, obj.widthMm);
    const h = Math.max(6, obj.heightMm);
    const cx = pos.xMm + w / 2;
    const cy = pos.yMm + h / 2;
    const corners = [
      { xMm: pos.xMm, yMm: pos.yMm },
      { xMm: pos.xMm + w, yMm: pos.yMm },
      { xMm: pos.xMm + w, yMm: pos.yMm + h },
      { xMm: pos.xMm, yMm: pos.yMm + h },
    ].map((c) => rotatePointAroundMm(c, { xMm: cx, yMm: cy }, obj.rotationDeg ?? 0));

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of corners) {
      if (c.xMm < minX) minX = c.xMm;
      if (c.xMm > maxX) maxX = c.xMm;
      if (c.yMm < minY) minY = c.yMm;
      if (c.yMm > maxY) maxY = c.yMm;
    }
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    };
  }

  if (obj.kind === 'shape') {
    if (obj.points.length === 0) return null;
    const pts = getShapeVerticesMm(obj, config);

    if (
      (obj.shapeType === 'circle' || obj.shapeType === 'ellipse' || obj.shapeType === 'arc') &&
      pts.length >= 1
    ) {
      const center = pts[0];
      const { rxMm, ryMm } = shapeRadiiToMm(obj, config);
      const rx = Math.max(1, rxMm);
      const ry = Math.max(1, ryMm);
      const minX = center.xMm - rx;
      const maxX = center.xMm + rx;
      const minY = center.yMm - ry;
      const maxY = center.yMm + ry;
      return {
        minX,
        minY,
        maxX,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
        cx: center.xMm,
        cy: center.yMm,
      };
    }

    if (obj.shapeType === 'intercept-mark' && pts.length >= 1) {
      const p = pts[0];
      const pad = 5;
      return {
        minX: p.xMm - pad,
        minY: p.yMm - pad,
        maxX: p.xMm + pad,
        maxY: p.yMm + pad,
        width: pad * 2,
        height: pad * 2,
        cx: p.xMm,
        cy: p.yMm,
      };
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.xMm < minX) minX = p.xMm;
      if (p.xMm > maxX) maxX = p.xMm;
      if (p.yMm < minY) minY = p.yMm;
      if (p.yMm > maxY) maxY = p.yMm;
    }

    if (obj.rotationDeg) {
      const center = { xMm: (minX + maxX) / 2, yMm: (minY + maxY) / 2 };
      const rotated = pts.map((p) => rotatePointAroundMm(p, center, obj.rotationDeg ?? 0));
      minX = Infinity;
      minY = Infinity;
      maxX = -Infinity;
      maxY = -Infinity;
      for (const p of rotated) {
        if (p.xMm < minX) minX = p.xMm;
        if (p.xMm > maxX) maxX = p.xMm;
        if (p.yMm < minY) minY = p.yMm;
        if (p.yMm > maxY) maxY = p.yMm;
      }
    }

    const pad = Math.max(1.5, obj.strokeWidthMm / 2);
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(2, maxX - minX),
      height: Math.max(2, maxY - minY),
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    };
  }

  return null;
}

export function getSelectionGroupBoundsMm(
  objects: PageObject[],
  config?: GraphPageConfig,
): MmBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let count = 0;
  for (const obj of objects) {
    const b = getObjectBoundsMm(obj, config);
    if (!b) continue;
    count++;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  if (count === 0) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(2, maxX - minX),
    height: Math.max(2, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function distToSegmentMm(p: MmPoint, a: MmPoint, b: MmPoint): number {
  const dx = b.xMm - a.xMm;
  const dy = b.yMm - a.yMm;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) return Math.hypot(p.xMm - a.xMm, p.yMm - a.yMm);
  const t = Math.max(0, Math.min(1, ((p.xMm - a.xMm) * dx + (p.yMm - a.yMm) * dy) / lenSq));
  return Math.hypot(p.xMm - (a.xMm + t * dx), p.yMm - (a.yMm + t * dy));
}

function pointInPolygon(pt: MmPoint, poly: ReadonlyArray<MmPoint>): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].xMm;
    const yi = poly[i].yMm;
    const xj = poly[j].xMm;
    const yj = poly[j].yMm;
    const intersect =
      yi > pt.yMm !== yj > pt.yMm &&
      pt.xMm < ((xj - xi) * (pt.yMm - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function hitTestObjectMm(
  obj: PageObject,
  ptMm: MmPoint,
  toleranceMm: number,
  config?: GraphPageConfig,
): boolean {
  if (obj.kind === 'point') {
    const box = getObjectBoundsMm(obj, config);
    if (!box) return false;
    return Math.hypot(ptMm.xMm - box.cx, ptMm.yMm - box.cy) <= toleranceMm + 2.5;
  }

  if (obj.kind === 'stroke') {
    return doesPathIntersectStrokeMm(obj, [ptMm], toleranceMm);
  }

  if (obj.kind === 'text' || obj.kind === 'image') {
    const box = getObjectBoundsMm(obj, config);
    if (!box) return false;
    return (
      ptMm.xMm >= box.minX - toleranceMm &&
      ptMm.xMm <= box.maxX + toleranceMm &&
      ptMm.yMm >= box.minY - toleranceMm &&
      ptMm.yMm <= box.maxY + toleranceMm
    );
  }

  if (obj.kind === 'shape') {
    const pts = getShapeVerticesMm(obj, config);
    if (pts.length === 0) return false;

    const tol = toleranceMm + obj.strokeWidthMm / 2;

    if (obj.shapeType === 'circle' || obj.shapeType === 'ellipse' || obj.shapeType === 'arc') {
      const center = pts[0];
      const { rxMm, ryMm } = shapeRadiiToMm(obj, config);
      const rx = Math.max(1, rxMm);
      const ry = Math.max(1, ryMm);
      const unrot = rotatePointAroundMm(ptMm, center, -(obj.rotationDeg ?? 0));
      const normDist = Math.hypot((unrot.xMm - center.xMm) / rx, (unrot.yMm - center.yMm) / ry);
      const hasFill = Boolean(obj.fillColor || obj.fillGradient) && obj.shapeType !== 'arc';
      if (hasFill && normDist <= 1 + tol / Math.min(rx, ry)) {
        return true;
      }
      const radialDistMm = Math.abs(normDist - 1) * Math.min(rx, ry);
      return radialDistMm <= tol;
    }

    if (obj.shapeType === 'intercept-mark') {
      return Math.hypot(ptMm.xMm - pts[0].xMm, ptMm.yMm - pts[0].yMm) <= tol + 3;
    }

    const box = getObjectBoundsMm(obj, config);
    const center = box ? { xMm: box.cx, yMm: box.cy } : pts[0];
    const unrot = rotatePointAroundMm(ptMm, center, -(obj.rotationDeg ?? 0));

    const closed =
      obj.shapeType === 'rectangle' ||
      obj.shapeType === 'triangle' ||
      obj.shapeType === 'polygon';
    const hasFill = Boolean(obj.fillColor || obj.fillGradient) && closed;
    if (hasFill && pointInPolygon(unrot, pts)) {
      return true;
    }

    const count = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < count; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (distToSegmentMm(unrot, a, b) <= tol) {
        return true;
      }
    }
    return false;
  }

  return false;
}

export function doesObjectIntersectRectMm(
  obj: PageObject,
  rect: { minX: number; minY: number; maxX: number; maxY: number },
  config?: GraphPageConfig,
): boolean {
  const b = getObjectBoundsMm(obj, config);
  if (!b) return false;
  return !(
    b.maxX < rect.minX ||
    b.minX > rect.maxX ||
    b.maxY < rect.minY ||
    b.minY > rect.maxY
  );
}

export function doesObjectIntersectLassoMm(
  obj: PageObject,
  lasso: ReadonlyArray<MmPoint>,
  config?: GraphPageConfig,
): boolean {
  if (lasso.length < 3) return false;
  const b = getObjectBoundsMm(obj, config);
  if (!b) return false;

  // Quick polygon bounding check
  let lMinX = Infinity;
  let lMinY = Infinity;
  let lMaxX = -Infinity;
  let lMaxY = -Infinity;
  for (const p of lasso) {
    if (p.xMm < lMinX) lMinX = p.xMm;
    if (p.xMm > lMaxX) lMaxX = p.xMm;
    if (p.yMm < lMinY) lMinY = p.yMm;
    if (p.yMm > lMaxY) lMaxY = p.yMm;
  }
  if (b.maxX < lMinX || b.minX > lMaxX || b.maxY < lMinY || b.minY > lMaxY) {
    return false;
  }

  if (pointInPolygon({ xMm: b.cx, yMm: b.cy }, lasso)) {
    return true;
  }

  if (obj.kind === 'stroke') {
    return obj.points.some((pt) => pointInPolygon({ xMm: pt.xMm, yMm: pt.yMm }, lasso));
  }
  if (obj.kind === 'shape') {
    const pts = getShapeVerticesMm(obj, config);
    return pts.some((pt) => pointInPolygon(pt, lasso));
  }
  return false;
}

export function translateObjectMm(
  obj: PageObject,
  dxMm: number,
  dyMm: number,
  config?: GraphPageConfig,
): PageObject {
  if (obj.kind === 'point') {
    if (!config) return obj;
    const cur = anchorToPageMm({ x: obj.x, y: obj.y }, 'graph', config);
    const next = pageMmToAnchor({ xMm: cur.xMm + dxMm, yMm: cur.yMm + dyMm }, 'graph', config);
    return { ...obj, x: next.x, y: next.y };
  }
  if (obj.kind === 'stroke') {
    return {
      ...obj,
      points: obj.points.map((pt) => ({
        ...pt,
        xMm: Number((pt.xMm + dxMm).toFixed(4)),
        yMm: Number((pt.yMm + dyMm).toFixed(4)),
      })),
    };
  }
  if (obj.kind === 'text' || obj.kind === 'image') {
    const cur = anchorToPageMm({ x: obj.x, y: obj.y }, obj.anchorSpace, config);
    const next = pageMmToAnchor(
      { xMm: cur.xMm + dxMm, yMm: cur.yMm + dyMm },
      obj.anchorSpace,
      config,
    );
    return { ...obj, x: next.x, y: next.y };
  }
  if (obj.kind === 'shape') {
    return {
      ...obj,
      points: obj.points.map((p) => {
        const cur = anchorToPageMm(p, obj.anchorSpace, config);
        return pageMmToAnchor(
          { xMm: cur.xMm + dxMm, yMm: cur.yMm + dyMm },
          obj.anchorSpace,
          config,
        );
      }),
    };
  }
  return obj;
}

export function resizeObjectInBoxMm(
  obj: PageObject,
  fromBox: MmBox,
  toBox: MmBox,
  config?: GraphPageConfig,
): PageObject {
  const sx = fromBox.width > 0.5 ? toBox.width / fromBox.width : 1;
  const sy = fromBox.height > 0.5 ? toBox.height / fromBox.height : 1;

  const mapPt = (pt: MmPoint): MmPoint => ({
    xMm: toBox.minX + (pt.xMm - fromBox.minX) * sx,
    yMm: toBox.minY + (pt.yMm - fromBox.minY) * sy,
  });

  if (obj.kind === 'stroke') {
    return {
      ...obj,
      points: obj.points.map((p) => {
        const mapped = mapPt({ xMm: p.xMm, yMm: p.yMm });
        return {
          ...p,
          xMm: Number(mapped.xMm.toFixed(4)),
          yMm: Number(mapped.yMm.toFixed(4)),
        };
      }),
    };
  }

  if (obj.kind === 'text' || obj.kind === 'image') {
    const pos = anchorToPageMm({ x: obj.x, y: obj.y }, obj.anchorSpace, config);
    const mapped = mapPt(pos);
    const nextPos = pageMmToAnchor(mapped, obj.anchorSpace, config);
    return {
      ...obj,
      x: nextPos.x,
      y: nextPos.y,
      widthMm: Math.max(10, Number((obj.widthMm * sx).toFixed(3))),
      heightMm: Math.max(8, Number((obj.heightMm * sy).toFixed(3))),
    };
  }

  if (obj.kind === 'shape') {
    const nextPoints = obj.points.map((p) => {
      const mm = anchorToPageMm(p, obj.anchorSpace, config);
      return pageMmToAnchor(mapPt(mm), obj.anchorSpace, config);
    });
    if (obj.rx !== undefined) {
      const { rxMm, ryMm } = shapeRadiiToMm(obj, config);
      const nextR = mmRadiiToAnchor(
        Math.max(1, rxMm * Math.abs(sx)),
        Math.max(1, ryMm * Math.abs(sy)),
        obj.anchorSpace,
        obj.shapeType,
        config,
      );
      return {
        ...obj,
        points: nextPoints,
        rx: nextR.rx,
        ry: obj.shapeType === 'circle' ? nextR.rx : nextR.ry,
      };
    }
    return { ...obj, points: nextPoints };
  }

  return obj;
}

export function rotateObjectAroundCenterMm(
  obj: PageObject,
  center: MmPoint,
  deltaDeg: number,
  config?: GraphPageConfig,
): PageObject {
  if (obj.kind === 'stroke') {
    return {
      ...obj,
      points: obj.points.map((p) => {
        const r = rotatePointAroundMm({ xMm: p.xMm, yMm: p.yMm }, center, deltaDeg);
        return {
          ...p,
          xMm: Number(r.xMm.toFixed(4)),
          yMm: Number(r.yMm.toFixed(4)),
        };
      }),
    };
  }

  if (obj.kind === 'text' || obj.kind === 'image') {
    const pos = anchorToPageMm({ x: obj.x, y: obj.y }, obj.anchorSpace, config);
    const boxCenter = { xMm: pos.xMm + obj.widthMm / 2, yMm: pos.yMm + obj.heightMm / 2 };
    const nextCenter = rotatePointAroundMm(boxCenter, center, deltaDeg);
    const nextOrigin = pageMmToAnchor(
      { xMm: nextCenter.xMm - obj.widthMm / 2, yMm: nextCenter.yMm - obj.heightMm / 2 },
      obj.anchorSpace,
      config,
    );
    return {
      ...obj,
      x: nextOrigin.x,
      y: nextOrigin.y,
      rotationDeg: ((obj.rotationDeg ?? 0) + deltaDeg) % 360,
    };
  }

  if (obj.kind === 'shape') {
    if (
      obj.shapeType === 'rectangle' ||
      obj.shapeType === 'triangle' ||
      obj.shapeType === 'polygon' ||
      obj.shapeType === 'ellipse'
    ) {
      return {
        ...obj,
        rotationDeg: ((obj.rotationDeg ?? 0) + deltaDeg) % 360,
      };
    }
    return {
      ...obj,
      points: obj.points.map((p) => {
        const mm = anchorToPageMm(p, obj.anchorSpace, config);
        const r = rotatePointAroundMm(mm, center, deltaDeg);
        return pageMmToAnchor(r, obj.anchorSpace, config);
      }),
    };
  }

  return obj;
}

// =========================================================================
// Instrument Helpers (Ruler snap + Protractor readout)
// =========================================================================

export function getRulerEdgesMm(ruler: RulerInstrumentState): {
  topStart: MmPoint;
  topEnd: MmPoint;
  bottomStart: MmPoint;
  bottomEnd: MmPoint;
  unitTangent: MmPoint;
  unitNormal: MmPoint;
} {
  const rad = (ruler.angleDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const nx = -uy;
  const ny = ux;

  const topStart = { xMm: ruler.xMm, yMm: ruler.yMm };
  const topEnd = {
    xMm: ruler.xMm + ux * ruler.lengthMm,
    yMm: ruler.yMm + uy * ruler.lengthMm,
  };
  const bottomStart = {
    xMm: ruler.xMm + nx * ruler.widthMm,
    yMm: ruler.yMm + ny * ruler.widthMm,
  };
  const bottomEnd = {
    xMm: bottomStart.xMm + ux * ruler.lengthMm,
    yMm: bottomStart.yMm + uy * ruler.lengthMm,
  };

  return {
    topStart,
    topEnd,
    bottomStart,
    bottomEnd,
    unitTangent: { xMm: ux, yMm: uy },
    unitNormal: { xMm: nx, yMm: ny },
  };
}

export function snapPointToRulerEdgeMm(
  ptMm: MmPoint,
  ruler: RulerInstrumentState,
  thresholdMm = 4.5,
): { snapped: boolean; pointMm: MmPoint; edge?: 'top' | 'bottom' } {
  if (!ruler.visible) {
    return { snapped: false, pointMm: ptMm };
  }
  const { unitTangent, unitNormal } = getRulerEdgesMm(ruler);
  const dx = ptMm.xMm - ruler.xMm;
  const dy = ptMm.yMm - ruler.yMm;
  const along = dx * unitTangent.xMm + dy * unitTangent.yMm;
  const across = dx * unitNormal.xMm + dy * unitNormal.yMm;

  if (along < -3 || along > ruler.lengthMm + 3) {
    return { snapped: false, pointMm: ptMm };
  }

  const clampedAlong = Math.max(0, Math.min(ruler.lengthMm, along));

  if (Math.abs(across) <= thresholdMm) {
    return {
      snapped: true,
      edge: 'top',
      pointMm: {
        xMm: ruler.xMm + unitTangent.xMm * clampedAlong,
        yMm: ruler.yMm + unitTangent.yMm * clampedAlong,
      },
    };
  }

  if (Math.abs(across - ruler.widthMm) <= thresholdMm) {
    return {
      snapped: true,
      edge: 'bottom',
      pointMm: {
        xMm: ruler.xMm + unitTangent.xMm * clampedAlong + unitNormal.xMm * ruler.widthMm,
        yMm: ruler.yMm + unitTangent.yMm * clampedAlong + unitNormal.yMm * ruler.widthMm,
      },
    };
  }

  return { snapped: false, pointMm: ptMm };
}

// =========================================================================
// Maths Tools Pure Paper-Millimetre Constructions
// =========================================================================

export function extractReferenceLineSegmentMm(
  obj: PageObject,
  config?: GraphPageConfig,
): { aMm: MmPoint; bMm: MmPoint } | null {
  if (obj.kind === 'shape') {
    const pts = getShapeVerticesMm(obj, config);
    if (pts.length >= 2) {
      return { aMm: pts[0], bMm: pts[1] };
    }
  }
  return null;
}

/**
 * Parallel line segment measured strictly in paper millimetres (invariant to unequal X/Y scales).
 */
export function computeParallelLineSegmentMm(
  refA: MmPoint,
  refB: MmPoint,
  throughMm: MmPoint,
  totalLengthMm?: number,
): [MmPoint, MmPoint] | null {
  const dx = refB.xMm - refA.xMm;
  const dy = refB.yMm - refA.yMm;
  const refLen = Math.hypot(dx, dy);
  if (refLen < 1e-6) return null;

  const ux = dx / refLen;
  const uy = dy / refLen;
  const halfLen = (totalLengthMm ?? refLen) / 2;

  return [
    { xMm: throughMm.xMm - ux * halfLen, yMm: throughMm.yMm - uy * halfLen },
    { xMm: throughMm.xMm + ux * halfLen, yMm: throughMm.yMm + uy * halfLen },
  ];
}

/**
 * Perpendicular line segment measured strictly on paper (dot product = 0 in paper millimetres),
 * guaranteed 90° visually even when scaleX != scaleY.
 */
export function computePerpendicularLineSegmentMm(
  refA: MmPoint,
  refB: MmPoint,
  throughMm: MmPoint,
  defaultHalfLenMm = 35,
): [MmPoint, MmPoint] | null {
  const dx = refB.xMm - refA.xMm;
  const dy = refB.yMm - refA.yMm;
  const refLen = Math.hypot(dx, dy);
  if (refLen < 1e-6) return null;

  const ux = dx / refLen;
  const uy = dy / refLen;
  // Projection onto infinite line through refA->refB
  const t = (throughMm.xMm - refA.xMm) * ux + (throughMm.yMm - refA.yMm) * uy;
  const foot: MmPoint = {
    xMm: refA.xMm + t * ux,
    yMm: refA.yMm + t * uy,
  };

  const dist = Math.hypot(throughMm.xMm - foot.xMm, throughMm.yMm - foot.yMm);
  if (dist >= 3) {
    return [throughMm, foot];
  }

  // Point lies directly on the reference line: draw symmetric normal segment
  const nx = -uy;
  const ny = ux;
  return [
    { xMm: foot.xMm - nx * defaultHalfLenMm, yMm: foot.yMm - ny * defaultHalfLenMm },
    { xMm: foot.xMm + nx * defaultHalfLenMm, yMm: foot.yMm + ny * defaultHalfLenMm },
  ];
}

export function computeAngleBetweenRaysDegMm(
  aMm: MmPoint,
  vertexMm: MmPoint,
  cMm: MmPoint,
): {
  angleDeg: number;
  startAngleDeg: number;
  sweepDeg: number;
  isRightAngle: boolean;
} | null {
  const v1x = aMm.xMm - vertexMm.xMm;
  const v1y = aMm.yMm - vertexMm.yMm;
  const v2x = cMm.xMm - vertexMm.xMm;
  const v2y = cMm.yMm - vertexMm.yMm;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 < 1e-6 || m2 < 1e-6) return null;

  const cosTheta = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
  const angleDeg = (Math.acos(cosTheta) * 180) / Math.PI;

  const ang1 = (Math.atan2(v1y, v1x) * 180) / Math.PI;
  const ang2 = (Math.atan2(v2y, v2x) * 180) / Math.PI;
  let sweep = ang2 - ang1;
  while (sweep > 180) sweep -= 360;
  while (sweep < -180) sweep += 360;

  return {
    angleDeg,
    startAngleDeg: ang1,
    sweepDeg: sweep,
    isRightAngle: Math.abs(angleDeg - 90) < 0.75,
  };
}
