import { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { cloneGridSettings, createDefaultGridSettings } from '../../core/defaults';
import { resolveActiveGraphPage } from '../../core/notebooks';
import { resolveThemePalette } from '../../core/themes';
import type { GridLineStyle, GridSettings } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

type GridLevelKey = keyof GridSettings;

const LEVEL_META: Array<{ key: GridLevelKey; label: string; detail: string }> = [
  { key: 'minor', label: 'Minor lines', detail: '2 mm grid' },
  { key: 'middle', label: 'Middle lines', detail: '10 mm (1 cm)' },
  { key: 'major', label: 'Major lines', detail: '20 mm (2 cm)' },
];

export function GridSettingsPanel() {
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const appearance = useAppStore((s) => s.appearance);
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const updateGraphGridSettings = useAppStore((s) => s.updateGraphGridSettings);
  const resetGraphGridSettings = useAppStore((s) => s.resetGraphGridSettings);

  const palette = resolveThemePalette(appearance);
  const graphPage = resolveActiveGraphPage(notebook, activeGraphPageId);
  const [confirmReset, setConfirmReset] = useState(false);

  const [draft, setDraft] = useState<GridSettings>(() =>
    graphPage?.kind === 'graph'
      ? cloneGridSettings(graphPage.config.gridSettings)
      : createDefaultGridSettings(),
  );
  const commitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (graphPage?.kind === 'graph') {
      setDraft(cloneGridSettings(graphPage.config.gridSettings));
    }
  }, [graphPage]);

  useEffect(() => {
    setConfirmReset(false);
  }, [activeModal]);

  useEffect(() => {
    return () => {
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
      }
    };
  }, []);

  if (activeModal !== 'grid-settings' || !graphPage || graphPage.kind !== 'graph') {
    return null;
  }

  const commitNow = (label: string, next: GridSettings) => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    updateGraphGridSettings(graphPage.id, label, next);
  };

  const scheduleCommit = (label: string, next: GridSettings) => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
    }
    commitTimerRef.current = window.setTimeout(() => {
      commitTimerRef.current = null;
      updateGraphGridSettings(graphPage.id, label, next);
    }, 100);
  };

  const updateLevel = (
    level: GridLevelKey,
    patch: Partial<GridLineStyle>,
    label: string,
    immediate: boolean,
  ) => {
    const next: GridSettings = {
      ...draft,
      [level]: {
        ...draft[level],
        ...patch,
      },
    };
    setDraft(next);
    if (immediate) {
      commitNow(label, next);
    } else {
      scheduleCommit(label, next);
    }
  };

  return (
    <aside
      role="dialog"
      aria-label="Grid settings"
      className="fixed right-4 top-16 z-50 w-[340px] max-w-[calc(100vw-2rem)] rounded border p-4 shadow-[0_8px_24px_rgba(15,23,42,0.18)]"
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
          <h2 className="text-base font-bold">Grid settings</h2>
          <p className="text-xs" style={{ color: palette.textMuted }}>
            180 × 260 mm metric grid (9 × 13 major squares)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveModal('none')}
          aria-label="Close grid settings"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
          style={{ color: palette.textMuted }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 space-y-4">
        {LEVEL_META.map(({ key, label, detail }) => {
          const style = draft[key];
          const opacityPercent = Math.round(style.opacity * 100);
          return (
            <section
              key={key}
              aria-label={label}
              className="border-b pb-3 last:border-b-0 last:pb-0"
              style={{ borderColor: palette.borderColor }}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={style.visible}
                    onChange={(e) =>
                      updateLevel(
                        key,
                        { visible: e.target.checked },
                        `${e.target.checked ? 'Show' : 'Hide'} ${label.toLowerCase()}`,
                        true,
                      )
                    }
                    className="h-4 w-4 accent-[#1F5FBF]"
                  />
                  <span>{label}</span>
                  <span className="font-normal" style={{ color: palette.textMuted }}>
                    · {detail}
                  </span>
                </label>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-1.5 text-xs">
                  <span className="sr-only">{label} colour</span>
                  <input
                    type="color"
                    value={style.color}
                    aria-label={`${label} colour`}
                    disabled={!style.visible}
                    onChange={(e) =>
                      updateLevel(
                        key,
                        { color: e.target.value },
                        `Change ${label.toLowerCase()} colour`,
                        false,
                      )
                    }
                    onBlur={() => commitNow(`Change ${label.toLowerCase()} colour`, draft)}
                    className="h-7 w-8 cursor-pointer rounded border bg-transparent p-0.5 disabled:cursor-not-allowed disabled:opacity-40"
                    style={{ borderColor: palette.borderColor }}
                  />
                  <span className="tabular-nums uppercase" style={{ color: palette.textMuted }}>
                    {style.color}
                  </span>
                </label>
              </div>

              <div className="mt-1 grid grid-cols-2 gap-3">
                <label className="block text-xs" style={{ color: palette.textMuted }}>
                  <div className="flex justify-between">
                    <span>Opacity</span>
                    <span className="font-bold tabular-nums" style={{ color: palette.textPrimary }}>
                      {opacityPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={opacityPercent}
                    disabled={!style.visible}
                    aria-label={`${label} opacity`}
                    onChange={(e) =>
                      updateLevel(
                        key,
                        { opacity: Number(e.target.value) / 100 },
                        `Adjust ${label.toLowerCase()} opacity`,
                        false,
                      )
                    }
                    onPointerUp={() => commitNow(`Adjust ${label.toLowerCase()} opacity`, draft)}
                    onBlur={() => commitNow(`Adjust ${label.toLowerCase()} opacity`, draft)}
                    className="mt-1 w-full accent-[#1F5FBF] disabled:opacity-40"
                  />
                </label>

                <label className="block text-xs" style={{ color: palette.textMuted }}>
                  <div className="flex justify-between">
                    <span>Thickness</span>
                    <span className="font-bold tabular-nums" style={{ color: palette.textPrimary }}>
                      {style.thicknessMm.toFixed(2)} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.8}
                    step={0.02}
                    value={style.thicknessMm}
                    disabled={!style.visible}
                    aria-label={`${label} thickness`}
                    onChange={(e) =>
                      updateLevel(
                        key,
                        { thicknessMm: Number(e.target.value) },
                        `Adjust ${label.toLowerCase()} thickness`,
                        false,
                      )
                    }
                    onPointerUp={() => commitNow(`Adjust ${label.toLowerCase()} thickness`, draft)}
                    onBlur={() => commitNow(`Adjust ${label.toLowerCase()} thickness`, draft)}
                    className="mt-1 w-full accent-[#1F5FBF] disabled:opacity-40"
                  />
                </label>
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-4 border-t pt-3" style={{ borderColor: palette.borderColor }}>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded border px-3 py-2 text-sm font-bold hover:opacity-85"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset grid defaults
          </button>
        ) : (
          <div className="rounded border border-[#D9534F]/40 bg-[#D9534F]/10 p-2.5">
            <p className="text-xs">Restore default grid colours, opacity and thickness?</p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  resetGraphGridSettings(graphPage.id);
                  setConfirmReset(false);
                }}
                className="min-h-[44px] flex-1 rounded bg-[#B42318] px-3 py-1.5 text-xs font-bold text-white"
              >
                Confirm reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] flex-1 rounded border px-3 py-1.5 text-xs font-bold"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
