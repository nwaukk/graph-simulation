import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Minimize2, RefreshCw, RotateCcw, X } from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ContextMenuPortal } from './components/ContextMenuPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MobileViewTabBar } from './components/MobileViewTabBar';
import { OptionsBar } from './components/OptionsBar';
import { PointEditDialog } from './components/PointEditDialog';
import { StatusBar } from './components/StatusBar';
import { TopBar } from './components/TopBar';
import { resolvePageContextTarget } from './core/contextMenu';
import { graphToMm, mmToScreen } from './core/coordinates';
import { getObjectBoundsMm } from './core/geometry';
import { resolveActiveGraphPage, resolveActiveRuledPage } from './core/notebooks';
import { resolveThemePalette } from './core/themes';
import { getAnimationStepCount } from './core/teaching';
import type { ImageObject, TextObject } from './core/types';
import { usePrefersReducedMotion } from './core/useReducedMotion';
import { resolveActivePanel } from './core/workspace';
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
import {
  DesktopAboutDialog,
  DesktopTroubleshootingDialog,
  DesktopUpdateBanner,
} from './features/help/DesktopDialogs';
import { ErrorLogDialog } from './features/help/ErrorLogDialog';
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
  const fitWritingWidth = useAppStore((s) => s.fitWritingWidth);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const copySelectedObjects = useAppStore((s) => s.copySelectedObjects);
  const cutSelectedObjects = useAppStore((s) => s.cutSelectedObjects);
  const pasteClipboardObjects = useAppStore((s) => s.pasteClipboardObjects);
  const duplicateSelectedObjects = useAppStore((s) => s.duplicateSelectedObjects);
  const selectAllPageObjects = useAppStore((s) => s.selectAllPageObjects);
  const addPageObjects = useAppStore((s) => s.addPageObjects);
  const setSelectedObjectIds = useAppStore((s) => s.setSelectedObjectIds);
  const groupSelectedObjects = useAppStore((s) => s.groupSelectedObjects);
  const ungroupSelectedObjects = useAppStore((s) => s.ungroupSelectedObjects);
  const deletePageObjects = useAppStore((s) => s.deletePageObjects);
  const selectedObjectIds = useAppStore((s) => s.selectedObjectIds);
  const pdfSelectedAnnotationIds = useAppStore((s) => s.pdfSelectedAnnotationIds);
  const deletePdfAnnotations = useAppStore((s) => s.deletePdfAnnotations);
  const lastEditDomain = useAppStore((s) => s.lastEditDomain);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const openContextMenu = useAppStore((s) => s.openContextMenu);
  const layout = useAppStore((s) => s.layout);
  const resetWorkspaceLayout = useAppStore((s) => s.resetWorkspaceLayout);
  const setLayoutPreset = useAppStore((s) => s.setLayoutPreset);
  const setReferenceViewState = useAppStore((s) => s.setReferenceViewState);
  const toggleReferenceToolbarBars = useAppStore((s) => s.toggleReferenceToolbarBars);
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode);
  const setActiveGraphPage = useAppStore((s) => s.setActiveGraphPage);
  const setActiveRuledPage = useAppStore((s) => s.setActiveRuledPage);
  const setReferencePage = useAppStore((s) => s.setReferencePage);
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

  // Global keyboard shortcuts & OS clipboard copy/cut/paste
  useEffect(() => {
    const getActivePageAndSlot = () => {
      const st = useAppStore.getState();
      const slot: 'graph' | 'writing' = st.activePageKind === 'writing' ? 'writing' : 'graph';
      const page =
        slot === 'graph'
          ? resolveActiveGraphPage(st.notebook, st.activeGraphPageId)
          : resolveActiveRuledPage(st.notebook, st.activeRuledPageId);
      const widthMm = page?.config.pageWidthMm ?? 210;
      const heightMm = page?.config.pageHeightMm ?? 297;
      const pointerMm = st.lastPointerPageMm[slot] ?? {
        xMm: widthMm * 0.5,
        yMm: heightMm * 0.5,
      };
      return { st, slot, page, pointerMm };
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setFindToolOpen(!findToolOpen);
        return;
      }

      if (e.key === 'Escape') {
        const st = useAppStore.getState();
        if (st.confirmDialog || st.pointEditModal || st.pageRenameModal || st.contextMenu) {
          return;
        }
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

      // Shift+F10 or ContextMenu key opens the context menu for the active selection/page
      if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') {
        e.preventDefault();
        const { st, slot, page, pointerMm } = getActivePageAndSlot();
        if (!page) return;
        const view = st.views[slot];
        const panelLabel = slot === 'graph' ? 'Graph page' : 'Ruled page';
        const panelEl = document.querySelector(`section[aria-label="${panelLabel}"] .relative`);
        const rect = panelEl?.getBoundingClientRect() ?? {
          left: 0,
          top: 64,
          width: window.innerWidth,
          height: window.innerHeight - 64,
        };

        let anchorMm = { xMm: pointerMm.xMm, yMm: pointerMm.yMm };
        if (st.selectedPointId && page.kind === 'graph') {
          const pt = page.objects.find((o) => o.kind === 'point' && o.id === st.selectedPointId);
          if (pt && pt.kind === 'point') {
            anchorMm = graphToMm(
              { x: pt.x, y: pt.y },
              {
                originXmm: page.config.originMm.x,
                originYmm: page.config.originMm.y,
                scaleX: page.config.scaleX,
                scaleY: page.config.scaleY,
              },
            );
          }
        } else if (st.selectedObjectIds.length > 0) {
          const selSet = new Set(st.selectedObjectIds);
          const firstObj = page.objects.find((o) => selSet.has(o.id));
          if (firstObj) {
            const b = getObjectBoundsMm(firstObj);
            if (b) {
              anchorMm = {
                xMm: (b.minX + b.maxX) * 0.5,
                yMm: (b.minY + b.maxY) * 0.5,
              };
            }
          }
        }

        const scr = mmToScreen(anchorMm, view);
        const clientX = Math.max(8, Math.min(window.innerWidth - 8, rect.left + scr.xPx));
        const clientY = Math.max(8, Math.min(window.innerHeight - 8, rect.top + scr.yPx));

        const resolved = resolvePageContextTarget({
          page,
          pageMm: anchorMm,
          selectedObjectIds: st.selectedObjectIds,
          toleranceMm: 5,
        });
        openContextMenu(resolved.target, clientX, clientY);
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
        if (lower === 'a') {
          e.preventDefault();
          const pageId = activePageKind === 'graph' ? activeGraphPageId : activeRuledPageId;
          if (pageId) {
            selectAllPageObjects(pageId);
          }
          return;
        }
        if (lower === 'c') {
          const domSelection = window.getSelection()?.toString() ?? '';
          if (domSelection.trim() && lastEditDomain === 'reference') {
            return;
          }
          // Let native copy event fire when there is no DOM text selection, or handle directly
          if (!domSelection.trim()) {
            e.preventDefault();
            const marker = copySelectedObjects();
            if (marker && navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(marker).catch(() => {
                /* Ignore clipboard permission denial */
              });
            }
            return;
          }
          return;
        }
        if (lower === 'x') {
          const domSelection = window.getSelection()?.toString() ?? '';
          if (domSelection.trim() && lastEditDomain === 'reference') {
            return;
          }
          e.preventDefault();
          const marker = cutSelectedObjects();
          if (marker && navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText(marker).catch(() => {
              /* Ignore clipboard permission denial */
            });
          }
          return;
        }
        // Note: Ctrl+V is handled via window 'paste' listener so external text and images work seamlessly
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

      if (e.altKey && !mod) {
        if (e.key === '1') {
          e.preventDefault();
          setLayoutPreset('graph-only');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          setLayoutPreset('writing-only');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          setLayoutPreset('reference-only');
          return;
        }
        if (e.key === '4') {
          e.preventDefault();
          setLayoutPreset('graph-writing');
          return;
        }
        if (e.key === '5') {
          e.preventDefault();
          setLayoutPreset('reference-writing');
          return;
        }
        if (e.key === '6') {
          e.preventDefault();
          setLayoutPreset('reference-graph');
          return;
        }
        if (e.key === '7') {
          e.preventDefault();
          setLayoutPreset('graph-solver');
          return;
        }
        if (e.key.toLowerCase() === 't') {
          e.preventDefault();
          toggleReferenceToolbarBars();
          return;
        }
        if (e.key.toLowerCase() === 'w') {
          const st = useAppStore.getState();
          const activePanel = resolveActivePanel(st.layout, st.activePageKind);
          if (activePanel === 'reference') {
            e.preventDefault();
            setReferenceViewState({ fitMode: 'fit-width' });
            return;
          }
          if (
            activePanel === 'writing' ||
            st.layout.layoutPreset === 'graph-writing' ||
            st.layout.layoutPreset === 'reference-writing'
          ) {
            e.preventDefault();
            fitWritingWidth({ preserveScroll: true });
            return;
          }
        }
        if (e.key.toLowerCase() === 'p') {
          const st = useAppStore.getState();
          const activePanel = resolveActivePanel(st.layout, st.activePageKind);
          if (
            activePanel === 'writing' ||
            st.layout.layoutPreset === 'graph-writing' ||
            st.layout.layoutPreset === 'reference-writing'
          ) {
            e.preventDefault();
            fitPanelPage('writing');
            return;
          }
        }
      }

      if ((e.key === 'PageUp' || e.key === 'PageDown') && !mod && !e.altKey) {
        const st = useAppStore.getState();
        const activePanel = resolveActivePanel(st.layout, st.activePageKind);
        const delta = e.key === 'PageUp' ? -1 : 1;
        if (activePanel === 'reference') {
          if (st.referenceDoc && st.referenceDoc.pageCount > 1) {
            e.preventDefault();
            const nextPage = Math.max(
              1,
              Math.min(st.referenceDoc.pageCount, st.referenceDoc.currentPage + delta),
            );
            setReferencePage(nextPage);
          }
          return;
        }
        const kind: 'graph' | 'ruled' = activePanel === 'writing' ? 'ruled' : 'graph';
        const pages = st.notebook.pages.filter((p) => p.kind === kind);
        if (pages.length > 1) {
          const currentId = kind === 'graph' ? st.activeGraphPageId : st.activeRuledPageId;
          const currentIdx = Math.max(0, pages.findIndex((p) => p.id === currentId));
          const nextIdx = Math.max(0, Math.min(pages.length - 1, currentIdx + delta));
          if (nextIdx !== currentIdx) {
            e.preventDefault();
            if (kind === 'graph') {
              setActiveGraphPage(pages[nextIdx].id);
            } else {
              setActiveRuledPage(pages[nextIdx].id);
            }
          }
          return;
        }
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        const st = useAppStore.getState();
        const activePanel = resolveActivePanel(st.layout, st.activePageKind);
        if (activePanel === 'reference') {
          const next = Math.max(0.25, Math.min(4, Number(((st.referenceDoc?.zoom ?? 1) * 1.2).toFixed(2))));
          setReferenceViewState({ zoom: next, fitMode: 'custom' });
        } else {
          zoomPanelByFactor(activePanel === 'writing' ? 'writing' : 'graph', 1.2);
        }
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        const st = useAppStore.getState();
        const activePanel = resolveActivePanel(st.layout, st.activePageKind);
        if (activePanel === 'reference') {
          const next = Math.max(0.25, Math.min(4, Number(((st.referenceDoc?.zoom ?? 1) / 1.2).toFixed(2))));
          setReferenceViewState({ zoom: next, fitMode: 'custom' });
        } else {
          zoomPanelByFactor(activePanel === 'writing' ? 'writing' : 'graph', 1 / 1.2);
        }
      } else if (e.key === '0' && !mod) {
        e.preventDefault();
        const st = useAppStore.getState();
        const activePanel = resolveActivePanel(st.layout, st.activePageKind);
        if (activePanel === 'reference') {
          setReferenceViewState({ fitMode: 'fit-page' });
        } else if (activePanel === 'writing') {
          fitWritingWidth({ preserveScroll: false });
        } else {
          fitPanelPage('graph');
        }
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
        } else if (lower === 'f') {
          e.preventDefault();
          toggleFocusMode();
        }
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) {
        return;
      }
      const { st, page, pointerMm } = getActivePageAndSlot();
      if (!page) return;
      const cd = e.clipboardData;

      // 1. Check pasted image file from OS clipboard
      const items = cd?.items ? Array.from(cd.items) : [];
      const imageItem = items.find((item) => item.type.startsWith('image/'));
      if (imageItem) {
        const file = imageItem.getAsFile();
        if (file) {
          e.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            if (!dataUrl) return;
            const img = new window.Image();
            img.onload = () => {
              const natW = Math.max(1, img.naturalWidth || 200);
              const natH = Math.max(1, img.naturalHeight || 200);
              const maxSideMm = 80;
              const aspect = natW / natH;
              const wMm = aspect >= 1 ? maxSideMm : maxSideMm * aspect;
              const hMm = aspect >= 1 ? maxSideMm / aspect : maxSideMm;
              const imgObj: ImageObject = {
                id: `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                kind: 'image',
                zIndex: page.objects.length + 1,
                createdAt: new Date().toISOString(),
                anchorSpace: 'paper',
                x: Math.max(4, Math.min((page.config.pageWidthMm ?? 210) - wMm - 4, pointerMm.xMm - wMm * 0.5)),
                y: Math.max(4, Math.min((page.config.pageHeightMm ?? 297) - hMm - 4, pointerMm.yMm - hMm * 0.5)),
                widthMm: wMm,
                heightMm: hMm,
                dataUrl,
                mimeType: file.type || 'image/png',
                naturalWidth: natW,
                naturalHeight: natH,
                opacity: 1,
                rotationDeg: 0,
              };
              addPageObjects(page.id, 'Paste image', [imgObj]);
              setSelectedObjectIds([imgObj.id]);
            };
            img.src = dataUrl;
          };
          reader.readAsDataURL(file);
          return;
        }
      }

      const plainText = cd?.getData('text/plain') ?? '';
      const hasInternalMarker =
        Boolean(st.clipboardMarkerText) && plainText.trim() === (st.clipboardMarkerText ?? '').trim();

      if (hasInternalMarker || (!plainText.trim() && st.clipboardObjects.length > 0)) {
        e.preventDefault();
        pasteClipboardObjects(page.id, pointerMm);
        return;
      }

      if (plainText.trim()) {
        e.preventDefault();
        const trimmed = plainText.trim();
        const newText: TextObject = {
          id: `txt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'text',
          zIndex: page.objects.length + 1,
          createdAt: new Date().toISOString(),
          anchorSpace: 'paper',
          x: Math.max(6, Math.min((page.config.pageWidthMm ?? 210) - 56, pointerMm.xMm - 24)),
          y: Math.max(6, Math.min((page.config.pageHeightMm ?? 297) - 18, pointerMm.yMm - 7)),
          widthMm: Math.min(110, Math.max(36, trimmed.length * 2.1 + 10)),
          heightMm: Math.max(12, Math.ceil(trimmed.split('\n').length * 6 + 4)),
          text: trimmed,
          fontSizeMm: 4.5,
          color: st.shapeSettings.strokeColor,
          backgroundColor: '#FEFEFC',
          borderColor: '#CBD5E1',
          opacity: 1,
        };
        addPageObjects(page.id, 'Paste text', [newText]);
        setSelectedObjectIds([newText.id]);
        return;
      }

      if (st.clipboardObjects.length > 0) {
        e.preventDefault();
        pasteClipboardObjects(page.id, pointerMm);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePanActive(false);
      }
    };

    const handleBlur = () => setSpacePanActive(false);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('paste', handlePaste);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [
    activeGraphPageId,
    activeModal,
    activePageKind,
    activeRuledPageId,
    addPageObjects,
    copySelectedObjects,
    cutSelectedObjects,
    deletePageObjects,
    deletePdfAnnotations,
    duplicateSelectedObjects,
    exitPresentationMode,
    findToolOpen,
    fitPanelPage,
    fitWritingWidth,
    groupSelectedObjects,
    lastEditDomain,
    notebook.pages,
    openContextMenu,
    openMenuId,
    pasteClipboardObjects,
    pdfSelectedAnnotationIds,
    redo,
    selectAllPageObjects,
    selectedObjectIds,
    setActiveGraphPage,
    setActiveModal,
    setActiveRuledPage,
    setActiveTool,
    setLayoutPreset,
    setFindToolOpen,
    setOpenMenuId,
    setReferencePage,
    setReferenceViewState,
    setSelectedObjectIds,
    setSpacePanActive,
    teaching.presentationMode,
    toggleFocusMode,
    toggleReferenceToolbarBars,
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
      {!teaching.presentationMode && !layout.focusMode && <OptionsBar />}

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
            Loading your notebook…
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
            <ErrorBoundary panelName="Workspace" onResetPanel={resetWorkspaceLayout}>
              <WorkspaceArea />
            </ErrorBoundary>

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

          {!teaching.presentationMode && !layout.focusMode && <StatusBar />}
          {!teaching.presentationMode && !layout.focusMode && <MobileViewTabBar />}

          {!teaching.presentationMode && layout.focusMode && (
            <button
              type="button"
              onClick={toggleFocusMode}
              title="Exit focus mode (F)"
              aria-label="Exit focus mode (F)"
              className="fixed bottom-4 right-4 z-50 inline-flex min-h-[40px] items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold shadow-md transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-accent)]"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Exit focus (F)</span>
            </button>
          )}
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

      <ErrorBoundary panelName="Error log">
        <ErrorLogDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="Troubleshooting">
        <DesktopTroubleshootingDialog />
      </ErrorBoundary>

      <ErrorBoundary panelName="About GraphBook Pro">
        <DesktopAboutDialog />
      </ErrorBoundary>

      <FindToolPalette
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
      />

      <ContextMenuPortal />
      <PointEditDialog />
      <ConfirmDialog />

      <PwaUpdateBanner />
      <DesktopUpdateBanner />
    </div>
  );
}
