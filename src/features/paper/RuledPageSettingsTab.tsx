import { resolveActiveRuledPage } from '../../core/notebooks';
import type { ThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

const SPACING_PRESETS = [6, 7, 8, 10];
const PAPER_BG_SWATCHES = [
  { label: 'Warm ivory', hex: '#FEFEFC' },
  { label: 'Crisp white', hex: '#FFFFFF' },
  { label: 'Cream note', hex: '#FAF6E8' },
  { label: 'Soft mint', hex: '#F1F8F4' },
  { label: 'Pale sky', hex: '#F2F7FC' },
];
const LINE_COLOR_SWATCHES = [
  { label: 'Classic blue', hex: '#A9C4E8' },
  { label: 'Slate grey', hex: '#CBD5E1' },
  { label: 'Soft teal', hex: '#99D5CA' },
  { label: 'Warm sepia', hex: '#D6C7B2' },
];
const MARGIN_COLOR_SWATCHES = [
  { label: 'Classic red', hex: '#D9534F' },
  { label: 'Navy ink', hex: '#1B2A4A' },
  { label: 'Muted rose', hex: '#C27C88' },
  { label: 'Slate', hex: '#64748B' },
];

interface RuledPageSettingsTabProps {
  palette: ThemePalette;
}

export function RuledPageSettingsTab({ palette }: RuledPageSettingsTabProps) {
  const notebook = useAppStore((s) => s.notebook);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);
  const updateRuledPageConfig = useAppStore((s) => s.updateRuledPageConfig);

  const ruledPage = resolveActiveRuledPage(notebook, activeRuledPageId);
  if (!ruledPage || ruledPage.kind !== 'ruled') {
    return (
      <div className="p-4 text-xs" style={{ color: palette.textMuted }}>
        Open a ruled page to adjust its line spacing, margin and colours.
      </div>
    );
  }

  const { config } = ruledPage;
  const activePaperBg = config.paperBg ?? palette.paperBg;
  const activeLineColor = config.lineColor ?? palette.ruledLine;
  const activeMarginColor = config.marginColor ?? palette.marginLine;

  return (
    <div className="space-y-4 p-3">
      <div>
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="side-ruled-spacing" className="font-bold">
            Line spacing
          </label>
          <span className="font-bold tabular-nums">{config.lineSpacingMm} mm</span>
        </div>
        <input
          id="side-ruled-spacing"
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
        <div className="mt-2 grid grid-cols-4 gap-1">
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
                className="min-h-[34px] rounded border text-[11px] font-bold tabular-nums"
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
                {mm}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t pt-3" style={{ borderColor: palette.borderColor }}>
        <label className="flex min-h-[38px] cursor-pointer items-center justify-between text-xs font-bold">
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
            onChange={(e) =>
              updateRuledPageConfig(ruledPage.id, 'Adjust margin offset', {
                marginXmm: Number(e.target.value),
              })
            }
            className="mt-1 w-full accent-[#1F5FBF] disabled:opacity-40"
          />
        </label>
      </div>

      <div className="space-y-3 border-t pt-3" style={{ borderColor: palette.borderColor }}>
        <div>
          <span className="text-xs font-bold">Paper colour</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {PAPER_BG_SWATCHES.map((sw) => {
              const active = activePaperBg.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  aria-label={`Paper colour ${sw.label}`}
                  aria-pressed={active}
                  onClick={() =>
                    updateRuledPageConfig(ruledPage.id, 'Change paper colour', {
                      paperBg: sw.hex,
                    })
                  }
                  className="h-7 w-7 rounded border-2"
                  style={{
                    backgroundColor: sw.hex,
                    borderColor: active ? palette.accent : palette.borderColor,
                  }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-bold">Line colour</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {LINE_COLOR_SWATCHES.map((sw) => {
              const active = activeLineColor.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  aria-label={`Line colour ${sw.label}`}
                  aria-pressed={active}
                  onClick={() =>
                    updateRuledPageConfig(ruledPage.id, 'Change ruled line colour', {
                      lineColor: sw.hex,
                    })
                  }
                  className="h-7 w-7 rounded border-2"
                  style={{
                    backgroundColor: sw.hex,
                    borderColor: active ? palette.accent : palette.borderColor,
                  }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-bold">Margin colour</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {MARGIN_COLOR_SWATCHES.map((sw) => {
              const active = activeMarginColor.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  aria-label={`Margin colour ${sw.label}`}
                  aria-pressed={active}
                  onClick={() =>
                    updateRuledPageConfig(ruledPage.id, 'Change margin colour', {
                      marginColor: sw.hex,
                    })
                  }
                  className="h-7 w-7 rounded border-2"
                  style={{
                    backgroundColor: sw.hex,
                    borderColor: active ? palette.accent : palette.borderColor,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
