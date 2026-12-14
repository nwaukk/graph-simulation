import { useEffect, useRef } from 'react';
import {
  BookOpen,
  Calculator,
  Download,
  FileText,
  Grid,
  Keyboard,
  PenTool,
  Presentation,
  Printer,
  Ruler,
  WifiOff,
  X,
} from 'lucide-react';
import { resolveThemePalette } from '../../core/themes';
import { useAppStore } from '../../state/useAppStore';

interface GuideSection {
  icon: typeof BookOpen;
  title: string;
  items: string[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    icon: Grid,
    title: '1. Graph paper & navigation',
    items: [
      'Move axes or origin by dragging them directly in Interact mode, or press Scales / Axes in the dock for exact ranges, 2 cm major squares, minor/middle subdivisions, and A4/A3/Large canvas sizes.',
      'Use Scale Lab whenever points or curves fall off the sheet — it finds clean 1, 2 or 5 × 10ⁿ steps automatically.',
      'Zoom with the mouse wheel, pinch-to-zoom, +, − or 0 (fit page). Hold Space or choose Hand to pan.',
    ],
  },
  {
    icon: Calculator,
    title: '2. Equations, tables, analysis & solver',
    items: [
      'Open Eqns & Table from the dock to plot linear, quadratic, cubic, reciprocal, exponential, logarithmic, trig (Deg/Rad toggle), circle, piecewise, parametric, and inequality graphs (< > dashed, ≤ ≥ solid).',
      'Use Transformation Lab for live y = a·f(x − h) + k sliders over a faint original curve.',
      'Switch to Graph & solver in the top bar for step-by-step simultaneous equations (graphical, substitution, elimination), exact quadratic working, and numerical root finding over a chosen interval.',
    ],
  },
  {
    icon: PenTool,
    title: '3. Handwriting, shapes & geometry tools',
    items: [
      'Write smoothly on graph or ruled paper with Pen and Highlighter (enable Stylus only in Pen options to rest your palm while finger-panning).',
      'Insert vectors, text boxes, axis arrows, and geometric shapes anchored either to the paper or to graph coordinates.',
      'Turn on Ruler, Protractor, and Compass from the dock, plus screen calibration (100 mm) in Help for real-world measurements.',
    ],
  },
  {
    icon: FileText,
    title: '4. PDF & worksheet reference',
    items: [
      'Open PDF / Ref in the top bar to place a past paper or worksheet beside your graph and writing pages, or spread across all three.',
      'Search text across pages, zoom, fit width/page, rotate, and mark up with pen, highlighter, arrows, shapes, text, comments, and sticky notes.',
      'Export a separate annotated PDF without altering your original file.',
    ],
  },
  {
    icon: Presentation,
    title: '5. Teaching & presentation mode',
    items: [
      'Open Teach to step through linear, quadratic, or simultaneous constructions without changing your saved work.',
      'Use Present for a clean board display with larger labels, strong gridlines, a red laser pointer, and Hide coordinates / Hide solutions toggles.',
      'Work through the 12-step graphing checklist and quick formula reference inside Teach.',
    ],
  },
  {
    icon: Printer,
    title: '6. Notebooks, backups & true-size print',
    items: [
      'Manage multiple booklets and pages in Notebooks, and save a complete project backup file (including PDFs) via Save project backup.',
      'Export pages as true-size PDF (A4/A3 in millimetres), PNG, JPEG, or vector SVG, and export tables as CSV.',
      'When printing PDFs on paper, always pick Actual size (100%) in your printer settings so each major square measures 2 cm.',
    ],
  },
  {
    icon: WifiOff,
    title: '7. Offline use, install & updates',
    items: [
      'After your first visit, GraphBook Pro works completely offline — fonts, maths rendering, and PDF tools run locally on your device.',
      'All notebooks are stored locally in your browser (IndexedDB). Use Help → Install app (or Share → Add to Home Screen on iPad/iPhone) to install.',
      'If a new version is published, an Update available message appears so you can update safely when you are ready.',
    ],
  },
];

const SHORTCUTS: Array<[string, string]> = [
  ['Ctrl/Cmd + K', 'Find any tool, instrument, command or setting'],
  ['V / P / H / E / L', 'Select (Interact), Pen, Highlighter, Eraser, Line'],
  ['Space + Drag', 'Pan the active page'],
  ['+ / − / 0', 'Zoom in, Zoom out, Fit page'],
  ['Ctrl/Cmd + Z / Y', 'Undo / Redo'],
  ['Ctrl/Cmd + C / V / D', 'Copy, Paste, Duplicate selection'],
  ['Delete / Backspace', 'Delete selected object or mark'],
  ['Esc', 'Close active menu/dialog or exit Presentation mode'],
];

export function UserGuideDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const userGuideFocus = useAppStore((s) => s.userGuideFocus);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const shortcutsSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (activeModal !== 'user-guide') return;
    if (userGuideFocus === 'shortcuts') {
      requestAnimationFrame(() => {
        shortcutsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    } else {
      closeBtnRef.current?.focus();
    }
  }, [activeModal, userGuideFocus]);

  if (activeModal !== 'user-guide') {
    return null;
  }

  const palette = resolveThemePalette(appearance);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-5"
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
        aria-labelledby="user-guide-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded border shadow-[0_12px_36px_rgba(15,23,42,0.24)]"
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
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
            <div>
              <h2 id="user-guide-title" className="text-lg font-bold">
                GraphBook Pro — One-Page User Guide
              </h2>
              <p className="text-xs" style={{ color: palette.textMuted }}>
                Quick reference for plotting, handwriting, PDF worksheets, printing, and offline work
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close user guide"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {GUIDE_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              return (
                <section
                  key={sec.title}
                  className="rounded border p-3"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <h3 className="flex items-center gap-2 text-sm font-bold" style={{ color: palette.accent }}>
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{sec.title}</span>
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed">
                    {sec.items.map((line, i) => (
                      <li key={i} className="flex gap-1.5">
                        <span aria-hidden="true" style={{ color: palette.accent }}>
                          •
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}

            <section
              ref={shortcutsSectionRef}
              tabIndex={-1}
              className="rounded border p-3 focus:outline-none"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor:
                  userGuideFocus === 'shortcuts' ? palette.accent : palette.borderColor,
              }}
            >
              <h3 className="flex items-center gap-2 text-sm font-bold" style={{ color: palette.accent }}>
                <Keyboard className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>8. Keyboard shortcuts</span>
              </h3>
              <dl className="mt-2 space-y-1 text-xs">
                {SHORTCUTS.map(([keys, desc]) => (
                  <div key={keys} className="flex items-baseline justify-between gap-2 border-b pb-1 last:border-b-0" style={{ borderColor: palette.borderColor }}>
                    <dt className="font-bold whitespace-nowrap" style={{ color: palette.textPrimary }}>
                      {keys}
                    </dt>
                    <dd className="text-right" style={{ color: palette.textMuted }}>
                      {desc}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: palette.textMuted }}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Tip: Export a project backup before switching devices or clearing browser storage.
          </span>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="inline-flex min-h-[44px] items-center rounded px-4 py-2 text-sm font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
