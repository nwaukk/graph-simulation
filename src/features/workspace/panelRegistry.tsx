import type { ReactNode } from 'react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { resolveActiveGraphPage, resolveActiveRuledPage } from '../../core/notebooks';
import type { Notebook } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';
import { SolverPanel } from '../maths/SolverPanel';
import { GraphPageView } from '../paper/GraphPageView';
import { RuledPageView } from '../paper/RuledPageView';
import { ReferenceWorkspacePanel } from '../reference/ReferenceWorkspacePanel';

export type BuiltinPanelId = 'graph' | 'writing' | 'solver' | 'reference';
export type FuturePanelSlotId = 'table';
export type AnyWorkspacePanelId = BuiltinPanelId | FuturePanelSlotId;

export interface WorkspacePanelDefinition {
  id: BuiltinPanelId;
  title: string;
  shortTitle: string;
  minSize: string;
  defaultSize: number;
  render: (notebook: Notebook) => ReactNode;
}

function ActiveGraphPanelHost({ notebook }: { notebook: Notebook }) {
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const addNotebookPage = useAppStore((s) => s.addNotebookPage);
  const page = resolveActiveGraphPage(notebook, activeGraphPageId);
  if (!page) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-sm">
        <p className="font-bold">No graph page in this notebook yet.</p>
        <button
          type="button"
          onClick={() => addNotebookPage('graph')}
          className="min-h-[44px] rounded bg-[#1F5FBF] px-4 py-2 text-sm font-bold text-white"
        >
          Add graph page
        </button>
      </div>
    );
  }
  return <GraphPageView page={page} />;
}

function ActiveWritingPanelHost({ notebook }: { notebook: Notebook }) {
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const addNotebookPage = useAppStore((s) => s.addNotebookPage);
  const page = resolveActiveRuledPage(notebook, activeRuledPageId);
  if (!page) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-sm">
        <p className="font-bold">No ruled writing page in this notebook yet.</p>
        <button
          type="button"
          onClick={() => addNotebookPage('ruled')}
          className="min-h-[44px] rounded bg-[#1F5FBF] px-4 py-2 text-sm font-bold text-white"
        >
          Add ruled page
        </button>
      </div>
    );
  }
  return <RuledPageView page={page} />;
}

export const WORKSPACE_PANEL_REGISTRY: Record<BuiltinPanelId, WorkspacePanelDefinition> = {
  graph: {
    id: 'graph',
    title: 'Graph page',
    shortTitle: 'Graph',
    minSize: '20%',
    defaultSize: 50,
    render: (notebook) => <ActiveGraphPanelHost notebook={notebook} />,
  },
  writing: {
    id: 'writing',
    title: 'Writing page',
    shortTitle: 'Writing',
    minSize: '20%',
    defaultSize: 50,
    render: (notebook) => <ActiveWritingPanelHost notebook={notebook} />,
  },
  solver: {
    id: 'solver',
    title: 'Solver panel',
    shortTitle: 'Solver',
    minSize: '25%',
    defaultSize: 50,
    render: () => (
      <ErrorBoundary panelName="Solver">
        <SolverPanel />
      </ErrorBoundary>
    ),
  },
  reference: {
    id: 'reference',
    title: 'Reference PDF',
    shortTitle: 'PDF',
    minSize: '22%',
    defaultSize: 45,
    render: () => (
      <ErrorBoundary panelName="Reference PDF">
        <ReferenceWorkspacePanel />
      </ErrorBoundary>
    ),
  },
};
