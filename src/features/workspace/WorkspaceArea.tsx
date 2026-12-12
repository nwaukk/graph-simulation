import { useEffect, useRef, useState } from 'react';
import {
  Group,
  Panel,
  Separator,
  type Layout,
  type PanelImperativeHandle,
} from 'react-resizable-panels';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';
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
  const resetWorkspaceLayout = useAppStore((s) => s.resetWorkspaceLayout);

  const palette = resolveThemePalette(appearance);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const graphPanelRef = useRef<PanelImperativeHandle | null>(null);
  const writingPanelRef = useRef<PanelImperativeHandle | null>(null);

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

  // Synchronise imperative panel collapse/expand with store layout state
  useEffect(() => {
    if (isMobile) return;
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
  }, [isMobile, layout.hiddenPanels.graph, layout.hiddenPanels.writing]);

  const graphDef = WORKSPACE_PANEL_REGISTRY.graph;
  const writingDef = WORKSPACE_PANEL_REGISTRY.writing;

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

  // Mobile (< 768px): Graph and Writing tabs with zero sideways page scrolling
  if (isMobile) {
    const activeTab = layout.mobileActiveTab;
    return (
      <main
        ref={containerRef}
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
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
            aria-selected={activeTab === 'writing'}
            onClick={() => setMobileActiveTab('writing')}
            className="min-h-[44px] flex-1 border-b-2 px-3 py-2 text-sm font-bold transition-colors"
            style={{
              borderColor: activeTab === 'writing' ? palette.accent : 'transparent',
              color: activeTab === 'writing' ? palette.accent : palette.textMuted,
            }}
          >
            {writingDef.shortTitle}
          </button>
        </div>

        {/* Keep both views mounted inside relative stack so switching tabs loses nothing */}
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
        </div>
      </main>
    );
  }

  // Desktop & Tablet: Resizable, collapsible split panels
  const defaultLayout: Layout = {
    graph: layout.hiddenPanels.graph ? 0 : layout.hiddenPanels.writing ? 100 : layout.splitSizes.graph,
    writing: layout.hiddenPanels.writing ? 0 : layout.hiddenPanels.graph ? 100 : layout.splitSizes.writing,
  };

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
          defaultSize={`${layout.splitSizes.graph}%`}
          minSize={graphDef.minSize}
          collapsible
          collapsedSize={0}
          onResize={(size) => {
            if (size.asPercentage === 0 && !layout.hiddenPanels.graph) {
              setPanelHidden('graph', true);
            }
          }}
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
          defaultSize={`${layout.splitSizes.writing}%`}
          minSize={writingDef.minSize}
          collapsible
          collapsedSize={0}
          onResize={(size) => {
            if (size.asPercentage === 0 && !layout.hiddenPanels.writing) {
              setPanelHidden('writing', true);
            }
          }}
        >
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
        </Panel>
      </Group>

      {layout.hiddenPanels.writing && (
        <CollapsedPanelRestoreStrip
          title="Writing"
          palette={palette}
          onRestore={() => setPanelHidden('writing', false)}
        />
      )}
    </main>
  );
}
