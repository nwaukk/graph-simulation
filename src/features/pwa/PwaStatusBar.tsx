import { useEffect, useState } from 'react';
import { RefreshCw, Share2, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isDesktopBuild } from '../../core/desktop';
import { recordAppError } from '../../core/errorLog';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

export function PwaUpdateBanner() {
  const appearance = useAppStore((s) => s.appearance);
  const palette = resolveThemePalette(appearance);
  const [dismissedUpdate, setDismissedUpdate] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Gently check for a waiting update once an hour without interrupting active work
      window.setInterval(() => {
        if (navigator.onLine) {
          void registration.update().catch(() => {});
        }
      }, 60 * 60 * 1000);
    },
    onRegisterError(error) {
      recordAppError({
        source: 'Offline cache',
        kind: 'runtime',
        message: error instanceof Error ? error.message : String(error),
      });
    },
  });

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (isDesktopBuild()) {
    return null;
  }

  const showUpdate = needRefresh && !dismissedUpdate;
  if (!showUpdate && isOnline) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed bottom-16 left-3 right-[72px] z-[70] flex flex-col gap-2 sm:bottom-10 sm:left-1/2 sm:right-auto sm:w-[min(460px,calc(100vw-160px))] sm:-translate-x-1/2">
      {showUpdate && (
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
            <p className="font-bold">Update available</p>
            <p style={{ color: palette.textMuted }}>
              A newer version of GraphBook Pro is ready. Reload when you finish your current step.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void updateServiceWorker(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded px-3 text-xs font-bold"
              style={{
                backgroundColor: palette.accent,
                color: palette.accentContrast,
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Update available, reload
            </button>
            <button
              type="button"
              onClick={() => {
                setDismissedUpdate(true);
                setNeedRefresh(false);
              }}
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
      )}

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto mx-auto inline-flex items-center gap-2 rounded border px-3 py-1.5 text-xs font-bold shadow-sm"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
          <span>Working offline — notebooks save locally on this device</span>
        </div>
      )}
    </div>
  );
}

interface IosInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export function IosInstallModal({ open, onClose }: IosInstallModalProps) {
  const appearance = useAppStore((s) => s.appearance);
  const palette = resolveThemePalette(appearance);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-title"
        className="w-full max-w-sm rounded border p-5 shadow-[0_12px_36px_rgba(15,23,42,0.24)]"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Share2 className="h-5 w-5 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
            <h2 id="ios-install-title" className="text-base font-bold">
              Install GraphBook Pro on iPad or iPhone
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
          <li>
            Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
          </li>
          <li>
            Scroll down and tap <strong>Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong>Add</strong> to keep GraphBook Pro ready offline like a dedicated app.
          </li>
        </ol>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center rounded px-4 text-sm font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
