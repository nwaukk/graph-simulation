'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  net,
  protocol,
  screen,
  shell,
} = require('electron');

const APP_SCHEME = 'app';
const APP_HOST = 'graphbook';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const DESK_BG = '#DDE3E0';
const MIN_WIDTH = 800;
const MIN_HEIGHT = 600;
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 820;
const MAX_LOG_BYTES = 2 * 1024 * 1024;
const AUTO_UPDATE_CHECK_DELAY_MS = 15000;

const APP_DIR = path.resolve(__dirname, 'app');
const ERROR_HTML_PATH = path.resolve(__dirname, 'error.html');

const CSP_HEADER = [
  "default-src 'self' app: blob: data:",
  "script-src 'self' app: 'unsafe-inline' blob:",
  "style-src 'self' app: 'unsafe-inline' data:",
  "img-src 'self' app: blob: data:",
  "font-src 'self' app: data:",
  "worker-src 'self' app: blob:",
  "connect-src 'self' app: blob: data:",
  "frame-src 'self' app: blob:",
  "object-src 'none'",
  "base-uri 'self' app:",
].join('; ');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

// Must be called before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true,
    },
  },
]);

function getUserDataPath(...parts) {
  return path.join(app.getPath('userData'), ...parts);
}

function getLogFilePath() {
  return getUserDataPath('logs', 'graphbook.log');
}

function getSettingsPath() {
  return getUserDataPath('settings.json');
}

function getWindowStatePath() {
  return getUserDataPath('window-state.json');
}

function writeLog(level, source, message, extra) {
  try {
    const logPath = getLogFilePath();
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    try {
      const stat = fs.statSync(logPath);
      if (stat.size > MAX_LOG_BYTES) {
        const rotated = `${logPath}.old`;
        if (fs.existsSync(rotated)) fs.unlinkSync(rotated);
        fs.renameSync(logPath, rotated);
      }
    } catch {
      // Log file may not exist yet
    }
    const line = [
      `[${new Date().toISOString()}]`,
      `[${level}]`,
      `[${source}]`,
      String(message || ''),
      extra ? `\n${String(extra)}` : '',
      '\n',
    ].join(' ');
    fs.appendFileSync(logPath, line, 'utf8');
  } catch {
    // Logging must never crash the desktop app
  }
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? { ...fallback, ...parsed } : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath, value) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8');
  } catch (err) {
    writeLog('WARN', 'storage', `Failed to save ${path.basename(filePath)}`, err && err.message);
  }
}

const DEFAULT_SETTINGS = {
  disableHardwareAcceleration: false,
  autoUpdateEnabled: true,
  privateRepoDetected: false,
  lastSaveDir: '',
};

let settings = readJsonFile(getSettingsPath(), DEFAULT_SETTINGS);

function saveSettings() {
  writeJsonFile(getSettingsPath(), settings);
}

// Apply hardware acceleration setting before Electron becomes ready
if (settings.disableHardwareAcceleration === true) {
  app.disableHardwareAcceleration();
}

function isPortableBuild() {
  return Boolean(process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE);
}

function readWindowState() {
  const saved = readJsonFile(getWindowStatePath(), {
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    x: undefined,
    y: undefined,
    isMaximized: false,
  });

  const width = Math.max(MIN_WIDTH, Number.isFinite(saved.width) ? Math.round(saved.width) : DEFAULT_WIDTH);
  const height = Math.max(MIN_HEIGHT, Number.isFinite(saved.height) ? Math.round(saved.height) : DEFAULT_HEIGHT);
  let x = Number.isFinite(saved.x) ? Math.round(saved.x) : undefined;
  let y = Number.isFinite(saved.y) ? Math.round(saved.y) : undefined;

  if (x !== undefined && y !== undefined) {
    const displays = screen.getAllDisplays();
    const visible = displays.some((d) => {
      const b = d.workArea;
      return x + 80 > b.x && x < b.x + b.width - 80 && y + 40 > b.y && y < b.y + b.height - 40;
    });
    if (!visible) {
      x = undefined;
      y = undefined;
    }
  }

  return { width, height, x, y, isMaximized: Boolean(saved.isMaximized) };
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  const isMaximized = win.isMaximized();
  const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
  writeJsonFile(getWindowStatePath(), {
    width: Math.max(MIN_WIDTH, bounds.width),
    height: Math.max(MIN_HEIGHT, bounds.height),
    x: bounds.x,
    y: bounds.y,
    isMaximized,
  });
}

function isSafeExternalHttpsUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isAppProtocolUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === `${APP_SCHEME}:` && parsed.host === APP_HOST;
  } catch {
    return false;
  }
}

let protocolActive = false;

function registerAppProtocol() {
  try {
    protocol.handle(APP_SCHEME, async (request) => {
      try {
        const reqUrl = new URL(request.url);
        let decodedPath = decodeURIComponent(reqUrl.pathname || '/');
        if (decodedPath === '/' || decodedPath === '') {
          decodedPath = '/index.html';
        }
        const safeRelPath = decodedPath.replace(/^\/+/, '');
        let targetPath = path.resolve(APP_DIR, safeRelPath);

        // Strict confinement check inside APP_DIR
        const basePrefix = APP_DIR + path.sep;
        if (targetPath !== APP_DIR && !targetPath.startsWith(basePrefix)) {
          writeLog('WARN', 'protocol', `Blocked path traversal attempt: ${decodedPath}`);
          return new Response('Forbidden', { status: 403 });
        }

        if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
          // Only fall back to index.html for extension-less SPA routes
          if (!path.extname(safeRelPath)) {
            targetPath = path.join(APP_DIR, 'index.html');
          } else {
            return new Response('Not found', { status: 404 });
          }
        }

        const ext = path.extname(targetPath).toLowerCase();
        const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
        const fileResp = await net.fetch(pathToFileURL(targetPath).toString());
        const headers = new Headers(fileResp.headers);
        headers.set('Content-Type', mimeType);
        if (ext === '.html' || ext === '') {
          headers.set('Content-Security-Policy', CSP_HEADER);
          headers.set('Cache-Control', 'no-cache');
        }
        return new Response(fileResp.body, {
          status: fileResp.status,
          statusText: fileResp.statusText,
          headers,
        });
      } catch (err) {
        writeLog('ERROR', 'protocol', `Failed serving ${request.url}`, err && err.stack);
        return new Response('Internal error', { status: 500 });
      }
    });
    protocolActive = true;
  } catch (err) {
    protocolActive = false;
    writeLog('ERROR', 'protocol', 'Could not register app:// protocol, will fall back to file://', err && err.stack);
  }
}

let mainWindow = null;
let autoUpdater = null;
let updateCheckInFlight = false;
let lastUpdateStatus = { state: 'idle' };

function sendUpdateStatus(status) {
  lastUpdateStatus = status;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('gb:update-status', status);
  }
}

function classifyUpdateError(err) {
  const msg = String((err && (err.message || err)) || '');
  const lower = msg.toLowerCase();
  if (
    lower.includes('404') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('private') ||
    lower.includes('not found') && lower.includes('github')
  ) {
    return {
      state: 'private-repo',
      message: 'Automatic updates need a public repository, so they are turned off.',
    };
  }
  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('err_network') ||
    lower.includes('network')
  ) {
    return {
      state: 'offline',
      message: 'Could not reach GitHub while offline. Try again when connected.',
    };
  }
  return {
    state: 'error',
    message: msg || 'Could not check for updates right now.',
  };
}

function initAutoUpdater() {
  if (!app.isPackaged || isPortableBuild() || settings.privateRepoDetected) {
    return;
  }
  try {
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = {
      info: (m) => writeLog('INFO', 'updater', m),
      warn: (m) => writeLog('WARN', 'updater', m),
      error: (m) => writeLog('ERROR', 'updater', m),
      debug: () => {},
    };

    autoUpdater.on('checking-for-update', () => {
      sendUpdateStatus({ state: 'checking', message: 'Checking for updates…' });
    });

    autoUpdater.on('update-available', (info) => {
      sendUpdateStatus({
        state: 'available',
        version: info && info.version,
        message: `Version ${(info && info.version) || ''} is available and downloading in the background.`,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      sendUpdateStatus({
        state: 'downloading',
        progressPct: progress && progress.percent,
        message: `Downloading update… ${Math.round((progress && progress.percent) || 0)}%`,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      sendUpdateStatus({
        state: 'downloaded',
        version: info && info.version,
        message: `Version ${(info && info.version) || ''} is ready. Restart when you finish drawing.`,
      });
    });

    autoUpdater.on('update-not-available', () => {
      sendUpdateStatus({ state: 'up-to-date', message: 'You are using the latest version.' });
    });

    autoUpdater.on('error', (err) => {
      const classified = classifyUpdateError(err);
      if (classified.state === 'private-repo') {
        settings.privateRepoDetected = true;
        settings.autoUpdateEnabled = false;
        saveSettings();
      }
      writeLog('WARN', 'updater', classified.message, err && err.message);
      sendUpdateStatus(classified);
    });
  } catch (err) {
    writeLog('WARN', 'updater', 'electron-updater unavailable', err && err.message);
    autoUpdater = null;
  }
}

async function runUpdateCheck({ silent }) {
  if (isPortableBuild()) {
    const res = {
      state: 'portable-disabled',
      message: 'Automatic updates are turned off in the portable version.',
    };
    if (!silent) sendUpdateStatus(res);
    return res;
  }
  if (settings.privateRepoDetected) {
    const res = {
      state: 'private-repo',
      message: 'Automatic updates need a public repository, so they are turned off.',
    };
    if (!silent) sendUpdateStatus(res);
    return res;
  }
  if (!app.isPackaged) {
    const res = {
      state: 'disabled',
      message: 'Update checks run only in the installed desktop release.',
    };
    if (!silent) sendUpdateStatus(res);
    return res;
  }
  if (!autoUpdater) {
    initAutoUpdater();
  }
  if (!autoUpdater) {
    const res = {
      state: 'error',
      message: 'Update service is not available on this installation.',
    };
    if (!silent) sendUpdateStatus(res);
    return res;
  }
  if (updateCheckInFlight) {
    return lastUpdateStatus;
  }
  updateCheckInFlight = true;
  try {
    await autoUpdater.checkForUpdates();
    return lastUpdateStatus;
  } catch (err) {
    const classified = classifyUpdateError(err);
    if (classified.state === 'private-repo') {
      settings.privateRepoDetected = true;
      settings.autoUpdateEnabled = false;
      saveSettings();
    }
    writeLog('WARN', 'updater', `Update check failed (silent=${silent})`, err && err.message);
    if (!silent) {
      sendUpdateStatus(classified);
    }
    return classified;
  } finally {
    updateCheckInFlight = false;
  }
}

function showFriendlyErrorPage(reason) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  writeLog('ERROR', 'window', `Loading recovery screen: ${reason}`);
  const query = { reason: String(reason || 'Unexpected error').slice(0, 300) };
  mainWindow.loadFile(ERROR_HTML_PATH, { query }).catch((err) => {
    writeLog('ERROR', 'window', 'Failed to load error.html', err && err.message);
  });
}

function loadAppUrl(resetLayout) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const suffix = resetLayout ? '?gb_reset_layout=1' : '';
  if (protocolActive) {
    mainWindow.loadURL(`${APP_ORIGIN}/index.html${suffix}`).catch((err) => {
      writeLog('WARN', 'window', 'app:// load failed, falling back to file://', err && err.message);
      const indexPath = path.join(APP_DIR, 'index.html');
      mainWindow
        .loadFile(indexPath, resetLayout ? { query: { gb_reset_layout: '1' } } : undefined)
        .catch((err2) => showFriendlyErrorPage(err2 && err2.message));
    });
  } else {
    const indexPath = path.join(APP_DIR, 'index.html');
    mainWindow
      .loadFile(indexPath, resetLayout ? { query: { gb_reset_layout: '1' } } : undefined)
      .catch((err) => showFriendlyErrorPage(err && err.message));
  }
}

function buildSaveFilters(suggestedName, mimeType) {
  const ext = path.extname(suggestedName || '').replace(/^\./, '').toLowerCase();
  const known = {
    pdf: { name: 'PDF Document', extensions: ['pdf'] },
    png: { name: 'PNG Image', extensions: ['png'] },
    jpg: { name: 'JPEG Image', extensions: ['jpg', 'jpeg'] },
    jpeg: { name: 'JPEG Image', extensions: ['jpg', 'jpeg'] },
    svg: { name: 'SVG Vector Image', extensions: ['svg'] },
    csv: { name: 'CSV Spreadsheet', extensions: ['csv'] },
    json: { name: 'GraphBook Backup (JSON)', extensions: ['json'] },
  };
  const filters = [];
  if (ext && known[ext]) {
    filters.push(known[ext]);
  } else if (mimeType && mimeType.includes('pdf')) {
    filters.push(known.pdf);
  }
  filters.push({ name: 'All Files', extensions: ['*'] });
  return filters;
}

function configureMenu() {
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'appMenu' },
        {
          role: 'editMenu',
          submenu: [
            { role: 'undo' },
            { role: 'redo' },
            { type: 'separator' },
            { role: 'cut' },
            { role: 'copy' },
            { role: 'paste' },
            { role: 'selectAll' },
          ],
        },
      ]),
    );
  } else {
    Menu.setApplicationMenu(null);
  }
}

function registerIpcHandlers() {
  ipcMain.handle('gb:get-info', () => ({
    version: app.getVersion(),
    electronVersion: process.versions.electron,
    chromeVersion: process.versions.chrome,
    platform: process.platform,
    isPortable: isPortableBuild(),
    isPackaged: app.isPackaged,
    disableHardwareAcceleration: Boolean(settings.disableHardwareAcceleration),
    autoUpdateEnabled: Boolean(settings.autoUpdateEnabled),
    privateRepoDetected: Boolean(settings.privateRepoDetected),
    logsPath: getLogFilePath(),
  }));

  ipcMain.handle('gb:save-file', async (_event, payload) => {
    try {
      if (!payload || !payload.data) {
        return { ok: false, error: 'No file data was supplied.' };
      }
      const rawName = path.basename(String(payload.suggestedName || 'graphbook-export'));
      const defaultDir =
        settings.lastSaveDir && fs.existsSync(settings.lastSaveDir)
          ? settings.lastSaveDir
          : app.getPath('documents');
      const result = await dialog.showSaveDialog(mainWindow || undefined, {
        title: 'Save file',
        defaultPath: path.join(defaultDir, rawName),
        filters: buildSaveFilters(rawName, payload.mimeType),
      });
      if (result.canceled || !result.filePath) {
        return { ok: false, cancelled: true };
      }
      const buf = Buffer.from(payload.data);
      fs.writeFileSync(result.filePath, buf);
      settings.lastSaveDir = path.dirname(result.filePath);
      saveSettings();
      return { ok: true, filePath: result.filePath };
    } catch (err) {
      writeLog('ERROR', 'save-file', 'Save dialog failed', err && err.stack);
      return { ok: false, error: (err && err.message) || 'Could not save file.' };
    }
  });

  ipcMain.handle('gb:open-logs-folder', async () => {
    try {
      const logDir = path.dirname(getLogFilePath());
      fs.mkdirSync(logDir, { recursive: true });
      const errMsg = await shell.openPath(logDir);
      if (errMsg) return { ok: false, error: errMsg };
      return { ok: true, path: logDir };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Could not open logs folder.' };
    }
  });

  ipcMain.handle('gb:open-devtools', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
    return { ok: true };
  });

  ipcMain.handle('gb:toggle-hw-accel-restart', (_event, disabled) => {
    settings.disableHardwareAcceleration = Boolean(disabled);
    saveSettings();
    app.relaunch();
    app.exit(0);
    return { ok: true };
  });

  ipcMain.handle('gb:set-auto-update', (_event, enabled) => {
    if (isPortableBuild() || settings.privateRepoDetected) {
      settings.autoUpdateEnabled = false;
    } else {
      settings.autoUpdateEnabled = Boolean(enabled);
    }
    saveSettings();
    return { ok: true, autoUpdateEnabled: settings.autoUpdateEnabled };
  });

  ipcMain.handle('gb:check-updates', () => runUpdateCheck({ silent: false }));

  ipcMain.handle('gb:install-update', () => {
    if (autoUpdater && app.isPackaged && !isPortableBuild()) {
      setImmediate(() => autoUpdater.quitAndInstall(false, true));
    }
    return { ok: true };
  });

  ipcMain.handle('gb:reload-app', () => {
    loadAppUrl(false);
  });

  ipcMain.handle('gb:reset-layout-reload', () => {
    loadAppUrl(true);
  });

  ipcMain.on('gb:log-error', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    writeLog(
      'ERROR',
      String(payload.source || 'renderer').slice(0, 64),
      String(payload.message || '').slice(0, 1000),
      payload.stack ? String(payload.stack).slice(0, 4000) : undefined,
    );
  });
}

function createMainWindow() {
  const winState = readWindowState();

  mainWindow = new BrowserWindow({
    width: winState.width,
    height: winState.height,
    x: winState.x,
    y: winState.y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: DESK_BG,
    title: 'GraphBook Pro',
    webPreferences: {
      preload: path.resolve(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (winState.isMaximized) {
      mainWindow.maximize();
    }
    mainWindow.show();
  });

  mainWindow.on('close', () => {
    saveWindowState(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const wc = mainWindow.webContents;

  // Lock down Chromium page zoom & overscroll
  wc.on('did-finish-load', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    wc.setZoomFactor(1);
    wc.setVisualZoomLevelLimits(1, 1).catch(() => {});
    wc.insertCSS('html, body { overscroll-behavior: none; }').catch(() => {});
  });

  wc.on('zoom-changed', () => {
    wc.setZoomFactor(1);
  });

  // Handle F11 fullscreen and keep browser Ctrl +/-/0 zoom from zooming the whole UI
  wc.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
      }
      return;
    }
    if (
      input.type === 'keyDown' &&
      (input.control || input.meta) &&
      !input.alt &&
      (input.key === '+' || input.key === '-' || input.key === '=' || input.key === '_' || input.key === '0')
    ) {
      event.preventDefault();
    }
  });

  // Strict navigation & external link policy
  wc.on('will-navigate', (event, targetUrl) => {
    if (isAppProtocolUrl(targetUrl)) return;
    if (targetUrl.startsWith(pathToFileURL(ERROR_HTML_PATH).toString())) return;
    if (!protocolActive && targetUrl.startsWith(pathToFileURL(APP_DIR).toString())) return;
    event.preventDefault();
    if (isSafeExternalHttpsUrl(targetUrl)) {
      void shell.openExternal(targetUrl);
    } else {
      writeLog('WARN', 'security', `Blocked navigation to: ${targetUrl}`);
    }
  });

  wc.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalHttpsUrl(url)) {
      void shell.openExternal(url);
    } else {
      writeLog('WARN', 'security', `Blocked new window for: ${url}`);
    }
    return { action: 'deny' };
  });

  // Friendly recovery screen on crash or failed load
  wc.on('render-process-gone', (_event, details) => {
    writeLog('ERROR', 'renderer', `Process gone: ${details.reason} (exit=${details.exitCode})`);
    if (details.reason !== 'clean-exit') {
      showFriendlyErrorPage(`The page stopped unexpectedly (${details.reason}).`);
    }
  });

  wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    // Ignore aborted navigations (-3)
    if (!isMainFrame || errorCode === -3) return;
    showFriendlyErrorPage(`Could not load the app (${errorCode}: ${errorDescription}) at ${validatedURL}`);
  });

  loadAppUrl(false);
}

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  process.on('uncaughtException', (err) => {
    writeLog('ERROR', 'main', 'Uncaught exception', err && err.stack);
  });

  process.on('unhandledRejection', (reason) => {
    writeLog('ERROR', 'main', 'Unhandled rejection', reason && (reason.stack || String(reason)));
  });

  app.whenReady().then(() => {
    configureMenu();
    registerAppProtocol();
    registerIpcHandlers();
    createMainWindow();
    initAutoUpdater();

    if (app.isPackaged && !isPortableBuild() && settings.autoUpdateEnabled && !settings.privateRepoDetected) {
      setTimeout(() => {
        void runUpdateCheck({ silent: true });
      }, AUTO_UPDATE_CHECK_DELAY_MS);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
