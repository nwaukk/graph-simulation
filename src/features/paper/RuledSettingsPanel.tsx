import { X } from 'lucide-react';
import { resolveActiveRuledPage } from '../../core/notebooks';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

const SPACING_PRESETS = [6, 7, 8, 10];

export function RuledSettingsPanel() {
  const notebook = useAppStore((s) => s.notebook);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const appearance = useAppStore((s) => s.appearance);
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const updateRuledPageConfig = useAppStore((s) => s.updateRuledPageConfig);

  const palette = resolveThemePalette(appearance);
  const ruledPage = resolveActiveRuledPage(notebook, activeRuledPageId);

  if (activeModal !== 'ruled-settings' || !ruledPage || ruledPage.kind !== 'ruled') {
    return null;
  }

  const { config } = ruledPage;

  return (
    <aside
      role="dialog"
      aria-label="Ruled page settings"
      className="fixed right-4 top-16 z-50 w-[320px] max-w-[calc(100vw-2rem)] rounded border p-4 shadow-[0_8px_24px_rgba(15,23,42,0.18)]"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      <div
        className="flex items-center justify-between border-b pb-3"
        style={{ borderColor: palette.borderColor }}
      >
        <div>
          <h2 className="text-base font-bold">Ruled page settings</h2>
          <p className="text-xs" style={{ color: palette.textMuted }}>
            A4 facing sheet line spacing and margin
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveModal('none')}
          aria-label="Close ruled page settings"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
          style={{ color: palette.textMuted }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 space-y-4">
        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="ruled-spacing-range" className="font-bold">
              Line spacing
            </label>
            <span className="font-bold tabular-nums">{config.lineSpacingMm} mm</span>
          </div>
          <input
            id="ruled-spacing-range"
            type="range"
            min={5}
            max={14}
            step={0.5}
            value={config.lineSpacingMm}
            onChange={(e) =>
              updateRuledPageConfig(ruledPage.id, 'Change ruled line spacing', {
                lineSpacingMm: Number(e.target.value),
              })
            }
            className="mt-2 w-full accent-[#1F5FBF]"
          />
          <div className="mt-2 flex gap-1.5">
            {SPACING_PRESETS.map((mm) => {
              const active = Math.abs(config.lineSpacingMm - mm) < 0.01;
              return (
                <button
                  key={mm}
                  type="button"
                  onClick={() =>
                    updateRuledPageConfig(ruledPage.id, `Set ${mm} mm spacing`, {
                      lineSpacingMm: mm,
                    })
                  }
                  className="min-h-[44px] flex-1 rounded border px-2 py-1 text-xs font-bold tabular-nums transition-colors"
                  style={
                    active
                      ? {
                          backgroundColor: palette.accent,
                          borderColor: palette.accent,
                          color: palette.accentContrast,
                        }
                      : {
                          backgroundColor: palette.surfaceAltBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }
                  }
                >
                  {mm} mm
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t pt-3" style={{ borderColor: palette.borderColor }}>
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between text-sm font-bold">
            <span>Show left margin line</span>
            <input
              type="checkbox"
              checked={config.showMargin}
              onChange={(e) =>
                updateRuledPageConfig(
                  ruledPage.id,
                  e.target.checked ? 'Show margin line' : 'Hide margin line',
                  { showMargin: e.target.checked },
                )
              }
              className="h-4 w-4 accent-[#1F5FBF]"
            />
          </label>

          <label className="mt-2 block text-xs" style={{ color: palette.textMuted }}>
            <div className="flex justify-between">
              <span>Margin offset</span>
              <span className="font-bold tabular-nums" style={{ color: palette.textPrimary }}>
                {config.marginXmm} mm
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={45}
              step={1}
              value={config.marginXmm}
              disabled={!config.showMargin}
              aria-label="Margin offset in millimetres"
              onChange={(e) =>
                updateRuledPageConfig(ruledPage.id, 'Adjust margin offset', {
                  marginXmm: Number(e.target.value),
                })
              }
              className="mt-1 w-full accent-[#1F5FBF] disabled:opacity-40"
            />
          </label>
        </div>
      </div>
    </aside>
  );
}
