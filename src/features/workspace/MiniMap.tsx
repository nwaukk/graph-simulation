import { useRef } from 'react';
import { screenToMm } from '../../core/coordinates';
import { resolveActiveGraphPage, resolveActiveRuledPage } from '../../core/notebooks';
import type { ThemePalette } from '../../core/themes';
import { A4_HEIGHT_MM, A4_WIDTH_MM } from '../../core/types';
import { useAppStore, type PanelId } from '../../state/useAppStore';

interface MiniMapProps {
  panelId: PanelId;
  palette: ThemePalette;
}

const MINIMAP_MAX_DIM_PX = 104;

export function MiniMap({ panelId, palette }: MiniMapProps) {
  const view = useAppStore((s) => s.views[panelId]);
  const fitZoom = useAppStore((s) => s.fitZooms[panelId]);
  const size = useAppStore((s) => s.panelSizesPx[panelId]);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const setPanelView = useAppStore((s) => s.setPanelView);

  const draggingRef = useRef(false);

  const graphPage = resolveActiveGraphPage(notebook, activeGraphPageId);
  const ruledPage = resolveActiveRuledPage(notebook, activeRuledPageId);

  const pageWidthMm =
    panelId === 'graph' && graphPage && graphPage.kind === 'graph'
      ? graphPage.config.pageWidthMm
      : panelId === 'writing' && ruledPage && ruledPage.kind === 'ruled'
        ? ruledPage.config.pageWidthMm ?? A4_WIDTH_MM
        : A4_WIDTH_MM;

  const pageHeightMm =
    panelId === 'graph' && graphPage && graphPage.kind === 'graph'
      ? graphPage.config.pageHeightMm
      : panelId === 'writing' && ruledPage && ruledPage.kind === 'ruled'
        ? ruledPage.config.pageHeightMm ?? A4_HEIGHT_MM
        : A4_HEIGHT_MM;

  const isLargeCanvas =
    panelId === 'graph' &&
    graphPage &&
    graphPage.kind === 'graph' &&
    graphPage.config.paperPreset === 'large-canvas';

  // For Writing, show mini-map only when the page is wider than the panel.
  // For Graph, keep existing logic (zoomed in beyond fit OR large scrolling canvas).
  if (size.width <= 0 || size.height <= 0) {
    return null;
  }
  if (panelId === 'writing') {
    const pageScreenW = pageWidthMm * view.pxPerMm * view.zoom;
    if (pageScreenW <= size.width + 0.5) {
      return null;
    }
  } else if (!isLargeCanvas && view.zoom <= fitZoom * 1.05) {
    return null;
  }

  const mmToMini =
    pageWidthMm >= pageHeightMm
      ? MINIMAP_MAX_DIM_PX / pageWidthMm
      : MINIMAP_MAX_DIM_PX / pageHeightMm;

  const miniW = Math.round(pageWidthMm * mmToMini);
  const miniH = Math.round(pageHeightMm * mmToMini);

  const topLeftMm = screenToMm({ xPx: 0, yPx: 0 }, view);
  const bottomRightMm = screenToMm({ xPx: size.width, yPx: size.height }, view);

  const vpLeft = topLeftMm.xMm * mmToMini;
  const vpTop = topLeftMm.yMm * mmToMini;
  const vpWidth = (bottomRightMm.xMm - topLeftMm.xMm) * mmToMini;
  const vpHeight = (bottomRightMm.yMm - topLeftMm.yMm) * mmToMini;

  const recenterAtMiniPoint = (clientX: number, clientY: number, rect: DOMRect) => {
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const targetMmX = localX / mmToMini;
    const targetMmY = localY / mmToMini;
    const scale = view.pxPerMm * view.zoom;

    setPanelView(panelId, {
      ...view,
      panX: size.width / 2 - targetMmX * scale,
      panY: size.height / 2 - targetMmY * scale,
    });
  };

  return (
    <div
      className="absolute bottom-4 right-4 z-20 select-none rounded border p-1 shadow-md"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
      }}
      aria-label="Page overview mini-map"
    >
      <div
        role="slider"
        tabIndex={0}
        aria-label="Pan viewport on page mini-map"
        aria-valuetext={`${Math.round(view.zoom * 100)}% zoom`}
        className="relative cursor-crosshair overflow-hidden border"
        style={{
          width: `${miniW}px`,
          height: `${miniH}px`,
          backgroundColor:
            panelId === 'graph'
              ? graphPage?.config.paperBg ?? palette.paperBg
              : ruledPage?.config.paperBg ?? palette.paperBg,
          borderColor: palette.borderColor,
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          recenterAtMiniPoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          e.stopPropagation();
          recenterAtMiniPoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        {panelId === 'graph' && graphPage && graphPage.kind === 'graph' ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute border"
            style={{
              left: `${graphPage.config.gridOffsetXmm * mmToMini}px`,
              top: `${graphPage.config.gridOffsetYmm * mmToMini}px`,
              width: `${graphPage.config.gridWidthMm * mmToMini}px`,
              height: `${graphPage.config.gridHeightMm * mmToMini}px`,
              borderColor: palette.majorGrid,
              backgroundColor: `${palette.minorGrid}33`,
            }}
          />
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 border-l"
            style={{
              left: `${(ruledPage ? ruledPage.config.marginXmm : 28) * mmToMini}px`,
              borderColor: ruledPage?.config.marginColor ?? palette.marginLine,
            }}
          />
        )}

        {/* Current viewport indicator */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute border-2"
          style={{
            left: `${vpLeft}px`,
            top: `${vpTop}px`,
            width: `${Math.max(8, vpWidth)}px`,
            height: `${Math.max(8, vpHeight)}px`,
            borderColor: palette.accent,
            backgroundColor: `${palette.accent}1F`,
          }}
        />
      </div>
    </div>
  );
}
