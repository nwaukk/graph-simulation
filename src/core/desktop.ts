export type DesktopUpdateStatusState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'offline'
  | 'portable-disabled'
  | 'private-repo'
  | 'disabled'
  | 'error';

export interface DesktopUpdateStatus {
  state: DesktopUpdateStatusState;
  version?: string;
  message?: string;
  progressPct?: number;
}

export interface DesktopAppInfo {
  version: string;
  electronVersion: string;
  chromeVersion: string;
  platform: string;
  isPortable: boolean;
  isPackaged: boolean;
  disableHardwareAcceleration: boolean;
  autoUpdateEnabled: boolean;
  privateRepoDetected: boolean;
  logsPath: string;
}

export interface DesktopSaveFileRequest {
  data: ArrayBuffer | Uint8Array;
  suggestedName: string;
  mimeType?: string;
}

export interface DesktopSaveFileResult {
  ok: boolean;
  cancelled?: boolean;
  filePath?: string;
  error?: string;
}

export interface GraphBookDesktopAPI {
  isDesktop: true;
  getInfo: () => Promise<DesktopAppInfo>;
  saveFile: (req: DesktopSaveFileRequest) => Promise<DesktopSaveFileResult>;
  openLogsFolder: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  openDevTools: () => Promise<{ ok: boolean }>;
  setHardwareAccelerationDisabledAndRestart: (
    disabled: boolean,
  ) => Promise<{ ok: boolean }>;
  setAutoUpdateEnabled: (enabled: boolean) => Promise<{ ok: boolean; autoUpdateEnabled: boolean }>;
  checkForUpdates: () => Promise<DesktopUpdateStatus>;
  installDownloadedUpdate: () => Promise<{ ok: boolean }>;
  onUpdateStatus: (listener: (status: DesktopUpdateStatus) => void) => () => void;
  logError: (payload: { source: string; message: string; stack?: string }) => void;
  reloadApp: () => Promise<void>;
  resetLayoutAndReload: () => Promise<void>;
}

declare global {
  interface Window {
    graphbookDesktop?: GraphBookDesktopAPI;
  }
}

export function getDesktopApi(): GraphBookDesktopAPI | null {
  if (typeof window === 'undefined') return null;
  return window.graphbookDesktop ?? null;
}

export function isDesktopBuild(): boolean {
  if (import.meta.env.VITE_DESKTOP === '1') return true;
  return getDesktopApi() !== null;
}

export function shouldResetLayoutOnDesktopBoot(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const url = new URL(window.location.href);
    return url.searchParams.get('gb_reset_layout') === '1';
  } catch {
    return false;
  }
}
