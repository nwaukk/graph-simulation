import { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  Columns2,
  HelpCircle,
  Maximize,
  Minimize,
  Palette,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Ruler,
} from 'lucide-react';
import { resolveThemePalette } from '../core/themes';
import { useAppStore } from '../state/useAppStore';

interface TopBarProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function TopBar({ isFullscreen, onToggleFullscreen }: TopBarProps) {
  const layout = useAppStore((s) => s.layout);
  const appearance = useAppStore((s) => s.appearance);
  const activeModal = useAppStore((s) => s.activeModal);

  const setViewMode = useAppStore((s) => s.setViewMode);
  const resetWorkspaceLayout = useAppStore((s) => s.resetWorkspaceLayout);
  const resetDockPosition = useAppStore((s) => s.resetDockPosition);
  const setActiveModal = useAppStore((s) => s.setActiveModal);

  const palette = resolveThemePalette(appearance);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (helpMenuRef.current && !helpMenuRef.current.contains(e.target as Node)) {
        setHelpOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  return (
    <header
      className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-3 sm:px-4"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      {/* Zone 1: Brand title */}
      <span className="shrink-0 whitespace-nowrap text-base sm:text-lg font-bold tracking-tight">
        GraphBook Pro
      </span>

      {/* Zone 2: View modes & layout reset */}
      <div className="flex items-center gap-1.5 overflow-x-auto">
        <div
          className="hidden md:flex items-center gap-1 rounded border p-0.5"
          role="group"
          aria-label="View mode"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode('split')}
            aria-pressed={layout.viewMode === 'split'}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
            style={
              layout.viewMode === 'split'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Split</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('graph-only')}
            aria-pressed={layout.viewMode === 'graph-only'}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
            style={
              layout.viewMode === 'graph-only'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Graph only</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('writing-only')}
            aria-pressed={layout.viewMode === 'writing-only'}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
            style={
              layout.viewMode === 'writing-only'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Writing only</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-pressed={isFullscreen}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor: isFullscreen ? palette.accent : palette.surfaceAltBg,
            borderColor: isFullscreen ? palette.accent : palette.borderColor,
            color: isFullscreen ? palette.accentContrast : palette.textPrimary,
          }}
        >
          {isFullscreen ? (
            <Minimize className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Maximize className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="hidden lg:inline">{isFullscreen ? 'Exit full' : 'Fullscreen'}</span>
        </button>

        <button
          type="button"
          onClick={resetWorkspaceLayout}
          title="Reset panel arrangement to 50/50 split"
          className="hidden sm:inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset layout</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal(activeModal === 'appearance' ? 'none' : 'appearance')}
          aria-expanded={activeModal === 'appearance'}
          title="Themes and colours"
          aria-label="Themes and colours"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor:
              activeModal === 'appearance' ? palette.accent : palette.surfaceAltBg,
            borderColor:
              activeModal === 'appearance' ? palette.accent : palette.borderColor,
            color:
              activeModal === 'appearance' ? palette.accentContrast : palette.textPrimary,
          }}
        >
          <Palette className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Theme</span>
        </button>
      </div>

      {/* Zone 3: Help menu */}
      <div className="relative shrink-0" ref={helpMenuRef}>
        <button
          type="button"
          onClick={() => setHelpOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={helpOpen}
          className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded border px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold hover:opacity-85"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <HelpCircle className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Help</span>
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>

        {helpOpen && (
          <div
            role="menu"
            aria-label="Help menu"
            className="absolute right-0 top-12 z-[60] w-56 rounded border py-1 shadow-[0_8px_24px_rgba(15,23,42,0.18)]"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setHelpOpen(false);
                setActiveModal('calibration');
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 px-3 py-2 text-left text-sm font-bold hover:opacity-80"
            >
              <Ruler className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
              <span>Calibrate screen (100 mm)</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setHelpOpen(false);
                setActiveModal('self-test');
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 px-3 py-2 text-left text-sm font-bold hover:opacity-80"
            >
              <CheckSquare className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
              <span>Run self-test</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setHelpOpen(false);
                resetWorkspaceLayout();
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 px-3 py-2 text-left text-sm font-bold hover:opacity-80"
            >
              <RotateCcw className="h-4 w-4" style={{ color: palette.textMuted }} aria-hidden="true" />
              <span>Reset layout</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setHelpOpen(false);
                resetDockPosition();
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 px-3 py-2 text-left text-sm font-bold hover:opacity-80"
            >
              <RotateCcw className="h-4 w-4" style={{ color: palette.textMuted }} aria-hidden="true" />
              <span>Reset dock position</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
