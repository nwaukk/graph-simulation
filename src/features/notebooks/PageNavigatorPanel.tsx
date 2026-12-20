import { useState } from 'react';
import { Pencil, Plus, PlusCircle } from 'lucide-react';
import type { ThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';
import { PageThumbnailCard } from './PageThumbnailCard';

interface PageNavigatorPanelProps {
  palette: ThemePalette;
  filterKind?: 'all' | 'ruled' | 'graph';
  defaultAddKind?: 'ruled' | 'graph';
}

export function PageNavigatorPanel({
  palette,
  filterKind = 'all',
  defaultAddKind = 'ruled',
}: PageNavigatorPanelProps) {
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const setActiveGraphPage = useAppStore((s) => s.setActiveGraphPage);
  const setActiveRuledPage = useAppStore((s) => s.setActiveRuledPage);
  const addNotebookPage = useAppStore((s) => s.addNotebookPage);
  const duplicateNotebookPage = useAppStore((s) => s.duplicateNotebookPage);
  const reorderNotebookPages = useAppStore((s) => s.reorderNotebookPages);
  const openPageRenameModal = useAppStore((s) => s.openPageRenameModal);
  const openConfirmDialog = useAppStore((s) => s.openConfirmDialog);

  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [dragOverPageId, setDragOverPageId] = useState<string | null>(null);

  const pages = notebook.pages;
  const visibleEntries = pages
    .map((page, index) => ({ page, index }))
    .filter(({ page }) => filterKind === 'all' || page.kind === filterKind);

  const activeId = defaultAddKind === 'ruled' ? activeRuledPageId : activeGraphPageId;
  const activeGlobalIndex = pages.findIndex((p) => p.id === activeId);

  const handleMove = (fromIdx: number, delta: number) => {
    const toIdx = fromIdx + delta;
    if (toIdx < 0 || toIdx >= pages.length) return;
    const ids = pages.map((p) => p.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    reorderNotebookPages(ids);
  };

  const handleDropReorder = (targetPageId: string) => {
    if (!draggedPageId || draggedPageId === targetPageId) {
      setDraggedPageId(null);
      setDragOverPageId(null);
      return;
    }
    const ids = pages.map((p) => p.id);
    const fromIdx = ids.indexOf(draggedPageId);
    const toIdx = ids.indexOf(targetPageId);
    if (fromIdx >= 0 && toIdx >= 0) {
      const [moved] = ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, moved);
      reorderNotebookPages(ids);
    }
    setDraggedPageId(null);
    setDragOverPageId(null);
  };

  const handleRequestDelete = (pageId: string, label: string) => {
    if (pages.length <= 1) return;
    openConfirmDialog({
      title: 'Delete page?',
      message: `Remove "${label}" from this notebook? You can undo this afterwards with Ctrl+Z.`,
      confirmLabel: 'Delete page',
      action: { kind: 'delete-page', pageId },
    });
  };

  return (
    <div className="flex h-full flex-col gap-2.5 p-2.5">
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => addNotebookPage(defaultAddKind)}
          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded border px-2 text-xs font-bold hover:opacity-90"
          style={{
            backgroundColor: palette.accent,
            borderColor: palette.accent,
            color: palette.accentContrast,
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add page</span>
        </button>
        <button
          type="button"
          onClick={() =>
            addNotebookPage(
              defaultAddKind,
              undefined,
              activeGlobalIndex >= 0 ? activeGlobalIndex + 1 : pages.length,
            )
          }
          title="Insert a new page directly after the current page"
          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded border px-2 text-xs font-bold hover:opacity-90"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Insert after</span>
        </button>
      </div>

      <p className="text-[11px]" style={{ color: palette.textMuted }}>
        Drag thumbnails to reorder, or right-click a page for more actions.
      </p>

      <div className="space-y-2 pb-2">
        {visibleEntries.map(({ page, index }) => {
          const isDragOver = dragOverPageId === page.id && draggedPageId !== page.id;
          const pageTitle =
            page.kind === 'graph'
              ? page.config.customTitle?.trim() || `Page ${index + 1} (Graph)`
              : page.config.title?.trim() || `Page ${index + 1} (Ruled)`;

          return (
            <div
              key={page.id}
              draggable
              onDragStart={() => setDraggedPageId(page.id)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverPageId !== page.id) setDragOverPageId(page.id);
              }}
              onDragLeave={() => {
                if (dragOverPageId === page.id) setDragOverPageId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDropReorder(page.id);
              }}
              onDragEnd={() => {
                setDraggedPageId(null);
                setDragOverPageId(null);
              }}
              className="rounded transition-all"
              style={{
                opacity: draggedPageId === page.id ? 0.55 : 1,
                outline: isDragOver ? `2px solid ${palette.accent}` : undefined,
              }}
            >
              <PageThumbnailCard
                page={page}
                index={index}
                totalPages={pages.length}
                isActiveGraph={page.id === activeGraphPageId}
                isActiveRuled={page.id === activeRuledPageId}
                palette={palette}
                onOpen={() => {
                  if (page.kind === 'ruled') setActiveRuledPage(page.id);
                  else setActiveGraphPage(page.id);
                }}
                onDuplicate={() => duplicateNotebookPage(page.id)}
                onMoveUp={() => handleMove(index, -1)}
                onMoveDown={() => handleMove(index, 1)}
                onDelete={() => handleRequestDelete(page.id, pageTitle)}
              />
              <div className="mt-1 flex justify-end px-1">
                <button
                  type="button"
                  onClick={() => openPageRenameModal(page.id)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold hover:opacity-85"
                  style={{ color: palette.textMuted }}
                  aria-label={`Rename ${pageTitle}`}
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  <span>Rename</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
