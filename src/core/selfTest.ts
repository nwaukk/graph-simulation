import {
  applyCommand,
  createAddEquationCommand,
  createAddInkStrokeCommand,
  createAddPageObjectsCommand,
  createAddPointCommand,
  createDeletePageObjectsCommand,
  createReplacePageStrokesCommand,
  createUpdateDataTableCommand,
  createUpdateGraphConfigCommand,
  createUpdateGridSettingsCommand,
  createUpdateRuledConfigCommand,
  redoNextCommand,
  undoLastCommand,
} from './commands';
import {
  buildSyncedTablePlottedPoints,
  checkPointsOutsidePage,
  exportTableToCsv,
  generateTableRowsFromEquation,
  parseSpreadsheetOrCsvText,
} from './dataTable';
import {
  evaluateExpressionScalar,
  parseEquation,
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
  computeGridGeometry,
  DEFAULT_PX_PER_MM,
  getMmPerUnit,
  graphToMm,
  graphToScreen,
  gridMmToPageMm,
  mmToGraph,
  mmToScreen,
  pageMmToGridMm,
  screenToGraph,
  screenToMm,
  zoomViewAtScreenPoint,
} from './coordinates';
import { createDefaultDataTableState, createDefaultNotebook } from './defaults';
import {
  applyEraserToStrokesMm,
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
} from './types';
import { clampFloatingDockPosition } from './workspace';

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

  const passedCount = cases.filter((c) => c.passed).length;
  return {
    ranAt: new Date().toISOString(),
    total: cases.length,
    passedCount,
    failedCount: cases.length - passedCount,
    cases,
  };
}
