import {
  analyseEquation,
  computeTangentAndNormal,
  computeTwoPointGradient,
  formatExactOrApprox,
  formatPointText,
} from './analysis';
import {
  applyCommand,
  createAddEquationCommand,
  createAddInkStrokeCommand,
  createAddPageObjectsCommand,
  createAddPointCommand,
  createClearPageCommand,
  createDeletePageObjectsCommand,
  createRenamePageCommand,
  createReplacePageStrokesCommand,
  createUpdateDataTableCommand,
  createUpdateGraphConfigCommand,
  createUpdateGridSettingsCommand,
  createUpdateRuledConfigCommand,
  redoNextCommand,
  undoLastCommand,
} from './commands';
import {
  QUICK_TOOLS_STRIP,
  buildContextMenuItems,
  computeContextMenuPosition,
  hitTestEquationCurveMm,
  resolvePageContextTarget,
} from './contextMenu';
import {
  buildSyncedTablePlottedPoints,
  checkPointsOutsidePage,
  exportTableToCsv,
  generateTableRowsFromEquation,
  parseSpreadsheetOrCsvText,
} from './dataTable';
import {
  buildInequalityShadingGeometry,
  evaluateExpressionScalar,
  parseEquation,
  sampleEquationGeometry,
  sampleEquationSegments,
} from './equations';
import {
  anchorToPageMm,
  computeAngleBetweenRaysDegMm,
  computeParallelLineSegmentMm,
  computePerpendicularLineSegmentMm,
  convertObjectAnchorSpace,
  doesObjectIntersectLassoMm,
  doesObjectIntersectRectMm,
  getObjectBoundsMm,
  hitTestObjectMm,
  resizeObjectInBoxMm,
  rotateObjectAroundCenterMm,
  snapPointToRulerEdgeMm,
  translateObjectMm,
} from './geometry';
import {
  computeFitBoxView,
  computeFitPageView,
  computeFitWidthView,
  computeGridGeometry,
  DEFAULT_PX_PER_MM,
  getMmPerUnit,
  graphToMm,
  graphToScreen,
  gridMmToPageMm,
  mmToGraph,
  mmToScreen,
  pageMmToGridMm,
  sanitizeViewTransform,
  screenToGraph,
  screenToMm,
  WRITING_FIT_MARGIN_PX,
  zoomViewAtScreenPoint,
} from './coordinates';
import { isChunkLoadErrorMessage } from './cacheRecovery';
import { clearErrorLog, getErrorLog, recordAppError } from './errorLog';
import { createDefaultDataTableState, createDefaultNotebook } from './defaults';
import { ensureNotebookHasGraphAndRuledPages } from './storage';
import {
  applyEraserToStrokesMm,
  clampInkOpacity,
  getStrokeOutlineMm,
  shouldAcceptInkPointer,
} from './ink';
import {
  analyzeScaleLab,
  extractRangeFromPlottedPoints,
  validateScaleLabRange,
} from './scaleLab';
import {
  computeCalibratedPxPerMm,
  computeOriginForPreset,
  computePaperGeometry,
  computeVisibleGraphRange,
  formatVisibleRangePair,
  generateAxisTicks,
  validateScaleInput,
} from './scalesAndAxes';
import {
  compareTwoEquations,
  solveEquationInInterval,
  solveSimultaneousPair,
  solveSingleVariableEquation,
  solveThreeEquationsSystem,
  solveXFromY,
  solveYFromX,
} from './solver';
import {
  buildTransformedEquationText,
  evaluateTransformedY,
} from './transformations';
import {
  createPdfPageTransform,
  doesPdfAnnotationIntersectLasso,
  getPdfVisualBasis,
  hitTestPdfAnnotation,
  translatePdfAnnotation,
} from './pdfCoordinates';
import {
  checkReferenceFileSize,
  classifyPdfError,
  hasPdfHeaderSignature,
  PDF_MAX_SIZE_BYTES,
  PDF_WARN_SIZE_BYTES,
} from './pdfErrorMessages';
import { createSampleMathWorksheetPdf, exportAnnotatedPdf } from './pdfExport';
import { PDFDocument } from 'pdf-lib';
import { createDefaultAppearance, resolveThemePalette, type ThemeId } from './themes';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  EQUATION_PALETTE,
  GRAPH_GRID_HEIGHT_MM,
  GRAPH_GRID_OFFSET_X_MM,
  GRAPH_GRID_OFFSET_Y_MM,
  GRAPH_GRID_WIDTH_MM,
  GRAPH_MAJOR_STEP_MM,
  GRAPH_MIDDLE_STEP_MM,
  GRAPH_MINOR_STEP_MM,
  type EquationObject,
  type GraphPage,
  type ImageObject,
  type PlottedPointObject,
  type RuledPage,
  type ShapeObject,
} from './types';
import {
  LAYOUT_SCHEMA_VERSION,
  WORKSPACE_LAYOUT_PRESETS,
  buildLayoutSpec,
  clampFloatingDockPosition,
  computeSplitSlotRects,
  createDefaultReferenceToolbarPrefs,
  createDefaultWorkspaceLayout,
  getPanelZoomPct,
  getReferenceToolbarPrefs,
  getViewPanelPrefs,
  recordRecentColor,
  resolveActivePanel,
  resolveActiveWorkspaceView,
  resolveLayoutPreset,
  resolveToolDockDomain,
  resolveWritingFitMode,
  sanitizePanelSize,
  sanitizeReferenceToolbarPrefs,
  sanitizeWorkspaceLayout,
  toggleReferenceToolbarBarsState,
} from './workspace';
import {
  buildConstructionScene,
  computeDynamicDemoSnapshot,
  FORMULA_REFERENCE_TOPICS,
  formatGradientHudRespectingPrivacy,
  formatInterceptLabelRespectingPrivacy,
  formatLegendItemRespectingPrivacy,
  formatPointTextRespectingPrivacy,
  formatQuadraticSummarySolution,
  formatTraceHudRespectingPrivacy,
  getAnimationStepCount,
  TEACHING_CHECKLIST_ITEMS,
} from './teaching';
import {
  buildGeneratedBookletPage,
  createDefaultBlankPaperOptions,
  resolveBlankPaperDimensionsMm,
} from './blankPaperGenerator';
import {
  createAddPageCommand,
  createBlankGraphPage,
  createDeletePageCommand,
  createDuplicatePageCommand,
  createNewNotebook,
  createReorderPagesCommand,
} from './notebooks';
import {
  exportPagesToPdfBytes,
  exportPageToSvgString,
  mmToPdfPoints,
  paperMmPointToPdfPoint,
  PDF_POINTS_PER_MM,
} from './pageExport';
import { parseAndValidateProjectBackup, serializeProjectBackup } from './projectBackup';
import { createDefaultWorkspacePreferences } from './storage';
import { computeAnchoredMenuRect } from './menuPositioning';
import {
  DOCK_GROUP_ORDER,
  DOCK_TOOL_CATALOG,
  MAX_PINNED_TOOLS,
  TOP_MENU_COMMANDS,
  TOP_MENU_ORDER,
  getDockToolsByGroup,
  getDockToolsByGroupForView,
  getTopMenuCommands,
  getVisibleDockGroups,
  getVisibleDockGroupsForView,
  normalizeLastUsedByGroup,
  normalizePinnedTools,
  resolveActiveDockToolId,
  searchToolAndCommandCatalog,
} from './toolCatalog';

export interface SelfTestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
  details?: string;
}

export interface SelfTestSuiteResult {
  ranAt: string;
  total: number;
  passedCount: number;
  failedCount: number;
  cases: SelfTestCaseResult[];
}

function approxEqual(a: number, b: number, tolerance = 1e-10): boolean {
  return Math.abs(a - b) <= tolerance;
}

export function runSelfTests(): SelfTestSuiteResult {
  const cases: SelfTestCaseResult[] = [];

  // 1. Default pxPerMm check
  {
    const expected = 96 / 25.4;
    const actual = DEFAULT_PX_PER_MM;
    cases.push({
      id: 'coord-px-per-mm',
      name: 'Default screen density (pxPerMm)',
      passed: approxEqual(actual, expected, 1e-12),
      expected: `${expected.toFixed(6)} px/mm`,
      actual: `${actual.toFixed(6)} px/mm`,
    });
  }

  // 2. mmPerUnit formula check
  {
    const m2to1 = getMmPerUnit({ cm: 2, units: 1 });
    const m1to1 = getMmPerUnit({ cm: 1, units: 1 });
    const m2to5 = getMmPerUnit({ cm: 2, units: 5 });
    const passed =
      approxEqual(m2to1, 20) && approxEqual(m1to1, 10) && approxEqual(m2to5, 4);
    cases.push({
      id: 'coord-mm-per-unit',
      name: 'Scale formula mmPerUnit = 10 × cm / units',
      passed,
      expected: '20, 10, 4 mm/unit',
      actual: `${m2to1}, ${m1to1}, ${m2to5} mm/unit`,
    });
  }

  // 3. 2 cm to 1 unit mapping (3, 2) -> (140 mm, 80 mm)
  {
    const mm = graphToMm(
      { x: 3, y: 2 },
      {
        originXmm: 80,
        originYmm: 120,
        scaleX: { cm: 2, units: 1 },
        scaleY: { cm: 2, units: 1 },
      },
    );
    const passed = approxEqual(mm.xMm, 140) && approxEqual(mm.yMm, 80);
    cases.push({
      id: 'coord-map-2cm',
      name: '2 cm : 1 unit, origin (80, 120 mm) maps (3, 2) to (140, 80 mm)',
      passed,
      expected: '(140 mm, 80 mm)',
      actual: `(${mm.xMm} mm, ${mm.yMm} mm)`,
    });
  }

  // 4. 1 cm to 1 unit mapping (3, 2) -> (110 mm, 100 mm)
  {
    const mm = graphToMm(
      { x: 3, y: 2 },
      {
        originXmm: 80,
        originYmm: 120,
        scaleX: { cm: 1, units: 1 },
        scaleY: { cm: 1, units: 1 },
      },
    );
    const passed = approxEqual(mm.xMm, 110) && approxEqual(mm.yMm, 100);
    cases.push({
      id: 'coord-map-1cm',
      name: '1 cm : 1 unit, origin (80, 120 mm) maps (3, 2) to (110, 100 mm)',
      passed,
      expected: '(110 mm, 100 mm)',
      actual: `(${mm.xMm} mm, ${mm.yMm} mm)`,
    });
  }

  // 5. Independent X and Y scales + inverse mmToGraph
  {
    const config = {
      originXmm: 80,
      originYmm: 120,
      scaleX: { cm: 2, units: 1 },
      scaleY: { cm: 1, units: 5 },
    };
    const mm = graphToMm({ x: 3, y: 10 }, config);
    const back = mmToGraph(mm, config);
    const passed =
      approxEqual(mm.xMm, 140) &&
      approxEqual(mm.yMm, 100) &&
      approxEqual(back.x, 3) &&
      approxEqual(back.y, 10);
    cases.push({
      id: 'coord-independent-xy',
      name: 'Independent X/Y scales and mmToGraph inverse',
      passed,
      expected: '(140 mm, 100 mm) -> (3, 10)',
      actual: `(${mm.xMm} mm, ${mm.yMm} mm) -> (${back.x}, ${back.y})`,
    });
  }

  // 6. Screen round-trip at 50%, 100%, 237% zoom
  {
    const config = {
      originXmm: 80,
      originYmm: 120,
      scaleX: { cm: 2, units: 1 },
      scaleY: { cm: 2, units: 1 },
    };
    const zooms = [0.5, 1.0, 2.37];
    const results = zooms.map((zoom) => {
      const view = {
        panX: 37.5,
        panY: -14.25,
        zoom,
        pxPerMm: DEFAULT_PX_PER_MM,
      };
      const screen = graphToScreen({ x: 3, y: 2 }, config, view);
      const back = screenToGraph(screen, config, view);
      return {
        zoom,
        x: back.x,
        y: back.y,
        ok: approxEqual(back.x, 3, 1e-10) && approxEqual(back.y, 2, 1e-10),
      };
    });
    const passed = results.every((r) => r.ok);
    cases.push({
      id: 'coord-screen-roundtrip',
      name: 'Screen pixel round-trip for (3, 2) at 50%, 100% and 237% zoom',
      passed,
      expected: '(3, 2) at all three zooms (tolerance 1e-10)',
      actual: results
        .map((r) => `${Math.round(r.zoom * 100)}%: (${r.x.toFixed(12)}, ${r.y.toFixed(12)})`)
        .join(' | '),
    });
  }

  // 7. Grid-to-page mm offset round-trip
  {
    const pageMm = gridMmToPageMm({ xMm: 140, yMm: 80 }, 15, 18.5);
    const gridMm = pageMmToGridMm(pageMm, 15, 18.5);
    const passed =
      approxEqual(pageMm.xMm, 155) &&
      approxEqual(pageMm.yMm, 98.5) &&
      approxEqual(gridMm.xMm, 140) &&
      approxEqual(gridMm.yMm, 80);
    cases.push({
      id: 'coord-grid-page-offset',
      name: 'Grid mm to A4 page mm offset round-trip',
      passed,
      expected: 'Page (155, 98.5) -> Grid (140, 80)',
      actual: `Page (${pageMm.xMm}, ${pageMm.yMm}) -> Grid (${gridMm.xMm}, ${gridMm.yMm})`,
    });
  }

  // 8. 180 x 260 mm graph geometry (9 x 13 major squares, 10 small squares per side)
  {
    const geom = computeGridGeometry(
      GRAPH_GRID_WIDTH_MM,
      GRAPH_GRID_HEIGHT_MM,
      GRAPH_MAJOR_STEP_MM,
      GRAPH_MIDDLE_STEP_MM,
      GRAPH_MINOR_STEP_MM,
    );
    const passed =
      geom.majorCols === 9 &&
      geom.majorRows === 13 &&
      geom.minorPerMajorSide === 10 &&
      geom.middlePerMajorSide === 2;
    cases.push({
      id: 'grid-geometry-9x13',
      name: 'Graph area (180 × 260 mm) contains 9 × 13 major squares (10 minor per side)',
      passed,
      expected: '9 cols × 13 rows, 10 minor/side',
      actual: `${geom.majorCols} cols × ${geom.majorRows} rows, ${geom.minorPerMajorSide} minor/side`,
    });
  }

  // 9. Command system undo / redo
  {
    const initial = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const graphPage = initial.pages[0];
    const ruledPage = initial.pages[1];
    if (graphPage.kind !== 'graph' || ruledPage.kind !== 'ruled') {
      throw new Error('Default notebook pages have unexpected kinds.');
    }

    let history = {
      notebook: initial,
      undoStack: [],
      redoStack: [],
    } as ReturnType<typeof applyCommand>;

    const nextGrid = {
      ...graphPage.config.gridSettings,
      minor: { ...graphPage.config.gridSettings.minor, visible: false },
    };
    history = applyCommand(
      history,
      createUpdateGridSettingsCommand(
        graphPage.id,
        'Hide minor lines',
        graphPage.config.gridSettings,
        nextGrid,
      ),
    );
    history = applyCommand(
      history,
      createUpdateRuledConfigCommand(
        ruledPage.id,
        'Edit title',
        { title: '' },
        { title: 'Quadratic Graphs' },
      ),
    );

    const afterApplyGraph = history.notebook.pages[0];
    const afterApplyRuled = history.notebook.pages[1];
    const appliedOk =
      afterApplyGraph.kind === 'graph' &&
      afterApplyGraph.config.gridSettings.minor.visible === false &&
      afterApplyRuled.kind === 'ruled' &&
      afterApplyRuled.config.title === 'Quadratic Graphs';

    history = undoLastCommand(history);
    const afterUndoOneRuled = history.notebook.pages[1];
    const undoOneOk =
      afterUndoOneRuled.kind === 'ruled' && afterUndoOneRuled.config.title === '';

    history = redoNextCommand(history);
    const afterRedoRuled = history.notebook.pages[1];
    const redoOk =
      afterRedoRuled.kind === 'ruled' &&
      afterRedoRuled.config.title === 'Quadratic Graphs';

    const passed = appliedOk && undoOneOk && redoOk;
    cases.push({
      id: 'cmd-undo-redo',
      name: 'Command system executes, undoes and redoes grid & ruled edits',
      passed,
      expected: 'Apply -> Undo -> Redo transitions match',
      actual: `applied=${appliedOk}, undo=${undoOneOk}, redo=${redoOk}`,
    });
  }

  // 10. Day 2: Zoom about pointer keeps the paper mm point under the pointer stationary
  {
    const initialView = {
      panX: 48,
      panY: 22,
      zoom: 0.9,
      pxPerMm: DEFAULT_PX_PER_MM,
    };
    const anchor = { xPx: 412, yPx: 267 };
    const beforeMm = screenToMm(anchor, initialView);

    const zoomedIn = zoomViewAtScreenPoint(initialView, 2.37, anchor);
    const afterInMm = screenToMm(anchor, zoomedIn);

    const zoomedOut = zoomViewAtScreenPoint(zoomedIn, 0.52, anchor);
    const afterOutMm = screenToMm(anchor, zoomedOut);

    const passed =
      approxEqual(beforeMm.xMm, afterInMm.xMm, 1e-10) &&
      approxEqual(beforeMm.yMm, afterInMm.yMm, 1e-10) &&
      approxEqual(beforeMm.xMm, afterOutMm.xMm, 1e-10) &&
      approxEqual(beforeMm.yMm, afterOutMm.yMm, 1e-10);

    cases.push({
      id: 'nav-zoom-anchor-invariance',
      name: 'Zooming about pointer keeps paper mm point under pointer stationary',
      passed,
      expected: `(${beforeMm.xMm.toFixed(6)}, ${beforeMm.yMm.toFixed(6)}) mm unchanged`,
      actual: `237%: (${afterInMm.xMm.toFixed(6)}, ${afterInMm.yMm.toFixed(6)}) | 52%: (${afterOutMm.xMm.toFixed(6)}, ${afterOutMm.yMm.toFixed(6)})`,
    });
  }

  // 11. Day 2: Fit page & fit graph centre target boxes inside viewport
  {
    const vpW = 680;
    const vpH = 760;
    const pageView = computeFitPageView(vpW, vpH, A4_WIDTH_MM, A4_HEIGHT_MM, DEFAULT_PX_PER_MM);
    const graphBoxView = computeFitBoxView(
      vpW,
      vpH,
      GRAPH_GRID_OFFSET_X_MM,
      GRAPH_GRID_OFFSET_Y_MM,
      GRAPH_GRID_WIDTH_MM,
      GRAPH_GRID_HEIGHT_MM,
      DEFAULT_PX_PER_MM,
    );

    const pageCentreAtScreen = screenToMm({ xPx: vpW / 2, yPx: vpH / 2 }, pageView);
    const gridCentreAtScreen = screenToMm({ xPx: vpW / 2, yPx: vpH / 2 }, graphBoxView);

    const passed =
      approxEqual(pageCentreAtScreen.xMm, A4_WIDTH_MM / 2, 1e-9) &&
      approxEqual(pageCentreAtScreen.yMm, A4_HEIGHT_MM / 2, 1e-9) &&
      approxEqual(
        gridCentreAtScreen.xMm,
        GRAPH_GRID_OFFSET_X_MM + GRAPH_GRID_WIDTH_MM / 2,
        1e-9,
      ) &&
      approxEqual(
        gridCentreAtScreen.yMm,
        GRAPH_GRID_OFFSET_Y_MM + GRAPH_GRID_HEIGHT_MM / 2,
        1e-9,
      ) &&
      graphBoxView.zoom > pageView.zoom;

    cases.push({
      id: 'nav-fit-page-and-graph',
      name: 'Fit page and fit graph centre A4 sheet and 180 × 260 mm grid in viewport',
      passed,
      expected: 'Centres match (105, 148.5) mm; fit-graph zoom > fit-page zoom',
      actual: `page=(${pageCentreAtScreen.xMm.toFixed(2)}, ${pageCentreAtScreen.yMm.toFixed(2)}) @ ${pageView.zoom.toFixed(2)}x, graph @ ${graphBoxView.zoom.toFixed(2)}x`,
    });
  }

  // 12. Day 2: Floating dock clamping stays inside 360, 1366, and 3440 px windows
  {
    const widths = [360, 1366, 3440];
    const dockSize = { width: 220, height: 56 };
    const checks = widths.map((w) => {
      const clamped = clampFloatingDockPosition(
        { x: 3200, y: 1200 },
        dockSize,
        { width: w, height: 780, topInsetPx: 64, edgeMarginPx: 8 },
      );
      const insideX = clamped.x >= 8 && clamped.x + dockSize.width <= w - 8;
      const insideY = clamped.y >= 64 && clamped.y + dockSize.height <= 780 - 8;
      return { w, inside: insideX && insideY, clamped };
    });

    const passed = checks.every((c) => c.inside);
    cases.push({
      id: 'dock-window-clamping',
      name: 'Floating dock stays inside bounds at 360, 1366 and 3440 px widths',
      passed,
      expected: 'All clamped coordinates inside viewport margins',
      actual: checks.map((c) => `${c.w}px:(${c.clamped.x},${c.clamped.y})`).join(' | '),
    });
  }

  // 13. Day 2: Theme presets and custom colour overrides
  {
    const themes: ThemeId[] = ['classic', 'light', 'dark', 'high-contrast'];
    const baseSettings = createDefaultAppearance();
    const palettesOk = themes.every((id) => {
      const p = resolveThemePalette({ ...baseSettings, themeId: id });
      return Boolean(p.deskBg && p.paperBg && p.majorGrid && p.ruledLine && p.axisColor);
    });
    const custom = resolveThemePalette({
      ...baseSettings,
      themeId: 'classic',
      overrides: {
        ...baseSettings.overrides,
        paperBg: '#FFFDF7',
        axisColor: '#0F172A',
      },
    });
    const overrideOk = custom.paperBg === '#FFFDF7' && custom.axisColor === '#0F172A';
    const passed = palettesOk && overrideOk;

    cases.push({
      id: 'theme-presets-and-overrides',
      name: 'All 4 themes and custom colour overrides resolve cleanly',
      passed,
      expected: '4 complete palettes + custom paper/axis override applied',
      actual: `palettes=${palettesOk}, overrides=${overrideOk}`,
    });
  }

  // 14. Day 3: Independent X/Y scale check (2 cm:1, 1 cm:2, origin 80,120) -> (2, 10) at (120, 70 mm)
  {
    const mm = graphToMm(
      { x: 2, y: 10 },
      {
        originXmm: 80,
        originYmm: 120,
        scaleX: { cm: 2, units: 1 },
        scaleY: { cm: 1, units: 2 },
      },
    );
    const passed = approxEqual(mm.xMm, 120) && approxEqual(mm.yMm, 70);
    cases.push({
      id: 'day3-mixed-scale-point-mm',
      name: 'X 2 cm:1, Y 1 cm:2, origin (80, 120 mm) maps (2, 10) to (120, 70 mm)',
      passed,
      expected: '(120 mm, 70 mm)',
      actual: `(${mm.xMm} mm, ${mm.yMm} mm)`,
    });
  }

  // 15. Day 3: Visible X and Y range on A4 portrait with default 2 cm:1 and (80, 120 mm)
  {
    const nb = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const gp = nb.pages[0];
    if (gp.kind !== 'graph') throw new Error('Expected graph page');
    const range = computeVisibleGraphRange(gp.config);
    const xText = formatVisibleRangePair(range.xMin, range.xMax);
    const yText = formatVisibleRangePair(range.yMin, range.yMax);
    const passed =
      approxEqual(range.xMin, -4) &&
      approxEqual(range.xMax, 5) &&
      approxEqual(range.yMin, -7) &&
      approxEqual(range.yMax, 6) &&
      xText === '-4 to 5' &&
      yText === '-7 to 6';
    cases.push({
      id: 'day3-visible-range',
      name: 'A4 portrait at 2 cm:1, origin (80, 120 mm) reads X -4 to 5 and Y -7 to 6',
      passed,
      expected: 'X -4 to 5, Y -7 to 6',
      actual: `X ${xText}, Y ${yText}`,
    });
  }

  // 16. Day 3: Moving axes or changing scale redraws mm position without changing stored graph coordinates
  {
    const initial = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const gp = initial.pages[0];
    if (gp.kind !== 'graph') throw new Error('Expected graph page');

    let history = {
      notebook: initial,
      undoStack: [],
      redoStack: [],
    } as ReturnType<typeof applyCommand>;

    history = applyCommand(
      history,
      createAddPointCommand(gp.id, {
        id: 'pt-test-1',
        kind: 'point',
        zIndex: 1,
        createdAt: '2026-12-11T00:00:00.000Z',
        x: 2,
        y: 3,
        label: 'A',
        color: '#0072B2',
        marker: 'cross',
        showCoordinates: true,
      }),
    );

    // Move origin and change Y scale
    history = applyCommand(
      history,
      createUpdateGraphConfigCommand(
        gp.id,
        'Move origin and scale',
        { originMm: gp.config.originMm, scaleY: gp.config.scaleY },
        { originMm: { x: 40, y: 200 }, scaleY: { cm: 1, units: 1 } },
      ),
    );

    const updatedGp = history.notebook.pages[0];
    const storedPt =
      updatedGp.kind === 'graph'
        ? updatedGp.objects.find((o) => o.id === 'pt-test-1')
        : undefined;
    const redrawnMm =
      updatedGp.kind === 'graph' && storedPt && storedPt.kind === 'point'
        ? graphToMm(
            { x: storedPt.x, y: storedPt.y },
            {
              originXmm: updatedGp.config.originMm.x,
              originYmm: updatedGp.config.originMm.y,
              scaleX: updatedGp.config.scaleX,
              scaleY: updatedGp.config.scaleY,
            },
          )
        : null;

    const coordsPreserved =
      storedPt?.kind === 'point' && storedPt.x === 2 && storedPt.y === 3;
    const redrawnCorrect =
      redrawnMm !== null &&
      approxEqual(redrawnMm.xMm, 80) &&
      approxEqual(redrawnMm.yMm, 170);

    history = undoLastCommand(history);
    const undoneGp = history.notebook.pages[0];
    const originRestored =
      undoneGp.kind === 'graph' &&
      undoneGp.config.originMm.x === 80 &&
      undoneGp.config.originMm.y === 120;

    const passed = coordsPreserved && redrawnCorrect && originRestored;
    cases.push({
      id: 'day3-point-invariance',
      name: 'Moving axes or changing scale redraws points without altering stored (x, y) coordinates',
      passed,
      expected: 'Stored (2, 3) unchanged; redrawn at (80, 170 mm); undo restores origin',
      actual: `stored=(${storedPt?.kind === 'point' ? `${storedPt.x},${storedPt.y}` : 'missing'}), redrawn=(${redrawnMm?.xMm},${redrawnMm?.yMm}), undo=${originRestored}`,
    });
  }

  // 17. Day 3: Invalid scale rejection (zero, negative, blank, non-numeric)
  {
    const zeroCm = validateScaleInput('0', '1');
    const negUnits = validateScaleInput('2', '-5');
    const blankVal = validateScaleInput('', '1');
    const textVal = validateScaleInput('abc', '2');
    const validCustom = validateScaleInput('2.5', '10');

    const passed =
      !zeroCm.ok &&
      !negUnits.ok &&
      !blankVal.ok &&
      !textVal.ok &&
      validCustom.ok &&
      approxEqual(validCustom.value.cm, 2.5) &&
      approxEqual(validCustom.value.units, 10);

    cases.push({
      id: 'day3-invalid-scale-refusal',
      name: 'Invalid scales (zero, negative, blank, text) are refused with clear errors',
      passed,
      expected: 'All 4 invalid scales refused; 2.5 cm to 10 units accepted',
      actual: `zero=${!zeroCm.ok}, neg=${!negUnits.ok}, blank=${!blankVal.ok}, text=${!textVal.ok}, valid=${validCustom.ok}`,
    });
  }

  // 18. Day 3: Tick overlap avoidance, paper presets, origin presets & calibration formula
  {
    const nb = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const gp = nb.pages[0];
    if (gp.kind !== 'graph') throw new Error('Expected graph page');

    // Low zoom 25% should skip crowded labels rather than overlap
    const zoomedOutTicks = generateAxisTicks('x', gp.config, {
      zoom: 0.25,
      pxPerMm: DEFAULT_PX_PER_MM,
    });
    const visibleAtLowZoom = zoomedOutTicks.filter((t) => t.showLabel).length;
    const ticksSkippedCleanly = visibleAtLowZoom < zoomedOutTicks.length && visibleAtLowZoom >= 2;

    const a3Land = computePaperGeometry('A3', 'landscape');
    const originDefault = computeOriginForPreset('four-quadrants', gp.config);
    const cal = computeCalibratedPxPerMm(DEFAULT_PX_PER_MM, '95');
    const expectedCal = (DEFAULT_PX_PER_MM * 100) / 95;

    const passed =
      ticksSkippedCleanly &&
      a3Land.pageWidthMm === 420 &&
      a3Land.pageHeightMm === 297 &&
      originDefault.x === 80 &&
      originDefault.y === 120 &&
      cal.ok &&
      approxEqual(cal.value, expectedCal, 1e-10);

    cases.push({
      id: 'day3-ticks-paper-calibration',
      name: 'Tick overlap skipping, A3 landscape dimensions, major-grid origin & 100 mm calibration',
      passed,
      expected: `Ticks skipped at 25%, A3=420×297, origin=(80,120), cal=${expectedCal.toFixed(4)}`,
      actual: `ticks=${visibleAtLowZoom}/${zoomedOutTicks.length}, A3=${a3Land.pageWidthMm}×${a3Land.pageHeightMm}, origin=(${originDefault.x},${originDefault.y}), cal=${cal.ok ? cal.value.toFixed(4) : 'err'}`,
    });
  }

  // 19. Day 4: Scale Lab A4 portrait (-5..5, -20..20) -> X 1 cm:1, Y 1 cm:2
  {
    const a4p = computePaperGeometry('A4', 'portrait');
    const lab = analyzeScaleLab(
      { xMin: -5, xMax: 5, yMin: -20, yMax: 20 },
      a4p.gridWidthMm,
      a4p.gridHeightMm,
      20,
    );
    const xLabel = lab.xReport.recommended.scaleLabel;
    const yLabel = lab.yReport.recommended.scaleLabel;
    const xMajor = lab.xReport.recommended.recommendedOriginMm % 20 === 0;
    const yMajor = lab.yReport.recommended.recommendedOriginMm % 20 === 0;
    const passed =
      xLabel === '1 cm to 1 unit' &&
      yLabel === '1 cm to 2 units' &&
      xMajor &&
      yMajor;

    cases.push({
      id: 'day4-scalelab-a4-portrait',
      name: 'Scale Lab: X -5..5, Y -20..20 on A4 portrait gives X 1 cm to 1 unit, Y 1 cm to 2 units',
      passed,
      expected: 'X: 1 cm to 1 unit, Y: 1 cm to 2 units (major-gridline origin)',
      actual: `X: ${xLabel}, Y: ${yLabel}, origin=(${lab.xReport.recommended.recommendedOriginMm}, ${lab.yReport.recommended.recommendedOriginMm} mm)`,
    });
  }

  // 20. Day 4: Scale Lab A4 landscape (-5..5, -20..20) -> X 2 cm:1, Y 2 cm:5
  {
    const a4l = computePaperGeometry('A4', 'landscape');
    const lab = analyzeScaleLab(
      { xMin: -5, xMax: 5, yMin: -20, yMax: 20 },
      a4l.gridWidthMm,
      a4l.gridHeightMm,
      20,
    );
    const xLabel = lab.xReport.recommended.scaleLabel;
    const yLabel = lab.yReport.recommended.scaleLabel;
    const xMajor = lab.xReport.recommended.recommendedOriginMm % 20 === 0;
    const yMajor = lab.yReport.recommended.recommendedOriginMm % 20 === 0;
    const passed =
      xLabel === '2 cm to 1 unit' &&
      yLabel === '2 cm to 5 units' &&
      xMajor &&
      yMajor;

    cases.push({
      id: 'day4-scalelab-a4-landscape',
      name: 'Scale Lab: X -5..5, Y -20..20 on A4 landscape (260 × 180 mm) gives X 2 cm to 1 unit, Y 2 cm to 5 units',
      passed,
      expected: 'X: 2 cm to 1 unit, Y: 2 cm to 5 units (major-gridline origin)',
      actual: `X: ${xLabel}, Y: ${yLabel}, origin=(${lab.xReport.recommended.recommendedOriginMm}, ${lab.yReport.recommended.recommendedOriginMm} mm)`,
    });
  }

  // 21. Day 4: Range validation (min >= max), alternatives labels, and plotted range extraction
  {
    const equalErr = validateScaleLabRange('5', '5', '-10', '10');
    const greaterErr = validateScaleLabRange('-5', '5', '20', '10');
    const blankErr = validateScaleLabRange('', '5', '-10', '10');

    const a4p = computePaperGeometry('A4', 'portrait');
    const lab = analyzeScaleLab(
      { xMin: -5, xMax: 5, yMin: -20, yMax: 20 },
      a4p.gridWidthMm,
      a4p.gridHeightMm,
      20,
    );
    const xStatuses = new Set(lab.xReport.candidates.map((c) => c.status));
    const yStatuses = new Set(lab.yReport.candidates.map((c) => c.status));
    const hasAllStatuses =
      xStatuses.has('Too large') &&
      xStatuses.has('Suitable') &&
      xStatuses.has('Too small') &&
      yStatuses.has('Too large') &&
      yStatuses.has('Suitable') &&
      yStatuses.has('Too small');

    const ptsRange = extractRangeFromPlottedPoints([
      {
        id: 'p1',
        kind: 'point',
        zIndex: 1,
        createdAt: '2026-12-11T00:00:00.000Z',
        x: -3,
        y: 12,
        label: 'A',
        color: '#0072B2',
        marker: 'cross',
        showCoordinates: true,
      },
      {
        id: 'p2',
        kind: 'point',
        zIndex: 2,
        createdAt: '2026-12-11T00:00:00.000Z',
        x: 4,
        y: -8,
        label: 'B',
        color: '#0072B2',
        marker: 'cross',
        showCoordinates: true,
      },
    ]);

    const passed =
      !equalErr.ok &&
      !greaterErr.ok &&
      !blankErr.ok &&
      hasAllStatuses &&
      ptsRange.ok &&
      ptsRange.value.xMin === -3 &&
      ptsRange.value.xMax === 4 &&
      ptsRange.value.yMin === -8 &&
      ptsRange.value.yMax === 12;

    cases.push({
      id: 'day4-validation-alternatives-points',
      name: 'Scale Lab rejects min >= max, classifies Too large/Suitable/Too small, and extracts point bounds',
      passed,
      expected: 'Errors on equal/greater/blank; all 3 status labels present; points range (-3..4, -8..12)',
      actual: `equal=${!equalErr.ok}, greater=${!greaterErr.ok}, statuses=${hasAllStatuses}, pts=${ptsRange.ok}`,
    });
  }

  // 22. Day 5: Paper-mm stroke storage invariance across 100% and 237% zoom
  {
    const view100 = { panX: 24, panY: 18, zoom: 1.0, pxPerMm: DEFAULT_PX_PER_MM };
    const view237 = { panX: -145, panY: 62, zoom: 2.37, pxPerMm: DEFAULT_PX_PER_MM };

    // Simulate drawing from screen coordinates at 100% zoom -> stored solely in paper mm
    const screenPts = [
      { xPx: 120, yPx: 140 },
      { xPx: 180, yPx: 140 },
      { xPx: 240, yPx: 175 },
    ];
    const storedPointsMm = screenPts.map((sp, i) => {
      const mm = screenToMm(sp, view100);
      return { xMm: mm.xMm, yMm: mm.yMm, pressure: 0.5 + i * 0.1 };
    });

    // Re-project to 237% zoom screen pixels and back to paper mm
    const roundTrip237 = storedPointsMm.map((pt) => {
      const s = mmToScreen({ xMm: pt.xMm, yMm: pt.yMm }, view237);
      const back = screenToMm(s, view237);
      return (
        approxEqual(back.xMm, pt.xMm, 1e-10) && approxEqual(back.yMm, pt.yMm, 1e-10)
      );
    });

    const outlineA = getStrokeOutlineMm({
      tool: 'pen',
      penStyle: 'fountain',
      widthMm: 0.6,
      points: storedPointsMm,
      hasHardwarePressure: true,
    });
    const outlineB = getStrokeOutlineMm({
      tool: 'pen',
      penStyle: 'fountain',
      widthMm: 0.6,
      points: storedPointsMm,
      hasHardwarePressure: true,
    });

    const outlineMatch =
      outlineA.length > 6 &&
      outlineA.length === outlineB.length &&
      outlineA.every(([ax, ay], idx) => approxEqual(ax, outlineB[idx][0]) && approxEqual(ay, outlineB[idx][1]));

    const passed = roundTrip237.every(Boolean) && outlineMatch;
    cases.push({
      id: 'day5-ink-mm-invariance',
      name: 'Ink strokes store paper mm and stay invariant between 100% and 237% zoom',
      passed,
      expected: 'All mm points round-trip at 237% zoom and outline polygons match identically',
      actual: `roundTrip=${roundTrip237.every(Boolean)}, outlinePts=${outlineA.length}`,
    });
  }

  // 23. Day 5: Stylus-only palm rejection & point/stroke eraser + undo/redo
  {
    const rejectTouch = !shouldAcceptInkPointer('touch', {
      stylusOnly: true,
      allowMouseWithStylusOnly: true,
    });
    const acceptPen = shouldAcceptInkPointer('pen', {
      stylusOnly: true,
      allowMouseWithStylusOnly: false,
    });
    const acceptMouse = shouldAcceptInkPointer('mouse', {
      stylusOnly: true,
      allowMouseWithStylusOnly: true,
    });
    const rejectMouseWhenStrict = !shouldAcceptInkPointer('mouse', {
      stylusOnly: true,
      allowMouseWithStylusOnly: false,
    });

    const initial = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const ruledPage = initial.pages.find((p) => p.kind === 'ruled');
    if (!ruledPage) throw new Error('Expected ruled page');

    let history = {
      notebook: initial,
      undoStack: [],
      redoStack: [],
    } as ReturnType<typeof applyCommand>;

    const testStroke = {
      id: 'ink-test-1',
      kind: 'stroke' as const,
      zIndex: 1,
      createdAt: '2026-12-11T00:00:00.000Z',
      tool: 'pen' as const,
      penStyle: 'fountain' as const,
      color: '#1B2A4A',
      opacity: 1,
      widthMm: 0.55,
      points: [
        { xMm: 20, yMm: 60, pressure: 0.5 },
        { xMm: 40, yMm: 60, pressure: 0.6 },
        { xMm: 60, yMm: 60, pressure: 0.5 },
      ],
    };

    history = applyCommand(history, createAddInkStrokeCommand(ruledPage.id, testStroke));
    const afterAddCount =
      history.notebook.pages.find((p) => p.id === ruledPage.id)?.objects.filter((o) => o.kind === 'stroke').length ?? 0;

    // Point-radius erase right through the middle (xMm=40) should split into 2 segments
    let splitCounter = 0;
    const pointErase = applyEraserToStrokesMm(
      [testStroke],
      [{ xMm: 40, yMm: 60 }],
      'point',
      4,
      () => `ink-split-${++splitCounter}`,
    );
    history = applyCommand(
      history,
      createReplacePageStrokesCommand(ruledPage.id, 'Point erase', [testStroke], pointErase.nextStrokes),
    );
    const afterSplitCount =
      history.notebook.pages.find((p) => p.id === ruledPage.id)?.objects.filter((o) => o.kind === 'stroke').length ?? 0;

    // Undo point erase -> back to 1 stroke; undo add -> 0 strokes; redo add -> 1 stroke
    history = undoLastCommand(history);
    const afterUndoSplit =
      history.notebook.pages.find((p) => p.id === ruledPage.id)?.objects.filter((o) => o.kind === 'stroke').length ?? -1;
    history = undoLastCommand(history);
    const afterUndoAdd =
      history.notebook.pages.find((p) => p.id === ruledPage.id)?.objects.filter((o) => o.kind === 'stroke').length ?? -1;
    history = redoNextCommand(history);
    const afterRedoAdd =
      history.notebook.pages.find((p) => p.id === ruledPage.id)?.objects.filter((o) => o.kind === 'stroke').length ?? -1;

    const passed =
      rejectTouch &&
      acceptPen &&
      acceptMouse &&
      rejectMouseWhenStrict &&
      afterAddCount === 1 &&
      pointErase.changed &&
      afterSplitCount === 2 &&
      afterUndoSplit === 1 &&
      afterUndoAdd === 0 &&
      afterRedoAdd === 1;

    cases.push({
      id: 'day5-palm-eraser-undo-redo',
      name: 'Stylus-only palm rejection, point-radius split erase, and stroke undo/redo',
      passed,
      expected: 'Touch rejected in stylus-only; point erase splits 1->2; undo/redo restores 1->0->1',
      actual: `palm=${rejectTouch && acceptPen && acceptMouse && rejectMouseWhenStrict}, split=${afterSplitCount}, undoRedo=${afterUndoSplit}->${afterUndoAdd}->${afterRedoAdd}`,
    });
  }

  // 24. Day 6: Graph vs Paper anchoring and anchor space round-trip conversion
  {
    const nb = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const gp = nb.pages[0];
    if (gp.kind !== 'graph') throw new Error('Expected graph page');

    const baseConfig = gp.config;
    const graphLine = {
      id: 'shape-graph-line',
      kind: 'shape' as const,
      zIndex: 1,
      createdAt: '2026-12-11T00:00:00.000Z',
      shapeType: 'line' as const,
      anchorSpace: 'graph' as const,
      points: [
        { x: 1, y: 1 },
        { x: 3, y: 2 },
      ],
      strokeColor: '#0072B2',
      strokeWidthMm: 0.6,
      dashStyle: 'solid' as const,
      opacity: 1,
    };

    const paperBox = {
      id: 'text-paper-box',
      kind: 'text' as const,
      zIndex: 2,
      createdAt: '2026-12-11T00:00:00.000Z',
      anchorSpace: 'paper' as const,
      x: 45,
      y: 60,
      widthMm: 40,
      heightMm: 14,
      text: 'Title Note',
      color: '#1B2A4A',
      fontSizeMm: 4,
      opacity: 1,
    };

    const gBeforeMm = anchorToPageMm(graphLine.points[1], 'graph', baseConfig);
    const pBeforeMm = anchorToPageMm({ x: paperBox.x, y: paperBox.y }, 'paper', baseConfig);

    // Change scaleX to 1 cm:1 and move origin to (40, 160 mm)
    const changedConfig = {
      ...baseConfig,
      originMm: { x: 40, y: 160 },
      scaleX: { cm: 1, units: 1 },
      scaleY: { cm: 1, units: 2 },
    };

    const gAfterMm = anchorToPageMm(graphLine.points[1], 'graph', changedConfig);
    const pAfterMm = anchorToPageMm({ x: paperBox.x, y: paperBox.y }, 'paper', changedConfig);

    // Convert graphLine -> paper -> graph and verify coordinates round-trip cleanly
    const asPaper = convertObjectAnchorSpace(graphLine, 'paper', baseConfig);
    const backToGraph = convertObjectAnchorSpace(asPaper, 'graph', baseConfig);
    const roundTripOk =
      asPaper.kind === 'shape' &&
      asPaper.anchorSpace === 'paper' &&
      backToGraph.kind === 'shape' &&
      backToGraph.anchorSpace === 'graph' &&
      approxEqual(backToGraph.points[0].x, 1, 1e-4) &&
      approxEqual(backToGraph.points[0].y, 1, 1e-4) &&
      approxEqual(backToGraph.points[1].x, 3, 1e-4) &&
      approxEqual(backToGraph.points[1].y, 2, 1e-4);

    // Expected before: gridOffsetX + 80 + 3*20 = 155, gridOffsetY + 120 - 2*20 = 98.5
    // Expected after: gridOffsetX + 40 + 3*10 = 85, gridOffsetY + 160 - 2*5 = 168.5
    const graphMovedCorrectly =
      approxEqual(gBeforeMm.xMm, baseConfig.gridOffsetXmm + 140) &&
      approxEqual(gBeforeMm.yMm, baseConfig.gridOffsetYmm + 80) &&
      approxEqual(gAfterMm.xMm, baseConfig.gridOffsetXmm + 70) &&
      approxEqual(gAfterMm.yMm, baseConfig.gridOffsetYmm + 150);

    const paperUnchanged =
      approxEqual(pBeforeMm.xMm, 45) &&
      approxEqual(pBeforeMm.yMm, 60) &&
      approxEqual(pAfterMm.xMm, 45) &&
      approxEqual(pAfterMm.yMm, 60);

    const passed = graphMovedCorrectly && paperUnchanged && roundTripOk;
    cases.push({
      id: 'day6-anchor-spaces',
      name: 'Graph-anchored objects move with scale/axes while Paper-anchored objects stay fixed in mm',
      passed,
      expected: 'Graph (3,2) moves (155,98.5)->(85,168.5 mm); Paper (45,60) unchanged; convert round-trip ok',
      actual: `graphMoved=${graphMovedCorrectly}, paperFixed=${paperUnchanged}, roundTrip=${roundTripOk}`,
    });
  }

  // 25. Day 6: Parallel & perpendicular measured on paper under unequal X and Y scales
  {
    const nb = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const gp = nb.pages[0];
    if (gp.kind !== 'graph') throw new Error('Expected graph page');

    // Deliberately unequal scales: X = 2 cm to 1 unit (20 mm/unit), Y = 1 cm to 5 units (2 mm/unit)
    const unequalConfig = {
      ...gp.config,
      scaleX: { cm: 2, units: 1 },
      scaleY: { cm: 1, units: 5 },
    };

    const refA = anchorToPageMm({ x: 0, y: 0 }, 'graph', unequalConfig);
    const refB = anchorToPageMm({ x: 2, y: 10 }, 'graph', unequalConfig);
    // On paper: dx = +40 mm, dy = -20 mm
    const refDx = refB.xMm - refA.xMm;
    const refDy = refB.yMm - refA.yMm;

    const throughMm = { xMm: refA.xMm + 25, yMm: refA.yMm + 15 };
    const parallelSeg = computeParallelLineSegmentMm(refA, refB, throughMm, 40);
    const perpSeg = computePerpendicularLineSegmentMm(refA, refB, throughMm, 30);

    let parallelOk = false;
    let perpOk = false;
    let rightAngleDetected = false;

    if (parallelSeg && perpSeg) {
      const pDx = parallelSeg[1].xMm - parallelSeg[0].xMm;
      const pDy = parallelSeg[1].yMm - parallelSeg[0].yMm;
      const cross = refDx * pDy - refDy * pDx;
      parallelOk = Math.abs(cross) < 1e-8;

      const nDx = perpSeg[1].xMm - perpSeg[0].xMm;
      const nDy = perpSeg[1].yMm - perpSeg[0].yMm;
      const dot = refDx * nDx + refDy * nDy;
      perpOk = Math.abs(dot) < 1e-8;

      const angleInfo = computeAngleBetweenRaysDegMm(refB, perpSeg[1], throughMm);
      rightAngleDetected =
        angleInfo !== null &&
        approxEqual(angleInfo.angleDeg, 90, 1e-6) &&
        angleInfo.isRightAngle;
    }

    const passed = parallelOk && perpOk && rightAngleDetected;
    cases.push({
      id: 'day6-parallel-perp-unequal-scales',
      name: 'Parallel and perpendicular constructions stay geometrically exact on paper with unequal X/Y scales',
      passed,
      expected: 'Parallel cross=0, perpendicular dot=0, angle=90° on paper mm',
      actual: `parallel=${parallelOk}, perp=${perpOk}, angle90=${rightAngleDetected}`,
    });
  }

  // 26. Day 6: Selection, transforms, ruler snap & single-object erasure with undo
  {
    const initial = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const gp = initial.pages[0];
    if (gp.kind !== 'graph') throw new Error('Expected graph page');

    const rectObj = {
      id: 'shape-rect-1',
      kind: 'shape' as const,
      zIndex: 1,
      createdAt: '2026-12-11T00:00:00.000Z',
      shapeType: 'rectangle' as const,
      anchorSpace: 'paper' as const,
      points: [
        { x: 30, y: 40 },
        { x: 70, y: 70 },
      ],
      strokeColor: '#0072B2',
      fillColor: '#0072B2',
      strokeWidthMm: 0.6,
      dashStyle: 'solid' as const,
      opacity: 0.35,
    };

    const circleObj = {
      id: 'shape-circle-2',
      kind: 'shape' as const,
      zIndex: 2,
      createdAt: '2026-12-11T00:00:00.000Z',
      shapeType: 'circle' as const,
      anchorSpace: 'paper' as const,
      points: [{ x: 130, y: 120 }],
      rx: 15,
      ry: 15,
      strokeColor: '#D55E00',
      strokeWidthMm: 0.6,
      dashStyle: 'dashed' as const,
      opacity: 1,
    };

    // Hit test, marquee rect, lasso, move, resize, rotate
    const hitRect = hitTestObjectMm(rectObj, { xMm: 50, yMm: 55 }, 2, gp.config);
    const missRect = !hitTestObjectMm(rectObj, { xMm: 130, yMm: 120 }, 2, gp.config);
    const rectSelectHit = doesObjectIntersectRectMm(
      circleObj,
      { minX: 110, minY: 100, maxX: 150, maxY: 140 },
      gp.config,
    );
    const lassoSelectHit = doesObjectIntersectLassoMm(
      rectObj,
      [
        { xMm: 20, yMm: 30 },
        { xMm: 80, yMm: 30 },
        { xMm: 80, yMm: 80 },
        { xMm: 20, yMm: 80 },
      ],
      gp.config,
    );

    const moved = translateObjectMm(rectObj, 10, -5, gp.config);
    const movedBounds = getObjectBoundsMm(moved, gp.config);
    const origBounds = getObjectBoundsMm(rectObj, gp.config);
    const resized =
      origBounds !== null
        ? resizeObjectInBoxMm(
            rectObj,
            origBounds,
            {
              ...origBounds,
              maxX: origBounds.minX + origBounds.width * 1.5,
              width: origBounds.width * 1.5,
            },
            gp.config,
          )
        : rectObj;
    const rotated = rotateObjectAroundCenterMm(
      rectObj,
      { xMm: 50, yMm: 55 },
      45,
      gp.config,
    );

    const rulerSnap = snapPointToRulerEdgeMm(
      { xMm: 60, yMm: 91.2 },
      {
        visible: true,
        xMm: 20,
        yMm: 90,
        angleDeg: 0,
        lengthMm: 140,
        widthMm: 20,
      },
      4,
    );

    // Command erase 1 object leaves other untouched, undo restores it
    let history = {
      notebook: initial,
      undoStack: [],
      redoStack: [],
    } as ReturnType<typeof applyCommand>;

    history = applyCommand(
      history,
      createAddPageObjectsCommand(gp.id, 'Add two shapes', [rectObj, circleObj]),
    );
    const addedPage = history.notebook.pages[0];
    history = applyCommand(
      history,
      createDeletePageObjectsCommand(gp.id, 'Erase rectangle', addedPage.objects, [rectObj.id]),
    );

    const afterDeleteObjs = history.notebook.pages[0].objects;
    const onlyCircleLeft =
      afterDeleteObjs.length === 1 && afterDeleteObjs[0].id === circleObj.id;

    history = undoLastCommand(history);
    const afterUndoObjs = history.notebook.pages[0].objects;
    const restoredBothInOrder =
      afterUndoObjs.length === 2 &&
      afterUndoObjs[0].id === rectObj.id &&
      afterUndoObjs[1].id === circleObj.id;

    const transformOk =
      movedBounds !== null &&
      origBounds !== null &&
      approxEqual(movedBounds.cx, origBounds.cx + 10, 1e-3) &&
      approxEqual(movedBounds.cy, origBounds.cy - 5, 1e-3) &&
      resized.kind === 'shape' &&
      rotated.kind === 'shape' &&
      approxEqual(rotated.rotationDeg ?? 0, 45, 1e-6);

    const rulerOk = rulerSnap.snapped && approxEqual(rulerSnap.pointMm.yMm, 90, 1e-6);

    const passed =
      hitRect &&
      missRect &&
      rectSelectHit &&
      lassoSelectHit &&
      transformOk &&
      rulerOk &&
      onlyCircleLeft &&
      restoredBothInOrder;

    cases.push({
      id: 'day6-selection-transforms-erase-undo',
      name: 'Selection (click/rect/lasso), transforms, ruler snap, and single-object erase + undo',
      passed,
      expected: 'All selection/transform/ruler checks pass; deleting 1 keeps other; undo restores both',
      actual: `sel=${hitRect && missRect && rectSelectHit && lassoSelectHit}, xform=${transformOk}, ruler=${rulerOk}, eraseUndo=${onlyCircleLeft && restoredBothInOrder}`,
    });
  }

  // 27. Day 7: Maths rules — log(100)=2, ln(e)=1, sin(30°)=0.5, and radian toggle
  {
    const log100 = evaluateExpressionScalar('log(100)', 'deg');
    const lnE = evaluateExpressionScalar('ln(e)', 'deg');
    const sin30Deg = evaluateExpressionScalar('sin(30)', 'deg');
    const sinPi6Rad = evaluateExpressionScalar('sin(pi/6)', 'rad');

    const passed =
      log100 !== null &&
      approxEqual(log100, 2, 1e-10) &&
      lnE !== null &&
      approxEqual(lnE, 1, 1e-10) &&
      sin30Deg !== null &&
      approxEqual(sin30Deg, 0.5, 1e-10) &&
      sinPi6Rad !== null &&
      approxEqual(sinPi6Rad, 0.5, 1e-10);

    cases.push({
      id: 'day7-log-ln-trig-rules',
      name: 'Maths engine evaluates log(100) = 2, ln(e) = 1, and sin(30°) = 0.5',
      passed,
      expected: 'log(100)=2, ln(e)=1, sin(30°)=0.5, sin(π/6 rad)=0.5',
      actual: `log=${log100}, ln=${lnE}, sin30=${sin30Deg}, sinRad=${sinPi6Rad}`,
    });
  }

  // 28. Day 7: Unicode vs ASCII equivalence, 2x+y=8 implicit linear, x=k vertical, invalid preservation
  {
    const pUnicode = parseEquation('y = x² − 4x + 3', 'deg');
    const pAscii = parseEquation('y=x^2-4x+3', 'deg');
    const sampleXs = [-2, -1, 0, 1, 2, 3, 5];
    const quadMatch =
      pUnicode.ok &&
      pAscii.ok &&
      sampleXs.every((x) => {
        const y1 = pUnicode.evaluateY(x);
        const y2 = pAscii.evaluateY(x);
        return y1 !== null && y2 !== null && approxEqual(y1, y2, 1e-10);
      });

    const pImplicit = parseEquation('2x + y = 8', 'deg');
    const impAt0 = pImplicit.ok ? pImplicit.evaluateY(0) : null;
    const impAt3 = pImplicit.ok ? pImplicit.evaluateY(3) : null;
    const implicitOk =
      pImplicit.ok &&
      pImplicit.kind === 'linear-implicit' &&
      impAt0 !== null &&
      approxEqual(impAt0, 8) &&
      impAt3 !== null &&
      approxEqual(impAt3, 2);

    const pVert = parseEquation('x = 4', 'deg');
    const vertOk = pVert.ok && pVert.kind === 'vertical-x' && approxEqual(pVert.xConstant, 4);

    const pBad = parseEquation('y = 2x +', 'deg');
    const badRejected = !pBad.ok && pBad.error.length > 0;

    // 6/x must split cleanly across x = 0 instead of connecting negative to positive branch
    const pHyperbola = parseEquation('y = 6/x', 'deg');
    const segs = pHyperbola.ok ? sampleEquationSegments(pHyperbola, -4, 5, -7, 6, 480) : [];
    const noBridgeAcrossZero =
      segs.length >= 2 &&
      segs.every(
        (seg) => seg.every((pt) => pt.x < 0) || seg.every((pt) => pt.x > 0),
      );

    const passed = quadMatch && implicitOk && vertOk && badRejected && noBridgeAcrossZero;
    cases.push({
      id: 'day7-equation-forms-and-discontinuity',
      name: 'Equations handle Unicode/ASCII equivalence, 2x + y = 8, x = 4, invalid error & y = 6/x gap at x = 0',
      passed,
      expected: 'Equivalent quadratic curves; implicit linear solved; bad input rejected; 6/x split at x=0',
      actual: `quad=${quadMatch}, implicit=${implicitOk}, vert=${vertOk}, bad=${badRejected}, split6/x=${noBridgeAcrossZero} (${segs.length} segs)`,
    });
  }

  // 29. Day 7: Data table generation, step guards, 2,000-row cap, undefined values & CSV round-trip
  {
    const pLinear = parseEquation('y = 2x + 3', 'deg');
    const gen11 = pLinear.ok
      ? generateTableRowsFromEquation('-5', '5', '1', pLinear.evaluateY, 'eq-1', 't')
      : { ok: false as const, error: 'parse fail' };
    const rows11Ok =
      gen11.ok &&
      gen11.rows.length === 11 &&
      gen11.rows[0].xNum === -5 &&
      gen11.rows[0].yNum === -7 &&
      gen11.rows[10].xNum === 5 &&
      gen11.rows[10].yNum === 13;

    const pRecip = parseEquation('y = 6/x', 'deg');
    const genUndef = pRecip.ok
      ? generateTableRowsFromEquation('-1', '1', '1', pRecip.evaluateY, 'eq-2', 'u')
      : { ok: false as const, error: 'parse fail' };
    const undefOk =
      genUndef.ok &&
      genUndef.rows.length === 3 &&
      genUndef.rows[1].xNum === 0 &&
      genUndef.rows[1].yNum === null &&
      genUndef.rows[1].y === 'undefined';

    const zeroStep = pLinear.ok
      ? generateTableRowsFromEquation('-5', '5', '0', pLinear.evaluateY)
      : { ok: false as const, error: '' };
    const wrongDir = pLinear.ok
      ? generateTableRowsFromEquation('-5', '5', '-1', pLinear.evaluateY)
      : { ok: false as const, error: '' };
    const overLimit = pLinear.ok
      ? generateTableRowsFromEquation('0', '3000', '1', pLinear.evaluateY)
      : { ok: false as const, error: '' };

    const csvText = gen11.ok ? exportTableToCsv(gen11.rows) : '';
    const imported = parseSpreadsheetOrCsvText(csvText);
    const csvOk =
      !imported.error &&
      imported.rows.length === 11 &&
      imported.rows[0].xNum === -5 &&
      imported.rows[0].yNum === -7;

    const passed =
      rows11Ok &&
      undefOk &&
      !zeroStep.ok &&
      !wrongDir.ok &&
      !overLimit.ok &&
      csvOk;

    cases.push({
      id: 'day7-table-gen-limits-and-csv',
      name: 'Table generates y=2x+3 (-5..5, step 1) as 11 rows, flags undefined, enforces step/2,000 limit, and round-trips CSV',
      passed,
      expected: '11 rows (-5,-7)..(5,13); undefined at 0; zero/wrong-dir/2001+ refused; CSV round-trip ok',
      actual: `11rows=${rows11Ok}, undef=${undefOk}, guards=${!zeroStep.ok && !wrongDir.ok && !overLimit.ok}, csv=${csvOk}`,
    });
  }

  // 30. Day 7: Undo/redo for equations & table sync, plus out-of-bounds Scale Lab detection
  {
    const initial = createDefaultNotebook('2026-12-11T00:00:00.000Z');
    const gp = initial.pages[0];
    if (gp.kind !== 'graph') throw new Error('Expected graph page');

    let history = {
      notebook: initial,
      undoStack: [],
      redoStack: [],
    } as ReturnType<typeof applyCommand>;

    history = applyCommand(
      history,
      createAddEquationCommand(gp.id, {
        id: 'eq-day7-1',
        kind: 'equation',
        zIndex: 1,
        createdAt: '2026-12-11T00:00:00.000Z',
        expression: 'y = 2x + 3',
        label: 'L1',
        color: EQUATION_PALETTE[0].color,
        lineStyle: EQUATION_PALETTE[0].lineStyle,
        visible: true,
        angleUnit: 'deg',
        showLegend: true,
      }),
    );

    const pLin = parseEquation('y = 2x + 3', 'deg');
    const gen = pLin.ok
      ? generateTableRowsFromEquation('-5', '5', '1', pLin.evaluateY, 'eq-day7-1', 'tbl')
      : { ok: false as const, error: '' };
    const prevTable = createDefaultDataTableState();
    const nextRows = gen.ok ? gen.rows : [];
    const nextTable = { ...prevTable, rows: nextRows, genEquationId: 'eq-day7-1' };
    const nextPts = buildSyncedTablePlottedPoints(nextRows, [], EQUATION_PALETTE[0].color, 2);

    history = applyCommand(
      history,
      createUpdateDataTableCommand(gp.id, 'Generate table', prevTable, nextTable, {
        prevTablePoints: [],
        nextTablePoints: nextPts,
      }),
    );

    const afterTableGp = history.notebook.pages[0];
    const boundsCheck =
      afterTableGp.kind === 'graph'
        ? checkPointsOutsidePage(
            afterTableGp.config,
            afterTableGp.objects.filter((o) => o.kind === 'point'),
            afterTableGp.dataTable,
          )
        : null;

    // (-5,-7)..(5,13) exceeds default Y (-7..6) -> should flag out-of-bounds
    const oobDetected =
      boundsCheck !== null &&
      boundsCheck.outOfBoundsCount > 0 &&
      boundsCheck.suggestedRange !== null &&
      boundsCheck.suggestedRange.yMax === 13;

    history = undoLastCommand(history);
    const afterUndoTable = history.notebook.pages[0];
    const undoRestoresEmptyTable =
      afterUndoTable.kind === 'graph' &&
      (afterUndoTable.dataTable?.rows.length ?? 0) === 0 &&
      afterUndoTable.objects.filter((o) => o.kind === 'point').length === 0;

    history = redoNextCommand(history);
    const afterRedoTable = history.notebook.pages[0];
    const redoRestoresRows =
      afterRedoTable.kind === 'graph' &&
      afterRedoTable.dataTable?.rows.length === 11 &&
      afterRedoTable.objects.filter((o) => o.kind === 'point').length === 11;

    // Editing a generated row switches it to 'generated-edited' with a distinct circle marker
    const editedTable = {
      ...nextTable,
      rows: nextRows.map((r, i) =>
        i === 0 ? { ...r, y: '-5', yNum: -5, source: 'generated-edited' as const } : r,
      ),
    };
    const editedPts = buildSyncedTablePlottedPoints(editedTable.rows, nextPts, EQUATION_PALETTE[0].color, 2);
    const editedRowFlagged =
      editedTable.rows[0].source === 'generated-edited' && editedPts[0].marker === 'circle';

    const passed = oobDetected && undoRestoresEmptyTable && redoRestoresRows && editedRowFlagged;
    cases.push({
      id: 'day7-table-sync-oob-undo',
      name: 'Table-point sync flags edited rows, detects out-of-bounds for Scale Lab, and supports undo/redo',
      passed,
      expected: 'Out-of-bounds yMax=13 flagged; edited row becomes manual circle; undo/redo restores all 11',
      actual: `oob=${oobDetected}, undo=${undoRestoresEmptyTable}, redo=${redoRestoresRows}, edited=${editedRowFlagged}`,
    });
  }

  // 31. Day 8: Linear, vertical and horizontal line analysis
  {
    const lin = analyseEquation('y = 2x + 3', 'deg');
    const vert = analyseEquation('x = 4', 'deg');
    const horiz = analyseEquation('y = 3', 'deg');

    const linOk =
      lin.kind === 'linear' &&
      approxEqual(lin.m, 2) &&
      approxEqual(lin.yIntercept.y, 3) &&
      lin.xIntercept !== null &&
      approxEqual(lin.xIntercept.x, -1.5);

    const vertOk =
      vert.kind === 'vertical' &&
      vert.gradientType === 'undefined' &&
      approxEqual(vert.xIntercept.x, 4);

    const horizOk =
      horiz.kind === 'linear' &&
      horiz.gradientType === 'zero' &&
      approxEqual(horiz.m, 0) &&
      approxEqual(horiz.yIntercept.y, 3) &&
      horiz.xIntercept === null;

    cases.push({
      id: 'day8-linear-special-lines',
      name: 'Linear analysis computes y=2x+3, x=4 (undefined gradient), and y=3 (zero gradient)',
      passed: linOk && vertOk && horizOk,
      expected: 'y=2x+3: m=2, yInt=3, xInt=-1.5; x=4: undefined; y=3: m=0',
      actual: `lin=${linOk}, vert=${vertOk}, horiz=${horizOk}`,
    });
  }

  // 32. Day 8: Quadratic (real roots vs no real roots) and Cubic analysis
  {
    const qReal = analyseEquation('y = x² - 5x + 6', 'deg');
    const qNone = analyseEquation('y = x² + x + 1', 'deg');
    const cubic = analyseEquation('y = x³ - 2x + 1', 'deg');

    const qRealOk =
      qReal.kind === 'quadratic' &&
      qReal.hasRealRoots &&
      qReal.roots.length === 2 &&
      approxEqual(qReal.roots[0], 2) &&
      approxEqual(qReal.roots[1], 3) &&
      approxEqual(qReal.turningPoint.x, 2.5) &&
      approxEqual(qReal.turningPoint.y, -0.25) &&
      qReal.turningPoint.extremum === 'minimum';

    const qNoneOk =
      qNone.kind === 'quadratic' &&
      !qNone.hasRealRoots &&
      qNone.roots.length === 0 &&
      approxEqual(qNone.turningPoint.x, -0.5) &&
      approxEqual(qNone.turningPoint.y, 0.75);

    const cubicRootsFmt =
      cubic.kind === 'cubic' ? cubic.roots.map((r) => formatExactOrApprox(r).text) : [];
    const cubicStatsFmt =
      cubic.kind === 'cubic'
        ? cubic.stationaryPoints.map((sp) => formatPointText(sp))
        : [];
    const cubicOk =
      cubic.kind === 'cubic' &&
      cubic.roots.length === 3 &&
      cubicRootsFmt[0] === '≈ -1.618' &&
      cubicRootsFmt[1] === '≈ 0.618' &&
      cubicRootsFmt[2] === '1' &&
      cubic.stationaryPoints.length === 2 &&
      cubicStatsFmt[0] === '≈ (-0.816, 2.089)' &&
      cubicStatsFmt[1] === '≈ (0.816, -0.089)' &&
      approxEqual(cubic.inflectionPoint.x, 0) &&
      approxEqual(cubic.inflectionPoint.y, 1);

    cases.push({
      id: 'day8-quadratic-cubic-analysis',
      name: 'Quadratic (with & without real roots) and cubic turning/inflection/root analysis',
      passed: qRealOk && qNoneOk && cubicOk,
      expected: 'x²-5x+6 roots 2,3 TP(2.5,-0.25); x²+x+1 no real roots TP(-0.5,0.75); x³-2x+1 exact/3dp',
      actual: `qReal=${qRealOk}, qNone=${qNoneOk}, cubic=${cubicOk} (${cubicRootsFmt.join(',')})`,
    });
  }

  // 33. Day 8: Gradient tool (pos/neg/zero/undefined) & Tangent/Normal with unequal scales
  {
    const gPos = computeTwoPointGradient({ x: 0, y: 0 }, { x: 2, y: 4 });
    const gNeg = computeTwoPointGradient({ x: 0, y: 4 }, { x: 2, y: 0 });
    const gZero = computeTwoPointGradient({ x: 1, y: 3 }, { x: 5, y: 3 });
    const gUndef = computeTwoPointGradient({ x: 4, y: -2 }, { x: 4, y: 7 });

    const gradOk =
      gPos.kind === 'positive' &&
      gPos.gradient === 2 &&
      gNeg.kind === 'negative' &&
      gNeg.gradient === -2 &&
      gZero.kind === 'zero' &&
      gZero.gradient === 0 &&
      gUndef.kind === 'undefined' &&
      gUndef.gradient === null;

    const eqScale = { cm: 1, units: 1 };
    const halfScale = { cm: 1, units: 2 };
    const tnEqual = computeTangentAndNormal('y = x^2', 'deg', 1, eqScale, eqScale);
    const tnUnequal = computeTangentAndNormal('y = x^2', 'deg', 1, eqScale, halfScale);

    const tnOk =
      tnEqual.ok &&
      approxEqual(tnEqual.tangentSlope ?? NaN, 2) &&
      approxEqual(tnEqual.normalSlope ?? NaN, -0.5) &&
      tnEqual.tangentEquation === 'y = 2x - 1' &&
      tnEqual.normalEquation === 'y = -0.5x + 1.5' &&
      tnEqual.scalesEqual &&
      tnUnequal.ok &&
      !tnUnequal.scalesEqual &&
      tnUnequal.scaleNote.toLowerCase().includes('unequal');

    cases.push({
      id: 'day8-gradient-tangent-normal',
      name: 'Gradient classifies positive/negative/zero/undefined; Tangent & Normal handle unequal scales',
      passed: gradOk && tnOk,
      expected: 'All 4 gradient kinds + tangent y=2x-1, normal y=-0.5x+1.5, unequal scale explanation',
      actual: `grad=${gradOk}, tn=${tnOk}`,
    });
  }

  // 34. Day 9: Simultaneous 2-line & 3-line systems, parallel and coincident cases
  {
    const pairUnique = solveSimultaneousPair('2x + y = 8', 'x + y = 5', 'deg');
    const uniqueOk =
      pairUnique.valid &&
      pairUnique.kind === 'unique' &&
      pairUnique.intersections.length === 1 &&
      approxEqual(pairUnique.intersections[0].x, 3) &&
      approxEqual(pairUnique.intersections[0].y, 2) &&
      pairUnique.methods.graphical.length >= 3 &&
      pairUnique.methods.substitution.length >= 3 &&
      pairUnique.methods.elimination.length >= 3;

    const threeCommon = solveThreeEquationsSystem('2x + y = 8', 'x + y = 5', 'x - y = 1', 'deg');
    const threeCommonOk =
      threeCommon.valid &&
      threeCommon.kind === 'common-point' &&
      threeCommon.commonPoints.length === 1 &&
      approxEqual(threeCommon.commonPoints[0].x, 3) &&
      approxEqual(threeCommon.commonPoints[0].y, 2);

    const threePairwise = solveThreeEquationsSystem('2x + y = 8', 'x + y = 5', 'y = x', 'deg');
    const threePairwiseOk =
      threePairwise.valid &&
      threePairwise.kind === 'pairwise-only' &&
      threePairwise.commonPoints.length === 0 &&
      threePairwise.pairwise.every((p) => p.intersections.length === 1);

    const parallel = solveSimultaneousPair('y = 2x + 1', 'y = 2x - 3', 'deg');
    const coincident = solveSimultaneousPair('x + y = 5', '2x + 2y = 10', 'deg');
    const specialOk =
      parallel.valid &&
      parallel.kind === 'parallel' &&
      parallel.intersections.length === 0 &&
      coincident.valid &&
      coincident.kind === 'coincident';

    cases.push({
      id: 'day9-simultaneous-2-and-3-lines',
      name: 'Simultaneous solver handles 2x+y=8 & x+y=5, 3-line common vs pairwise-only, parallel and coincident',
      passed: uniqueOk && threeCommonOk && threePairwiseOk && specialOk,
      expected: '(3, 2) + 3 methods; 3-line x-y=1 keeps (3,2); y=x pairwise-only; parallel & coincident',
      actual: `unique=${uniqueOk}, 3common=${threeCommonOk}, 3pair=${threePairwiseOk}, special=${specialOk}`,
    });
  }

  // 35. Day 9: Quadratic (discriminant, sum, product, rational factors), X from Y, Y from X & Higher polynomial
  {
    const quad = solveSingleVariableEquation('2x² + 3x - 5 = 0', 'deg');
    const quadOk =
      quad.ok &&
      quad.family === 'quadratic' &&
      quad.roots.length === 2 &&
      approxEqual(quad.roots[0], -2.5) &&
      approxEqual(quad.roots[1], 1) &&
      quad.quadratic !== undefined &&
      approxEqual(quad.quadratic.discriminant, 49) &&
      approxEqual(quad.quadratic.sumOfRoots, -1.5) &&
      approxEqual(quad.quadratic.productOfRoots, -2.5) &&
      quad.quadratic.factorisation === '(2x + 5)(x - 1)';

    const xFromY = solveXFromY('y = x² - 5x + 6', 'deg', 2);
    const xFromYOk =
      xFromY.ok &&
      xFromY.solutions.length === 2 &&
      approxEqual(xFromY.solutions[0], 1) &&
      approxEqual(xFromY.solutions[1], 4);

    const yFromX = solveYFromX('y = x² - 5x + 6', 'deg', 2);
    const yFromXOk = yFromX.ok && yFromX.y !== null && approxEqual(yFromX.y, 0);

    const quartic = solveSingleVariableEquation('x⁴ - 5x² + 4 = 0', 'deg');
    const quarticOk =
      quartic.ok &&
      quartic.family === 'higher-polynomial' &&
      quartic.degree === 4 &&
      quartic.roots.length === 4 &&
      approxEqual(quartic.roots[0], -2) &&
      approxEqual(quartic.roots[1], -1) &&
      approxEqual(quartic.roots[2], 1) &&
      approxEqual(quartic.roots[3], 2);

    const cmp = compareTwoEquations('y = x² - 5x + 6', 'y = 2x - 4', 'deg');
    const cmpOk =
      cmp.simultaneous.valid &&
      cmp.simultaneous.intersections.length === 2 &&
      approxEqual(cmp.simultaneous.intersections[0].x, 2) &&
      approxEqual(cmp.simultaneous.intersections[1].x, 5);

    cases.push({
      id: 'day9-solver-quad-xfromy-poly-compare',
      name: 'Solver handles 2x²+3x-5=0 (Δ=49, factors), y=x²-5x+6 at y=2 (x=1,4), quartic & comparison',
      passed: quadOk && xFromYOk && yFromXOk && quarticOk && cmpOk,
      expected: 'Δ=49, (2x+5)(x-1); x=1,4; y(2)=0; quartic -2,-1,1,2; intersections x=2,5',
      actual: `quad=${quadOk}, xFromY=${xFromYOk}, yFromX=${yFromXOk}, quartic=${quarticOk}, cmp=${cmpOk}`,
    });
  }

  // 36. Day 10: sin(x) degrees/radians, log(x), 2^x, and tan(x) asymptote splitting across 90 deg
  {
    const sinDeg = parseEquation('y = sin(x)', 'deg');
    const sinRad = parseEquation('y = sin(x)', 'rad');
    const logEq = parseEquation('y = log(x)', 'deg');
    const expEq = parseEquation('y = 2^x', 'deg');
    const tanDeg = parseEquation('y = tan(x)', 'deg');

    const trigLogExpOk =
      sinDeg.ok &&
      sinDeg.kind === 'explicit-y' &&
      approxEqual(sinDeg.evaluateY(90) ?? NaN, 1) &&
      sinRad.ok &&
      sinRad.kind === 'explicit-y' &&
      approxEqual(sinRad.evaluateY(Math.PI / 2) ?? NaN, 1) &&
      logEq.ok &&
      logEq.kind === 'explicit-y' &&
      approxEqual(logEq.evaluateY(10) ?? NaN, 1) &&
      logEq.evaluateY(-2) === null &&
      expEq.ok &&
      expEq.kind === 'explicit-y' &&
      approxEqual(expEq.evaluateY(3) ?? NaN, 8);

    let tanNeverJoinsAcrossPoles = false;
    if (tanDeg.ok) {
      const segsWide = sampleEquationSegments(tanDeg, -180, 180, -100, 100, 480);
      const segsFirst = sampleEquationSegments(tanDeg, 0, 180, -10, 10, 360);
      const crossesPole = (segs: typeof segsWide, pole: number) =>
        segs.some((seg) =>
          seg.some((pt, idx) => {
            if (idx === 0) return false;
            const prev = seg[idx - 1];
            return (prev.x - pole) * (pt.x - pole) <= 0;
          }),
        );
      tanNeverJoinsAcrossPoles =
        segsWide.length >= 3 &&
        segsFirst.length >= 2 &&
        !crossesPole(segsWide, 90) &&
        !crossesPole(segsWide, -90) &&
        !crossesPole(segsFirst, 90);
    }

    cases.push({
      id: 'day10-trig-log-exp-tan-asymptotes',
      name: 'sin(90)=1 (deg), log(10)=1, 2^3=8, and tan(x) never joins across 90° asymptote',
      passed: trigLogExpOk && tanNeverJoinsAcrossPoles,
      expected: 'sin(90)=1, log(10)=1, 2^3=8, tan split cleanly without crossing +/-90°',
      actual: `trigLogExp=${trigLogExpOk}, tanSplit=${tanNeverJoinsAcrossPoles}`,
    });
  }

  // 37. Day 10: Circle x² + y² = 25 passes (3,4) and paper aspect matches scale equality
  {
    const circ = parseEquation('x² + y² = 25', 'deg');
    let circOk = false;
    let aspectOk = false;

    if (circ.ok && circ.kind === 'circle') {
      const ysAt3 = circ.evaluateBothY(3);
      const segs = sampleEquationSegments(circ, -10, 10, -10, 10, 240);
      const allOnRadius =
        segs.length === 1 &&
        segs[0].length > 50 &&
        segs[0].every((p) => approxEqual(Math.hypot(p.x - circ.cx, p.y - circ.cy), 5, 1e-4));
      circOk =
        approxEqual(circ.cx, 0) &&
        approxEqual(circ.cy, 0) &&
        approxEqual(circ.r, 5) &&
        ysAt3 !== null &&
        ysAt3.some((y) => approxEqual(y, 4)) &&
        ysAt3.some((y) => approxEqual(y, -4)) &&
        allOnRadius;

      const equalXMm = getMmPerUnit({ cm: 1, units: 1 });
      const equalYMm = getMmPerUnit({ cm: 1, units: 1 });
      const unequalXMm = getMmPerUnit({ cm: 2, units: 1 });
      const unequalYMm = getMmPerUnit({ cm: 1, units: 1 });

      const paperWEqual = 2 * circ.r * equalXMm;
      const paperHEqual = 2 * circ.r * equalYMm;
      const paperWUnequal = 2 * circ.r * unequalXMm;
      const paperHUnequal = 2 * circ.r * unequalYMm;

      aspectOk =
        approxEqual(paperWEqual, 100) &&
        approxEqual(paperHEqual, 100) &&
        approxEqual(paperWUnequal, 200) &&
        approxEqual(paperHUnequal, 100);
    }

    cases.push({
      id: 'day10-circle-equal-scale-geometry',
      name: 'x² + y² = 25 passes through (3, 4) and projects circularly only when X and Y scales match',
      passed: circOk && aspectOk,
      expected: 'r=5 through (3,4); 100x100 mm when equal scales, 200x100 mm when unequal',
      actual: `circOk=${circOk}, aspectOk=${aspectOk}`,
    });
  }

  // 38. Day 10: Piecewise endpoints, parametric curve, and inequality boundary + required/unwanted shading
  {
    const pw = parseEquation('{ x + 2 for x < 0; x^2 for x >= 0 }', 'deg');
    let pwOk = false;
    if (pw.ok && pw.kind === 'piecewise') {
      const geom = sampleEquationGeometry(pw, -5, 5, -5, 10, 300);
      const hasOpen = geom.endpoints.some(
        (ep) => approxEqual(ep.x, 0) && approxEqual(ep.y, 2) && ep.inclusive === false,
      );
      const hasClosed = geom.endpoints.some(
        (ep) => approxEqual(ep.x, 0) && approxEqual(ep.y, 0) && ep.inclusive === true,
      );
      pwOk = geom.segments.length >= 2 && hasOpen && hasClosed && approxEqual(pw.evaluateY(-1) ?? NaN, 1);
    }

    const param = parseEquation('x = 3cos(t), y = 3sin(t), t in [0, 360]', 'deg');
    let paramOk = false;
    if (param.ok && param.kind === 'parametric') {
      const p0 = param.evaluateParametric(0);
      const p90 = param.evaluateParametric(90);
      const p180 = param.evaluateParametric(180);
      paramOk =
        p0 !== null &&
        approxEqual(p0.x, 3) &&
        approxEqual(p0.y, 0) &&
        p90 !== null &&
        approxEqual(p90.x, 0) &&
        approxEqual(p90.y, 3) &&
        p180 !== null &&
        approxEqual(p180.x, -3) &&
        approxEqual(p180.y, 0);
    }

    const ineqStrict = parseEquation('y < 2x + 1', 'deg');
    const ineqInclusive = parseEquation('y >= 2x + 1', 'deg');
    let ineqOk = false;
    if (
      ineqStrict.ok &&
      ineqStrict.kind === 'inequality' &&
      ineqInclusive.ok &&
      ineqInclusive.kind === 'inequality'
    ) {
      const reqStrict = buildInequalityShadingGeometry(ineqStrict, 'required', -5, 5, -5, 5);
      const unwStrict = buildInequalityShadingGeometry(ineqStrict, 'unwanted', -5, 5, -5, 5);
      const reqBelow = reqStrict.polygons[0]?.some((pt) => pt.y < -5);
      const unwAbove = unwStrict.polygons[0]?.some((pt) => pt.y > 5);
      ineqOk =
        ineqStrict.strict === true &&
        ineqInclusive.strict === false &&
        ineqStrict.satisfiesPoint(0, 0) === true &&
        ineqStrict.satisfiesPoint(0, 1) === false &&
        ineqInclusive.satisfiesPoint(0, 1) === true &&
        Boolean(reqBelow) &&
        Boolean(unwAbove);
    }

    cases.push({
      id: 'day10-piecewise-parametric-inequality',
      name: 'Piecewise open/closed circles, parametric circle coords, and inequality strict/solid shading',
      passed: pwOk && paramOk && ineqOk,
      expected: 'Piecewise open/closed at x=0; parametric (3,0)/(0,3); < dashed below vs unwanted above',
      actual: `pw=${pwOk}, param=${paramOk}, ineq=${ineqOk}`,
    });
  }

  // 39. Day 10: Numerical solver over stated interval + explicit exclusion notice
  {
    const dottie = solveEquationInInterval('cos(x) = x', 'rad', 0, 2);
    const sinBounded = solveEquationInInterval('sin(x) = 0.5', 'deg', 0, 100);
    const tanNoPoleRoot = solveEquationInInterval('tan(x) = 1', 'deg', 0, 180);

    const dottieOk =
      dottie.ok &&
      dottie.solutions.length === 1 &&
      approxEqual(dottie.solutions[0], 0.73908513, 1e-4) &&
      dottie.intervalNotice.toLowerCase().includes('outside') &&
      dottie.intervalNotice.toLowerCase().includes('not listed');

    const sinOk =
      sinBounded.ok &&
      sinBounded.solutions.length === 1 &&
      approxEqual(sinBounded.solutions[0], 30, 1e-4);

    const tanOk =
      tanNoPoleRoot.ok &&
      tanNoPoleRoot.solutions.length === 1 &&
      approxEqual(tanNoPoleRoot.solutions[0], 45, 1e-4);

    cases.push({
      id: 'day10-numerical-interval-solver',
      name: 'Numerical interval solver finds cos(x)=x, excludes roots outside interval, avoids tan(90°) pole',
      passed: dottieOk && sinOk && tanOk,
      expected: 'cos(x)=x ≈ 0.7391 with exclusion notice; sin(x)=0.5 on [0,100] -> [30]; tan(x)=1 -> [45]',
      actual: `dottie=${dottieOk} (${dottie.solutions.join(',')}), sin=${sinOk}, tan=${tanOk}`,
    });
  }

  // 40. Day 10: Transformation lab y = a*f(x - h) + k shifts y = x² right 2 to y = (x - 2)²
  {
    const shiftedRes = buildTransformedEquationText('y = x^2', 1, 2, 0, 'deg');
    const parsedShifted = shiftedRes.ok
      ? parseEquation(shiftedRes.transformedEquation, 'deg')
      : null;
    const evalVertex = evaluateTransformedY('y = x^2', 1, 2, 0, 2, 'deg');
    const evalRight = evaluateTransformedY('y = x^2', 1, 2, 0, 4, 'deg');
    const evalBaseAt2 = evaluateTransformedY('y = x^2', 1, 0, 0, 2, 'deg');

    const scaledRes = buildTransformedEquationText('y = sin(x)', -2, 30, 1, 'deg');
    const parsedScaled = scaledRes.ok
      ? parseEquation(scaledRes.transformedEquation, 'deg')
      : null;
    const evalTrig = evaluateTransformedY('y = sin(x)', -2, 30, 1, 120, 'deg');

    const shiftOk =
      shiftedRes.ok &&
      shiftedRes.transformedEquation.replace(/\s+/g, '') === 'y=(x-2)^2' &&
      parsedShifted !== null &&
      parsedShifted.ok &&
      parsedShifted.kind === 'explicit-y' &&
      approxEqual(parsedShifted.evaluateY(2) ?? NaN, 0) &&
      approxEqual(parsedShifted.evaluateY(4) ?? NaN, 4) &&
      approxEqual(evalVertex ?? NaN, 0) &&
      approxEqual(evalRight ?? NaN, 4) &&
      approxEqual(evalBaseAt2 ?? NaN, 4);

    const trigShiftOk =
      scaledRes.ok &&
      parsedScaled !== null &&
      parsedScaled.ok &&
      parsedScaled.kind === 'explicit-y' &&
      approxEqual(parsedScaled.evaluateY(120) ?? NaN, -1) &&
      approxEqual(evalTrig ?? NaN, -1);

    cases.push({
      id: 'day10-transformation-lab',
      name: 'Transformation Lab maps y = x² with h=2 to y = (x - 2)² sitting 2 units right of original',
      passed: shiftOk && trigShiftOk,
      expected: 'y = (x - 2)^2 vertex (2,0) & (4,4); -2*sin(x-30)+1 at 120° = -1',
      actual: `shift=${shiftOk} ("${shiftedRes.ok ? shiftedRes.transformedEquation : shiftedRes.error}"), trigShift=${trigShiftOk} ("${scaledRes.ok ? scaledRes.transformedEquation : scaledRes.error}")`,
    });
  }

  // 41. Day 11: PDF page coordinate transform invariance across zoom and rotation
  {
    const viewBox: [number, number, number, number] = [20, 40, 615, 882]; // 595 x 842 with non-zero origin
    const pdfPt = { x: 215.5, y: 492.25 };
    const rotations = [0, 90, 180, 270] as const;
    const zooms = [0.5, 1.0, 1.75, 2.4];

    let allRoundTripsOk = true;
    for (const rot of rotations) {
      for (const z of zooms) {
        const tf = createPdfPageTransform(viewBox, z, rot);
        const vp = tf.pdfToViewport(pdfPt);
        const back = tf.viewportToPdf(vp);
        if (!approxEqual(back.x, pdfPt.x, 1e-6) || !approxEqual(back.y, pdfPt.y, 1e-6)) {
          allRoundTripsOk = false;
        }
      }
    }

    // Visual basis vectors under 0/90/180/270 must be orthonormal
    const basisOk = rotations.every((r) => {
      const { right, down } = getPdfVisualBasis(r);
      const lenR = Math.hypot(right.dx, right.dy);
      const lenD = Math.hypot(down.dx, down.dy);
      const dot = right.dx * down.dx + right.dy * down.dy;
      return approxEqual(lenR, 1) && approxEqual(lenD, 1) && approxEqual(dot, 0);
    });

    // Page-2 annotation hit test, translate, and lasso intersection
    const sampleStroke = {
      id: 'pdf-test-stroke',
      kind: 'pen' as const,
      pageNumber: 2,
      zIndex: 1,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      points: [
        { x: 100, y: 200 },
        { x: 140, y: 220 },
      ],
      color: '#1F5FBF',
      widthPt: 2.2,
      opacity: 0.98,
    };
    const hitStroke = hitTestPdfAnnotation(sampleStroke, { x: 120, y: 210 }, 6);
    const missStroke = !hitTestPdfAnnotation(sampleStroke, { x: 400, y: 400 }, 6);
    const moved = translatePdfAnnotation(sampleStroke, 25, -15);
    const movedOk =
      moved.kind === 'pen' &&
      approxEqual(moved.points[0].x, 125) &&
      approxEqual(moved.points[0].y, 185);
    const lassoOk = doesPdfAnnotationIntersectLasso(sampleStroke, [
      { x: 90, y: 190 },
      { x: 160, y: 190 },
      { x: 160, y: 240 },
      { x: 90, y: 240 },
    ]);

    cases.push({
      id: 'day11-pdf-coordinate-invariance',
      name: 'PDF page coordinates stay invariant across zoom (0.5x–2.4x), rotations (0°–270°) & MediaBox offsets',
      passed: allRoundTripsOk && basisOk && hitStroke && missStroke && movedOk && lassoOk,
      expected: 'All 16 zoom/rotation round-trips exact; orthonormal visual bases; hit/move/lasso ok',
      actual: `roundTrips=${allRoundTripsOk}, basis=${basisOk}, annotGeom=${hitStroke && missStroke && movedOk && lassoOk}`,
    });
  }

  // 42. Day 11: PDF file guardrails & clear error classification (password, damaged, oversized)
  {
    const emptyRes = checkReferenceFileSize(0);
    const warnRes = checkReferenceFileSize(PDF_WARN_SIZE_BYTES + 1024);
    const rejectRes = checkReferenceFileSize(PDF_MAX_SIZE_BYTES + 1024);

    const validHeader = hasPdfHeaderSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]));
    const invalidHeader = !hasPdfHeaderSignature(new Uint8Array([0x4e, 0x4f, 0x54, 0x50, 0x44, 0x46]));

    const pwReq = classifyPdfError({ name: 'PasswordException', code: 1, message: 'No password given' });
    const pwBad = classifyPdfError({ name: 'PasswordException', code: 2, message: 'Incorrect Password' });
    const dmg = classifyPdfError({ name: 'InvalidPDFException', message: 'Invalid PDF structure' });

    const passed =
      emptyRes.status === 'reject' &&
      warnRes.status === 'warn' &&
      rejectRes.status === 'reject' &&
      rejectRes.error.kind === 'too-large' &&
      validHeader &&
      invalidHeader &&
      pwReq.kind === 'password-required' &&
      pwBad.kind === 'password-incorrect' &&
      dmg.kind === 'damaged';

    cases.push({
      id: 'day11-pdf-errors-and-size-guards',
      name: 'PDF error handler classifies password-protected, damaged, empty and oversized files cleanly',
      passed,
      expected: 'Empty rejected; >25MB warned; >150MB rejected; password & damaged errors classified',
      actual: `size=${emptyRes.status}/${warnRes.status}/${rejectRes.status}, header=${validHeader && invalidHeader}, err=${pwReq.kind}/${pwBad.kind}/${dmg.kind}`,
    });
  }

  // 43. Day 12: Construction animations (Linear, Quadratic, Simultaneous)
  {
    const nb = createDefaultNotebook();
    const graphPage = nb.pages[0];
    if (graphPage.kind !== 'graph') throw new Error('Expected page 0 to be graph');
    const graphConfig = graphPage.config;
    const eqLinear = {
      id: 'd12-eq-lin',
      kind: 'equation' as const,
      zIndex: 1,
      createdAt: '2026-12-13T00:00:00.000Z',
      expression: 'y = 2x + 3',
      label: 'L1',
      color: '#1F5FBF',
      lineStyle: 'solid' as const,
      visible: true,
      angleUnit: 'deg' as const,
      showLegend: true,
    };
    const eqQuad = {
      id: 'd12-eq-quad',
      kind: 'equation' as const,
      zIndex: 2,
      createdAt: '2026-12-13T00:00:00.000Z',
      expression: 'y = x^2 - 4x + 3',
      label: 'Q1',
      color: '#C0392B',
      lineStyle: 'solid' as const,
      visible: true,
      angleUnit: 'deg' as const,
      showLegend: true,
    };
    const eqSim1 = {
      id: 'd12-eq-s1',
      kind: 'equation' as const,
      zIndex: 3,
      createdAt: '2026-12-13T00:00:00.000Z',
      expression: '2x + y = 8',
      label: 'S1',
      color: '#1F5FBF',
      lineStyle: 'solid' as const,
      visible: true,
      angleUnit: 'deg' as const,
      showLegend: true,
    };
    const eqSim2 = {
      id: 'd12-eq-s2',
      kind: 'equation' as const,
      zIndex: 4,
      createdAt: '2026-12-13T00:00:00.000Z',
      expression: 'x + y = 5',
      label: 'S2',
      color: '#15803D',
      lineStyle: 'solid' as const,
      visible: true,
      angleUnit: 'deg' as const,
      showLegend: true,
    };

    const linScene = buildConstructionScene('linear', [eqLinear], graphConfig);
    const quadScene = buildConstructionScene('quadratic', [eqQuad], graphConfig);
    const simScene = buildConstructionScene('simultaneous', [eqSim1, eqSim2], graphConfig);

    const linOk =
      linScene.kind === 'linear' &&
      linScene.steps.length === 5 &&
      getAnimationStepCount('linear') === 5 &&
      approxEqual(linScene.m, 2, 1e-9) &&
      approxEqual(linScene.c, 3, 1e-9) &&
      approxEqual(linScene.yIntercept.y, 3, 1e-9) &&
      linScene.xIntercept !== null &&
      approxEqual(linScene.xIntercept.x, -1.5, 1e-9) &&
      linScene.tableRows.length >= 2 &&
      linScene.segments.length >= 1;

    const quadOk =
      quadScene.kind === 'quadratic' &&
      quadScene.steps.length === 5 &&
      getAnimationStepCount('quadratic') === 5 &&
      approxEqual(quadScene.turningPoint.x, 2, 1e-9) &&
      approxEqual(quadScene.turningPoint.y, -1, 1e-9) &&
      quadScene.turningPoint.extremum === 'minimum' &&
      quadScene.hasRealRoots &&
      quadScene.roots.length === 2 &&
      approxEqual(quadScene.roots[0], 1, 1e-6) &&
      approxEqual(quadScene.roots[1], 3, 1e-6) &&
      approxEqual(quadScene.axisOfSymmetryX, 2, 1e-9);

    const simOk =
      simScene.kind === 'simultaneous' &&
      simScene.steps.length === 5 &&
      getAnimationStepCount('simultaneous') === 5 &&
      simScene.relationKind === 'unique' &&
      simScene.intersections.length === 1 &&
      approxEqual(simScene.intersections[0].x, 3, 1e-6) &&
      approxEqual(simScene.intersections[0].y, 2, 1e-6);

    cases.push({
      id: 'day12-construction-animations',
      name: 'Day 12 construction animations build 5-step scenes for Linear, Quadratic and Simultaneous graphs',
      passed: linOk && quadOk && simOk,
      expected: 'Linear m=2,c=3,x=-1.5; Quad vertex (2,-1), roots [1,3]; Sim (3,2); each 5 steps',
      actual: `lin=${linOk}, quad=${quadOk}, sim=${simOk}`,
    });
  }

  // 44. Day 12: Dynamic demos keep saved config immutable and obey reduced-motion snapping
  {
    const nb = createDefaultNotebook();
    const graphPage = nb.pages[0];
    if (graphPage.kind !== 'graph') throw new Error('Expected page 0 to be graph');
    const baseConfig = graphPage.config;
    const beforeSnapshot = JSON.stringify(baseConfig);

    const axisMotion = computeDynamicDemoSnapshot('axis-movement', 1, 0.5, baseConfig, false);
    const axisReduced = computeDynamicDemoSnapshot('axis-movement', 1, 0.2, baseConfig, true);
    const axisTarget = computeDynamicDemoSnapshot('axis-movement', 1, 1.0, baseConfig, false);

    const scaleMotion = computeDynamicDemoSnapshot('scale-change', 2, 0.5, baseConfig, false);
    const scaleReduced = computeDynamicDemoSnapshot('scale-change', 2, 0.1, baseConfig, true);
    const scaleTarget = computeDynamicDemoSnapshot('scale-change', 2, 1.0, baseConfig, false);

    const gradRun = computeDynamicDemoSnapshot('gradient-triangle', 1, 0.5, baseConfig, false, {
      p1: { x: 0, y: 1 },
      p2: { x: 3, y: 7 },
    });
    const gradDone = computeDynamicDemoSnapshot('gradient-triangle', 3, 1.0, baseConfig, false, {
      p1: { x: 0, y: 1 },
      p2: { x: 3, y: 7 },
    });

    const afterSnapshot = JSON.stringify(baseConfig);
    const immutableOk = beforeSnapshot === afterSnapshot;

    const axisReducedSnapsOk =
      Boolean(axisReduced.configOverride) &&
      Boolean(axisTarget.configOverride) &&
      approxEqual(axisReduced.configOverride!.originMm.x, axisTarget.configOverride!.originMm.x, 1e-9) &&
      approxEqual(axisReduced.configOverride!.originMm.y, axisTarget.configOverride!.originMm.y, 1e-9);

    const scaleReducedSnapsOk =
      Boolean(scaleMotion.configOverride) &&
      Boolean(scaleReduced.configOverride) &&
      Boolean(scaleTarget.configOverride) &&
      approxEqual(scaleReduced.configOverride!.scaleY.units, scaleTarget.configOverride!.scaleY.units, 1e-9);

    const gradientStepsOk =
      Boolean(gradRun.gradientOverride) &&
      approxEqual(gradRun.gradientOverride!.runFraction, 0.5, 1e-9) &&
      approxEqual(gradRun.gradientOverride!.riseFraction, 0, 1e-9) &&
      Boolean(gradDone.gradientOverride?.showResult) &&
      gradDone.gradientOverride!.formulaText.includes('2');

    const axisMidDiffers =
      Boolean(axisMotion.configOverride) &&
      (axisMotion.configOverride!.originMm.x !== baseConfig.originMm.x ||
        axisMotion.configOverride!.originMm.y !== baseConfig.originMm.y);

    cases.push({
      id: 'day12-dynamic-demos-and-immutability',
      name: 'Day 12 dynamic demos never mutate saved GraphPageConfig and snap cleanly under reduced motion',
      passed: immutableOk && axisReducedSnapsOk && scaleReducedSnapsOk && gradientStepsOk && axisMidDiffers,
      expected: 'baseConfig JSON identical before/after; reduced-motion snaps to step target; gradient phases progress',
      actual: `immutable=${immutableOk}, axisSnap=${axisReducedSnapsOk}, scaleSnap=${scaleReducedSnapsOk}, grad=${gradientStepsOk}, mid=${axisMidDiffers}`,
    });
  }

  // 45. Day 12: Zero-leak answer masking, 12-step checklist & 6 formula topics
  {
    const maskedPt = formatPointTextRespectingPrivacy({ x: 3, y: -7 }, true, 'P1');
    const maskedPtNoLabel = formatPointTextRespectingPrivacy({ x: 3, y: -7 }, true);
    const maskedLegend = formatLegendItemRespectingPrivacy(
      { expression: 'y = 2x + 3', label: 'Line A' },
      0,
      true,
    );
    const maskedTrace = formatTraceHudRespectingPrivacy({ x: 2.5, y: 8 }, true);
    const maskedGradSol = formatGradientHudRespectingPrivacy(
      { x: 0, y: 3 },
      { x: 2, y: 7 },
      false,
      true,
    );
    const maskedGradCoordsOnly = formatGradientHudRespectingPrivacy(
      { x: 0, y: 3 },
      { x: 2, y: 7 },
      true,
      false,
    );
    const maskedIntSol = formatInterceptLabelRespectingPrivacy('y-int', { x: 0, y: 3 }, false, true);
    const maskedIntCoords = formatInterceptLabelRespectingPrivacy('y-int', { x: 0, y: 3 }, true, false);
    const maskedQuadSol = formatQuadraticSummarySolution([1, 3], true, true);

    const noLeaks =
      !maskedPt.includes('3') &&
      !maskedPt.includes('-7') &&
      maskedPtNoLabel === 'Hidden' &&
      maskedLegend.masked &&
      !maskedLegend.text.includes('2x') &&
      !maskedLegend.text.includes('3') &&
      !maskedTrace.includes('2.5') &&
      !maskedTrace.includes('8') &&
      !maskedGradSol.includes('2') &&
      !maskedGradSol.includes('7') &&
      !maskedGradCoordsOnly.includes('(0') &&
      !maskedGradCoordsOnly.includes('(2') &&
      maskedIntSol === null &&
      maskedIntCoords === 'y-int' &&
      maskedQuadSol === 'Hidden';

    const checklistOk =
      TEACHING_CHECKLIST_ITEMS.length === 12 &&
      TEACHING_CHECKLIST_ITEMS[0].stepNumber === 1 &&
      TEACHING_CHECKLIST_ITEMS[11].stepNumber === 12;

    const formulasOk =
      FORMULA_REFERENCE_TOPICS.length === 6 &&
      FORMULA_REFERENCE_TOPICS.every((topic) => topic.items.length >= 2);

    cases.push({
      id: 'day12-answer-masking-checklist-formulas',
      name: 'Day 12 answer masking prevents label/legend/HUD leaks, and checklist (12) & formulas (6) are complete',
      passed: noLeaks && checklistOk && formulasOk,
      expected: 'Zero leaked coords/expressions when masked; 12 checklist steps; 6 formula topics',
      actual: `noLeaks=${noLeaks}, checklist=${TEACHING_CHECKLIST_ITEMS.length}, formulas=${FORMULA_REFERENCE_TOPICS.length}`,
    });
  }

  // 46. Day 13: Multi-notebook page management & strict undo isolation
  {
    const nbA = createNewNotebook('Physics Booklet');
    const nbB = createNewNotebook('Calculus Booklet');

    let histA = {
      notebook: nbA,
      undoStack: [],
      redoStack: [],
    } as ReturnType<typeof applyCommand>;

    const extraGraph = createBlankGraphPage(3);
    histA = applyCommand(histA, createAddPageCommand(extraGraph));
    const addedCountOk = histA.notebook.pages.length === 3 && histA.notebook.pages[2].pageNumber === 3;

    histA = applyCommand(histA, createDuplicatePageCommand(histA.notebook.pages[0]));
    const dupCountOk =
      histA.notebook.pages.length === 4 &&
      histA.notebook.pages.every((p, idx) => p.pageNumber === idx + 1);

    const origOrder = histA.notebook.pages.map((p) => p.id);
    const reversedOrder = [...origOrder].reverse();
    histA = applyCommand(histA, createReorderPagesCommand(origOrder, reversedOrder));
    const reorderedOk =
      histA.notebook.pages[0].id === reversedOrder[0] && histA.notebook.pages[0].pageNumber === 1;

    histA = applyCommand(histA, createDeletePageCommand(histA.notebook.pages[0], 0));
    const deletedOk = histA.notebook.pages.length === 3;

    // Cross-notebook command stamped with nbB.id must be rejected when applied to nbA
    const foreignCmd = {
      ...createAddPageCommand(createBlankGraphPage(9)),
      notebookId: nbB.id,
    };
    const afterForeign = applyCommand(histA, foreignCmd);
    const foreignRejected =
      afterForeign.notebook.pages.length === histA.notebook.pages.length &&
      afterForeign.notebook.id === nbA.id;

    // Undo stack stamped with nbB.id must not mutate nbA
    const taintedUndoHist = {
      ...histA,
      undoStack: [foreignCmd],
    };
    const afterTaintedUndo = undoLastCommand(taintedUndoHist);
    const taintedUndoBlocked =
      afterTaintedUndo.notebook.pages.length === histA.notebook.pages.length &&
      afterTaintedUndo.undoStack.length === 0;

    // Valid undo on nbA restores deleted page cleanly
    const afterValidUndo = undoLastCommand(histA);
    const validUndoOk = afterValidUndo.notebook.pages.length === 4;

    cases.push({
      id: 'day13-notebook-isolation-and-pages',
      name: 'Day 13 multi-notebook add/duplicate/reorder/delete & cross-notebook undo isolation',
      passed:
        addedCountOk &&
        dupCountOk &&
        reorderedOk &&
        deletedOk &&
        foreignRejected &&
        taintedUndoBlocked &&
        validUndoOk,
      expected: 'Add/dup/reorder/delete renumber 1..N; foreign notebook commands/undo blocked; valid undo restores',
      actual: `pages=${addedCountOk && dupCountOk && reorderedOk && deletedOk}, isolated=${foreignRejected && taintedUndoBlocked}, undo=${validUndoOk}`,
    });
  }

  // 47. Day 13: Complete project backup export & validated restore round-trip
  {
    const nb1 = createNewNotebook('Algebra Unit 1');
    const nb2 = createNewNotebook('Trig Unit 2');
    const gp1 = nb1.pages[0];
    if (gp1.kind === 'graph') {
      gp1.objects.push({
        id: 'backup-eq-1',
        kind: 'equation',
        zIndex: 1,
        createdAt: '2026-12-13T00:00:00.000Z',
        expression: 'y = 2x + 1',
        label: 'L1',
        color: '#1F5FBF',
        lineStyle: 'solid',
        visible: true,
        angleUnit: 'deg',
        showLegend: true,
      });
    }

    const prefs = {
      ...createDefaultWorkspacePreferences(),
      activeNotebookId: nb2.id,
    };
    const fakePdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 42, 99, 7]);
    const refRecord = {
      schemaVersion: 1,
      id: 'ref-backup-test',
      sourceKind: 'pdf' as const,
      fileName: 'mock-worksheet.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: fakePdfBytes.byteLength,
      pageCount: 2,
      currentPage: 2,
      zoom: 1,
      fitMode: 'fit-page' as const,
      userRotation: 90 as const,
      annotations: [
        {
          id: 'ann-1',
          kind: 'pen' as const,
          pageNumber: 2,
          zIndex: 1,
          createdAt: '2026-12-13T00:00:00.000Z',
          updatedAt: '2026-12-13T00:00:00.000Z',
          points: [
            { x: 10, y: 20 },
            { x: 50, y: 60 },
          ],
          color: '#1F5FBF',
          widthPt: 2,
          opacity: 0.95,
        },
      ],
      updatedAt: '2026-12-13T00:00:00.000Z',
    };

    const jsonText = serializeProjectBackup({
      notebooks: [nb1, nb2],
      activeNotebookId: nb2.id,
      preferences: prefs,
      referenceDoc: refRecord,
      referenceBytes: fakePdfBytes,
    });

    const parsed = parseAndValidateProjectBackup(jsonText);
    const badParsed = parseAndValidateProjectBackup('{"format":"wrong-format"}');

    const roundTripOk =
      parsed.ok &&
      parsed.value.notebooks.length === 2 &&
      parsed.value.activeNotebookId === nb2.id &&
      parsed.value.notebooks[0].title === 'Algebra Unit 1' &&
      parsed.value.notebooks[0].pages[0].objects.length === 1 &&
      parsed.value.reference !== null &&
      parsed.value.reference.record.fileName === 'mock-worksheet.pdf' &&
      parsed.value.reference.record.annotations.length === 1 &&
      parsed.value.reference.bytes.byteLength === fakePdfBytes.byteLength &&
      parsed.value.reference.bytes.every((b, i) => b === fakePdfBytes[i]) &&
      !badParsed.ok;

    cases.push({
      id: 'day13-project-backup-roundtrip',
      name: 'Day 13 complete project backup serialises notebooks, preferences & PDF bytes and restores cleanly',
      passed: roundTripOk,
      expected: '2 notebooks, activeNotebookId, equation object & PDF bytes match 100%; invalid backup rejected',
      actual: parsed.ok
        ? `notebooks=${parsed.value.notebooks.length}, activeMatch=${parsed.value.activeNotebookId === nb2.id}, pdfBytes=${parsed.value.reference?.bytes.byteLength ?? 0}, badRejected=${!badParsed.ok}`
        : `parse error: ${parsed.error}`,
    });
  }

  // 48. Day 13: True-size mm->pt geometry, SVG export & Blank Graph Paper Generator
  {
    const expected20MmPt = 20 * (72 / 25.4);
    const pt20Ok = approxEqual(mmToPdfPoints(20), expected20MmPt, 1e-10) &&
      approxEqual(PDF_POINTS_PER_MM, 72 / 25.4, 1e-12);
    const cornerFlip = paperMmPointToPdfPoint(20, 10, 297);
    const flipOk =
      approxEqual(cornerFlip.x, mmToPdfPoints(20), 1e-9) &&
      approxEqual(cornerFlip.y, mmToPdfPoints(287), 1e-9);

    const a4Opts = createDefaultBlankPaperOptions();
    const a4Page = buildGeneratedBookletPage(a4Opts, 1);

    const a3LandOpts = {
      ...createDefaultBlankPaperOptions(),
      paperPreset: 'A3' as const,
      orientation: 'landscape' as const,
      rulingPreset: 'fine-1mm' as const,
      sheetTitle: 'Test Sheet',
    };
    const a3Dims = resolveBlankPaperDimensionsMm(a3LandOpts);
    const a3Page = buildGeneratedBookletPage(a3LandOpts, 2);

    if (a4Page.kind === 'graph') {
      a4Page.objects.push({
        id: 'svg-eq-1',
        kind: 'equation',
        zIndex: 1,
        createdAt: '2026-12-13T00:00:00.000Z',
        expression: 'y = x^2 - 2',
        label: 'C1',
        color: '#1F5FBF',
        lineStyle: 'solid',
        visible: true,
        angleUnit: 'deg',
        showLegend: true,
      });
    }

    const svgStr = exportPageToSvgString(a4Page, {
      includeBackground: true,
      includeScaleHeader: true,
    });
    const svgOk =
      svgStr.startsWith('<?xml') &&
      svgStr.includes('width="210mm"') &&
      svgStr.includes('height="297mm"') &&
      svgStr.includes('viewBox="0 0 210 297"') &&
      svgStr.includes('<path');

    const blankPaperOk =
      a4Page.kind === 'graph' &&
      a4Page.config.pageWidthMm === A4_WIDTH_MM &&
      a4Page.config.pageHeightMm === A4_HEIGHT_MM &&
      a4Page.config.majorStepMm === 20 &&
      a3Dims.widthMm === 420 &&
      a3Dims.heightMm === 297 &&
      a3Page.kind === 'graph' &&
      a3Page.config.minorStepMm === 1 &&
      a3Page.config.majorStepMm === 10 &&
      (a3Page.config.scaleHeaderText ?? '').includes('Test Sheet');

    cases.push({
      id: 'day13-truesize-svg-and-blankpaper',
      name: 'Day 13 20mm->pt conversion, standalone vector SVG (mm viewBox) & Blank Graph Paper presets',
      passed: pt20Ok && flipOk && svgOk && blankPaperOk,
      expected: '20mm = 56.6929pt; A4 210x297mm SVG; A3 landscape 420x297mm 1mm/10mm rulings',
      actual: `pt20=${pt20Ok && flipOk} (${mmToPdfPoints(20).toFixed(4)}pt), svg=${svgOk}, blankPaper=${blankPaperOk}`,
    });
  }

  // 49. Day 14: 2,000-row data table scale check, synced point bounds & CSV export
  {
    const gen = generateTableRowsFromEquation(
      '-100',
      '99.9',
      '0.1',
      (x) => 2 * x - 1,
      'eq-2k',
      'row2k',
    );
    const rows2k = gen.ok ? gen.rows : [];
    const synced = buildSyncedTablePlottedPoints(rows2k, [], '#0072B2', 1);
    const nb = createDefaultNotebook('2026-12-14T00:00:00.000Z');
    const gp = nb.pages[0];
    if (gp.kind !== 'graph') throw new Error('Expected graph page');
    const outsideReport = checkPointsOutsidePage(gp.config, synced);
    const csv = exportTableToCsv(rows2k);
    const csvLines = csv.trim().split('\n');
    const firstRowOk =
      gen.ok &&
      rows2k.length === 2000 &&
      approxEqual(rows2k[0].yNum ?? NaN, -201, 1e-6);
    const lastRowOk =
      gen.ok &&
      rows2k.length === 2000 &&
      approxEqual(rows2k[1999].xNum ?? NaN, 99.9, 1e-6) &&
      approxEqual(rows2k[1999].yNum ?? NaN, 198.8, 1e-6);
    const passed =
      firstRowOk &&
      lastRowOk &&
      synced.length === 2000 &&
      outsideReport.outOfBoundsCount > 1800 &&
      csvLines.length === 2001;

    cases.push({
      id: 'day14-2000-row-table-performance-csv',
      name: 'Day 14 2,000-row table generation, plotted-point bounds detection & CSV export',
      passed,
      expected: '2,000 rows (-100..99.9 step 0.1), 2,000 synced points, 2,001 CSV lines',
      actual: `rows=${rows2k.length}, synced=${synced.length}, outside=${outsideReport.outOfBoundsCount}, csvLines=${csvLines.length}`,
    });
  }

  // 50. Tool Menus: 6-group catalog completeness, 6-pin limit, last-used persistence & Ctrl+K search
  {
    const visibleGroups = getVisibleDockGroups();
    const builtDockTools = DOCK_TOOL_CATALOG.filter((t) => t.built);
    const groupedToolSum = DOCK_GROUP_ORDER.reduce(
      (sum, g) => sum + getDockToolsByGroup(g).length,
      0,
    );
    const builtTopCommands = TOP_MENU_COMMANDS.filter((c) => c.built);
    const menuCommandSum = TOP_MENU_ORDER.reduce(
      (sum, m) => sum + getTopMenuCommands(m).length,
      0,
    );

    const sampleResolveIds = [
      resolveActiveDockToolId({
        activeTool: 'interact',
        selectionMode: 'lasso',
        penStyle: 'fountain',
        eraserMode: 'stroke',
        shapeType: 'rectangle',
        activeMathsTool: 'parallel',
        tangentShowTangent: true,
        tangentShowNormal: false,
      }),
      resolveActiveDockToolId({
        activeTool: 'pen',
        selectionMode: 'click',
        penStyle: 'ballpoint',
        eraserMode: 'stroke',
        shapeType: 'rectangle',
        activeMathsTool: 'parallel',
        tangentShowTangent: true,
        tangentShowNormal: false,
      }),
      resolveActiveDockToolId({
        activeTool: 'tangent',
        selectionMode: 'click',
        penStyle: 'fountain',
        eraserMode: 'stroke',
        shapeType: 'rectangle',
        activeMathsTool: 'parallel',
        tangentShowTangent: false,
        tangentShowNormal: true,
      }),
    ];
    const resolveOk =
      sampleResolveIds[0] === 'select-lasso' &&
      sampleResolveIds[1] === 'write-ballpoint' &&
      sampleResolveIds[2] === 'graph-normal';

    // Pin limit (max 6, deduplicated, rejects unbuilt/unknown IDs)
    const normalizedPins = normalizePinnedTools([
      'select-lasso',
      'write-fountain',
      'write-fountain',
      'shape-circle',
      'erase-lasso',
      'inst-compass',
      'graph-gradient',
      'graph-tangent', // 7th valid tool -> trimmed at 6
      'nonexistent-tool',
    ]);
    const pinCapOk =
      normalizedPins.length === MAX_PINNED_TOOLS &&
      MAX_PINNED_TOOLS === 6 &&
      !normalizedPins.includes('nonexistent-tool') &&
      !normalizedPins.includes('graph-tangent');

    const normalizedLast = normalizeLastUsedByGroup({
      write: 'write-highlighter',
      erase: 'erase-lasso',
      graph: 'invalid-tool',
    });
    const lastUsedOk =
      normalizedLast.write === 'write-highlighter' &&
      normalizedLast.erase === 'erase-lasso' &&
      normalizedLast.graph === 'graph-point';

    // Survives project backup round-trip
    const nb = createDefaultNotebook('2026-12-14T00:00:00.000Z');
    const prefs = createDefaultWorkspacePreferences();
    prefs.dock.pinnedTools = normalizedPins;
    prefs.dock.lastUsedByGroup = normalizedLast;
    const backupJson = serializeProjectBackup({
      notebooks: [nb],
      activeNotebookId: nb.id,
      preferences: prefs,
      referenceDoc: null,
      referenceBytes: null,
    });
    const restored = parseAndValidateProjectBackup(backupJson);
    const persistOk =
      restored.ok &&
      restored.value.preferences.dock.pinnedTools.length === 6 &&
      restored.value.preferences.dock.pinnedTools[0] === 'select-lasso' &&
      restored.value.preferences.dock.lastUsedByGroup.write === 'write-highlighter';

    const searchProtractor = searchToolAndCommandCatalog('protractor');
    const searchSimultaneous = searchToolAndCommandCatalog('simultaneous');
    const searchOk =
      searchProtractor.some(
        (r) => r.kind === 'dock-tool' && r.entry.id === 'inst-protractor',
      ) &&
      searchSimultaneous.some(
        (r) => r.kind === 'menu-command' && r.entry.id === 'cmd-solver-simultaneous',
      );

    const passed =
      visibleGroups.length === 6 &&
      groupedToolSum === builtDockTools.length &&
      menuCommandSum === builtTopCommands.length &&
      resolveOk &&
      pinCapOk &&
      lastUsedOk &&
      persistOk &&
      searchOk;

    cases.push({
      id: 'tool-menus-grouping-pins-search',
      name: 'Tool grouping covers every built tool & command, enforces 6 pinned favourites, persists last-used & searches cleanly',
      passed,
      expected: `6 groups (${builtDockTools.length} tools), 6 top menus (${builtTopCommands.length} commands), max 6 pins, backup persistence, search`,
      actual: `groups=${visibleGroups.length} (${groupedToolSum}/${builtDockTools.length}), menus=${menuCommandSum}/${builtTopCommands.length}, pins=${normalizedPins.length}, persist=${persistOk}, search=${searchOk}`,
    });
  }

  // 51. Tool Menus: Popover & bottom-sheet positioning at 360px and 1366px across all edges & floating corners
  {
    const viewports = [
      { width: 360, height: 640 },
      { width: 1366, height: 768 },
    ];
    const edgeMargin = 8;

    const fitsStrictlyInside = (
      box: { left: number; top: number; width: number; maxHeight: number },
      vp: { width: number; height: number },
    ) =>
      box.left >= edgeMargin &&
      box.top >= edgeMargin &&
      box.left + box.width <= vp.width - edgeMargin &&
      box.top + box.maxHeight <= vp.height - edgeMargin &&
      box.width >= 160 &&
      box.maxHeight >= 140;

    let allPopoversInside = true;

    for (const vp of viewports) {
      const scenarios: Array<{
        pos: 'left' | 'right' | 'top' | 'bottom' | 'floating';
        anchor: { left: number; top: number; right: number; bottom: number; width: number; height: number };
      }> = [
        { pos: 'left', anchor: { left: 4, top: 140, right: 56, bottom: 184, width: 52, height: 44 } },
        { pos: 'right', anchor: { left: vp.width - 56, top: 140, right: vp.width - 4, bottom: 184, width: 52, height: 44 } },
        { pos: 'top', anchor: { left: Math.round(vp.width / 2) - 24, top: 60, right: Math.round(vp.width / 2) + 24, bottom: 104, width: 48, height: 44 } },
        { pos: 'bottom', anchor: { left: Math.round(vp.width / 2) - 24, top: vp.height - 52, right: Math.round(vp.width / 2) + 24, bottom: vp.height - 8, width: 48, height: 44 } },
        // Floating near all 4 corners
        { pos: 'floating', anchor: { left: 10, top: 68, right: 62, bottom: 112, width: 52, height: 44 } },
        { pos: 'floating', anchor: { left: vp.width - 62, top: 68, right: vp.width - 10, bottom: 112, width: 52, height: 44 } },
        { pos: 'floating', anchor: { left: 10, top: vp.height - 56, right: 62, bottom: vp.height - 12, width: 52, height: 44 } },
        { pos: 'floating', anchor: { left: vp.width - 62, top: vp.height - 56, right: vp.width - 10, bottom: vp.height - 12, width: 52, height: 44 } },
      ];

      for (const sc of scenarios) {
        const box = computeAnchoredMenuRect({
          anchorRect: sc.anchor,
          menuSize: { width: 304, height: 420 },
          viewport: vp,
          dockPosition: sc.pos,
          forcePopover: true,
          edgeMarginPx: edgeMargin,
        });
        if (box.mode !== 'popover' || !fitsStrictlyInside(box, vp)) {
          allPopoversInside = false;
        }
      }
    }

    // Also verify phone breakpoint produces full-width bottom sheet <= 360px
    const phoneSheet = computeAnchoredMenuRect({
      anchorRect: { left: 16, top: 580, right: 64, bottom: 624, width: 48, height: 44 },
      menuSize: { width: 304, height: 400 },
      viewport: { width: 360, height: 640 },
      dockPosition: 'bottom',
      phoneBreakpointPx: 640,
    });
    const phoneSheetOk =
      phoneSheet.mode === 'bottom-sheet' &&
      phoneSheet.width === 360 &&
      phoneSheet.maxHeight <= 640 - edgeMargin * 2;

    cases.push({
      id: 'tool-menus-viewport-positioning',
      name: 'Tool & top menus never clip at 360 px or 1366 px across left, right, top, bottom & all 4 floating corners',
      passed: allPopoversInside && phoneSheetOk,
      expected: 'All 16 edge/corner scenarios stay inside viewport margins; phone (<640px) opens bottom sheet',
      actual: `allInside=${allPopoversInside}, phoneSheet=${phoneSheetOk} (${phoneSheet.mode}, w=${phoneSheet.width}, maxH=${phoneSheet.maxHeight})`,
    });
  }

  // 52. Context Menus: All 9 area menus obey section order, disabled/omission rules, and corner clamping
  {
    const nb = createDefaultNotebook('2026-12-15T00:00:00.000Z');
    const gp = nb.pages[0];
    const rp = nb.pages[1];
    if (!gp || gp.kind !== 'graph' || !rp || rp.kind !== 'ruled') {
      throw new Error('Expected default graph and ruled pages');
    }

    const sampleEq: EquationObject = {
      id: 'eq-ctx-1',
      kind: 'equation',
      zIndex: 1,
      createdAt: '2026-12-15T00:00:00.000Z',
      expression: 'y = 2x + 1',
      label: 'L1',
      color: '#0072B2',
      lineStyle: 'solid',
      visible: true,
      angleUnit: 'deg',
      showLegend: true,
    };
    const samplePt: PlottedPointObject = {
      id: 'pt-ctx-1',
      kind: 'point',
      zIndex: 2,
      createdAt: '2026-12-15T00:00:00.000Z',
      x: 1,
      y: 3,
      label: 'A',
      marker: 'cross',
      color: '#0072B2',
      showCoordinates: true,
    };
    const sampleRect: ShapeObject = {
      id: 'shp-ctx-1',
      kind: 'shape',
      zIndex: 3,
      createdAt: '2026-12-15T00:00:00.000Z',
      shapeType: 'rectangle',
      anchorSpace: 'paper',
      points: [
        { x: 30, y: 40 },
        { x: 60, y: 60 },
      ],
      strokeColor: '#1F5FBF',
      strokeWidthMm: 0.6,
      dashStyle: 'solid',
      opacity: 1,
    };

    const gpWithObjs: GraphPage = { ...gp, objects: [sampleEq, samplePt, sampleRect] };
    const rpWithObj: RuledPage = { ...rp, objects: [sampleRect] };

    const checkSectionOrder = (items: ReturnType<typeof buildContextMenuItems>) => {
      const rank = { clipboard: 0, area: 1, destructive: 2 };
      for (let i = 1; i < items.length; i++) {
        if (rank[items[i].section] < rank[items[i - 1].section]) return false;
      }
      return true;
    };

    const baseCtx = {
      page: gpWithObjs,
      hasObjectClipboard: false,
      hasTableClipboard: false,
      hideCoordinates: false,
      hideSolutions: false,
      analysisVisibleForEquationId: null,
      pointHasProjection: false,
      dataTableRowHasContent: true,
      referenceCanRotate: true,
      dockPosition: 'left' as const,
      panelIsMaximised: false,
      panelCanHide: true,
    };

    const graphEmptyItems = buildContextMenuItems(
      { area: 'graph-empty', pageId: gp.id, pageMm: { xMm: 20, yMm: 20 }, graphPt: { x: 0, y: 0 } },
      baseCtx,
    );
    const pointItems = buildContextMenuItems(
      { area: 'plotted-point', pageId: gp.id, pointId: samplePt.id, pageMm: { xMm: 100, yMm: 100 } },
      baseCtx,
    );
    const curveItems = buildContextMenuItems(
      { area: 'graph-curve', pageId: gp.id, equationId: sampleEq.id, graphX: 1, graphY: 3, pageMm: { xMm: 100, yMm: 100 } },
      baseCtx,
    );
    const drawnGraphItems = buildContextMenuItems(
      { area: 'drawn-object', pageId: gp.id, pageKind: 'graph', objectIds: [sampleRect.id], pageMm: { xMm: 45, yMm: 50 } },
      baseCtx,
    );
    const drawnRuledItems = buildContextMenuItems(
      { area: 'drawn-object', pageId: rp.id, pageKind: 'ruled', objectIds: [sampleRect.id], pageMm: { xMm: 45, yMm: 50 } },
      { ...baseCtx, page: rpWithObj },
    );
    const ruledEmptyItems = buildContextMenuItems(
      { area: 'ruled-empty', pageId: rp.id, pageMm: { xMm: 50, yMm: 80 } },
      { ...baseCtx, page: rpWithObj },
    );
    const tableItems = buildContextMenuItems(
      { area: 'data-table', pageId: gp.id, rowId: 'r-1', rowIndex: 0 },
      baseCtx,
    );
    const refItems = buildContextMenuItems(
      { area: 'reference', pageNumber: 1, pdfPoint: { x: 100, y: 100 }, selectedText: '' },
      baseCtx,
    );
    const thumbItems = buildContextMenuItems(
      { area: 'page-thumbnail', pageId: gp.id, pageIndex: 0, pageCount: 2, pageKind: 'graph', pageTitle: 'Page 1' },
      baseCtx,
    );
    const panelItems = buildContextMenuItems(
      { area: 'panel-header', panelId: 'graph', panelTitle: 'Graph page' },
      baseCtx,
    );
    const dockItems = buildContextMenuItems({ area: 'tool-dock' }, baseCtx);

    const allOrdered = [
      graphEmptyItems,
      pointItems,
      curveItems,
      drawnGraphItems,
      drawnRuledItems,
      ruledEmptyItems,
      tableItems,
      refItems,
      thumbItems,
      panelItems,
      dockItems,
    ].every(checkSectionOrder);

    // Disabled rules: paste disabled when empty, copy selected text disabled when selection empty
    const pasteEmptyDisabled = graphEmptyItems.some(
      (i) => i.kind === 'action' && i.id === 'paste-here' && i.disabled === true,
    );
    const refCopyDisabled = refItems.some(
      (i) => i.kind === 'action' && i.id === 'ref-copy-text' && i.disabled === true,
    );

    // Omission rules: Anchor to Paper/Graph present on Graph page, omitted on Ruled page
    const graphHasAnchor = drawnGraphItems.some((i) => i.id === 'toggle-anchor-space');
    const ruledOmitsAnchor = !drawnRuledItems.some((i) => i.id === 'toggle-anchor-space');
    const moveUpDisabledOnFirst = thumbItems.some(
      (i) => i.kind === 'action' && i.id === 'thumb-move-up' && i.disabled === true,
    );

    // Viewport clamping across all 4 corners at 360px, 1366px, and 3440px
    let allCornersInside = true;
    const vps = [
      { w: 360, h: 640 },
      { w: 1366, h: 768 },
      { w: 3440, h: 1440 },
    ];
    for (const vp of vps) {
      const anchors = [
        { x: 2, y: 2 },
        { x: vp.w - 2, y: 2 },
        { x: 2, y: vp.h - 2 },
        { x: vp.w - 2, y: vp.h - 2 },
      ];
      for (const a of anchors) {
        const box = computeContextMenuPosition({
          anchorX: a.x,
          anchorY: a.y,
          menuWidth: 268,
          menuHeight: 360,
          viewportWidth: vp.w,
          viewportHeight: vp.h,
        });
        if (
          box.left < 8 ||
          box.top < 8 ||
          box.left + box.width > vp.w - 8 ||
          box.top + Math.min(360, box.maxHeight) > vp.h - 8
        ) {
          allCornersInside = false;
        }
      }
    }

    const passed =
      allOrdered &&
      pasteEmptyDisabled &&
      refCopyDisabled &&
      graphHasAnchor &&
      ruledOmitsAnchor &&
      moveUpDisabledOnFirst &&
      allCornersInside;

    cases.push({
      id: 'context-menus-areas-order-clamping',
      name: 'All 9 context menus obey Clipboard -> Area -> Destructive order, grey/omit rules, and stay inside all 4 screen corners',
      passed,
      expected: 'All 11 variants ordered; disabled/omission rules pass; 12 corner positions fit inside margins',
      actual: `ordered=${allOrdered}, pasteDisabled=${pasteEmptyDisabled}, refCopyDisabled=${refCopyDisabled}, anchorGraph=${graphHasAnchor}, anchorOmitRuled=${ruledOmitsAnchor}, corners=${allCornersInside}`,
    });
  }

  // 53. Context Menus: Target resolution, selection preservation, undoable Clear/Rename/Cut/Lock & ImageObject geometry
  {
    const nb = createDefaultNotebook('2026-12-15T00:00:00.000Z');
    const gp = nb.pages[0];
    const rp = nb.pages[1];
    if (!gp || gp.kind !== 'graph' || !rp || rp.kind !== 'ruled') {
      throw new Error('Expected graph and ruled pages');
    }

    const ptMm = graphToMm(
      { x: 1, y: 3 },
      {
        originXmm: gp.config.originMm.x,
        originYmm: gp.config.originMm.y,
        scaleX: gp.config.scaleX,
        scaleY: gp.config.scaleY,
      },
    );
    const ptPageMm = gridMmToPageMm(ptMm, gp.config.gridOffsetXmm, gp.config.gridOffsetYmm);

    const eqObj: EquationObject = {
      id: 'eq-hit-1',
      kind: 'equation',
      zIndex: 1,
      createdAt: '2026-12-15T00:00:00.000Z',
      expression: 'y = 2x + 1',
      label: '',
      color: '#0072B2',
      lineStyle: 'solid',
      visible: true,
      angleUnit: 'deg',
      showLegend: true,
    };
    const ptObj: PlottedPointObject = {
      id: 'pt-hit-1',
      kind: 'point',
      zIndex: 2,
      createdAt: '2026-12-15T00:00:00.000Z',
      x: 1,
      y: 3,
      label: 'P',
      marker: 'cross',
      color: '#0072B2',
      showCoordinates: true,
    };
    const strokeA = {
      id: 'stk-grp-a',
      groupId: 'grp-1',
      kind: 'stroke' as const,
      zIndex: 3,
      createdAt: '2026-12-15T00:00:00.000Z',
      tool: 'pen' as const,
      penStyle: 'fountain' as const,
      color: '#1B2A4A',
      opacity: 1,
      widthMm: 0.6,
      locked: true,
      points: [
        { xMm: 20, yMm: 20, pressure: 0.5 },
        { xMm: 35, yMm: 20, pressure: 0.5 },
      ],
    };
    const strokeB = {
      id: 'stk-grp-b',
      groupId: 'grp-1',
      kind: 'stroke' as const,
      zIndex: 4,
      createdAt: '2026-12-15T00:00:00.000Z',
      tool: 'pen' as const,
      penStyle: 'fountain' as const,
      color: '#1B2A4A',
      opacity: 1,
      widthMm: 0.6,
      points: [
        { xMm: 20, yMm: 30, pressure: 0.5 },
        { xMm: 35, yMm: 30, pressure: 0.5 },
      ],
    };
    const imgObj: ImageObject = {
      id: 'img-1',
      kind: 'image',
      zIndex: 5,
      createdAt: '2026-12-15T00:00:00.000Z',
      anchorSpace: 'paper',
      x: 50,
      y: 70,
      widthMm: 40,
      heightMm: 25,
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      mimeType: 'image/png',
      naturalWidth: 40,
      naturalHeight: 25,
      opacity: 1,
    };

    const testGp: GraphPage = { ...gp, objects: [eqObj, ptObj, strokeA, strokeB, imgObj] };

    // Right-click unselected grouped stroke -> selects whole group [stk-grp-a, stk-grp-b]
    const hitGroupRes = resolvePageContextTarget({
      page: testGp,
      pageMm: { xMm: 25, yMm: 20 },
      selectedObjectIds: [],
      toleranceMm: 3.5,
    });
    const groupAutoSelected =
      hitGroupRes.target.area === 'drawn-object' &&
      hitGroupRes.nextSelectedObjectIds?.length === 2 &&
      hitGroupRes.nextSelectedObjectIds.includes(strokeA.id) &&
      hitGroupRes.nextSelectedObjectIds.includes(strokeB.id);

    // Right-click inside existing multi-selection [stk-grp-a, img-1] -> preserves whole selection
    const preserveRes = resolvePageContextTarget({
      page: testGp,
      pageMm: { xMm: 60, yMm: 80 },
      selectedObjectIds: [strokeA.id, imgObj.id],
      toleranceMm: 3.5,
    });
    const preservesSelection =
      preserveRes.target.area === 'drawn-object' &&
      preserveRes.nextSelectedObjectIds === undefined &&
      preserveRes.target.objectIds.length === 2;

    // Hit point vs curve (line at (0,1) -> offset at x=0, y=1)
    const hitPtRes = resolvePageContextTarget({
      page: testGp,
      pageMm: ptPageMm,
      selectedObjectIds: [],
      toleranceMm: 3.5,
    });
    const zeroMm = gridMmToPageMm(
      graphToMm(
        { x: 0, y: 1 },
        {
          originXmm: gp.config.originMm.x,
          originYmm: gp.config.originMm.y,
          scaleX: gp.config.scaleX,
          scaleY: gp.config.scaleY,
        },
      ),
      gp.config.gridOffsetXmm,
      gp.config.gridOffsetYmm,
    );
    const curveHit = hitTestEquationCurveMm(testGp, zeroMm, 3.5);
    const hitPointAndCurveOk =
      hitPtRes.target.area === 'plotted-point' && curveHit?.equation.id === eqObj.id;

    // Locked stroke cannot be erased
    const lockedErase = applyEraserToStrokesMm(
      [strokeA, strokeB],
      [{ xMm: 25, yMm: 20 }],
      'stroke',
      4,
      () => 'unused',
    );
    const lockProtectsStroke = lockedErase.nextStrokes.some((s) => s.id === strokeA.id);

    // ImageObject geometry + SVG export
    const imgMoved = translateObjectMm(imgObj, 10, -5, gp.config);
    const imgBounds = getObjectBoundsMm(imgMoved, gp.config);
    const imgHit = hitTestObjectMm(imgObj, { xMm: 70, yMm: 82 }, 2, gp.config);
    const svgWithImg = exportPageToSvgString({ ...testGp, objects: [imgObj] }, {
      palette: resolveThemePalette(createDefaultAppearance()),
    });
    const imgOk =
      imgHit &&
      imgBounds !== null &&
      approxEqual(imgBounds.minX, 60, 1e-4) &&
      approxEqual(imgBounds.minY, 65, 1e-4) &&
      svgWithImg.includes('<image');

    // Clear page & Rename page commands undo/redo
    let hist = {
      notebook: {
        ...nb,
        pages: [
          testGp,
          { ...rp, objects: [strokeB] },
        ],
      },
      undoStack: [],
      redoStack: [],
    } as ReturnType<typeof applyCommand>;

    hist = applyCommand(hist, createClearPageCommand(rp.id, [strokeB], undefined, 'Clear page'));
    const clearedOk = hist.notebook.pages[1].objects.length === 0;
    hist = undoLastCommand(hist);
    const undoClearOk = hist.notebook.pages[1].objects.length === 1;

    hist = applyCommand(hist, createRenamePageCommand(gp.id, '', 'Quadratic Investigation'));
    const gpRenamed = hist.notebook.pages[0];
    const renameOk = gpRenamed.kind === 'graph' && gpRenamed.config.customTitle === 'Quadratic Investigation';
    hist = undoLastCommand(hist);
    const gpUnrenamed = hist.notebook.pages[0];
    const undoRenameOk = gpUnrenamed.kind === 'graph' && (gpUnrenamed.config.customTitle ?? '') === '';

    const passed =
      groupAutoSelected &&
      preservesSelection &&
      hitPointAndCurveOk &&
      lockProtectsStroke &&
      imgOk &&
      clearedOk &&
      undoClearOk &&
      renameOk &&
      undoRenameOk;

    cases.push({
      id: 'context-menus-resolution-undo-lock-image',
      name: 'Right-click target resolution selects groups/preserves multi-selection, Lock blocks erase, ImageObject & Clear/Rename undo cleanly',
      passed,
      expected: 'Group select & multi-select preserve; point/curve hit; lock skips erase; ImageObject + Clear/Rename undo ok',
      actual: `grp=${groupAutoSelected}, keepSel=${preservesSelection}, hitPtCurve=${hitPointAndCurveOk}, lock=${lockProtectsStroke}, img=${imgOk}, clearUndo=${clearedOk && undoClearOk}, renameUndo=${renameOk && undoRenameOk}`,
    });
  }

  // New Views: Writing & Reference view tool filtering, panel prefs, quick strip, ink opacity, page insert/delete undo, 400% zoom round-trip
  {
    const writingGroups = getVisibleDockGroupsForView('writing');
    const refGroups = getVisibleDockGroupsForView('reference');
    const writingGraphTools = getDockToolsByGroupForView('graph', 'writing');
    const refGraphTools = getDockToolsByGroupForView('graph', 'reference');
    const writingInstruments = getDockToolsByGroupForView('instruments', 'writing').map((t) => t.id);
    const refInstruments = getDockToolsByGroupForView('instruments', 'reference');

    const toolFilterOk =
      !writingGroups.some((g) => g.id === 'graph') &&
      !refGroups.some((g) => g.id === 'graph') &&
      !refGroups.some((g) => g.id === 'instruments') &&
      writingGraphTools.length === 0 &&
      refGraphTools.length === 0 &&
      refInstruments.length === 0 &&
      writingInstruments.every((id) => id === 'inst-ruler' || id === 'inst-cm-ruler') &&
      writingInstruments.length === 2;

    const mappedWriting = resolveActiveWorkspaceView({
      viewMode: 'writing-only',
      splitSizes: { graph: 50, writing: 50 },
      hiddenPanels: { graph: false, writing: false },
      mobileActiveTab: 'writing',
    });
    const clampedPrefs = getViewPanelPrefs(
      {
        viewMode: 'split',
        activeView: 'reference',
        splitSizes: { graph: 50, writing: 50 },
        hiddenPanels: { graph: false, writing: false },
        mobileActiveTab: 'reference',
        panelPrefsByView: {
          reference: {
            dockCollapsed: false,
            optionsBarCollapsed: false,
            sidePanelOpen: true,
            sidePanelWidthPx: 999,
            activeTab: 'notes',
          },
        },
      },
      'reference',
    );
    const prefsOk =
      mappedWriting === 'writing' &&
      clampedPrefs.sidePanelWidthPx === 440 &&
      clampedPrefs.activeTab === 'notes';

    const expectedQuickOrder = [
      'select',
      'hand',
      'pen',
      'highlighter',
      'eraser',
      'text',
      'undo',
      'redo',
      'zoom-in',
      'zoom-out',
      'fit',
      'fit-width',
    ];
    const quickStripOk =
      QUICK_TOOLS_STRIP.length === 12 &&
      QUICK_TOOLS_STRIP.every((item, idx) => item.id === expectedQuickOrder[idx]);

    const refMenuItems = buildContextMenuItems(
      {
        area: 'reference',
        pageNumber: 1,
        pdfPoint: { x: 100, y: 120 },
        selectedText: '',
      },
      {
        hasObjectClipboard: false,
        hasTableClipboard: false,
        hideCoordinates: false,
        hideSolutions: false,
        analysisVisibleForEquationId: null,
        pointHasProjection: false,
        dataTableRowHasContent: false,
        referenceCanRotate: true,
        dockPosition: 'left',
        panelIsMaximised: false,
        panelCanHide: true,
      },
    );
    const refMenuHasToggle = refMenuItems.some((item) => item.id === 'ref-toggle-panels');

    const opacityOk =
      approxEqual(clampInkOpacity(0.02), 0.15, 1e-6) &&
      approxEqual(clampInkOpacity(1.8), 1, 1e-6) &&
      approxEqual(clampInkOpacity(Number.NaN), 1, 1e-6) &&
      approxEqual(clampInkOpacity(0.65), 0.65, 1e-6);

    // Insert-after page command + delete + undo restore preserves IDs & order
    const nb = createDefaultNotebook('2026-12-20T00:00:00.000Z');
    const newPage = createBlankGraphPage(nb.pages.length + 1);
    let hist = {
      notebook: nb,
      undoStack: [],
      redoStack: [],
    } as ReturnType<typeof applyCommand>;
    const originalIds = nb.pages.map((p) => p.id);
    hist = applyCommand(hist, createAddPageCommand(newPage, 1));
    const insertedAt1 = hist.notebook.pages[1]?.id === newPage.id;
    hist = applyCommand(hist, createDeletePageCommand(newPage, 1));
    const deletedBack = hist.notebook.pages.length === originalIds.length;
    hist = undoLastCommand(hist);
    const undoRestored =
      hist.notebook.pages.length === originalIds.length + 1 &&
      hist.notebook.pages[1]?.id === newPage.id;

    // Coordinate round-trip at 400% zoom with non-zero pan & custom viewport density
    const view400 = {
      panX: -183.4,
      panY: 92.75,
      zoom: 4.0,
      pxPerMm: DEFAULT_PX_PER_MM * 1.12,
    };
    const testPtMm = { xMm: 137.45, yMm: 214.8 };
    const screenPt = mmToScreen(testPtMm, view400);
    const roundTripMm = screenToMm(screenPt, view400);
    const zoom400ErrMm = Math.hypot(
      roundTripMm.xMm - testPtMm.xMm,
      roundTripMm.yMm - testPtMm.yMm,
    );
    const zoom400Ok = zoom400ErrMm < 0.001;

    const passed =
      toolFilterOk &&
      prefsOk &&
      quickStripOk &&
      refMenuHasToggle &&
      opacityOk &&
      insertedAt1 &&
      deletedBack &&
      undoRestored &&
      zoom400Ok;

    cases.push({
      id: 'new-views-writing-reference-and-400pct',
      name: 'Writing/Reference tool filtering, panel prefs, quick strip, ink opacity, insert/delete/undo page & 400% zoom round-trip',
      passed,
      expected: 'No graph tools in Writing/Reference; prefs clamped; 11 quick tools + ref toggle; opacity clamped; page undo ok; 400% err < 0.001 mm',
      actual: `filter=${toolFilterOk}, prefs=${prefsOk}, strip=${quickStripOk}, refToggle=${refMenuHasToggle}, opacity=${opacityOk}, pageUndo=${insertedAt1 && deletedBack && undoRestored}, err400=${zoom400ErrMm.toExponential(2)}mm`,
    });
  }

  // Stability fix: damaged saved layout recovers to safe default layout, never blank
  {
    const damagedCases: unknown[] = [
      null,
      undefined,
      'corrupt-string',
      42,
      ['bad-array'],
      {
        viewMode: 'bogus-mode',
        activeView: 'invalid-view',
        splitSizes: { graph: Number.NaN, writing: 0 },
        hiddenPanels: { graph: true, writing: true },
        mobileActiveTab: 'missing-tab',
        referenceOpen: 'yes',
        referenceLayout: 'invalid-ref',
        referenceBookletFocus: 'neither',
        referenceSplitPct: Number.POSITIVE_INFINITY,
        panelPrefsByView: {
          writing: { sidePanelOpen: 'maybe', activeTab: 123, sidePanelWidthPx: -999 },
        },
      },
      {
        // Legacy pre-versioned layout with valid split values should migrate cleanly to v2
        viewMode: 'split',
        splitSizes: { graph: 62, writing: 38 },
        hiddenPanels: { graph: false, writing: false },
      },
    ];

    const allValid = damagedCases.every((raw) => {
      const { layout: safe } = sanitizeWorkspaceLayout(raw);
      const sum = safe.splitSizes.graph + safe.splitSizes.writing;
      const neverBothHidden = !(safe.hiddenPanels.graph && safe.hiddenPanels.writing);
      const finiteSplits =
        Number.isFinite(safe.splitSizes.graph) &&
        Number.isFinite(safe.splitSizes.writing) &&
        Math.abs(sum - 100) < 0.5;
      const refPct = safe.referenceSplitPct ?? 45;
      const finiteRefPct = Number.isFinite(refPct) && refPct >= 20 && refPct <= 80;
      return (
        safe.layoutVersion === LAYOUT_SCHEMA_VERSION &&
        neverBothHidden &&
        finiteSplits &&
        finiteRefPct
      );
    });

    const migratedLegacy = sanitizeWorkspaceLayout(damagedCases[6]);
    const legacyMigratedOk =
      migratedLegacy.migrated &&
      migratedLegacy.layout.layoutVersion === LAYOUT_SCHEMA_VERSION &&
      Math.abs(migratedLegacy.layout.splitSizes.graph - 62) < 0.5;

    cases.push({
      id: 'stability-damaged-layout-recovery',
      name: 'Damaged or legacy saved layouts migrate to v2 and recover safely without blank screen',
      passed: allValid && legacyMigratedOk,
      expected: 'All damaged payloads recover to finite layout v2 with sum=100 and never both hidden; legacy 62/38 migrates',
      actual: `allValid=${allValid}, legacyMigrated=${legacyMigratedOk} (v${migratedLegacy.layout.layoutVersion}, ${migratedLegacy.layout.splitSizes.graph}/${migratedLegacy.layout.splitSizes.writing})`,
    });
  }

  // Stability fix: finite zoom/pan/size guards and guaranteed graph + ruled pages
  {
    const badView = sanitizeViewTransform(
      { zoom: Number.NaN, panX: Number.POSITIVE_INFINITY, panY: Number.NEGATIVE_INFINITY, pxPerMm: 0 },
      DEFAULT_PX_PER_MM,
    );
    const zeroZoom = sanitizeViewTransform({ zoom: -5, panX: 10, panY: 20, pxPerMm: -3 }, DEFAULT_PX_PER_MM);
    const badSizeZero = sanitizePanelSize(0, 500);
    const badSizeNaN = sanitizePanelSize(Number.NaN, 300);
    const goodSize = sanitizePanelSize(640.4, 480.6);

    const viewOk =
      Number.isFinite(badView.zoom) &&
      badView.zoom > 0 &&
      Number.isFinite(badView.panX) &&
      Number.isFinite(badView.panY) &&
      Number.isFinite(badView.pxPerMm) &&
      badView.pxPerMm > 0 &&
      zeroZoom.zoom >= 0.25 &&
      zeroZoom.pxPerMm >= 1 &&
      badSizeZero === null &&
      badSizeNaN === null &&
      goodSize !== null &&
      Math.abs(goodSize.width - 640.4) < 0.01 &&
      Math.abs(goodSize.height - 480.6) < 0.01;

    const baseNb = createDefaultNotebook();
    const graphOnlyNb = { ...baseNb, pages: baseNb.pages.filter((p) => p.kind === 'graph') };
    const ruledOnlyNb = { ...baseNb, pages: baseNb.pages.filter((p) => p.kind === 'ruled') };
    const emptyNb = { ...baseNb, pages: [] };

    const repGraph = ensureNotebookHasGraphAndRuledPages(graphOnlyNb);
    const repRuled = ensureNotebookHasGraphAndRuledPages(ruledOnlyNb);
    const repEmpty = ensureNotebookHasGraphAndRuledPages(emptyNb);

    const hasBoth = (nb: typeof baseNb) =>
      nb.pages.some((p) => p.kind === 'graph') && nb.pages.some((p) => p.kind === 'ruled');
    const pagesOk =
      repGraph.pages.length > graphOnlyNb.pages.length &&
      hasBoth(repGraph) &&
      repRuled.pages.length > ruledOnlyNb.pages.length &&
      hasBoth(repRuled) &&
      repEmpty.pages.length >= 2 &&
      hasBoth(repEmpty);

    cases.push({
      id: 'stability-finite-math-and-guaranteed-pages',
      name: 'Zoom/pan/size guards clamp NaN/0/Infinity and missing graph or ruled pages auto-repair',
      passed: viewOk && pagesOk,
      expected: 'All views finite & positive; 0/NaN sizes rejected; missing graph/ruled pages created automatically',
      actual: `viewOk=${viewOk}, pagesOk=${pagesOk}`,
    });
  }

  // Stability fix: ErrorBoundary log cap (20 entries) + chunk-load error detector
  {
    const prev = getErrorLog();
    clearErrorLog();
    for (let i = 0; i < 25; i += 1) {
      recordAppError({
        source: `TestPanel-${i}`,
        kind: 'render',
        message: `Synthetic error ${i}`,
        activeView: 'split',
      });
    }
    const after = getErrorLog();
    const cappedOk =
      after.length === 20 &&
      after[0]?.source === 'TestPanel-24' &&
      after[0]?.activeView === 'split' &&
      after[19]?.source === 'TestPanel-5';

    const chunkDetectOk =
      isChunkLoadErrorMessage('Failed to fetch dynamically imported module: /assets/app-123.js') &&
      isChunkLoadErrorMessage('Loading chunk 7 failed') &&
      !isChunkLoadErrorMessage('Cannot read properties of undefined');

    // Restore prior log state so running self-test never wipes real diagnostics
    clearErrorLog();
    for (const item of [...prev].reverse()) {
      recordAppError({
        source: item.source,
        kind: item.kind,
        message: item.message,
        activeView: item.activeView,
        stack: item.stack,
      });
    }

    cases.push({
      id: 'stability-error-log-and-chunk-detection',
      name: 'Error log captures panel & view, keeps last 20 entries, and detects stale chunk-load errors',
      passed: cappedOk && chunkDetectOk,
      expected: 'Log capped at 20 newest-first with panel+view; chunk-load detector matches module errors only',
      actual: `cappedOk=${cappedOk} (len=${after.length}, head=${after[0]?.source}), chunkDetectOk=${chunkDetectOk}`,
    });
  }

  // Split layouts: data-driven layout engine covers all 7 presets, 4 Reference placements, swap & maximise
  {
    const base = createDefaultWorkspaceLayout();
    const stageW = 1200;
    const stageH = 800;
    const sepPx = 8;

    const lastGood = {
      graph: { width: 600, height: 800 },
      writing: { width: 600, height: 800 },
      reference: { width: 600, height: 800 },
      solver: { width: 600, height: 800 },
    };

    const presetsOk = WORKSPACE_LAYOUT_PRESETS.every((p) => {
      const spec = buildLayoutSpec({ ...base, layoutPreset: p.id });
      const { slots, separator } = computeSplitSlotRects(spec, stageW, stageH, sepPx, lastGood);
      const visibleCount = (['graph', 'writing', 'reference', 'solver'] as const).filter(
        (k) => slots[k].visible,
      ).length;
      if (p.isSplit) {
        return spec.panels.length === 2 && visibleCount === 2 && separator !== null;
      }
      return spec.panels.length === 1 && visibleCount === 1 && separator === null;
    });

    const placements = ['left', 'right', 'above', 'below'] as const;
    const placementsOk = placements.every((pl) => {
      const spec = buildLayoutSpec({
        ...base,
        layoutPreset: 'reference-writing',
        referencePlacement: pl,
        splitOrderSwapped: false,
      });
      const { slots, separator } = computeSplitSlotRects(spec, stageW, stageH, sepPx, lastGood);
      if (!slots.reference.visible || !slots.writing.visible || !separator) return false;
      if (pl === 'left') {
        return spec.orientation === 'horizontal' && slots.reference.left < slots.writing.left;
      }
      if (pl === 'right') {
        return spec.orientation === 'horizontal' && slots.writing.left < slots.reference.left;
      }
      if (pl === 'above') {
        return spec.orientation === 'vertical' && slots.reference.top < slots.writing.top;
      }
      return spec.orientation === 'vertical' && slots.writing.top < slots.reference.top;
    });

    const swapSpec = buildLayoutSpec({
      ...base,
      layoutPreset: 'reference-graph',
      referencePlacement: 'left',
      splitOrderSwapped: true,
    });
    const swapRects = computeSplitSlotRects(swapSpec, stageW, stageH, sepPx, lastGood);
    const swapOk =
      swapRects.slots.graph.visible &&
      swapRects.slots.reference.visible &&
      swapRects.slots.graph.left < swapRects.slots.reference.left;

    const maxSpec = buildLayoutSpec({
      ...base,
      layoutPreset: 'reference-writing',
      maximizedPanel: 'reference',
    });
    const maxRects = computeSplitSlotRects(maxSpec, stageW, stageH, sepPx, lastGood);
    const maxOk =
      maxRects.slots.reference.visible &&
      !maxRects.slots.writing.visible &&
      maxRects.slots.reference.width === stageW &&
      maxRects.slots.reference.height === stageH &&
      maxRects.separator === null;

    cases.push({
      id: 'split-layouts-data-driven-engine',
      name: 'Data-driven layout engine computes all 7 presets, 4 Reference placements, swap sides & maximise',
      passed: presetsOk && placementsOk && swapOk && maxOk,
      expected: 'All 7 presets, left/right/above/below, swap & maximise compute valid non-overlapping slots',
      actual: `presets=${presetsOk}, placements=${placementsOk}, swap=${swapOk}, max=${maxOk}`,
    });
  }

  // Split layouts: v2 -> v3 migration & bad value recovery
  {
    const migratedRes = sanitizeWorkspaceLayout({
      layoutVersion: 2,
      referenceOpen: true,
      referenceLayout: 'pdf-left',
      referenceBookletFocus: 'writing',
      viewMode: 'split',
    });
    const migratedRefWriting = migratedRes.layout;
    const migratedOk =
      migratedRes.migrated &&
      migratedRefWriting.layoutVersion === LAYOUT_SCHEMA_VERSION &&
      resolveLayoutPreset(migratedRefWriting) === 'reference-writing' &&
      migratedRefWriting.referencePlacement === 'left';

    const recoveredRes = sanitizeWorkspaceLayout({
      layoutVersion: 3,
      layoutPreset: 'totally-broken-preset',
      referencePlacement: 'diagonal',
      activePanel: 'unknown',
      maximizedPanel: 'ghost-panel',
    });
    const recovered = recoveredRes.layout;
    const recoveredOk =
      recoveredRes.recovered &&
      recovered.layoutVersion === LAYOUT_SCHEMA_VERSION &&
      resolveLayoutPreset(recovered) === 'graph-writing' &&
      recovered.referencePlacement === 'left' &&
      recovered.maximizedPanel === null &&
      (recovered.activePanel === 'graph' || recovered.activePanel === 'writing');

    cases.push({
      id: 'split-layouts-v3-migration',
      name: 'Layout schema migrates legacy v2 Reference+Writing and sanitises invalid preset/placement fields',
      passed: migratedOk && recoveredOk,
      expected: 'Legacy pdf-left+writing migrates to reference-writing; bad fields fall back safely',
      actual: `migrated=${migratedOk}, recovered=${recoveredOk}`,
    });
  }

  // Split layouts: active panel tool domain filtering & single-source zoom percentage
  {
    const base = createDefaultWorkspaceLayout();
    const refWriteLayout = {
      ...base,
      layoutPreset: 'reference-writing' as const,
      activePanel: 'reference' as const,
    };
    const activeRef = resolveActivePanel(refWriteLayout, 'graph');
    const activeFallbackWrite = resolveActivePanel(
      { ...refWriteLayout, activePanel: 'graph' },
      'writing',
    );
    const refDomain = resolveToolDockDomain('reference');
    const writeDomain = resolveToolDockDomain('writing');
    const refToolsOk =
      getVisibleDockGroupsForView(refDomain).every((g) => g.id !== 'graph') &&
      getVisibleDockGroupsForView(writeDomain).every((g) => g.id !== 'graph');

    const views = {
      graph: { zoom: 0.75, panX: 0, panY: 0 },
      writing: { zoom: 1.5, panX: 0, panY: 0 },
    };
    const zoomOk =
      getPanelZoomPct('graph', views, 2.25) === 75 &&
      getPanelZoomPct('writing', views, 2.25) === 150 &&
      getPanelZoomPct('reference', views, 2.25) === 225 &&
      getPanelZoomPct('graph', { graph: { zoom: Number.NaN }, writing: { zoom: 1 } }, 1) === 100;

    cases.push({
      id: 'split-layouts-active-panel-and-zoom-truth',
      name: 'Active panel filters out Graph tools for Writing/Reference and computes one exact zoom % source of truth',
      passed:
        activeRef === 'reference' &&
        activeFallbackWrite === 'writing' &&
        refToolsOk &&
        zoomOk,
      expected: 'active=reference/writing; no graph group in Writing/Reference; exact zoom 75%/150%/225%',
      actual: `activeRef=${activeRef}, fallback=${activeFallbackWrite}, noGraphTools=${refToolsOk}, zoomOk=${zoomOk}`,
    });
  }

  // Reference toolbar: collapse/restore, Alt+T toggle, auto-hide & persistence
  {
    const defaults = createDefaultReferenceToolbarPrefs();
    const inAnnotate = {
      ...defaults,
      mode: 'annotate' as const,
      autoHide: true,
    };
    const collapsed = toggleReferenceToolbarBarsState(inAnnotate);
    const collapsedOk =
      collapsed.readingBarCollapsed === true && collapsed.annotationBarCollapsed === true;
    const restored = toggleReferenceToolbarBarsState(collapsed);
    const restoredOk =
      restored.readingBarCollapsed === false && restored.annotationBarCollapsed === false;

    const readOnlyCollapsed = toggleReferenceToolbarBarsState({
      ...defaults,
      mode: 'read',
      readingBarCollapsed: true,
      annotationBarCollapsed: true,
    });
    const readRestoreOk =
      readOnlyCollapsed.readingBarCollapsed === false &&
      readOnlyCollapsed.annotationBarCollapsed === true;

    const persisted = sanitizeWorkspaceLayout({
      layoutVersion: LAYOUT_SCHEMA_VERSION,
      layoutPreset: 'reference',
      referenceToolbar: {
        mode: 'annotate',
        readingBarCollapsed: true,
        annotationBarCollapsed: false,
        autoHide: true,
        lastToolByGroup: { mark: 'highlighter', add: 'sticky-note' },
        recentColors: ['#1f5fbf', '#d9534f'],
      },
    });
    const prefs = getReferenceToolbarPrefs(persisted.layout);
    const persistOk =
      prefs.mode === 'annotate' &&
      prefs.readingBarCollapsed === true &&
      prefs.annotationBarCollapsed === false &&
      prefs.autoHide === true &&
      prefs.lastToolByGroup.mark === 'highlighter' &&
      prefs.lastToolByGroup.add === 'sticky-note' &&
      prefs.recentColors.length === 2;

    const bad = sanitizeWorkspaceLayout({
      layoutVersion: LAYOUT_SCHEMA_VERSION,
      layoutPreset: 'reference',
      referenceToolbar: {
        mode: 'invalid-mode',
        readingBarCollapsed: 'yes',
        autoHide: 1,
      },
    });
    const badPrefs = getReferenceToolbarPrefs(bad.layout);
    const recoverOk =
      badPrefs.mode === 'read' &&
      badPrefs.readingBarCollapsed === false &&
      badPrefs.autoHide === false;

    cases.push({
      id: 'ref-toolbar-collapse-autohide-and-alt-t',
      name: 'Reference toolbar Alt+T toggles bars cleanly and persists collapse/auto-hide prefs safely',
      passed: collapsedOk && restoredOk && readRestoreOk && persistOk && recoverOk,
      expected: 'Alt+T collapses/restores correctly; valid prefs persist; invalid prefs recover to defaults',
      actual: `collapsed=${collapsedOk}, restored=${restoredOk}, readRestore=${readRestoreOk}, persist=${persistOk}, recover=${recoverOk}`,
    });
  }

  // Reference toolbar: recent colour deduplication/cap & per-group tool memory validation
  {
    let recent: string[] = [];
    for (const c of ['#1f5fbf', '#d9534f', '#1F5FBF', '#009e73', '#d55e00', '#7c3aed', '#111111', '#222222']) {
      recent = recordRecentColor(recent, c, 6);
    }
    const afterInvalid = recordRecentColor(recent, 'not-a-color', 6);
    const colorsOk =
      afterInvalid.length === 6 &&
      afterInvalid[0] === '#222222' &&
      afterInvalid.filter((c) => c === '#1F5FBF').length === 1;

    const sanitized = sanitizeReferenceToolbarPrefs({
      lastToolByGroup: {
        select: 'lasso',
        mark: 'eraser', // wrong group -> must fall back to 'pen'
        add: 'comment',
        draw: 'arrow',
        erase: 'highlighter', // wrong group -> must fall back to 'eraser'
      },
      recentColors: ['#abc', '#ABC', 'blue', '#123456'],
    });
    const toolMemoryOk =
      sanitized.lastToolByGroup.select === 'lasso' &&
      sanitized.lastToolByGroup.mark === 'pen' &&
      sanitized.lastToolByGroup.add === 'comment' &&
      sanitized.lastToolByGroup.draw === 'arrow' &&
      sanitized.lastToolByGroup.erase === 'eraser' &&
      sanitized.recentColors.length === 2 &&
      sanitized.recentColors[0] === '#ABC' &&
      sanitized.recentColors[1] === '#123456';

    cases.push({
      id: 'ref-toolbar-recent-colors-and-tool-memory',
      name: 'Reference toolbar deduplicates/caps recent colours and validates per-group tool memory',
      passed: colorsOk && toolMemoryOk,
      expected: 'Recent colours dedupe & cap at 6; valid group tools persist; invalid tool IDs fall back',
      actual: `colorsOk=${colorsOk} (len=${afterInvalid.length}, first=${afterInvalid[0]}), toolMemoryOk=${toolMemoryOk}`,
    });
  }

  // Writing panel: Fit width math (1000 px panel, 16 px margins, A4 @ 96 dpi => ~122%)
  {
    const pxPerMm96 = 96 / 25.4;
    const fit1000 = computeFitWidthView(1000, 800, 210, 297, pxPerMm96, WRITING_FIT_MARGIN_PX);
    const pct1000 = Math.round(fit1000.zoom * 100);
    const expectedPanX1000 = (1000 - 210 * pxPerMm96 * fit1000.zoom) / 2;
    const centred1000 = Math.abs(fit1000.panX - expectedPanX1000) < 0.01;
    const topMargin1000 = Math.abs(fit1000.panY - WRITING_FIT_MARGIN_PX) < 0.01;

    const fitWide = computeFitWidthView(5000, 800, 210, 297, pxPerMm96, WRITING_FIT_MARGIN_PX);
    const maxClampOk = fitWide.zoom === 5;

    const fitNarrow = computeFitWidthView(100, 800, 210, 297, pxPerMm96, WRITING_FIT_MARGIN_PX);
    const minClampOk = fitNarrow.zoom === 0.25 && fitNarrow.panX === WRITING_FIT_MARGIN_PX;

    const scrolledView = computeFitWidthView(900, 500, 210, 297, pxPerMm96, WRITING_FIT_MARGIN_PX);
    const targetTopMm = 100;
    const prevScrolled = {
      ...scrolledView,
      panY: WRITING_FIT_MARGIN_PX - targetTopMm * scrolledView.pxPerMm * scrolledView.zoom,
    };
    const refitted = computeFitWidthView(
      1100,
      500,
      210,
      297,
      pxPerMm96,
      WRITING_FIT_MARGIN_PX,
      prevScrolled,
    );
    const keptTopMm = screenToMm({ xPx: 0, yPx: WRITING_FIT_MARGIN_PX }, refitted).yMm;
    const scrollPreservedOk = Math.abs(keptTopMm - targetTopMm) < 0.5;

    const refittedTall = computeFitWidthView(
      1000,
      2200,
      210,
      297,
      pxPerMm96,
      WRITING_FIT_MARGIN_PX,
      prevScrolled,
    );
    const tallResetsTopOk = Math.abs(refittedTall.panY - WRITING_FIT_MARGIN_PX) < 0.01;

    cases.push({
      id: 'writing-fit-width-a4-1000px',
      name: 'Writing Fit width computes ~122% for A4 in 1000 px panel, clamps 25%-500%, anchors top, and keeps scroll position',
      passed:
        pct1000 === 122 &&
        centred1000 &&
        topMargin1000 &&
        maxClampOk &&
        minClampOk &&
        scrollPreservedOk &&
        tallResetsTopOk,
      expected: '122% zoom, panY=16, centred, clamp 0.25-5, narrow panX=16, preserved top mm on refit',
      actual: `pct=${pct1000}%, panX=${fit1000.panX.toFixed(2)}, panY=${fit1000.panY.toFixed(2)}, wide=${fitWide.zoom}, narrow=${fitNarrow.zoom}@${fitNarrow.panX}, keptMm=${keptTopMm.toFixed(2)}, tallPanY=${refittedTall.panY.toFixed(2)}`,
    });
  }

  // Writing panel: fit mode persistence & sanitization
  {
    const def = createDefaultWorkspaceLayout();
    const sPage = sanitizeWorkspaceLayout({ ...def, writingFitMode: 'fit-page' }).layout;
    const sManual = sanitizeWorkspaceLayout({ ...def, writingFitMode: 'manual' }).layout;
    const sInvalid = sanitizeWorkspaceLayout({
      ...def,
      writingFitMode: 'stretch-wildly' as unknown as 'fit-width',
    }).layout;
    const ok =
      resolveWritingFitMode(def) === 'fit-width' &&
      resolveWritingFitMode(sPage) === 'fit-page' &&
      resolveWritingFitMode(sManual) === 'manual' &&
      resolveWritingFitMode(sInvalid) === 'fit-width';

    cases.push({
      id: 'writing-fit-mode-persistence',
      name: 'Writing fit mode defaults to fit-width, persists fit-page/manual, and recovers invalid saved values',
      passed: ok,
      expected: 'default=fit-width, valid modes preserved, invalid recovers to fit-width',
      actual: `default=${def.writingFitMode}, page=${sPage.writingFitMode}, manual=${sManual.writingFitMode}, invalid=${sInvalid.writingFitMode}`,
    });
  }

  const passedCount = cases.filter((c) => c.passed).length;
  return {
    ranAt: new Date().toISOString(),
    total: cases.length,
    passedCount,
    failedCount: cases.length - passedCount,
    cases,
  };
}

export async function runPdfExportSelfTest(): Promise<SelfTestCaseResult> {
  const sourceBytes = await createSampleMathWorksheetPdf();
  const originalSnapshot = sourceBytes.slice();

  const annotations = [
    {
      id: 'exp-pen-p2',
      kind: 'pen' as const,
      pageNumber: 2,
      zIndex: 1,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      points: [
        { x: 100, y: 120, pressure: 0.5 },
        { x: 180, y: 160, pressure: 0.6 },
        { x: 240, y: 140, pressure: 0.55 },
      ],
      color: '#1F5FBF',
      widthPt: 2.5,
      opacity: 0.98,
    },
    {
      id: 'exp-hl-p2',
      kind: 'highlighter' as const,
      pageNumber: 2,
      zIndex: 2,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      points: [
        { x: 120, y: 200 },
        { x: 320, y: 200 },
      ],
      color: '#FDE047',
      widthPt: 14,
      opacity: 0.34,
    },
    {
      id: 'exp-arrow-p2',
      kind: 'arrow' as const,
      pageNumber: 2,
      zIndex: 3,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      start: { x: 150, y: 300 },
      end: { x: 260, y: 360 },
      color: '#D9534F',
      widthPt: 2.5,
      opacity: 0.98,
    },
    {
      id: 'exp-shape-p2',
      kind: 'shape' as const,
      shapeType: 'rectangle' as const,
      pageNumber: 2,
      zIndex: 4,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      x: 200,
      y: 420,
      width: 90,
      height: 45,
      color: '#009E73',
      fillColor: '#009E73',
      widthPt: 2,
      opacity: 0.9,
      originRotDeg: 90 as const,
    },
    {
      id: 'exp-txt-p2',
      kind: 'text' as const,
      pageNumber: 2,
      zIndex: 5,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      x: 180,
      y: 520,
      widthPt: 140,
      text: 'Rotated page note: y = sin(90°) = 1',
      fontSizePt: 12,
      color: '#1B2A4A',
      backgroundColor: '#FEFEFC',
      originRotDeg: 90 as const,
    },
    {
      id: 'exp-sticky-p2',
      kind: 'sticky-note' as const,
      pageNumber: 2,
      zIndex: 6,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      x: 340,
      y: 520,
      text: 'Check scale on Q3',
      color: '#FEF08A',
      expanded: true,
      originRotDeg: 90 as const,
    },
    {
      id: 'exp-comment-p2',
      kind: 'comment' as const,
      pageNumber: 2,
      zIndex: 7,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      x: 410,
      y: 260,
      numberLabel: 1,
      author: 'Notes',
      text: 'Marked example on rotated page 2',
      resolved: false,
      color: '#1F5FBF',
      originRotDeg: 90 as const,
    },
  ];

  const exportedUnchangedRot = await exportAnnotatedPdf(
    sourceBytes,
    'pdf',
    'application/pdf',
    annotations,
    { userRotation: 0 },
  );
  const exportedRotatedPlus90 = await exportAnnotatedPdf(
    sourceBytes,
    'pdf',
    'application/pdf',
    annotations,
    { userRotation: 90 },
  );

  // Source buffer must never be modified byte-for-byte
  const originalUntouched =
    sourceBytes.byteLength === originalSnapshot.byteLength &&
    sourceBytes.every((b, idx) => b === originalSnapshot[idx]);

  const docA = await PDFDocument.load(exportedUnchangedRot);
  const docB = await PDFDocument.load(exportedRotatedPlus90);

  const pagesA = docA.getPages();
  const pagesB = docB.getPages();

  const ok =
    originalUntouched &&
    pagesA.length === 2 &&
    pagesA[0].getRotation().angle === 0 &&
    pagesA[1].getRotation().angle === 90 &&
    pagesB.length === 2 &&
    pagesB[0].getRotation().angle === 90 &&
    pagesB[1].getRotation().angle === 180 &&
    exportedUnchangedRot.byteLength > sourceBytes.byteLength;

  return {
    id: 'day11-pdf-lib-export-rotated',
    name: 'pdf-lib exports a new annotated PDF without altering original, preserving rotated page marks',
    passed: ok,
    expected: 'Original untouched; 2 pages; p2 rot 90 -> 180 with +90°; exported bytes grew',
    actual: `untouched=${originalUntouched}, p2RotA=${pagesA[1].getRotation().angle}, p2RotB=${pagesB[1].getRotation().angle}, bytes=${sourceBytes.byteLength}->${exportedUnchangedRot.byteLength}`,
  };
}

export async function runBookletPdfExportSelfTest(): Promise<SelfTestCaseResult> {
  const a4Page = buildGeneratedBookletPage(createDefaultBlankPaperOptions(), 1);
  if (a4Page.kind === 'graph') {
    a4Page.objects.push({
      id: 'pdf-eq-1',
      kind: 'equation',
      zIndex: 1,
      createdAt: '2026-12-13T00:00:00.000Z',
      expression: 'y = 2x + 1',
      label: 'Line',
      color: '#1F5FBF',
      lineStyle: 'solid',
      visible: true,
      angleUnit: 'deg',
      showLegend: true,
    });
  }
  const a3Page = buildGeneratedBookletPage(
    {
      ...createDefaultBlankPaperOptions(),
      paperPreset: 'A3',
      orientation: 'landscape',
      sheetTitle: 'A3 Graph',
    },
    2,
  );

  const bytes = await exportPagesToPdfBytes([a4Page, a3Page], {
    includeBackground: true,
    includeScaleHeader: true,
  });
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();

  const p0 = pages[0]?.getSize() ?? { width: 0, height: 0 };
  const p1 = pages[1]?.getSize() ?? { width: 0, height: 0 };

  const expectedA4W = mmToPdfPoints(210);
  const expectedA4H = mmToPdfPoints(297);
  const expectedA3W = mmToPdfPoints(420);
  const expectedA3H = mmToPdfPoints(297);

  const passed =
    pages.length === 2 &&
    approxEqual(p0.width, expectedA4W, 0.05) &&
    approxEqual(p0.height, expectedA4H, 0.05) &&
    approxEqual(p1.width, expectedA3W, 0.05) &&
    approxEqual(p1.height, expectedA3H, 0.05) &&
    bytes.byteLength > 1000;

  return {
    id: 'day13-truesize-a4-a3-pdf',
    name: 'True-size booklet PDF builds exact A4 portrait & A3 landscape pages at 72/25.4 pt per mm',
    passed,
    expected: `Page1=${expectedA4W.toFixed(2)}x${expectedA4H.toFixed(2)}pt; Page2=${expectedA3W.toFixed(2)}x${expectedA3H.toFixed(2)}pt`,
    actual: `Page1=${p0.width.toFixed(2)}x${p0.height.toFixed(2)}pt; Page2=${p1.width.toFixed(2)}x${p1.height.toFixed(2)}pt (${bytes.byteLength}B)`,
  };
}
