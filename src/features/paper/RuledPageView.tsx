import { useCallback, useEffect, useRef, useState } from 'react';
import { resolvePageContextTarget } from '../../core/contextMenu';
import { mmToScreen, screenToMm } from '../../core/coordinates';
import { resolveThemePalette } from '../../core/themes';
import { isCanvasGestureActive, useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  DEFAULT_RULED_BOTTOM_MARGIN_MM,
  type PageObject,
  type RuledPage,
  type ShapeObject,
} from '../../core/types';
import { useAppStore } from '../../state/useAppStore';
import { PageInkLayers } from '../ink/PageInkLayers';
import { VirtualInstrumentsOverlay } from '../instruments/VirtualInstrumentsOverlay';
import { PageShapesSvgLayer } from '../shapes/PageShapesSvgLayer';
import { PageWorkspaceOverlay } from '../shapes/PageWorkspaceOverlay';

interface RuledPageViewProps {
  page: RuledPage;
}

function snapCoordForWidth(coordDevPx: number, lineWidthDevPx: number): number {
  const rounded = Math.round(coordDevPx);
  return lineWidthDevPx % 2 === 1 ? rounded + 0.5 : rounded;
}

export function RuledPageView({ page }: RuledPageViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const view = useAppStore((s) => s.views.writing);
  const size = useAppStore((s) => s.panelSizesPx.writing);
  const appearance = useAppStore((s) => s.appearance);
  const activeTool = useAppStore((s) => s.activeTool);
  const spacePanActive = useAppStore((s) => s.spacePanActive);
  const updateRuledPageConfig = useAppStore((s) => s.updateRuledPageConfig);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const selectionMode = useAppStore((s) => s.selectionMode);
  const selectedObjectIds = useAppStore((s) => s.selectedObjectIds);
  const setSelectedObjectIds = useAppStore((s) => s.setSelectedObjectIds);
  const setActivePageKind = useAppStore((s) => s.setActivePageKind);
  const openContextMenu = useAppStore((s) => s.openContextMenu);
  const setLastPointerPageMm = useAppStore((s) => s.setLastPointerPageMm);

  const palette = resolveThemePalette(appearance);
  const { config } = page;
  const pageWidthMm = config.pageWidthMm ?? A4_WIDTH_MM;
  const pageHeightMm = config.pageHeightMm ?? A4_HEIGHT_MM;

  const [titleDraft, setTitleDraft] = useState(config.title);
  const [dateDraft, setDateDraft] = useState(config.date);
  const [previewObjects, setPreviewObjects] = useState<PageObject[] | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeObject | null>(null);
  const [highlightObjectId, setHighlightObjectId] = useState<string | null>(null);

  const titleBaselineRef = useRef(config.title);
  const dateBaselineRef = useRef(config.date);
  const titleTimerRef = useRef<number | null>(null);
  const dateTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setTitleDraft(config.title);
    titleBaselineRef.current = config.title;
  }, [config.title]);

  useEffect(() => {
    setDateDraft(config.date);
    dateBaselineRef.current = config.date;
  }, [config.date]);

  const commitTitle = useCallback(
    (nextTitle: string) => {
      if (titleTimerRef.current !== null) {
        window.clearTimeout(titleTimerRef.current);
        titleTimerRef.current = null;
      }
      if (nextTitle !== titleBaselineRef.current) {
        updateRuledPageConfig(page.id, 'Edit page title', { title: nextTitle });
        titleBaselineRef.current = nextTitle;
      }
    },
    [page.id, updateRuledPageConfig],
  );

  const commitDate = useCallback(
    (nextDate: string) => {
      if (dateTimerRef.current !== null) {
        window.clearTimeout(dateTimerRef.current);
        dateTimerRef.current = null;
      }
      if (nextDate !== dateBaselineRef.current) {
        updateRuledPageConfig(page.id, 'Edit page date', { date: nextDate });
        dateBaselineRef.current = nextDate;
      }
    },
    [page.id, updateRuledPageConfig],
  );

  useEffect(() => {
    return () => {
      if (titleTimerRef.current !== null) {
        window.clearTimeout(titleTimerRef.current);
      }
      if (dateTimerRef.current !== null) {
        window.clearTimeout(dateTimerRef.current);
      }
    };
  }, []);

  const [redrawEpoch, setRedrawEpoch] = useState(0);

  useEffect(() => {
    const onVisible = (event: Event) => {
      const detail = (event as CustomEvent<{ panelId?: string }>).detail;
      if (!detail?.panelId || detail.panelId === 'writing') {
        setRedrawEpoch((n) => n + 1);
      }
    };
    window.addEventListener('graphbook:panel-visible', onVisible);
    return () => window.removeEventListener('graphbook:panel-visible', onVisible);
  }, []);

  const cssWidth = Math.max(1, size.width);
  const cssHeight = Math.max(1, size.height);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width <= 0 || size.height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const backingWidth = Math.max(1, Math.round(cssWidth * dpr));
    const backingHeight = Math.max(1, Math.round(cssHeight * dpr));

    if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
      canvas.width = backingWidth;
      canvas.height = backingHeight;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, backingWidth, backingHeight);

    // Desk backdrop
    ctx.fillStyle = palette.deskBg;
    ctx.fillRect(0, 0, backingWidth, backingHeight);

    const pageTopLeft = mmToScreen({ xMm: 0, yMm: 0 }, view);
    const pageBottomRight = mmToScreen({ xMm: pageWidthMm, yMm: pageHeightMm }, view);
    const pLeft = Math.round(pageTopLeft.xPx * dpr);
    const pTop = Math.round(pageTopLeft.yPx * dpr);
    const pW = Math.round((pageBottomRight.xPx - pageTopLeft.xPx) * dpr);
    const pH = Math.round((pageBottomRight.yPx - pageTopLeft.yPx) * dpr);

    // Paper sheet shadow & fill
    ctx.save();
    ctx.shadowColor = 'rgba(27, 42, 74, 0.16)';
    ctx.shadowBlur = 14 * dpr;
    ctx.shadowOffsetY = 4 * dpr;
    ctx.fillStyle = config.paperBg ?? palette.paperBg;
    ctx.fillRect(pLeft, pTop, pW, pH);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = palette.borderColor;
    ctx.lineWidth = Math.max(1, Math.round(dpr));
    ctx.strokeRect(pLeft + 0.5, pTop + 0.5, Math.max(1, pW - 1), Math.max(1, pH - 1));
    ctx.restore();

    // Clip ruling lines to sheet bounds
    ctx.save();
    ctx.beginPath();
    ctx.rect(pLeft, pTop, pW, pH);
    ctx.clip();

    const scaleToDevPx = view.pxPerMm * view.zoom * dpr;

    // Horizontal ruled lines
    const ruleLineW = Math.max(1, Math.round(0.24 * scaleToDevPx));
    const maxYmm = pageHeightMm - DEFAULT_RULED_BOTTOM_MARGIN_MM;
    const spacing = Math.max(4, config.lineSpacingMm);

    ctx.save();
    ctx.strokeStyle = config.lineColor ?? palette.ruledLine;
    ctx.lineWidth = ruleLineW;
    ctx.beginPath();

    for (let yMm = config.topHeaderMm; yMm <= maxYmm + 0.001; yMm += spacing) {
      const py = mmToScreen({ xMm: 0, yMm }, view).yPx * dpr;
      const y = snapCoordForWidth(py, ruleLineW);
      ctx.moveTo(pLeft, y);
      ctx.lineTo(pLeft + pW, y);
    }

    ctx.stroke();
    ctx.restore();

    // Vertical left margin line
    if (config.showMargin) {
      const marginLineW = Math.max(1, Math.round(0.32 * scaleToDevPx));
      const px = mmToScreen({ xMm: config.marginXmm, yMm: 0 }, view).xPx * dpr;
      const x = snapCoordForWidth(px, marginLineW);

      ctx.save();
      ctx.strokeStyle = config.marginColor ?? palette.marginLine;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = marginLineW;
      ctx.beginPath();
      ctx.moveTo(x, pTop);
      ctx.lineTo(x, pTop + pH);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }, [
    config.lineColor,
    config.lineSpacingMm,
    config.marginColor,
    config.marginXmm,
    config.paperBg,
    config.showMargin,
    config.topHeaderMm,
    cssHeight,
    cssWidth,
    pageHeightMm,
    pageWidthMm,
    palette,
    size.height,
    size.width,
    view,
    redrawEpoch,
  ]);

  const mmScale = view.pxPerMm * view.zoom;
  const headerStartMmX = config.showMargin ? config.marginXmm + 4 : 16;
  const headerTopMmY = config.topHeaderMm - 15;
  const headerPos = mmToScreen({ xMm: headerStartMmX, yMm: headerTopMmY }, view);
  const headerWidthPx = Math.max(80, (pageWidthMm - 14 - headerStartMmX) * mmScale);
  const titleFontSizePx = Math.max(11, Math.min(26, 4.6 * mmScale));
  const dateFontSizePx = Math.max(10, Math.min(22, 3.8 * mmScale));
  const disableTextInteraction = activeTool !== 'interact' || spacePanActive;

  const clientToClampedPageMm = (clientX: number, clientY: number) => {
    const rect = rootRef.current?.getBoundingClientRect();
    const xPx = rect ? clientX - rect.left : cssWidth * 0.5;
    const yPx = rect ? clientY - rect.top : cssHeight * 0.5;
    const raw = screenToMm({ xPx, yPx }, view);
    return {
      xMm: Math.max(0, Math.min(pageWidthMm, raw.xMm)),
      yMm: Math.max(0, Math.min(pageHeightMm, raw.yMm)),
    };
  };

  const contextTrigger = useContextMenuTrigger({
    isDrawingActive: () => isCanvasGestureActive(),
    onOpen: ({ clientX, clientY }) => {
      const pageMm = clientToClampedPageMm(clientX, clientY);
      setLastPointerPageMm('writing', { pageId: page.id, ...pageMm });
      const toleranceMm = Math.max(3, 5 / Math.max(0.4, view.zoom));
      const resolved = resolvePageContextTarget({
        page,
        pageMm,
        selectedObjectIds,
        toleranceMm,
      });
      if (resolved.nextSelectedObjectIds !== undefined) {
        setSelectedObjectIds(resolved.nextSelectedObjectIds);
      }
      setActivePageKind('writing');
      openContextMenu(resolved.target, clientX, clientY);
    },
  });

  return (
    <div
      ref={rootRef}
      {...contextTrigger}
      className="relative h-full w-full overflow-hidden"
      aria-label={`Ruled page ${page.pageNumber}`}
      onPointerMove={(e) => {
        setLastPointerPageMm('writing', {
          pageId: page.id,
          ...clientToClampedPageMm(e.clientX, e.clientY),
        });
      }}
      onPointerDown={(e) => {
        if (activeTool === 'interact' && selectionMode === 'click' && !spacePanActive && e.button === 0) {
          clearSelection();
        }
      }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{
          width: `${cssWidth}px`,
          height: `${cssHeight}px`,
        }}
      />

      {size.width > 0 && (
        <div
          className={`absolute z-20 flex items-baseline justify-between gap-3 ${
            disableTextInteraction ? 'pointer-events-none' : ''
          }`}
          style={{
            left: `${headerPos.xPx}px`,
            top: `${headerPos.yPx}px`,
            width: `${headerWidthPx}px`,
          }}
        >
          <input
            type="text"
            value={titleDraft}
            aria-label="Ruled page title"
            placeholder="Title or topic..."
            onChange={(e) => {
              const val = e.target.value;
              setTitleDraft(val);
              if (titleTimerRef.current !== null) {
                window.clearTimeout(titleTimerRef.current);
              }
              titleTimerRef.current = window.setTimeout(() => {
                commitTitle(val);
              }, 200);
            }}
            onBlur={() => commitTitle(titleDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitTitle(titleDraft);
                e.currentTarget.blur();
              }
            }}
            className="min-w-0 flex-1 border-b border-transparent bg-transparent py-0.5 font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-accent)]"
            style={{
              color: palette.inkColor,
              fontSize: `${titleFontSizePx}px`,
              lineHeight: 1.25,
            }}
          />

          <input
            type="text"
            value={dateDraft}
            aria-label="Ruled page date"
            placeholder="Date"
            onChange={(e) => {
              const val = e.target.value;
              setDateDraft(val);
              if (dateTimerRef.current !== null) {
                window.clearTimeout(dateTimerRef.current);
              }
              dateTimerRef.current = window.setTimeout(() => {
                commitDate(val);
              }, 200);
            }}
            onBlur={() => commitDate(dateDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDate(dateDraft);
                e.currentTarget.blur();
              }
            }}
            className="w-[26%] max-w-[160px] border-b border-transparent bg-transparent py-0.5 text-right tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-accent)]"
            style={{
              color: palette.inkColor,
              fontSize: `${dateFontSizePx}px`,
              lineHeight: 1.25,
            }}
          />
        </div>
      )}

      {/* Layer 2: Shapes & Text Boxes SVG */}
      {size.width > 0 && size.height > 0 && (
        <PageShapesSvgLayer
          pageId={page.id}
          panelId="writing"
          pageWidthMm={pageWidthMm}
          pageHeightMm={pageHeightMm}
          objects={previewObjects ?? page.objects}
          draftShape={draftShape}
          highlightObjectId={highlightObjectId}
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
        />
      )}

      {/* Layer 3 & 4: Committed Ink & Live Handwriting/Eraser Layer */}
      {size.width > 0 && size.height > 0 && (
        <PageInkLayers
          pageId={page.id}
          panelId="writing"
          pageWidthMm={pageWidthMm}
          pageHeightMm={pageHeightMm}
          objects={page.objects}
          previewObjects={previewObjects}
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
        />
      )}

      {/* Layer 5: Selection, Shape/Text/Maths Creation & Object/Marquee Eraser Overlay */}
      {size.width > 0 && size.height > 0 && (
        <PageWorkspaceOverlay
          pageId={page.id}
          panelId="writing"
          pageWidthMm={pageWidthMm}
          pageHeightMm={pageHeightMm}
          objects={page.objects}
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
          onPreviewObjectsChange={setPreviewObjects}
          onDraftShapeChange={setDraftShape}
          onHighlightObjectChange={setHighlightObjectId}
        />
      )}

      {/* Layer 6: Movable Virtual Geometry Instruments (Ruler, Protractor, Compass) */}
      {size.width > 0 && size.height > 0 && (
        <VirtualInstrumentsOverlay
          pageId={page.id}
          panelId="writing"
          cssWidth={cssWidth}
          cssHeight={cssHeight}
          palette={palette}
        />
      )}
    </div>
  );
}
