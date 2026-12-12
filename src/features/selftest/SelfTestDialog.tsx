import { CheckCircle2, Play, X, XCircle } from 'lucide-react';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

export function SelfTestDialog() {
  const appearance = useAppStore((s) => s.appearance);
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const selfTestResult = useAppStore((s) => s.selfTestResult);
  const executeSelfTests = useAppStore((s) => s.executeSelfTests);

  if (activeModal !== 'self-test') {
    return null;
  }

  const palette = resolveThemePalette(appearance);
  const allPassed = selfTestResult !== null && selfTestResult.failedCount === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setActiveModal('none');
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="selftest-title"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded border shadow-[0_12px_36px_rgba(15,23,42,0.24)]"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div>
            <h2 id="selftest-title" className="text-lg font-bold">
              Core engine self-test
            </h2>
            <p className="text-xs" style={{ color: palette.textMuted }}>
              Automated verification of coordinate maths, zoom/pan, dock safety, themes and commands
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close self-test"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {selfTestResult ? (
            <>
              <div
                className={`mb-4 flex items-center justify-between rounded border px-4 py-3 ${
                  allPassed
                    ? 'border-[#3F8F6B] bg-[#B8DCC8]/20'
                    : 'border-[#D9534F] bg-[#D9534F]/15'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {allPassed ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#3F8F6B]" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-[#D9534F]" aria-hidden="true" />
                  )}
                  <span className="text-sm font-bold tabular-nums">
                    {allPassed ? 'ALL CHECKS PASSED' : 'CHECKS FAILED'} ·{' '}
                    {selfTestResult.passedCount} of {selfTestResult.total} passed
                  </span>
                </div>
                <span className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
                  {new Date(selfTestResult.ranAt).toLocaleTimeString('en-GB')}
                </span>
              </div>

              <ul
                className="divide-y border"
                style={{ borderColor: palette.borderColor }}
              >
                {selfTestResult.cases.map((tc) => (
                  <li
                    key={tc.id}
                    className="px-4 py-3"
                    style={{ borderColor: palette.borderColor }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-bold">{tc.name}</p>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 text-xs font-bold ${
                          tc.passed ? 'text-[#3F8F6B]' : 'text-[#D9534F]'
                        }`}
                      >
                        {tc.passed ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                        )}
                        {tc.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2"
                      style={{ color: palette.textMuted }}
                    >
                      <div>
                        <span className="font-bold" style={{ color: palette.textPrimary }}>
                          Expected:{' '}
                        </span>
                        <span className="tabular-nums">{tc.expected}</span>
                      </div>
                      <div>
                        <span className="font-bold" style={{ color: palette.textPrimary }}>
                          Actual:{' '}
                        </span>
                        <span className="tabular-nums">{tc.actual}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm" style={{ color: palette.textMuted }}>
              No test run yet. Click Re-run tests below.
            </p>
          )}
        </div>

        <div
          className="flex items-center justify-end gap-2 border-t px-5 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <button
            type="button"
            onClick={executeSelfTests}
            className="inline-flex min-h-[44px] items-center gap-2 rounded px-4 py-2 text-sm font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Re-run tests
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="inline-flex min-h-[44px] items-center rounded border px-4 py-2 text-sm font-bold hover:opacity-85"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
