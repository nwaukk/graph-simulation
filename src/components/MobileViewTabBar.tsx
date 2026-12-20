import { Columns2, FileText, Grid3x3, NotebookPen } from 'lucide-react';
import { resolveThemePalette } from '../core/themes';
import { resolveActiveWorkspaceView, type ActiveWorkspaceView } from '../core/workspace';
import { useAppStore } from '../state/useAppStore';

const MOBILE_VIEW_TABS: ReadonlyArray<{
  id: ActiveWorkspaceView;
  label: string;
  icon: typeof Grid3x3;
}> = [
  { id: 'graph', label: 'Graph', icon: Grid3x3 },
  { id: 'writing', label: 'Writing', icon: NotebookPen },
  { id: 'reference', label: 'Reference', icon: FileText },
  { id: 'split', label: 'Split', icon: Columns2 },
];

export function MobileViewTabBar() {
  const appearance = useAppStore((s) => s.appearance);
  const layout = useAppStore((s) => s.layout);
  const setActiveWorkspaceView = useAppStore((s) => s.setActiveWorkspaceView);
  const palette = resolveThemePalette(appearance);
  const activeView = resolveActiveWorkspaceView(layout);

  if (layout.focusMode) return null;

  return (
    <nav
      aria-label="Workspace views"
      role="tablist"
      className="flex md:hidden shrink-0 items-center justify-around border-t px-1 py-0.5"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      {MOBILE_VIEW_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = activeView === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setActiveWorkspaceView(tab.id)}
            className="flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded px-1 text-[11px] font-bold transition-colors"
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
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
