import { useEffect, useState } from 'react';
import { AlertCircle, Copy, Trash2, X } from 'lucide-react';
import {
  clearErrorLog,
  getErrorLog,
  subscribeErrorLog,
  type ErrorLogEntry,
} from '../../core/errorLog';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

export function ErrorLogDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const palette = resolveThemePalette(appearance);

  const [entries, setEntries] = useState<ErrorLogEntry[]>(() => getErrorLog());
  const [copied, setCopied] = useState(false);

  const isOpen = activeModal === 'error-log';

  useEffect(() => {
    if (!isOpen) return;
    setEntries(getErrorLog());
    const unsub = subscribeErrorLog(() => {
      setEntries(getErrorLog());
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
  }, [isOpen, setActiveModal]);

  if (!isOpen) return null;

  const handleCopy = () => {
    const text = entries
      .map(
        (e) =>
          `[${e.timestamp}] (${e.kind}) Panel: ${e.source} | View: ${e.activeView}\n${e.message}${e.stack ? `\n${e.stack}` : ''}`,
      )
      .join('\n\n---\n\n');
    try {
      void navigator.clipboard?.writeText(text).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      });
    } catch {
      setCopied(false);
    }
  };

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
        aria-labelledby="error-log-title"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded border shadow-[0_14px_38px_rgba(15,23,42,0.26)]"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
            <div>
              <h2 id="error-log-title" className="text-base font-bold">
                Error log
              </h2>
              <p className="text-xs" style={{ color: palette.textMuted }}>
                Last 20 recorded errors with panel and active view
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close error log"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {entries.length === 0 ? (
            <div
              className="rounded border p-6 text-center text-sm"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textMuted,
              }}
            >
              No errors recorded.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded border p-3 text-xs"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">
                      {entry.source}{' '}
                      <span className="font-normal" style={{ color: palette.textMuted }}>
                        · View: {entry.activeView} · {entry.kind}
                      </span>
                    </span>
                    <span className="tabular-nums" style={{ color: palette.textMuted }}>
                      {new Date(entry.timestamp).toLocaleString('en-GB')}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-xs break-words">{entry.message}</p>
                  {entry.stack && (
                    <details className="mt-2">
                      <summary className="cursor-pointer font-semibold" style={{ color: palette.accent }}>
                        Technical details
                      </summary>
                      <pre
                        className="mt-1 max-h-40 overflow-auto rounded border p-2 text-[11px] whitespace-pre-wrap break-words"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                          color: palette.textMuted,
                        }}
                      >
                        {entry.stack}
                      </pre>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={entries.length === 0}
              onClick={handleCopy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded border px-3 text-xs font-bold disabled:opacity-40"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {copied ? 'Copied' : 'Copy log'}
            </button>
            <button
              type="button"
              disabled={entries.length === 0}
              onClick={() => clearErrorLog()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded border px-3 text-xs font-bold disabled:opacity-40"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: '#B42318',
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear log
            </button>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="inline-flex min-h-[40px] items-center rounded px-4 text-xs font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
