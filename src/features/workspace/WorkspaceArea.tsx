import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeftRight, ArrowUpDown, FileText, Minimize2, Settings2 } from 'lucide-react';
import { CollapsibleSidePanel } from '../../components/CollapsibleSidePanel';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { resolveThemePalette } from '../../core/themes';
import {
  buildLayoutSpec,
  computeSplitSlotRects,
  getViewPanelPrefs,
  resolveActivePanel,
  resolveActiveWorkspaceView,
  resolveLayoutPreset,
  type LayoutSlotRect,
  type WorkspacePanelKind,
} from '../../core/workspace';
import { useAppStore } from '../../state/useAppStore';
import { PageNavigatorPanel } from '../notebooks/PageNavigatorPanel';
import { RuledPageSettingsTab } from '../paper/RuledPageSettingsTab';
import { ReferenceWorkspacePanel } from '../reference/ReferenceWorkspacePanel';
import { WORKSPACE_PANEL_REGISTRY, type BuiltinPanelId } from './panelRegistry';
import { WorkspacePanelFrame } from './WorkspacePanelFrame';

const MOBILE_BREAKPOINT_PX = 768;
const SEPARATOR_PX = 8;
const FALLBACK_SLOT_WIDTH_PX = 480;
const FALLBACK_SLOT_HEIGHT_PX = 480;

const PANEL_LABELS: Record<WorkspacePanelKind, string> = {
  graph: 'Graph',
  writing: 'Writing',
  reference: 'Reference',
  solver: 'Solver',
};

function emitPanelVisible(panelId: BuiltinPanelId) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('graphbook:panel-visible', { detail: { panelId } }));
}

export function WorkspaceArea() {
  const notebook = useAppStore((s) => s.notebook);
  const layout = useAppStore((s) => s.layout);
  const activePageKind = useAppStore((s) => s.activePageKind);
  const appearance = useAppStore((s) => s.appearance);
  const setSplitSizes = useAppStore((s) => s.setSplitSizes);
  const setReferenceSplitPct = useAppStore((s) => s.setReferenceSplitPct);
  const setLayoutPreset = useAppStore((s) => s.setLayoutPreset);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const setMobileActiveTab = useAppStore((s) => s.setMobileActiveTab);
  const swapSplitSides = useAppStore((s) => s.swapSplitSides);
  const toggleMaximizedPanel = useAppStore((s) => s.toggleMaximizedPanel);
  const resetActiveSplitRatio = useAppStore((s) => s.resetActiveSplitRatio);
  const resetWorkspaceLayout = useAppStore((s) => s.resetWorkspaceLayout);
  const updateViewPanelPrefs = useAppStore((s) => s.updateViewPanelPrefs);

  const palette = resolveThemePalette(appearance);
  const preset = resolveLayoutPreset(layout);
  const activeView = resolveActiveWorkspaceView(layout);
  const layoutSpec = useMemo(() => buildLayoutSpec(layout), [layout]);
  const activePanel = resolveActivePanel(layout, activePageKind);
  const sidePrefs = getViewPanelPrefs(layout, activeView);
  const focusMode = Boolean(layout.focusMode);
  const isRefSplit = preset === 'reference-writing' || preset === 'reference-graph';
  const isMaximized = Boolean(layout.maximizedPanel);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(() => ({
    width:
      typeof window !== 'undefined' && Number.isFinite(window.innerWidth) && window.innerWidth > 0
        ? Math.max(320, window.innerWidth)
        : 1280,
    height:
      typeof window !== 'undefined' && Number.isFinite(window.innerHeight) && window.innerHeight > 0
        ? Math.max(320, window.innerHeight - 120)
        : 720,
  }));

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < MOBILE_BREAKPOINT_PX : false,
  );

  const dragPointerIdRef = useRef<number | null>(null);

  const lastGoodRectRef = useRef<Record<WorkspacePanelKind, { width: number; height: number }>>({
    graph: { width: FALLBACK_SLOT_WIDTH_PX, height: FALLBACK_SLOT_HEIGHT_PX },
    writing: { width: FALLBACK_SLOT_WIDTH_PX, height: FALLBACK_SLOT_HEIGHT_PX },
    solver: { width: FALLBACK_SLOT_WIDTH_PX, height: FALLBACK_SLOT_HEIGHT_PX },
    reference: { width: FALLBACK_SLOT_WIDTH_PX, height: FALLBACK_SLOT_HEIGHT_PX },
  });

  const prevVisibleRef = useRef<Record<WorkspacePanelKind, boolean>>({
    graph: false,
    writing: false,
    solver: false,
    reference: false,
  });

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT_PX);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Measure workspace stage; ignore 0-size resize events and preserve last good size
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) return;
      if (rect.width <= 0 || rect.height <= 0) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      setStageSize((prev) =>
        Math.abs(prev.width - w) < 1 && Math.abs(prev.height - h) < 1
          ? prev
          : { width: w, height: h },
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleResetGraphPanel = useCallback(() => {
    resetWorkspaceLayout();
    emitPanelVisible('graph');
  }, [resetWorkspaceLayout]);

  const handleResetWritingPanel = useCallback(() => {
    resetWorkspaceLayout();
    emitPanelVisible('writing');
  }, [resetWorkspaceLayout]);

  const handleResetSolverPanel = useCallback(() => {
    resetWorkspaceLayout();
    emitPanelVisible('solver');
  }, [resetWorkspaceLayout]);

  const handleResetReferencePanel = useCallback(() => {
    resetWorkspaceLayout();
    emitPanelVisible('reference');
  }, [resetWorkspaceLayout]);

  // Compute exact geometry for all 4 persistently mounted panels from ONE data-driven spec
  const computed = useMemo(() => {
    if (isMobile) {
      const mobileCandidates = layoutSpec.panels;
      const selected: WorkspacePanelKind = (mobileCandidates as ReadonlyArray<WorkspacePanelKind>).includes(
        layout.mobileActiveTab,
      )
        ? layout.mobileActiveTab
        : mobileCandidates[0];
      return computeSplitSlotRects(
        { orientation: 'horizontal', panels: [selected], firstPct: 100 },
        stageSize.width,
        stageSize.height,
        SEPARATOR_PX,
        lastGoodRectRef.current,
      );
    }

    return computeSplitSlotRects(
      layoutSpec,
      stageSize.width,
      stageSize.height,
      SEPARATOR_PX,
      lastGoodRectRef.current,
    );
  }, [isMobile, layout.mobileActiveTab, layoutSpec, stageSize.height, stageSize.width]);

  // Cache last positive sizes and notify newly visible panels to re-measure & redraw every canvas layer
  useEffect(() => {
    const ids: WorkspacePanelKind[] = ['graph', 'writing', 'solver', 'reference'];
    const becameVisible: WorkspacePanelKind[] = [];
    for (const id of ids) {
      const rect = computed.slots[id];
      if (rect.visible && rect.width > 0 && rect.height > 0) {
        lastGoodRectRef.current[id] = { width: rect.width, height: rect.height };
      }
      if (rect.visible && !prevVisibleRef.current[id]) {
        becameVisible.push(id);
      }
      prevVisibleRef.current[id] = rect.visible;
    }
    if (becameVisible.length > 0) {
      const raf = window.requestAnimationFrame(() => {
        for (const id of becameVisible) {
          emitPanelVisible(id);
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [computed.slots]);

  // Emit re-measure whenever split ratio/stage size shifts so canvases stay razor-sharp
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      for (const id of layoutSpec.panels) {
        emitPanelVisible(id);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [layoutSpec.firstPct, layoutSpec.orientation, layoutSpec.panels, stageSize.width, stageSize.height]);

  const applyFirstPanelPct = useCallback(
    (pct: number) => {
      const clamped = Math.max(20, Math.min(80, Math.round(pct * 10) / 10));
      if (layoutSpec.panels.length !== 2) return;
      const [first] = layoutSpec.panels;
      if (isRefSplit) {
        const refPct = first === 'reference' ? clamped : Math.round((100 - clamped) * 10) / 10;
        setReferenceSplitPct(refPct);
      } else {
        const graphPct = first === 'graph' ? clamped : Math.round((100 - clamped) * 10) / 10;
        setSplitSizes(graphPct, Math.round((100 - graphPct) * 10) / 10);
      }
    },
    [isRefSplit, layoutSpec.panels, setReferenceSplitPct, setSplitSizes],
  );

  const handleSeparatorPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragPointerIdRef.current = e.pointerId;
  }, []);

  const handleSeparatorPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragPointerIdRef.current !== e.pointerId) return;
      const el = stageRef.current;
      if (!el || !computed.separator) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const pct =
        computed.separator.orientation === 'vertical'
          ? ((e.clientX - rect.left) / rect.width) * 100
          : ((e.clientY - rect.top) / rect.height) * 100;
      applyFirstPanelPct(pct);
    },
    [applyFirstPanelPct, computed.separator],
  );

  const handleSeparatorPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragPointerIdRef.current === e.pointerId) {
        dragPointerIdRef.current = null;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        window.requestAnimationFrame(() => {
          for (const id of layoutSpec.panels) {
            emitPanelVisible(id);
          }
        });
      }
    },
    [layoutSpec.panels],
  );

  const handleSeparatorKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const sep = computed.separator;
      if (!sep) return;
      const isDec =
        (sep.orientation === 'vertical' && e.key === 'ArrowLeft') ||
        (sep.orientation === 'horizontal' && e.key === 'ArrowUp');
      const isInc =
        (sep.orientation === 'vertical' && e.key === 'ArrowRight') ||
        (sep.orientation === 'horizontal' && e.key === 'ArrowDown');
      if (isDec || isInc) {
        e.preventDefault();
        applyFirstPanelPct(sep.valueNow + (isDec ? -3 : 3));
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        resetActiveSplitRatio();
      }
    },
    [applyFirstPanelPct, computed.separator, resetActiveSplitRatio],
  );

  const graphDef = WORKSPACE_PANEL_REGISTRY.graph;
  const writingDef = WORKSPACE_PANEL_REGISTRY.writing;
  const solverDef = WORKSPACE_PANEL_REGISTRY.solver;

  const isSplitVisible = !isMobile && layoutSpec.panels.length === 2;

  const slotStyle = (id: WorkspacePanelKind, rect: LayoutSlotRect): CSSProperties => {
    const isActive = rect.visible && activePanel === id && isSplitVisible;
    return {
      position: 'absolute',
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      visibility: rect.visible ? 'visible' : 'hidden',
      opacity: rect.visible ? 1 : 0,
      pointerEvents: rect.visible ? 'auto' : 'none',
      zIndex: rect.visible ? (isActive ? 12 : 10) : 0,
      boxShadow: isActive ? `inset 0 0 0 2px ${palette.accent}` : undefined,
    };
  };

  // Show side panel cleanly in standard desktop booklet views (and mobile Writing sheet)
  const showDesktopSidePanel =
    !isMobile &&
    !focusMode &&
    !isMaximized &&
    (activePanel === 'writing' || activePanel === 'graph') &&
    preset !== 'reference-only';

  const showMobileWritingSheet =
    isMobile &&
    layout.mobileActiveTab === 'writing' &&
    !focusMode &&
    getViewPanelPrefs(layout, 'writing').sidePanelOpen;

  const sidePanelViewKey = isMobile
    ? 'writing'
    : activePanel === 'writing'
      ? 'writing'
      : activeView;
  const activeSidePrefs = getViewPanelPrefs(layout, sidePanelViewKey);

  const mobileTabs = layoutSpec.panels;
  const canToggleRefMaximize =
    isSplitVisible || (isMaximized && layout.maximizedPanel === 'reference');

  return (
    <main
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:flex-row"
      style={{ backgroundColor: palette.deskBg }}
      aria-label="Mathematics graph booklet workspace"
    >
      {/* Mobile (< 768px) tab bar for the panels in the current layout */}
      {isMobile && mobileTabs.length > 1 && (
        <div
          role="tablist"
          aria-label="Layout panels"
          className="flex shrink-0 border-b"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
          }}
        >
          {mobileTabs.map((panelId) => {
            const selected =
              layout.mobileActiveTab === panelId ||
              (!(mobileTabs as ReadonlyArray<WorkspacePanelKind>).includes(layout.mobileActiveTab) &&
                panelId === mobileTabs[0]);
            return (
              <button
                key={panelId}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setMobileActiveTab(panelId)}
                className="min-h-[44px] flex-1 border-b-2 px-3 py-2 text-sm font-bold transition-colors"
                style={{
                  borderColor: selected ? palette.accent : 'transparent',
                  color: selected ? palette.accent : palette.textMuted,
                }}
              >
                {PANEL_LABELS[panelId]}
              </button>
            );
          })}
        </div>
      )}

      {/* Persistent non-remounting stage: ALL 4 full panels stay mounted, never display:none */}
      <div
        ref={stageRef}
        className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
        style={{ backgroundColor: palette.deskBg }}
      >
        {/* Slot 1: Graph Page (full single-view copy) */}
        <div
          key="graph-slot"
          data-panel-slot="graph"
          data-panel-active={activePanel === 'graph' ? 'true' : 'false'}
          aria-hidden={!computed.slots.graph.visible}
          onPointerDown={() => setActivePanel('graph')}
          style={slotStyle('graph', computed.slots.graph)}
        >
          <ErrorBoundary panelName="Graph page" onResetPanel={handleResetGraphPanel}>
            <WorkspacePanelFrame
              panelId="graph"
              title={graphDef.title}
              palette={palette}
              canHide={!isMobile && isSplitVisible}
              isSoleVisible={!isMobile && isMaximized && layout.maximizedPanel === 'graph'}
              isActivePanel={activePanel === 'graph'}
              isMaximized={isMaximized && layout.maximizedPanel === 'graph'}
              onToggleMaximize={() => toggleMaximizedPanel('graph')}
              onHide={() =>
                setLayoutPreset(
                  preset === 'reference-graph'
                    ? 'reference-only'
                    : preset === 'graph-solver'
                      ? 'graph-writing'
                      : 'writing-only',
                )
              }
              onRestoreBoth={() => toggleMaximizedPanel('graph')}
            >
              {graphDef.render(notebook)}
            </WorkspacePanelFrame>
          </ErrorBoundary>
        </div>

        {/* Slot 2: Writing Page (full single-view copy) */}
        <div
          key="writing-slot"
          data-panel-slot="writing"
          data-panel-active={activePanel === 'writing' ? 'true' : 'false'}
          aria-hidden={!computed.slots.writing.visible}
          onPointerDown={() => setActivePanel('writing')}
          style={slotStyle('writing', computed.slots.writing)}
        >
          <ErrorBoundary panelName="Writing page" onResetPanel={handleResetWritingPanel}>
            <WorkspacePanelFrame
              panelId="writing"
              title={writingDef.title}
              palette={palette}
              canHide={!isMobile && isSplitVisible}
              isSoleVisible={!isMobile && isMaximized && layout.maximizedPanel === 'writing'}
              isActivePanel={activePanel === 'writing'}
              isMaximized={isMaximized && layout.maximizedPanel === 'writing'}
              onToggleMaximize={() => toggleMaximizedPanel('writing')}
              onHide={() =>
                setLayoutPreset(
                  preset === 'reference-writing' ? 'reference-only' : 'graph-only',
                )
              }
              onRestoreBoth={() => toggleMaximizedPanel('writing')}
            >
              {writingDef.render(notebook)}
            </WorkspacePanelFrame>
          </ErrorBoundary>
        </div>

        {/* Slot 3: Solver Panel (full single-view copy with header) */}
        <div
          key="solver-slot"
          data-panel-slot="solver"
          data-panel-active={activePanel === 'solver' ? 'true' : 'false'}
          aria-hidden={!computed.slots.solver.visible}
          onPointerDown={() => setActivePanel('solver')}
          style={slotStyle('solver', computed.slots.solver)}
        >
          <ErrorBoundary panelName="Solver panel" onResetPanel={handleResetSolverPanel}>
            <section
              aria-label="Solver panel"
              className="flex h-full w-full min-h-0 min-w-0 flex-col overflow-hidden"
              style={{ backgroundColor: palette.surfaceBg }}
            >
              <div
                onDoubleClick={() => toggleMaximizedPanel('solver')}
                title="Double-click header to maximise or restore panel"
                className="flex h-11 shrink-0 cursor-pointer items-center justify-between gap-2 border-b px-2.5 select-none"
                style={{
                  backgroundColor:
                    activePanel === 'solver' && isSplitVisible
                      ? palette.surfaceBg
                      : palette.surfaceAltBg,
                  borderColor:
                    activePanel === 'solver' && isSplitVisible
                      ? palette.accent
                      : palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                <span
                  className="truncate text-xs font-bold tracking-wide"
                  style={{ color: activePanel === 'solver' ? palette.accent : palette.textPrimary }}
                >
                  {solverDef.title}
                </span>
                {isMaximized && layout.maximizedPanel === 'solver' && (
                  <button
                    type="button"
                    onClick={() => toggleMaximizedPanel('solver')}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded px-2 text-xs font-bold hover:opacity-80"
                    style={{ color: palette.accent }}
                  >
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restore</span>
                  </button>
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">{solverDef.render(notebook)}</div>
            </section>
          </ErrorBoundary>
        </div>

        {/* Slot 4: Reference PDF Panel (full single-view copy, stays mounted so PDF never reloads!) */}
        <div
          key="reference-slot"
          data-panel-slot="reference"
          data-panel-active={activePanel === 'reference' ? 'true' : 'false'}
          aria-hidden={!computed.slots.reference.visible}
          onPointerDown={() => setActivePanel('reference')}
          style={slotStyle('reference', computed.slots.reference)}
        >
          <ErrorBoundary panelName="Reference PDF" onResetPanel={handleResetReferencePanel}>
            <ReferenceWorkspacePanel
              panelFullscreen={isMaximized && layout.maximizedPanel === 'reference'}
              onTogglePanelFullscreen={
                canToggleRefMaximize
                  ? () => toggleMaximizedPanel('reference')
                  : undefined
              }
              isActivePanel={activePanel === 'reference'}
            />
          </ErrorBoundary>
        </div>

        {/* Interactive resize divider: drag to resize, double-click for 50/50, button to swap sides */}
        {computed.separator && (
          <div
            role="separator"
            tabIndex={0}
            aria-orientation={computed.separator.orientation}
            aria-label="Resize split panels (double-click to reset to 50/50)"
            aria-valuenow={computed.separator.valueNow}
            aria-valuemin={computed.separator.valueMin}
            aria-valuemax={computed.separator.valueMax}
            title="Drag to resize · Double-click to reset to 50/50"
            onPointerDown={handleSeparatorPointerDown}
            onPointerMove={handleSeparatorPointerMove}
            onPointerUp={handleSeparatorPointerUp}
            onPointerCancel={handleSeparatorPointerUp}
            onDoubleClick={resetActiveSplitRatio}
            onKeyDown={handleSeparatorKeyDown}
            className={`absolute z-30 flex touch-none select-none items-center justify-center focus-visible:outline-2 focus-visible:outline-[var(--gb-accent)] ${
              computed.separator.orientation === 'vertical'
                ? 'cursor-col-resize'
                : 'cursor-row-resize'
            }`}
            style={{
              left: computed.separator.left,
              top: computed.separator.top,
              width: computed.separator.width,
              height: computed.separator.height,
              backgroundColor: palette.borderColor,
            }}
          >
            <div
              aria-hidden="true"
              className={
                computed.separator.orientation === 'vertical'
                  ? 'h-10 w-[2px] rounded-full'
                  : 'h-[2px] w-10 rounded-full'
              }
              style={{ backgroundColor: palette.textMuted }}
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                swapSplitSides();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              title="Swap panel sides"
              aria-label="Swap panel sides"
              className="absolute inline-flex h-7 w-7 items-center justify-center rounded-full border shadow-sm transition-transform hover:scale-105"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
                top: computed.separator.orientation === 'vertical' ? '50%' : undefined,
                left: computed.separator.orientation === 'horizontal' ? '50%' : undefined,
                transform:
                  computed.separator.orientation === 'vertical'
                    ? 'translateY(-50%)'
                    : 'translateX(-50%)',
              }}
            >
              {computed.separator.orientation === 'vertical' ? (
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Right collapsible side panel (Pages / Ruled Page Settings) */}
      {(showDesktopSidePanel || showMobileWritingSheet) && (
        <ErrorBoundary panelName="Pages side panel" onResetPanel={resetWorkspaceLayout}>
          <CollapsibleSidePanel
            ariaLabel={sidePanelViewKey === 'writing' ? 'Writing side panel' : 'Pages side panel'}
            tabs={
              sidePanelViewKey === 'writing'
                ? [
                    {
                      id: 'pages',
                      label: 'Pages',
                      icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
                    },
                    {
                      id: 'settings',
                      label: 'Page settings',
                      icon: <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />,
                    },
                  ]
                : [
                    {
                      id: 'pages',
                      label: 'Pages',
                      icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
                    },
                  ]
            }
            activeTabId={activeSidePrefs.activeTab}
            isOpen={activeSidePrefs.sidePanelOpen}
            widthPx={activeSidePrefs.sidePanelWidthPx}
            palette={palette}
            onSelectTab={(tabId) => updateViewPanelPrefs(sidePanelViewKey, { activeTab: tabId })}
            onToggleOpen={(open) => updateViewPanelPrefs(sidePanelViewKey, { sidePanelOpen: open })}
            onResizeWidth={(w) => updateViewPanelPrefs(sidePanelViewKey, { sidePanelWidthPx: w })}
          >
            {sidePanelViewKey === 'writing' && activeSidePrefs.activeTab === 'settings' ? (
              <RuledPageSettingsTab palette={palette} />
            ) : (
              <PageNavigatorPanel
                palette={palette}
                filterKind={sidePanelViewKey === 'writing' ? 'ruled' : 'all'}
                defaultAddKind={sidePanelViewKey === 'writing' ? 'ruled' : 'graph'}
              />
            )}
          </CollapsibleSidePanel>
        </ErrorBoundary>
      )}
    </main>
  );
}
