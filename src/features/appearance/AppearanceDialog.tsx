import { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  resolveThemePalette,
  THEME_PRESETS,
  type CustomAppearanceOverrides,
  type ThemeId,
} from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

const FONT_SIZES = [14, 16, 18, 20];

const COLOR_CONTROLS: Array<{
  key: keyof CustomAppearanceOverrides;
  label: string;
}> = [
  { key: 'paperBg', label: 'Paper background' },
  { key: 'minorGrid', label: 'Minor grid (2 mm)' },
  { key: 'middleGrid', label: 'Middle grid (10 mm)' },
  { key: 'majorGrid', label: 'Major grid (20 mm)' },
  { key: 'ruledLine', label: 'Ruled lines' },
  { key: 'marginLine', label: 'Margin line' },
  { key: 'axisColor', label: 'Axis colour' },
];

export function AppearanceDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const setThemeId = useAppStore((s) => s.setThemeId);
  const setFontSizePx = useAppStore((s) => s.setFontSizePx);
  const setAppearanceOverride = useAppStore((s) => s.setAppearanceOverride);
  const resetAppearance = useAppStore((s) => s.resetAppearance);

  const [confirmReset, setConfirmReset] = useState(false);

  if (activeModal !== 'appearance') {
    return null;
  }

  const palette = resolveThemePalette(appearance);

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
        aria-labelledby="appearance-title"
        className="flex max-h-[88vh] w-full max-w-xl flex-col rounded border shadow-[0_14px_38px_rgba(15,23,42,0.24)]"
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
            <h2 id="appearance-title" className="text-lg font-bold">
              Themes and appearance
            </h2>
            <p className="text-xs" style={{ color: palette.textMuted }}>
              Choose a booklet theme, custom paper and line colours, and interface font size
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close appearance settings"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Theme presets */}
          <section aria-label="Theme presets">
            <h3 className="mb-2 text-sm font-bold">Theme preset</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(Object.keys(THEME_PRESETS) as ThemeId[]).map((id) => {
                const preset = THEME_PRESETS[id];
                const selected = appearance.themeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setThemeId(id)}
                    aria-pressed={selected}
                    className="flex min-h-[64px] items-center gap-3 rounded border p-3 text-left transition-colors"
                    style={{
                      backgroundColor: selected ? `${palette.accent}14` : palette.surfaceAltBg,
                      borderColor: selected ? palette.accent : palette.borderColor,
                    }}
                  >
                    {/* Mini swatch preview */}
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 flex-col justify-between rounded border p-1"
                      style={{
                        backgroundColor: preset.paperBg,
                        borderColor: preset.majorGrid,
                      }}
                    >
                      <span className="h-1 w-full" style={{ backgroundColor: preset.majorGrid }} />
                      <span className="h-1 w-full" style={{ backgroundColor: preset.ruledLine }} />
                      <span className="h-1 w-2/3" style={{ backgroundColor: preset.marginLine }} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{preset.name}</span>
                      <span className="block text-xs" style={{ color: palette.textMuted }}>
                        {preset.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Font size */}
          <section aria-label="Interface font size">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">Interface font size</h3>
              <span className="text-xs font-bold tabular-nums">{appearance.fontSizePx} px</span>
            </div>
            <div className="flex gap-2">
              {FONT_SIZES.map((sz) => {
                const active = appearance.fontSizePx === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setFontSizePx(sz)}
                    aria-pressed={active}
                    className="min-h-[44px] flex-1 rounded border px-3 py-1.5 text-sm font-bold tabular-nums"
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
                    {sz} px
                  </button>
                );
              })}
            </div>
          </section>

          {/* Custom colours + live swatch preview */}
          <section aria-label="Custom paper and line colours">
            <h3 className="mb-2 text-sm font-bold">Custom colours</h3>

            {/* Live miniature paper + grid + ruled + axis sample */}
            <div
              aria-label="Colour preview"
              className="mb-3 grid grid-cols-2 overflow-hidden rounded border"
              style={{
                borderColor: palette.borderColor,
                backgroundColor: palette.paperBg,
              }}
            >
              <div
                className="relative h-20 border-r p-2"
                style={{
                  borderColor: palette.borderColor,
                  backgroundImage: `linear-gradient(to right, ${palette.minorGrid} 1px, transparent 1px), linear-gradient(to bottom, ${palette.minorGrid} 1px, transparent 1px), linear-gradient(to right, ${palette.majorGrid} 1px, transparent 1px), linear-gradient(to bottom, ${palette.majorGrid} 1px, transparent 1px)`,
                  backgroundSize: '8px 8px, 8px 8px, 32px 32px, 32px 32px',
                }}
              >
                {/* Sample axis cross */}
                <div
                  className="absolute inset-y-2 left-1/2 w-[2px]"
                  style={{ backgroundColor: palette.axisColor }}
                />
                <div
                  className="absolute inset-x-2 top-1/2 h-[2px]"
                  style={{ backgroundColor: palette.axisColor }}
                />
                <span
                  className="relative rounded px-1 text-[11px] font-bold"
                  style={{ backgroundColor: palette.paperBg, color: palette.inkColor }}
                >
                  Graph & axes
                </span>
              </div>

              <div
                className="relative h-20 p-2"
                style={{
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent 14px, ${palette.ruledLine} 14px, ${palette.ruledLine} 15px)`,
                }}
              >
                <div
                  className="absolute inset-y-0 left-6 w-[2px]"
                  style={{ backgroundColor: palette.marginLine }}
                />
                <span
                  className="relative ml-6 text-[11px] font-bold"
                  style={{ color: palette.inkColor }}
                >
                  Ruled & margin
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {COLOR_CONTROLS.map(({ key, label }) => {
                const value = palette[key];
                const isOverridden = appearance.overrides[key] !== null;
                return (
                  <div
                    key={key}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded border px-3 py-1.5"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                    }}
                  >
                    <label className="flex flex-1 cursor-pointer items-center justify-between gap-2 text-xs font-bold">
                      <span>{label}</span>
                      <span className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={value}
                          aria-label={label}
                          onChange={(e) => setAppearanceOverride(key, e.target.value)}
                          className="h-7 w-8 cursor-pointer rounded border bg-transparent p-0.5"
                          style={{ borderColor: palette.borderColor }}
                        />
                        <span className="tabular-nums uppercase" style={{ color: palette.textMuted }}>
                          {value}
                        </span>
                      </span>
                    </label>
                    {isOverridden && (
                      <button
                        type="button"
                        onClick={() => setAppearanceOverride(key, null)}
                        title={`Reset ${label.toLowerCase()} to theme default`}
                        aria-label={`Reset ${label}`}
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded text-xs hover:opacity-80"
                        style={{ color: palette.textMuted }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div
          className="flex items-center justify-between gap-2 border-t px-5 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded border px-3 py-2 text-xs font-bold hover:opacity-85"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset appearance
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetAppearance();
                  setConfirmReset(false);
                }}
                className="min-h-[44px] rounded bg-[#D9534F] px-3 py-1.5 text-xs font-bold text-white"
              >
                Confirm reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] rounded border px-3 py-1.5 text-xs font-bold"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                }}
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="min-h-[44px] rounded px-4 py-2 text-sm font-bold"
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
