import { useCallback, useState } from 'react';
import { downloadTextFile } from '../../core/browserExport';
import { resolveActivePanel, resolveLayoutPreset } from '../../core/workspace';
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
  const setLayoutPreset = useAppStore((s) => s.setLayoutPreset);
  const setReferencePlacement = useAppStore((s) => s.setReferencePlacement);
  const swapSplitSides = useAppStore((s) => s.swapSplitSides);
  const resetActiveSplitRatio = useAppStore((s) => s.resetActiveSplitRatio);
  const setReferenceViewState = useAppStore((s) => s.setReferenceViewState);
  const referenceDoc = useAppStore((s) => s.referenceDoc);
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
          setLayoutPreset('graph-writing');
          return;
        case 'cmd-view-graph-only':
          setLayoutPreset('graph-only');
          return;
        case 'cmd-view-writing-only':
          setLayoutPreset('writing-only');
          return;
        case 'cmd-view-reference-panel':
          setLayoutPreset('reference-only');
          return;
        case 'cmd-view-reference-writing':
          setLayoutPreset('reference-writing');
          return;
        case 'cmd-view-reference-graph':
          setLayoutPreset('reference-graph');
          return;
        case 'cmd-view-graph-solver':
          setLayoutPreset('graph-solver');
          return;
        case 'cmd-view-ref-left':
          setReferencePlacement('left');
          return;
        case 'cmd-view-ref-right':
          setReferencePlacement('right');
          return;
        case 'cmd-view-ref-above':
          setReferencePlacement('above');
          return;
        case 'cmd-view-ref-below':
          setReferencePlacement('below');
          return;
        case 'cmd-view-swap-sides':
          swapSplitSides();
          return;
        case 'cmd-view-reset-split-50':
          resetActiveSplitRatio();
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
        case 'cmd-view-zoom-in': {
          const activePanel = resolveActivePanel(layout, activePageKind);
          if (activePanel === 'reference') {
            const next = Math.max(0.25, Math.min(4, Number(((referenceDoc?.zoom ?? 1) * 1.2).toFixed(2))));
            setReferenceViewState({ zoom: next, fitMode: 'custom' });
          } else {
            zoomPanelByFactor(activePanel === 'writing' ? 'writing' : 'graph', 1.2);
          }
          return;
        }
        case 'cmd-view-zoom-out': {
          const activePanel = resolveActivePanel(layout, activePageKind);
          if (activePanel === 'reference') {
            const next = Math.max(0.25, Math.min(4, Number(((referenceDoc?.zoom ?? 1) / 1.2).toFixed(2))));
            setReferenceViewState({ zoom: next, fitMode: 'custom' });
          } else {
            zoomPanelByFactor(activePanel === 'writing' ? 'writing' : 'graph', 1 / 1.2);
          }
          return;
        }
        case 'cmd-view-fit-page': {
          const activePanel = resolveActivePanel(layout, activePageKind);
          if (activePanel === 'reference') {
            setReferenceViewState({ fitMode: 'fit-page' });
          } else {
            fitPanelPage(activePanel === 'writing' ? 'writing' : 'graph');
          }
          return;
        }
        case 'cmd-view-fit-graph':
          fitGraphGrid();
          return;
        case 'cmd-view-reset-zoom': {
          const activePanel = resolveActivePanel(layout, activePageKind);
          if (activePanel === 'reference') {
            setReferenceViewState({ zoom: 1, fitMode: 'custom' });
          } else {
            resetPanelView(activePanel === 'writing' ? 'writing' : 'graph');
          }
          return;
        }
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
          setActiveSolverTab('simultaneous');
          setLayoutPreset('graph-solver');
          return;
        case 'cmd-solver-values':
          setActiveSolverTab('values');
          setLayoutPreset('graph-solver');
          return;
        case 'cmd-solver-equations':
          setActiveSolverTab('equations');
          setLayoutPreset('graph-solver');
          return;
        case 'cmd-solver-compare':
          setActiveSolverTab('compare');
          setLayoutPreset('graph-solver');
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
        case 'cmd-help-error-log':
          setActiveModal('error-log');
          return;
        case 'cmd-help-troubleshooting':
          setActiveModal('desktop-troubleshooting');
          return;
        case 'cmd-help-about':
          setActiveModal('desktop-about');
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
      layout,
      notebook.title,
      onToggleFullscreen,
      openUserGuide,
      promptInstall,
      referenceDoc?.zoom,
      resetActiveSplitRatio,
      resetDockPosition,
      resetPanelView,
      resetWorkspaceLayout,
      setActiveModal,
      setActiveSolverTab,
      setActiveWorkspaceView,
      setDataDrawerOpen,
      setDataDrawerTab,
      setFindToolOpen,
      setLayoutPreset,
      setNotebooksDialogTab,
      setOpenMenuId,
      setReferenceOpen,
      setReferencePlacement,
      setReferenceViewState,
      setTeachingPointerEnabled,
      setTeachingStudioOpen,
      setTeachingStudioTab,
      swapSplitSides,
      teaching.presentationMode,
      teaching.studioOpen,
      teaching.teachingPointerEnabled,
      zoomPanelByFactor,
    ],
  );

  const isCommandActive = useCallback(
    (commandId: string): boolean => {
      const preset = resolveLayoutPreset(layout);
      const refPlacement = layout.referencePlacement ?? 'left';
      switch (commandId) {
        case 'cmd-view-split':
          return preset === 'graph-writing';
        case 'cmd-view-graph-only':
          return preset === 'graph-only';
        case 'cmd-view-writing-only':
          return preset === 'writing-only';
        case 'cmd-view-reference-panel':
          return preset === 'reference-only';
        case 'cmd-view-reference-writing':
          return preset === 'reference-writing';
        case 'cmd-view-reference-graph':
          return preset === 'reference-graph';
        case 'cmd-view-graph-solver':
          return preset === 'graph-solver';
        case 'cmd-view-ref-left':
          return refPlacement === 'left';
        case 'cmd-view-ref-right':
          return refPlacement === 'right';
        case 'cmd-view-ref-above':
          return refPlacement === 'above';
        case 'cmd-view-ref-below':
          return refPlacement === 'below';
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
          return preset === 'graph-solver' && activeSolverTab === 'simultaneous';
        case 'cmd-solver-values':
          return preset === 'graph-solver' && activeSolverTab === 'values';
        case 'cmd-solver-equations':
          return preset === 'graph-solver' && activeSolverTab === 'equations';
        case 'cmd-solver-compare':
          return preset === 'graph-solver' && activeSolverTab === 'compare';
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
        case 'cmd-help-error-log':
          return activeModal === 'error-log';
        case 'cmd-help-troubleshooting':
          return activeModal === 'desktop-troubleshooting';
        case 'cmd-help-about':
          return activeModal === 'desktop-about';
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
      layout,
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
