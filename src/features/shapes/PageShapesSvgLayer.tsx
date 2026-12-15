import { useMemo } from 'react';
import { getMmPerUnit, mmToScreen } from '../../core/coordinates';
import {
  anchorToPageMm,
  computeAngleBetweenRaysDegMm,
  getObjectBoundsMm,
  pageMmToAnchor,
  shapeRadiiToMm,
  type MmPoint,
} from '../../core/geometry';
import { formatCleanNumber } from '../../core/scalesAndAxes';
import type { ThemePalette } from '../../core/themes';
import type {
  GraphPageConfig,
  ImageObject,
  PageObject,
  ShapeFillGradient,
  ShapeObject,
  StrokeDashStyle,
  TextObject,
} from '../../core/types';
import { useAppStore, type PanelId } from '../../state/useAppStore';

interface PageShapesSvgLayerProps {
  pageId: string;
  panelId: PanelId;
  pageWidthMm: number;
  pageHeightMm: number;
  objects: PageObject[];
  draftShape?: ShapeObject | null;
  highlightObjectId?: string | null;
  graphConfig?: GraphPageConfig;
  cssWidth: number;
  cssHeight: number;
  palette: ThemePalette;
}

function getStrokeDashArray(style: StrokeDashStyle, strokePx: number): string | undefined {
  if (style === 'dashed') {
    const dash = Math.max(5, strokePx * 3.6);
    const gap = Math.max(3.5, strokePx * 2.4);
    return `${dash.toFixed(1)} ${gap.toFixed(1)}`;
  }
  if (style === 'dotted') {
    const dot = Math.max(0.8, strokePx * 0.35);
    const gap = Math.max(3.5, strokePx * 2.4);
    return `${dot.toFixed(1)} ${gap.toFixed(1)}`;
  }
  return undefined;
}

function catmullRomSvgPath(pts: ReadonlyArray<{ xPx: number; yPx: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].xPx} ${pts[0].yPx}`;
  if (pts.length === 2) return `M ${pts[0].xPx} ${pts[0].yPx} L ${pts[1].xPx} ${pts[1].yPx}`;

  let d = `M ${pts[0].xPx.toFixed(2)} ${pts[0].yPx.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = i > 0 ? pts[i - 1] : pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i + 2 < pts.length ? pts[i + 2] : pts[i + 1];

    const cp1x = p1.xPx + (p2.xPx - p0.xPx) / 6;
    const cp1y = p1.yPx + (p2.yPx - p0.yPx) / 6;
    const cp2x = p2.xPx - (p3.xPx - p1.xPx) / 6;
    const cp2y = p2.yPx - (p3.yPx - p1.yPx) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.xPx.toFixed(2)} ${p2.yPx.toFixed(2)}`;
  }
  return d;
}

function buildArrowHeadPolygon(
  tip: { xPx: number; yPx: number },
  from: { xPx: number; yPx: number },
  lengthPx: number,
  halfWidthPx: number,
): { pointsAttr: string; basePt: { xPx: number; yPx: number } } | null {
  const dx = tip.xPx - from.xPx;
  const dy = tip.yPx - from.yPx;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) return null;
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;
  const actualLen = Math.min(lengthPx, dist * 0.45);
  const actualHalfW = halfWidthPx * (actualLen / lengthPx);
  const bx = tip.xPx - ux * actualLen;
  const by = tip.yPx - uy * actualLen;
  const p1 = `${tip.xPx.toFixed(2)},${tip.yPx.toFixed(2)}`;
  const p2 = `${(bx + nx * actualHalfW).toFixed(2)},${(by + ny * actualHalfW).toFixed(2)}`;
  const p3 = `${(bx - nx * actualHalfW).toFixed(2)},${(by - ny * actualHalfW).toFixed(2)}`;
  return {
    pointsAttr: `${p1} ${p2} ${p3}`,
    basePt: { xPx: tip.xPx - ux * actualLen * 0.72, yPx: tip.yPx - uy * actualLen * 0.72 },
  };
}

function computeLinearGradientCoords(angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  return {
    x1: `${(50 - dx * 50).toFixed(1)}%`,
    y1: `${(50 - dy * 50).toFixed(1)}%`,
    x2: `${(50 + dx * 50).toFixed(1)}%`,
    y2: `${(50 + dy * 50).toFixed(1)}%`,
  };
}

function buildArcSvgPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startDeg: number,
  endDeg: number,
): string {
  let sweep = endDeg - startDeg;
  if (Math.abs(sweep) >= 360) {
    sweep = sweep > 0 ? 359.5 : -359.5;
  }
  const startRad = (startDeg * Math.PI) / 180;
  const endRad = ((startDeg + sweep) * Math.PI) / 180;
  const x1 = cx + rx * Math.cos(startRad);
  const y1 = cy + ry * Math.sin(startRad);
  const x2 = cx + rx * Math.cos(endRad);
  const y2 = cy + ry * Math.sin(endRad);
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  const sweepFlag = sweep >= 0 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 ${largeArc} ${sweepFlag} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export function PageShapesSvgLayer({
  pageId,
  panelId,
  pageWidthMm,
  pageHeightMm,
  objects,
  draftShape = null,
  highlightObjectId = null,
  graphConfig,
  cssWidth,
  cssHeight,
  palette,
}: PageShapesSvgLayerProps) {
  const view = useAppStore((s) => s.views[panelId]);
  const editingTextId = useAppStore((s) => s.editingTextId);

  const shapeAndTextObjects = useMemo(() => {
    const list = objects.filter(
      (obj): obj is ShapeObject | TextObject | ImageObject =>
        obj.kind === 'shape' || obj.kind === 'text' || obj.kind === 'image',
    );
    if (draftShape) {
      return [...list, draftShape];
    }
    return list;
  }, [draftShape, objects]);

  const sheetTL = mmToScreen({ xMm: 0, yMm: 0 }, view);
  const sheetBR = mmToScreen({ xMm: pageWidthMm, yMm: pageHeightMm }, view);
  const sheetW = Math.max(0, sheetBR.xPx - sheetTL.xPx);
  const sheetH = Math.max(0, sheetBR.yPx - sheetTL.yPx);
  const scaleToCssPx = view.pxPerMm * view.zoom;
  const clipId = `shapes-clip-${pageId}`;

  const gradients = useMemo(() => {
    const out: Array<{ id: string; grad: ShapeFillGradient }> = [];
    for (const obj of shapeAndTextObjects) {
      if (obj.kind === 'shape' && obj.fillGradient) {
        out.push({
          id: `grad-${pageId}-${obj.id}`,
          grad: obj.fillGradient,
        });
      }
    }
    return out;
  }, [pageId, shapeAndTextObjects]);

  if (shapeAndTextObjects.length === 0) {
    return null;
  }

  const toScreen = (mm: MmPoint) => mmToScreen(mm, view);

  const renderShape = (shape: ShapeObject) => {
    const ptsMm = shape.points.map((p) =>
      anchorToPageMm(p, shape.anchorSpace, graphConfig),
    );
    if (ptsMm.length === 0) return null;

    const strokePx = Math.max(1, shape.strokeWidthMm * scaleToCssPx);
    const dashArray = getStrokeDashArray(shape.dashStyle, strokePx);
    const strokeLinecap = shape.dashStyle === 'dotted' ? 'round' : 'butt';
    const fillAttr = shape.fillGradient
      ? `url(#grad-${pageId}-${shape.id})`
      : shape.fillColor ?? 'none';

    const bounds = getObjectBoundsMm(shape, graphConfig);
    const centerScreen = bounds ? toScreen({ xMm: bounds.cx, yMm: bounds.cy }) : toScreen(ptsMm[0]);
    const rotTransform =
      shape.rotationDeg && Math.abs(shape.rotationDeg) > 1e-4
        ? `rotate(${shape.rotationDeg} ${centerScreen.xPx.toFixed(2)} ${centerScreen.yPx.toFixed(2)})`
        : undefined;

    const isHighlighted = highlightObjectId === shape.id;
    const strokeColor = isHighlighted ? palette.accent : shape.strokeColor;

    const arrowLen = Math.max(7, Math.min(16, strokePx * 4.2));
    const arrowHalfW = arrowLen * 0.42;

    if (
      (shape.shapeType === 'line' ||
        shape.shapeType === 'arrow' ||
        shape.shapeType === 'double-arrow') &&
      ptsMm.length >= 2
    ) {
      const p1 = toScreen(ptsMm[0]);
      const p2 = toScreen(ptsMm[1]);
      let lineStart = p1;
      let lineEnd = p2;
      const headEnd =
        shape.shapeType === 'arrow' || shape.shapeType === 'double-arrow'
          ? buildArrowHeadPolygon(p2, p1, arrowLen, arrowHalfW)
          : null;
      const headStart =
        shape.shapeType === 'double-arrow'
          ? buildArrowHeadPolygon(p1, p2, arrowLen, arrowHalfW)
          : null;
      if (headEnd) lineEnd = headEnd.basePt;
      if (headStart) lineStart = headStart.basePt;

      return (
        <g key={shape.id} opacity={shape.opacity} transform={rotTransform}>
          <line
            x1={lineStart.xPx}
            y1={lineStart.yPx}
            x2={lineEnd.xPx}
            y2={lineEnd.yPx}
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray}
            strokeLinecap={strokeLinecap}
          />
          {headEnd && <polygon points={headEnd.pointsAttr} fill={strokeColor} />}
          {headStart && <polygon points={headStart.pointsAttr} fill={strokeColor} />}
        </g>
      );
    }

    if (shape.shapeType === 'polyline' && ptsMm.length >= 2) {
      const sPts = ptsMm.map(toScreen);
      return (
        <g key={shape.id} opacity={shape.opacity} transform={rotTransform}>
          <polyline
            points={sPts.map((p) => `${p.xPx.toFixed(2)},${p.yPx.toFixed(2)}`).join(' ')}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray}
            strokeLinecap={strokeLinecap}
            strokeLinejoin="round"
          />
        </g>
      );
    }

    if (shape.shapeType === 'curve' && ptsMm.length >= 2) {
      const sPts = ptsMm.map(toScreen);
      return (
        <g key={shape.id} opacity={shape.opacity} transform={rotTransform}>
          <path
            d={catmullRomSvgPath(sPts)}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray}
            strokeLinecap={strokeLinecap}
          />
        </g>
      );
    }

    if (shape.shapeType === 'rectangle' && ptsMm.length >= 2) {
      const minX = Math.min(ptsMm[0].xMm, ptsMm[1].xMm);
      const maxX = Math.max(ptsMm[0].xMm, ptsMm[1].xMm);
      const minY = Math.min(ptsMm[0].yMm, ptsMm[1].yMm);
      const maxY = Math.max(ptsMm[0].yMm, ptsMm[1].yMm);
      const tl = toScreen({ xMm: minX, yMm: minY });
      const br = toScreen({ xMm: maxX, yMm: maxY });
      return (
        <g key={shape.id} opacity={shape.opacity} transform={rotTransform}>
          <rect
            x={tl.xPx}
            y={tl.yPx}
            width={Math.max(1, br.xPx - tl.xPx)}
            height={Math.max(1, br.yPx - tl.yPx)}
            fill={fillAttr}
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray}
            strokeLinejoin={shape.dashStyle === 'dotted' ? 'round' : 'miter'}
          />
        </g>
      );
    }

    if ((shape.shapeType === 'triangle' || shape.shapeType === 'polygon') && ptsMm.length >= 2) {
      const sPts = ptsMm.map(toScreen);
      const isClosed = sPts.length >= 3;
      return (
        <g key={shape.id} opacity={shape.opacity} transform={rotTransform}>
          {isClosed ? (
            <polygon
              points={sPts.map((p) => `${p.xPx.toFixed(2)},${p.yPx.toFixed(2)}`).join(' ')}
              fill={fillAttr}
              stroke={strokeColor}
              strokeWidth={strokePx}
              strokeDasharray={dashArray}
              strokeLinejoin="round"
            />
          ) : (
            <line
              x1={sPts[0].xPx}
              y1={sPts[0].yPx}
              x2={sPts[1].xPx}
              y2={sPts[1].yPx}
              stroke={strokeColor}
              strokeWidth={strokePx}
              strokeDasharray={dashArray}
            />
          )}
        </g>
      );
    }

    if ((shape.shapeType === 'circle' || shape.shapeType === 'ellipse') && ptsMm.length >= 1) {
      const c = toScreen(ptsMm[0]);
      const { rxMm, ryMm } = shapeRadiiToMm(shape, graphConfig);
      const rxPx = Math.max(1, rxMm * scaleToCssPx);
      const ryPx = Math.max(1, ryMm * scaleToCssPx);
      return (
        <g key={shape.id} opacity={shape.opacity} transform={rotTransform}>
          <ellipse
            cx={c.xPx}
            cy={c.yPx}
            rx={rxPx}
            ry={shape.shapeType === 'circle' ? rxPx : ryPx}
            fill={fillAttr}
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray}
          />
        </g>
      );
    }

    if (shape.shapeType === 'arc' && ptsMm.length >= 1) {
      const c = toScreen(ptsMm[0]);
      const { rxMm, ryMm } = shapeRadiiToMm(shape, graphConfig);
      const rxPx = Math.max(1, rxMm * scaleToCssPx);
      const ryPx = Math.max(1, ryMm * scaleToCssPx);
      const d = buildArcSvgPath(
        c.xPx,
        c.yPx,
        rxPx,
        ryPx,
        shape.startAngleDeg ?? 0,
        shape.endAngleDeg ?? 180,
      );
      return (
        <g key={shape.id} opacity={shape.opacity} transform={rotTransform}>
          <path
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray}
            strokeLinecap={strokeLinecap}
          />
        </g>
      );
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

      const s1 = toScreen(startMm);
      const s2 = toScreen(endMm);
      const head = buildArrowHeadPolygon(s2, s1, Math.max(8, strokePx * 4.5), Math.max(3.5, strokePx * 1.9));
      const spanMm = isX ? endMm.xMm - startMm.xMm : startMm.yMm - endMm.yMm;
      const stepMm = graphConfig ? Math.max(5, graphConfig.majorStepMm) : 20;
      const ticks: MmPoint[] = [];
      if (spanMm > 4) {
        const count = Math.floor(spanMm / stepMm);
        for (let i = 1; i < count; i++) {
          ticks.push(
            isX
              ? { xMm: startMm.xMm + i * stepMm, yMm: startMm.yMm }
              : { xMm: startMm.xMm, yMm: startMm.yMm - i * stepMm },
          );
        }
      }
      const tickHalfPx = Math.max(3.5, scaleToCssPx * 1.2);
      const axisLabel = shape.label ?? (isX ? graphConfig?.axisNames.x || 'x' : graphConfig?.axisNames.y || 'y');

      return (
        <g key={shape.id} opacity={shape.opacity}>
          <line
            x1={s1.xPx}
            y1={s1.yPx}
            x2={head ? head.basePt.xPx : s2.xPx}
            y2={head ? head.basePt.yPx : s2.yPx}
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray}
          />
          {head && <polygon points={head.pointsAttr} fill={strokeColor} />}
          {ticks.map((tMm, idx) => {
            const ts = toScreen(tMm);
            return isX ? (
              <line
                key={idx}
                x1={ts.xPx}
                y1={ts.yPx - tickHalfPx}
                x2={ts.xPx}
                y2={ts.yPx + tickHalfPx}
                stroke={strokeColor}
                strokeWidth={Math.max(1, strokePx * 0.75)}
              />
            ) : (
              <line
                key={idx}
                x1={ts.xPx - tickHalfPx}
                y1={ts.yPx}
                x2={ts.xPx + tickHalfPx}
                y2={ts.yPx}
                stroke={strokeColor}
                strokeWidth={Math.max(1, strokePx * 0.75)}
              />
            );
          })}
          <text
            x={isX ? s2.xPx - 2 : s2.xPx + 8}
            y={isX ? s2.yPx + 14 : s2.yPx + 10}
            textAnchor={isX ? 'end' : 'start'}
            fill={strokeColor}
            stroke={palette.paperBg}
            strokeWidth={2.5}
            paintOrder="stroke"
            fontSize={Math.max(10, Math.min(14, scaleToCssPx * 3.2))}
            fontWeight={700}
            fontStyle="italic"
          >
            {axisLabel}
          </text>
        </g>
      );
    }

    if (shape.shapeType === 'projection' && ptsMm.length >= 1 && graphConfig) {
      const gAnchor =
        shape.anchorSpace === 'graph'
          ? shape.points[0]
          : pageMmToAnchor(ptsMm[0], 'graph', graphConfig);
      const ptMm = anchorToPageMm(gAnchor, 'graph', graphConfig);
      const xAxisMm = anchorToPageMm({ x: gAnchor.x, y: 0 }, 'graph', graphConfig);
      const yAxisMm = anchorToPageMm({ x: 0, y: gAnchor.y }, 'graph', graphConfig);
      const pScr = toScreen(ptMm);
      const xScr = toScreen(xAxisMm);
      const yScr = toScreen(yAxisMm);

      return (
        <g key={shape.id} opacity={shape.opacity}>
          <line
            x1={pScr.xPx}
            y1={pScr.yPx}
            x2={xScr.xPx}
            y2={xScr.yPx}
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray ?? '5 4'}
          />
          <line
            x1={pScr.xPx}
            y1={pScr.yPx}
            x2={yScr.xPx}
            y2={yScr.yPx}
            stroke={strokeColor}
            strokeWidth={strokePx}
            strokeDasharray={dashArray ?? '5 4'}
          />
          <circle cx={xScr.xPx} cy={xScr.yPx} r={3} fill={strokeColor} />
          <circle cx={yScr.xPx} cy={yScr.yPx} r={3} fill={strokeColor} />
          <circle
            cx={pScr.xPx}
            cy={pScr.yPx}
            r={3.5}
            fill={palette.paperBg}
            stroke={strokeColor}
            strokeWidth={1.6}
          />
        </g>
      );
    }

    if (shape.shapeType === 'angle-mark' && ptsMm.length >= 3) {
      const aMm = ptsMm[0];
      const vMm = ptsMm[1];
      const cMm = ptsMm[2];
      const info = computeAngleBetweenRaysDegMm(aMm, vMm, cMm);
      if (!info) return null;
      const vScr = toScreen(vMm);
      const { rxMm } = shapeRadiiToMm(shape, graphConfig);
      const radiusMm = Math.max(5, rxMm || 10);
      const radiusPx = radiusMm * scaleToCssPx;

      // Guide rays extending slightly beyond the arc
      const rayLenMm = Math.max(radiusMm + 5, 16);
      const unitA = {
        xMm: aMm.xMm - vMm.xMm,
        yMm: aMm.yMm - vMm.yMm,
      };
      const magA = Math.hypot(unitA.xMm, unitA.yMm) || 1;
      const unitC = {
        xMm: cMm.xMm - vMm.xMm,
        yMm: cMm.yMm - vMm.yMm,
      };
      const magC = Math.hypot(unitC.xMm, unitC.yMm) || 1;

      const uAx = unitA.xMm / magA;
      const uAy = unitA.yMm / magA;
      const uCx = unitC.xMm / magC;
      const uCy = unitC.yMm / magC;

      const endAScr = toScreen({
        xMm: vMm.xMm + uAx * Math.min(magA, rayLenMm),
        yMm: vMm.yMm + uAy * Math.min(magA, rayLenMm),
      });
      const endCScr = toScreen({
        xMm: vMm.xMm + uCx * Math.min(magC, rayLenMm),
        yMm: vMm.yMm + uCy * Math.min(magC, rayLenMm),
      });

      const bisectorAngle = ((info.startAngleDeg + info.sweepDeg / 2) * Math.PI) / 180;
      const labelDistPx = radiusPx + 12;
      const labelX = vScr.xPx + Math.cos(bisectorAngle) * labelDistPx;
      const labelY = vScr.yPx + Math.sin(bisectorAngle) * labelDistPx;
      const labelText = shape.label ?? (info.isRightAngle ? '90°' : `${info.angleDeg.toFixed(1)}°`);

      // Right-angle square corner
      const sqMm = Math.min(radiusMm, 6.5);
      const sqP1 = toScreen({ xMm: vMm.xMm + uAx * sqMm, yMm: vMm.yMm + uAy * sqMm });
      const sqCorner = toScreen({
        xMm: vMm.xMm + (uAx + uCx) * sqMm,
        yMm: vMm.yMm + (uAy + uCy) * sqMm,
      });
      const sqP2 = toScreen({ xMm: vMm.xMm + uCx * sqMm, yMm: vMm.yMm + uCy * sqMm });

      return (
        <g key={shape.id} opacity={shape.opacity}>
          <line
            x1={vScr.xPx}
            y1={vScr.yPx}
            x2={endAScr.xPx}
            y2={endAScr.yPx}
            stroke={strokeColor}
            strokeWidth={Math.max(1, strokePx * 0.75)}
            strokeDasharray="3 2"
          />
          <line
            x1={vScr.xPx}
            y1={vScr.yPx}
            x2={endCScr.xPx}
            y2={endCScr.yPx}
            stroke={strokeColor}
            strokeWidth={Math.max(1, strokePx * 0.75)}
            strokeDasharray="3 2"
          />
          {info.isRightAngle ? (
            <polyline
              points={`${sqP1.xPx.toFixed(2)},${sqP1.yPx.toFixed(2)} ${sqCorner.xPx.toFixed(2)},${sqCorner.yPx.toFixed(2)} ${sqP2.xPx.toFixed(2)},${sqP2.yPx.toFixed(2)}`}
              fill={fillAttr === 'none' ? `${strokeColor}1A` : fillAttr}
              stroke={strokeColor}
              strokeWidth={strokePx}
            />
          ) : (
            <path
              d={buildArcSvgPath(
                vScr.xPx,
                vScr.yPx,
                radiusPx,
                radiusPx,
                info.startAngleDeg,
                info.startAngleDeg + info.sweepDeg,
              )}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokePx}
            />
          )}
          <text
            x={labelX}
            y={labelY + 4}
            textAnchor="middle"
            fill={strokeColor}
            stroke={palette.paperBg}
            strokeWidth={3}
            paintOrder="stroke"
            fontSize={Math.max(10, Math.min(13, scaleToCssPx * 3))}
            fontWeight={700}
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {labelText}
          </text>
        </g>
      );
    }

    if (shape.shapeType === 'intercept-mark' && ptsMm.length >= 1) {
      const pScr = toScreen(ptsMm[0]);
      const gCoord =
        shape.anchorSpace === 'graph'
          ? shape.points[0]
          : graphConfig
            ? pageMmToAnchor(ptsMm[0], 'graph', graphConfig)
            : shape.points[0];
      const text =
        shape.label ??
        `(${formatCleanNumber(gCoord.x)}, ${formatCleanNumber(gCoord.y)})`;

      return (
        <g key={shape.id} opacity={shape.opacity}>
          <circle
            cx={pScr.xPx}
            cy={pScr.yPx}
            r={6}
            fill={`${strokeColor}22`}
            stroke={strokeColor}
            strokeWidth={Math.max(1.5, strokePx)}
          />
          <line
            x1={pScr.xPx - 6}
            y1={pScr.yPx}
            x2={pScr.xPx + 6}
            y2={pScr.yPx}
            stroke={strokeColor}
            strokeWidth={1.3}
          />
          <line
            x1={pScr.xPx}
            y1={pScr.yPx - 6}
            x2={pScr.xPx}
            y2={pScr.yPx + 6}
            stroke={strokeColor}
            strokeWidth={1.3}
          />
          <text
            x={pScr.xPx + 9}
            y={pScr.yPx - 8}
            fill={strokeColor}
            stroke={palette.paperBg}
            strokeWidth={3}
            paintOrder="stroke"
            fontSize={11.5}
            fontWeight={700}
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {text}
          </text>
        </g>
      );
    }

    return null;
  };

  const renderText = (textObj: TextObject) => {
    if (editingTextId === textObj.id) return null;
    const posMm = anchorToPageMm({ x: textObj.x, y: textObj.y }, textObj.anchorSpace, graphConfig);
    const tl = toScreen(posMm);
    const wPx = Math.max(24, textObj.widthMm * scaleToCssPx);
    const hPx = Math.max(18, textObj.heightMm * scaleToCssPx);
    const cx = tl.xPx + wPx / 2;
    const cy = tl.yPx + hPx / 2;
    const rotTransform =
      textObj.rotationDeg && Math.abs(textObj.rotationDeg) > 1e-4
        ? `rotate(${textObj.rotationDeg} ${cx.toFixed(2)} ${cy.toFixed(2)})`
        : undefined;
    const fontPx = Math.max(8, textObj.fontSizeMm * scaleToCssPx);

    return (
      <g key={textObj.id} opacity={textObj.opacity} transform={rotTransform}>
        {textObj.backgroundColor && (
          <rect
            x={tl.xPx}
            y={tl.yPx}
            width={wPx}
            height={hPx}
            rx={3}
            fill={textObj.backgroundColor}
          />
        )}
        <foreignObject x={tl.xPx} y={tl.yPx} width={wPx} height={hPx}>
          <div
            style={{
              width: '100%',
              height: '100%',
              padding: `${Math.max(2, 0.8 * scaleToCssPx)}px ${Math.max(3, 1.2 * scaleToCssPx)}px`,
              fontSize: `${fontPx}px`,
              lineHeight: 1.3,
              fontWeight: 600,
              color: textObj.color,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              overflow: 'hidden',
              fontFamily: 'inherit',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {textObj.text || 'Text'}
          </div>
        </foreignObject>
      </g>
    );
  };

  const renderImage = (imgObj: ImageObject) => {
    const posMm = anchorToPageMm({ x: imgObj.x, y: imgObj.y }, imgObj.anchorSpace, graphConfig);
    const tl = toScreen(posMm);
    const wPx = Math.max(12, imgObj.widthMm * scaleToCssPx);
    const hPx = Math.max(12, imgObj.heightMm * scaleToCssPx);
    const cx = tl.xPx + wPx / 2;
    const cy = tl.yPx + hPx / 2;
    const rotTransform =
      imgObj.rotationDeg && Math.abs(imgObj.rotationDeg) > 1e-4
        ? `rotate(${imgObj.rotationDeg} ${cx.toFixed(2)} ${cy.toFixed(2)})`
        : undefined;
    return (
      <g key={imgObj.id} opacity={imgObj.opacity} transform={rotTransform}>
        <image
          href={imgObj.dataUrl}
          x={tl.xPx}
          y={tl.yPx}
          width={wPx}
          height={hPx}
          preserveAspectRatio="none"
        />
      </g>
    );
  };

  // Preserve unused import check cleanly
  void getMmPerUnit;

  return (
    <svg
      width={cssWidth}
      height={cssHeight}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[6] block h-full w-full"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={sheetTL.xPx} y={sheetTL.yPx} width={sheetW} height={sheetH} />
        </clipPath>
        {gradients.map(({ id, grad }) => {
          const coords = computeLinearGradientCoords(grad.angleDeg);
          return (
            <linearGradient key={id} id={id} {...coords}>
              <stop offset="0%" stopColor={grad.color1} />
              <stop offset="100%" stopColor={grad.color2} />
            </linearGradient>
          );
        })}
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {shapeAndTextObjects.map((obj) =>
          obj.kind === 'shape'
            ? renderShape(obj)
            : obj.kind === 'image'
              ? renderImage(obj)
              : renderText(obj),
        )}
      </g>
    </svg>
  );
}
