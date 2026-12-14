import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar } from './components/TopBar';
import { resolveThemePalette } from './core/themes';
import { getAnimationStepCount } from './core/teaching';
import { usePrefersReducedMotion } from './core/useReducedMotion';
import { AppearanceDialog } from './features/appearance/AppearanceDialog';
import { FindToolPalette } from './features/dock/FindToolPalette';
import { ToolDock } from './features/dock/ToolDock';
import { EquationsTableDrawer } from './features/maths/EquationsTableDrawer';
import { PointsDialog } from './features/maths/PointsDialog';
import { ScaleLabDialog } from './features/maths/ScaleLabDialog';
import { BlankPaperDialog } from './features/notebooks/BlankPaperDialog';
import { ExportPrintDialog } from './features/notebooks/ExportPrintDialog';
import { NotebooksDialog } from './features/notebooks/NotebooksDialog';
import { CalibrationDialog } from './features/paper/CalibrationDialog';
import { GridSettingsPanel } from './features/paper/GridSettingsPanel';
import { RuledSettingsPanel } from './features/paper/RuledSettingsPanel';
import { ScaleAxisPaperDialog } from './features/paper/ScaleAxisPaperDialog';
import { UserGuideDialog } from './features/help/UserGuideDialog';
import { PwaUpdateBanner } from './features/pwa/PwaStatusBar';
import { SelfTestDialog } from './features/selftest/SelfTestDialog';
import { SelectionInspectorBar } from './features/shapes/SelectionInspectorBar';
import { PresentationToolbar } from './features/teaching/PresentationToolbar';
import { TeachingStudioDrawer } from './features/teaching/TeachingStudioDrawer';
import { WorkspaceArea } from './features/workspace/WorkspaceArea';
import { useAppStore } from './state/useAppStore';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return (
      type !== 'checkbox' &&
      type !== 'radio' &&
      type !== 'button' &&
      type !== 'submit' &&
      type !== 'range' &&
      type !== 'color'
    );
  }
  return false;
}

export default function App() {
  const initialize = useAppStore((s) => s.initialize);
  const retryLoad = useAppStore((s) => s.retryLoad);
  const resetNotebookToDefault = useAppStore((s) => s.resetNotebookToDefault);
  const loading = useAppStore((s) => s.loading);
  const loadError = useAppStore((s) => s.loadError);
  const saveError = useAppStore((s) => s.saveError);
  const dismissSaveError = useAppStore((s) => s.dismissSaveError);

  const appearance = useAppStore((s) => s.appearance);
  const activeModal = useAppStore((s) => s.activeModal);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const openMenuId = useAppStore((s) => s.openMenuId);
  const findToolOpen = useAppStore((s) => s.findToolOpen);
  const setOpenMenuId = useAppStore((s) => s.setOpenMenuId);
  const setFindToolOpen = useAppStore((s) => s.setFindToolOpen);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const setSpacePanActive = useAppStore((s) => s.setSpacePanActive);
  const zoomPanelByFactor = useAppStore((s) => s.zoomPanelByFactor);
  const fitPanelPage = useAppStore((s) => s.fitPanelPage);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const copySelectedObjects = useAppStore((s) => s.copySelectedObjects);
  const pasteClipboardObjects = useAppStore((s) => s.pasteClipboardObjects);
  const duplicateSelectedObjects = useAppStore((s) => s.duplicateSelectedObjects);
  const groupSelectedObjects = useAppStore((s) => s.groupSelectedObjects);
  const ungroupSelectedObjects = useAppStore((s) => s.ungroupSelectedObjects);
  const deletePageObjects = useAppStore((s) => s.deletePageObjects);
  const selectedObjectIds = useAppStore((s) => s.selectedObjectIds);
  const pdfSelectedAnnotationIds = useAppStore((s) => s.pdfSelectedAnnotationIds);
  const deletePdfAnnotations = useAppStore((s) => s.deletePdfAnnotations);
  const lastEditDomain = useAppStore((s) => s.lastEditDomain);
  const notebook = useAppStore((s) => s.notebook);
  const teaching = useAppStore((s) => s.teaching);
  const exitPresentationMode = useAppStore((s) => s.exitPresentationMode);
  const setAnimationPlaying = useAppStore((s) => s.setAnimationPlaying);
  const setAnimationProgress = useAppStore((s) => s.setAnimationProgress);

  const reducedMotion = usePrefersReducedMotion();
  const palette = resolveThemePalette(appearance);

  const [confirmResetLoad, setConfirmResetLoad] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  // Apply theme CSS custom properties and root font size
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--gb-desk', palette.deskBg);
    root.style.setProperty('--gb-paper', palette.paperBg);
    root.style.setProperty('--gb-ink', palette.inkColor);
    root.style.setProperty('--gb-minor-grid', palette.minorGrid);
    root.style.setProperty('--gb-middle-grid', palette.middleGrid);
    root.style.setProperty('--gb-major-grid', palette.majorGrid);
    root.style.setProperty('--gb-ruled-line', palette.ruledLine);
    root.style.setProperty('--gb-margin', palette.marginLine);
    root.style.setProperty('--gb-accent', palette.accent);
    root.style.setProperty('--gb-surface', palette.surfaceBg);
    root.style.setProperty('--gb-border', palette.borderColor);
    root.style.fontSize = `${appearance.fontSizePx}px`;
  }, [appearance.fontSizePx, palette]);

  // Sync fullscreen state with browser Fullscreen API
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        void document.documentElement.requestFullscreen().catch(() => {
          // Graceful fallback in embedded iframes where browser fullscreen is restricted
          setIsFullscreen((prev) => !prev);
        });
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } else if (document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {
        setIsFullscreen(false);
      });
    } else {
      setIsFullscreen(false);
    }
  }, []);

  // Ephemeral Teaching Animation playback loop (rAF when motion allowed; discrete interval when reduced-motion)
  useEffect(() => {
    const { active, playing, kind, speed } = teaching.animation;
    if (!active || !playing) return;

    if (reducedMotion) {
      const intervalMs = Math.max(350, Math.round(1600 / speed));
      const timerId = window.setInterval(() => {
        const current = useAppStore.getState().teaching.animation;
        if (!current.active || !current.playing) return;
        const totalSteps = getAnimationStepCount(current.kind);
        if (current.stepIndex >= totalSteps - 1) {
          setAnimationPlaying(false);
          return;
        }
        useAppStore.setState((prev) => ({
          teaching: {
            ...prev.teaching,
            animation: {
              ...prev.teaching.animation,
              stepIndex: Math.min(totalSteps - 1, prev.teaching.animation.stepIndex + 1),
              progress: 1,
            },
          },
        }));
      }, intervalMs);
      return () => window.clearInterval(timerId);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const current = useAppStore.getState().teaching.animation;
      if (!current.active || !current.playing) return;

      const totalSteps = getAnimationStepCount(current.kind);
      const nextProgress = current.progress + dt * 0.48 * current.speed;
      if (nextProgress >= 1) {
        if (current.stepIndex >= totalSteps - 1) {
          useAppStore.setState((prev) => ({
            teaching: {
              ...prev.teaching,
              animation: {
                ...prev.teaching.animation,
                progress: 1,
                playing: false,
              },
            },
          }));
          return;
        }
        const isDynamic =
          current.kind === 'axis-movement' ||
          current.kind === 'scale-change' ||
          current.kind === 'gradient-triangle';
        useAppStore.setState((prev) => ({
          teaching: {
            ...prev.teaching,
            animation: {
              ...prev.teaching.animation,
              stepIndex: prev.teaching.animation.stepIndex + 1,
              progress: isDynamic ? 0 : 0.04,
            },
          },
        }));
      } else {
        setAnimationProgress(nextProgress);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    reducedMotion,
    setAnimationPlaying,
    setAnimationProgress,
    teaching.animation.active,
    teaching.animation.kind,
    teaching.animation.playing,
    teaching.animation.speed,
  ]);

  // Global keyboard shortcuts (Space to pan, +/- zoom, 0 fit, Ctrl+Z/Y undo/redo)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setFindToolOpen(!findToolOpen);
        return;
      }

      if (e.key === 'Escape') {
        if (findToolOpen) {
          e.preventDefault();
          setFindToolOpen(false);
          return;
        }
        if (openMenuId !== null) {
          e.preventDefault();
          setOpenMenuId(null);
          return;
        }
        if (activeModal !== 'none') {
          e.preventDefault();
          setActiveModal('none');
          return;
        }
        if (teaching.presentationMode) {
          e.preventDefault();
          exitPresentationMode();
          return;
        }
      }

      if (isTypingTarget(e.target)) {
        return;
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePanActive(true);
        return;
      }

      if (mod) {
        const lower = e.key.toLowerCase();
        if (lower === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
          return;
        }
        if (lower === 'y' || (lower === 'z' && e.shiftKey)) {
          e.preventDefault();
          redo();
          return;
        }
        if (lower === 'c') {
          e.preventDefault();
          copySelectedObjects();
          return;
        }
        if (lower === 'v') {
          e.preventDefault();
          pasteClipboardObjects();
          return;
        }
        if (lower === 'd') {
          e.preventDefault();
          duplicateSelectedObjects();
          return;
        }
        if (lower === 'g' && !e.shiftKey) {
          e.preventDefault();
          groupSelectedObjects();
          return;
        }
        if (lower === 'g' && e.shiftKey) {
          e.preventDefault();
          ungroupSelectedObjects();
          return;
        }
      }

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        ((lastEditDomain === 'reference' && pdfSelectedAnnotationIds.length > 0) ||
          (selectedObjectIds.length === 0 && pdfSelectedAnnotationIds.length > 0))
      ) {
        e.preventDefault();
        deletePdfAnnotations(pdfSelectedAnnotationIds);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedObjectIds.length > 0) {
        e.preventDefault();
        const idSet = new Set(selectedObjectIds);
        const ownerPage = notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
        if (ownerPage) {
          deletePageObjects(ownerPage.id, 'Delete selection', selectedObjectIds);
        }
        return;
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomPanelByFactor(activePageKind, 1.2);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomPanelByFactor(activePageKind, 1 / 1.2);
      } else if (e.key === '0' && !mod) {
        e.preventDefault();
        fitPanelPage(activePageKind);
      } else if (!mod && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'v') {
          e.preventDefault();
          setActiveTool('interact');
        } else if (lower === 'p') {
          e.preventDefault();
          setActiveTool('pen');
        } else if (lower === 'h') {
          e.preventDefault();
          setActiveTool('highlighter');
        } else if (lower === 'e') {
          e.preventDefault();
          setActiveTool('eraser');
        } else if (lower === 'l') {
          e.preventDefault();
          setActiveTool('line');
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePanActive(false);
      }
    };

    const handleBlur = () => setSpacePanActive(false);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [
    activeModal,
    activePageKind,
    copySelectedObjects,
    deletePageObjects,
    deletePdfAnnotations,
    duplicateSelectedObjects,
    exitPresentationMode,
    findToolOpen,
    fitPanelPage,
    groupSelectedObjects,
    lastEditDomain,
    notebook.pages,
    openMenuId,
    pasteClipboardObjects,
    pdfSelectedAnnotationIds,
    redo,
    selectedObjectIds,
    setActiveModal,
    setActiveTool,
    setFindToolOpen,
    setOpenMenuId,
    setSpacePanActive,
    teaching.presentationMode,
    undo,
    ungroupSelectedObjects,
    zoomPanelByFactor,
  ]);

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden"
      style={{
        backgroundColor: palette.deskBg,
        color: palette.textPrimary,
      }}
    >
      {!teaching.presentationMode && (
        <TopBar isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
      )}

      {saveError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-[#B42318]/40 px-4 py-2 text-sm"
          style={{
            backgroundColor: palette.surfaceBg,
            color: palette.textPrimary,
          }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B42318]" aria-hidden="true" />
            <span>{saveError}</span>
          </div>
          <button
            type="button"
            onClick={dismissSaveError}
            aria-label="Dismiss save warning"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-1 items-center justify-center p-6"
          style={{ backgroundColor: palette.deskBg }}
        >
          <div
            className="rounded border px-6 py-4 text-sm font-bold shadow-sm"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            Opening your mathematics graph booklet…
          </div>
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-1 items-center justify-center p-6"
          style={{ backgroundColor: palette.deskBg }}
        >
          <div
            className="max-w-md rounded border border-[#B42318]/40 p-6 shadow-sm"
            style={{
              backgroundColor: palette.surfaceBg,
              color: palette.textPrimary,
            }}
          >
            <div className="flex items-center gap-2 text-[#B42318]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              <h1 className="text-base font-bold">Could not open saved notebook</h1>
            </div>
            <p className="mt-2 text-sm" style={{ color: palette.textMuted }}>
              {loadError}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void retryLoad()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded px-4 py-2 text-sm font-bold"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentContrast,
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </button>
              {!confirmResetLoad ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetLoad(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded border px-4 py-2 text-sm font-bold"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Start fresh notebook
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetLoad(false);
                    void resetNotebookToDefault();
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded bg-[#B42318] px-4 py-2 text-sm font-bold text-white"
                >
                  Confirm fresh notebook
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {/* Top docked slot (reserves its own space above panel headers) */}
          {!teaching.presentationMode && (
            <ToolDock slot="top" isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
          )}

          <div className="flex min-h-0 min-w-0 flex-1 flex-row overflow-hidden">
            {/* Left docked slot */}
            {!teaching.presentationMode && (
              <ToolDock slot="left" isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
            )}

            {/* Central resizable/tabbed workspace */}
            <WorkspaceArea />

            {/* Docked or floating Equations & Data Table drawer */}
            {!teaching.presentationMode && (
              <ErrorBoundary panelName="Equations and data table">
                <EquationsTableDrawer />
              </ErrorBoundary>
            )}

            {/* Day 12 Teaching Studio Drawer */}
            <ErrorBoundary panelName="Teaching studio">
              <TeachingStudioDrawer
                isFullscreen={isFullscreen}
                onToggleFullscreen={toggleFullscreen}
              />
            </ErrorBoundary>

            {/* Right docked slot */}
            {!teaching.presentationMode && (
              <ToolDock slot="right" isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
            )}
          </div>

          {/* Bottom docked slot */}
          {!teaching.presentationMode && (
            <ToolDock slot="bottom" isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
          )}

          {/* Floating dock slot (rendered via top-level Portal on document.body) */}
          {!teaching.presentationMode && (
            <ToolDock slot="floating" isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
          )}

          {/* Contextual Selection Inspector Bar */}
          {!teaching.presentationMode && <SelectionInspectorBar />}

          {/* Day 12 Classroom Presentation Toolbar */}
          <ErrorBoundary panelName="Presentation controls">
            <PresentationToolbar
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
            />
          </ErrorBoundary>
        </div>
      )}

      <ErrorBoundary panelName="Grid settings">
        <GridSettingsPanel />
      </ErrorBoundary>

      <ErrorBoundary panelName="Ruled page settings">
        <RuledSettingsPanel />
      </ErrorBoundary>

      <ErrorBoundary panelName="Scales, axes and paper">
        <ScaleAxisPaperDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Scale laboratory">
        <ScaleLabDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Plotted points">
        <PointsDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Screen calibration">
        <CalibrationDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Themes and appearance">
        <AppearanceDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Notebooks and backup">
        <NotebooksDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Export and true-size printing">
        <ExportPrintDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Blank graph paper generator">
        <BlankPaperDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="User guide">
        <UserGuideDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Self-test">
        <SelfTestDialog />
      </ErrorBoundary>

      <FindToolPalette
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
      />

      <PwaUpdateBanner />
    </div>
  );
}
