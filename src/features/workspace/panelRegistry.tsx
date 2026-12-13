import type { ReactNode } from 'react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { Notebook } from '../../core/types';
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

export const WORKSPACE_PANEL_REGISTRY: Record<BuiltinPanelId, WorkspacePanelDefinition> = {
  graph: {
    id: 'graph',
    title: 'Graph page',
    shortTitle: 'Graph',
    minSize: '20%',
    defaultSize: 50,
    render: (notebook) => {
      const page = notebook.pages.find((p) => p.kind === 'graph');
      if (!page || page.kind !== 'graph') {
        return (
          <div className="flex h-full items-center justify-center p-4 text-sm">
            No graph page found in this notebook.
          </div>
        );
      }
      return <GraphPageView page={page} />;
    },
  },
  writing: {
    id: 'writing',
    title: 'Writing page',
    shortTitle: 'Writing',
    minSize: '20%',
    defaultSize: 50,
    render: (notebook) => {
      const page = notebook.pages.find((p) => p.kind === 'ruled');
      if (!page || page.kind !== 'ruled') {
        return (
          <div className="flex h-full items-center justify-center p-4 text-sm">
            No ruled writing page found in this notebook.
          </div>
        );
      }
      return <RuledPageView page={page} />;
    },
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
