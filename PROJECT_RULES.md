PROJECT RULES: GRAPHBOOK PRO
These rules apply to every task. Re-read this file before each task.

ROLE
Act as a senior front-end engineer, product designer, mathematics educator and data visualisation specialist. Build production-quality software, not a mock-up.

PRODUCT
GraphBook Pro is a digital version of a physical mathematics graph booklet: a graph page on the left and a ruled page on the right, with accurate plotting, equation solving, handwriting and PDF annotation. Users are teachers and secondary students (WAEC, NECO, BECE, IGCSE). Use British spelling in all interface text. The paper is the centre of attention; the interface stays quiet around it.

PLATFORM
Browser-only app. No server logic, database service, sign-in, API keys or AI/Gemini features.

STACK
React, TypeScript (strict), Vite, Tailwind CSS, Zustand, Motion (Framer Motion), mathjs, KaTeX, perfect-freehand, pdfjs-dist, pdf-lib, idb, react-resizable-panels. Add a library only when the day that needs it arrives.

ARCHITECTURE
- core/: pure TypeScript for coordinates, parsing and solving. No React.
- state/: one store as the single source of truth.
- features/ and components/: small, reusable, typed.
- Every change to user content is a command that supports undo and redo.
- Saved data has a schemaVersion and autosaves to IndexedDB.
- An error boundary around each panel, so one failure never blanks the app.

COORDINATE MODEL (never break this)
- Three spaces: graph units, paper millimetres, screen pixels.
- A scale is {cm, units}. mmPerUnit = 10 * cm / units. X and Y have separate scales.
- xMm = originXmm + x * mmPerUnitX
- yMm = originYmm - y * mmPerUnitY
- screen = pan + mm * pxPerMm * zoom. pxPerMm defaults to 96/25.4 and is replaced by calibration.
- devicePixelRatio only sharpens canvases; it never enters the maths.
- Plotted data is stored in graph units. Handwriting is stored in paper millimetres. Nothing is stored in screen pixels.
- Zooming and panning change the view only.

LAYERS, bottom to top
Paper and grid (canvas), maths objects (SVG), ink (canvas), live stroke and cursor (canvas). One interaction layer handles pointer input and hit-testing.

MATHS RULES
- Normalise input first: superscripts such as x², the Unicode minus sign, implicit multiplication such as 2x.
- Split equations at "=" yourself. Support y = f(x), x = k and ax + by = c.
- log means base 10. ln means natural log. Angles are in degrees unless the user chooses radians.
- Never join a curve across an undefined point or asymptote.
- Calculate every answer. Never hard-code one. Show exact values where possible; otherwise use the ≈ sign with 3 decimal places.

DESIGN SYSTEM (define as tokens; where my booklet photos differ, follow the photos)
- Desk #DDE3E0, paper #FEFEFC, ink #1B2A4A, minor grid #B8DCC8, major grid #3F8F6B, ruled line #A9C4E8, margin #D9534F, interface accent #1F5FBF.
- Equation colours: #0072B2, #D55E00, #009E73, #CC79A7, #E69F00, each also with its own line style so colour is never the only clue.
- Interface font: Atkinson Hyperlegible (installed locally). Maths: KaTeX.
- 4 px spacing system, restrained corners, no decorative gradients.

USABILITY AND ACCESSIBILITY
- WCAG 2.2 AA contrast, visible keyboard focus, labelled icon buttons, tooltips with shortcuts, reduced-motion support.
- Touch targets at least 44 px.
- Shortcuts: V select, P pen, H highlighter, E eraser, L line, hold Space to pan, Ctrl+Z undo, Ctrl+Y redo, + and - zoom, 0 fit. Ignore letter shortcuts while typing.
- Every view has clear empty, loading and error states. Errors say what happened and how to fix it.
- Use in-app dialogs, not alert() or confirm(). Confirm before destructive actions.

WORKING RULES
- Build only the day I paste. Never show a button, menu or tab for a feature that is not built yet.
- Every visible control must work. No placeholders and no fake data presented as real.
- Do not break earlier days. Fix all TypeScript, build and console errors before replying.
- Keep a self-test page (Help > Run self-test) that runs real checks against core/ and shows pass or fail. Add tests every day.
- Never say something works unless you checked it. If it needs my device (stylus, printer, touch), say "Needs your test".

ROADMAP
1 Foundation and graph paper. 2 Workspace and navigation. 3 Scales, axes and points. 4 Scale laboratory. 5 Handwriting and stylus. 6 Shapes, selection and instruments. 7 Equations and data table. 8 Graph analysis and gradients. 9 Simultaneous equations and solver. 10 Other graphs and transformations. 11 PDF workspace. 12 Teaching mode and animation. 13 Notebooks, export and print. 14 Final audit, offline and publishing.

TOOL GROUPING (apply to every existing and future tool)
- Tool Dock (hands-on tools — one button per non-empty group, last-used shown for 1-click access, arrow/long-press opens group list, up to 6 pinned favourites, Undo/Redo/Zoom always visible, contextual Settings shows only active tool options):
  1. Select: click select (move/resize/rotate), rectangle select, lasso select, hand (pan).
  2. Write: built handwriting pens (fountain, ballpoint, marker thickness) and highlighter.
  3. Shapes: line, arrow, two-way arrow, polyline, curve, polygon, rectangle, triangle, circle, ellipse, arc, text box.
  4. Erase: whole stroke, partial (point radius), object, rectangle, lasso.
  5. Instruments: straightedge ruler, centimetre scale ruler, protractor, compass.
  6. Graph: rule X-axis, rule Y-axis, plot point, coordinate label, projection lines, intercept mark, angle mark, parallel line, perpendicular line, gradient triangle, tangent line, normal line, trace curve.
- Top Menu Bar (commands and panels — 6 menus + Find a tool Ctrl+K, collapsing into one Menu button on phones):
  1. File: notebooks & pages, blank paper generator, open reference PDF/image, import/save project backup, export & true-size print.
  2. View: page/panel layouts, reference/equations/teaching panels, fullscreen, zoom/fit, themes, layout/dock reset.
  3. Page & Scale: X & Y scales, axes & origin, paper size & orientation, gridlines, ruled settings, plotted points list, screen calibration (100 mm), Scale Laboratory.
  4. Equations & Solver: equation input & keypad, data table & CSV import, graph analysis, Transformation Laboratory, simultaneous solver, Y from X / X from Y, equation & interval solver, compare two equations.
  5. Teach: presentation mode, construction & scale animations, teaching laser pointer, 12-step checklist, formula reference.
  6. Help: Find a tool (Ctrl+K), keyboard shortcuts, user guide, install app (offline), run self-test.
- Every new built tool or command added on later days MUST be registered in src/core/toolCatalog.ts under its matching group or top menu, and unbuilt groups remain hidden automatically.

CONTEXT MENUS (by area — extend the matching area when adding new built features)
- Triggers: mouse right-click, stylus barrel button, touch long press (never while drawing), and Shift+F10 / Menu key. Never draw or erase on right-click. Keep the browser menu inside text boxes and inputs.
- Selection behaviour: right-clicking an unselected object selects it (or its group); right-clicking inside an existing selection keeps the whole selection.
- Order in every menu: Cut / Copy / Paste first, area actions next, Delete or Clear last and separated. Grey out unavailable actions; omit built features that do not belong to the area.
- Menus:
  1. Graph page, empty space: Paste here | Plot point here, Move origin here (snap to gridline), Add text, Select all, Fit page, Scale and grid settings.
  2. Plotted point: Copy coordinates | Edit coordinates, Label, Show in table, Projection lines to axes | Delete.
  3. Graph line or curve: Copy equation | Edit equation, Colour and line style, Show/hide intercepts, roots and turning points, Tangent here, Normal here, Hide | Delete.
  4. Drawn object or selection (either page): Cut, Copy, Paste | Duplicate, Group/Ungroup, Bring to front, Send to back, Lock/Unlock, Colour and thickness, Anchor to Paper/Graph (graph page only) | Delete.
  5. Ruled page, empty space: Paste here | Add text, Select all, Line spacing, Add page | Clear page (confirm dialog).
  6. Data table: Cut, Copy, Paste | Insert row above, Insert row below, Clear cells | Delete row.
  7. PDF or reference: Copy selected text | Highlight, Add comment, Add sticky note, Rotate page, Fit width.
  8. Page thumbnails: Rename, Duplicate, Move up, Move down | Delete (confirm dialog).
  9. Panel header or tool dock: Maximise / Restore size, Hide, Reset position (panel headers); Dock left, right, top or bottom, Float, Reset position (tool dock).
- Every destructive context action uses the same undoable command system as buttons and shortcuts; clearing or deleting a page always confirms in an in-app dialog first.

VIEWS, STANDARD LAYOUT & PANELS
- Segmented view switcher in the top bar: Graph (`Alt+1`), Writing (`Alt+2`), Reference (`Alt+3`), Split (`Alt+4`). Active view persists across refresh and preserves every page, stroke, zoom level and scroll position. Phones use a bottom tab bar (`MobileViewTabBar`) and bottom sheets for side panels.
- Standard layout across all views: Top bar (menus, view switcher, Undo/Redo, zoom), left Tool Dock filtered to tools built for that view (graph-only tools never appear in Writing or Reference; Instruments in Writing keeps only straightedge and cm ruler), slim collapsible Options Bar (active tool settings only; pen colour, thickness and opacity carry across views), right Collapsible Side Panel with tabs, bottom Status Bar (Prev/Next, editable page number, zoom %, fit buttons).
- Writing view side panel tabs: `Pages` (`PageNavigatorPanel` — Add, Insert after, Duplicate, Rename, Delete with confirm & undo, drag-reorder thumbnails) and `Page settings`. Per-page zoom/pan position is remembered, and Undo/Redo jumps to the changed page.
- Reference view supports single-page and lazy continuous scroll, Hand pan, text select, zoom, fit width/page, rotate, search, fullscreen, annotations locked to canonical PDF coordinates, and File > Export annotated PDF. Side panel tabs: `Pages` (thumbnails), `Search`, and `Notes`.
- Collapsible panels & Focus mode: Thumbnails/Pages, Search, Notes, Options Bar and Tool Dock each collapse to a slim edge tab (reopened in one click). Focus mode (`F`) hides surrounding panels leaving only the page, with an on-screen exit control. Panel open/collapsed state and width persist per view.
- Quick tools right-click strip: every context menu in every view opens with an 11-icon strip (`Select`, `Hand`, `Pen`, `Highlighter`, `Eraser`, `Text`, `Undo`, `Redo`, `Zoom in`, `Zoom out`, `Fit`), followed by area-specific actions (`Reference` includes `Show or hide panels`).
- Reuse rule: Day 13 notebook/page flows must reuse `src/features/notebooks/PageNavigatorPanel.tsx` rather than introducing a duplicate page navigator.
