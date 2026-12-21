import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_PX_PER_MM } from './coordinates';
import { createDefaultDataTableState, createDefaultNotebook } from './defaults';
import { clampInkOpacity, createDefaultInkSettings } from './ink';
import { createDefaultAppearance, type AppearanceSettings } from './themes';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  SCHEMA_VERSION,
  type InkToolSettings,
  type Notebook,
  type ReferenceDocumentRecord,
} from './types';
import {
  DOCK_GROUP_ORDER,
  normalizeLastUsedByGroup,
  normalizePinnedTools,
} from './toolCatalog';
import {
  createDefaultDockConfig,
  createDefaultWorkspaceLayout,
  sanitizeFiniteNumber,
  sanitizeWorkspaceLayout,
  type DockConfig,
  type DockToolGroupId,
  type WorkspaceLayoutConfig,
} from './workspace';
import { createBlankGraphPage, createBlankRuledPage } from './notebooks';
import { serializeProjectBackup } from './projectBackup';

const DB_NAME = 'graphbook-pro-db';
const DB_VERSION = 3;
const NOTEBOOK_STORE = 'notebooks';
const PREFS_STORE = 'preferences';
const REF_DOC_STORE = 'referenceDocs';
const REF_FILE_STORE = 'referenceFiles';
const PRIMARY_NOTEBOOK_ID = 'notebook-primary';
const PRIMARY_PREFS_ID = 'workspace-primary';
const PRIMARY_REF_ID = 'reference-primary';

export interface WorkspacePreferences {
  schemaVersion: number;
  id: string;
  activeNotebookId?: string;
  pxPerMm: number;
  layout: WorkspaceLayoutConfig;
  dock: DockConfig;
  appearance: AppearanceSettings;
  ink?: InkToolSettings;
}

export interface StoredReferenceFile {
  id: string;
  bytes: ArrayBuffer;
  updatedAt: string;
}

export interface NotebookSummary {
  id: string;
  title: string;
  pageCount: number;
  graphPageCount: number;
  ruledPageCount: number;
  createdAt: string;
  updatedAt: string;
}

interface GraphBookDB extends DBSchema {
  notebooks: {
    key: string;
    value: Notebook;
  };
  preferences: {
    key: string;
    value: WorkspacePreferences;
  };
  referenceDocs: {
    key: string;
    value: ReferenceDocumentRecord;
  };
  referenceFiles: {
    key: string;
    value: StoredReferenceFile;
  };
}

let dbPromise: Promise<IDBPDatabase<GraphBookDB>> | null = null;

function getDatabase(): Promise<IDBPDatabase<GraphBookDB>> {
  if (!dbPromise) {
    dbPromise = openDB<GraphBookDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(NOTEBOOK_STORE)) {
          db.createObjectStore(NOTEBOOK_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PREFS_STORE)) {
          db.createObjectStore(PREFS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(REF_DOC_STORE)) {
          db.createObjectStore(REF_DOC_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(REF_FILE_STORE)) {
          db.createObjectStore(REF_FILE_STORE, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export function createDefaultWorkspacePreferences(): WorkspacePreferences {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: PRIMARY_PREFS_ID,
    activeNotebookId: PRIMARY_NOTEBOOK_ID,
    pxPerMm: DEFAULT_PX_PER_MM,
    layout: createDefaultWorkspaceLayout(),
    dock: createDefaultDockConfig(),
    appearance: createDefaultAppearance(),
    ink: createDefaultInkSettings(),
  };
}

export function isValidNotebookShape(value: unknown): value is Notebook {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<Notebook>;
  return (
    typeof candidate.schemaVersion === 'number' &&
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    Array.isArray(candidate.pages) &&
    candidate.pages.length >= 1
  );
}

export function ensureNotebookHasGraphAndRuledPages(notebook: Notebook): Notebook {
  const hasGraph = notebook.pages.some((p) => p.kind === 'graph');
  const hasRuled = notebook.pages.some((p) => p.kind === 'ruled');
  if (hasGraph && hasRuled) return notebook;
  const nextPages = [...notebook.pages];
  if (!hasGraph) {
    nextPages.unshift(createBlankGraphPage(1));
  }
  if (!hasRuled) {
    nextPages.push(createBlankRuledPage(nextPages.length + 1));
  }
  return {
    ...notebook,
    pages: nextPages.map((p, idx) => ({ ...p, pageNumber: idx + 1 })),
  };
}

export function hydrateNotebook(saved: Notebook): Notebook {
  const mapped: Notebook = {
    ...saved,
    title: saved.title?.trim() || 'Mathematics Graph Booklet',
    pages: saved.pages.map((page, index) => {
      const pageNumber = typeof page.pageNumber === 'number' ? page.pageNumber : index + 1;
      if (page.kind === 'graph') {
        const defaults = createDefaultDataTableState();
        return {
          ...page,
          pageNumber,
          config: {
            ...page.config,
            paperPreset: page.config.paperPreset ?? 'A4',
            paperOrientation: page.config.paperOrientation ?? 'portrait',
            pageWidthMm: sanitizeFiniteNumber(page.config.pageWidthMm, A4_WIDTH_MM, 50, 1200),
            pageHeightMm: sanitizeFiniteNumber(page.config.pageHeightMm, A4_HEIGHT_MM, 50, 1200),
            axisNames: page.config.axisNames ?? { x: 'x', y: 'y' },
            showAxes: page.config.showAxes ?? true,
            showTickNumbers: page.config.showTickNumbers ?? true,
          },
          objects: Array.isArray(page.objects) ? page.objects : [],
          dataTable: page.dataTable
            ? {
                ...defaults,
                ...page.dataTable,
                rows: Array.isArray(page.dataTable.rows) ? page.dataTable.rows : [],
              }
            : defaults,
        };
      }
      return {
        ...page,
        pageNumber,
        config: {
          ...page.config,
          pageWidthMm: sanitizeFiniteNumber(page.config.pageWidthMm, A4_WIDTH_MM, 50, 1200),
          pageHeightMm: sanitizeFiniteNumber(page.config.pageHeightMm, A4_HEIGHT_MM, 50, 1200),
        },
        objects: Array.isArray(page.objects) ? page.objects : [],
      };
    }),
  };
  return ensureNotebookHasGraphAndRuledPages(mapped);
}

export function summarizeNotebook(nb: Notebook): NotebookSummary {
  let graphPageCount = 0;
  let ruledPageCount = 0;
  for (const p of nb.pages) {
    if (p.kind === 'graph') graphPageCount++;
    else ruledPageCount++;
  }
  return {
    id: nb.id,
    title: nb.title,
    pageCount: nb.pages.length,
    graphPageCount,
    ruledPageCount,
    createdAt: nb.createdAt,
    updatedAt: nb.updatedAt,
  };
}

export async function listAllNotebooks(): Promise<Notebook[]> {
  const db = await getDatabase();
  const all = await db.getAll(NOTEBOOK_STORE);
  const valid: Notebook[] = [];
  for (const item of all) {
    if (isValidNotebookShape(item) && item.schemaVersion <= SCHEMA_VERSION) {
      valid.push(hydrateNotebook(item));
    }
  }
  valid.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return valid;
}

export async function listNotebookSummaries(): Promise<NotebookSummary[]> {
  const all = await listAllNotebooks();
  return all.map(summarizeNotebook);
}

export async function loadNotebookById(notebookId: string): Promise<Notebook | null> {
  const db = await getDatabase();
  const saved = await db.get(NOTEBOOK_STORE, notebookId);
  if (!saved) return null;
  if (!isValidNotebookShape(saved)) {
    throw new Error('Saved notebook data is incomplete or unreadable.');
  }
  if (saved.schemaVersion > SCHEMA_VERSION) {
    throw new Error(
      `Saved notebook uses schema version ${saved.schemaVersion}, which is newer than this app supports (${SCHEMA_VERSION}).`,
    );
  }
  return hydrateNotebook(saved);
}

export async function deleteNotebookFromDb(notebookId: string): Promise<void> {
  await flushNotebookSaveQueue();
  const db = await getDatabase();
  await db.delete(NOTEBOOK_STORE, notebookId);
}

export async function loadPrimaryNotebook(preferredNotebookId?: string): Promise<Notebook> {
  const db = await getDatabase();
  if (preferredNotebookId) {
    const preferred = await db.get(NOTEBOOK_STORE, preferredNotebookId);
    if (preferred && isValidNotebookShape(preferred)) {
      if (preferred.schemaVersion > SCHEMA_VERSION) {
        throw new Error(
          `Saved notebook uses schema version ${preferred.schemaVersion}, which is newer than this app supports (${SCHEMA_VERSION}).`,
        );
      }
      return hydrateNotebook(preferred);
    }
  }

  const saved = await db.get(NOTEBOOK_STORE, PRIMARY_NOTEBOOK_ID);
  if (saved) {
    if (!isValidNotebookShape(saved)) {
      throw new Error(
        'Saved notebook data is incomplete or unreadable. Reset the notebook to restore defaults.',
      );
    }
    if (saved.schemaVersion > SCHEMA_VERSION) {
      throw new Error(
        `Saved notebook uses schema version ${saved.schemaVersion}, which is newer than this app supports (${SCHEMA_VERSION}).`,
      );
    }
    return hydrateNotebook(saved);
  }

  const all = await db.getAll(NOTEBOOK_STORE);
  const firstValid = all.find((item) => isValidNotebookShape(item) && item.schemaVersion <= SCHEMA_VERSION);
  if (firstValid) {
    return hydrateNotebook(firstValid);
  }

  const fresh = createDefaultNotebook();
  await db.put(NOTEBOOK_STORE, fresh);
  return fresh;
}

export async function loadWorkspacePreferences(): Promise<WorkspacePreferences> {
  const defaults = createDefaultWorkspacePreferences();
  try {
    const db = await getDatabase();
    const saved = await db.get(PREFS_STORE, PRIMARY_PREFS_ID);
    if (!saved || typeof saved !== 'object') {
      await db.put(PREFS_STORE, defaults);
      return defaults;
    }

    const pxPerMm = sanitizeFiniteNumber(saved.pxPerMm, DEFAULT_PX_PER_MM, 1, 20);
    const { layout: sanitizedLayout } = sanitizeWorkspaceLayout(saved.layout);
    const validDockPositions = ['left', 'right', 'top', 'bottom', 'floating'] as const;
    const rawDockPos = saved.dock?.position;
    const dockPosition = validDockPositions.includes(rawDockPos as typeof validDockPositions[number])
      ? (rawDockPos as typeof validDockPositions[number])
      : defaults.dock.position;

    return {
      schemaVersion: SCHEMA_VERSION,
      id: PRIMARY_PREFS_ID,
      activeNotebookId:
        typeof saved.activeNotebookId === 'string' && saved.activeNotebookId.trim()
          ? saved.activeNotebookId
          : PRIMARY_NOTEBOOK_ID,
      pxPerMm,
      layout: sanitizedLayout,
      dock: {
        ...defaults.dock,
        ...(saved.dock && typeof saved.dock === 'object' ? saved.dock : {}),
        position: dockPosition,
        floatingPos: {
          x: sanitizeFiniteNumber(saved.dock?.floatingPos?.x, defaults.dock.floatingPos.x, 0, 8000),
          y: sanitizeFiniteNumber(saved.dock?.floatingPos?.y, defaults.dock.floatingPos.y, 0, 8000),
        },
        hiddenGroups: Array.isArray(saved.dock?.hiddenGroups)
          ? saved.dock.hiddenGroups.filter((g): g is DockToolGroupId =>
              DOCK_GROUP_ORDER.includes(g as DockToolGroupId),
            )
          : defaults.dock.hiddenGroups,
        pinnedTools: normalizePinnedTools(saved.dock?.pinnedTools),
        lastUsedByGroup: normalizeLastUsedByGroup(saved.dock?.lastUsedByGroup),
      },
      appearance: {
        ...defaults.appearance,
        ...(saved.appearance && typeof saved.appearance === 'object' ? saved.appearance : {}),
        overrides: {
          ...defaults.appearance.overrides,
          ...(saved.appearance?.overrides && typeof saved.appearance.overrides === 'object'
            ? saved.appearance.overrides
            : {}),
        },
      },
      ink: {
        ...(defaults.ink ?? createDefaultInkSettings()),
        ...(saved.ink && typeof saved.ink === 'object' ? saved.ink : {}),
        penOpacity: clampInkOpacity(saved.ink?.penOpacity),
      },
    };
  } catch {
    return defaults;
  }
}

export async function resetStoredLayoutToDefault(): Promise<void> {
  try {
    const db = await getDatabase();
    const saved = await db.get(PREFS_STORE, PRIMARY_PREFS_ID);
    const nextPrefs: WorkspacePreferences = saved && typeof saved === 'object'
      ? {
          ...createDefaultWorkspacePreferences(),
          ...saved,
          id: PRIMARY_PREFS_ID,
          schemaVersion: SCHEMA_VERSION,
          layout: createDefaultWorkspaceLayout(),
        }
      : createDefaultWorkspacePreferences();
    await db.put(PREFS_STORE, nextPrefs);
  } catch {
    // Allow caller to reload regardless
  }
}

export async function exportAllStoredBackupJson(): Promise<string> {
  const [notebooks, preferences, reference] = await Promise.all([
    listAllNotebooks(),
    loadWorkspacePreferences(),
    loadPrimaryReferenceDocument(),
  ]);
  const safeNotebooks = notebooks.length > 0 ? notebooks : [createDefaultNotebook()];
  return serializeProjectBackup({
    notebooks: safeNotebooks,
    activeNotebookId: preferences.activeNotebookId ?? safeNotebooks[0].id,
    preferences,
    referenceDoc: reference.record ?? null,
    referenceBytes: reference.bytes ?? null,
  });
}

let saveQueue: Promise<void> = Promise.resolve();

export function flushNotebookSaveQueue(): Promise<void> {
  return saveQueue.catch(() => {
    // Allow callers to continue after prior errors
  });
}

export function saveNotebook(notebook: Notebook): Promise<void> {
  saveQueue = saveQueue
    .catch(() => {
      // Allow subsequent saves after a prior error
    })
    .then(async () => {
      const db = await getDatabase();
      await db.put(NOTEBOOK_STORE, notebook);
    });
  return saveQueue;
}

let prefsSaveQueue: Promise<void> = Promise.resolve();

export function saveWorkspacePreferences(prefs: WorkspacePreferences): Promise<void> {
  prefsSaveQueue = prefsSaveQueue
    .catch(() => {
      // Allow subsequent saves after a prior error
    })
    .then(async () => {
      const db = await getDatabase();
      await db.put(PREFS_STORE, prefs);
    });
  return prefsSaveQueue;
}

export async function resetPrimaryNotebook(): Promise<Notebook> {
  await flushNotebookSaveQueue();
  const db = await getDatabase();
  const fresh = createDefaultNotebook();
  await db.put(NOTEBOOK_STORE, fresh);
  return fresh;
}

export async function clearAllAppStorage(): Promise<{
  notebook: Notebook;
  preferences: WorkspacePreferences;
}> {
  await flushNotebookSaveQueue();
  await prefsSaveQueue.catch(() => {});
  const db = await getDatabase();
  await Promise.all([
    db.clear(NOTEBOOK_STORE),
    db.clear(PREFS_STORE),
    db.clear(REF_DOC_STORE),
    db.clear(REF_FILE_STORE),
  ]);
  const freshNotebook = createDefaultNotebook();
  const freshPrefs = createDefaultWorkspacePreferences();
  freshPrefs.activeNotebookId = freshNotebook.id;
  await Promise.all([
    db.put(NOTEBOOK_STORE, freshNotebook),
    db.put(PREFS_STORE, freshPrefs),
  ]);
  return { notebook: freshNotebook, preferences: freshPrefs };
}

export async function replaceAllAppStorage(params: {
  notebooks: Notebook[];
  preferences: WorkspacePreferences;
  reference: { record: ReferenceDocumentRecord; bytes: Uint8Array } | null;
}): Promise<void> {
  await flushNotebookSaveQueue();
  await prefsSaveQueue.catch(() => {});
  const db = await getDatabase();
  await Promise.all([
    db.clear(NOTEBOOK_STORE),
    db.clear(PREFS_STORE),
    db.clear(REF_DOC_STORE),
    db.clear(REF_FILE_STORE),
  ]);

  const tx = db.transaction(
    [NOTEBOOK_STORE, PREFS_STORE, REF_DOC_STORE, REF_FILE_STORE],
    'readwrite',
  );
  for (const nb of params.notebooks) {
    await tx.objectStore(NOTEBOOK_STORE).put(hydrateNotebook(nb));
  }
  await tx.objectStore(PREFS_STORE).put({
    ...params.preferences,
    id: PRIMARY_PREFS_ID,
    schemaVersion: SCHEMA_VERSION,
  });
  if (params.reference) {
    const copied = new Uint8Array(params.reference.bytes.byteLength);
    copied.set(params.reference.bytes);
    await tx.objectStore(REF_DOC_STORE).put({
      ...params.reference.record,
      id: PRIMARY_REF_ID,
    });
    await tx.objectStore(REF_FILE_STORE).put({
      id: PRIMARY_REF_ID,
      bytes: copied.buffer,
      updatedAt: new Date().toISOString(),
    });
  }
  await tx.done;
}

export async function loadPrimaryReferenceDocument(): Promise<{
  record: ReferenceDocumentRecord | null;
  bytes: Uint8Array | null;
}> {
  try {
    const db = await getDatabase();
    const [record, file] = await Promise.all([
      db.get(REF_DOC_STORE, PRIMARY_REF_ID),
      db.get(REF_FILE_STORE, PRIMARY_REF_ID),
    ]);
    if (!record || !file || !(file.bytes instanceof ArrayBuffer)) {
      return { record: null, bytes: null };
    }
    return {
      record: {
        ...record,
        annotations: Array.isArray(record.annotations) ? record.annotations : [],
      },
      bytes: new Uint8Array(file.bytes),
    };
  } catch {
    return { record: null, bytes: null };
  }
}

let refDocSaveQueue: Promise<void> = Promise.resolve();

export function saveReferenceDocRecord(record: ReferenceDocumentRecord): Promise<void> {
  refDocSaveQueue = refDocSaveQueue
    .catch(() => {
      // Allow subsequent saves after a prior error
    })
    .then(async () => {
      const db = await getDatabase();
      await db.put(REF_DOC_STORE, { ...record, id: PRIMARY_REF_ID });
    });
  return refDocSaveQueue;
}

export async function saveReferenceBinaryFile(
  record: ReferenceDocumentRecord,
  bytes: Uint8Array,
): Promise<void> {
  const db = await getDatabase();
  const copied = new Uint8Array(bytes.byteLength);
  copied.set(bytes);
  const now = new Date().toISOString();
  await Promise.all([
    db.put(REF_DOC_STORE, { ...record, id: PRIMARY_REF_ID }),
    db.put(REF_FILE_STORE, {
      id: PRIMARY_REF_ID,
      bytes: copied.buffer,
      updatedAt: now,
    }),
  ]);
}

export async function clearPrimaryReferenceDocument(): Promise<void> {
  const db = await getDatabase();
  await Promise.all([
    db.delete(REF_DOC_STORE, PRIMARY_REF_ID),
    db.delete(REF_FILE_STORE, PRIMARY_REF_ID),
  ]);
}
