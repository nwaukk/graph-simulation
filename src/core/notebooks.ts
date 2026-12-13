import { clonePageObject, type NotebookCommand } from './commands';
import {
  cloneDataTableState,
  cloneGridSettings,
  createDefaultDataTableState,
  createDefaultGridSettings,
  createDefaultRuledConfig,
} from './defaults';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  GRAPH_GRID_HEIGHT_MM,
  GRAPH_GRID_OFFSET_X_MM,
  GRAPH_GRID_OFFSET_Y_MM,
  GRAPH_GRID_WIDTH_MM,
  GRAPH_MAJOR_STEP_MM,
  GRAPH_MIDDLE_STEP_MM,
  GRAPH_MINOR_STEP_MM,
  SCHEMA_VERSION,
  type BookletPage,
  type GraphPage,
  type Notebook,
  type PageObject,
  type RuledPage,
} from './types';

function makeUniqueId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function renumberPages(pages: ReadonlyArray<BookletPage>): BookletPage[] {
  return pages.map((page, index) => ({
    ...page,
    pageNumber: index + 1,
  }));
}

export function resolveActiveGraphPage(
  notebook: Notebook,
  activeGraphPageId: string | null,
): GraphPage | undefined {
  if (activeGraphPageId) {
    const matched = notebook.pages.find(
      (p): p is GraphPage => p.kind === 'graph' && p.id === activeGraphPageId,
    );
    if (matched) return matched;
  }
  return notebook.pages.find((p): p is GraphPage => p.kind === 'graph');
}

export function resolveActiveRuledPage(
  notebook: Notebook,
  activeRuledPageId: string | null,
): RuledPage | undefined {
  if (activeRuledPageId) {
    const matched = notebook.pages.find(
      (p): p is RuledPage => p.kind === 'ruled' && p.id === activeRuledPageId,
    );
    if (matched) return matched;
  }
  return notebook.pages.find((p): p is RuledPage => p.kind === 'ruled');
}

export function createBlankGraphPage(
  pageNumber = 1,
  templateConfig?: GraphPage['config'],
): GraphPage {
  const config: GraphPage['config'] = templateConfig
    ? {
        ...templateConfig,
        originMm: { ...templateConfig.originMm },
        scaleX: { ...templateConfig.scaleX },
        scaleY: { ...templateConfig.scaleY },
        axisNames: { ...templateConfig.axisNames },
        gridSettings: cloneGridSettings(templateConfig.gridSettings),
      }
    : {
        paperPreset: 'A4',
        paperOrientation: 'portrait',
        pageWidthMm: A4_WIDTH_MM,
        pageHeightMm: A4_HEIGHT_MM,
        gridWidthMm: GRAPH_GRID_WIDTH_MM,
        gridHeightMm: GRAPH_GRID_HEIGHT_MM,
        gridOffsetXmm: GRAPH_GRID_OFFSET_X_MM,
        gridOffsetYmm: GRAPH_GRID_OFFSET_Y_MM,
        minorStepMm: GRAPH_MINOR_STEP_MM,
        middleStepMm: GRAPH_MIDDLE_STEP_MM,
        majorStepMm: GRAPH_MAJOR_STEP_MM,
        originMm: { x: 80, y: 120 },
        scaleX: { cm: 2, units: 1 },
        scaleY: { cm: 2, units: 1 },
        axisNames: { x: 'x', y: 'y' },
        showAxes: true,
        showTickNumbers: true,
        gridSettings: createDefaultGridSettings(),
      };

  return {
    id: makeUniqueId('page-graph'),
    kind: 'graph',
    pageNumber,
    config,
    objects: [],
    dataTable: createDefaultDataTableState(),
  };
}

export function createBlankRuledPage(
  pageNumber = 2,
  templateConfig?: RuledPage['config'],
): RuledPage {
  const config: RuledPage['config'] = templateConfig
    ? {
        ...templateConfig,
        title: '',
        date: '',
      }
    : createDefaultRuledConfig();

  return {
    id: makeUniqueId('page-ruled'),
    kind: 'ruled',
    pageNumber,
    config,
    objects: [],
  };
}

export function createNewNotebook(
  title = 'Untitled Mathematics Booklet',
  nowIso: string = new Date().toISOString(),
  id: string = makeUniqueId('nb'),
): Notebook {
  const cleanTitle = title.trim() || 'Untitled Mathematics Booklet';
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    title: cleanTitle,
    createdAt: nowIso,
    updatedAt: nowIso,
    pages: [createBlankGraphPage(1), createBlankRuledPage(2)],
  };
}

export function cloneBookletPageWithNewIds(page: BookletPage): BookletPage {
  const idMap = new Map<string, string>();
  const rowIdMap = new Map<string, string>();

  const clonedObjects: PageObject[] = page.objects.map((obj) => {
    const cloned = clonePageObject(obj);
    const nextId = makeUniqueId(`obj-${obj.kind}`);
    idMap.set(obj.id, nextId);
    return {
      ...cloned,
      id: nextId,
    };
  });

  if (page.kind === 'graph') {
    const clonedTable = page.dataTable
      ? cloneDataTableState(page.dataTable)
      : createDefaultDataTableState();

    clonedTable.rows = clonedTable.rows.map((row) => {
      const nextRowId = makeUniqueId('row');
      rowIdMap.set(row.id, nextRowId);
      return {
        ...row,
        id: nextRowId,
        equationId: row.equationId ? idMap.get(row.equationId) ?? row.equationId : undefined,
      };
    });
    if (clonedTable.genEquationId) {
      clonedTable.genEquationId =
        idMap.get(clonedTable.genEquationId) ?? clonedTable.genEquationId;
    }

    const updatedObjects = clonedObjects.map((obj) => {
      if (obj.kind === 'point' && obj.tableRowId) {
        return {
          ...obj,
          tableRowId: rowIdMap.get(obj.tableRowId) ?? obj.tableRowId,
        };
      }
      return obj;
    });

    return {
      id: makeUniqueId('page-graph'),
      kind: 'graph',
      pageNumber: page.pageNumber,
      config: {
        ...page.config,
        originMm: { ...page.config.originMm },
        scaleX: { ...page.config.scaleX },
        scaleY: { ...page.config.scaleY },
        axisNames: { ...page.config.axisNames },
        gridSettings: cloneGridSettings(page.config.gridSettings),
      },
      objects: updatedObjects,
      dataTable: clonedTable,
    };
  }

  return {
    id: makeUniqueId('page-ruled'),
    kind: 'ruled',
    pageNumber: page.pageNumber,
    config: { ...page.config },
    objects: clonedObjects,
  };
}

export function createAddPageCommand(
  newPage: BookletPage,
  insertIndex?: number,
  label?: string,
): NotebookCommand {
  const cloned = cloneBookletPageWithNewIds(newPage);
  // Preserve caller's intended id for active-page selection
  const pageWithId: BookletPage = { ...cloned, id: newPage.id };

  return {
    id: makeUniqueId('cmd-add-page'),
    label: label ?? `Add ${newPage.kind} page`,
    timestamp: new Date().toISOString(),
    execute: (notebook) => {
      const copy = [...notebook.pages];
      const idx =
        typeof insertIndex === 'number'
          ? Math.max(0, Math.min(copy.length, insertIndex))
          : copy.length;
      copy.splice(idx, 0, pageWithId);
      return {
        ...notebook,
        updatedAt: new Date().toISOString(),
        pages: renumberPages(copy),
      };
    },
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: renumberPages(notebook.pages.filter((p) => p.id !== pageWithId.id)),
    }),
  };
}

export function createDuplicatePageCommand(
  sourcePage: BookletPage,
  duplicatedPage?: BookletPage,
): NotebookCommand {
  const dup = duplicatedPage ?? cloneBookletPageWithNewIds(sourcePage);
  return {
    id: makeUniqueId('cmd-dup-page'),
    label: `Duplicate page ${sourcePage.pageNumber}`,
    timestamp: new Date().toISOString(),
    execute: (notebook) => {
      const idx = notebook.pages.findIndex((p) => p.id === sourcePage.id);
      const copy = [...notebook.pages];
      const insertAt = idx >= 0 ? idx + 1 : copy.length;
      copy.splice(insertAt, 0, dup);
      return {
        ...notebook,
        updatedAt: new Date().toISOString(),
        pages: renumberPages(copy),
      };
    },
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: renumberPages(notebook.pages.filter((p) => p.id !== dup.id)),
    }),
  };
}

export function createDeletePageCommand(
  pageToDelete: BookletPage,
  index: number,
): NotebookCommand {
  const snapshot = cloneBookletPageWithNewIds(pageToDelete);
  const restoredWithOrigId: BookletPage = {
    ...snapshot,
    id: pageToDelete.id,
  };

  return {
    id: makeUniqueId('cmd-del-page'),
    label: `Delete page ${pageToDelete.pageNumber}`,
    timestamp: new Date().toISOString(),
    execute: (notebook) => {
      if (notebook.pages.length <= 1) return notebook;
      return {
        ...notebook,
        updatedAt: new Date().toISOString(),
        pages: renumberPages(notebook.pages.filter((p) => p.id !== pageToDelete.id)),
      };
    },
    undo: (notebook) => {
      const without = notebook.pages.filter((p) => p.id !== restoredWithOrigId.id);
      const insertIdx = Math.max(0, Math.min(without.length, index));
      without.splice(insertIdx, 0, restoredWithOrigId);
      return {
        ...notebook,
        updatedAt: new Date().toISOString(),
        pages: renumberPages(without),
      };
    },
  };
}

export function createReorderPagesCommand(
  prevOrderIds: ReadonlyArray<string>,
  nextOrderIds: ReadonlyArray<string>,
): NotebookCommand {
  const reorder = (pages: ReadonlyArray<BookletPage>, orderIds: ReadonlyArray<string>) => {
    const byId = new Map(pages.map((p) => [p.id, p]));
    const used = new Set<string>();
    const out: BookletPage[] = [];
    for (const id of orderIds) {
      const found = byId.get(id);
      if (found) {
        out.push(found);
        used.add(id);
      }
    }
    for (const p of pages) {
      if (!used.has(p.id)) {
        out.push(p);
      }
    }
    return renumberPages(out);
  };

  return {
    id: makeUniqueId('cmd-ord-pages'),
    label: 'Reorder pages',
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: reorder(notebook.pages, nextOrderIds),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: reorder(notebook.pages, prevOrderIds),
    }),
  };
}
