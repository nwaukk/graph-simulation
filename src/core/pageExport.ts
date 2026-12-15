import {
  BlendMode,
  LineCapStyle,
  PDFDocument,
  type PDFFont,
  type PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import { formatPointText } from './analysis';
import {
  computeGridGeometry,
  DEFAULT_PX_PER_MM,
  graphToMm,
  gridMmToPageMm,
  type GraphPoint,
} from './coordinates';
import {
  buildInequalityShadingGeometry,
  equationLineDashArray,
  parseEquation,
  sampleEquationSegments,
} from './equations';
import {
  anchorToPageMm,
  computeAngleBetweenRaysDegMm,
  pageMmToAnchor,
  shapeRadiiToMm,
  type MmPoint,
} from './geometry';
import { getStrokeOutlineMm } from './ink';
import {
  computeVisibleGraphRange,
  formatCleanNumber,
  formatScaleShort,
  generateAxisTicks,
} from './scalesAndAxes';
import { resolveThemePalette, THEME_PRESETS, type ThemePalette } from './themes';
import { createDefaultAppearance } from './themes';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  DEFAULT_RULED_BOTTOM_MARGIN_MM,
  type BookletPage,
  type EquationLineStyle,
  type EquationObject,
  type GraphPage,
  type ImageObject,
  type InkStrokeObject,
  type PageObject,
  type PlottedPointObject,
  type RuledPage,
  type ShapeObject,
  type StrokeDashStyle,
  type TextObject,
} from './types';

export const PDF_POINTS_PER_MM = 72 / 25.4;

export function mmToPdfPoints(mm: number): number {
  return mm * PDF_POINTS_PER_MM;
}

export function paperMmPointToPdfPoint(
  xMm: number,
  yMm: number,
  pageHeightMm: number,
): { x: number; y: number } {
  return {
    x: xMm * PDF_POINTS_PER_MM,
    y: (pageHeightMm - yMm) * PDF_POINTS_PER_MM,
  };
}

export interface PageExportOptions {
  palette?: ThemePalette;
  includeBackground?: boolean;
  includeScaleHeader?: boolean;
  customHeaderText?: string;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizePdfText(input: string): string {
  return input
    .replace(/\u2212/g, '-')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u00d7/g, 'x')
    .replace(/\u00f7/g, '/')
    .replace(/\u2248/g, '~=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u00b2/g, '^2')
    .replace(/\u00b3/g, '^3')
    .replace(/\u03c0/g, 'pi')
    .replace(/\u221a/g, 'sqrt')
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, '?');
}

function hexToPdfRgb(hex: string) {
  const clean = hex.replace(/^#/, '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return rgb(
    (Number.isFinite(r) ? r : 27) / 255,
    (Number.isFinite(g) ? g : 42) / 255,
    (Number.isFinite(b) ? b : 74) / 255,
  );
}

function getDefaultPalette(): ThemePalette {
  return resolveThemePalette(createDefaultAppearance()) ?? {
    ...THEME_PRESETS.classic,
    fontSizePx: 15,
  };
}

function dashMmArrayForShape(style: StrokeDashStyle, widthMm: number): number[] | undefined {
  if (style === 'dashed') {
    const dash = Math.max(1.8, widthMm * 3.6);
    const gap = Math.max(1.2, widthMm * 2.4);
    return [dash, gap];
  }
  if (style === 'dotted') {
    const dot = Math.max(0.35, widthMm * 0.45);
    const gap = Math.max(1.2, widthMm * 2.4);
    return [dot, gap];
  }
  return undefined;
}

function dashMmArrayForEquation(
  lineStyle: EquationLineStyle,
  widthMm: number,
): number[] | undefined {
  const pxDash = equationLineDashArray(lineStyle, widthMm * 3.6);
  if (!pxDash) return undefined;
  return pxDash
    .split(/\s+/)
    .map((n) => Number(n) / 3.6)
    .filter((n) => Number.isFinite(n) && n > 0);
}

function buildStraightPathMm(pts: ReadonlyArray<MmPoint>): string {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].xMm.toFixed(3)} ${pts[0].yMm.toFixed(3)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].xMm.toFixed(3)} ${pts[i].yMm.toFixed(3)}`;
  }
  return d;
}

function buildSmoothCatmullRomPathMm(pts: ReadonlyArray<MmPoint>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].xMm.toFixed(3)} ${pts[0].yMm.toFixed(3)}`;
  if (pts.length === 2) {
    return `M ${pts[0].xMm.toFixed(3)} ${pts[0].yMm.toFixed(3)} L ${pts[1].xMm.toFixed(3)} ${pts[1].yMm.toFixed(3)}`;
  }
  let d = `M ${pts[0].xMm.toFixed(3)} ${pts[0].yMm.toFixed(3)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = i > 0 ? pts[i - 1] : pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i + 2 < pts.length ? pts[i + 2] : pts[i + 1];
    const cp1x = p1.xMm + (p2.xMm - p0.xMm) / 6;
    const cp1y = p1.yMm + (p2.yMm - p0.yMm) / 6;
    const cp2x = p2.xMm - (p3.xMm - p1.xMm) / 6;
    const cp2y = p2.yMm - (p3.yMm - p1.yMm) / 6;
    d += ` C ${cp1x.toFixed(3)} ${cp1y.toFixed(3)}, ${cp2x.toFixed(3)} ${cp2y.toFixed(3)}, ${p2.xMm.toFixed(3)} ${p2.yMm.toFixed(3)}`;
  }
  return d;
}

function sampleCatmullRomPointsMm(pts: ReadonlyArray<MmPoint>, subSteps = 10): MmPoint[] {
  if (pts.length <= 2) return pts.slice();
  const out: MmPoint[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = i > 0 ? pts[i - 1] : pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i + 2 < pts.length ? pts[i + 2] : pts[i + 1];
    for (let s = 1; s <= subSteps; s++) {
      const t = s / subSteps;
      const t2 = t * t;
      const t3 = t2 * t;
      const xMm =
        0.5 *
        (2 * p1.xMm +
          (-p0.xMm + p2.xMm) * t +
          (2 * p0.xMm - 5 * p1.xMm + 4 * p2.xMm - p3.xMm) * t2 +
          (-p0.xMm + 3 * p1.xMm - 3 * p2.xMm + p3.xMm) * t3);
      const yMm =
        0.5 *
        (2 * p1.yMm +
          (-p0.yMm + p2.yMm) * t +
          (2 * p0.yMm - 5 * p1.yMm + 4 * p2.yMm - p3.yMm) * t2 +
          (-p0.yMm + 3 * p1.yMm - 3 * p2.yMm + p3.yMm) * t3);
      out.push({ xMm, yMm });
    }
  }
  return out;
}

function buildArrowTriangleMm(
  tip: MmPoint,
  from: MmPoint,
  lenMm: number,
  halfWidthMm: number,
): { poly: [MmPoint, MmPoint, MmPoint]; basePt: MmPoint } | null {
  const dx = tip.xMm - from.xMm;
  const dy = tip.yMm - from.yMm;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-4) return null;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;
  const actualLen = Math.min(lenMm, dist * 0.45);
  const actualHalf = halfWidthMm * (actualLen / lenMm);
  const bx = tip.xMm - ux * actualLen;
  const by = tip.yMm - uy * actualLen;
  return {
    poly: [
      tip,
      { xMm: bx + nx * actualHalf, yMm: by + ny * actualHalf },
      { xMm: bx - nx * actualHalf, yMm: by - ny * actualHalf },
    ],
    basePt: { xMm: tip.xMm - ux * actualLen * 0.72, yMm: tip.yMm - uy * actualLen * 0.72 },
  };
}

function buildArcPathMm(
  cxMm: number,
  cyMm: number,
  rxMm: number,
  ryMm: number,
  startDeg: number,
  endDeg: number,
): string {
  let sweep = endDeg - startDeg;
  if (Math.abs(sweep) >= 360) sweep = sweep > 0 ? 359.5 : -359.5;
  const startRad = (startDeg * Math.PI) / 180;
  const endRad = ((startDeg + sweep) * Math.PI) / 180;
  const x1 = cxMm + rxMm * Math.cos(startRad);
  const y1 = cyMm + ryMm * Math.sin(startRad);
  const x2 = cxMm + rxMm * Math.cos(endRad);
  const y2 = cyMm + ryMm * Math.sin(endRad);
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  const sweepFlag = sweep >= 0 ? 1 : 0;
  return `M ${x1.toFixed(3)} ${y1.toFixed(3)} A ${rxMm.toFixed(3)} ${ryMm.toFixed(3)} 0 ${largeArc} ${sweepFlag} ${x2.toFixed(3)} ${y2.toFixed(3)}`;
}

function sampleArcPointsMm(
  cxMm: number,
  cyMm: number,
  rxMm: number,
  ryMm: number,
  startDeg: number,
  endDeg: number,
  steps = 36,
): MmPoint[] {
  let sweep = endDeg - startDeg;
  if (Math.abs(sweep) >= 360) sweep = sweep > 0 ? 359.5 : -359.5;
  const pts: MmPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const deg = startDeg + (sweep * i) / steps;
    const rad = (deg * Math.PI) / 180;
    pts.push({
      xMm: cxMm + rxMm * Math.cos(rad),
      yMm: cyMm + ryMm * Math.sin(rad),
    });
  }
  return pts;
}

function buildTableJoinRuns(page: GraphPage): MmPoint[][] {
  const dt = page.dataTable;
  if (!dt || !dt.joinVisible || dt.joinMode === 'none') return [];
  const coordSpace = {
    originXmm: page.config.originMm.x,
    originYmm: page.config.originMm.y,
    scaleX: page.config.scaleX,
    scaleY: page.config.scaleY,
  };
  const runs: MmPoint[][] = [];
  let current: MmPoint[] = [];
  for (const row of dt.rows) {
    if (row.xNum === null || row.yNum === null) {
      if (current.length >= 2) runs.push(current);
      current = [];
    } else {
      current.push(
        gridMmToPageMm(
          graphToMm({ x: row.xNum, y: row.yNum }, coordSpace),
          page.config.gridOffsetXmm,
          page.config.gridOffsetYmm,
        ),
      );
    }
  }
  if (current.length >= 2) runs.push(current);
  return runs;
}

// =========================================================================
// Vector SVG Exporter (Pure Paper Millimetres)
// =========================================================================

function renderShapeToSvg(
  shape: ShapeObject,
  page: BookletPage,
  palette: ThemePalette,
  defsOut: string[],
): string {
  const graphConfig = page.kind === 'graph' ? page.config : undefined;
  const ptsMm = shape.points.map((pt) => anchorToPageMm(pt, shape.anchorSpace, graphConfig));
  if (ptsMm.length === 0) return '';

  const strokeW = Math.max(0.18, shape.strokeWidthMm);
  const dashArr = dashMmArrayForShape(shape.dashStyle, strokeW);
  const dashAttr = dashArr ? ` stroke-dasharray="${dashArr.map((n) => n.toFixed(2)).join(' ')}"` : '';
  const linecap = shape.dashStyle === 'dotted' ? 'round' : 'butt';

  let fillAttr = 'none';
  if (shape.fillGradient) {
    const gradId = `grad-${escapeXml(page.id)}-${escapeXml(shape.id)}`;
    const rad = (shape.fillGradient.angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    defsOut.push(
      `<linearGradient id="${gradId}" x1="${(50 - dx * 50).toFixed(1)}%" y1="${(50 - dy * 50).toFixed(1)}%" x2="${(50 + dx * 50).toFixed(1)}%" y2="${(50 + dy * 50).toFixed(1)}%">` +
        `<stop offset="0%" stop-color="${escapeXml(shape.fillGradient.color1)}" />` +
        `<stop offset="100%" stop-color="${escapeXml(shape.fillGradient.color2)}" />` +
      `</linearGradient>`,
    );
    fillAttr = `url(#${gradId})`;
  } else if (shape.fillColor) {
    fillAttr = escapeXml(shape.fillColor);
  }

  let cxMm = 0;
  let cyMm = 0;
  for (const p of ptsMm) {
    cxMm += p.xMm;
    cyMm += p.yMm;
  }
  cxMm /= ptsMm.length;
  cyMm /= ptsMm.length;
  const rotAttr =
    shape.rotationDeg && Math.abs(shape.rotationDeg) > 1e-4
      ? ` transform="rotate(${shape.rotationDeg.toFixed(2)} ${cxMm.toFixed(2)} ${cyMm.toFixed(2)})"`
      : '';
  const strokeColor = escapeXml(shape.strokeColor);
  const paperBg = escapeXml(
    (page.kind === 'graph' ? page.config.paperBg : page.config.paperBg) ?? palette.paperBg,
  );

  if (
    (shape.shapeType === 'line' ||
      shape.shapeType === 'arrow' ||
      shape.shapeType === 'double-arrow') &&
    ptsMm.length >= 2
  ) {
    const p1 = ptsMm[0];
    const p2 = ptsMm[ptsMm.length - 1];
    const arrowLen = Math.max(2.6, strokeW * 4.2);
    const arrowHalfW = Math.max(1.1, strokeW * 1.9);
    const endHead =
      shape.shapeType === 'arrow' || shape.shapeType === 'double-arrow'
        ? buildArrowTriangleMm(p2, p1, arrowLen, arrowHalfW)
        : null;
    const startHead =
      shape.shapeType === 'double-arrow'
        ? buildArrowTriangleMm(p1, p2, arrowLen, arrowHalfW)
        : null;
    const lineStart = startHead ? startHead.basePt : p1;
    const lineEnd = endHead ? endHead.basePt : p2;

    const parts = [
      `<line x1="${lineStart.xMm.toFixed(3)}" y1="${lineStart.yMm.toFixed(3)}" x2="${lineEnd.xMm.toFixed(3)}" y2="${lineEnd.yMm.toFixed(3)}" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} stroke-linecap="${linecap}" />`,
    ];
    if (endHead) {
      parts.push(
        `<polygon points="${endHead.poly.map((p) => `${p.xMm.toFixed(3)},${p.yMm.toFixed(3)}`).join(' ')}" fill="${strokeColor}" />`,
      );
    }
    if (startHead) {
      parts.push(
        `<polygon points="${startHead.poly.map((p) => `${p.xMm.toFixed(3)},${p.yMm.toFixed(3)}`).join(' ')}" fill="${strokeColor}" />`,
      );
    }
    return `<g opacity="${shape.opacity}"${rotAttr}>${parts.join('')}</g>`;
  }

  if (shape.shapeType === 'polyline' && ptsMm.length >= 2) {
    return `<g opacity="${shape.opacity}"${rotAttr}><polyline points="${ptsMm.map((p) => `${p.xMm.toFixed(3)},${p.yMm.toFixed(3)}`).join(' ')}" fill="none" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} stroke-linecap="${linecap}" stroke-linejoin="round" /></g>`;
  }

  if (shape.shapeType === 'curve' && ptsMm.length >= 2) {
    return `<g opacity="${shape.opacity}"${rotAttr}><path d="${buildSmoothCatmullRomPathMm(ptsMm)}" fill="none" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} stroke-linecap="${linecap}" /></g>`;
  }

  if (shape.shapeType === 'rectangle' && ptsMm.length >= 2) {
    const minX = Math.min(ptsMm[0].xMm, ptsMm[1].xMm);
    const maxX = Math.max(ptsMm[0].xMm, ptsMm[1].xMm);
    const minY = Math.min(ptsMm[0].yMm, ptsMm[1].yMm);
    const maxY = Math.max(ptsMm[0].yMm, ptsMm[1].yMm);
    return `<g opacity="${shape.opacity}"${rotAttr}><rect x="${minX.toFixed(3)}" y="${minY.toFixed(3)}" width="${Math.max(0.3, maxX - minX).toFixed(3)}" height="${Math.max(0.3, maxY - minY).toFixed(3)}" fill="${fillAttr}" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} /></g>`;
  }

  if ((shape.shapeType === 'triangle' || shape.shapeType === 'polygon') && ptsMm.length >= 2) {
    if (ptsMm.length >= 3) {
      return `<g opacity="${shape.opacity}"${rotAttr}><polygon points="${ptsMm.map((p) => `${p.xMm.toFixed(3)},${p.yMm.toFixed(3)}`).join(' ')}" fill="${fillAttr}" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} stroke-linejoin="round" /></g>`;
    }
    return `<g opacity="${shape.opacity}"${rotAttr}><line x1="${ptsMm[0].xMm.toFixed(3)}" y1="${ptsMm[0].yMm.toFixed(3)}" x2="${ptsMm[1].xMm.toFixed(3)}" y2="${ptsMm[1].yMm.toFixed(3)}" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} /></g>`;
  }

  if ((shape.shapeType === 'circle' || shape.shapeType === 'ellipse') && ptsMm.length >= 1) {
    const c = ptsMm[0];
    const { rxMm, ryMm } = shapeRadiiToMm(shape, graphConfig);
    return `<g opacity="${shape.opacity}"${rotAttr}><ellipse cx="${c.xMm.toFixed(3)}" cy="${c.yMm.toFixed(3)}" rx="${Math.max(0.3, rxMm).toFixed(3)}" ry="${Math.max(0.3, shape.shapeType === 'circle' ? rxMm : ryMm).toFixed(3)}" fill="${fillAttr}" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} /></g>`;
  }

  if (shape.shapeType === 'arc' && ptsMm.length >= 1) {
    const c = ptsMm[0];
    const { rxMm, ryMm } = shapeRadiiToMm(shape, graphConfig);
    const d = buildArcPathMm(
      c.xMm,
      c.yMm,
      Math.max(0.3, rxMm),
      Math.max(0.3, ryMm),
      shape.startAngleDeg ?? 0,
      shape.endAngleDeg ?? 180,
    );
    return `<g opacity="${shape.opacity}"${rotAttr}><path d="${d}" fill="none" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} stroke-linecap="${linecap}" /></g>`;
  }

  if (
    (shape.shapeType === 'axis-x-ruled' || shape.shapeType === 'axis-y-ruled') &&
    ptsMm.length >= 2
  ) {
    const isX = shape.shapeType === 'axis-x-ruled';
    const p1 = ptsMm[0];
    const p2 = ptsMm[1];
    const startMm: MmPoint = isX
      ? { xMm: Math.min(p1.xMm, p2.xMm), yMm: p1.yMm }
      : { xMm: p1.xMm, yMm: Math.max(p1.yMm, p2.yMm) };
    const endMm: MmPoint = isX
      ? { xMm: Math.max(p1.xMm, p2.xMm), yMm: p1.yMm }
      : { xMm: p1.xMm, yMm: Math.min(p1.yMm, p2.yMm) };
    const head = buildArrowTriangleMm(endMm, startMm, Math.max(2.4, strokeW * 4.2), Math.max(1.0, strokeW * 1.8));
    const spanMm = isX ? endMm.xMm - startMm.xMm : startMm.yMm - endMm.yMm;
    const stepMm = graphConfig ? Math.max(5, graphConfig.majorStepMm) : 20;
    const parts: string[] = [
      `<line x1="${startMm.xMm.toFixed(3)}" y1="${startMm.yMm.toFixed(3)}" x2="${(head ? head.basePt.xMm : endMm.xMm).toFixed(3)}" y2="${(head ? head.basePt.yMm : endMm.yMm).toFixed(3)}" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}"${dashAttr} />`,
    ];
    if (head) {
      parts.push(
        `<polygon points="${head.poly.map((p) => `${p.xMm.toFixed(3)},${p.yMm.toFixed(3)}`).join(' ')}" fill="${strokeColor}" />`,
      );
    }
    if (spanMm > 4) {
      const count = Math.floor(spanMm / stepMm);
      for (let i = 1; i < count; i++) {
        if (isX) {
          const tx = startMm.xMm + i * stepMm;
          parts.push(
            `<line x1="${tx.toFixed(3)}" y1="${(startMm.yMm - 1.2).toFixed(3)}" x2="${tx.toFixed(3)}" y2="${(startMm.yMm + 1.2).toFixed(3)}" stroke="${strokeColor}" stroke-width="${(strokeW * 0.75).toFixed(3)}" />`,
          );
        } else {
          const ty = startMm.yMm - i * stepMm;
          parts.push(
            `<line x1="${(startMm.xMm - 1.2).toFixed(3)}" y1="${ty.toFixed(3)}" x2="${(startMm.xMm + 1.2).toFixed(3)}" y2="${ty.toFixed(3)}" stroke="${strokeColor}" stroke-width="${(strokeW * 0.75).toFixed(3)}" />`,
          );
        }
      }
    }
    const axisLabel =
      shape.label ?? (isX ? graphConfig?.axisNames.x || 'x' : graphConfig?.axisNames.y || 'y');
    parts.push(
      `<text x="${(isX ? endMm.xMm - 0.6 : endMm.xMm + 2.2).toFixed(3)}" y="${(isX ? endMm.yMm + 4.0 : endMm.yMm + 2.8).toFixed(3)}" text-anchor="${isX ? 'end' : 'start'}" fill="${strokeColor}" font-size="3.4" font-weight="700" font-style="italic" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(axisLabel)}</text>`,
    );
    return `<g opacity="${shape.opacity}">${parts.join('')}</g>`;
  }

  if (shape.shapeType === 'projection' && ptsMm.length >= 1 && graphConfig) {
    const gAnchor =
      shape.anchorSpace === 'graph'
        ? shape.points[0]
        : pageMmToAnchor(ptsMm[0], 'graph', graphConfig);
    const ptMm = anchorToPageMm(gAnchor, 'graph', graphConfig);
    const xAxisMm = anchorToPageMm({ x: gAnchor.x, y: 0 }, 'graph', graphConfig);
    const yAxisMm = anchorToPageMm({ x: 0, y: gAnchor.y }, 'graph', graphConfig);
    const dAttr = dashArr ? dashArr.map((n) => n.toFixed(2)).join(' ') : '1.4 1.1';
    return (
      `<g opacity="${shape.opacity}">` +
      `<line x1="${ptMm.xMm.toFixed(3)}" y1="${ptMm.yMm.toFixed(3)}" x2="${xAxisMm.xMm.toFixed(3)}" y2="${xAxisMm.yMm.toFixed(3)}" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}" stroke-dasharray="${dAttr}" />` +
      `<line x1="${ptMm.xMm.toFixed(3)}" y1="${ptMm.yMm.toFixed(3)}" x2="${yAxisMm.xMm.toFixed(3)}" y2="${yAxisMm.yMm.toFixed(3)}" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}" stroke-dasharray="${dAttr}" />` +
      `<circle cx="${xAxisMm.xMm.toFixed(3)}" cy="${xAxisMm.yMm.toFixed(3)}" r="0.85" fill="${strokeColor}" />` +
      `<circle cx="${yAxisMm.xMm.toFixed(3)}" cy="${yAxisMm.yMm.toFixed(3)}" r="0.85" fill="${strokeColor}" />` +
      `<circle cx="${ptMm.xMm.toFixed(3)}" cy="${ptMm.yMm.toFixed(3)}" r="1.0" fill="${paperBg}" stroke="${strokeColor}" stroke-width="0.45" />` +
      `</g>`
    );
  }

  if (shape.shapeType === 'angle-mark' && ptsMm.length >= 3) {
    const aMm = ptsMm[0];
    const vMm = ptsMm[1];
    const cMm = ptsMm[2];
    const info = computeAngleBetweenRaysDegMm(aMm, vMm, cMm);
    if (!info) return '';
    const { rxMm } = shapeRadiiToMm(shape, graphConfig);
    const radiusMm = Math.max(5, rxMm || 10);
    const bisector = ((info.startAngleDeg + info.sweepDeg / 2) * Math.PI) / 180;
    const labelX = vMm.xMm + Math.cos(bisector) * (radiusMm + 3.6);
    const labelY = vMm.yMm + Math.sin(bisector) * (radiusMm + 3.6);
    const labelText = shape.label ?? (info.isRightAngle ? '90°' : `${info.angleDeg.toFixed(1)}°`);
    const arcOrBox = buildArcPathMm(
      vMm.xMm,
      vMm.yMm,
      radiusMm,
      radiusMm,
      info.startAngleDeg,
      info.startAngleDeg + info.sweepDeg,
    );
    return (
      `<g opacity="${shape.opacity}">` +
      `<path d="${arcOrBox}" fill="none" stroke="${strokeColor}" stroke-width="${strokeW.toFixed(3)}" />` +
      `<text x="${labelX.toFixed(3)}" y="${(labelY + 1.1).toFixed(3)}" text-anchor="middle" fill="${strokeColor}" font-size="3.2" font-weight="700" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(labelText)}</text>` +
      `</g>`
    );
  }

  if (shape.shapeType === 'intercept-mark' && ptsMm.length >= 1) {
    const p = ptsMm[0];
    const gCoord =
      shape.anchorSpace === 'graph'
        ? shape.points[0]
        : graphConfig
          ? pageMmToAnchor(p, 'graph', graphConfig)
          : shape.points[0];
    const label =
      shape.label ?? `(${formatCleanNumber(gCoord.x)}, ${formatCleanNumber(gCoord.y)})`;
    return (
      `<g opacity="${shape.opacity}">` +
      `<circle cx="${p.xMm.toFixed(3)}" cy="${p.yMm.toFixed(3)}" r="1.6" fill="none" stroke="${strokeColor}" stroke-width="${Math.max(0.4, strokeW).toFixed(3)}" />` +
      `<line x1="${(p.xMm - 1.6).toFixed(3)}" y1="${p.yMm.toFixed(3)}" x2="${(p.xMm + 1.6).toFixed(3)}" y2="${p.yMm.toFixed(3)}" stroke="${strokeColor}" stroke-width="0.35" />` +
      `<line x1="${p.xMm.toFixed(3)}" y1="${(p.yMm - 1.6).toFixed(3)}" x2="${p.xMm.toFixed(3)}" y2="${(p.yMm + 1.6).toFixed(3)}" stroke="${strokeColor}" stroke-width="0.35" />` +
      `<text x="${(p.xMm + 2.4).toFixed(3)}" y="${(p.yMm - 2.0).toFixed(3)}" fill="${strokeColor}" font-size="3.1" font-weight="700" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(label)}</text>` +
      `</g>`
    );
  }

  return '';
}

function renderTextToSvg(textObj: TextObject, graphConfig?: GraphPage['config']): string {
  const posMm = anchorToPageMm({ x: textObj.x, y: textObj.y }, textObj.anchorSpace, graphConfig);
  const cx = posMm.xMm + textObj.widthMm / 2;
  const cy = posMm.yMm + textObj.heightMm / 2;
  const rotAttr =
    textObj.rotationDeg && Math.abs(textObj.rotationDeg) > 1e-4
      ? ` transform="rotate(${textObj.rotationDeg.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)})"`
      : '';
  const fontSize = Math.max(2.4, textObj.fontSizeMm);
  const lines = (textObj.text || '').split(/\r?\n/);
  const parts: string[] = [];

  if (textObj.backgroundColor || textObj.borderColor) {
    parts.push(
      `<rect x="${posMm.xMm.toFixed(3)}" y="${posMm.yMm.toFixed(3)}" width="${textObj.widthMm.toFixed(3)}" height="${textObj.heightMm.toFixed(3)}" rx="0.9" fill="${escapeXml(textObj.backgroundColor || 'none')}" stroke="${escapeXml(textObj.borderColor || 'none')}" stroke-width="0.3" />`,
    );
  }
  lines.forEach((line, idx) => {
    const y = posMm.yMm + fontSize * 1.05 + idx * fontSize * 1.32;
    parts.push(
      `<text x="${(posMm.xMm + 1.4).toFixed(3)}" y="${y.toFixed(3)}" fill="${escapeXml(textObj.color)}" font-size="${fontSize.toFixed(2)}" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(line)}</text>`,
    );
  });
  return `<g opacity="${textObj.opacity}"${rotAttr}>${parts.join('')}</g>`;
}

function renderImageToSvg(imgObj: ImageObject, graphConfig?: GraphPage['config']): string {
  const posMm = anchorToPageMm({ x: imgObj.x, y: imgObj.y }, imgObj.anchorSpace, graphConfig);
  const cx = posMm.xMm + imgObj.widthMm / 2;
  const cy = posMm.yMm + imgObj.heightMm / 2;
  const rotAttr =
    imgObj.rotationDeg && Math.abs(imgObj.rotationDeg) > 1e-4
      ? ` transform="rotate(${imgObj.rotationDeg.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)})"`
      : '';
  return `<g opacity="${imgObj.opacity}"${rotAttr}><image href="${escapeXml(imgObj.dataUrl)}" x="${posMm.xMm.toFixed(3)}" y="${posMm.yMm.toFixed(3)}" width="${imgObj.widthMm.toFixed(3)}" height="${imgObj.heightMm.toFixed(3)}" preserveAspectRatio="none" /></g>`;
}

function renderInkStrokeToSvg(stroke: InkStrokeObject): string {
  const outline = getStrokeOutlineMm(stroke, true);
  if (outline.length < 3) return '';
  let d = `M ${outline[0][0].toFixed(3)} ${outline[0][1].toFixed(3)}`;
  for (let i = 1; i < outline.length; i++) {
    d += ` L ${outline[i][0].toFixed(3)} ${outline[i][1].toFixed(3)}`;
  }
  d += ' Z';
  return `<path d="${d}" fill="${escapeXml(stroke.color)}" fill-opacity="${Math.max(0.08, Math.min(1, stroke.opacity)).toFixed(3)}" />`;
}

export function exportPageToSvgString(
  page: BookletPage,
  options: PageExportOptions = {},
): string {
  const palette = options.palette ?? getDefaultPalette();
  const includeBg = options.includeBackground ?? true;
  const pageWidthMm = page.config.pageWidthMm ?? A4_WIDTH_MM;
  const pageHeightMm = page.config.pageHeightMm ?? A4_HEIGHT_MM;

  const defs: string[] = [];
  const layers: string[] = [];
  const sheetBg = page.config.paperBg ?? palette.paperBg;

  if (includeBg) {
    layers.push(
      `<rect x="0" y="0" width="${pageWidthMm}" height="${pageHeightMm}" fill="${escapeXml(sheetBg)}" />`,
    );
  }

  if (page.kind === 'graph') {
    const { config } = page;
    const gridClipId = `grid-clip-${escapeXml(page.id)}`;
    defs.push(
      `<clipPath id="${gridClipId}"><rect x="${config.gridOffsetXmm}" y="${config.gridOffsetYmm}" width="${config.gridWidthMm}" height="${config.gridHeightMm}" /></clipPath>`,
    );

    const geom = computeGridGeometry(
      config.gridWidthMm,
      config.gridHeightMm,
      config.majorStepMm,
      config.middleStepMm,
      config.minorStepMm,
    );
    const minorPerMiddle = Math.round(config.middleStepMm / config.minorStepMm);
    const minorPerMajor = geom.minorPerMajorSide;
    const middlePerMajor = geom.middlePerMajorSide;
    const { minor, middle, major } = config.gridSettings;

    const x0 = config.gridOffsetXmm;
    const y0 = config.gridOffsetYmm;
    const x1 = x0 + config.gridWidthMm;
    const y1 = y0 + config.gridHeightMm;

    // Gridlines: minor (2mm), middle (10mm), major (20mm)
    if (minor.visible && minor.opacity > 0) {
      let path = '';
      for (let i = 0; i <= geom.totalMinorCols; i++) {
        if ((major.visible && i % minorPerMajor === 0) || (middle.visible && i % minorPerMiddle === 0)) {
          continue;
        }
        const x = (x0 + i * config.minorStepMm).toFixed(3);
        path += `M ${x} ${y0} L ${x} ${y1} `;
      }
      for (let j = 0; j <= geom.totalMinorRows; j++) {
        if ((major.visible && j % minorPerMajor === 0) || (middle.visible && j % minorPerMiddle === 0)) {
          continue;
        }
        const y = (y0 + j * config.minorStepMm).toFixed(3);
        path += `M ${x0} ${y} L ${x1} ${y} `;
      }
      if (path) {
        layers.push(
          `<path d="${path.trim()}" fill="none" stroke="${escapeXml(minor.color)}" stroke-opacity="${minor.opacity}" stroke-width="${minor.thicknessMm}" />`,
        );
      }
    }

    if (middle.visible && middle.opacity > 0) {
      const cols = Math.round(config.gridWidthMm / config.middleStepMm);
      const rows = Math.round(config.gridHeightMm / config.middleStepMm);
      let path = '';
      for (let i = 0; i <= cols; i++) {
        if (major.visible && i % middlePerMajor === 0) continue;
        const x = (x0 + i * config.middleStepMm).toFixed(3);
        path += `M ${x} ${y0} L ${x} ${y1} `;
      }
      for (let j = 0; j <= rows; j++) {
        if (major.visible && j % middlePerMajor === 0) continue;
        const y = (y0 + j * config.middleStepMm).toFixed(3);
        path += `M ${x0} ${y} L ${x1} ${y} `;
      }
      if (path) {
        layers.push(
          `<path d="${path.trim()}" fill="none" stroke="${escapeXml(middle.color)}" stroke-opacity="${middle.opacity}" stroke-width="${middle.thicknessMm}" />`,
        );
      }
    }

    if (major.visible && major.opacity > 0) {
      let path = '';
      for (let i = 0; i <= geom.majorCols; i++) {
        const x = (x0 + i * config.majorStepMm).toFixed(3);
        path += `M ${x} ${y0} L ${x} ${y1} `;
      }
      for (let j = 0; j <= geom.majorRows; j++) {
        const y = (y0 + j * config.majorStepMm).toFixed(3);
        path += `M ${x0} ${y} L ${x1} ${y} `;
      }
      if (path) {
        layers.push(
          `<path d="${path.trim()}" fill="none" stroke="${escapeXml(major.color)}" stroke-opacity="${major.opacity}" stroke-width="${major.thicknessMm}" />`,
        );
      }
    }

    // Optional top-margin scale / title header (for generated graph paper or clean print sheet)
    const headerText =
      options.customHeaderText ??
      config.scaleHeaderText ??
      (options.includeScaleHeader
        ? `Scale: ${config.axisNames.x} = ${formatScaleShort(config.scaleX)}, ${config.axisNames.y} = ${formatScaleShort(config.scaleY)}`
        : '');
    if (headerText) {
      layers.push(
        `<text x="${x0.toFixed(2)}" y="${Math.max(7, y0 - 3.2).toFixed(2)}" fill="${escapeXml(palette.inkColor)}" font-size="3.4" font-weight="700" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(headerText)}</text>`,
      );
    }

    // Equations & inequality regions (clipped to grid)
    const visibleRange = computeVisibleGraphRange(config);
    const coordSpace = {
      originXmm: config.originMm.x,
      originYmm: config.originMm.y,
      scaleX: config.scaleX,
      scaleY: config.scaleY,
    };
    const g2p = (pt: GraphPoint): MmPoint =>
      gridMmToPageMm(graphToMm(pt, coordSpace), config.gridOffsetXmm, config.gridOffsetYmm);

    const equations = page.objects.filter(
      (o): o is EquationObject => o.kind === 'equation' && o.visible,
    );
    const gridContent: string[] = [];

    for (const eq of equations) {
      const parsed = parseEquation(eq.expression, eq.angleUnit);
      if (!parsed.ok) continue;

      if (parsed.kind === 'inequality') {
        const shade = buildInequalityShadingGeometry(
          parsed,
          eq.inequalityShadeMode ?? 'required',
          visibleRange.xMin,
          visibleRange.xMax,
          visibleRange.yMin,
          visibleRange.yMax,
        );
        for (const poly of shade.polygons) {
          const ptsStr = poly
            .map((gp) => {
              const p = g2p(gp);
              return `${p.xMm.toFixed(3)},${p.yMm.toFixed(3)}`;
            })
            .join(' ');
          gridContent.push(
            `<polygon points="${ptsStr}" fill="${escapeXml(eq.color)}" fill-opacity="${eq.inequalityShadeMode === 'unwanted' ? '0.16' : '0.18'}" />`,
          );
        }
        const boundarySegs = sampleEquationSegments(
          parsed,
          visibleRange.xMin,
          visibleRange.xMax,
          visibleRange.yMin,
          visibleRange.yMax,
          260,
        );
        for (const seg of boundarySegs) {
          const mmPts = seg.map(g2p);
          const dash = parsed.strict ? ' stroke-dasharray="2.4 1.6"' : '';
          gridContent.push(
            `<path d="${buildStraightPathMm(mmPts)}" fill="none" stroke="${escapeXml(eq.color)}" stroke-width="0.65"${dash} stroke-linecap="round" />`,
          );
        }
      } else {
        const segs = sampleEquationSegments(
          parsed,
          visibleRange.xMin,
          visibleRange.xMax,
          visibleRange.yMin,
          visibleRange.yMax,
          300,
        );
        const dashArr = dashMmArrayForEquation(eq.lineStyle, 0.65);
        const dash = dashArr ? ` stroke-dasharray="${dashArr.map((n) => n.toFixed(2)).join(' ')}"` : '';
        for (const seg of segs) {
          const mmPts = seg.map(g2p);
          gridContent.push(
            `<path d="${buildStraightPathMm(mmPts)}" fill="none" stroke="${escapeXml(eq.color)}" stroke-width="0.65"${dash} stroke-linecap="round" stroke-linejoin="round" />`,
          );
        }
      }
    }

    // Data table joined runs
    const tableRuns = buildTableJoinRuns(page);
    if (tableRuns.length > 0 && page.dataTable) {
      const dashArr = dashMmArrayForEquation(page.dataTable.joinLineStyle, 0.6);
      const dash = dashArr ? ` stroke-dasharray="${dashArr.map((n) => n.toFixed(2)).join(' ')}"` : '';
      for (const run of tableRuns) {
        const d =
          page.dataTable.joinMode === 'smooth'
            ? buildSmoothCatmullRomPathMm(run)
            : buildStraightPathMm(run);
        gridContent.push(
          `<path d="${d}" fill="none" stroke="${escapeXml(page.dataTable.joinColor)}" stroke-width="0.6"${dash} stroke-linecap="round" />`,
        );
      }
    }

    if (gridContent.length > 0) {
      layers.push(`<g clip-path="url(#${gridClipId})">${gridContent.join('')}</g>`);
    }

    // Axes, arrows, ticks, tick numbers
    if (config.showAxes) {
      const originPageMm = gridMmToPageMm(
        { xMm: config.originMm.x, yMm: config.originMm.y },
        config.gridOffsetXmm,
        config.gridOffsetYmm,
      );
      const overhang = Math.min(3.5, Math.max(1.5, Math.min(x0, y0) - 1.5));
      const xStart: MmPoint = { xMm: x0, yMm: originPageMm.yMm };
      const xEnd: MmPoint = { xMm: x1 + overhang, yMm: originPageMm.yMm };
      const yStart: MmPoint = { xMm: originPageMm.xMm, yMm: y1 };
      const yEnd: MmPoint = { xMm: originPageMm.xMm, yMm: y0 - overhang };

      const xVisible = originPageMm.yMm >= y0 - 0.5 && originPageMm.yMm <= y1 + 0.5;
      const yVisible = originPageMm.xMm >= x0 - 0.5 && originPageMm.xMm <= x1 + 0.5;
      const axisParts: string[] = [];
      const ink = escapeXml(palette.inkColor);

      if (xVisible) {
        const head = buildArrowTriangleMm(xEnd, xStart, 2.8, 1.3);
        axisParts.push(
          `<line x1="${xStart.xMm.toFixed(3)}" y1="${xStart.yMm.toFixed(3)}" x2="${(head ? head.basePt.xMm : xEnd.xMm).toFixed(3)}" y2="${xEnd.yMm.toFixed(3)}" stroke="${ink}" stroke-width="0.52" />`,
        );
        if (head) {
          axisParts.push(
            `<polygon points="${head.poly.map((p) => `${p.xMm.toFixed(3)},${p.yMm.toFixed(3)}`).join(' ')}" fill="${ink}" />`,
          );
        }
        const ticks = generateAxisTicks('x', config, { zoom: 1, pxPerMm: DEFAULT_PX_PER_MM });
        for (const t of ticks) {
          const tx = config.gridOffsetXmm + t.mmPos;
          axisParts.push(
            `<line x1="${tx.toFixed(3)}" y1="${(originPageMm.yMm - 1.1).toFixed(3)}" x2="${tx.toFixed(3)}" y2="${(originPageMm.yMm + 1.1).toFixed(3)}" stroke="${ink}" stroke-width="0.36" />`,
          );
          if (t.showLabel && config.showTickNumbers !== false) {
            axisParts.push(
              `<text x="${tx.toFixed(3)}" y="${(originPageMm.yMm + 4.2).toFixed(3)}" text-anchor="middle" fill="${ink}" font-size="2.9" font-weight="600" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(t.label)}</text>`,
            );
          }
        }
        axisParts.push(
          `<text x="${(xEnd.xMm - 0.8).toFixed(3)}" y="${(originPageMm.yMm - 2.2).toFixed(3)}" text-anchor="end" fill="${ink}" font-size="3.4" font-weight="700" font-style="italic" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(config.axisNames.x || 'x')}</text>`,
        );
      }

      if (yVisible) {
        const head = buildArrowTriangleMm(yEnd, yStart, 2.8, 1.3);
        axisParts.push(
          `<line x1="${yStart.xMm.toFixed(3)}" y1="${yStart.yMm.toFixed(3)}" x2="${yEnd.xMm.toFixed(3)}" y2="${(head ? head.basePt.yMm : yEnd.yMm).toFixed(3)}" stroke="${ink}" stroke-width="0.52" />`,
        );
        if (head) {
          axisParts.push(
            `<polygon points="${head.poly.map((p) => `${p.xMm.toFixed(3)},${p.yMm.toFixed(3)}`).join(' ')}" fill="${ink}" />`,
          );
        }
        const ticks = generateAxisTicks('y', config, { zoom: 1, pxPerMm: DEFAULT_PX_PER_MM });
        for (const t of ticks) {
          const ty = config.gridOffsetYmm + t.mmPos;
          axisParts.push(
            `<line x1="${(originPageMm.xMm - 1.1).toFixed(3)}" y1="${ty.toFixed(3)}" x2="${(originPageMm.xMm + 1.1).toFixed(3)}" y2="${ty.toFixed(3)}" stroke="${ink}" stroke-width="0.36" />`,
          );
          if (t.showLabel && config.showTickNumbers !== false) {
            axisParts.push(
              `<text x="${(originPageMm.xMm - 2.0).toFixed(3)}" y="${(ty + 1.0).toFixed(3)}" text-anchor="end" fill="${ink}" font-size="2.9" font-weight="600" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(t.label)}</text>`,
            );
          }
        }
        axisParts.push(
          `<text x="${(originPageMm.xMm + 2.5).toFixed(3)}" y="${(yEnd.yMm + 2.8).toFixed(3)}" text-anchor="start" fill="${ink}" font-size="3.4" font-weight="700" font-style="italic" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(config.axisNames.y || 'y')}</text>`,
        );
      }

      if (xVisible && yVisible && config.showTickNumbers !== false) {
        axisParts.push(
          `<text x="${(originPageMm.xMm - 1.8).toFixed(3)}" y="${(originPageMm.yMm + 4.1).toFixed(3)}" text-anchor="end" fill="${ink}" font-size="2.9" font-weight="700" font-family="Atkinson Hyperlegible, sans-serif">0</text>`,
        );
      }

      layers.push(`<g>${axisParts.join('')}</g>`);
    }

    // Plotted points
    const points = page.objects.filter((o): o is PlottedPointObject => o.kind === 'point');
    if (points.length > 0) {
      const ptParts: string[] = [];
      for (const pt of points) {
        const p = g2p({ x: pt.x, y: pt.y });
        const col = escapeXml(pt.color);
        if (pt.marker === 'cross') {
          ptParts.push(
            `<line x1="${(p.xMm - 1.5).toFixed(3)}" y1="${(p.yMm - 1.5).toFixed(3)}" x2="${(p.xMm + 1.5).toFixed(3)}" y2="${(p.yMm + 1.5).toFixed(3)}" stroke="${col}" stroke-width="0.55" stroke-linecap="round" />` +
              `<line x1="${(p.xMm - 1.5).toFixed(3)}" y1="${(p.yMm + 1.5).toFixed(3)}" x2="${(p.xMm + 1.5).toFixed(3)}" y2="${(p.yMm - 1.5).toFixed(3)}" stroke="${col}" stroke-width="0.55" stroke-linecap="round" />`,
          );
        } else if (pt.marker === 'circle') {
          ptParts.push(
            `<circle cx="${p.xMm.toFixed(3)}" cy="${p.yMm.toFixed(3)}" r="1.4" fill="${escapeXml(sheetBg)}" stroke="${col}" stroke-width="0.55" />`,
          );
        } else {
          ptParts.push(
            `<circle cx="${p.xMm.toFixed(3)}" cy="${p.yMm.toFixed(3)}" r="1.3" fill="${col}" />`,
          );
        }
        const text = [pt.label?.trim(), pt.showCoordinates ? formatPointText({ x: pt.x, y: pt.y }) : '']
          .filter(Boolean)
          .join(' ');
        if (text) {
          ptParts.push(
            `<text x="${(p.xMm + 2.2).toFixed(3)}" y="${(p.yMm - 1.8).toFixed(3)}" fill="${col}" font-size="2.9" font-weight="700" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(text)}</text>`,
          );
        }
      }
      layers.push(`<g>${ptParts.join('')}</g>`);
    }
  } else {
    // Ruled page lines, margin, and title/date header
    const { config } = page;
    const ruleColor = escapeXml(config.lineColor ?? palette.ruledLine);
    const marginColor = escapeXml(config.marginColor ?? palette.marginLine);
    const maxYmm = pageHeightMm - DEFAULT_RULED_BOTTOM_MARGIN_MM;
    const spacing = Math.max(4, config.lineSpacingMm);

    let ruledPath = '';
    for (let y = config.topHeaderMm; y <= maxYmm + 0.001; y += spacing) {
      ruledPath += `M 0 ${y.toFixed(3)} L ${pageWidthMm} ${y.toFixed(3)} `;
    }
    if (ruledPath) {
      layers.push(
        `<path d="${ruledPath.trim()}" fill="none" stroke="${ruleColor}" stroke-width="0.24" />`,
      );
    }
    if (config.showMargin) {
      layers.push(
        `<line x1="${config.marginXmm.toFixed(3)}" y1="0" x2="${config.marginXmm.toFixed(3)}" y2="${pageHeightMm}" stroke="${marginColor}" stroke-opacity="0.85" stroke-width="0.32" />`,
      );
    }
    const headerStartX = config.showMargin ? config.marginXmm + 4 : 16;
    const headerY = Math.max(10, config.topHeaderMm - 5);
    if (config.title) {
      layers.push(
        `<text x="${headerStartX.toFixed(2)}" y="${headerY.toFixed(2)}" fill="${escapeXml(palette.inkColor)}" font-size="4.6" font-weight="700" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(config.title)}</text>`,
      );
    }
    if (config.date) {
      layers.push(
        `<text x="${(pageWidthMm - 14).toFixed(2)}" y="${headerY.toFixed(2)}" text-anchor="end" fill="${escapeXml(palette.inkColor)}" font-size="3.8" font-family="Atkinson Hyperlegible, sans-serif">${escapeXml(config.date)}</text>`,
      );
    }
  }

  // Vector shapes & text boxes
  const ordered = page.objects.slice().sort((a, b) => a.zIndex - b.zIndex);
  const shapeParts: string[] = [];
  const inkParts: string[] = [];

  for (const obj of ordered) {
    if (obj.kind === 'shape') {
      const s = renderShapeToSvg(obj, page, palette, defs);
      if (s) shapeParts.push(s);
    } else if (obj.kind === 'text') {
      shapeParts.push(
        renderTextToSvg(obj, page.kind === 'graph' ? page.config : undefined),
      );
    } else if (obj.kind === 'image') {
      shapeParts.push(
        renderImageToSvg(obj, page.kind === 'graph' ? page.config : undefined),
      );
    } else if (obj.kind === 'stroke') {
      const i = renderInkStrokeToSvg(obj);
      if (i) inkParts.push(i);
    }
  }
  if (shapeParts.length > 0) layers.push(`<g>${shapeParts.join('')}</g>`);
  if (inkParts.length > 0) layers.push(`<g>${inkParts.join('')}</g>`);

  const defsBlock = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '';
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidthMm}mm" height="${pageHeightMm}mm" viewBox="0 0 ${pageWidthMm} ${pageHeightMm}">` +
    defsBlock +
    layers.join('') +
    `</svg>`
  );
}

// =========================================================================
// True-Size Millimetre PDF Builder (1 mm = 72 / 25.4 points)
// =========================================================================

function drawPolylinePdf(
  pdfPage: PDFPage,
  ptsMm: ReadonlyArray<MmPoint>,
  pageHeightMm: number,
  colorHex: string,
  thicknessMm: number,
  opacity = 1,
  dashMm?: number[],
): void {
  if (ptsMm.length < 2) return;
  const color = hexToPdfRgb(colorHex);
  const thickness = Math.max(0.25, mmToPdfPoints(thicknessMm));
  const dashArray = dashMm?.map((d) => Math.max(0.5, mmToPdfPoints(d)));
  for (let i = 0; i < ptsMm.length - 1; i++) {
    const a = paperMmPointToPdfPoint(ptsMm[i].xMm, ptsMm[i].yMm, pageHeightMm);
    const b = paperMmPointToPdfPoint(ptsMm[i + 1].xMm, ptsMm[i + 1].yMm, pageHeightMm);
    pdfPage.drawLine({
      start: a,
      end: b,
      color,
      thickness,
      opacity,
      dashArray,
      lineCap: LineCapStyle.Round,
    });
  }
}

function drawPolygonPdf(
  pdfPage: PDFPage,
  ptsMm: ReadonlyArray<MmPoint>,
  options: {
    fillHex?: string | null;
    fillOpacity?: number;
    borderHex?: string | null;
    borderOpacity?: number;
    borderWidthMm?: number;
  },
): void {
  if (ptsMm.length < 3) return;
  const path =
    `M ${mmToPdfPoints(ptsMm[0].xMm).toFixed(3)} ${mmToPdfPoints(ptsMm[0].yMm).toFixed(3)} ` +
    ptsMm
      .slice(1)
      .map((p) => `L ${mmToPdfPoints(p.xMm).toFixed(3)} ${mmToPdfPoints(p.yMm).toFixed(3)}`)
      .join(' ') +
    ' Z';
  const heightPt = pdfPage.getHeight();
  pdfPage.drawSvgPath(path, {
    x: 0,
    y: heightPt,
    color: options.fillHex ? hexToPdfRgb(options.fillHex) : undefined,
    opacity: options.fillHex ? (options.fillOpacity ?? 1) : undefined,
    borderColor: options.borderHex ? hexToPdfRgb(options.borderHex) : undefined,
    borderOpacity: options.borderHex ? (options.borderOpacity ?? 1) : undefined,
    borderWidth: options.borderWidthMm ? Math.max(0.25, mmToPdfPoints(options.borderWidthMm)) : 0,
  });
}

function drawShapeOnPdfPage(
  pdfPage: PDFPage,
  shape: ShapeObject,
  page: BookletPage,
  palette: ThemePalette,
  fontItalic: PDFFont,
  fontBold: PDFFont,
): void {
  const pageHeightMm = page.config.pageHeightMm ?? A4_HEIGHT_MM;
  const graphConfig = page.kind === 'graph' ? page.config : undefined;
  const ptsMm = shape.points.map((pt) => anchorToPageMm(pt, shape.anchorSpace, graphConfig));
  if (ptsMm.length === 0) return;

  const strokeW = Math.max(0.18, shape.strokeWidthMm);
  const dashMm = dashMmArrayForShape(shape.dashStyle, strokeW);
  const fillHex = shape.fillGradient ? shape.fillGradient.color1 : shape.fillColor ?? null;
  const opacity = Math.max(0.05, Math.min(1, shape.opacity));

  if (
    (shape.shapeType === 'line' ||
      shape.shapeType === 'arrow' ||
      shape.shapeType === 'double-arrow') &&
    ptsMm.length >= 2
  ) {
    const p1 = ptsMm[0];
    const p2 = ptsMm[ptsMm.length - 1];
    const arrowLen = Math.max(2.6, strokeW * 4.2);
    const arrowHalfW = Math.max(1.1, strokeW * 1.9);
    const endHead =
      shape.shapeType === 'arrow' || shape.shapeType === 'double-arrow'
        ? buildArrowTriangleMm(p2, p1, arrowLen, arrowHalfW)
        : null;
    const startHead =
      shape.shapeType === 'double-arrow'
        ? buildArrowTriangleMm(p1, p2, arrowLen, arrowHalfW)
        : null;
    drawPolylinePdf(
      pdfPage,
      [startHead ? startHead.basePt : p1, endHead ? endHead.basePt : p2],
      pageHeightMm,
      shape.strokeColor,
      strokeW,
      opacity,
      dashMm,
    );
    if (endHead) {
      drawPolygonPdf(pdfPage, endHead.poly, {
        fillHex: shape.strokeColor,
        fillOpacity: opacity,
      });
    }
    if (startHead) {
      drawPolygonPdf(pdfPage, startHead.poly, {
        fillHex: shape.strokeColor,
        fillOpacity: opacity,
      });
    }
    return;
  }

  if (shape.shapeType === 'polyline' && ptsMm.length >= 2) {
    drawPolylinePdf(pdfPage, ptsMm, pageHeightMm, shape.strokeColor, strokeW, opacity, dashMm);
    return;
  }

  if (shape.shapeType === 'curve' && ptsMm.length >= 2) {
    drawPolylinePdf(
      pdfPage,
      sampleCatmullRomPointsMm(ptsMm, 10),
      pageHeightMm,
      shape.strokeColor,
      strokeW,
      opacity,
      dashMm,
    );
    return;
  }

  if (shape.shapeType === 'rectangle' && ptsMm.length >= 2) {
    const minX = Math.min(ptsMm[0].xMm, ptsMm[1].xMm);
    const maxX = Math.max(ptsMm[0].xMm, ptsMm[1].xMm);
    const minY = Math.min(ptsMm[0].yMm, ptsMm[1].yMm);
    const maxY = Math.max(ptsMm[0].yMm, ptsMm[1].yMm);
    const wMm = Math.max(0.3, maxX - minX);
    const hMm = Math.max(0.3, maxY - minY);
    const botLeft = paperMmPointToPdfPoint(minX, maxY, pageHeightMm);
    pdfPage.drawRectangle({
      x: botLeft.x,
      y: botLeft.y,
      width: mmToPdfPoints(wMm),
      height: mmToPdfPoints(hMm),
      color: fillHex ? hexToPdfRgb(fillHex) : undefined,
      opacity: fillHex ? opacity : undefined,
      borderColor: hexToPdfRgb(shape.strokeColor),
      borderWidth: mmToPdfPoints(strokeW),
      borderOpacity: opacity,
    });
    return;
  }

  if ((shape.shapeType === 'triangle' || shape.shapeType === 'polygon') && ptsMm.length >= 2) {
    if (ptsMm.length >= 3) {
      drawPolygonPdf(pdfPage, ptsMm, {
        fillHex,
        fillOpacity: opacity,
        borderHex: shape.strokeColor,
        borderOpacity: opacity,
        borderWidthMm: strokeW,
      });
    } else {
      drawPolylinePdf(pdfPage, ptsMm, pageHeightMm, shape.strokeColor, strokeW, opacity, dashMm);
    }
    return;
  }

  if ((shape.shapeType === 'circle' || shape.shapeType === 'ellipse') && ptsMm.length >= 1) {
    const c = paperMmPointToPdfPoint(ptsMm[0].xMm, ptsMm[0].yMm, pageHeightMm);
    const { rxMm, ryMm } = shapeRadiiToMm(shape, graphConfig);
    pdfPage.drawEllipse({
      x: c.x,
      y: c.y,
      xScale: Math.max(0.5, mmToPdfPoints(rxMm)),
      yScale: Math.max(0.5, mmToPdfPoints(shape.shapeType === 'circle' ? rxMm : ryMm)),
      color: fillHex ? hexToPdfRgb(fillHex) : undefined,
      opacity: fillHex ? opacity : undefined,
      borderColor: hexToPdfRgb(shape.strokeColor),
      borderWidth: mmToPdfPoints(strokeW),
      borderOpacity: opacity,
    });
    return;
  }

  if (shape.shapeType === 'arc' && ptsMm.length >= 1) {
    const c = ptsMm[0];
    const { rxMm, ryMm } = shapeRadiiToMm(shape, graphConfig);
    const arcPts = sampleArcPointsMm(
      c.xMm,
      c.yMm,
      Math.max(0.3, rxMm),
      Math.max(0.3, ryMm),
      shape.startAngleDeg ?? 0,
      shape.endAngleDeg ?? 180,
      36,
    );
    drawPolylinePdf(pdfPage, arcPts, pageHeightMm, shape.strokeColor, strokeW, opacity, dashMm);
    return;
  }

  if (
    (shape.shapeType === 'axis-x-ruled' || shape.shapeType === 'axis-y-ruled') &&
    ptsMm.length >= 2
  ) {
    const isX = shape.shapeType === 'axis-x-ruled';
    const p1 = ptsMm[0];
    const p2 = ptsMm[1];
    const startMm: MmPoint = isX
      ? { xMm: Math.min(p1.xMm, p2.xMm), yMm: p1.yMm }
      : { xMm: p1.xMm, yMm: Math.max(p1.yMm, p2.yMm) };
    const endMm: MmPoint = isX
      ? { xMm: Math.max(p1.xMm, p2.xMm), yMm: p1.yMm }
      : { xMm: p1.xMm, yMm: Math.min(p1.yMm, p2.yMm) };
    const head = buildArrowTriangleMm(endMm, startMm, Math.max(2.4, strokeW * 4.2), Math.max(1.0, strokeW * 1.8));
    drawPolylinePdf(
      pdfPage,
      [startMm, head ? head.basePt : endMm],
      pageHeightMm,
      shape.strokeColor,
      strokeW,
      opacity,
    );
    if (head) {
      drawPolygonPdf(pdfPage, head.poly, { fillHex: shape.strokeColor, fillOpacity: opacity });
    }
    const axisLabel =
      shape.label ?? (isX ? graphConfig?.axisNames.x || 'x' : graphConfig?.axisNames.y || 'y');
    const lblPt = paperMmPointToPdfPoint(
      isX ? endMm.xMm - 2 : endMm.xMm + 2.2,
      isX ? endMm.yMm + 4 : endMm.yMm + 2.8,
      pageHeightMm,
    );
    pdfPage.drawText(sanitizePdfText(axisLabel), {
      x: lblPt.x,
      y: lblPt.y,
      size: 9.5,
      font: fontItalic,
      color: hexToPdfRgb(shape.strokeColor),
    });
    return;
  }

  if (shape.shapeType === 'projection' && ptsMm.length >= 1 && graphConfig) {
    const gAnchor =
      shape.anchorSpace === 'graph'
        ? shape.points[0]
        : pageMmToAnchor(ptsMm[0], 'graph', graphConfig);
    const ptMm = anchorToPageMm(gAnchor, 'graph', graphConfig);
    const xAxisMm = anchorToPageMm({ x: gAnchor.x, y: 0 }, 'graph', graphConfig);
    const yAxisMm = anchorToPageMm({ x: 0, y: gAnchor.y }, 'graph', graphConfig);
    drawPolylinePdf(pdfPage, [ptMm, xAxisMm], pageHeightMm, shape.strokeColor, strokeW, opacity, [1.4, 1.1]);
    drawPolylinePdf(pdfPage, [ptMm, yAxisMm], pageHeightMm, shape.strokeColor, strokeW, opacity, [1.4, 1.1]);
    return;
  }

  if (shape.shapeType === 'angle-mark' && ptsMm.length >= 3) {
    const info = computeAngleBetweenRaysDegMm(ptsMm[0], ptsMm[1], ptsMm[2]);
    if (!info) return;
    const { rxMm } = shapeRadiiToMm(shape, graphConfig);
    const radiusMm = Math.max(5, rxMm || 10);
    const arcPts = sampleArcPointsMm(
      ptsMm[1].xMm,
      ptsMm[1].yMm,
      radiusMm,
      radiusMm,
      info.startAngleDeg,
      info.startAngleDeg + info.sweepDeg,
      24,
    );
    drawPolylinePdf(pdfPage, arcPts, pageHeightMm, shape.strokeColor, strokeW, opacity);
    const bisector = ((info.startAngleDeg + info.sweepDeg / 2) * Math.PI) / 180;
    const lblPt = paperMmPointToPdfPoint(
      ptsMm[1].xMm + Math.cos(bisector) * (radiusMm + 3.6),
      ptsMm[1].yMm + Math.sin(bisector) * (radiusMm + 3.6),
      pageHeightMm,
    );
    const text = shape.label ?? (info.isRightAngle ? '90 deg' : `${info.angleDeg.toFixed(1)} deg`);
    pdfPage.drawText(sanitizePdfText(text), {
      x: lblPt.x,
      y: lblPt.y,
      size: 8.5,
      font: fontBold,
      color: hexToPdfRgb(shape.strokeColor),
    });
    return;
  }

  if (shape.shapeType === 'intercept-mark' && ptsMm.length >= 1) {
    const p = ptsMm[0];
    const center = paperMmPointToPdfPoint(p.xMm, p.yMm, pageHeightMm);
    pdfPage.drawCircle({
      x: center.x,
      y: center.y,
      size: mmToPdfPoints(1.6),
      borderColor: hexToPdfRgb(shape.strokeColor),
      borderWidth: mmToPdfPoints(Math.max(0.4, strokeW)),
      color: hexToPdfRgb(palette.paperBg),
      opacity: 0.25,
    });
    const gCoord =
      shape.anchorSpace === 'graph'
        ? shape.points[0]
        : graphConfig
          ? pageMmToAnchor(p, 'graph', graphConfig)
          : shape.points[0];
    const label =
      shape.label ?? `(${formatCleanNumber(gCoord.x)}, ${formatCleanNumber(gCoord.y)})`;
    pdfPage.drawText(sanitizePdfText(label), {
      x: center.x + mmToPdfPoints(2.2),
      y: center.y + mmToPdfPoints(1.8),
      size: 8.5,
      font: fontBold,
      color: hexToPdfRgb(shape.strokeColor),
    });
  }
}

function drawTextOnPdfPage(
  pdfPage: PDFPage,
  textObj: TextObject,
  pageHeightMm: number,
  graphConfig: GraphPage['config'] | undefined,
  fontRegular: PDFFont,
): void {
  const posMm = anchorToPageMm({ x: textObj.x, y: textObj.y }, textObj.anchorSpace, graphConfig);
  const botLeft = paperMmPointToPdfPoint(
    posMm.xMm,
    posMm.yMm + textObj.heightMm,
    pageHeightMm,
  );
  if (textObj.backgroundColor || textObj.borderColor) {
    pdfPage.drawRectangle({
      x: botLeft.x,
      y: botLeft.y,
      width: mmToPdfPoints(textObj.widthMm),
      height: mmToPdfPoints(textObj.heightMm),
      color: textObj.backgroundColor ? hexToPdfRgb(textObj.backgroundColor) : undefined,
      borderColor: textObj.borderColor ? hexToPdfRgb(textObj.borderColor) : undefined,
      borderWidth: textObj.borderColor ? 0.8 : 0,
      opacity: textObj.opacity,
    });
  }

  const fontSizePt = Math.max(7, mmToPdfPoints(textObj.fontSizeMm));
  const lines = (textObj.text || '').split(/\r?\n/);
  lines.forEach((line, idx) => {
    const baselineYmm = posMm.yMm + textObj.fontSizeMm * 1.05 + idx * textObj.fontSizeMm * 1.32;
    const pt = paperMmPointToPdfPoint(posMm.xMm + 1.4, baselineYmm, pageHeightMm);
    pdfPage.drawText(sanitizePdfText(line), {
      x: pt.x,
      y: pt.y,
      size: fontSizePt,
      font: fontRegular,
      color: hexToPdfRgb(textObj.color),
      opacity: textObj.opacity,
    });
  });
}

async function drawImageOnPdfPage(
  doc: PDFDocument,
  pdfPage: PDFPage,
  imgObj: ImageObject,
  pageHeightMm: number,
  graphConfig: GraphPage['config'] | undefined,
): Promise<void> {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(imgObj.dataUrl);
  if (!match) return;
  const mime = match[1].toLowerCase();
  const base64 = match[2];
  const binStr = typeof atob === 'function' ? atob(base64) : '';
  if (!binStr) return;
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  const embedded = mime.includes('png')
    ? await doc.embedPng(bytes)
    : mime.includes('jpeg') || mime.includes('jpg')
      ? await doc.embedJpg(bytes)
      : null;
  if (!embedded) return;
  const posMm = anchorToPageMm({ x: imgObj.x, y: imgObj.y }, imgObj.anchorSpace, graphConfig);
  const botLeft = paperMmPointToPdfPoint(posMm.xMm, posMm.yMm + imgObj.heightMm, pageHeightMm);
  pdfPage.drawImage(embedded, {
    x: botLeft.x,
    y: botLeft.y,
    width: mmToPdfPoints(imgObj.widthMm),
    height: mmToPdfPoints(imgObj.heightMm),
    opacity: imgObj.opacity,
  });
}

function drawInkOnPdfPage(pdfPage: PDFPage, stroke: InkStrokeObject): void {
  const outline = getStrokeOutlineMm(stroke, true);
  if (outline.length < 3) return;
  const heightPt = pdfPage.getHeight();
  const path =
    `M ${mmToPdfPoints(outline[0][0]).toFixed(2)} ${mmToPdfPoints(outline[0][1]).toFixed(2)} ` +
    outline
      .slice(1)
      .map(([x, y]) => `L ${mmToPdfPoints(x).toFixed(2)} ${mmToPdfPoints(y).toFixed(2)}`)
      .join(' ') +
    ' Z';
  pdfPage.drawSvgPath(path, {
    x: 0,
    y: heightPt,
    color: hexToPdfRgb(stroke.color),
    opacity: Math.max(0.05, Math.min(1, stroke.opacity)),
    borderWidth: 0,
    blendMode: stroke.tool === 'highlighter' ? BlendMode.Multiply : BlendMode.Normal,
  });
}

export async function exportPagesToPdfBytes(
  pages: ReadonlyArray<BookletPage>,
  options: PageExportOptions = {},
): Promise<Uint8Array> {
  const palette = options.palette ?? getDefaultPalette();
  const includeBg = options.includeBackground ?? true;
  const doc = await PDFDocument.create();
  doc.setTitle('GraphBook Pro Export');
  doc.setCreator('GraphBook Pro');

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);

  for (const page of pages) {
    const pageWidthMm = page.config.pageWidthMm ?? A4_WIDTH_MM;
    const pageHeightMm = page.config.pageHeightMm ?? A4_HEIGHT_MM;
    const pdfPage = doc.addPage([mmToPdfPoints(pageWidthMm), mmToPdfPoints(pageHeightMm)]);

    const sheetBg = page.config.paperBg ?? palette.paperBg;
    if (includeBg) {
      pdfPage.drawRectangle({
        x: 0,
        y: 0,
        width: mmToPdfPoints(pageWidthMm),
        height: mmToPdfPoints(pageHeightMm),
        color: hexToPdfRgb(sheetBg),
      });
    }

    if (page.kind === 'graph') {
      const { config } = page;
      const geom = computeGridGeometry(
        config.gridWidthMm,
        config.gridHeightMm,
        config.majorStepMm,
        config.middleStepMm,
        config.minorStepMm,
      );
      const minorPerMiddle = Math.round(config.middleStepMm / config.minorStepMm);
      const minorPerMajor = geom.minorPerMajorSide;
      const middlePerMajor = geom.middlePerMajorSide;
      const { minor, middle, major } = config.gridSettings;
      const x0 = config.gridOffsetXmm;
      const y0 = config.gridOffsetYmm;
      const x1 = x0 + config.gridWidthMm;
      const y1 = y0 + config.gridHeightMm;

      // 1. Minor gridlines
      if (minor.visible && minor.opacity > 0) {
        const col = hexToPdfRgb(minor.color);
        const w = Math.max(0.25, mmToPdfPoints(minor.thicknessMm));
        for (let i = 0; i <= geom.totalMinorCols; i++) {
          if ((major.visible && i % minorPerMajor === 0) || (middle.visible && i % minorPerMiddle === 0)) {
            continue;
          }
          const xMm = x0 + i * config.minorStepMm;
          pdfPage.drawLine({
            start: paperMmPointToPdfPoint(xMm, y0, pageHeightMm),
            end: paperMmPointToPdfPoint(xMm, y1, pageHeightMm),
            color: col,
            opacity: minor.opacity,
            thickness: w,
          });
        }
        for (let j = 0; j <= geom.totalMinorRows; j++) {
          if ((major.visible && j % minorPerMajor === 0) || (middle.visible && j % minorPerMiddle === 0)) {
            continue;
          }
          const yMm = y0 + j * config.minorStepMm;
          pdfPage.drawLine({
            start: paperMmPointToPdfPoint(x0, yMm, pageHeightMm),
            end: paperMmPointToPdfPoint(x1, yMm, pageHeightMm),
            color: col,
            opacity: minor.opacity,
            thickness: w,
          });
        }
      }

      // 2. Middle gridlines (10 mm)
      if (middle.visible && middle.opacity > 0) {
        const cols = Math.round(config.gridWidthMm / config.middleStepMm);
        const rows = Math.round(config.gridHeightMm / config.middleStepMm);
        const col = hexToPdfRgb(middle.color);
        const w = Math.max(0.3, mmToPdfPoints(middle.thicknessMm));
        for (let i = 0; i <= cols; i++) {
          if (major.visible && i % middlePerMajor === 0) continue;
          const xMm = x0 + i * config.middleStepMm;
          pdfPage.drawLine({
            start: paperMmPointToPdfPoint(xMm, y0, pageHeightMm),
            end: paperMmPointToPdfPoint(xMm, y1, pageHeightMm),
            color: col,
            opacity: middle.opacity,
            thickness: w,
          });
        }
        for (let j = 0; j <= rows; j++) {
          if (major.visible && j % middlePerMajor === 0) continue;
          const yMm = y0 + j * config.middleStepMm;
          pdfPage.drawLine({
            start: paperMmPointToPdfPoint(x0, yMm, pageHeightMm),
            end: paperMmPointToPdfPoint(x1, yMm, pageHeightMm),
            color: col,
            opacity: middle.opacity,
            thickness: w,
          });
        }
      }

      // 3. Major gridlines (20 mm = exact 2.000 cm)
      if (major.visible && major.opacity > 0) {
        const col = hexToPdfRgb(major.color);
        const w = Math.max(0.4, mmToPdfPoints(major.thicknessMm));
        for (let i = 0; i <= geom.majorCols; i++) {
          const xMm = x0 + i * config.majorStepMm;
          pdfPage.drawLine({
            start: paperMmPointToPdfPoint(xMm, y0, pageHeightMm),
            end: paperMmPointToPdfPoint(xMm, y1, pageHeightMm),
            color: col,
            opacity: major.opacity,
            thickness: w,
          });
        }
        for (let j = 0; j <= geom.majorRows; j++) {
          const yMm = y0 + j * config.majorStepMm;
          pdfPage.drawLine({
            start: paperMmPointToPdfPoint(x0, yMm, pageHeightMm),
            end: paperMmPointToPdfPoint(x1, yMm, pageHeightMm),
            color: col,
            opacity: major.opacity,
            thickness: w,
          });
        }
      }

      // Optional header text in top margin
      const headerText =
        options.customHeaderText ??
        config.scaleHeaderText ??
        (options.includeScaleHeader
          ? `Scale: ${config.axisNames.x} = ${formatScaleShort(config.scaleX)}, ${config.axisNames.y} = ${formatScaleShort(config.scaleY)}`
          : '');
      if (headerText) {
        const hdrPt = paperMmPointToPdfPoint(x0, Math.max(7, y0 - 3.2), pageHeightMm);
        pdfPage.drawText(sanitizePdfText(headerText), {
          x: hdrPt.x,
          y: hdrPt.y,
          size: 9.5,
          font: fontBold,
          color: hexToPdfRgb(palette.inkColor),
        });
      }

      // Equations & table curves
      const visibleRange = computeVisibleGraphRange(config);
      const coordSpace = {
        originXmm: config.originMm.x,
        originYmm: config.originMm.y,
        scaleX: config.scaleX,
        scaleY: config.scaleY,
      };
      const g2p = (pt: GraphPoint): MmPoint =>
        gridMmToPageMm(graphToMm(pt, coordSpace), config.gridOffsetXmm, config.gridOffsetYmm);

      const equations = page.objects.filter(
        (o): o is EquationObject => o.kind === 'equation' && o.visible,
      );
      for (const eq of equations) {
        const parsed = parseEquation(eq.expression, eq.angleUnit);
        if (!parsed.ok) continue;

        if (parsed.kind === 'inequality') {
          const shade = buildInequalityShadingGeometry(
            parsed,
            eq.inequalityShadeMode ?? 'required',
            visibleRange.xMin,
            visibleRange.xMax,
            visibleRange.yMin,
            visibleRange.yMax,
          );
          for (const poly of shade.polygons) {
            drawPolygonPdf(pdfPage, poly.map(g2p), {
              fillHex: eq.color,
              fillOpacity: eq.inequalityShadeMode === 'unwanted' ? 0.16 : 0.18,
            });
          }
          const segs = sampleEquationSegments(
            parsed,
            visibleRange.xMin,
            visibleRange.xMax,
            visibleRange.yMin,
            visibleRange.yMax,
            260,
          );
          for (const seg of segs) {
            drawPolylinePdf(
              pdfPage,
              seg.map(g2p),
              pageHeightMm,
              eq.color,
              0.65,
              1,
              parsed.strict ? [2.4, 1.6] : undefined,
            );
          }
        } else {
          const segs = sampleEquationSegments(
            parsed,
            visibleRange.xMin,
            visibleRange.xMax,
            visibleRange.yMin,
            visibleRange.yMax,
            300,
          );
          const dash = dashMmArrayForEquation(eq.lineStyle, 0.65);
          for (const seg of segs) {
            drawPolylinePdf(pdfPage, seg.map(g2p), pageHeightMm, eq.color, 0.65, 1, dash);
          }
        }
      }

      const tableRuns = buildTableJoinRuns(page);
      if (tableRuns.length > 0 && page.dataTable) {
        const dash = dashMmArrayForEquation(page.dataTable.joinLineStyle, 0.6);
        for (const run of tableRuns) {
          const pts =
            page.dataTable.joinMode === 'smooth' ? sampleCatmullRomPointsMm(run, 10) : run;
          drawPolylinePdf(pdfPage, pts, pageHeightMm, page.dataTable.joinColor, 0.6, 1, dash);
        }
      }

      // Axes & ticks
      if (config.showAxes) {
        const originPageMm = gridMmToPageMm(
          { xMm: config.originMm.x, yMm: config.originMm.y },
          config.gridOffsetXmm,
          config.gridOffsetYmm,
        );
        const overhang = Math.min(3.5, Math.max(1.5, Math.min(x0, y0) - 1.5));
        const xStart: MmPoint = { xMm: x0, yMm: originPageMm.yMm };
        const xEnd: MmPoint = { xMm: x1 + overhang, yMm: originPageMm.yMm };
        const yStart: MmPoint = { xMm: originPageMm.xMm, yMm: y1 };
        const yEnd: MmPoint = { xMm: originPageMm.xMm, yMm: y0 - overhang };
        const xVisible = originPageMm.yMm >= y0 - 0.5 && originPageMm.yMm <= y1 + 0.5;
        const yVisible = originPageMm.xMm >= x0 - 0.5 && originPageMm.xMm <= x1 + 0.5;

        if (xVisible) {
          const head = buildArrowTriangleMm(xEnd, xStart, 2.8, 1.3);
          drawPolylinePdf(
            pdfPage,
            [xStart, head ? head.basePt : xEnd],
            pageHeightMm,
            palette.inkColor,
            0.52,
          );
          if (head) drawPolygonPdf(pdfPage, head.poly, { fillHex: palette.inkColor });

          const ticks = generateAxisTicks('x', config, { zoom: 1, pxPerMm: DEFAULT_PX_PER_MM });
          for (const t of ticks) {
            const tx = config.gridOffsetXmm + t.mmPos;
            drawPolylinePdf(
              pdfPage,
              [
                { xMm: tx, yMm: originPageMm.yMm - 1.1 },
                { xMm: tx, yMm: originPageMm.yMm + 1.1 },
              ],
              pageHeightMm,
              palette.inkColor,
              0.36,
            );
            if (t.showLabel && config.showTickNumbers !== false) {
              const safeLbl = sanitizePdfText(t.label);
              const wPt = fontBold.widthOfTextAtSize(safeLbl, 8);
              const pt = paperMmPointToPdfPoint(tx, originPageMm.yMm + 4.2, pageHeightMm);
              pdfPage.drawText(safeLbl, {
                x: pt.x - wPt / 2,
                y: pt.y,
                size: 8,
                font: fontBold,
                color: hexToPdfRgb(palette.inkColor),
              });
            }
          }

          const axPt = paperMmPointToPdfPoint(xEnd.xMm - 3.5, originPageMm.yMm - 2.2, pageHeightMm);
          pdfPage.drawText(sanitizePdfText(config.axisNames.x || 'x'), {
            x: axPt.x,
            y: axPt.y,
            size: 9.5,
            font: fontItalic,
            color: hexToPdfRgb(palette.inkColor),
          });
        }

        if (yVisible) {
          const head = buildArrowTriangleMm(yEnd, yStart, 2.8, 1.3);
          drawPolylinePdf(
            pdfPage,
            [yStart, head ? head.basePt : yEnd],
            pageHeightMm,
            palette.inkColor,
            0.52,
          );
          if (head) drawPolygonPdf(pdfPage, head.poly, { fillHex: palette.inkColor });

          const ticks = generateAxisTicks('y', config, { zoom: 1, pxPerMm: DEFAULT_PX_PER_MM });
          for (const t of ticks) {
            const ty = config.gridOffsetYmm + t.mmPos;
            drawPolylinePdf(
              pdfPage,
              [
                { xMm: originPageMm.xMm - 1.1, yMm: ty },
                { xMm: originPageMm.xMm + 1.1, yMm: ty },
              ],
              pageHeightMm,
              palette.inkColor,
              0.36,
            );
            if (t.showLabel && config.showTickNumbers !== false) {
              const safeLbl = sanitizePdfText(t.label);
              const wPt = fontBold.widthOfTextAtSize(safeLbl, 8);
              const pt = paperMmPointToPdfPoint(originPageMm.xMm - 2.0, ty + 1.0, pageHeightMm);
              pdfPage.drawText(safeLbl, {
                x: pt.x - wPt,
                y: pt.y,
                size: 8,
                font: fontBold,
                color: hexToPdfRgb(palette.inkColor),
              });
            }
          }

          const ayPt = paperMmPointToPdfPoint(originPageMm.xMm + 2.5, yEnd.yMm + 2.8, pageHeightMm);
          pdfPage.drawText(sanitizePdfText(config.axisNames.y || 'y'), {
            x: ayPt.x,
            y: ayPt.y,
            size: 9.5,
            font: fontItalic,
            color: hexToPdfRgb(palette.inkColor),
          });
        }

        if (xVisible && yVisible && config.showTickNumbers !== false) {
          const zeroPt = paperMmPointToPdfPoint(
            originPageMm.xMm - 1.8,
            originPageMm.yMm + 4.1,
            pageHeightMm,
          );
          const zw = fontBold.widthOfTextAtSize('0', 8);
          pdfPage.drawText('0', {
            x: zeroPt.x - zw,
            y: zeroPt.y,
            size: 8,
            font: fontBold,
            color: hexToPdfRgb(palette.inkColor),
          });
        }
      }

      // Plotted points
      const points = page.objects.filter((o): o is PlottedPointObject => o.kind === 'point');
      for (const pt of points) {
        const pMm = g2p({ x: pt.x, y: pt.y });
        const pPdf = paperMmPointToPdfPoint(pMm.xMm, pMm.yMm, pageHeightMm);
        const col = hexToPdfRgb(pt.color);
        if (pt.marker === 'cross') {
          drawPolylinePdf(
            pdfPage,
            [
              { xMm: pMm.xMm - 1.5, yMm: pMm.yMm - 1.5 },
              { xMm: pMm.xMm + 1.5, yMm: pMm.yMm + 1.5 },
            ],
            pageHeightMm,
            pt.color,
            0.55,
          );
          drawPolylinePdf(
            pdfPage,
            [
              { xMm: pMm.xMm - 1.5, yMm: pMm.yMm + 1.5 },
              { xMm: pMm.xMm + 1.5, yMm: pMm.yMm - 1.5 },
            ],
            pageHeightMm,
            pt.color,
            0.55,
          );
        } else if (pt.marker === 'circle') {
          pdfPage.drawCircle({
            x: pPdf.x,
            y: pPdf.y,
            size: mmToPdfPoints(1.4),
            color: hexToPdfRgb(sheetBg),
            borderColor: col,
            borderWidth: mmToPdfPoints(0.55),
          });
        } else {
          pdfPage.drawCircle({
            x: pPdf.x,
            y: pPdf.y,
            size: mmToPdfPoints(1.3),
            color: col,
          });
        }
        const labelText = [
          pt.label?.trim(),
          pt.showCoordinates ? formatPointText({ x: pt.x, y: pt.y }) : '',
        ]
          .filter(Boolean)
          .join(' ');
        if (labelText) {
          pdfPage.drawText(sanitizePdfText(labelText), {
            x: pPdf.x + mmToPdfPoints(2.2),
            y: pPdf.y + mmToPdfPoints(1.8),
            size: 8.2,
            font: fontBold,
            color: col,
          });
        }
      }
    } else {
      // Ruled page lines, margin, and header
      const { config } = page;
      const ruleHex = config.lineColor ?? palette.ruledLine;
      const marginHex = config.marginColor ?? palette.marginLine;
      const maxYmm = pageHeightMm - DEFAULT_RULED_BOTTOM_MARGIN_MM;
      const spacing = Math.max(4, config.lineSpacingMm);
      const rCol = hexToPdfRgb(ruleHex);
      const rThick = Math.max(0.3, mmToPdfPoints(0.24));

      for (let y = config.topHeaderMm; y <= maxYmm + 0.001; y += spacing) {
        pdfPage.drawLine({
          start: paperMmPointToPdfPoint(0, y, pageHeightMm),
          end: paperMmPointToPdfPoint(pageWidthMm, y, pageHeightMm),
          color: rCol,
          thickness: rThick,
        });
      }

      if (config.showMargin) {
        pdfPage.drawLine({
          start: paperMmPointToPdfPoint(config.marginXmm, 0, pageHeightMm),
          end: paperMmPointToPdfPoint(config.marginXmm, pageHeightMm, pageHeightMm),
          color: hexToPdfRgb(marginHex),
          opacity: 0.85,
          thickness: Math.max(0.4, mmToPdfPoints(0.32)),
        });
      }

      const headerStartX = config.showMargin ? config.marginXmm + 4 : 16;
      const headerY = Math.max(10, config.topHeaderMm - 5);
      if (config.title) {
        const pt = paperMmPointToPdfPoint(headerStartX, headerY, pageHeightMm);
        pdfPage.drawText(sanitizePdfText(config.title), {
          x: pt.x,
          y: pt.y,
          size: 12,
          font: fontBold,
          color: hexToPdfRgb(palette.inkColor),
        });
      }
      if (config.date) {
        const safeDate = sanitizePdfText(config.date);
        const w = fontRegular.widthOfTextAtSize(safeDate, 10);
        const pt = paperMmPointToPdfPoint(pageWidthMm - 14, headerY, pageHeightMm);
        pdfPage.drawText(safeDate, {
          x: pt.x - w,
          y: pt.y,
          size: 10,
          font: fontRegular,
          color: hexToPdfRgb(palette.inkColor),
        });
      }
    }

    // Vector objects & ink strokes
    const ordered = page.objects.slice().sort((a, b) => a.zIndex - b.zIndex);
    const graphCfg = page.kind === 'graph' ? page.config : undefined;
    for (const obj of ordered) {
      if (obj.kind === 'shape') {
        drawShapeOnPdfPage(pdfPage, obj, page, palette, fontItalic, fontBold);
      } else if (obj.kind === 'text') {
        drawTextOnPdfPage(pdfPage, obj, pageHeightMm, graphCfg, fontRegular);
      } else if (obj.kind === 'image') {
        await drawImageOnPdfPage(doc, pdfPage, obj, pageHeightMm, graphCfg);
      } else if (obj.kind === 'stroke') {
        drawInkOnPdfPage(pdfPage, obj);
      }
    }
  }

  return doc.save();
}
