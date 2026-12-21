export type ErrorLogKind = 'render' | 'runtime' | 'rejection' | 'cache' | 'storage';

export interface ErrorLogEntry {
  id: string;
  timestamp: string;
  source: string;
  activeView: string;
  message: string;
  stack?: string;
  kind: ErrorLogKind;
}

const STORAGE_KEY = 'graphbook-error-log-v1';
const MAX_ENTRIES = 20;

let inMemoryLog: ErrorLogEntry[] | null = null;
const listeners = new Set<() => void>();

function safeReadStorage(): ErrorLogEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ErrorLogEntry => {
        if (!item || typeof item !== 'object') return false;
        const c = item as Partial<ErrorLogEntry>;
        return (
          typeof c.id === 'string' &&
          typeof c.timestamp === 'string' &&
          typeof c.source === 'string' &&
          typeof c.activeView === 'string' &&
          typeof c.message === 'string'
        );
      })
      .slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

function safeWriteStorage(entries: ErrorLogEntry[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function ensureLoaded(): ErrorLogEntry[] {
  if (inMemoryLog === null) {
    inMemoryLog = safeReadStorage();
  }
  return inMemoryLog;
}

function notify(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Never allow listener errors to cascade
    }
  });
}

let activeViewProvider: () => string = () => 'unknown';

export function registerActiveViewProvider(provider: () => string): void {
  activeViewProvider = provider;
}

export function getErrorLog(): ErrorLogEntry[] {
  return [...ensureLoaded()];
}

export function recordAppError(input: {
  source: string;
  activeView?: string;
  message: string;
  stack?: string;
  kind?: ErrorLogKind;
}): ErrorLogEntry {
  const entry: ErrorLogEntry = {
    id: `err-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    source: input.source || 'App',
    activeView: input.activeView ?? activeViewProvider(),
    message: (input.message || 'Unknown error').slice(0, 600),
    stack: input.stack ? input.stack.slice(0, 2000) : undefined,
    kind: input.kind ?? 'runtime',
  };
  const next = [entry, ...ensureLoaded()].slice(0, MAX_ENTRIES);
  inMemoryLog = next;
  safeWriteStorage(next);
  notify();
  return entry;
}

export function clearErrorLog(): void {
  inMemoryLog = [];
  safeWriteStorage([]);
  notify();
}

export function subscribeErrorLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
