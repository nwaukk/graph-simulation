import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  DEFAULT_RULED_MARGIN_X_MM,
  DEFAULT_RULED_SPACING_MM,
  DEFAULT_RULED_TOP_HEADER_MM,
  EQUATION_PALETTE,
  GRAPH_GRID_HEIGHT_MM,
  GRAPH_GRID_OFFSET_X_MM,
  GRAPH_GRID_OFFSET_Y_MM,
  GRAPH_GRID_WIDTH_MM,
  GRAPH_MAJOR_STEP_MM,
  GRAPH_MIDDLE_STEP_MM,
  GRAPH_MINOR_STEP_MM,
  DataTableState,
  GridSettings,
  Notebook,
  RuledPageConfig,
  SCHEMA_VERSION,
} from './types';

export function createDefaultDataTableState(): DataTableState {
  return {
    rows: [],
    autoPlot: true,
    joinMode: 'none',
    joinColor: EQUATION_PALETTE[0].color,
    joinLineStyle: 'solid',
    joinVisible: true,
    genStart: '-5',
    genEnd: '5',
    genStep: '1',
    genEquationId: null,
  };
}

export function cloneDataTableState(table: DataTableState): DataTableState {
  return {
    ...table,
    rows: table.rows.map((r) => ({ ...r })),
  };
}

export function createDefaultGridSettings(): GridSettings {
  return {
    minor: {
      visible: true,
      color: '#B8DCC8',
      opacity: 0.85,
      thicknessMm: 0.16,
    },
    middle: {
      visible: true,
      color: '#6BB892',
      opacity: 0.9,
      thicknessMm: 0.26,
    },
    major: {
      visible: true,
      color: '#3F8F6B',
      opacity: 1,
      thicknessMm: 0.42,
    },
  };
}

export function createDefaultRuledConfig(): RuledPageConfig {
  return {
    pageWidthMm: A4_WIDTH_MM,
    pageHeightMm: A4_HEIGHT_MM,
    lineSpacingMm: DEFAULT_RULED_SPACING_MM,
    marginXmm: DEFAULT_RULED_MARGIN_X_MM,
    showMargin: true,
    topHeaderMm: DEFAULT_RULED_TOP_HEADER_MM,
    title: '',
    date: '',
  };
}

export function cloneGridSettings(settings: GridSettings): GridSettings {
  return {
    minor: { ...settings.minor },
    middle: { ...settings.middle },
    major: { ...settings.major },
  };
}

export function createDefaultNotebook(nowIso: string = new Date().toISOString()): Notebook {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'notebook-primary',
    title: 'Mathematics Graph Booklet',
    createdAt: nowIso,
    updatedAt: nowIso,
    pages: [
      {
        id: 'page-1-graph',
        kind: 'graph',
        pageNumber: 1,
        config: {
          paperPreset: 'A4',
          paperOrientation: 'portrait',
          pageWidthMm: A4_WIDTH_MM,
          pageHeightMm: A4_HEIGHT_MM,
          gridWidthMm: GRAPH_GRID_WIDTH_MM,
          gridHeightMm: GRAPH_GRID_HEIGHT_MM,
          gridOffsetXmm: GRAPH_GRID_OFFSET_X_MM,
          gridOffsetYmm: GRAPH_GRID_OFFSET_Y_MM,
          minorStepMm: GRAPH_MINOR_STEP_MM,
          middleStepMm: GRAPH_MIDDLE_STEP_MM,
          majorStepMm: GRAPH_MAJOR_STEP_MM,
          originMm: { x: 80, y: 120 },
          scaleX: { cm: 2, units: 1 },
          scaleY: { cm: 2, units: 1 },
          axisNames: { x: 'x', y: 'y' },
          showAxes: true,
          gridSettings: createDefaultGridSettings(),
        },
        objects: [],
        dataTable: createDefaultDataTableState(),
      },
      {
        id: 'page-2-ruled',
        kind: 'ruled',
        pageNumber: 2,
        config: createDefaultRuledConfig(),
        objects: [],
      },
    ],
  };
}
