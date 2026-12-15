import {
  BookOpen,
  CheckSquare,
  Eye,
  EyeOff,
  Grid,
  Maximize,
  Minimize,
  MousePointerClick,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  X,
} from 'lucide-react';
import { KatexFormula } from '../../components/KatexFormula';
import {
  FORMULA_REFERENCE_TOPICS,
  getAnimationStepCount,
  getAnimationStepList,
  TEACHING_CHECKLIST_ITEMS,
  type ConstructionAnimationKind,
  type DynamicDemoKind,
  type TeachingAnimationKind,
  type TeachingAnimationSpeed,
} from '../../core/teaching';
import { resolveThemePalette } from '../../core/themes';
import { getSystemPrefersReducedMotion, usePrefersReducedMotion } from '../../core/useReducedMotion';
import { useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import { useAppStore, type TeachingStudioTab } from '../../state/useAppStore';

interface TeachingStudioDrawerProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

const CONSTRUCTION_BUTTONS: Array<{ kind: ConstructionAnimationKind; label: string; subtitle: string }> = [
  { kind: 'linear', label: 'Linear', subtitle: 'Table, points, line, intercepts, gradient' },
  { kind: 'quadratic', label: 'Quadratic', subtitle: 'Points, smooth curve, vertex, roots, symmetry' },
  { kind: 'simultaneous', label: 'Simultaneous', subtitle: 'Line 1, line 2, intersection, projections, solution' },
];

const DYNAMIC_DEMO_BUTTONS: Array<{ kind: DynamicDemoKind; label: string; subtitle: string }> = [
  { kind: 'axis-movement', label: 'Axis movement', subtitle: 'Origin shifts smoothly between quadrants' },
  { kind: 'scale-change', label: 'Scale changes', subtitle: 'X & Y scales stretch or compress live' },
  { kind: 'gradient-triangle', label: 'Gradient triangle', subtitle: 'Animate Run (Δx), Rise (Δy) and m = Δy/Δx' },
];

const SPEEDS: TeachingAnimationSpeed[] = [0.5, 1, 1.5, 2];

export function TeachingStudioDrawer({
  isFullscreen,
  onToggleFullscreen,
}: TeachingStudioDrawerProps) {
  const appearance = useAppStore((s) => s.appearance);
  const teaching = useAppStore((s) => s.teaching);
  const setTeachingStudioOpen = useAppStore((s) => s.setTeachingStudioOpen);
  const setTeachingStudioTab = useAppStore((s) => s.setTeachingStudioTab);
  const enterPresentationMode = useAppStore((s) => s.enterPresentationMode);
  const exitPresentationMode = useAppStore((s) => s.exitPresentationMode);
  const resetPresentationMode = useAppStore((s) => s.resetPresentationMode);
  const setTeachingPointerEnabled = useAppStore((s) => s.setTeachingPointerEnabled);
  const setStrongGridlines = useAppStore((s) => s.setStrongGridlines);
  const setHideCoordinates = useAppStore((s) => s.setHideCoordinates);
  const setHideSolutions = useAppStore((s) => s.setHideSolutions);
  const setStepWithoutMotion = useAppStore((s) => s.setStepWithoutMotion);
  const toggleChecklistStep = useAppStore((s) => s.toggleChecklistStep);
  const resetChecklist = useAppStore((s) => s.resetChecklist);
  const startTeachingAnimation = useAppStore((s) => s.startTeachingAnimation);
  const stopTeachingAnimation = useAppStore((s) => s.stopTeachingAnimation);
  const setAnimationPlaying = useAppStore((s) => s.setAnimationPlaying);
  const setAnimationSpeed = useAppStore((s) => s.setAnimationSpeed);
  const setAnimationStep = useAppStore((s) => s.setAnimationStep);
  const stepAnimationForward = useAppStore((s) => s.stepAnimationForward);
  const stepAnimationBack = useAppStore((s) => s.stepAnimationBack);
  const restartTeachingAnimation = useAppStore((s) => s.restartTeachingAnimation);

  const reducedMotion = usePrefersReducedMotion();
  const osReducedMotion = getSystemPrefersReducedMotion();
  const palette = resolveThemePalette(appearance);

  if (!teaching.studioOpen) {
    return null;
  }

  const anim = teaching.animation;
  const activeStepList = getAnimationStepList(anim.kind);
  const totalSteps = getAnimationStepCount(anim.kind);
  const completedCount = TEACHING_CHECKLIST_ITEMS.filter(
    (item) => Boolean(teaching.checklistCompleted[item.id]),
  ).length;

  const tabs: Array<{ id: TeachingStudioTab; label: string; icon: typeof Play }> = [
    { id: 'animate', label: 'Animations', icon: Play },
    { id: 'presentation', label: 'Present', icon: Presentation },
    { id: 'checklist', label: '12-Step', icon: CheckSquare },
    { id: 'formulas', label: 'Formulas', icon: BookOpen },
  ];

  const openContextMenu = useAppStore((s) => s.openContextMenu);
  const headerContextTrigger = useContextMenuTrigger({
    onOpen: ({ clientX, clientY }) => {
      openContextMenu(
        {
          area: 'panel-header',
          panelId: 'teaching',
          panelTitle: 'Teaching Studio',
        },
        clientX,
        clientY,
      );
    },
  });

  const handleSelectAnimation = (kind: TeachingAnimationKind) => {
    startTeachingAnimation(kind, false);
  };

  return (
    <aside
      aria-label="Teaching studio"
      className="fixed right-2 top-16 bottom-2 z-40 flex w-[calc(100vw-16px)] max-w-[390px] flex-col overflow-hidden rounded border shadow-[0_12px_32px_rgba(15,23,42,0.22)] lg:static lg:right-auto lg:top-auto lg:bottom-auto lg:z-20 lg:h-full lg:w-[375px] lg:shrink-0 lg:rounded-none lg:border-y-0 lg:border-r-0 lg:border-l lg:shadow-none"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      {/* Header */}
      <div
        {...headerContextTrigger}
        className="flex h-11 shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Presentation className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
          <h2 className="truncate text-xs font-bold tracking-wide" style={{ color: palette.accent }}>
            Teaching Studio
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setTeachingStudioOpen(false)}
          aria-label="Close teaching studio"
          title="Close teaching studio"
          className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded hover:opacity-80"
          style={{ color: palette.textMuted }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Teaching studio tabs"
        className="grid shrink-0 grid-cols-4 border-b"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = teaching.studioTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTeachingStudioTab(tab.id)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap border-b-2 px-1.5 text-xs font-bold transition-colors"
              style={{
                borderColor: active ? palette.accent : 'transparent',
                color: active ? palette.accent : palette.textMuted,
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3">
        {/* TAB 1: ANIMATIONS */}
        {teaching.studioTab === 'animate' && (
          <>
            <p className="text-xs leading-snug" style={{ color: palette.textMuted }}>
              Ephemeral demonstrations never modify your saved equations, points, or axes.
            </p>

            {/* Construction Sequences */}
            <section
              aria-label="Construction animations"
              className="space-y-2 rounded border p-2.5"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <h3 className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                Construction animations
              </h3>
              <div className="space-y-1.5">
                {CONSTRUCTION_BUTTONS.map((btn) => {
                  const selected = anim.active && anim.kind === btn.kind;
                  return (
                    <button
                      key={btn.kind}
                      type="button"
                      onClick={() => handleSelectAnimation(btn.kind)}
                      aria-pressed={selected}
                      className="flex min-h-[44px] w-full flex-col items-start justify-center rounded border px-2.5 py-1.5 text-left transition-colors"
                      style={
                        selected
                          ? {
                              backgroundColor: palette.accent,
                              borderColor: palette.accent,
                              color: palette.accentContrast,
                            }
                          : {
                              backgroundColor: palette.surfaceBg,
                              borderColor: palette.borderColor,
                              color: palette.textPrimary,
                            }
                      }
                    >
                      <span className="text-xs font-bold">{btn.label} construction</span>
                      <span
                        className="text-[11px]"
                        style={{ color: selected ? palette.accentContrast : palette.textMuted, opacity: selected ? 0.9 : 1 }}
                      >
                        {btn.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Dynamic Visual Demos */}
            <section
              aria-label="Dynamic demonstrations"
              className="space-y-2 rounded border p-2.5"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <h3 className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                Axes, scales &amp; gradient demos
              </h3>
              <div className="space-y-1.5">
                {DYNAMIC_DEMO_BUTTONS.map((btn) => {
                  const selected = anim.active && anim.kind === btn.kind;
                  return (
                    <button
                      key={btn.kind}
                      type="button"
                      onClick={() => handleSelectAnimation(btn.kind)}
                      aria-pressed={selected}
                      className="flex min-h-[44px] w-full flex-col items-start justify-center rounded border px-2.5 py-1.5 text-left transition-colors"
                      style={
                        selected
                          ? {
                              backgroundColor: palette.accent,
                              borderColor: palette.accent,
                              color: palette.accentContrast,
                            }
                          : {
                              backgroundColor: palette.surfaceBg,
                              borderColor: palette.borderColor,
                              color: palette.textPrimary,
                            }
                      }
                    >
                      <span className="text-xs font-bold">{btn.label}</span>
                      <span
                        className="text-[11px]"
                        style={{ color: selected ? palette.accentContrast : palette.textMuted, opacity: selected ? 0.9 : 1 }}
                      >
                        {btn.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Transport Controls & Step Navigator */}
            <section
              aria-label="Animation playback controls"
              className="space-y-2.5 rounded border p-2.5"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: anim.active ? palette.accent : palette.borderColor,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">
                  {anim.active ? 'Playback controls' : 'Select a scene above or click Play'}
                </span>
                {anim.active && (
                  <span className="text-xs font-bold tabular-nums" style={{ color: palette.accent }}>
                    Step {anim.stepIndex + 1} / {totalSteps}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={stepAnimationBack}
                  disabled={!anim.active || anim.stepIndex <= 0}
                  aria-label="Step back"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded border disabled:opacity-40"
                  style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
                >
                  <SkipBack className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setAnimationPlaying(!anim.playing)}
                  className="inline-flex min-h-[44px] flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded px-3 text-xs font-bold"
                  style={{ backgroundColor: palette.accent, color: palette.accentContrast }}
                >
                  {anim.playing ? (
                    <>
                      <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={stepAnimationForward}
                  disabled={!anim.active || anim.stepIndex >= totalSteps - 1}
                  aria-label="Step forward"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded border disabled:opacity-40"
                  style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
                >
                  <SkipForward className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={restartTeachingAnimation}
                  aria-label="Restart animation"
                  title="Restart from step 1"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded border"
                  style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>

                {anim.active && (
                  <button
                    type="button"
                    onClick={stopTeachingAnimation}
                    aria-label="Stop animation and restore original view"
                    title="Stop animation"
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded border px-2.5 text-xs font-bold text-[#B42318]"
                    style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
                  >
                    <Square className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                )}
              </div>

              {/* Speed selector */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs font-bold" style={{ color: palette.textMuted }}>
                  Speed
                </span>
                <div className="flex items-center gap-1" role="group" aria-label="Animation speed">
                  {SPEEDS.map((spd) => {
                    const active = anim.speed === spd;
                    return (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setAnimationSpeed(spd)}
                        aria-pressed={active}
                        className="min-h-[36px] shrink-0 whitespace-nowrap rounded border px-2 text-xs font-bold tabular-nums"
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
                        {spd}×
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reduced motion preference */}
              <label className="flex min-h-[40px] cursor-pointer items-start gap-2 border-t pt-2 text-xs" style={{ borderColor: palette.borderColor }}>
                <input
                  type="checkbox"
                  checked={teaching.stepWithoutMotion}
                  onChange={(e) => setStepWithoutMotion(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#1F5FBF]"
                />
                <span>
                  <span className="font-bold">Step without motion</span>
                  <span className="block text-[11px]" style={{ color: palette.textMuted }}>
                    {osReducedMotion
                      ? 'System reduced-motion preference detected — steps jump directly.'
                      : 'Jump directly between steps without sliding transitions.'}
                  </span>
                </span>
              </label>

              {/* Clickable step list */}
              <ol className="space-y-1 border-t pt-2" style={{ borderColor: palette.borderColor }}>
                {activeStepList.map((st, idx) => {
                  const isCurrent = anim.active && anim.stepIndex === idx;
                  const isDone = anim.active && anim.stepIndex > idx;
                  return (
                    <li key={st.id}>
                      <button
                        type="button"
                        onClick={() => setAnimationStep(idx, 1)}
                        className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded border px-2 py-1 text-left text-xs"
                        style={{
                          backgroundColor: isCurrent
                            ? `${palette.accent}18`
                            : palette.surfaceAltBg,
                          borderColor: isCurrent ? palette.accent : palette.borderColor,
                          color: isCurrent ? palette.accent : palette.textPrimary,
                          fontWeight: isCurrent ? 700 : 500,
                        }}
                      >
                        <span>{st.title}</span>
                        {isDone && (
                          <span className="text-[10px] font-bold" style={{ color: palette.textMuted }}>
                            Shown
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>

              {reducedMotion && (
                <p className="text-[11px] font-medium" style={{ color: palette.textMuted }}>
                  Reduced-motion mode active: all steps advance cleanly without animation movement.
                </p>
              )}
            </section>
          </>
        )}

        {/* TAB 2: PRESENTATION MODE */}
        {teaching.studioTab === 'presentation' && (
          <div className="space-y-3">
            <section
              aria-label="Presentation mode controls"
              className="space-y-2.5 rounded border p-3"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                Classroom presentation
              </h3>
              <p className="text-xs leading-snug" style={{ color: palette.textMuted }}>
                Hides extra chrome, enlarges graph labels and buttons, and sharpens gridlines for projectors and whiteboards.
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    teaching.presentationMode ? exitPresentationMode() : enterPresentationMode()
                  }
                  aria-pressed={teaching.presentationMode}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded border px-3 text-xs font-bold"
                  style={
                    teaching.presentationMode
                      ? {
                          backgroundColor: palette.accent,
                          borderColor: palette.accent,
                          color: palette.accentContrast,
                        }
                      : {
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.accent,
                          color: palette.accent,
                        }
                  }
                >
                  <Presentation className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{teaching.presentationMode ? 'Exit presentation' : 'Enter presentation'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  aria-pressed={isFullscreen}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded border px-3 text-xs font-bold"
                  style={
                    isFullscreen
                      ? {
                          backgroundColor: palette.accent,
                          borderColor: palette.accent,
                          color: palette.accentContrast,
                        }
                      : {
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }
                  }
                >
                  {isFullscreen ? (
                    <>
                      <Minimize className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Exit fullscreen</span>
                    </>
                  ) : (
                    <>
                      <Maximize className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Fullscreen</span>
                    </>
                  )}
                </button>
              </div>
            </section>

            <section
              aria-label="Board and answer visibility"
              className="space-y-2 rounded border p-3"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
              }}
            >
              <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                Projector &amp; answer reveal
              </h3>

              <button
                type="button"
                onClick={() => setTeachingPointerEnabled(!teaching.teachingPointerEnabled)}
                aria-pressed={teaching.teachingPointerEnabled}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded border px-3 text-xs font-bold"
                style={
                  teaching.teachingPointerEnabled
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
                <span className="inline-flex items-center gap-2">
                  <MousePointerClick className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Teaching laser pointer</span>
                </span>
                <span>{teaching.teachingPointerEnabled ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => setStrongGridlines(!teaching.strongGridlines)}
                aria-pressed={teaching.strongGridlines}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded border px-3 text-xs font-bold"
                style={
                  teaching.strongGridlines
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
                <span className="inline-flex items-center gap-2">
                  <Grid className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Strong gridlines</span>
                </span>
                <span>{teaching.strongGridlines ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => setHideCoordinates(!teaching.hideCoordinates)}
                aria-pressed={teaching.hideCoordinates}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded border px-3 text-xs font-bold"
                style={
                  teaching.hideCoordinates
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
                <span className="inline-flex items-center gap-2">
                  {teaching.hideCoordinates ? (
                    <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{teaching.hideCoordinates ? 'Reveal coordinates' : 'Hide coordinates'}</span>
                </span>
                <span>{teaching.hideCoordinates ? 'Hidden' : 'Visible'}</span>
              </button>

              <button
                type="button"
                onClick={() => setHideSolutions(!teaching.hideSolutions)}
                aria-pressed={teaching.hideSolutions}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded border px-3 text-xs font-bold"
                style={
                  teaching.hideSolutions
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
                <span className="inline-flex items-center gap-2">
                  {teaching.hideSolutions ? (
                    <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{teaching.hideSolutions ? 'Reveal solutions' : 'Hide solutions'}</span>
                </span>
                <span>{teaching.hideSolutions ? 'Hidden' : 'Visible'}</span>
              </button>

              <button
                type="button"
                onClick={resetPresentationMode}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded border px-3 text-xs font-bold hover:opacity-90"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Reset presentation settings</span>
              </button>
            </section>
          </div>
        )}

        {/* TAB 3: 12-STEP CHECKLIST */}
        {teaching.studioTab === 'checklist' && (
          <div className="space-y-3">
            <div
              className="flex items-center justify-between gap-2 rounded border px-3 py-2"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <div>
                <h3 className="text-xs font-bold">12-step graph construction</h3>
                <p className="text-[11px] tabular-nums" style={{ color: palette.textMuted }}>
                  {completedCount} of {TEACHING_CHECKLIST_ITEMS.length} completed
                </p>
              </div>
              <button
                type="button"
                onClick={resetChecklist}
                disabled={completedCount === 0}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded border px-2.5 text-xs font-bold disabled:opacity-40"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            <ol className="space-y-1.5">
              {TEACHING_CHECKLIST_ITEMS.map((item) => {
                const checked = Boolean(teaching.checklistCompleted[item.id]);
                return (
                  <li key={item.id}>
                    <label
                      className="flex cursor-pointer items-start gap-2.5 rounded border p-2.5 transition-colors"
                      style={{
                        backgroundColor: checked ? `${palette.accent}10` : palette.surfaceBg,
                        borderColor: checked ? palette.accent : palette.borderColor,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChecklistStep(item.id)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#1F5FBF]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold">
                          {item.stepNumber}. {item.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug" style={{ color: palette.textMuted }}>
                          {item.guidance}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* TAB 4: FORMULA REFERENCE */}
        {teaching.studioTab === 'formulas' && (
          <div className="space-y-3">
            <p className="text-xs leading-snug" style={{ color: palette.textMuted }}>
              Core graph and coordinate geometry formulas for quick classroom reference.
            </p>
            {FORMULA_REFERENCE_TOPICS.map((topic) => (
              <section
                key={topic.id}
                aria-label={topic.title}
                className="space-y-2 rounded border p-2.5"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                }}
              >
                <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.accent }}>
                  {topic.title}
                </h3>
                <div className="space-y-2">
                  {topic.items.map((entry) => (
                    <div
                      key={entry.label}
                      className="rounded border p-2"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                      }}
                    >
                      <div className="text-[11px] font-bold" style={{ color: palette.textMuted }}>
                        {entry.label}
                      </div>
                      <div className="mt-1 overflow-x-auto text-sm">
                        <KatexFormula latex={entry.latex} fallbackText={entry.fallback} />
                      </div>
                      {entry.note && (
                        <p className="mt-1 text-[11px] leading-snug" style={{ color: palette.textMuted }}>
                          {entry.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
