import { Columns2, FileText, Grid3x3, NotebookPen } from 'lucide-react';
import { resolveThemePalette } from '../core/themes';
import {
  WORKSPACE_LAYOUT_PRESETS,
  resolveLayoutPreset,
  type WorkspaceLayoutPresetId,
} from '../core/workspace';
import { useAppStore } from '../state/useAppStore';

const MOBILE_PRESET_ICONS: Record<WorkspaceLayoutPresetId, typeof Grid3x3> = {
  'graph-only': Grid3x3,
  'writing-only': NotebookPen,
  'reference-only': FileText,
  'graph-writing': Columns2,
  'reference-writing': Columns2,
  'reference-graph': Columns2,
  'graph-solver': Columns2,
};

export function MobileViewTabBar() {
  const appearance = useAppStore((s) => s.appearance);
  const layout = useAppStore((s) => s.layout);
  const setLayoutPreset = useAppStore((s) => s.setLayoutPreset);
  const palette = resolveThemePalette(appearance);
  const activePreset = resolveLayoutPreset(layout);

  if (layout.focusMode) return null;

  return (
    <div
      className="flex md:hidden shrink-0 items-center border-t pr-[72px]"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      <nav
        aria-label="Workspace layouts"
        role="tablist"
        className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto pl-1 pr-1 py-0.5"
      >
        {WORKSPACE_LAYOUT_PRESETS.map((tab) => {
          const Icon = MOBILE_PRESET_ICONS[tab.id];
          const active = activePreset === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={tab.label}
              title={tab.label}
              onClick={() => setLayoutPreset(tab.id)}
              className="flex min-h-[44px] min-w-[54px] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded px-1 text-[10px] font-bold transition-colors whitespace-nowrap"
              style={
                active
                  ? {
                      backgroundColor: palette.surfaceAltBg,
                      color: palette.accent,
                    }
                  : { color: palette.textMuted }
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
