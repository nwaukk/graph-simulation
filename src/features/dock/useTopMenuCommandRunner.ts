import { useCallback, useState } from 'react';
import { downloadTextFile } from '../../core/browserExport';
import { useAppStore } from '../../state/useAppStore';
import { usePWAInstall } from '../pwa/usePWAInstall';

interface CommandRunnerOptions {
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export function useTopMenuCommandRunner(options: CommandRunnerOptions = {}) {
  const { isFullscreen = false, onToggleFullscreen } = options;

  const layout = useAppStore((s) => s.layout);
  const activeModal = useAppStore((s) => s.activeModal);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const activeTool = useAppStore((s) => s.activeTool);
  const dataDrawerOpen = useAppStore((s) => s.dataDrawerOpen);
  const dataDrawerTab = useAppStore((s) => s.dataDrawerTab);
  const activeSolverTab = useAppStore((s) => s.activeSolverTab);
  const teaching = useAppStore((s) => s.teaching);
  const notebook = useAppStore((s) => s.notebook);

  const setOpenMenuId = useAppStore((s) => s.setOpenMenuId);
  const setFindToolOpen = useAppStore((s) => s.setFindToolOpen);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const setNotebooksDialogTab = useAppStore((s) => s.setNotebooksDialogTab);
  const openUserGuide = useAppStore((s) => s.openUserGuide);
  const setReferenceOpen = useAppStore((s) => s.setReferenceOpen);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const setActiveWorkspaceView = useAppStore((s) => s.setActiveWorkspaceView);
  const requestExportAnnotatedPdf = useAppStore((s) => s.requestExportAnnotatedPdf);
  const setDataDrawerOpen = useAppStore((s) => s.setDataDrawerOpen);
  const setDataDrawerTab = useAppStore((s) => s.setDataDrawerTab);
  const setActiveSolverTab = useAppStore((s) => s.setActiveSolverTab);
  const setTeachingStudioOpen = useAppStore((s) => s.setTeachingStudioOpen);
  const setTeachingStudioTab = useAppStore((s) => s.setTeachingStudioTab);
  const enterPresentationMode = useAppStore((s) => s.enterPresentationMode);
  const exitPresentationMode = useAppStore((s) => s.exitPresentationMode);
  const setTeachingPointerEnabled = useAppStore((s) => s.setTeachingPointerEnabled);
  const zoomPanelByFactor = useAppStore((s) => s.zoomPanelByFactor);
  const fitPanelPage = useAppStore((s) => s.fitPanelPage);
  const fitGraphGrid = useAppStore((s) => s.fitGraphGrid);
  const resetPanelView = useAppStore((s) => s.resetPanelView);
  const resetWorkspaceLayout = useAppStore((s) => s.resetWorkspaceLayout);
  const resetDockPosition = useAppStore((s) => s.resetDockPosition);
  const exportCompleteProjectJson = useAppStore((s) => s.exportCompleteProjectJson);

  const { canNativeInstall, showIosInstallGuide, isInstalled, promptInstall } = usePWAInstall();
  const [iosInstallOpen, setIosInstallOpen] = useState(false);

  const installAvailable = !isInstalled && (canNativeInstall || showIosInstallGuide);

  const runCommand = useCallback(
    async (commandId: string) => {
      setOpenMenuId(null);

      switch (commandId) {
        // FILE
        case 'cmd-file-notebooks':
          setNotebooksDialogTab('notebooks');
          setActiveModal('notebooks');
          return;
        case 'cmd-file-blank-paper':
          setActiveModal('blank-paper');
          return;
        case 'cmd-file-open-pdf':
          setReferenceOpen(true);
          return;
        case 'cmd-file-import-backup':
          setNotebooksDialogTab('backup');
          setActiveModal('notebooks');
          return;
        case 'cmd-file-save-backup': {
          try {
            const { jsonText } = await exportCompleteProjectJson();
            const safeSlug =
              notebook.title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || 'graphbook-pro';
            const stamp = new Date().toISOString().slice(0, 10);
            downloadTextFile(
              `${safeSlug}-backup-${stamp}.json`,
              jsonText,
              'application/json;charset=utf-8',
            );
          } catch {
            setNotebooksDialogTab('backup');
            setActiveModal('notebooks');
          }
          return;
        }
        case 'cmd-file-export-print':
          setActiveModal('export-print');
          return;
        case 'cmd-file-export-annotated-pdf':
          setActiveWorkspaceView('reference');
          requestExportAnnotatedPdf();
          return;

        // VIEW
        case 'cmd-view-split':
          setActiveWorkspaceView('split');
          return;
        case 'cmd-view-graph-only':
          setActiveWorkspaceView('graph');
          return;
        case 'cmd-view-writing-only':
          setActiveWorkspaceView('writing');
          return;
        case 'cmd-view-graph-solver':
          if (layout.referenceOpen) setReferenceOpen(false);
          setViewMode('graph-and-solver');
          return;
        case 'cmd-view-reference-panel':
          setActiveWorkspaceView(layout.referenceOpen ? 'split' : 'reference');
          return;
        case 'cmd-view-equations-drawer':
          setDataDrawerOpen(!dataDrawerOpen);
          return;
        case 'cmd-view-teaching-drawer':
          setTeachingStudioOpen(!teaching.studioOpen);
          return;
        case 'cmd-view-fullscreen':
          if (onToggleFullscreen) {
            onToggleFullscreen();
          } else if (typeof document !== 'undefined') {
            if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
              void document.documentElement.requestFullscreen().catch(() => {});
            } else if (document.fullscreenElement && document.exitFullscreen) {
              void document.exitFullscreen().catch(() => {});
            }
          }
          return;
        case 'cmd-view-zoom-in':
          zoomPanelByFactor(activePageKind, 1.2);
          return;
        case 'cmd-view-zoom-out':
          zoomPanelByFactor(activePageKind, 1 / 1.2);
          return;
        case 'cmd-view-fit-page':
          fitPanelPage(activePageKind);
          return;
        case 'cmd-view-fit-graph':
          fitGraphGrid();
          return;
        case 'cmd-view-reset-zoom':
          resetPanelView(activePageKind);
          return;
        case 'cmd-view-themes':
          setActiveModal('appearance');
          return;
        case 'cmd-view-reset-layout':
          resetWorkspaceLayout();
          return;
        case 'cmd-view-reset-dock':
          resetDockPosition();
          return;

        // PAGE & SCALE
        case 'cmd-page-scales-axes':
        case 'cmd-page-paper-size':
          setActiveModal('scales-paper');
          return;
        case 'cmd-page-grid-settings':
          setActiveModal('grid-settings');
          return;
        case 'cmd-page-ruled-settings':
          setActiveModal('ruled-settings');
          return;
        case 'cmd-page-plotted-points':
          setActiveModal('points');
          return;
        case 'cmd-page-calibration':
          setActiveModal('calibration');
          return;
        case 'cmd-page-scale-lab':
          setActiveModal('scale-lab');
          return;

        // EQUATIONS & SOLVER
        case 'cmd-eq-input':
          setDataDrawerTab('equations');
          setDataDrawerOpen(true);
          return;
        case 'cmd-eq-data-table':
          setDataDrawerTab('table');
          setDataDrawerOpen(true);
          return;
        case 'cmd-eq-analysis':
          setDataDrawerTab('analysis');
          setDataDrawerOpen(true);
          return;
        case 'cmd-eq-transform-lab':
          setDataDrawerTab('transform');
          setDataDrawerOpen(true);
          return;
        case 'cmd-solver-simultaneous':
          if (layout.referenceOpen) setReferenceOpen(false);
          setActiveSolverTab('simultaneous');
          setViewMode('graph-and-solver');
          return;
        case 'cmd-solver-values':
          if (layout.referenceOpen) setReferenceOpen(false);
          setActiveSolverTab('values');
          setViewMode('graph-and-solver');
          return;
        case 'cmd-solver-equations':
          if (layout.referenceOpen) setReferenceOpen(false);
          setActiveSolverTab('equations');
          setViewMode('graph-and-solver');
          return;
        case 'cmd-solver-compare':
          if (layout.referenceOpen) setReferenceOpen(false);
          setActiveSolverTab('compare');
          setViewMode('graph-and-solver');
          return;

        // TEACH
        case 'cmd-teach-presentation':
          if (teaching.presentationMode) {
            exitPresentationMode();
          } else {
            enterPresentationMode();
          }
          return;
        case 'cmd-teach-animations':
          setTeachingStudioTab('animate');
          setTeachingStudioOpen(true);
          return;
        case 'cmd-teach-pointer':
          setTeachingPointerEnabled(!teaching.teachingPointerEnabled);
          return;
        case 'cmd-teach-checklist':
          setTeachingStudioTab('checklist');
          setTeachingStudioOpen(true);
          return;
        case 'cmd-teach-formulas':
          setTeachingStudioTab('formulas');
          setTeachingStudioOpen(true);
          return;

        // HELP
        case 'cmd-help-find-tool':
          setFindToolOpen(true);
          return;
        case 'cmd-help-shortcuts':
          openUserGuide('shortcuts');
          return;
        case 'cmd-help-user-guide':
          openUserGuide('top');
          return;
        case 'cmd-help-install-app': {
          const outcome = await promptInstall();
          if (outcome === 'ios') {
            setIosInstallOpen(true);
          }
          return;
        }
        case 'cmd-help-self-test':
          setActiveModal('self-test');
          return;
      }
    },
    [
      activePageKind,
      dataDrawerOpen,
      enterPresentationMode,
      exitPresentationMode,
      exportCompleteProjectJson,
      fitGraphGrid,
      fitPanelPage,
      layout.referenceOpen,
      notebook.title,
      onToggleFullscreen,
      openUserGuide,
      promptInstall,
      resetDockPosition,
      resetPanelView,
      resetWorkspaceLayout,
      setActiveModal,
      setActiveSolverTab,
      setDataDrawerOpen,
      setDataDrawerTab,
      setFindToolOpen,
      setNotebooksDialogTab,
      setOpenMenuId,
      setReferenceOpen,
      setTeachingPointerEnabled,
      setTeachingStudioOpen,
      setTeachingStudioTab,
      setViewMode,
      teaching.presentationMode,
      teaching.studioOpen,
      teaching.teachingPointerEnabled,
      zoomPanelByFactor,
    ],
  );

  const isCommandActive = useCallback(
    (commandId: string): boolean => {
      const refOpen = Boolean(layout.referenceOpen);
      switch (commandId) {
        case 'cmd-view-split':
          return !refOpen && layout.viewMode === 'split';
        case 'cmd-view-graph-only':
          return !refOpen && layout.viewMode === 'graph-only';
        case 'cmd-view-writing-only':
          return !refOpen && layout.viewMode === 'writing-only';
        case 'cmd-view-graph-solver':
          return !refOpen && layout.viewMode === 'graph-and-solver';
        case 'cmd-view-reference-panel':
          return refOpen;
        case 'cmd-view-equations-drawer':
          return dataDrawerOpen;
        case 'cmd-view-teaching-drawer':
          return teaching.studioOpen;
        case 'cmd-view-fullscreen':
          return isFullscreen;
        case 'cmd-view-themes':
          return activeModal === 'appearance';
        case 'cmd-file-notebooks':
          return activeModal === 'notebooks';
        case 'cmd-file-blank-paper':
          return activeModal === 'blank-paper';
        case 'cmd-file-export-print':
          return activeModal === 'export-print';
        case 'cmd-page-scales-axes':
          return activeModal === 'scales-paper';
        case 'cmd-page-grid-settings':
          return activeModal === 'grid-settings';
        case 'cmd-page-ruled-settings':
          return activeModal === 'ruled-settings';
        case 'cmd-page-plotted-points':
          return activeModal === 'points';
        case 'cmd-page-calibration':
          return activeModal === 'calibration';
        case 'cmd-page-scale-lab':
          return activeModal === 'scale-lab';
        case 'cmd-eq-input':
          return dataDrawerOpen && dataDrawerTab === 'equations';
        case 'cmd-eq-data-table':
          return dataDrawerOpen && dataDrawerTab === 'table';
        case 'cmd-eq-analysis':
          return dataDrawerOpen && dataDrawerTab === 'analysis';
        case 'cmd-eq-transform-lab':
          return dataDrawerOpen && dataDrawerTab === 'transform';
        case 'cmd-solver-simultaneous':
          return !refOpen && layout.viewMode === 'graph-and-solver' && activeSolverTab === 'simultaneous';
        case 'cmd-solver-values':
          return !refOpen && layout.viewMode === 'graph-and-solver' && activeSolverTab === 'values';
        case 'cmd-solver-equations':
          return !refOpen && layout.viewMode === 'graph-and-solver' && activeSolverTab === 'equations';
        case 'cmd-solver-compare':
          return !refOpen && layout.viewMode === 'graph-and-solver' && activeSolverTab === 'compare';
        case 'cmd-teach-presentation':
          return teaching.presentationMode;
        case 'cmd-teach-animations':
          return teaching.studioOpen && teaching.studioTab === 'animate';
        case 'cmd-teach-pointer':
          return teaching.teachingPointerEnabled || activeTool === 'pointer';
        case 'cmd-teach-checklist':
          return teaching.studioOpen && teaching.studioTab === 'checklist';
        case 'cmd-teach-formulas':
          return teaching.studioOpen && teaching.studioTab === 'formulas';
        case 'cmd-help-user-guide':
        case 'cmd-help-shortcuts':
          return activeModal === 'user-guide';
        case 'cmd-help-self-test':
          return activeModal === 'self-test';
        default:
          return false;
      }
    },
    [
      activeModal,
      activeSolverTab,
      activeTool,
      dataDrawerOpen,
      dataDrawerTab,
      isFullscreen,
      layout.referenceOpen,
      layout.viewMode,
      teaching.teachingPointerEnabled,
      teaching.presentationMode,
      teaching.studioOpen,
      teaching.studioTab,
    ],
  );

  return {
    runCommand,
    isCommandActive,
    installAvailable,
    iosInstallOpen,
    setIosInstallOpen,
  };
}
