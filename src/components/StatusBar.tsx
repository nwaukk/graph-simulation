import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveThemePalette } from '../core/themes';
import {
  getPanelZoomPct,
  resolveActivePanel,
  resolveWritingFitMode,
} from '../core/workspace';
import { useAppStore } from '../state/useAppStore';

export function StatusBar() {
  const appearance = useAppStore((s) => s.appearance);
  const layout = useAppStore((s) => s.layout);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const views = useAppStore((s) => s.views);
  const zoomPanelByFactor = useAppStore((s) => s.zoomPanelByFactor);
  const fitPanelPage = useAppStore((s) => s.fitPanelPage);
  const fitWritingWidth = useAppStore((s) => s.fitWritingWidth);
  const fitGraphGrid = useAppStore((s) => s.fitGraphGrid);
  const setActiveGraphPage = useAppStore((s) => s.setActiveGraphPage);
  const setActiveRuledPage = useAppStore((s) => s.setActiveRuledPage);

  const referenceDoc = useAppStore((s) => s.referenceDoc);
  const setReferencePage = useAppStore((s) => s.setReferencePage);
  const setReferenceViewState = useAppStore((s) => s.setReferenceViewState);

  const palette = resolveThemePalette(appearance);
  const activePanelKind = resolveActivePanel(layout, activePageKind);

  const ruledPages = notebook.pages.filter((p) => p.kind === 'ruled');
  const graphPages = notebook.pages.filter((p) => p.kind === 'graph');
  const isRef = activePanelKind === 'reference';
  const isWriting = activePanelKind === 'writing';
  const writingFitMode = resolveWritingFitMode(layout);

  const activeList = isWriting ? ruledPages : graphPages;
  const activePageId = isWriting ? activeRuledPageId : activeGraphPageId;
  const currentIdx = isRef
    ? (referenceDoc ? referenceDoc.currentPage - 1 : -1)
    : activeList.findIndex((p) => p.id === activePageId);
  const totalPages = isRef ? (referenceDoc?.pageCount ?? 0) : activeList.length;

  const [pageInput, setPageInput] = useState(
    currentIdx >= 0 ? String(currentIdx + 1) : '1',
  );

  useEffect(() => {
    if (currentIdx >= 0) {
      setPageInput(String(currentIdx + 1));
    }
  }, [currentIdx, activePanelKind]);

  if (layout.focusMode) return null;

  const activePanel: 'graph' | 'writing' = isWriting ? 'writing' : 'graph';
  const zoomPct = getPanelZoomPct(activePanelKind, views, referenceDoc?.zoom ?? 1);

  const goToIndex = (zeroIdx: number) => {
    if (totalPages <= 0) return;
    const clamped = Math.max(0, Math.min(totalPages - 1, zeroIdx));
    if (isRef) {
      setReferencePage(clamped + 1);
      return;
    }
    const target = activeList[clamped];
    if (!target) return;
    if (target.kind === 'ruled') setActiveRuledPage(target.id);
    else setActiveGraphPage(target.id);
  };

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed) && totalPages > 0) {
      goToIndex(parsed - 1);
    } else if (currentIdx >= 0) {
      setPageInput(String(currentIdx + 1));
    }
  };

  const handleZoom = (factor: number) => {
    if (isRef) {
      const next = Math.max(0.25, Math.min(4, Number(((referenceDoc?.zoom ?? 1) * factor).toFixed(2))));
      setReferenceViewState({ zoom: next, fitMode: 'custom' });
      return;
    }
    zoomPanelByFactor(activePanel, factor);
  };

  const handleFitPage = () => {
    if (isRef) {
      setReferenceViewState({ fitMode: 'fit-page' });
      return;
    }
    fitPanelPage(activePanel);
  };

  const handleFitWidthOrGrid = () => {
    if (isRef) {
      setReferenceViewState({ fitMode: 'fit-width' });
      return;
    }
    if (!isWriting) {
      fitGraphGrid();
    } else {
      fitWritingWidth({ preserveScroll: true });
    }
  };

  return (
    <footer
      onPointerDown={(e) => e.stopPropagation()}
      aria-label="Workspace status bar"
      className="flex h-9 shrink-0 items-center justify-between gap-2 border-t pl-2 pr-[72px] sm:pl-3 text-xs"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      {/* Left: Page navigator controls */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => goToIndex(currentIdx - 1)}
          disabled={currentIdx <= 0}
          aria-label="Previous page"
          title="Previous page (PageUp)"
          className="inline-flex h-7 w-7 items-center justify-center rounded border hover:opacity-85 disabled:opacity-35"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-1 px-1 tabular-nums">
          <span className="hidden sm:inline text-[11px]" style={{ color: palette.textMuted }}>
            {isRef ? 'Page' : isWriting ? 'Ruled' : 'Graph'}
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={totalPages > 0 ? pageInput : '0'}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={commitPageInput}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitPageInput();
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            disabled={totalPages === 0}
            aria-label="Current page number"
            className="h-6 w-9 rounded border px-1 text-center text-xs font-bold tabular-nums"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          />
          <span className="text-[11px]" style={{ color: palette.textMuted }}>
            / {totalPages}
          </span>
        </div>

        <button
          type="button"
          onClick={() => goToIndex(currentIdx + 1)}
          disabled={currentIdx < 0 || currentIdx >= totalPages - 1}
          aria-label="Next page"
          title="Next page (PageDown)"
          className="inline-flex h-7 w-7 items-center justify-center rounded border hover:opacity-85 disabled:opacity-35"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Centre: Zoom & Fit */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => handleZoom(0.85)}
          aria-label="Zoom out"
          title="Zoom out (−)"
          className="inline-flex h-7 w-7 items-center justify-center rounded border hover:opacity-85"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <span className="min-w-[42px] text-center text-[11px] font-bold tabular-nums">
          {zoomPct}%
        </span>
        <button
          type="button"
          onClick={() => handleZoom(1.18)}
          aria-label="Zoom in"
          title="Zoom in (+)"
          className="inline-flex h-7 w-7 items-center justify-center rounded border hover:opacity-85"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={handleFitPage}
          aria-pressed={isWriting ? writingFitMode === 'fit-page' : undefined}
          title={isWriting ? 'Fit whole writing page inside panel (Alt+P)' : 'Fit page (0)'}
          className="hidden sm:inline-flex h-7 items-center rounded border px-2 text-[11px] font-bold hover:opacity-90"
          style={
            isWriting && writingFitMode === 'fit-page'
              ? {
                  backgroundColor: palette.accent,
                  borderColor: palette.accent,
                  color: palette.accentContrast,
                }
              : {
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                }
          }
        >
          Fit page
        </button>
        <button
          type="button"
          onClick={handleFitWidthOrGrid}
          aria-pressed={isWriting ? writingFitMode === 'fit-width' : undefined}
          title={
            isWriting
              ? 'Fit writing page to panel width (Alt+W)'
              : isRef
                ? 'Fit reference width'
                : 'Fit graph grid'
          }
          className="hidden md:inline-flex h-7 items-center rounded border px-2 text-[11px] font-bold hover:opacity-90"
          style={
            isWriting && writingFitMode === 'fit-width'
              ? {
                  backgroundColor: palette.accent,
                  borderColor: palette.accent,
                  color: palette.accentContrast,
                }
              : {
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                }
          }
        >
          {isRef ? 'Fit width' : isWriting ? 'Fit width' : 'Fit grid'}
        </button>
      </div>

      {/* Right spacer keeps bottom-right 64 px clear for the host floating badge */}
      <div className="w-2 shrink-0" aria-hidden="true" />
    </footer>
  );
}
