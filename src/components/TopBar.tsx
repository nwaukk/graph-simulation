import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckSquare,
  ChevronDown,
  Columns2,
  FilePlus2,
  FileText,
  HelpCircle,
  Maximize,
  Minimize,
  Palette,
  PanelLeft,
  PanelRight,
  Play,
  Presentation,
  Printer,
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
  const teaching = useAppStore((s) => s.teaching);
  const notebook = useAppStore((s) => s.notebook);

  const setViewMode = useAppStore((s) => s.setViewMode);
  const setReferenceOpen = useAppStore((s) => s.setReferenceOpen);
  const resetWorkspaceLayout = useAppStore((s) => s.resetWorkspaceLayout);
  const resetDockPosition = useAppStore((s) => s.resetDockPosition);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const setTeachingStudioOpen = useAppStore((s) => s.setTeachingStudioOpen);
  const enterPresentationMode = useAppStore((s) => s.enterPresentationMode);
  const exitPresentationMode = useAppStore((s) => s.exitPresentationMode);

  const palette = resolveThemePalette(appearance);
  const referenceOpen = Boolean(layout.referenceOpen);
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
            onClick={() => {
              if (referenceOpen) setReferenceOpen(false);
              setViewMode('split');
            }}
            aria-pressed={!referenceOpen && layout.viewMode === 'split'}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
            style={
              !referenceOpen && layout.viewMode === 'split'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Split</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (referenceOpen) setReferenceOpen(false);
              setViewMode('graph-only');
            }}
            aria-pressed={!referenceOpen && layout.viewMode === 'graph-only'}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
            style={
              !referenceOpen && layout.viewMode === 'graph-only'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Graph only</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (referenceOpen) setReferenceOpen(false);
              setViewMode('writing-only');
            }}
            aria-pressed={!referenceOpen && layout.viewMode === 'writing-only'}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
            style={
              !referenceOpen && layout.viewMode === 'writing-only'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Writing only</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (referenceOpen) setReferenceOpen(false);
              setViewMode('graph-and-solver');
            }}
            aria-pressed={!referenceOpen && layout.viewMode === 'graph-and-solver'}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-bold transition-colors"
            style={
              !referenceOpen && layout.viewMode === 'graph-and-solver'
                ? { backgroundColor: palette.accent, color: palette.accentContrast }
                : { color: palette.textPrimary }
            }
          >
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Graph &amp; solver</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setReferenceOpen(!referenceOpen)}
          aria-pressed={referenceOpen}
          title="Open or hide Reference PDF & worksheet panel"
          aria-label="Reference PDF workspace"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor: referenceOpen ? palette.accent : palette.surfaceAltBg,
            borderColor: referenceOpen ? palette.accent : palette.borderColor,
            color: referenceOpen ? palette.accentContrast : palette.textPrimary,
          }}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">PDF / Ref</span>
        </button>

        {/* Mobile quick toggle for Graph & solver */}
        <button
          type="button"
          onClick={() =>
            setViewMode(layout.viewMode === 'graph-and-solver' ? 'split' : 'graph-and-solver')
          }
          aria-pressed={layout.viewMode === 'graph-and-solver'}
          title="Graph and solver"
          aria-label="Graph and solver view mode"
          className="md:hidden inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded border px-2 text-xs font-bold transition-colors"
          style={{
            backgroundColor:
              layout.viewMode === 'graph-and-solver' ? palette.accent : palette.surfaceAltBg,
            borderColor:
              layout.viewMode === 'graph-and-solver' ? palette.accent : palette.borderColor,
            color:
              layout.viewMode === 'graph-and-solver'
                ? palette.accentContrast
                : palette.textPrimary,
          }}
        >
          <Calculator className="h-4 w-4" aria-hidden="true" />
          <span className="hidden xs:inline">Solver</span>
        </button>

        <button
          type="button"
          onClick={() => setTeachingStudioOpen(!teaching.studioOpen)}
          aria-pressed={teaching.studioOpen}
          title="Open Teaching Studio: animations, 12-step checklist & formulas"
          aria-label="Teaching Studio"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor: teaching.studioOpen ? palette.accent : palette.surfaceAltBg,
            borderColor: teaching.studioOpen ? palette.accent : palette.borderColor,
            color: teaching.studioOpen ? palette.accentContrast : palette.textPrimary,
          }}
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Teach</span>
        </button>

        <button
          type="button"
          onClick={() =>
            teaching.presentationMode ? exitPresentationMode() : enterPresentationMode()
          }
          aria-pressed={teaching.presentationMode}
          title="Presentation mode for classroom display"
          aria-label="Presentation mode"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor: teaching.presentationMode ? palette.accent : palette.surfaceAltBg,
            borderColor: teaching.presentationMode ? palette.accent : palette.borderColor,
            color: teaching.presentationMode ? palette.accentContrast : palette.textPrimary,
          }}
        >
          <Presentation className="h-4 w-4" aria-hidden="true" />
          <span className="hidden md:inline">Present</span>
        </button>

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
          onClick={() => setActiveModal(activeModal === 'notebooks' ? 'none' : 'notebooks')}
          aria-expanded={activeModal === 'notebooks'}
          title={`Notebooks, pages & backup — ${notebook.title}`}
          aria-label="Notebooks, pages and project backup"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor:
              activeModal === 'notebooks' ? palette.accent : palette.surfaceAltBg,
            borderColor:
              activeModal === 'notebooks' ? palette.accent : palette.borderColor,
            color:
              activeModal === 'notebooks' ? palette.accentContrast : palette.textPrimary,
          }}
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Notebooks</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal(activeModal === 'blank-paper' ? 'none' : 'blank-paper')}
          aria-expanded={activeModal === 'blank-paper'}
          title="Blank graph paper and ruled sheet generator"
          aria-label="Blank graph paper generator"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor:
              activeModal === 'blank-paper' ? palette.accent : palette.surfaceAltBg,
            borderColor:
              activeModal === 'blank-paper' ? palette.accent : palette.borderColor,
            color:
              activeModal === 'blank-paper' ? palette.accentContrast : palette.textPrimary,
          }}
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">Blank paper</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal(activeModal === 'export-print' ? 'none' : 'export-print')}
          aria-expanded={activeModal === 'export-print'}
          title="True-size A4/A3 print, PDF, PNG, JPEG, SVG and CSV export"
          aria-label="Export and print"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-bold transition-colors hover:opacity-85"
          style={{
            backgroundColor:
              activeModal === 'export-print' ? palette.accent : palette.surfaceAltBg,
            borderColor:
              activeModal === 'export-print' ? palette.accent : palette.borderColor,
            color:
              activeModal === 'export-print' ? palette.accentContrast : palette.textPrimary,
          }}
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Export / Print</span>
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
