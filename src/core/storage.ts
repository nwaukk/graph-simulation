import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_PX_PER_MM } from './coordinates';
import { createDefaultDataTableState, createDefaultNotebook } from './defaults';
import { createDefaultInkSettings } from './ink';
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
  createDefaultDockConfig,
  createDefaultWorkspaceLayout,
  type DockConfig,
  type WorkspaceLayoutConfig,
} from './workspace';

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
    pxPerMm: DEFAULT_PX_PER_MM,
    layout: createDefaultWorkspaceLayout(),
    dock: createDefaultDockConfig(),
    appearance: createDefaultAppearance(),
    ink: createDefaultInkSettings(),
  };
}

function isValidNotebookShape(value: unknown): value is Notebook {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<Notebook>;
  return (
    typeof candidate.schemaVersion === 'number' &&
    typeof candidate.id === 'string' &&
    Array.isArray(candidate.pages) &&
    candidate.pages.length >= 2
  );
}

function hydrateNotebook(saved: Notebook): Notebook {
  return {
    ...saved,
    pages: saved.pages.map((page) => {
      if (page.kind === 'graph') {
        const defaults = createDefaultDataTableState();
        return {
          ...page,
          config: {
            ...page.config,
            paperPreset: page.config.paperPreset ?? 'A4',
            paperOrientation: page.config.paperOrientation ?? 'portrait',
            pageWidthMm: page.config.pageWidthMm ?? A4_WIDTH_MM,
            pageHeightMm: page.config.pageHeightMm ?? A4_HEIGHT_MM,
            axisNames: page.config.axisNames ?? { x: 'x', y: 'y' },
            showAxes: page.config.showAxes ?? true,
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
        config: {
          ...page.config,
          pageWidthMm: page.config.pageWidthMm ?? A4_WIDTH_MM,
          pageHeightMm: page.config.pageHeightMm ?? A4_HEIGHT_MM,
        },
        objects: Array.isArray(page.objects) ? page.objects : [],
      };
    }),
  };
}

export async function loadPrimaryNotebook(): Promise<Notebook> {
  const db = await getDatabase();
  const saved = await db.get(NOTEBOOK_STORE, PRIMARY_NOTEBOOK_ID);

  if (!saved) {
    const fresh = createDefaultNotebook();
    await db.put(NOTEBOOK_STORE, fresh);
    return fresh;
  }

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

export async function loadWorkspacePreferences(): Promise<WorkspacePreferences> {
  const defaults = createDefaultWorkspacePreferences();
  try {
    const db = await getDatabase();
    const saved = await db.get(PREFS_STORE, PRIMARY_PREFS_ID);
    if (!saved || typeof saved !== 'object') {
      await db.put(PREFS_STORE, defaults);
      return defaults;
    }

    const pxPerMm =
      typeof saved.pxPerMm === 'number' && Number.isFinite(saved.pxPerMm) && saved.pxPerMm > 0
        ? saved.pxPerMm
        : DEFAULT_PX_PER_MM;

    return {
      schemaVersion: SCHEMA_VERSION,
      id: PRIMARY_PREFS_ID,
      pxPerMm,
      layout: {
        ...defaults.layout,
        ...(saved.layout ?? {}),
        splitSizes: {
          ...defaults.layout.splitSizes,
          ...(saved.layout?.splitSizes ?? {}),
        },
        hiddenPanels: {
          ...defaults.layout.hiddenPanels,
          ...(saved.layout?.hiddenPanels ?? {}),
        },
      },
      dock: {
        ...defaults.dock,
        ...(saved.dock ?? {}),
        floatingPos: {
          ...defaults.dock.floatingPos,
          ...(saved.dock?.floatingPos ?? {}),
        },
        hiddenGroups: Array.isArray(saved.dock?.hiddenGroups)
          ? saved.dock.hiddenGroups
          : defaults.dock.hiddenGroups,
      },
      appearance: {
        ...defaults.appearance,
        ...(saved.appearance ?? {}),
        overrides: {
          ...defaults.appearance.overrides,
          ...(saved.appearance?.overrides ?? {}),
        },
      },
      ink: {
        ...(defaults.ink ?? createDefaultInkSettings()),
        ...(saved.ink ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

let saveQueue: Promise<void> = Promise.resolve();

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
  const db = await getDatabase();
  const fresh = createDefaultNotebook();
  await db.put(NOTEBOOK_STORE, fresh);
  return fresh;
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

