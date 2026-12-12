import type { ReactNode } from 'react';
import type { Notebook } from '../../core/types';
import { GraphPageView } from '../paper/GraphPageView';
import { RuledPageView } from '../paper/RuledPageView';

export type BuiltinPanelId = 'graph' | 'writing';
export type FuturePanelSlotId = 'reference' | 'table' | 'solver';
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
};
