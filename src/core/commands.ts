import {
  cloneDataTableState,
  cloneGridSettings,
  createDefaultGridSettings,
} from './defaults';
import type {
  DataTableState,
  EquationObject,
  GraphPageConfig,
  GridSettings,
  ImageObject,
  InkStrokeObject,
  Notebook,
  PageObject,
  PlottedPointObject,
  RuledPageConfig,
  ShapeObject,
  TextObject,
} from './types';

export interface NotebookCommand {
  id: string;
  notebookId?: string;
  label: string;
  timestamp: string;
  execute(notebook: Notebook): Notebook;
  undo(notebook: Notebook): Notebook;
}

export interface CommandHistoryState {
  notebook: Notebook;
  undoStack: NotebookCommand[];
  redoStack: NotebookCommand[];
}

function makeCommandId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function updateGraphPageGridSettings(
  notebook: Notebook,
  pageId: string,
  settings: GridSettings,
): Notebook {
  const nextSettings = cloneGridSettings(settings);
  return {
    ...notebook,
    updatedAt: new Date().toISOString(),
    pages: notebook.pages.map((page) => {
      if (page.id !== pageId || page.kind !== 'graph') {
        return page;
      }
      return {
        ...page,
        config: {
          ...page.config,
          gridSettings: nextSettings,
        },
      };
    }),
  };
}

function patchGraphPageConfig(
  notebook: Notebook,
  pageId: string,
  patch: Partial<GraphPageConfig>,
): Notebook {
  return {
    ...notebook,
    updatedAt: new Date().toISOString(),
    pages: notebook.pages.map((page) => {
      if (page.id !== pageId || page.kind !== 'graph') {
        return page;
      }
      return {
        ...page,
        config: {
          ...page.config,
          ...patch,
          originMm: patch.originMm ? { ...patch.originMm } : page.config.originMm,
          scaleX: patch.scaleX ? { ...patch.scaleX } : page.config.scaleX,
          scaleY: patch.scaleY ? { ...patch.scaleY } : page.config.scaleY,
          axisNames: patch.axisNames ? { ...patch.axisNames } : page.config.axisNames,
        },
      };
    }),
  };
}

function updateRuledPageConfig(
  notebook: Notebook,
  pageId: string,
  patch: Partial<RuledPageConfig>,
): Notebook {
  return {
    ...notebook,
    updatedAt: new Date().toISOString(),
    pages: notebook.pages.map((page) => {
      if (page.id !== pageId || page.kind !== 'ruled') {
        return page;
      }
      return {
        ...page,
        config: {
          ...page.config,
          ...patch,
        },
      };
    }),
  };
}

export function createUpdateGridSettingsCommand(
  pageId: string,
  label: string,
  prevSettings: GridSettings,
  nextSettings: GridSettings,
): NotebookCommand {
  const prevCopy = cloneGridSettings(prevSettings);
  const nextCopy = cloneGridSettings(nextSettings);
  return {
    id: makeCommandId('cmd-grid'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => updateGraphPageGridSettings(notebook, pageId, nextCopy),
    undo: (notebook) => updateGraphPageGridSettings(notebook, pageId, prevCopy),
  };
}

export function createResetGridSettingsCommand(
  pageId: string,
  prevSettings: GridSettings,
): NotebookCommand {
  return createUpdateGridSettingsCommand(
    pageId,
    'Reset grid settings',
    prevSettings,
    createDefaultGridSettings(),
  );
}

export function createUpdateGraphConfigCommand(
  pageId: string,
  label: string,
  prevPatch: Partial<GraphPageConfig>,
  nextPatch: Partial<GraphPageConfig>,
): NotebookCommand {
  const prevCopy: Partial<GraphPageConfig> = {
    ...prevPatch,
    originMm: prevPatch.originMm ? { ...prevPatch.originMm } : undefined,
    scaleX: prevPatch.scaleX ? { ...prevPatch.scaleX } : undefined,
    scaleY: prevPatch.scaleY ? { ...prevPatch.scaleY } : undefined,
    axisNames: prevPatch.axisNames ? { ...prevPatch.axisNames } : undefined,
  };
  const nextCopy: Partial<GraphPageConfig> = {
    ...nextPatch,
    originMm: nextPatch.originMm ? { ...nextPatch.originMm } : undefined,
    scaleX: nextPatch.scaleX ? { ...nextPatch.scaleX } : undefined,
    scaleY: nextPatch.scaleY ? { ...nextPatch.scaleY } : undefined,
    axisNames: nextPatch.axisNames ? { ...nextPatch.axisNames } : undefined,
  };

  return {
    id: makeCommandId('cmd-graph-cfg'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => patchGraphPageConfig(notebook, pageId, nextCopy),
    undo: (notebook) => patchGraphPageConfig(notebook, pageId, prevCopy),
  };
}

export function createUpdatePaperAndRuledCommand(
  graphPageId: string,
  ruledPageId: string | null,
  label: string,
  prevGraphPatch: Partial<GraphPageConfig>,
  nextGraphPatch: Partial<GraphPageConfig>,
  prevRuledPatch: Partial<RuledPageConfig> | null,
  nextRuledPatch: Partial<RuledPageConfig> | null,
): NotebookCommand {
  const prevG = {
    ...prevGraphPatch,
    originMm: prevGraphPatch.originMm ? { ...prevGraphPatch.originMm } : undefined,
  };
  const nextG = {
    ...nextGraphPatch,
    originMm: nextGraphPatch.originMm ? { ...nextGraphPatch.originMm } : undefined,
  };
  const prevR = prevRuledPatch ? { ...prevRuledPatch } : null;
  const nextR = nextRuledPatch ? { ...nextRuledPatch } : null;

  return {
    id: makeCommandId('cmd-paper'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => {
      let updated = patchGraphPageConfig(notebook, graphPageId, nextG);
      if (ruledPageId && nextR) {
        updated = updateRuledPageConfig(updated, ruledPageId, nextR);
      }
      return updated;
    },
    undo: (notebook) => {
      let updated = patchGraphPageConfig(notebook, graphPageId, prevG);
      if (ruledPageId && prevR) {
        updated = updateRuledPageConfig(updated, ruledPageId, prevR);
      }
      return updated;
    },
  };
}

export function createUpdateRuledConfigCommand(
  pageId: string,
  label: string,
  prevPatch: Partial<RuledPageConfig>,
  nextPatch: Partial<RuledPageConfig>,
): NotebookCommand {
  const prevCopy = { ...prevPatch };
  const nextCopy = { ...nextPatch };
  return {
    id: makeCommandId('cmd-ruled'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => updateRuledPageConfig(notebook, pageId, nextCopy),
    undo: (notebook) => updateRuledPageConfig(notebook, pageId, prevCopy),
  };
}

export function createAddPointCommand(
  pageId: string,
  point: PlottedPointObject,
): NotebookCommand {
  const pointCopy: PlottedPointObject = { ...point };
  return {
    id: makeCommandId('cmd-add-pt'),
    label: `Plot point ${pointCopy.label || `(${pointCopy.x}, ${pointCopy.y})`}`,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        return {
          ...page,
          objects: [...page.objects, pointCopy],
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        return {
          ...page,
          objects: page.objects.filter((obj) => obj.id !== pointCopy.id),
        };
      }),
    }),
  };
}

export function createUpdatePointCommand(
  pageId: string,
  pointId: string,
  label: string,
  prevPoint: PlottedPointObject,
  nextPoint: PlottedPointObject,
): NotebookCommand {
  const prevCopy: PlottedPointObject = { ...prevPoint };
  const nextCopy: PlottedPointObject = { ...nextPoint };
  return {
    id: makeCommandId('cmd-upd-pt'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        return {
          ...page,
          objects: page.objects.map((obj) => (obj.id === pointId ? nextCopy : obj)),
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        return {
          ...page,
          objects: page.objects.map((obj) => (obj.id === pointId ? prevCopy : obj)),
        };
      }),
    }),
  };
}

export function createDeletePointCommand(
  pageId: string,
  point: PlottedPointObject,
  index: number,
): NotebookCommand {
  const pointCopy: PlottedPointObject = { ...point };
  return {
    id: makeCommandId('cmd-del-pt'),
    label: `Delete point ${pointCopy.label || `(${pointCopy.x}, ${pointCopy.y})`}`,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        return {
          ...page,
          objects: page.objects.filter((obj) => obj.id !== pointCopy.id),
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        const copy = [...page.objects];
        const insertIdx = Math.max(0, Math.min(copy.length, index));
        copy.splice(insertIdx, 0, pointCopy);
        return {
          ...page,
          objects: copy,
        };
      }),
    }),
  };
}

export function createClearPointsCommand(
  pageId: string,
  prevPoints: PlottedPointObject[],
): NotebookCommand {
  const prevIds = new Set(prevPoints.map((p) => p.id));
  const prevCopy = prevPoints.map((p) => ({ ...p }));
  return {
    id: makeCommandId('cmd-clr-pts'),
    label: 'Clear all plotted points',
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        return {
          ...page,
          objects: page.objects.filter((obj) => obj.kind !== 'point'),
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        const without = page.objects.filter((obj) => !prevIds.has(obj.id));
        return {
          ...page,
          objects: [...without, ...prevCopy],
        };
      }),
    }),
  };
}

function cloneStroke(stroke: InkStrokeObject): InkStrokeObject {
  return {
    ...stroke,
    points: stroke.points.map((p) => ({ ...p })),
  };
}

function cloneShape(shape: ShapeObject): ShapeObject {
  return {
    ...shape,
    points: shape.points.map((p) => ({ ...p })),
    fillGradient: shape.fillGradient ? { ...shape.fillGradient } : null,
  };
}

function cloneText(text: TextObject): TextObject {
  return { ...text };
}

function cloneEquation(eq: EquationObject): EquationObject {
  return { ...eq };
}

function cloneImage(img: ImageObject): ImageObject {
  return { ...img };
}

export function clonePageObject(obj: PageObject): PageObject {
  if (obj.kind === 'stroke') return cloneStroke(obj);
  if (obj.kind === 'shape') return cloneShape(obj);
  if (obj.kind === 'text') return cloneText(obj);
  if (obj.kind === 'image') return cloneImage(obj);
  if (obj.kind === 'equation') return cloneEquation(obj);
  return { ...obj };
}

export function createAddInkStrokeCommand(
  pageId: string,
  stroke: InkStrokeObject,
): NotebookCommand {
  const strokeCopy = cloneStroke(stroke);
  return {
    id: makeCommandId('cmd-add-ink'),
    label: strokeCopy.tool === 'highlighter' ? 'Highlight stroke' : 'Handwritten stroke',
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        return {
          ...page,
          objects: [...page.objects, strokeCopy],
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        return {
          ...page,
          objects: page.objects.filter((obj) => obj.id !== strokeCopy.id),
        };
      }),
    }),
  };
}

export function createReplacePageStrokesCommand(
  pageId: string,
  label: string,
  prevStrokes: InkStrokeObject[],
  nextStrokes: InkStrokeObject[],
): NotebookCommand {
  const prevCopy = prevStrokes.map(cloneStroke);
  const nextCopy = nextStrokes.map(cloneStroke);
  return {
    id: makeCommandId('cmd-rep-ink'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        const nonStrokes = page.objects.filter((obj) => obj.kind !== 'stroke');
        return {
          ...page,
          objects: [...nonStrokes, ...nextCopy],
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        const nonStrokes = page.objects.filter((obj) => obj.kind !== 'stroke');
        return {
          ...page,
          objects: [...nonStrokes, ...prevCopy],
        };
      }),
    }),
  };
}

export function createAddPageObjectsCommand(
  pageId: string,
  label: string,
  objectsToAdd: ReadonlyArray<PageObject>,
): NotebookCommand {
  const copies = objectsToAdd.map(clonePageObject);
  const idSet = new Set(copies.map((o) => o.id));
  return {
    id: makeCommandId('cmd-add-objs'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        return {
          ...page,
          objects: [...page.objects.filter((o) => !idSet.has(o.id)), ...copies],
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        return {
          ...page,
          objects: page.objects.filter((o) => !idSet.has(o.id)),
        };
      }),
    }),
  };
}

export function createUpdatePageObjectsCommand(
  pageId: string,
  label: string,
  prevObjects: ReadonlyArray<PageObject>,
  nextObjects: ReadonlyArray<PageObject>,
): NotebookCommand {
  const prevMap = new Map(prevObjects.map((o) => [o.id, clonePageObject(o)]));
  const nextMap = new Map(nextObjects.map((o) => [o.id, clonePageObject(o)]));
  return {
    id: makeCommandId('cmd-upd-objs'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        return {
          ...page,
          objects: page.objects.map((obj) => nextMap.get(obj.id) ?? obj),
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        return {
          ...page,
          objects: page.objects.map((obj) => prevMap.get(obj.id) ?? obj),
        };
      }),
    }),
  };
}

export function createDeletePageObjectsCommand(
  pageId: string,
  label: string,
  pageObjects: ReadonlyArray<PageObject>,
  targetIds: ReadonlyArray<string>,
): NotebookCommand {
  const targetSet = new Set(targetIds);
  const removedEntries: Array<{ index: number; obj: PageObject }> = [];
  pageObjects.forEach((obj, index) => {
    if (targetSet.has(obj.id)) {
      removedEntries.push({ index, obj: clonePageObject(obj) });
    }
  });
  return {
    id: makeCommandId('cmd-del-objs'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        return {
          ...page,
          objects: page.objects.filter((obj) => !targetSet.has(obj.id)),
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        const copy = page.objects.filter((obj) => !targetSet.has(obj.id));
        for (const entry of removedEntries) {
          const insertIdx = Math.max(0, Math.min(copy.length, entry.index));
          copy.splice(insertIdx, 0, clonePageObject(entry.obj));
        }
        return {
          ...page,
          objects: copy,
        };
      }),
    }),
  };
}

export function createReorderPageObjectsCommand(
  pageId: string,
  label: string,
  prevOrderIds: ReadonlyArray<string>,
  nextOrderIds: ReadonlyArray<string>,
): NotebookCommand {
  const reorderByIds = (objects: PageObject[], orderIds: ReadonlyArray<string>): PageObject[] => {
    const byId = new Map(objects.map((o) => [o.id, o]));
    const used = new Set<string>();
    const out: PageObject[] = [];
    for (const id of orderIds) {
      const found = byId.get(id);
      if (found) {
        out.push({ ...found, zIndex: out.length + 1 });
        used.add(id);
      }
    }
    for (const obj of objects) {
      if (!used.has(obj.id)) {
        out.push({ ...obj, zIndex: out.length + 1 });
      }
    }
    return out;
  };
  return {
    id: makeCommandId('cmd-ord-objs'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) =>
        page.id === pageId ? { ...page, objects: reorderByIds(page.objects, nextOrderIds) } : page,
      ),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) =>
        page.id === pageId ? { ...page, objects: reorderByIds(page.objects, prevOrderIds) } : page,
      ),
    }),
  };
}

export function createAddEquationCommand(
  pageId: string,
  equation: EquationObject,
): NotebookCommand {
  const eqCopy = cloneEquation(equation);
  return {
    id: makeCommandId('cmd-add-eq'),
    label: `Add equation ${eqCopy.expression}`,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) =>
        page.id === pageId && page.kind === 'graph'
          ? { ...page, objects: [...page.objects, eqCopy] }
          : page,
      ),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) =>
        page.id === pageId && page.kind === 'graph'
          ? { ...page, objects: page.objects.filter((o) => o.id !== eqCopy.id) }
          : page,
      ),
    }),
  };
}

export function createUpdateEquationCommand(
  pageId: string,
  equationId: string,
  label: string,
  prevEq: EquationObject,
  nextEq: EquationObject,
): NotebookCommand {
  const prevCopy = cloneEquation(prevEq);
  const nextCopy = cloneEquation(nextEq);
  return {
    id: makeCommandId('cmd-upd-eq'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) =>
        page.id === pageId && page.kind === 'graph'
          ? {
              ...page,
              objects: page.objects.map((o) => (o.id === equationId ? nextCopy : o)),
            }
          : page,
      ),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) =>
        page.id === pageId && page.kind === 'graph'
          ? {
              ...page,
              objects: page.objects.map((o) => (o.id === equationId ? prevCopy : o)),
            }
          : page,
      ),
    }),
  };
}

export function createDeleteEquationCommand(
  pageId: string,
  equation: EquationObject,
  index: number,
): NotebookCommand {
  const eqCopy = cloneEquation(equation);
  return {
    id: makeCommandId('cmd-del-eq'),
    label: `Delete equation ${eqCopy.expression}`,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) =>
        page.id === pageId && page.kind === 'graph'
          ? { ...page, objects: page.objects.filter((o) => o.id !== eqCopy.id) }
          : page,
      ),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId || page.kind !== 'graph') return page;
        const copy = page.objects.filter((o) => o.id !== eqCopy.id);
        const idx = Math.max(0, Math.min(copy.length, index));
        copy.splice(idx, 0, eqCopy);
        return { ...page, objects: copy };
      }),
    }),
  };
}

export function createUpdateDataTableCommand(
  pageId: string,
  label: string,
  prevTable: DataTableState,
  nextTable: DataTableState,
  pointSync?: {
    prevTablePoints: PlottedPointObject[];
    nextTablePoints: PlottedPointObject[];
  },
): NotebookCommand {
  const prevCopy = cloneDataTableState(prevTable);
  const nextCopy = cloneDataTableState(nextTable);
  const prevPts = pointSync ? pointSync.prevTablePoints.map((p) => ({ ...p })) : null;
  const nextPts = pointSync ? pointSync.nextTablePoints.map((p) => ({ ...p })) : null;

  const applyTableAndPoints = (
    notebook: Notebook,
    tableState: DataTableState,
    tablePts: PlottedPointObject[] | null,
  ): Notebook => ({
    ...notebook,
    updatedAt: new Date().toISOString(),
    pages: notebook.pages.map((page) => {
      if (page.id !== pageId || page.kind !== 'graph') return page;
      let nextObjects = page.objects;
      if (tablePts !== null) {
        const nonTableObjs = page.objects.filter(
          (o) => !(o.kind === 'point' && Boolean(o.tableRowId)),
        );
        nextObjects = [...nonTableObjs, ...tablePts];
      }
      return {
        ...page,
        dataTable: cloneDataTableState(tableState),
        objects: nextObjects,
      };
    }),
  });

  return {
    id: makeCommandId('cmd-tbl'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => applyTableAndPoints(notebook, nextCopy, nextPts),
    undo: (notebook) => applyTableAndPoints(notebook, prevCopy, prevPts),
  };
}

export function createClearPageCommand(
  pageId: string,
  prevObjects: ReadonlyArray<PageObject>,
  prevDataTable?: DataTableState,
  label = 'Clear page',
): NotebookCommand {
  const prevCopy = prevObjects.map(clonePageObject);
  const prevTableCopy = prevDataTable ? cloneDataTableState(prevDataTable) : undefined;
  return {
    id: makeCommandId('cmd-clr-page'),
    label,
    timestamp: new Date().toISOString(),
    execute: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        if (page.kind === 'graph') {
          return {
            ...page,
            objects: [],
            dataTable: prevTableCopy
              ? { ...cloneDataTableState(prevTableCopy), rows: [] }
              : page.dataTable,
          };
        }
        return {
          ...page,
          objects: [],
        };
      }),
    }),
    undo: (notebook) => ({
      ...notebook,
      updatedAt: new Date().toISOString(),
      pages: notebook.pages.map((page) => {
        if (page.id !== pageId) return page;
        if (page.kind === 'graph') {
          return {
            ...page,
            objects: prevCopy.map(clonePageObject),
            dataTable: prevTableCopy ? cloneDataTableState(prevTableCopy) : page.dataTable,
          };
        }
        return {
          ...page,
          objects: prevCopy.map(clonePageObject),
        };
      }),
    }),
  };
}

export function createRenamePageCommand(
  pageId: string,
  prevTitle: string,
  nextTitle: string,
): NotebookCommand {
  const cleanPrev = prevTitle;
  const cleanNext = nextTitle.trim();
  const applyTitle = (notebook: Notebook, title: string): Notebook => ({
    ...notebook,
    updatedAt: new Date().toISOString(),
    pages: notebook.pages.map((page) => {
      if (page.id !== pageId) return page;
      if (page.kind === 'ruled') {
        return {
          ...page,
          config: { ...page.config, title },
        };
      }
      return {
        ...page,
        config: { ...page.config, customTitle: title || undefined },
      };
    }),
  });
  return {
    id: makeCommandId('cmd-rename-page'),
    label: `Rename page`,
    timestamp: new Date().toISOString(),
    execute: (notebook) => applyTitle(notebook, cleanNext),
    undo: (notebook) => applyTitle(notebook, cleanPrev),
  };
}

export function applyCommand(
  history: CommandHistoryState,
  command: NotebookCommand,
  maxHistory = 100,
): CommandHistoryState {
  if (command.notebookId && command.notebookId !== history.notebook.id) {
    return history;
  }
  const stampedCommand: NotebookCommand = command.notebookId
    ? command
    : { ...command, notebookId: history.notebook.id };
  const nextNotebook = stampedCommand.execute(history.notebook);
  const nextUndo = [...history.undoStack, stampedCommand];
  if (nextUndo.length > maxHistory) {
    nextUndo.shift();
  }
  return {
    notebook: nextNotebook,
    undoStack: nextUndo,
    redoStack: [],
  };
}

export function undoLastCommand(history: CommandHistoryState): CommandHistoryState {
  if (history.undoStack.length === 0) {
    return history;
  }
  const command = history.undoStack[history.undoStack.length - 1];
  if (command.notebookId && command.notebookId !== history.notebook.id) {
    return {
      ...history,
      undoStack: [],
      redoStack: [],
    };
  }
  const nextUndo = history.undoStack.slice(0, -1);
  return {
    notebook: command.undo(history.notebook),
    undoStack: nextUndo,
    redoStack: [...history.redoStack, command],
  };
}

export function redoNextCommand(history: CommandHistoryState): CommandHistoryState {
  if (history.redoStack.length === 0) {
    return history;
  }
  const command = history.redoStack[history.redoStack.length - 1];
  if (command.notebookId && command.notebookId !== history.notebook.id) {
    return {
      ...history,
      undoStack: [],
      redoStack: [],
    };
  }
  const nextRedo = history.redoStack.slice(0, -1);
  return {
    notebook: command.execute(history.notebook),
    undoStack: [...history.undoStack, command],
    redoStack: nextRedo,
  };
}
