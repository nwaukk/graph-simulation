import {
  createDefaultWorkspacePreferences,
  hydrateNotebook,
  isValidNotebookShape,
  type WorkspacePreferences,
} from './storage';
import {
  DOCK_GROUP_ORDER,
  normalizeLastUsedByGroup,
  normalizePinnedTools,
} from './toolCatalog';
import {
  SCHEMA_VERSION,
  type Notebook,
  type ReferenceDocumentRecord,
} from './types';
import type { DockToolGroupId } from './workspace';

export const PROJECT_BACKUP_FORMAT = 'graphbook-pro-project';
export const PROJECT_BACKUP_VERSION = 1;

export interface ProjectReferenceBackup {
  record: ReferenceDocumentRecord;
  fileBase64: string;
}

export interface ProjectBackupPayload {
  format: typeof PROJECT_BACKUP_FORMAT;
  backupVersion: number;
  schemaVersion: number;
  exportedAt: string;
  activeNotebookId: string;
  notebooks: Notebook[];
  preferences: WorkspacePreferences;
  reference: ProjectReferenceBackup | null;
}

export interface RestoredProjectData {
  exportedAt: string;
  activeNotebookId: string;
  notebooks: Notebook[];
  preferences: WorkspacePreferences;
  reference: {
    record: ReferenceDocumentRecord;
    bytes: Uint8Array;
  } | null;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000; // 32 KB chunks avoid call stack overflow on large PDFs
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    let binary = '';
    for (let j = 0; j < slice.length; j++) {
      binary += String.fromCharCode(slice[j]);
    }
    chunks.push(binary);
  }
  return btoa(chunks.join(''));
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function buildProjectBackupPayload(params: {
  notebooks: ReadonlyArray<Notebook>;
  activeNotebookId: string;
  preferences: WorkspacePreferences;
  referenceDoc: ReferenceDocumentRecord | null;
  referenceBytes: Uint8Array | null;
  exportedAt?: string;
}): ProjectBackupPayload {
  const activeExists = params.notebooks.some((n) => n.id === params.activeNotebookId);
  const resolvedActiveId = activeExists
    ? params.activeNotebookId
    : params.notebooks[0]?.id ?? params.activeNotebookId;

  const reference: ProjectReferenceBackup | null =
    params.referenceDoc && params.referenceBytes && params.referenceBytes.byteLength > 0
      ? {
          record: {
            ...params.referenceDoc,
            annotations: params.referenceDoc.annotations.map((a) => ({ ...a })),
          },
          fileBase64: uint8ArrayToBase64(params.referenceBytes),
        }
      : null;

  return {
    format: PROJECT_BACKUP_FORMAT,
    backupVersion: PROJECT_BACKUP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    activeNotebookId: resolvedActiveId,
    notebooks: params.notebooks.map((n) => hydrateNotebook(n)),
    preferences: {
      ...params.preferences,
      activeNotebookId: resolvedActiveId,
    },
    reference,
  };
}

export function serializeProjectBackup(params: {
  notebooks: ReadonlyArray<Notebook>;
  activeNotebookId: string;
  preferences: WorkspacePreferences;
  referenceDoc: ReferenceDocumentRecord | null;
  referenceBytes: Uint8Array | null;
}): string {
  const payload = buildProjectBackupPayload(params);
  return JSON.stringify(payload, null, 2);
}

export type ParseProjectBackupResult =
  | { ok: true; value: RestoredProjectData }
  | { ok: false; error: string };

export function parseAndValidateProjectBackup(jsonText: string): ParseProjectBackupResult {
  if (!jsonText || !jsonText.trim()) {
    return { ok: false, error: 'The selected project file is empty.' };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      error: 'Could not read project file: it is not valid JSON.',
    };
  }

  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Project file structure is invalid.' };
  }

  const candidate = raw as Partial<ProjectBackupPayload>;
  if (candidate.format !== PROJECT_BACKUP_FORMAT) {
    return {
      ok: false,
      error: 'This file is not a GraphBook Pro project backup (.graphbook.json).',
    };
  }

  if (typeof candidate.schemaVersion !== 'number' || candidate.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Project file uses schema version ${String(candidate.schemaVersion)}, which is newer than this app supports (${SCHEMA_VERSION}).`,
    };
  }

  if (!Array.isArray(candidate.notebooks) || candidate.notebooks.length === 0) {
    return {
      ok: false,
      error: 'Project backup contains no notebooks.',
    };
  }

  const hydratedNotebooks: Notebook[] = [];
  for (let i = 0; i < candidate.notebooks.length; i++) {
    const nb = candidate.notebooks[i];
    if (!isValidNotebookShape(nb)) {
      return {
        ok: false,
        error: `Notebook entry #${i + 1} in the backup is incomplete or damaged.`,
      };
    }
    hydratedNotebooks.push(hydrateNotebook(nb));
  }

  const defaultPrefs = createDefaultWorkspacePreferences();
  const savedPrefs = candidate.preferences;
  const requestedActive =
    typeof candidate.activeNotebookId === 'string' &&
    hydratedNotebooks.some((n) => n.id === candidate.activeNotebookId)
      ? candidate.activeNotebookId
      : hydratedNotebooks[0].id;

  const preferences: WorkspacePreferences =
    savedPrefs && typeof savedPrefs === 'object'
      ? {
          ...defaultPrefs,
          ...savedPrefs,
          schemaVersion: SCHEMA_VERSION,
          id: defaultPrefs.id,
          activeNotebookId: requestedActive,
          pxPerMm:
            typeof savedPrefs.pxPerMm === 'number' &&
            Number.isFinite(savedPrefs.pxPerMm) &&
            savedPrefs.pxPerMm > 0
              ? savedPrefs.pxPerMm
              : defaultPrefs.pxPerMm,
          layout: {
            ...defaultPrefs.layout,
            ...(savedPrefs.layout ?? {}),
            splitSizes: {
              ...defaultPrefs.layout.splitSizes,
              ...(savedPrefs.layout?.splitSizes ?? {}),
            },
            hiddenPanels: {
              ...defaultPrefs.layout.hiddenPanels,
              ...(savedPrefs.layout?.hiddenPanels ?? {}),
            },
          },
          dock: {
            ...defaultPrefs.dock,
            ...(savedPrefs.dock ?? {}),
            floatingPos: {
              ...defaultPrefs.dock.floatingPos,
              ...(savedPrefs.dock?.floatingPos ?? {}),
            },
            hiddenGroups: Array.isArray(savedPrefs.dock?.hiddenGroups)
              ? savedPrefs.dock.hiddenGroups.filter((g): g is DockToolGroupId =>
                  DOCK_GROUP_ORDER.includes(g as DockToolGroupId),
                )
              : defaultPrefs.dock.hiddenGroups,
            pinnedTools: normalizePinnedTools(savedPrefs.dock?.pinnedTools),
            lastUsedByGroup: normalizeLastUsedByGroup(savedPrefs.dock?.lastUsedByGroup),
          },
          appearance: {
            ...defaultPrefs.appearance,
            ...(savedPrefs.appearance ?? {}),
            overrides: {
              ...defaultPrefs.appearance.overrides,
              ...(savedPrefs.appearance?.overrides ?? {}),
            },
          },
          ink: {
            ...(defaultPrefs.ink ?? {}),
            ...(savedPrefs.ink ?? {}),
          } as WorkspacePreferences['ink'],
        }
      : {
          ...defaultPrefs,
          activeNotebookId: requestedActive,
        };

  let restoredRef: RestoredProjectData['reference'] = null;
  if (candidate.reference && typeof candidate.reference === 'object') {
    const refObj = candidate.reference as Partial<ProjectReferenceBackup>;
    if (!refObj.record || typeof refObj.fileBase64 !== 'string' || !refObj.fileBase64) {
      return {
        ok: false,
        error: 'The embedded PDF/reference attachment in this backup is damaged.',
      };
    }
    try {
      const bytes = base64ToUint8Array(refObj.fileBase64);
      restoredRef = {
        record: {
          ...refObj.record,
          annotations: Array.isArray(refObj.record.annotations) ? refObj.record.annotations : [],
        },
        bytes,
      };
    } catch {
      return {
        ok: false,
        error: 'Could not decode the embedded PDF/reference file from this backup.',
      };
    }
  }

  return {
    ok: true,
    value: {
      exportedAt: typeof candidate.exportedAt === 'string' ? candidate.exportedAt : new Date().toISOString(),
      activeNotebookId: requestedActive,
      notebooks: hydratedNotebooks,
      preferences,
      reference: restoredRef,
    },
  };
}
