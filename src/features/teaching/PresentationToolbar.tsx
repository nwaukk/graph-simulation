import {
  Eye,
  EyeOff,
  Grid,
  LogOut,
  Maximize,
  Minimize,
  MousePointerClick,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { getAnimationStepCount } from '../../core/teaching';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

interface PresentationToolbarProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function PresentationToolbar({
  isFullscreen,
  onToggleFullscreen,
}: PresentationToolbarProps) {
  const appearance = useAppStore((s) => s.appearance);
  const teaching = useAppStore((s) => s.teaching);

  const exitPresentationMode = useAppStore((s) => s.exitPresentationMode);
  const resetPresentationMode = useAppStore((s) => s.resetPresentationMode);
  const setTeachingPointerEnabled = useAppStore((s) => s.setTeachingPointerEnabled);
  const setStrongGridlines = useAppStore((s) => s.setStrongGridlines);
  const setHideCoordinates = useAppStore((s) => s.setHideCoordinates);
  const setHideSolutions = useAppStore((s) => s.setHideSolutions);
  const setTeachingStudioOpen = useAppStore((s) => s.setTeachingStudioOpen);
  const setAnimationPlaying = useAppStore((s) => s.setAnimationPlaying);
  const stepAnimationBack = useAppStore((s) => s.stepAnimationBack);
  const stepAnimationForward = useAppStore((s) => s.stepAnimationForward);

  if (!teaching.presentationMode) {
    return null;
  }

  const palette = resolveThemePalette(appearance);
  const anim = teaching.animation;
  const totalSteps = getAnimationStepCount(anim.kind);

  const btnStyle = (active: boolean) =>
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
        };

  return (
    <div
      role="toolbar"
      aria-label="Presentation controls"
      className="fixed bottom-3 left-1/2 z-40 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded border p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.28)]"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      <button
        type="button"
        onClick={exitPresentationMode}
        title="Exit presentation mode (Esc)"
        className="inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded border px-3.5 text-sm font-bold"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
          color: '#B42318',
        }}
      >
        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Exit</span>
      </button>

      <button
        type="button"
        onClick={onToggleFullscreen}
        aria-pressed={isFullscreen}
        className="inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded border px-3.5 text-sm font-bold"
        style={btnStyle(isFullscreen)}
      >
        {isFullscreen ? (
          <Minimize className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <Maximize className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{isFullscreen ? 'Window' : 'Fullscreen'}</span>
      </button>

      <button
        type="button"
        onClick={() => setTeachingPointerEnabled(!teaching.teachingPointerEnabled)}
        aria-pressed={teaching.teachingPointerEnabled}
        className="inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded border px-3.5 text-sm font-bold"
        style={btnStyle(teaching.teachingPointerEnabled)}
      >
        <MousePointerClick className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Pointer</span>
      </button>

      <button
        type="button"
        onClick={() => setStrongGridlines(!teaching.strongGridlines)}
        aria-pressed={teaching.strongGridlines}
        className="inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded border px-3.5 text-sm font-bold"
        style={btnStyle(teaching.strongGridlines)}
      >
        <Grid className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Strong grid</span>
      </button>

      <button
        type="button"
        onClick={() => setHideCoordinates(!teaching.hideCoordinates)}
        aria-pressed={teaching.hideCoordinates}
        className="inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded border px-3.5 text-sm font-bold"
        style={btnStyle(teaching.hideCoordinates)}
      >
        {teaching.hideCoordinates ? (
          <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{teaching.hideCoordinates ? 'Show coords' : 'Hide coords'}</span>
      </button>

      <button
        type="button"
        onClick={() => setHideSolutions(!teaching.hideSolutions)}
        aria-pressed={teaching.hideSolutions}
        className="inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded border px-3.5 text-sm font-bold"
        style={btnStyle(teaching.hideSolutions)}
      >
        {teaching.hideSolutions ? (
          <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{teaching.hideSolutions ? 'Show solutions' : 'Hide solutions'}</span>
      </button>

      {anim.active && (
        <div
          className="flex shrink-0 items-center gap-1 border-l pl-1.5"
          style={{ borderColor: palette.borderColor }}
        >
          <button
            type="button"
            onClick={stepAnimationBack}
            disabled={anim.stepIndex <= 0}
            aria-label="Step back"
            className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded border disabled:opacity-40"
            style={btnStyle(false)}
          >
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setAnimationPlaying(!anim.playing)}
            aria-label={anim.playing ? 'Pause animation' : 'Play animation'}
            className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded border"
            style={btnStyle(anim.playing)}
          >
            {anim.playing ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={stepAnimationForward}
            disabled={anim.stepIndex >= totalSteps - 1}
            aria-label="Step forward"
            className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded border disabled:opacity-40"
            style={btnStyle(false)}
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setTeachingStudioOpen(!teaching.studioOpen)}
        aria-pressed={teaching.studioOpen}
        className="inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded border px-3.5 text-sm font-bold"
        style={btnStyle(teaching.studioOpen)}
      >
        <Presentation className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Teach</span>
      </button>

      <button
        type="button"
        onClick={resetPresentationMode}
        title="Reset pointer, hidden items, and active animation"
        className="inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded border px-3.5 text-sm font-bold"
        style={btnStyle(false)}
      >
        <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Reset</span>
      </button>
    </div>
  );
}
