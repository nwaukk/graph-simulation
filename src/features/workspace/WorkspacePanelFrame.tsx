import { EyeOff, Maximize2, Minimize2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { ThemePalette } from '../../core/themes';
import { useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import { useAppStore, type PanelId } from '../../state/useAppStore';
import { PaperViewport } from './PaperViewport';

interface WorkspacePanelFrameProps {
  panelId: PanelId;
  title: string;
  palette: ThemePalette;
  canHide: boolean;
  isSoleVisible: boolean;
  onHide: () => void;
  onRestoreBoth: () => void;
  children: ReactNode;
}

export function WorkspacePanelFrame({
  panelId,
  title,
  palette,
  canHide,
  isSoleVisible,
  onHide,
  onRestoreBoth,
  children,
}: WorkspacePanelFrameProps) {
  const view = useAppStore((s) => s.views[panelId]);
  const fitPanelPage = useAppStore((s) => s.fitPanelPage);
  const fitGraphGrid = useAppStore((s) => s.fitGraphGrid);
  const setActivePageKind = useAppStore((s) => s.setActivePageKind);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const openContextMenu = useAppStore((s) => s.openContextMenu);

  const isActive = activePageKind === panelId;
  const zoomPercent = Math.round(view.zoom * 100);

  const headerContextTrigger = useContextMenuTrigger({
    onOpen: ({ clientX, clientY }) => {
      openContextMenu(
        {
          area: 'panel-header',
          panelId,
          panelTitle: title,
        },
        clientX,
        clientY,
      );
    },
  });

  return (
    <section
      aria-label={title}
      onPointerDown={() => setActivePageKind(panelId)}
      className="flex h-full w-full min-w-0 flex-col overflow-hidden"
      style={{ backgroundColor: palette.deskBg }}
    >
      {/* Quiet panel header */}
      <div
        {...headerContextTrigger}
        className="flex h-11 shrink-0 items-center justify-between gap-2 border-b px-2.5"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="truncate text-xs font-bold tracking-wide"
            style={{ color: isActive ? palette.accent : palette.textPrimary }}
          >
            {title}
          </span>
          <span
            aria-label={`${title} zoom`}
            className="text-xs tabular-nums"
            style={{ color: palette.textMuted }}
          >
            · {zoomPercent}%
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => fitPanelPage(panelId)}
            title={`Fit ${title.toLowerCase()} to panel (0)`}
            className="inline-flex min-h-[36px] items-center rounded px-2 text-xs font-bold whitespace-nowrap transition-colors hover:opacity-80"
            style={{ color: palette.textPrimary }}
          >
            Fit page
          </button>

          {panelId === 'graph' && (
            <button
              type="button"
              onClick={fitGraphGrid}
              title="Fit 180 × 260 mm graph grid"
              className="hidden sm:inline-flex min-h-[36px] items-center rounded px-2 text-xs font-bold whitespace-nowrap transition-colors hover:opacity-80"
              style={{ color: palette.textPrimary }}
            >
              Fit grid
            </button>
          )}

          {isSoleVisible ? (
            <button
              type="button"
              onClick={onRestoreBoth}
              title="Show both Graph and Writing pages"
              aria-label="Show split view"
              className="inline-flex min-h-[36px] min-w-[36px] items-center gap-1 rounded px-2 text-xs font-bold whitespace-nowrap transition-colors hover:opacity-80"
              style={{ color: palette.accent }}
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Split</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onHide}
              disabled={!canHide}
              title={`Hide ${title.toLowerCase()}`}
              aria-label={`Hide ${title.toLowerCase()}`}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded transition-colors hover:opacity-80 disabled:opacity-40"
              style={{ color: palette.textMuted }}
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Panel body with PaperViewport + ErrorBoundary */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <ErrorBoundary panelName={title}>
          <PaperViewport panelId={panelId} palette={palette}>
            {children}
          </PaperViewport>
        </ErrorBoundary>
      </div>
    </section>
  );
}

interface CollapsedPanelRestoreStripProps {
  title: string;
  palette: ThemePalette;
  onRestore: () => void;
}

export function CollapsedPanelRestoreStrip({
  title,
  palette,
  onRestore,
}: CollapsedPanelRestoreStripProps) {
  return (
    <div
      className="flex h-full w-10 shrink-0 flex-col items-center justify-center border-x py-2"
      style={{
        backgroundColor: palette.surfaceAltBg,
        borderColor: palette.borderColor,
      }}
    >
      <button
        type="button"
        onClick={onRestore}
        title={`Restore ${title}`}
        aria-label={`Restore ${title}`}
        className="flex min-h-[44px] min-w-[36px] flex-col items-center justify-center gap-2 rounded px-1 py-2 text-xs font-bold hover:opacity-80"
        style={{ color: palette.textPrimary }}
      >
        <Maximize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="[writing-mode:vertical-rl] rotate-180 whitespace-nowrap">
          {title}
        </span>
      </button>
    </div>
  );
}
