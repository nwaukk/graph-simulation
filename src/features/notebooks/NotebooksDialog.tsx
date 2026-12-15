import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Download,
  FilePlus2,
  FolderOpen,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { downloadTextFile } from '../../core/browserExport';
import {
  parseAndValidateProjectBackup,
  type RestoredProjectData,
} from '../../core/projectBackup';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';
import { PageThumbnailCard } from './PageThumbnailCard';

type DialogTab = 'notebooks' | 'backup';

function formatShortDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function NotebooksDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const notebook = useAppStore((s) => s.notebook);
  const notebookSummaries = useAppStore((s) => s.notebookSummaries);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const referenceDoc = useAppStore((s) => s.referenceDoc);

  const createAndOpenNotebook = useAppStore((s) => s.createAndOpenNotebook);
  const renameNotebookById = useAppStore((s) => s.renameNotebookById);
  const switchToNotebook = useAppStore((s) => s.switchToNotebook);
  const deleteNotebookById = useAppStore((s) => s.deleteNotebookById);
  const setActiveGraphPage = useAppStore((s) => s.setActiveGraphPage);
  const setActiveRuledPage = useAppStore((s) => s.setActiveRuledPage);
  const addNotebookPage = useAppStore((s) => s.addNotebookPage);
  const duplicateNotebookPage = useAppStore((s) => s.duplicateNotebookPage);
  const deleteNotebookPage = useAppStore((s) => s.deleteNotebookPage);
  const reorderNotebookPages = useAppStore((s) => s.reorderNotebookPages);
  const exportCompleteProjectJson = useAppStore((s) => s.exportCompleteProjectJson);
  const importCompleteProjectJson = useAppStore((s) => s.importCompleteProjectJson);
  const clearAllAppData = useAppStore((s) => s.clearAllAppData);

  const palette = resolveThemePalette(appearance);

  const tab = useAppStore((s) => s.notebooksDialogTab);
  const setTab = useAppStore((s) => s.setNotebooksDialogTab);
  const [newTitle, setNewTitle] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteNbId, setConfirmDeleteNbId] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    jsonText: string;
    summary: RestoredProjectData;
  } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeModal !== 'notebooks') return;
    setStatusMessage(null);
    setErrorMessage(null);
    setConfirmDeleteNbId(null);
    setConfirmClearAll(false);
    setRenamingId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const st = useAppStore.getState();
        if (st.contextMenu || st.confirmDialog || st.pageRenameModal) return;
        setActiveModal('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'notebooks') return null;

  const handleCreateNotebook = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim() || `Mathematics Booklet ${notebookSummaries.length + 1}`;
    setBusy(true);
    setErrorMessage(null);
    try {
      await createAndOpenNotebook(title);
      setNewTitle('');
      setStatusMessage(`Created and opened "${title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not create notebook.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRename = async (nbId: string) => {
    const clean = renameDraft.trim();
    if (!clean) return;
    await renameNotebookById(nbId, clean);
    setRenamingId(null);
    setStatusMessage(`Renamed notebook to "${clean}".`);
  };

  const handleMovePage = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= notebook.pages.length) return;
    const ids = notebook.pages.map((p) => p.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(targetIdx, 0, moved);
    reorderNotebookPages(ids);
  };

  const handleExportProject = async () => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await exportCompleteProjectJson();
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        result.jsonText,
        `graphbook-pro-project-${dateStamp}.graphbook.json`,
        'application/json',
      );
      setStatusMessage(
        `Exported complete project backup (${result.notebookCount} notebook${
          result.notebookCount === 1 ? '' : 's'
        }${result.hasReference ? ' + attached PDF/image' : ''}).`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not export project backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleBackupFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = parseAndValidateProjectBackup(text);
      if (!parsed.ok) {
        setErrorMessage(parsed.error);
        setPendingRestore(null);
        return;
      }
      setPendingRestore({
        fileName: file.name,
        jsonText: text,
        summary: parsed.value,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not read backup file.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const result = await importCompleteProjectJson(pendingRestore.jsonText);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }
      setPendingRestore(null);
      setStatusMessage(
        `Restored ${result.notebookCount} notebook${result.notebookCount === 1 ? '' : 's'}${
          result.hasReference ? ' and embedded reference file' : ''
        }.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not restore project backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearApp = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await clearAllAppData();
      setConfirmClearAll(false);
      setPendingRestore(null);
      setStatusMessage('Cleared all notebooks, preferences, and attachments to a fresh slate.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not clear app storage.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-3 sm:p-5"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setActiveModal('none');
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Notebooks, pages and project backup"
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded border shadow-2xl"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <BookOpen className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
              <span>Notebooks, Pages &amp; Project Backup</span>
            </h2>
            <p className="truncate text-xs" style={{ color: palette.textMuted }}>
              Switch booklets safely without mixing undo history, manage pages, or export a full backup.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close notebooks dialog"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Notebooks and backup sections"
          className="flex gap-1 border-b px-4 py-2"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'notebooks'}
            onClick={() => setTab('notebooks')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded px-3 text-xs font-bold whitespace-nowrap"
            style={
              tab === 'notebooks'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            Notebooks &amp; Page Navigator ({notebook.pages.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'backup'}
            onClick={() => setTab('backup')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded px-3 text-xs font-bold whitespace-nowrap"
            style={
              tab === 'backup'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Project Backup, Restore &amp; Clear
          </button>
        </div>

        {/* Status / Error banner */}
        {(statusMessage || errorMessage) && (
          <div className="px-4 pt-3">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-3 py-2 text-xs font-bold text-[#B42318]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}
            {statusMessage && (
              <div
                role="status"
                className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-bold"
                style={{
                  borderColor: palette.accent,
                  backgroundColor: `${palette.accent}12`,
                  color: palette.textPrimary,
                }}
              >
                <Check className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}
          </div>
        )}

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === 'notebooks' ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left column: Notebooks list */}
              <div className="space-y-4 lg:col-span-5">
                <form
                  onSubmit={(e) => void handleCreateNotebook(e)}
                  className="rounded border p-3"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <label htmlFor="new-notebook-title" className="block text-xs font-bold">
                    Create new notebook
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="new-notebook-title"
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g. Year 10 Quadratics Practice"
                      className="min-h-[44px] min-w-0 flex-1 rounded border px-2.5 text-sm"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded px-3 text-xs font-bold whitespace-nowrap disabled:opacity-50"
                      style={{
                        backgroundColor: palette.accent,
                        color: palette.accentContrast,
                      }}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Create
                    </button>
                  </div>
                </form>

                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                    Saved notebooks ({notebookSummaries.length})
                  </h3>
                  <ul className="space-y-2">
                    {notebookSummaries.map((item) => {
                      const isCurrent = item.id === notebook.id;
                      const isRenaming = renamingId === item.id;
                      const isConfirmDel = confirmDeleteNbId === item.id;
                      return (
                        <li
                          key={item.id}
                          className="rounded border p-3"
                          style={{
                            backgroundColor: isCurrent ? palette.surfaceAltBg : palette.surfaceBg,
                            borderColor: isCurrent ? palette.accent : palette.borderColor,
                            borderWidth: isCurrent ? 2 : 1,
                          }}
                        >
                          {isRenaming ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                aria-label="Notebook title"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleSaveRename(item.id);
                                  if (e.key === 'Escape') setRenamingId(null);
                                }}
                                className="min-h-[40px] min-w-0 flex-1 rounded border px-2 text-sm"
                                style={{
                                  backgroundColor: palette.surfaceBg,
                                  borderColor: palette.borderColor,
                                  color: palette.textPrimary,
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveRename(item.id)}
                                className="min-h-[40px] rounded px-2.5 text-xs font-bold"
                                style={{
                                  backgroundColor: palette.accent,
                                  color: palette.accentContrast,
                                }}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingId(null)}
                                className="min-h-[40px] rounded border px-2 text-xs font-bold"
                                style={{ borderColor: palette.borderColor }}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="truncate text-sm font-bold">{item.title}</span>
                                    {isCurrent && (
                                      <span
                                        className="shrink-0 border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                                        style={{
                                          borderColor: palette.accent,
                                          color: palette.accent,
                                        }}
                                      >
                                        Open
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] tabular-nums" style={{ color: palette.textMuted }}>
                                    {item.pageCount} page{item.pageCount === 1 ? '' : 's'} ({item.graphPageCount} graph, {item.ruledPageCount} ruled)
                                    {item.updatedAt ? ` · ${formatShortDate(item.updatedAt)}` : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                {!isCurrent && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void switchToNotebook(item.id)}
                                    className="min-h-[36px] rounded px-2.5 text-xs font-bold whitespace-nowrap"
                                    style={{
                                      backgroundColor: palette.accent,
                                      color: palette.accentContrast,
                                    }}
                                  >
                                    Reopen notebook
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenamingId(item.id);
                                    setRenameDraft(item.title);
                                    setConfirmDeleteNbId(null);
                                  }}
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 text-xs font-bold whitespace-nowrap"
                                  style={{
                                    backgroundColor: palette.surfaceAltBg,
                                    borderColor: palette.borderColor,
                                    color: palette.textPrimary,
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  Rename
                                </button>

                                {notebookSummaries.length > 1 && !isConfirmDel && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteNbId(item.id)}
                                    className="inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 text-xs font-bold whitespace-nowrap"
                                    style={{
                                      backgroundColor: palette.surfaceAltBg,
                                      borderColor: palette.borderColor,
                                      color: '#B42318',
                                    }}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Delete
                                  </button>
                                )}
                              </div>

                              {isConfirmDel && (
                                <div className="mt-2 flex items-center justify-between gap-2 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 p-2 text-xs">
                                  <span className="font-bold text-[#B42318]">
                                    Delete "{item.title}" permanently?
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteNbId(null);
                                        void deleteNotebookById(item.id);
                                      }}
                                      className="min-h-[32px] rounded bg-[#B42318] px-2.5 text-xs font-bold text-white"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteNbId(null)}
                                      className="min-h-[32px] rounded border px-2.5 text-xs font-bold"
                                      style={{
                                        backgroundColor: palette.surfaceBg,
                                        borderColor: palette.borderColor,
                                      }}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              {/* Right column: Active Notebook Page Thumbnail Navigator */}
              <div className="space-y-3 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold">
                      Pages in "{notebook.title}"
                    </h3>
                    <p className="text-xs" style={{ color: palette.textMuted }}>
                      Click a thumbnail to open it on screen. Page changes can be undone with Ctrl+Z.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => addNotebookPage('graph')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded px-2.5 text-xs font-bold whitespace-nowrap"
                      style={{
                        backgroundColor: palette.accent,
                        color: palette.accentContrast,
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Graph page
                    </button>
                    <button
                      type="button"
                      onClick={() => addNotebookPage('ruled')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded border px-2.5 text-xs font-bold whitespace-nowrap"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Ruled page
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModal('blank-paper')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded border px-2.5 text-xs font-bold whitespace-nowrap"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Custom sheet…
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {notebook.pages.map((page, index) => (
                    <PageThumbnailCard
                      key={page.id}
                      page={page}
                      index={index}
                      totalPages={notebook.pages.length}
                      isActiveGraph={page.kind === 'graph' && page.id === activeGraphPageId}
                      isActiveRuled={page.kind === 'ruled' && page.id === activeRuledPageId}
                      palette={palette}
                      onOpen={() => {
                        if (page.kind === 'graph') {
                          setActiveGraphPage(page.id);
                        } else {
                          setActiveRuledPage(page.id);
                        }
                        setActiveModal('none');
                      }}
                      onDuplicate={() => duplicateNotebookPage(page.id)}
                      onMoveUp={() => handleMovePage(index, -1)}
                      onMoveDown={() => handleMovePage(index, 1)}
                      onDelete={() => {
                        deleteNotebookPage(page.id);
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Save complete project file */}
              <div
                className="flex flex-col justify-between rounded border p-4"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                }}
              >
                <div>
                  <h3 className="text-sm font-bold">Save complete project backup</h3>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: palette.textMuted }}>
                    Downloads one self-contained <code className="font-mono">.graphbook.json</code> file containing all saved notebooks, graph pages, ruled notes, ink strokes, equations, data tables, workspace theme preferences, and any loaded reference PDF/image with its annotations.
                  </p>
                  <dl className="mt-3 space-y-1 border-t pt-2.5 text-xs tabular-nums" style={{ borderColor: palette.borderColor }}>
                    <div className="flex justify-between">
                      <dt style={{ color: palette.textMuted }}>Saved notebooks</dt>
                      <dd className="font-bold">{notebookSummaries.length}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt style={{ color: palette.textMuted }}>Active notebook</dt>
                      <dd className="truncate font-bold">{notebook.title}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt style={{ color: palette.textMuted }}>Attached PDF / image</dt>
                      <dd className="truncate font-bold">
                        {referenceDoc
                          ? `${referenceDoc.fileName} (${referenceDoc.annotations.length} marks)`
                          : 'None attached'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleExportProject()}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded px-4 text-sm font-bold disabled:opacity-50"
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.accentContrast,
                  }}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Export complete project file
                </button>
              </div>

              {/* Restore project file */}
              <div
                className="flex flex-col justify-between rounded border p-4"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                }}
              >
                <div>
                  <h3 className="text-sm font-bold">Load project backup</h3>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: palette.textMuted }}>
                    Select a <code className="font-mono">.graphbook.json</code> backup file to inspect its contents and restore every notebook, page, setting, and attached PDF.
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.graphbook.json,application/json"
                    onChange={(e) => void handleBackupFileChosen(e)}
                    className="sr-only"
                  />

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded border px-4 text-sm font-bold hover:opacity-85"
                    style={{
                      backgroundColor: palette.surfaceBg,
                      borderColor: palette.borderColor,
                      color: palette.textPrimary,
                    }}
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    Choose backup file…
                  </button>

                  {pendingRestore && (
                    <div
                      className="mt-3 rounded border p-3 text-xs"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.accent,
                      }}
                    >
                      <p className="font-bold">Ready to restore: {pendingRestore.fileName}</p>
                      <ul className="mt-1.5 space-y-0.5 tabular-nums" style={{ color: palette.textMuted }}>
                        <li>
                          Notebooks: {pendingRestore.summary.notebooks.length} (
                          {pendingRestore.summary.notebooks.map((n) => n.title).join(', ')})
                        </li>
                        <li>
                          Reference PDF/image:{' '}
                          {pendingRestore.summary.reference
                            ? `${pendingRestore.summary.reference.record.fileName} (${pendingRestore.summary.reference.record.annotations.length} marks)`
                            : 'None'}
                        </li>
                      </ul>
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmRestore()}
                          className="min-h-[40px] flex-1 rounded px-3 text-xs font-bold"
                          style={{
                            backgroundColor: palette.accent,
                            color: palette.accentContrast,
                          }}
                        >
                          Restore project now
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingRestore(null)}
                          className="min-h-[40px] rounded border px-3 text-xs font-bold"
                          style={{ borderColor: palette.borderColor }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Clear all app data */}
                <div className="mt-4 border-t pt-3" style={{ borderColor: palette.borderColor }}>
                  <p className="text-xs font-bold">Clear app storage</p>
                  <p className="mt-0.5 text-[11px]" style={{ color: palette.textMuted }}>
                    Removes all notebooks, settings, and PDF attachments in this browser so you start from a blank booklet.
                  </p>
                  {!confirmClearAll ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmClearAll(true)}
                      className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 rounded border px-3 text-xs font-bold"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: '#B42318',
                        color: '#B42318',
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear all app data…
                    </button>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded border border-[#B42318]/50 bg-[#D9534F]/10 p-2 text-xs">
                      <span className="font-bold text-[#B42318]">
                        Erase all notebooks and PDFs from this browser?
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleClearApp()}
                        className="min-h-[36px] rounded bg-[#B42318] px-3 text-xs font-bold text-white"
                      >
                        Confirm clear everything
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="min-h-[36px] rounded border px-3 text-xs font-bold"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
