import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clampZoom, screenToMm, zoomViewAtScreenPoint } from '../../core/coordinates';
import { resolveActiveGraphPage, resolveActiveRuledPage } from '../../core/notebooks';
import type { ThemePalette } from '../../core/themes';
import { A4_HEIGHT_MM, A4_WIDTH_MM } from '../../core/types';
import { usePrefersReducedMotion } from '../../core/useReducedMotion';
import { useAppStore, type PanelId } from '../../state/useAppStore';
import { MiniMap } from './MiniMap';

interface PaperViewportProps {
  panelId: PanelId;
  palette: ThemePalette;
  children: ReactNode;
}

export function PaperViewport({ panelId, palette, children }: PaperViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeTool = useAppStore((s) => s.activeTool);
  const spacePanActive = useAppStore((s) => s.spacePanActive);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const teachingPointerEnabled = useAppStore((s) => s.teaching.teachingPointerEnabled);
  const reducedMotion = usePrefersReducedMotion();
  const view = useAppStore((s) => s.views[panelId]);
  const size = useAppStore((s) => s.panelSizesPx[panelId]);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const registerPanelViewportSize = useAppStore((s) => s.registerPanelViewportSize);
  const setActivePageKind = useAppStore((s) => s.setActivePageKind);
  const panPanelBy = useAppStore((s) => s.panPanelBy);
  const setPanelView = useAppStore((s) => s.setPanelView);
  const zoomPanelAtPoint = useAppStore((s) => s.zoomPanelAtPoint);
  const fitWritingWidth = useAppStore((s) => s.fitWritingWidth);
  const setWritingFitMode = useAppStore((s) => s.setWritingFitMode);

  const [isDraggingPan, setIsDraggingPan] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [laserTrail, setLaserTrail] = useState<Array<{ x: number; y: number; ts: number }>>([]);
  const [laserPulse, setLaserPulse] = useState(false);

  const pointerLaserActive = teachingPointerEnabled || activeTool === 'pointer';

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const singlePanRef = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null);
  const pinchRef = useRef<{ lastDist: number; lastMidX: number; lastMidY: number } | null>(null);
  const scrollDragRef = useRef<{
    axis: 'x' | 'y';
    pointerId: number;
    startClient: number;
    startPan: number;
    trackRatio: number;
  } | null>(null);

  useEffect(() => {
    if (!pointerLaserActive) {
      setLaserPos(null);
      setLaserTrail([]);
      setLaserPulse(false);
    }
  }, [pointerLaserActive]);

  useEffect(() => {
    if (!pointerLaserActive || reducedMotion || laserTrail.length === 0) return;
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 260;
      setLaserTrail((prev) => {
        const next = prev.filter((pt) => pt.ts >= cutoff);
        return next.length === prev.length ? prev : next;
      });
    }, 60);
    return () => window.clearInterval(timer);
  }, [laserTrail.length, pointerLaserActive, reducedMotion]);

  // Observe viewport dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let lastW = -1;
    let lastH = -1;
    const report = (force = false) => {
      const rect = el.getBoundingClientRect();
      if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) return;
      if (rect.width <= 0 || rect.height <= 0) return;
      if (!force && Math.abs(rect.width - lastW) < 0.01 && Math.abs(rect.height - lastH) < 0.01) {
        return;
      }
      lastW = rect.width;
      lastH = rect.height;
      registerPanelViewportSize(panelId, rect.width, rect.height);
    };

    const handleVisible = (event: Event) => {
      const detail = (event as CustomEvent<{ panelId?: string }>).detail;
      if (!detail?.panelId || detail.panelId === panelId) {
        report(true);
      }
    };

    report();
    let rafId: number | null = null;
    const observer = new ResizeObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        report(false);
      });
    });
    observer.observe(el);
    window.addEventListener('graphbook:panel-visible', handleVisible);
    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      observer.disconnect();
      window.removeEventListener('graphbook:panel-visible', handleVisible);
    };
  }, [panelId, registerPanelViewportSize]);

  // Attach non-passive wheel listener for smooth zoom-to-pointer and trackpad pan
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      setActivePageKind(panelId);

      const rect = el.getBoundingClientRect();
      const anchor = {
        xPx: e.clientX - rect.left,
        yPx: e.clientY - rect.top,
      };

      const state = useAppStore.getState();
      const currentView = state.views[panelId];

      // Shift + wheel or horizontal trackpad swipe pans
      if (!e.ctrlKey && !e.metaKey && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.15)) {
        const dx = e.shiftKey && e.deltaX === 0 ? -e.deltaY : -e.deltaX;
        const dy = e.shiftKey && e.deltaX === 0 ? 0 : -e.deltaY;
        panPanelBy(panelId, dx, dy);
        return;
      }

      // Mouse wheel & trackpad pinch zoom toward pointer
      const intensity = e.ctrlKey || e.metaKey ? 0.01 : 0.0018;
      const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
      const factor = Math.exp(-clampedDelta * intensity);
      const nextZoom = clampZoom(currentView.zoom * factor);
      zoomPanelAtPoint(panelId, nextZoom, anchor);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [panPanelBy, panelId, setActivePageKind, zoomPanelAtPoint]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setActivePageKind(panelId);
    if (e.button === 2 || e.button === 5 || (e.buttons & 2) !== 0) {
      return;
    }

    const target = e.target as HTMLElement;
    const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch pinch/pan when 2 pointers are active
    if (activePointersRef.current.size === 2) {
      singlePanRef.current = null;
      const pts = Array.from(activePointersRef.current.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      pinchRef.current = {
        lastDist: Math.max(1, Math.hypot(dx, dy)),
        lastMidX: (pts[0].x + pts[1].x) / 2,
        lastMidY: (pts[0].y + pts[1].y) / 2,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDraggingPan(true);
      return;
    }

    const isInkTool =
      activeTool === 'pen' || activeTool === 'highlighter' || activeTool === 'eraser';
    const stylusTouchPan =
      inkSettings.stylusOnly && e.pointerType === 'touch' && isInkTool;

    const shouldPan =
      activeTool === 'hand' ||
      spacePanActive ||
      stylusTouchPan ||
      e.button === 1 ||
      (e.button === 0 && !isInput && activeTool === 'interact' && e.altKey);

    if (shouldPan) {
      if (isInput) {
        e.preventDefault();
      }
      singlePanRef.current = {
        pointerId: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDraggingPan(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const panDx = midX - pinchRef.current.lastMidX;
      const panDy = midY - pinchRef.current.lastMidY;
      const ratio = dist / pinchRef.current.lastDist;

      const currentView = useAppStore.getState().views[panelId];
      const panned = {
        ...currentView,
        panX: currentView.panX + panDx,
        panY: currentView.panY + panDy,
      };
      const zoomed = zoomViewAtScreenPoint(panned, clampZoom(panned.zoom * ratio), {
        xPx: midX - rect.left,
        yPx: midY - rect.top,
      });

      if (panelId === 'writing') {
        setWritingFitMode('manual');
      }
      setPanelView(panelId, zoomed);
      pinchRef.current = { lastDist: dist, lastMidX: midX, lastMidY: midY };
      return;
    }

    if (singlePanRef.current && singlePanRef.current.pointerId === e.pointerId) {
      const dx = e.clientX - singlePanRef.current.lastX;
      const dy = e.clientY - singlePanRef.current.lastY;
      singlePanRef.current.lastX = e.clientX;
      singlePanRef.current.lastY = e.clientY;
      panPanelBy(panelId, dx, dy);
    }
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (singlePanRef.current && singlePanRef.current.pointerId === e.pointerId) {
      singlePanRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      setIsDraggingPan(false);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const updateLaserFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerLaserActive) return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setLaserPos({ x, y });
    if (!reducedMotion) {
      const now = Date.now();
      setLaserTrail((prev) => [...prev.slice(-6), { x, y, ts: now }]);
    }
  };

  const panCursor = pointerLaserActive && !isDraggingPan
    ? 'cursor-crosshair'
    : isDraggingPan
      ? 'cursor-grabbing'
      : activeTool === 'hand' || spacePanActive
        ? 'cursor-grab'
        : 'cursor-default';

  // Compute interactive scrollbars for large scrolling canvas (or zoomed-in large paper)
  const graphPage = resolveActiveGraphPage(notebook, activeGraphPageId);
  const ruledPage = resolveActiveRuledPage(notebook, activeRuledPageId);
  const pageWidthMm =
    panelId === 'graph' && graphPage?.kind === 'graph'
      ? graphPage.config.pageWidthMm
      : panelId === 'writing' && ruledPage?.kind === 'ruled'
        ? ruledPage.config.pageWidthMm ?? A4_WIDTH_MM
        : A4_WIDTH_MM;
  const pageHeightMm =
    panelId === 'graph' && graphPage?.kind === 'graph'
      ? graphPage.config.pageHeightMm
      : panelId === 'writing' && ruledPage?.kind === 'ruled'
        ? ruledPage.config.pageHeightMm ?? A4_HEIGHT_MM
        : A4_HEIGHT_MM;

  const isLargeCanvas =
    panelId === 'graph' &&
    graphPage?.kind === 'graph' &&
    graphPage.config.paperPreset === 'large-canvas';

  const scalePxPerMm = view.pxPerMm * view.zoom;
  const contentW = pageWidthMm * scalePxPerMm;
  const contentH = pageHeightMm * scalePxPerMm;
  const showHScroll =
    size.width > 40 &&
    (isLargeCanvas ||
      (panelId === 'writing'
        ? contentW > size.width + 0.5
        : contentW > size.width + 8));
  const showVScroll =
    size.height > 40 && (isLargeCanvas || contentH > size.height + 8);

  const trackW = Math.max(40, size.width - 20);
  const trackH = Math.max(40, size.height - 20);
  const hRange = Math.max(contentW, size.width);
  const vRange = Math.max(contentH, size.height);
  const hThumbW = Math.max(28, Math.min(trackW, (size.width / hRange) * trackW));
  const vThumbH = Math.max(28, Math.min(trackH, (size.height / vRange) * trackH));
  const hProgress =
    contentW > size.width
      ? Math.max(0, Math.min(1, -view.panX / (contentW - size.width)))
      : 0.5;
  const vProgress =
    contentH > size.height
      ? Math.max(0, Math.min(1, -view.panY / (contentH - size.height)))
      : 0.5;
  const hThumbLeft = hProgress * (trackW - hThumbW);
  const vThumbTop = vProgress * (trackH - vThumbH);

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onPointerDownCapture={(e) => {
        if (!pointerLaserActive || e.button !== 0 || (e.buttons & 2) !== 0) return;
        updateLaserFromEvent(e);
        if (!reducedMotion) {
          setLaserPulse(true);
          window.setTimeout(() => setLaserPulse(false), 180);
        }
      }}
      onPointerMoveCapture={updateLaserFromEvent}
      onPointerLeave={() => {
        setLaserPos(null);
        setLaserTrail([]);
      }}
      onDoubleClick={(e) => {
        if (panelId !== 'writing') return;
        const target = e.target as HTMLElement | null;
        if (
          target?.closest(
            'input, textarea, select, button, [contenteditable="true"], [role="slider"]',
          )
        ) {
          return;
        }
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const currentView = useAppStore.getState().views.writing;
        const mm = screenToMm(
          { xPx: e.clientX - rect.left, yPx: e.clientY - rect.top },
          currentView,
        );
        const insidePage =
          mm.xMm >= 0 &&
          mm.xMm <= pageWidthMm &&
          mm.yMm >= 0 &&
          mm.yMm <= pageHeightMm;
        if (!insidePage) {
          fitWritingWidth({ preserveScroll: false });
        }
      }}
      className={`relative h-full w-full overflow-hidden touch-none select-none ${panCursor}`}
      style={{ backgroundColor: palette.deskBg }}
    >
      {children}

      {/* Teaching Pointer Laser Overlay (works across both Graph and Writing pages) */}
      {pointerLaserActive && laserPos && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
        >
          {!reducedMotion &&
            laserTrail.map((pt, idx) => {
              const frac = (idx + 1) / (laserTrail.length + 1);
              const sz = 6 + frac * 6;
              return (
                <div
                  key={`${pt.ts}-${idx}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    left: `${pt.x}px`,
                    top: `${pt.y}px`,
                    width: `${sz}px`,
                    height: `${sz}px`,
                    backgroundColor: '#E11D48',
                    opacity: frac * 0.28,
                  }}
                />
              );
            })}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
            style={{
              left: `${laserPos.x}px`,
              top: `${laserPos.y}px`,
              width: laserPulse ? '34px' : '26px',
              height: laserPulse ? '34px' : '26px',
              borderColor: 'rgba(225, 29, 72, 0.5)',
              backgroundColor: 'rgba(225, 29, 72, 0.12)',
              transition: reducedMotion ? 'none' : 'width 120ms ease, height 120ms ease',
            }}
          />
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm"
            style={{
              left: `${laserPos.x}px`,
              top: `${laserPos.y}px`,
              width: '13px',
              height: '13px',
              backgroundColor: '#E11D48',
            }}
          />
        </div>
      )}

      {/* Horizontal scrollbar for large scrolling canvas / zoomed view */}
      {showHScroll && (
        <div
          aria-hidden="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-1 left-2 z-20 h-2.5 rounded-full"
          style={{
            width: `${trackW}px`,
            backgroundColor: `${palette.borderColor}66`,
          }}
        >
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              const scrollable = Math.max(1, contentW - size.width);
              const trackSpan = Math.max(1, trackW - hThumbW);
              scrollDragRef.current = {
                axis: 'x',
                pointerId: e.pointerId,
                startClient: e.clientX,
                startPan: view.panX,
                trackRatio: scrollable / trackSpan,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const sd = scrollDragRef.current;
              if (!sd || sd.axis !== 'x' || sd.pointerId !== e.pointerId) return;
              e.stopPropagation();
              const delta = e.clientX - sd.startClient;
              setPanelView(panelId, {
                ...view,
                panX: sd.startPan - delta * sd.trackRatio,
              });
            }}
            onPointerUp={(e) => {
              if (scrollDragRef.current?.pointerId === e.pointerId) {
                scrollDragRef.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }
            }}
            className="absolute top-0 h-2.5 cursor-pointer rounded-full"
            style={{
              left: `${hThumbLeft}px`,
              width: `${hThumbW}px`,
              backgroundColor: palette.textMuted,
              opacity: 0.72,
            }}
          />
        </div>
      )}

      {/* Vertical scrollbar for large scrolling canvas / zoomed view */}
      {showVScroll && (
        <div
          aria-hidden="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute right-1 top-2 z-20 w-2.5 rounded-full"
          style={{
            height: `${trackH}px`,
            backgroundColor: `${palette.borderColor}66`,
          }}
        >
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              const scrollable = Math.max(1, contentH - size.height);
              const trackSpan = Math.max(1, trackH - vThumbH);
              scrollDragRef.current = {
                axis: 'y',
                pointerId: e.pointerId,
                startClient: e.clientY,
                startPan: view.panY,
                trackRatio: scrollable / trackSpan,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const sd = scrollDragRef.current;
              if (!sd || sd.axis !== 'y' || sd.pointerId !== e.pointerId) return;
              e.stopPropagation();
              const delta = e.clientY - sd.startClient;
              setPanelView(panelId, {
                ...view,
                panY: sd.startPan - delta * sd.trackRatio,
              });
            }}
            onPointerUp={(e) => {
              if (scrollDragRef.current?.pointerId === e.pointerId) {
                scrollDragRef.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }
            }}
            className="absolute left-0 w-2.5 cursor-pointer rounded-full"
            style={{
              top: `${vThumbTop}px`,
              height: `${vThumbH}px`,
              backgroundColor: palette.textMuted,
              opacity: 0.72,
            }}
          />
        </div>
      )}

      <MiniMap panelId={panelId} palette={palette} />
    </div>
  );
}
