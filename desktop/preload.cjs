'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Prevent whole-page Chromium pinch/wheel zooming outside canvas handlers
window.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
    }
  },
  { passive: false },
);

contextBridge.exposeInMainWorld('graphbookDesktop', {
  isDesktop: true,
  getInfo: () => ipcRenderer.invoke('gb:get-info'),
  saveFile: (req) => ipcRenderer.invoke('gb:save-file', req),
  openLogsFolder: () => ipcRenderer.invoke('gb:open-logs-folder'),
  openDevTools: () => ipcRenderer.invoke('gb:open-devtools'),
  setHardwareAccelerationDisabledAndRestart: (disabled) =>
    ipcRenderer.invoke('gb:toggle-hw-accel-restart', Boolean(disabled)),
  setAutoUpdateEnabled: (enabled) => ipcRenderer.invoke('gb:set-auto-update', Boolean(enabled)),
  checkForUpdates: () => ipcRenderer.invoke('gb:check-updates'),
  installDownloadedUpdate: () => ipcRenderer.invoke('gb:install-update'),
  onUpdateStatus: (listener) => {
    if (typeof listener !== 'function') return () => {};
    const handler = (_event, status) => listener(status);
    ipcRenderer.on('gb:update-status', handler);
    return () => {
      ipcRenderer.removeListener('gb:update-status', handler);
    };
  },
  logError: (payload) => {
    if (payload && typeof payload === 'object') {
      ipcRenderer.send('gb:log-error', {
        source: String(payload.source || 'renderer'),
        message: String(payload.message || ''),
        stack: payload.stack ? String(payload.stack) : undefined,
      });
    }
  },
  reloadApp: () => ipcRenderer.invoke('gb:reload-app'),
  resetLayoutAndReload: () => ipcRenderer.invoke('gb:reset-layout-reload'),
});
