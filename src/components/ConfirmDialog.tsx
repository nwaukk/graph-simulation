import { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { resolveThemePalette } from '../core/themes';
import { useAppStore } from '../state/useAppStore';

export function ConfirmDialog() {
  const confirmDialog = useAppStore((s) => s.confirmDialog);
  const closeConfirmDialog = useAppStore((s) => s.closeConfirmDialog);
  const executeConfirmDialogAction = useAppStore((s) => s.executeConfirmDialogAction);
  const appearance = useAppStore((s) => s.appearance);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  const palette = resolveThemePalette(appearance);

  useEffect(() => {
    if (!confirmDialog) return;
    requestAnimationFrame(() => {
      cancelBtnRef.current?.focus();
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeConfirmDialog();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeConfirmDialog, confirmDialog]);

  if (!confirmDialog) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/45 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          closeConfirmDialog();
        }
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="gb-confirm-title"
        aria-describedby="gb-confirm-msg"
        className="w-full max-w-sm rounded border shadow-xl"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div
          className="flex items-center justify-between gap-2 border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B42318]" aria-hidden="true" />
            <h2 id="gb-confirm-title">{confirmDialog.title}</h2>
          </div>
          <button
            type="button"
            onClick={closeConfirmDialog}
            aria-label="Close confirmation dialog"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 py-3 text-sm leading-relaxed" id="gb-confirm-msg">
          {confirmDialog.message}
        </div>

        <div
          className="flex items-center justify-end gap-2 border-t px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={closeConfirmDialog}
            className="inline-flex min-h-[44px] items-center justify-center rounded border px-4 text-xs font-bold hover:opacity-85"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={executeConfirmDialogAction}
            className="inline-flex min-h-[44px] items-center justify-center rounded bg-[#B42318] px-4 text-xs font-bold text-white hover:opacity-90"
          >
            {confirmDialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
