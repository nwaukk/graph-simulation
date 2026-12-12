import { useRef, useState } from 'react';
import { Circle, Compass, RotateCcw, RotateCw, X } from 'lucide-react';
import { mmToScreen, screenToMm } from '../../core/coordinates';
import { mmRadiiToAnchor, pageMmToAnchor, type MmPoint } from '../../core/geometry';
import type { ThemePalette } from '../../core/themes';
import type { GraphPageConfig, ShapeObject } from '../../core/types';
import { useAppStore, type PanelId } from '../../state/useAppStore';

interface VirtualInstrumentsOverlayProps {
  pageId: string;
  panelId: PanelId;
  graphConfig?: GraphPageConfig;
  cssWidth: number;
  cssHeight: number;
  palette: ThemePalette;
}

type InstrumentDrag =
  | {
      kind: 'ruler-move';
      pointerId: number;
      startMm: MmPoint;
      origX: number;
      origY: number;
    }
  | {
      kind: 'ruler-rotate';
      pointerId: number;
      pivotMm: MmPoint;
      startMouseAngle: number;
      origAngle: number;
    }
  | {
      kind: 'protractor-move';
      pointerId: number;
      startMm: MmPoint;
      origCx: number;
      origCy: number;
    }
  | {
      kind: 'protractor-rotate';
      pointerId: number;
      centerMm: MmPoint;
      startMouseAngle: number;
      origAngle: number;
    }
  | {
      kind: 'compass-move';
      pointerId: number;
      startMm: MmPoint;
      origCx: number;
      origCy: number;
    }
  | {
      kind: 'compass-radius';
      pointerId: number;
      centerMm: MmPoint;
    }
  | {
      kind: 'compass-sweep';
      pointerId: number;
      centerMm: MmPoint;
      radiusMm: number;
      startDeg: number;
      currDeg: number;
      accumulatedDeg: number;
      lastRawDeg: number;
    };

export function VirtualInstrumentsOverlay({
  pageId,
  panelId,
  graphConfig,
  cssWidth,
  cssHeight,
  palette,
}: VirtualInstrumentsOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const view = useAppStore((s) => s.views[panelId]);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const instruments = useAppStore((s) => s.instruments);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const objectsLength = useAppStore(
    (s) => s.notebook.pages.find((p) => p.id === pageId)?.objects.length ?? 0,
  );

  const toggleInstrument = useAppStore((s) => s.toggleInstrument);
  const updateRulerInstrument = useAppStore((s) => s.updateRulerInstrument);
  const updateProtractorInstrument = useAppStore((s) => s.updateProtractorInstrument);
  const updateCompassInstrument = useAppStore((s) => s.updateCompassInstrument);
  const addPageObjects = useAppStore((s) => s.addPageObjects);

  const dragRef = useRef<InstrumentDrag | null>(null);
  const [compassSweepPreview, setCompassSweepPreview] = useState<{
    startDeg: number;
    sweepDeg: number;
  } | null>(null);

  // Show virtual instruments on the currently focused page so they work on both Graph and Writing pages without duplicating
  if (activePageKind !== panelId) {
    return null;
  }

  const { ruler, protractor, compass } = instruments;
  if (!ruler.visible && !protractor.visible && !compass.visible) {
    return null;
  }

  const scaleToCssPx = view.pxPerMm * view.zoom;
  const toScreen = (mm: MmPoint) => mmToScreen(mm, view);

  const clientToMm = (clientX: number, clientY: number): MmPoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    return screenToMm({ xPx: clientX - rect.left, yPx: clientY - rect.top }, view);
  };

  const commitCompassCircle = (
    cxMm: number,
    cyMm: number,
    radiusMm: number,
    startDeg?: number,
    sweepDeg?: number,
  ) => {
    const space = graphConfig ? shapeSettings.defaultAnchorSpace : 'paper';
    const centerAnchor = pageMmToAnchor({ xMm: cxMm, yMm: cyMm }, space, graphConfig);
    const radii = mmRadiiToAnchor(radiusMm, radiusMm, space, 'circle', graphConfig);
    const isFull = sweepDeg === undefined || Math.abs(sweepDeg) >= 335;

    const newShape: ShapeObject = {
      id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'shape',
      zIndex: objectsLength + 1,
      createdAt: new Date().toISOString(),
      shapeType: isFull ? 'circle' : 'arc',
      anchorSpace: space,
      points: [centerAnchor],
      rx: radii.rx,
      ry: radii.ry,
      startAngleDeg: isFull ? undefined : startDeg,
      endAngleDeg: isFull ? undefined : (startDeg ?? 0) + (sweepDeg ?? 180),
      strokeColor: shapeSettings.strokeColor,
      strokeWidthMm: shapeSettings.strokeWidthMm,
      dashStyle: shapeSettings.dashStyle,
      fillColor: isFull ? shapeSettings.fillColor : null,
      fillGradient:
        isFull && shapeSettings.useGradientFill && shapeSettings.fillColor
          ? {
              color1: shapeSettings.fillColor,
              color2: shapeSettings.gradientColor2,
              angleDeg: shapeSettings.gradientAngleDeg,
            }
          : null,
      opacity: shapeSettings.opacity,
    };
    addPageObjects(pageId, isFull ? 'Compass circle' : 'Compass arc', [newShape]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const mm = clientToMm(e.clientX, e.clientY);
    if (!mm) return;

    if (d.kind === 'ruler-move') {
      updateRulerInstrument({
        xMm: Number((d.origX + (mm.xMm - d.startMm.xMm)).toFixed(2)),
        yMm: Number((d.origY + (mm.yMm - d.startMm.yMm)).toFixed(2)),
      });
      return;
    }

    if (d.kind === 'ruler-rotate') {
      const ang =
        (Math.atan2(mm.yMm - d.pivotMm.yMm, mm.xMm - d.pivotMm.xMm) * 180) / Math.PI;
      let nextAngle = d.origAngle + (ang - d.startMouseAngle);
      if (e.shiftKey) nextAngle = Math.round(nextAngle / 15) * 15;
      updateRulerInstrument({ angleDeg: Number(nextAngle.toFixed(1)) });
      return;
    }

    if (d.kind === 'protractor-move') {
      updateProtractorInstrument({
        cxMm: Number((d.origCx + (mm.xMm - d.startMm.xMm)).toFixed(2)),
        cyMm: Number((d.origCy + (mm.yMm - d.startMm.yMm)).toFixed(2)),
      });
      return;
    }

    if (d.kind === 'protractor-rotate') {
      const ang =
        (Math.atan2(mm.yMm - d.centerMm.yMm, mm.xMm - d.centerMm.xMm) * 180) / Math.PI;
      let nextAngle = d.origAngle + (ang - d.startMouseAngle);
      if (e.shiftKey) nextAngle = Math.round(nextAngle / 15) * 15;
      updateProtractorInstrument({ angleDeg: Number(nextAngle.toFixed(1)) });
      return;
    }

    if (d.kind === 'compass-move') {
      updateCompassInstrument({
        cxMm: Number((d.origCx + (mm.xMm - d.startMm.xMm)).toFixed(2)),
        cyMm: Number((d.origCy + (mm.yMm - d.startMm.yMm)).toFixed(2)),
      });
      return;
    }

    if (d.kind === 'compass-radius') {
      const dist = Math.max(5, Math.min(120, Math.hypot(mm.xMm - d.centerMm.xMm, mm.yMm - d.centerMm.yMm)));
      const ang =
        (Math.atan2(mm.yMm - d.centerMm.yMm, mm.xMm - d.centerMm.xMm) * 180) / Math.PI;
      updateCompassInstrument({
        radiusMm: Number(dist.toFixed(1)),
        angleDeg: Number(ang.toFixed(1)),
      });
      return;
    }

    if (d.kind === 'compass-sweep') {
      const rawDeg =
        (Math.atan2(mm.yMm - d.centerMm.yMm, mm.xMm - d.centerMm.xMm) * 180) / Math.PI;
      let step = rawDeg - d.lastRawDeg;
      while (step > 180) step -= 360;
      while (step < -180) step += 360;
      d.accumulatedDeg += step;
      d.lastRawDeg = rawDeg;
      d.currDeg = rawDeg;
      updateCompassInstrument({ angleDeg: Number(rawDeg.toFixed(1)) });
      setCompassSweepPreview({
        startDeg: d.startDeg,
        sweepDeg: Math.max(-359, Math.min(359, d.accumulatedDeg)),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    if (d.kind === 'compass-sweep') {
      if (Math.abs(d.accumulatedDeg) >= 5) {
        commitCompassCircle(
          d.centerMm.xMm,
          d.centerMm.yMm,
          d.radiusMm,
          d.startDeg,
          d.accumulatedDeg,
        );
      }
      setCompassSweepPreview(null);
    }
    dragRef.current = null;
  };

  // Ruler screen transform
  const renderRuler = () => {
    if (!ruler.visible) return null;
    const originScr = toScreen({ xMm: ruler.xMm, yMm: ruler.yMm });
    const lenPx = ruler.lengthMm * scaleToCssPx;
    const widPx = ruler.widthMm * scaleToCssPx;

    const ticks: Array<{ mm: number; len: number; label?: string }> = [];
    for (let m = 0; m <= ruler.lengthMm; m += 1) {
      const isCm = m % 10 === 0;
      const isHalf = m % 5 === 0;
      ticks.push({
        mm: m,
        len: isCm ? 11 : isHalf ? 7.5 : 4.5,
        label: isCm ? `${m / 10}` : undefined,
      });
    }

    return (
      <g
        transform={`translate(${originScr.xPx.toFixed(2)}, ${originScr.yPx.toFixed(2)}) rotate(${ruler.angleDeg})`}
        className="pointer-events-auto"
      >
        {/* Main translucent ruler body */}
        <rect
          x={0}
          y={0}
          width={lenPx}
          height={widPx}
          rx={3}
          fill="rgba(255, 253, 244, 0.86)"
          stroke="#1B2A4A"
          strokeWidth={1.3}
          className="cursor-move"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const mm = clientToMm(e.clientX, e.clientY);
            if (!mm) return;
            svgRef.current?.setPointerCapture(e.pointerId);
            dragRef.current = {
              kind: 'ruler-move',
              pointerId: e.pointerId,
              startMm: mm,
              origX: ruler.xMm,
              origY: ruler.yMm,
            };
          }}
        />

        {/* Top & bottom mm ticks */}
        {ticks.map((t) => {
          const x = t.mm * scaleToCssPx;
          return (
            <g key={t.mm} className="pointer-events-none">
              <line x1={x} y1={0} x2={x} y2={t.len} stroke="#1B2A4A" strokeWidth={t.label ? 1.2 : 0.8} />
              {t.label && x > 4 && x < lenPx - 4 && (
                <text
                  x={x}
                  y={21}
                  textAnchor="middle"
                  fill="#1B2A4A"
                  fontSize={9}
                  fontWeight={700}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {t.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Status text */}
        <text
          x={10}
          y={Math.max(24, widPx - 8)}
          fill="#1B2A4A"
          fillOpacity={0.75}
          fontSize={9.5}
          fontWeight={700}
          className="pointer-events-none"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {`Ruler · ${ruler.angleDeg.toFixed(1)}° (Pen & Lines snap to edge)`}
        </text>

        {/* Reset angle button */}
        <g
          transform={`translate(${Math.max(56, lenPx - 44)}, ${widPx / 2})`}
          className="cursor-pointer"
          onPointerDown={(e) => {
            e.stopPropagation();
            updateRulerInstrument({ angleDeg: 0 });
          }}
        >
          <circle cx={0} cy={0} r={10} fill="#FFFFFF" stroke="#1B2A4A" strokeWidth={1.1} />
          <RotateCcw x={-5.5} y={-5.5} width={11} height={11} color="#1B2A4A" />
        </g>

        {/* Close ruler button */}
        <g
          transform={`translate(${Math.max(76, lenPx - 20)}, ${widPx / 2})`}
          className="cursor-pointer"
          onPointerDown={(e) => {
            e.stopPropagation();
            toggleInstrument('ruler');
          }}
        >
          <circle cx={0} cy={0} r={10} fill="#FFFFFF" stroke="#D9534F" strokeWidth={1.1} />
          <X x={-5.5} y={-5.5} width={11} height={11} color="#D9534F" />
        </g>

        {/* Rotation handle on right edge */}
        <g
          transform={`translate(${lenPx + 14}, ${widPx / 2})`}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const mm = clientToMm(e.clientX, e.clientY);
            if (!mm) return;
            const pivotMm = { xMm: ruler.xMm, yMm: ruler.yMm };
            svgRef.current?.setPointerCapture(e.pointerId);
            dragRef.current = {
              kind: 'ruler-rotate',
              pointerId: e.pointerId,
              pivotMm,
              startMouseAngle:
                (Math.atan2(mm.yMm - pivotMm.yMm, mm.xMm - pivotMm.xMm) * 180) / Math.PI,
              origAngle: ruler.angleDeg,
            };
          }}
        >
          <circle cx={0} cy={0} r={11} fill={palette.surfaceBg} stroke={palette.accent} strokeWidth={1.6} />
          <RotateCw x={-6} y={-6} width={12} height={12} color={palette.accent} />
        </g>
      </g>
    );
  };

  // Protractor 180° semi-circle
  const renderProtractor = () => {
    if (!protractor.visible) return null;
    const cScr = toScreen({ xMm: protractor.cxMm, yMm: protractor.cyMm });
    const rPx = protractor.radiusMm * scaleToCssPx;
    const innerRPx = rPx * 0.56;

    const degreeTicks: Array<{
      deg: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      labelX?: number;
      labelY?: number;
      label?: string;
    }> = [];

    for (let d = 0; d <= 180; d += 2) {
      const isTen = d % 10 === 0;
      const isFive = d % 5 === 0;
      if (!isFive && rPx < 95) continue;
      // 0° right, 90° up (-y), 180° left
      const rad = (-d * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const tickLen = isTen ? 11 : isFive ? 7.5 : 4.5;
      degreeTicks.push({
        deg: d,
        x1: rPx * cos,
        y1: rPx * sin,
        x2: (rPx - tickLen) * cos,
        y2: (rPx - tickLen) * sin,
        labelX: isTen && d % 30 === 0 ? (rPx - 21) * cos : undefined,
        labelY: isTen && d % 30 === 0 ? (rPx - 21) * sin : undefined,
        label: isTen && d % 30 === 0 ? `${d}°` : undefined,
      });
    }

    const semiPath = `M ${(-rPx).toFixed(2)} 0 A ${rPx.toFixed(2)} ${rPx.toFixed(2)} 0 0 1 ${rPx.toFixed(2)} 0 Z`;

    return (
      <g
        transform={`translate(${cScr.xPx.toFixed(2)}, ${cScr.yPx.toFixed(2)}) rotate(${protractor.angleDeg})`}
        className="pointer-events-auto"
      >
        <path
          d={semiPath}
          fill="rgba(232, 243, 255, 0.72)"
          stroke="#1B2A4A"
          strokeWidth={1.4}
          className="cursor-move"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const mm = clientToMm(e.clientX, e.clientY);
            if (!mm) return;
            svgRef.current?.setPointerCapture(e.pointerId);
            dragRef.current = {
              kind: 'protractor-move',
              pointerId: e.pointerId,
              startMm: mm,
              origCx: protractor.cxMm,
              origCy: protractor.cyMm,
            };
          }}
        />
        <path
          d={`M ${(-innerRPx).toFixed(2)} 0 A ${innerRPx.toFixed(2)} ${innerRPx.toFixed(2)} 0 0 1 ${innerRPx.toFixed(2)} 0`}
          fill="none"
          stroke="#1B2A4A"
          strokeOpacity={0.35}
          strokeWidth={1}
          className="pointer-events-none"
        />

        {/* Centre crosshair */}
        <line x1={-8} y1={0} x2={8} y2={0} stroke={palette.accent} strokeWidth={1.5} className="pointer-events-none" />
        <line x1={0} y1={-8} x2={0} y2={6} stroke={palette.accent} strokeWidth={1.5} className="pointer-events-none" />

        {/* Degree ticks & labels */}
        {degreeTicks.map((t) => (
          <g key={t.deg} className="pointer-events-none">
            <line
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="#1B2A4A"
              strokeWidth={t.label ? 1.2 : 0.75}
            />
            {t.label && t.labelX !== undefined && t.labelY !== undefined && (
              <text
                x={t.labelX}
                y={t.labelY + 3}
                textAnchor="middle"
                fill="#1B2A4A"
                fontSize={9}
                fontWeight={700}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {t.label}
              </text>
            )}
          </g>
        ))}

        {/* Readout */}
        <text
          x={0}
          y={-innerRPx * 0.42}
          textAnchor="middle"
          fill="#1B2A4A"
          fontSize={10}
          fontWeight={700}
          className="pointer-events-none"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {`Tilt ${protractor.angleDeg.toFixed(1)}°`}
        </text>

        {/* Rotate handle at top (90° mark) */}
        <g
          transform={`translate(0, ${-rPx - 14})`}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const mm = clientToMm(e.clientX, e.clientY);
            if (!mm) return;
            const centerMm = { xMm: protractor.cxMm, yMm: protractor.cyMm };
            svgRef.current?.setPointerCapture(e.pointerId);
            dragRef.current = {
              kind: 'protractor-rotate',
              pointerId: e.pointerId,
              centerMm,
              startMouseAngle:
                (Math.atan2(mm.yMm - centerMm.yMm, mm.xMm - centerMm.xMm) * 180) / Math.PI,
              origAngle: protractor.angleDeg,
            };
          }}
        >
          <circle cx={0} cy={0} r={11} fill={palette.surfaceBg} stroke={palette.accent} strokeWidth={1.6} />
          <RotateCw x={-6} y={-6} width={12} height={12} color={palette.accent} />
        </g>

        {/* Close protractor button */}
        <g
          transform={`translate(${rPx - 12}, 14)`}
          className="cursor-pointer"
          onPointerDown={(e) => {
            e.stopPropagation();
            toggleInstrument('protractor');
          }}
        >
          <circle cx={0} cy={0} r={10} fill="#FFFFFF" stroke="#D9534F" strokeWidth={1.1} />
          <X x={-5.5} y={-5.5} width={11} height={11} color="#D9534F" />
        </g>
      </g>
    );
  };

  // Compass instrument
  const renderCompass = () => {
    if (!compass.visible) return null;
    const cScr = toScreen({ xMm: compass.cxMm, yMm: compass.cyMm });
    const rPx = compass.radiusMm * scaleToCssPx;
    const rad = (compass.angleDeg * Math.PI) / 180;
    const tipX = cScr.xPx + rPx * Math.cos(rad);
    const tipY = cScr.yPx + rPx * Math.sin(rad);

    // Compass hinge top vertex above midpoint
    const midX = (cScr.xPx + tipX) / 2;
    const midY = (cScr.yPx + tipY) / 2;
    const hingeX = midX;
    const hingeY = Math.min(cScr.yPx, tipY) - Math.max(36, rPx * 0.55);

    // Sweep arc preview path
    let sweepPath: string | null = null;
    if (compassSweepPreview && Math.abs(compassSweepPreview.sweepDeg) > 1) {
      const sRad = (compassSweepPreview.startDeg * Math.PI) / 180;
      const eRad =
        ((compassSweepPreview.startDeg + compassSweepPreview.sweepDeg) * Math.PI) / 180;
      const sx = cScr.xPx + rPx * Math.cos(sRad);
      const sy = cScr.yPx + rPx * Math.sin(sRad);
      const ex = cScr.xPx + rPx * Math.cos(eRad);
      const ey = cScr.yPx + rPx * Math.sin(eRad);
      const large = Math.abs(compassSweepPreview.sweepDeg) > 180 ? 1 : 0;
      const sweepFlag = compassSweepPreview.sweepDeg >= 0 ? 1 : 0;
      sweepPath = `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${rPx.toFixed(2)} ${rPx.toFixed(2)} 0 ${large} ${sweepFlag} ${ex.toFixed(2)} ${ey.toFixed(2)}`;
    }

    return (
      <g className="pointer-events-auto">
        {/* Dashed preview circle showing compass radius */}
        <circle
          cx={cScr.xPx}
          cy={cScr.yPx}
          r={rPx}
          fill="none"
          stroke={palette.accent}
          strokeOpacity={0.35}
          strokeWidth={1.2}
          strokeDasharray="4 4"
          className="pointer-events-none"
        />

        {/* Active sweep preview */}
        {sweepPath && (
          <path
            d={sweepPath}
            fill="none"
            stroke={shapeSettings.strokeColor}
            strokeWidth={Math.max(1.5, shapeSettings.strokeWidthMm * scaleToCssPx)}
            className="pointer-events-none"
          />
        )}

        {/* Compass legs & hinge */}
        <line
          x1={cScr.xPx}
          y1={cScr.yPx}
          x2={hingeX}
          y2={hingeY}
          stroke="#1B2A4A"
          strokeWidth={3}
          strokeLinecap="round"
          className="pointer-events-none"
        />
        <line
          x1={hingeX}
          y1={hingeY}
          x2={tipX}
          y2={tipY}
          stroke="#1B2A4A"
          strokeWidth={3}
          strokeLinecap="round"
          className="pointer-events-none"
        />
        <circle
          cx={hingeX}
          cy={hingeY}
          r={7}
          fill={palette.surfaceBg}
          stroke="#1B2A4A"
          strokeWidth={2}
          className="pointer-events-none"
        />

        {/* Needle pivot handle (drag to move compass centre) */}
        <g
          transform={`translate(${cScr.xPx.toFixed(2)}, ${cScr.yPx.toFixed(2)})`}
          className="cursor-move"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const mm = clientToMm(e.clientX, e.clientY);
            if (!mm) return;
            svgRef.current?.setPointerCapture(e.pointerId);
            dragRef.current = {
              kind: 'compass-move',
              pointerId: e.pointerId,
              startMm: mm,
              origCx: compass.cxMm,
              origCy: compass.cyMm,
            };
          }}
        >
          <circle cx={0} cy={0} r={10} fill="rgba(255,255,255,0.9)" stroke="#D9534F" strokeWidth={2} />
          <circle cx={0} cy={0} r={2.5} fill="#D9534F" />
        </g>

        {/* Radius readout label */}
        <text
          x={midX}
          y={Math.max(cScr.yPx, tipY) + 18}
          textAnchor="middle"
          fill="#1B2A4A"
          stroke="#FFFFFF"
          strokeWidth={3}
          paintOrder="stroke"
          fontSize={10.5}
          fontWeight={700}
          className="pointer-events-none"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {`r = ${(compass.radiusMm / 10).toFixed(2)} cm (${compass.radiusMm.toFixed(1)} mm)`}
        </text>

        {/* Pencil leg handle (drag radially to resize radius) */}
        <g
          transform={`translate(${tipX.toFixed(2)}, ${tipY.toFixed(2)})`}
          className="cursor-ew-resize"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            svgRef.current?.setPointerCapture(e.pointerId);
            dragRef.current = {
              kind: 'compass-radius',
              pointerId: e.pointerId,
              centerMm: { xMm: compass.cxMm, yMm: compass.cyMm },
            };
          }}
        >
          <circle cx={0} cy={0} r={9} fill={palette.accent} stroke="#FFFFFF" strokeWidth={1.8} />
          <Compass x={-5.5} y={-5.5} width={11} height={11} color="#FFFFFF" />
        </g>

        {/* Sweep handle (drag around circle to draw real arc or circle!) */}
        <g
          transform={`translate(${(tipX + 20 * Math.cos(rad + Math.PI / 2)).toFixed(2)}, ${(tipY + 20 * Math.sin(rad + Math.PI / 2)).toFixed(2)})`}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const mm = clientToMm(e.clientX, e.clientY);
            if (!mm) return;
            const centerMm = { xMm: compass.cxMm, yMm: compass.cyMm };
            const startDeg =
              (Math.atan2(mm.yMm - centerMm.yMm, mm.xMm - centerMm.xMm) * 180) / Math.PI;
            svgRef.current?.setPointerCapture(e.pointerId);
            dragRef.current = {
              kind: 'compass-sweep',
              pointerId: e.pointerId,
              centerMm,
              radiusMm: compass.radiusMm,
              startDeg,
              currDeg: startDeg,
              accumulatedDeg: 0,
              lastRawDeg: startDeg,
            };
          }}
        >
          <circle cx={0} cy={0} r={10} fill="#009E73" stroke="#FFFFFF" strokeWidth={1.6} />
          <RotateCw x={-5.5} y={-5.5} width={11} height={11} color="#FFFFFF" />
        </g>

        {/* Action buttons near hinge: Draw full circle & Close */}
        <g
          transform={`translate(${hingeX - 46}, ${hingeY - 22})`}
          className="cursor-pointer"
          onPointerDown={(e) => {
            e.stopPropagation();
            commitCompassCircle(compass.cxMm, compass.cyMm, compass.radiusMm);
          }}
        >
          <rect x={0} y={-11} width={76} height={22} rx={4} fill={palette.accent} />
          <Circle x={6} y={-5.5} width={11} height={11} color={palette.accentContrast} />
          <text
            x={21}
            y={3.5}
            fill={palette.accentContrast}
            fontSize={10}
            fontWeight={700}
          >
            Draw circle
          </text>
        </g>

        <g
          transform={`translate(${hingeX + 42}, ${hingeY - 22})`}
          className="cursor-pointer"
          onPointerDown={(e) => {
            e.stopPropagation();
            toggleInstrument('compass');
          }}
        >
          <circle cx={0} cy={0} r={10} fill="#FFFFFF" stroke="#D9534F" strokeWidth={1.2} />
          <X x={-5.5} y={-5.5} width={11} height={11} color="#D9534F" />
        </g>
      </g>
    );
  };

  return (
    <svg
      ref={svgRef}
      width={cssWidth}
      height={cssHeight}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      aria-label="Geometry instruments overlay"
      className="pointer-events-none absolute inset-0 z-30 block h-full w-full"
    >
      {renderRuler()}
      {renderProtractor()}
      {renderCompass()}
    </svg>
  );
}
