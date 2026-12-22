import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  Info,
  RefreshCw,
  Terminal,
  Wrench,
  X,
  ZapOff,
} from 'lucide-react';
import {
  getDesktopApi,
  type DesktopAppInfo,
  type DesktopUpdateStatus,
} from '../../core/desktop';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

export function DesktopTroubleshootingDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const palette = resolveThemePalette(appearance);

  const [info, setInfo] = useState<DesktopAppInfo | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);

  const api = getDesktopApi();
  const isOpen = activeModal === 'desktop-troubleshooting' && api !== null;

  useEffect(() => {
    if (!isOpen || !api) return;
    setStatusNote(null);
    setConfirmRestart(false);
    void api.getInfo().then(setInfo).catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setActiveModal('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [api, isOpen, setActiveModal]);

  if (!isOpen || !api) return null;

  const hwDisabled = Boolean(info?.disableHardwareAcceleration);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) setActiveModal('none');
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="desktop-troubleshoot-title"
        className="w-full max-w-md rounded border shadow-[0_14px_38px_rgba(15,23,42,0.26)]"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
            <h2 id="desktop-troubleshoot-title" className="text-base font-bold">
              Troubleshooting
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close troubleshooting"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-sm">
          <button
            type="button"
            onClick={() => {
              void api.openLogsFolder().then((res) => {
                setStatusNote(
                  res.ok
                    ? 'Opened the logs folder.'
                    : `Could not open logs folder: ${res.error ?? 'Unknown error'}`,
                );
              });
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded border px-3 py-2 text-left font-bold hover:opacity-90"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <FolderOpen className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
            <span>Open logs folder</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void api.openDevTools().then(() => {
                setStatusNote('Opened developer tools.');
              });
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded border px-3 py-2 text-left font-bold hover:opacity-90"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <Terminal className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
            <span>Open developer tools</span>
          </button>

          <div
            className="rounded border p-3"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <div className="flex items-start gap-2.5">
              <ZapOff className="mt-0.5 h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">Hardware acceleration</p>
                <p className="mt-0.5 text-xs" style={{ color: palette.textMuted }}>
                  {hwDisabled
                    ? 'Hardware acceleration is currently turned off (compatibility mode for older computers).'
                    : 'Turn this off if the screen flickers, draws slowly or stays blank on an older computer.'}
                </p>
                {!confirmRestart ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(true)}
                    className="mt-2.5 inline-flex min-h-[40px] items-center rounded border px-3 text-xs font-bold hover:opacity-90"
                    style={{
                      backgroundColor: palette.surfaceBg,
                      borderColor: palette.borderColor,
                      color: palette.textPrimary,
                    }}
                  >
                    {hwDisabled
                      ? 'Turn on hardware acceleration (restart)'
                      : 'Turn off hardware acceleration (restart)'}
                  </button>
                ) : (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void api.setHardwareAccelerationDisabledAndRestart(!hwDisabled);
                      }}
                      className="inline-flex min-h-[40px] items-center rounded px-3 text-xs font-bold"
                      style={{
                        backgroundColor: palette.accent,
                        color: palette.accentContrast,
                      }}
                    >
                      Save and restart now
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestart(false)}
                      className="inline-flex min-h-[40px] items-center rounded border px-3 text-xs font-bold"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {info?.logsPath && (
            <p className="break-all text-xs" style={{ color: palette.textMuted }}>
              Log file: {info.logsPath}
            </p>
          )}
          {statusNote && (
            <p role="status" className="text-xs font-bold" style={{ color: palette.accent }}>
              {statusNote}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function DesktopAboutDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const palette = resolveThemePalette(appearance);

  const [info, setInfo] = useState<DesktopAppInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState<DesktopUpdateStatus>({ state: 'idle' });

  const api = getDesktopApi();
  const isOpen = activeModal === 'desktop-about' && api !== null;

  useEffect(() => {
    if (!isOpen || !api) return;
    void api.getInfo().then(setInfo).catch(() => {});
    const unsub = api.onUpdateStatus((status) => {
      setUpdateStatus(status);
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setActiveModal('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unsub();
      window.removeEventListener('keydown', onKey);
    };
  }, [api, isOpen, setActiveModal]);

  if (!isOpen || !api) return null;

  const updatesBlocked = Boolean(info?.isPortable || info?.privateRepoDetected);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) setActiveModal('none');
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="desktop-about-title"
        className="w-full max-w-md rounded border shadow-[0_14px_38px_rgba(15,23,42,0.26)]"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="flex items-center gap-2">
            <Info className="h-5 w-5 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
            <h2 id="desktop-about-title" className="text-base font-bold">
              About GraphBook Pro
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close about dialog"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-4 text-sm">
          <div>
            <p className="text-lg font-bold">GraphBook Pro</p>
            <p className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
              Version {info?.version ?? '…'}
              {info?.isPortable ? ' · Portable edition' : ''}
            </p>
            <p className="mt-1 text-xs" style={{ color: palette.textMuted }}>
              A digital mathematics graph booklet with accurate plotting, equation solving, handwriting and PDF annotation.
            </p>
          </div>

          <div
            className="space-y-2 rounded border p-3 text-xs"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <label className="font-bold" htmlFor="desktop-auto-update-toggle">
                Automatic updates
              </label>
              <input
                id="desktop-auto-update-toggle"
                type="checkbox"
                checked={Boolean(info?.autoUpdateEnabled) && !updatesBlocked}
                disabled={updatesBlocked}
                onChange={(e) => {
                  const next = e.target.checked;
                  void api.setAutoUpdateEnabled(next).then((res) => {
                    setInfo((prev) =>
                      prev ? { ...prev, autoUpdateEnabled: res.autoUpdateEnabled } : prev,
                    );
                  });
                }}
                className="h-4 w-4 accent-[#1F5FBF]"
              />
            </div>

            {info?.isPortable && (
              <p style={{ color: palette.textMuted }}>
                Automatic updates are turned off in the portable version. Download a newer portable file from GitHub Releases when you want to upgrade.
              </p>
            )}

            {info?.privateRepoDetected && (
              <p style={{ color: palette.textMuted }}>
                Automatic updates need a public GitHub repository, so they are turned off for this private repository.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={updateStatus.state === 'checking'}
                onClick={() => {
                  setUpdateStatus({ state: 'checking', message: 'Checking for updates…' });
                  void api.checkForUpdates().then(setUpdateStatus);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded px-3 text-xs font-bold disabled:opacity-60"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentContrast,
                }}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${updateStatus.state === 'checking' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Check for updates
              </button>

              {updateStatus.state === 'downloaded' && (
                <button
                  type="button"
                  onClick={() => {
                    void api.installDownloadedUpdate();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded border px-3 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.accent,
                    color: palette.accent,
                  }}
                >
                  Restart and install {updateStatus.version ?? ''}
                </button>
              )}
            </div>

            {updateStatus.state !== 'idle' && (
              <p role="status" className="flex items-center gap-1.5 pt-1" style={{ color: palette.textPrimary }}>
                {updateStatus.state === 'up-to-date' && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#009E73]" aria-hidden="true" />
                )}
                <span>
                  {updateStatus.message ??
                    (updateStatus.state === 'checking'
                      ? 'Checking for updates…'
                      : updateStatus.state === 'up-to-date'
                        ? 'You are using the latest version.'
                        : updateStatus.state === 'offline'
                          ? 'Could not reach GitHub while offline.'
                          : updateStatus.state === 'portable-disabled'
                            ? 'Updates are turned off in the portable version.'
                            : updateStatus.state === 'private-repo'
                              ? 'Automatic updates need a public repository and have been turned off.'
                              : updateStatus.state === 'downloaded'
                                ? `Version ${updateStatus.version ?? ''} is ready. Restart when you are done drawing.`
                                : updateStatus.state === 'downloading'
                                  ? `Downloading update… ${Math.round(updateStatus.progressPct ?? 0)}%`
                                  : '')}
                </span>
              </p>
            )}
          </div>

          {info && (
            <p className="text-[11px] tabular-nums" style={{ color: palette.textMuted }}>
              Electron {info.electronVersion} · Chromium {info.chromeVersion} · {info.platform}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function DesktopUpdateBanner() {
  const appearance = useAppStore((s) => s.appearance);
  const palette = resolveThemePalette(appearance);
  const [status, setStatus] = useState<DesktopUpdateStatus | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  const api = getDesktopApi();

  useEffect(() => {
    if (!api) return;
    return api.onUpdateStatus((next) => {
      if (next.state === 'downloaded') {
        setStatus(next);
      }
    });
  }, [api]);

  if (!api || !status || status.state !== 'downloaded') return null;
  if (dismissedVersion && status.version === dismissedVersion) return null;

  return (
    <div className="pointer-events-none fixed bottom-12 left-1/2 z-[75] w-[min(460px,calc(100vw-32px))] -translate-x-1/2">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded border px-3.5 py-2.5 shadow-[0_10px_28px_rgba(15,23,42,0.22)]"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.accent,
          color: palette.textPrimary,
        }}
      >
        <div className="min-w-0 flex-1 text-xs">
          <p className="font-bold">Update ready</p>
          <p style={{ color: palette.textMuted }}>
            GraphBook Pro {status.version ?? ''} has downloaded. Restart when you finish your current step.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void api.installDownloadedUpdate()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded px-3 text-xs font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Restart to update
          </button>
          <button
            type="button"
            onClick={() => setDismissedVersion(status.version ?? 'dismissed')}
            className="inline-flex min-h-[38px] items-center rounded border px-2.5 text-xs font-bold"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
