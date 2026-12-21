import { useEffect, useMemo, useRef, useState } from 'react';
import { mmToScreen, screenToMm } from '../../core/coordinates';
import { snapPointToRulerEdgeMm } from '../../core/geometry';
import {
  applyEraserToStrokesMm,
  clampPressure,
  getStrokeOutlineMm,
  shouldAcceptInkPointer,
} from '../../core/ink';
import type { ThemePalette } from '../../core/themes';
import {
  markCanvasGestureEnd,
  markCanvasGestureStart,
} from '../../core/useContextMenuTrigger';
import type {
  InkStrokeObject,
  InkStrokePoint,
  PageObject,
} from '../../core/types';
import { useAppStore, type PanelId } from '../../state/useAppStore';

interface PageInkLayersProps {
  pageId: string;
  panelId: PanelId;
  pageWidthMm: number;
  pageHeightMm: number;
  objects: PageObject[];
  previewObjects?: PageObject[] | null;
  cssWidth: number;
  cssHeight: number;
  palette: ThemePalette;
}

const outlineCache = new WeakMap<InkStrokeObject, Array<[number, number]>>();

function getCachedStrokeOutlineMm(stroke: InkStrokeObject): Array<[number, number]> {
  const cached = outlineCache.get(stroke);
  if (cached) return cached;
  const computed = getStrokeOutlineMm(stroke, true);
  outlineCache.set(stroke, computed);
  return computed;
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  polygon: ReadonlyArray<readonly [number, number]>,
): void {
  if (polygon.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(polygon[0][0], polygon[0][1]);
  for (let i = 1; i < polygon.length; i++) {
    const [x0, y0] = polygon[i - 1];
    const [x1, y1] = polygon[i];
    ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  ctx.closePath();
}

function renderStrokeOutlineToCtx(
  ctx: CanvasRenderingContext2D,
  outlineMm: ReadonlyArray<readonly [number, number]>,
  color: string,
  opacity: number,
): void {
  if (outlineMm.length === 0) return;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  drawPolygonPath(ctx, outlineMm);
  ctx.fill();
  ctx.restore();
}

function makeStrokeId(): string {
  return `ink-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isInsidePaperMargin(
  mm: { xMm: number; yMm: number },
  pageWidthMm: number,
  pageHeightMm: number,
  marginMm = 2,
): boolean {
  return (
    mm.xMm >= -marginMm &&
    mm.xMm <= pageWidthMm + marginMm &&
    mm.yMm >= -marginMm &&
    mm.yMm <= pageHeightMm + marginMm
  );
}

export function PageInkLayers({
  pageId,
  panelId,
  pageWidthMm,
  pageHeightMm,
  objects,
  previewObjects = null,
  cssWidth,
  cssHeight,
  palette,
}: PageInkLayersProps) {
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const view = useAppStore((s) => s.views[panelId]);
  const activeTool = useAppStore((s) => s.activeTool);
  const spacePanActive = useAppStore((s) => s.spacePanActive);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const rulerInstrument = useAppStore((s) => s.instruments.ruler);
  const addInkStroke = useAppStore((s) => s.addInkStroke);
  const replacePageInkStrokes = useAppStore((s) => s.replacePageInkStrokes);
  const setActivePageKind = useAppStore((s) => s.setActivePageKind);

  const sourceObjects = previewObjects ?? objects;
  const committedStrokes = useMemo(
    () => sourceObjects.filter((obj): obj is InkStrokeObject => obj.kind === 'stroke'),
    [sourceObjects],
  );

  // Live drawing state (kept in ref + render tick to keep pointermove lag minimal)
  const activeGestureRef = useRef<
    | {
        mode: 'draw';
        pointerId: number;
        pointerType: string;
        startTimeMs: number;
        tool: 'pen' | 'highlighter';
        penStyle: 'fountain' | 'ballpoint';
        color: string;
        opacity: number;
        widthMm: number;
        hasHardwarePressure: boolean;
        points: InkStrokePoint[];
      }
    | {
        mode: 'erase';
        pointerId: number;
        eraserMode: 'stroke' | 'point';
        eraserRadiusMm: number;
        pathMm: Array<{ xMm: number; yMm: number }>;
        workingStrokes: InkStrokeObject[];
        changed: boolean;
      }
    | null
  >(null);

  const [erasePreviewStrokes, setErasePreviewStrokes] = useState<InkStrokeObject[] | null>(
    null,
  );
  const [cursorMm, setCursorMm] = useState<{ xMm: number; yMm: number } | null>(null);
  const [liveRenderTick, setLiveRenderTick] = useState(0);

  const isInkEraserMode =
    inkSettings.eraserMode === 'stroke' || inkSettings.eraserMode === 'point';
  const isInkToolActive =
    (activeTool === 'pen' ||
      activeTool === 'highlighter' ||
      (activeTool === 'eraser' && isInkEraserMode)) &&
    !spacePanActive;

  const [redrawEpoch, setRedrawEpoch] = useState(0);

  useEffect(() => {
    const onVisible = (event: Event) => {
      const detail = (event as CustomEvent<{ panelId?: string }>).detail;
      if (!detail?.panelId || detail.panelId === panelId) {
        setRedrawEpoch((n) => n + 1);
      }
    };
    window.addEventListener('graphbook:panel-visible', onVisible);
    return () => window.removeEventListener('graphbook:panel-visible', onVisible);
  }, [panelId]);

  // Layer 3: Committed Ink Canvas (sharpened by devicePixelRatio without entering mm math)
  useEffect(() => {
    const canvas = committedCanvasRef.current;
    if (!canvas || cssWidth <= 0 || cssHeight <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const backingW = Math.max(1, Math.round(cssWidth * dpr));
    const backingH = Math.max(1, Math.round(cssHeight * dpr));
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, backingW, backingH);

    const strokesToDraw = erasePreviewStrokes ?? committedStrokes;
    if (strokesToDraw.length === 0) return;

    const sheetTL = mmToScreen({ xMm: 0, yMm: 0 }, view);
    const sheetBR = mmToScreen({ xMm: pageWidthMm, yMm: pageHeightMm }, view);
    const clipX = sheetTL.xPx * dpr;
    const clipY = sheetTL.yPx * dpr;
    const clipW = Math.max(0, (sheetBR.xPx - sheetTL.xPx) * dpr);
    const clipH = Math.max(0, (sheetBR.yPx - sheetTL.yPx) * dpr);

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, clipY, clipW, clipH);
    ctx.clip();

    const scaleDev = view.pxPerMm * view.zoom * dpr;
    ctx.setTransform(scaleDev, 0, 0, scaleDev, view.panX * dpr, view.panY * dpr);

    // Render translucent highlighters underneath pen ink
    for (const stroke of strokesToDraw) {
      if (stroke.tool !== 'highlighter') continue;
      const outlineMm = getCachedStrokeOutlineMm(stroke);
      renderStrokeOutlineToCtx(ctx, outlineMm, stroke.color, stroke.opacity);
    }
    for (const stroke of strokesToDraw) {
      if (stroke.tool === 'highlighter') continue;
      const outlineMm = getCachedStrokeOutlineMm(stroke);
      renderStrokeOutlineToCtx(ctx, outlineMm, stroke.color, stroke.opacity);
    }

    ctx.restore();
  }, [
    committedStrokes,
    cssHeight,
    cssWidth,
    erasePreviewStrokes,
    pageHeightMm,
    pageWidthMm,
    view,
    redrawEpoch,
  ]);

  // Layer 4: Live Stroke Preview & Tool Cursor Canvas
  useEffect(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas || cssWidth <= 0 || cssHeight <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const backingW = Math.max(1, Math.round(cssWidth * dpr));
    const backingH = Math.max(1, Math.round(cssHeight * dpr));
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, backingW, backingH);

    const gesture = activeGestureRef.current;
    const scaleDev = view.pxPerMm * view.zoom * dpr;

    if (gesture?.mode === 'draw' && gesture.points.length > 0) {
      const sheetTL = mmToScreen({ xMm: 0, yMm: 0 }, view);
      const sheetBR = mmToScreen({ xMm: pageWidthMm, yMm: pageHeightMm }, view);
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        sheetTL.xPx * dpr,
        sheetTL.yPx * dpr,
        Math.max(0, (sheetBR.xPx - sheetTL.xPx) * dpr),
        Math.max(0, (sheetBR.yPx - sheetTL.yPx) * dpr),
      );
      ctx.clip();

      ctx.setTransform(scaleDev, 0, 0, scaleDev, view.panX * dpr, view.panY * dpr);
      const liveOutlineMm = getStrokeOutlineMm(
        {
          tool: gesture.tool,
          penStyle: gesture.penStyle,
          widthMm: gesture.widthMm,
          hasHardwarePressure: gesture.hasHardwarePressure,
          points: gesture.points,
        },
        false,
      );
      renderStrokeOutlineToCtx(ctx, liveOutlineMm, gesture.color, gesture.opacity);
      ctx.restore();
    }

    // Tool cursor ring in screen pixels centred at mm position
    if (isInkToolActive && cursorMm) {
      const screenPt = mmToScreen(cursorMm, view);
      const cx = screenPt.xPx * dpr;
      const cy = screenPt.yPx * dpr;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      if (activeTool === 'eraser') {
        const radiusDev = Math.max(5 * dpr, inkSettings.eraserRadiusMm * scaleDev);
        ctx.beginPath();
        ctx.arc(cx, cy, radiusDev, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(217, 83, 79, 0.12)';
        ctx.fill();
        ctx.lineWidth = Math.max(1.25, 1.4 * dpr);
        if (inkSettings.eraserMode === 'stroke') {
          ctx.setLineDash([4 * dpr, 3 * dpr]);
        }
        ctx.strokeStyle = '#B42318';
        ctx.stroke();
      } else {
        const widthMm =
          activeTool === 'highlighter'
            ? inkSettings.highlighterWidthMm
            : inkSettings.penWidthMm;
        const color =
          activeTool === 'highlighter'
            ? inkSettings.highlighterColor
            : inkSettings.penColor;
        const rDev = Math.max(2.5 * dpr, (widthMm * scaleDev) / 2);
        ctx.beginPath();
        ctx.arc(cx, cy, rDev, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.globalAlpha = activeTool === 'highlighter' ? 0.38 : 0.85;
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = Math.max(1, dpr);
        ctx.strokeStyle = palette.paperBg;
        ctx.stroke();
      }

      ctx.restore();
    }
  }, [
    activeTool,
    cssHeight,
    cssWidth,
    cursorMm,
    inkSettings.eraserMode,
    inkSettings.eraserRadiusMm,
    inkSettings.highlighterColor,
    inkSettings.highlighterWidthMm,
    inkSettings.penColor,
    inkSettings.penWidthMm,
    isInkToolActive,
    liveRenderTick,
    pageHeightMm,
    pageWidthMm,
    palette.paperBg,
    view,
  ]);

  const toClampedPaperMm = (clientX: number, clientY: number) => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const rawMm = screenToMm({ xPx: clientX - rect.left, yPx: clientY - rect.top }, view);
    return {
      rawMm,
      clampedMm: {
        xMm: Math.max(0, Math.min(pageWidthMm, rawMm.xMm)),
        yMm: Math.max(0, Math.min(pageHeightMm, rawMm.yMm)),
      },
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setActivePageKind(panelId);
    if (!isInkToolActive) return;

    // Ignore secondary buttons / stylus barrel button / alt-pan
    if (e.button !== 0 || (e.buttons & 2) !== 0) return;
    if (e.altKey) return;

    // Let 2nd finger multi-touch bubble to PaperViewport for pinch zoom
    if (e.pointerType === 'touch' && !e.isPrimary) {
      return;
    }

    // Palm rejection / Stylus-only filtering: if touch is rejected, DO NOT capture or stopPropagation,
    // so the event bubbles naturally to PaperViewport to pan/scroll!
    if (!shouldAcceptInkPointer(e.pointerType, inkSettings)) {
      return;
    }

    const pos = toClampedPaperMm(e.clientX, e.clientY);
    if (!pos || !isInsidePaperMargin(pos.rawMm, pageWidthMm, pageHeightMm, 3)) {
      return;
    }

    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setCursorMm(pos.clampedMm);

    if (activeTool === 'eraser') {
      const inkEraserMode: 'stroke' | 'point' =
        inkSettings.eraserMode === 'point' ? 'point' : 'stroke';
      const startPt = {
        xMm: Number(pos.clampedMm.xMm.toFixed(4)),
        yMm: Number(pos.clampedMm.yMm.toFixed(4)),
      };
      const firstPass = applyEraserToStrokesMm(
        committedStrokes,
        [startPt],
        inkEraserMode,
        inkSettings.eraserRadiusMm,
        makeStrokeId,
      );

      activeGestureRef.current = {
        mode: 'erase',
        pointerId: e.pointerId,
        eraserMode: inkEraserMode,
        eraserRadiusMm: inkSettings.eraserRadiusMm,
        pathMm: [startPt],
        workingStrokes: firstPass.nextStrokes,
        changed: firstPass.changed,
      };
      markCanvasGestureStart();
      if (firstPass.changed) {
        setErasePreviewStrokes(firstPass.nextStrokes);
      }
      setLiveRenderTick((t) => t + 1);
      return;
    }

    const rawSnapped =
      activeTool === 'pen' || activeTool === 'highlighter'
        ? snapPointToRulerEdgeMm(pos.clampedMm, rulerInstrument, 4.5).pointMm
        : pos.clampedMm;

    const tool: 'pen' | 'highlighter' =
      activeTool === 'highlighter' ? 'highlighter' : 'pen';
    const hasHardwarePressure = e.pointerType === 'pen';
    const firstPoint: InkStrokePoint = {
      xMm: Number(rawSnapped.xMm.toFixed(4)),
      yMm: Number(rawSnapped.yMm.toFixed(4)),
      pressure: clampPressure(e.pressure),
      tiltX: typeof e.tiltX === 'number' && e.tiltX !== 0 ? e.tiltX : undefined,
      tiltY: typeof e.tiltY === 'number' && e.tiltY !== 0 ? e.tiltY : undefined,
      t: 0,
    };

    activeGestureRef.current = {
      mode: 'draw',
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startTimeMs: e.timeStamp,
      tool,
      penStyle: inkSettings.penStyle,
      color: tool === 'highlighter' ? inkSettings.highlighterColor : inkSettings.penColor,
      opacity:
        tool === 'highlighter'
          ? 0.36
          : Math.max(0.15, Math.min(1, inkSettings.penOpacity ?? 1)),
      widthMm:
        tool === 'highlighter' ? inkSettings.highlighterWidthMm : inkSettings.penWidthMm,
      hasHardwarePressure,
      points: [firstPoint],
    };
    markCanvasGestureStart();
    setLiveRenderTick((t) => t + 1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isInkToolActive) return;

    const gesture = activeGestureRef.current;

    // Update cursor ring for accepted pointers when hovering
    if (shouldAcceptInkPointer(e.pointerType, inkSettings)) {
      const hoverPos = toClampedPaperMm(e.clientX, e.clientY);
      if (hoverPos && isInsidePaperMargin(hoverPos.rawMm, pageWidthMm, pageHeightMm, 4)) {
        setCursorMm(hoverPos.clampedMm);
      } else {
        setCursorMm(null);
      }
    }

    if (!gesture || gesture.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const nativeEvents =
      typeof e.nativeEvent.getCoalescedEvents === 'function'
        ? e.nativeEvent.getCoalescedEvents()
        : [e.nativeEvent];
    const eventsToProcess = nativeEvents.length > 0 ? nativeEvents : [e.nativeEvent];

    if (gesture.mode === 'erase') {
      let latestChanged = gesture.changed;
      let latestWorking = gesture.workingStrokes;
      const newSegmentPts: Array<{ xMm: number; yMm: number }> = [];

      for (const ev of eventsToProcess) {
        const pos = toClampedPaperMm(ev.clientX, ev.clientY);
        if (!pos) continue;
        const pt = {
          xMm: Number(pos.clampedMm.xMm.toFixed(4)),
          yMm: Number(pos.clampedMm.yMm.toFixed(4)),
        };
        const prev = gesture.pathMm[gesture.pathMm.length - 1];
        if (prev && Math.hypot(pt.xMm - prev.xMm, pt.yMm - prev.yMm) < 0.25) {
          continue;
        }
        gesture.pathMm.push(pt);
        newSegmentPts.push(pt);
      }

      if (newSegmentPts.length > 0) {
        const tailStart =
          gesture.pathMm.length > newSegmentPts.length
            ? [gesture.pathMm[gesture.pathMm.length - newSegmentPts.length - 1], ...newSegmentPts]
            : newSegmentPts;
        const stepPass = applyEraserToStrokesMm(
          latestWorking,
          tailStart,
          gesture.eraserMode,
          gesture.eraserRadiusMm,
          makeStrokeId,
        );
        if (stepPass.changed) {
          latestChanged = true;
          latestWorking = stepPass.nextStrokes;
        }
        gesture.changed = latestChanged;
        gesture.workingStrokes = latestWorking;
        if (latestChanged) {
          setErasePreviewStrokes(latestWorking);
        }
      }
      setLiveRenderTick((t) => t + 1);
      return;
    }

    // Draw mode: append coalesced mm points (snapping to visible ruler edge when nearby)
    for (const ev of eventsToProcess) {
      const pos = toClampedPaperMm(ev.clientX, ev.clientY);
      if (!pos) continue;
      const snapped = snapPointToRulerEdgeMm(pos.clampedMm, rulerInstrument, 4.5).pointMm;
      const xMm = Number(snapped.xMm.toFixed(4));
      const yMm = Number(snapped.yMm.toFixed(4));
      const prev = gesture.points[gesture.points.length - 1];
      if (prev && Math.hypot(xMm - prev.xMm, yMm - prev.yMm) < 0.15) {
        continue;
      }
      if (gesture.pointerType === 'pen' && ev.pressure > 0 && ev.pressure !== 0.5) {
        gesture.hasHardwarePressure = true;
      }
      gesture.points.push({
        xMm,
        yMm,
        pressure: clampPressure(ev.pressure),
        tiltX: typeof ev.tiltX === 'number' && ev.tiltX !== 0 ? ev.tiltX : undefined,
        tiltY: typeof ev.tiltY === 'number' && ev.tiltY !== 0 ? ev.tiltY : undefined,
        t: Math.max(0, Math.round(ev.timeStamp - gesture.startTimeMs)),
      });
    }
    setLiveRenderTick((t) => t + 1);
  };

  const finishGesture = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const gesture = activeGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    e.stopPropagation();

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    activeGestureRef.current = null;
    markCanvasGestureEnd();

    if (gesture.mode === 'erase') {
      const finalStrokes = gesture.workingStrokes;
      const didChange = gesture.changed;
      setErasePreviewStrokes(null);
      if (!cancelled && didChange) {
        replacePageInkStrokes(
          pageId,
          gesture.eraserMode === 'stroke' ? 'Erase handwriting stroke' : 'Erase handwriting',
          finalStrokes,
        );
      }
      setLiveRenderTick((t) => t + 1);
      return;
    }

    if (!cancelled && gesture.points.length > 0) {
      const strokeObj: InkStrokeObject = {
        id: makeStrokeId(),
        kind: 'stroke',
        zIndex: objects.length + 1,
        createdAt: new Date().toISOString(),
        tool: gesture.tool,
        penStyle: gesture.penStyle,
        color: gesture.color,
        opacity: gesture.opacity,
        widthMm: gesture.widthMm,
        hasHardwarePressure: gesture.hasHardwarePressure,
        points: gesture.points,
      };
      addInkStroke(pageId, strokeObj);
    }
    setLiveRenderTick((t) => t + 1);
  };

  const handlePointerLeave = () => {
    setCursorMm(null);
  };

  return (
    <>
      {/* Layer 3: Committed Ink Canvas */}
      <canvas
        ref={committedCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 block h-full w-full"
        style={{
          width: `${cssWidth}px`,
          height: `${cssHeight}px`,
        }}
      />

      {/* Layer 4: Live Stroke & Cursor Interaction Canvas */}
      <canvas
        ref={liveCanvasRef}
        aria-label={
          isInkToolActive
            ? `${activeTool === 'highlighter' ? 'Highlighter' : activeTool === 'eraser' ? 'Eraser' : 'Pen'} writing layer`
            : undefined
        }
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishGesture(e, false)}
        onPointerCancel={(e) => finishGesture(e, true)}
        onPointerLeave={handlePointerLeave}
        className={`absolute inset-0 z-10 block h-full w-full ${
          isInkToolActive
            ? activeTool === 'eraser' && cursorMm !== null
              ? 'pointer-events-auto cursor-none touch-none'
              : 'pointer-events-auto cursor-crosshair touch-none'
            : 'pointer-events-none'
        }`}
        style={{
          width: `${cssWidth}px`,
          height: `${cssHeight}px`,
        }}
      />
    </>
  );
}
