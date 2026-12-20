import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Group,
  Panel,
  Separator,
  type Layout,
  type PanelImperativeHandle,
} from 'react-resizable-panels';
import { FileText, Settings2 } from 'lucide-react';
import { CollapsibleSidePanel } from '../../components/CollapsibleSidePanel';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { resolveThemePalette } from '../../core/themes';
import {
  getViewPanelPrefs,
  resolveActiveWorkspaceView,
} from '../../core/workspace';
import { useAppStore } from '../../state/useAppStore';
import { PageNavigatorPanel } from '../notebooks/PageNavigatorPanel';
import { RuledPageSettingsTab } from '../paper/RuledPageSettingsTab';
import { ReferenceWorkspacePanel } from '../reference/ReferenceWorkspacePanel';
import { WORKSPACE_PANEL_REGISTRY } from './panelRegistry';
import {
  CollapsedPanelRestoreStrip,
  WorkspacePanelFrame,
} from './WorkspacePanelFrame';

const MOBILE_BREAKPOINT_PX = 768;

export function WorkspaceArea() {
  const notebook = useAppStore((s) => s.notebook);
  const layout = useAppStore((s) => s.layout);
  const appearance = useAppStore((s) => s.appearance);
  const setSplitSizes = useAppStore((s) => s.setSplitSizes);
  const setPanelHidden = useAppStore((s) => s.setPanelHidden);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const setMobileActiveTab = useAppStore((s) => s.setMobileActiveTab);
  const setReferenceBookletFocus = useAppStore((s) => s.setReferenceBookletFocus);
  const setReferenceSplitPct = useAppStore((s) => s.setReferenceSplitPct);
  const resetWorkspaceLayout = useAppStore((s) => s.resetWorkspaceLayout);
  const updateViewPanelPrefs = useAppStore((s) => s.updateViewPanelPrefs);

  const palette = resolveThemePalette(appearance);
  const activeView = resolveActiveWorkspaceView(layout);
  const sidePrefs = getViewPanelPrefs(layout, activeView);
  const focusMode = Boolean(layout.focusMode);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const graphPanelRef = useRef<PanelImperativeHandle | null>(null);
  const writingPanelRef = useRef<PanelImperativeHandle | null>(null);

  const [refPanelFullscreen, setRefPanelFullscreen] = useState(false);

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < MOBILE_BREAKPOINT_PX : false,
  );

  useEffect(() => {
    const check = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT_PX);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const referenceOpen = Boolean(layout.referenceOpen);
  const referenceLayout = layout.referenceLayout ?? 'pdf-left';
  const referenceBookletFocus = layout.referenceBookletFocus ?? 'graph';
  const referenceSplitPct = layout.referenceSplitPct ?? 45;

  // Reset local panel fullscreen if user closes Reference workspace
  useEffect(() => {
    if (!referenceOpen && refPanelFullscreen) {
      setRefPanelFullscreen(false);
    }
  }, [referenceOpen, refPanelFullscreen]);

  // Synchronise imperative panel collapse/expand with store layout state (standard booklet view)
  useEffect(() => {
    if (isMobile || referenceOpen) return;
    const g = graphPanelRef.current;
    const w = writingPanelRef.current;
    if (!g || !w) return;

    if (layout.hiddenPanels.graph && !layout.hiddenPanels.writing) {
      if (!g.isCollapsed()) g.collapse();
      if (w.isCollapsed()) w.expand();
    } else if (!layout.hiddenPanels.graph && layout.hiddenPanels.writing) {
      if (!w.isCollapsed()) w.collapse();
      if (g.isCollapsed()) g.expand();
    } else if (!layout.hiddenPanels.graph && !layout.hiddenPanels.writing) {
      if (g.isCollapsed()) g.expand();
      if (w.isCollapsed()) w.expand();
    }
  }, [isMobile, referenceOpen, layout.hiddenPanels.graph, layout.hiddenPanels.writing]);

  const graphDef = WORKSPACE_PANEL_REGISTRY.graph;
  const writingDef = WORKSPACE_PANEL_REGISTRY.writing;
  const solverDef = WORKSPACE_PANEL_REGISTRY.solver;
  const refDef = WORKSPACE_PANEL_REGISTRY.reference;
  const isGraphAndSolver = layout.viewMode === 'graph-and-solver';
  const rightDef = isGraphAndSolver ? solverDef : writingDef;

  const renderReferenceNode = () => (
    <ErrorBoundary panelName="Reference PDF">
      <ReferenceWorkspacePanel
        panelFullscreen={refPanelFullscreen}
        onTogglePanelFullscreen={() => setRefPanelFullscreen((prev) => !prev)}
      />
    </ErrorBoundary>
  );

  // Mobile (< 768px): Graph, Writing/Solver and PDF tabs with zero sideways page scrolling
  if (isMobile) {
    const activeTab = layout.mobileActiveTab;
    const secondTabKey = isGraphAndSolver ? 'solver' : 'writing';
    const isSecondTabActive = activeTab === secondTabKey;

    const renderMobileWritingSideSheet = () => {
      if (activeTab !== 'writing' || focusMode) return null;
      const wPrefs = getViewPanelPrefs(layout, 'writing');
      if (!wPrefs.sidePanelOpen) return null;
      return (
        <CollapsibleSidePanel
          ariaLabel="Writing side panel"
          tabs={[
            { id: 'pages', label: 'Pages', icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" /> },
            { id: 'settings', label: 'Page settings', icon: <Settings2 className="h-3.5 w-3.5" aria-hidden="true" /> },
          ]}
          activeTabId={wPrefs.activeTab}
          isOpen={wPrefs.sidePanelOpen}
          widthPx={wPrefs.sidePanelWidthPx}
          palette={palette}
          onSelectTab={(tabId) => updateViewPanelPrefs('writing', { activeTab: tabId })}
          onToggleOpen={(open) => updateViewPanelPrefs('writing', { sidePanelOpen: open })}
          onResizeWidth={(w) => updateViewPanelPrefs('writing', { sidePanelWidthPx: w })}
        >
          {wPrefs.activeTab === 'settings' ? (
            <RuledPageSettingsTab palette={palette} />
          ) : (
            <PageNavigatorPanel palette={palette} filterKind="ruled" defaultAddKind="ruled" />
          )}
        </CollapsibleSidePanel>
      );
    };

    return (
      <main
        ref={containerRef}
        className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        style={{ backgroundColor: palette.deskBg }}
      >
        <div
          role="tablist"
          aria-label="Booklet pages"
          className="flex shrink-0 border-b"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'graph'}
            onClick={() => setMobileActiveTab('graph')}
            className="min-h-[44px] flex-1 border-b-2 px-3 py-2 text-sm font-bold transition-colors"
            style={{
              borderColor: activeTab === 'graph' ? palette.accent : 'transparent',
              color: activeTab === 'graph' ? palette.accent : palette.textMuted,
            }}
          >
            {graphDef.shortTitle}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isSecondTabActive}
            onClick={() => setMobileActiveTab(secondTabKey)}
            className="min-h-[44px] flex-1 border-b-2 px-3 py-2 text-sm font-bold transition-colors"
            style={{
              borderColor: isSecondTabActive ? palette.accent : 'transparent',
              color: isSecondTabActive ? palette.accent : palette.textMuted,
            }}
          >
            {rightDef.shortTitle}
          </button>
          {referenceOpen && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'reference'}
              onClick={() => setMobileActiveTab('reference')}
              className="min-h-[44px] flex-1 border-b-2 px-3 py-2 text-sm font-bold transition-colors"
              style={{
                borderColor: activeTab === 'reference' ? palette.accent : 'transparent',
                color: activeTab === 'reference' ? palette.accent : palette.textMuted,
              }}
            >
              {refDef.shortTitle}
            </button>
          )}
        </div>

        {/* Keep views mounted inside relative stack so switching tabs loses nothing */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            role="tabpanel"
            aria-label={graphDef.title}
            className={`absolute inset-0 ${activeTab === 'graph' ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'}`}
          >
            <WorkspacePanelFrame
              panelId="graph"
              title={graphDef.title}
              palette={palette}
              canHide={false}
              isSoleVisible={false}
              onHide={() => {}}
              onRestoreBoth={() => setViewMode('split')}
            >
              {graphDef.render(notebook)}
            </WorkspacePanelFrame>
          </div>

          {!isGraphAndSolver ? (
            <div
              role="tabpanel"
              aria-label={writingDef.title}
              className={`absolute inset-0 ${activeTab === 'writing' ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'}`}
            >
              <WorkspacePanelFrame
                panelId="writing"
                title={writingDef.title}
                palette={palette}
                canHide={false}
                isSoleVisible={false}
                onHide={() => {}}
                onRestoreBoth={() => setViewMode('split')}
              >
                {writingDef.render(notebook)}
              </WorkspacePanelFrame>
            </div>
          ) : (
            <div
              role="tabpanel"
              aria-label={solverDef.title}
              className={`absolute inset-0 ${activeTab === 'solver' ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'}`}
            >
              {solverDef.render(notebook)}
            </div>
          )}

          {referenceOpen && (
            <div
              role="tabpanel"
              aria-label={refDef.title}
              className={`absolute inset-0 ${activeTab === 'reference' ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'}`}
            >
              {renderReferenceNode()}
            </div>
          )}
        </div>
        {renderMobileWritingSideSheet()}
      </main>
    );
  }

  // Desktop & Tablet with Reference PDF Workspace open
  if (referenceOpen) {
    // Layouts 4 & 5 (+ fullscreen toggle): PDF only or Full Annotation Studio
    if (refPanelFullscreen || referenceLayout === 'pdf-only' || referenceLayout === 'pdf-annotate') {
      return (
        <main
          ref={containerRef}
          className="flex min-h-0 min-w-0 flex-1 items-stretch overflow-hidden"
          style={{ backgroundColor: palette.deskBg }}
          aria-label="Reference PDF workspace"
        >
          <div className="min-h-0 min-w-0 flex-1">{renderReferenceNode()}</div>
        </main>
      );
    }

    // Layout 3: PDF with both pages side by side (PDF | Graph | Writing)
    if (referenceLayout === 'pdf-both-pages') {
      const refSize = Math.max(22, Math.min(50, referenceSplitPct));
      const rem = (100 - refSize) / 2;
      return (
        <main
          ref={containerRef}
          className="flex min-h-0 min-w-0 flex-1 items-stretch overflow-hidden"
          style={{ backgroundColor: palette.deskBg }}
          aria-label="Reference PDF with both booklet pages"
        >
          <Group
            key="ref-both-pages"
            orientation="horizontal"
            defaultLayout={{ reference: refSize, graph: rem, writing: rem }}
            onLayoutChanged={(nextLayout, meta) => {
              if (!meta.isUserInteraction) return;
              if (typeof nextLayout.reference === 'number') {
                setReferenceSplitPct(nextLayout.reference);
              }
            }}
            className="min-h-0 min-w-0 flex-1"
          >
            <Panel id="reference" minSize="22%">
              {renderReferenceNode()}
            </Panel>

            <Separator
              aria-label="Resize PDF and Graph page"
              className="relative z-10 flex w-[6px] shrink-0 cursor-col-resize items-center justify-center"
              style={{ backgroundColor: palette.borderColor }}
            >
              <div
                aria-hidden="true"
                className="h-8 w-[2px] rounded-full"
                style={{ backgroundColor: palette.textMuted }}
              />
            </Separator>

            <Panel id="graph" minSize="20%">
              <WorkspacePanelFrame
                panelId="graph"
                title={graphDef.title}
                palette={palette}
                canHide={false}
                isSoleVisible={false}
                onHide={() => {}}
                onRestoreBoth={() => {}}
              >
                {graphDef.render(notebook)}
              </WorkspacePanelFrame>
            </Panel>

            <Separator
              aria-label="Resize Graph and Writing page"
              className="relative z-10 flex w-[6px] shrink-0 cursor-col-resize items-center justify-center"
              style={{ backgroundColor: palette.borderColor }}
            >
              <div
                aria-hidden="true"
                className="h-8 w-[2px] rounded-full"
                style={{ backgroundColor: palette.textMuted }}
              />
            </Separator>

            <Panel id="writing" minSize="20%">
              {isGraphAndSolver ? (
                solverDef.render(notebook)
              ) : (
                <WorkspacePanelFrame
                  panelId="writing"
                  title={writingDef.title}
                  palette={palette}
                  canHide={false}
                  isSoleVisible={false}
                  onHide={() => {}}
                  onRestoreBoth={() => {}}
                >
                  {writingDef.render(notebook)}
                </WorkspacePanelFrame>
              )}
            </Panel>
          </Group>
        </main>
      );
    }

    // Layout 2: PDF above booklet (PDF on top, Graph + Writing split below)
    if (referenceLayout === 'pdf-above') {
      const topSize = Math.max(25, Math.min(72, referenceSplitPct));
      return (
        <main
          ref={containerRef}
          className="flex min-h-0 min-w-0 flex-1 items-stretch overflow-hidden"
          style={{ backgroundColor: palette.deskBg }}
          aria-label="Reference PDF above booklet"
        >
          <Group
            key="ref-above"
            orientation="vertical"
            defaultLayout={{ reference: topSize, booklet: 100 - topSize }}
            onLayoutChanged={(nextLayout, meta) => {
              if (!meta.isUserInteraction) return;
              if (typeof nextLayout.reference === 'number') {
                setReferenceSplitPct(nextLayout.reference);
              }
            }}
            className="min-h-0 min-w-0 flex-1"
          >
            <Panel id="reference" minSize="24%">
              {renderReferenceNode()}
            </Panel>

            <Separator
              aria-label="Resize PDF and booklet height"
              className="relative z-10 flex h-[6px] shrink-0 cursor-row-resize items-center justify-center"
              style={{ backgroundColor: palette.borderColor }}
            >
              <div
                aria-hidden="true"
                className="h-[2px] w-8 rounded-full"
                style={{ backgroundColor: palette.textMuted }}
              />
            </Separator>

            <Panel id="booklet" minSize="24%">
              <Group
                orientation="horizontal"
                defaultLayout={{ graph: 50, writing: 50 }}
                className="h-full min-h-0 min-w-0 flex-1"
              >
                <Panel id="graph" defaultSize="50%" minSize="22%">
                  <WorkspacePanelFrame
                    panelId="graph"
                    title={graphDef.title}
                    palette={palette}
                    canHide={false}
                    isSoleVisible={false}
                    onHide={() => {}}
                    onRestoreBoth={() => {}}
                  >
                    {graphDef.render(notebook)}
                  </WorkspacePanelFrame>
                </Panel>

                <Separator
                  aria-label="Resize Graph and Writing panels"
                  className="relative z-10 flex w-[6px] shrink-0 cursor-col-resize items-center justify-center"
                  style={{ backgroundColor: palette.borderColor }}
                >
                  <div
                    aria-hidden="true"
                    className="h-8 w-[2px] rounded-full"
                    style={{ backgroundColor: palette.textMuted }}
                  />
                </Separator>

                <Panel id="writing" defaultSize="50%" minSize="22%">
                  {isGraphAndSolver ? (
                    solverDef.render(notebook)
                  ) : (
                    <WorkspacePanelFrame
                      panelId="writing"
                      title={writingDef.title}
                      palette={palette}
                      canHide={false}
                      isSoleVisible={false}
                      onHide={() => {}}
                      onRestoreBoth={() => {}}
                    >
                      {writingDef.render(notebook)}
                    </WorkspacePanelFrame>
                  )}
                </Panel>
              </Group>
            </Panel>
          </Group>
        </main>
      );
    }

    // Layout 1 (default): PDF left beside Graph or Writing page (quick page switcher on right)
    return (
      <main
        ref={containerRef}
        className="flex min-h-0 min-w-0 flex-1 items-stretch overflow-hidden"
        style={{ backgroundColor: palette.deskBg }}
        aria-label="Reference PDF beside booklet page"
      >
        <Group
          key="ref-left"
          orientation="horizontal"
          defaultLayout={{ reference: referenceSplitPct, booklet: 100 - referenceSplitPct }}
          onLayoutChanged={(nextLayout, meta) => {
            if (!meta.isUserInteraction) return;
            if (typeof nextLayout.reference === 'number') {
              setReferenceSplitPct(nextLayout.reference);
            }
          }}
          className="min-h-0 min-w-0 flex-1"
        >
          <Panel id="reference" minSize="25%">
            {renderReferenceNode()}
          </Panel>

          <Separator
            aria-label="Resize Reference PDF and booklet panel"
            className="relative z-10 flex w-[6px] shrink-0 cursor-col-resize items-center justify-center"
            style={{ backgroundColor: palette.borderColor }}
          >
            <div
              aria-hidden="true"
              className="h-8 w-[2px] rounded-full"
              style={{ backgroundColor: palette.textMuted }}
            />
          </Separator>

          <Panel id="booklet" minSize="25%">
            <div className="flex h-full min-h-0 flex-col">
              <div
                className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                }}
              >
                <div className="flex items-center gap-1" role="tablist" aria-label="Booklet page beside PDF">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={referenceBookletFocus === 'graph' && !isGraphAndSolver}
                    onClick={() => {
                      if (isGraphAndSolver) setViewMode('split');
                      setReferenceBookletFocus('graph');
                    }}
                    className="min-h-[32px] whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
                    style={
                      referenceBookletFocus === 'graph' && !isGraphAndSolver
                        ? { backgroundColor: palette.accent, color: palette.accentContrast }
                        : { color: palette.textPrimary }
                    }
                  >
                    Graph page
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={referenceBookletFocus === 'writing' && !isGraphAndSolver}
                    onClick={() => {
                      if (isGraphAndSolver) setViewMode('split');
                      setReferenceBookletFocus('writing');
                    }}
                    className="min-h-[32px] whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
                    style={
                      referenceBookletFocus === 'writing' && !isGraphAndSolver
                        ? { backgroundColor: palette.accent, color: palette.accentContrast }
                        : { color: palette.textPrimary }
                    }
                  >
                    Writing page
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isGraphAndSolver}
                    onClick={() => setViewMode(isGraphAndSolver ? 'split' : 'graph-and-solver')}
                    className="min-h-[32px] whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
                    style={
                      isGraphAndSolver
                        ? { backgroundColor: palette.accent, color: palette.accentContrast }
                        : { color: palette.textPrimary }
                    }
                  >
                    Solver
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden">
                {isGraphAndSolver
                  ? solverDef.render(notebook)
                  : referenceBookletFocus === 'writing'
                    ? writingDef.render(notebook)
                    : graphDef.render(notebook)}
              </div>
            </div>
          </Panel>
        </Group>
      </main>
    );
  }

  // Standard Booklet View (no Reference panel open)
  const bothHidden = layout.hiddenPanels.graph && layout.hiddenPanels.writing;

  if (bothHidden) {
    return (
      <main
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
        style={{ backgroundColor: palette.deskBg, color: palette.textPrimary }}
      >
        <p className="text-base font-bold">Both pages are currently hidden</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => setPanelHidden('graph', false)}
            className="min-h-[44px] rounded px-4 py-2 text-sm font-bold"
            style={{ backgroundColor: palette.accent, color: palette.accentContrast }}
          >
            Show Graph page
          </button>
          <button
            type="button"
            onClick={() => setPanelHidden('writing', false)}
            className="min-h-[44px] rounded border px-4 py-2 text-sm font-bold"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            Show Writing page
          </button>
          <button
            type="button"
            onClick={resetWorkspaceLayout}
            className="min-h-[44px] rounded border px-4 py-2 text-sm font-bold"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            Reset layout
          </button>
        </div>
      </main>
    );
  }

  // Desktop & Tablet: Resizable, collapsible split panels
  const defaultLayout = useMemo<Layout>(
    () => ({
      graph: layout.hiddenPanels.graph
        ? 0
        : layout.hiddenPanels.writing
          ? 100
          : layout.splitSizes.graph,
      writing: layout.hiddenPanels.writing
        ? 0
        : layout.hiddenPanels.graph
          ? 100
          : layout.splitSizes.writing,
    }),
    [
      layout.hiddenPanels.graph,
      layout.hiddenPanels.writing,
      layout.splitSizes.graph,
      layout.splitSizes.writing,
    ],
  );

  return (
    <main
      ref={containerRef}
      className="flex min-h-0 min-w-0 flex-1 items-stretch overflow-hidden"
      style={{ backgroundColor: palette.deskBg }}
      aria-label="Mathematics graph booklet workspace"
    >
      {layout.hiddenPanels.graph && (
        <CollapsedPanelRestoreStrip
          title="Graph"
          palette={palette}
          onRestore={() => setPanelHidden('graph', false)}
        />
      )}

      <Group
        key="booklet-standard"
        orientation="horizontal"
        defaultLayout={defaultLayout}
        onLayoutChanged={(nextLayout, meta) => {
          if (!meta.isUserInteraction) return;
          const g = nextLayout.graph ?? 50;
          const w = nextLayout.writing ?? 50;
          if (g <= 1 && !layout.hiddenPanels.graph) {
            setPanelHidden('graph', true);
          } else if (w <= 1 && !layout.hiddenPanels.writing) {
            setPanelHidden('writing', true);
          } else if (g > 1 && w > 1) {
            if (layout.hiddenPanels.graph || layout.hiddenPanels.writing) {
              setViewMode('split');
            }
            setSplitSizes(g, w);
          }
        }}
        className="min-h-0 min-w-0 flex-1"
      >
        <Panel
          id="graph"
          panelRef={graphPanelRef}
          minSize={graphDef.minSize}
          collapsible
          collapsedSize={0}
        >
          <WorkspacePanelFrame
            panelId="graph"
            title={graphDef.title}
            palette={palette}
            canHide={!layout.hiddenPanels.writing}
            isSoleVisible={layout.hiddenPanels.writing}
            onHide={() => setPanelHidden('graph', true)}
            onRestoreBoth={() => setViewMode('split')}
          >
            {graphDef.render(notebook)}
          </WorkspacePanelFrame>
        </Panel>

        <Separator
          aria-label="Resize graph and writing panels"
          className={`relative z-10 flex w-[6px] shrink-0 cursor-col-resize items-center justify-center transition-colors ${
            layout.hiddenPanels.graph || layout.hiddenPanels.writing ? 'hidden' : ''
          }`}
          style={{
            backgroundColor: palette.borderColor,
          }}
        >
          <div
            aria-hidden="true"
            className="h-8 w-[2px] rounded-full"
            style={{ backgroundColor: palette.textMuted }}
          />
        </Separator>

        <Panel
          id="writing"
          panelRef={writingPanelRef}
          minSize={rightDef.minSize}
          collapsible
          collapsedSize={0}
        >
          {isGraphAndSolver ? (
            solverDef.render(notebook)
          ) : (
            <WorkspacePanelFrame
              panelId="writing"
              title={writingDef.title}
              palette={palette}
              canHide={!layout.hiddenPanels.graph}
              isSoleVisible={layout.hiddenPanels.graph}
              onHide={() => setPanelHidden('writing', true)}
              onRestoreBoth={() => setViewMode('split')}
            >
              {writingDef.render(notebook)}
            </WorkspacePanelFrame>
          )}
        </Panel>
      </Group>

      {layout.hiddenPanels.writing && (
        <CollapsedPanelRestoreStrip
          title={rightDef.shortTitle}
          palette={palette}
          onRestore={() => setPanelHidden('writing', false)}
        />
      )}

      {!focusMode && (
        <CollapsibleSidePanel
          ariaLabel={activeView === 'writing' ? 'Writing side panel' : 'Pages side panel'}
          tabs={
            activeView === 'writing'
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
          activeTabId={sidePrefs.activeTab}
          isOpen={sidePrefs.sidePanelOpen}
          widthPx={sidePrefs.sidePanelWidthPx}
          palette={palette}
          onSelectTab={(tabId) => updateViewPanelPrefs(activeView, { activeTab: tabId })}
          onToggleOpen={(open) => updateViewPanelPrefs(activeView, { sidePanelOpen: open })}
          onResizeWidth={(w) => updateViewPanelPrefs(activeView, { sidePanelWidthPx: w })}
        >
          {activeView === 'writing' && sidePrefs.activeTab === 'settings' ? (
            <RuledPageSettingsTab palette={palette} />
          ) : (
            <PageNavigatorPanel
              palette={palette}
              filterKind={activeView === 'writing' ? 'ruled' : 'all'}
              defaultAddKind={activeView === 'writing' ? 'ruled' : 'graph'}
            />
          )}
        </CollapsibleSidePanel>
      )}
    </main>
  );
}
