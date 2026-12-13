import { createDefaultDataTableState, createDefaultGridSettings } from './defaults';
import { computeOriginForPreset, formatScaleShort, snapMmToGridline } from './scalesAndAxes';
import {
  A3_HEIGHT_MM,
  A3_WIDTH_MM,
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  type AxisScale,
  type BookletPage,
  type GraphPage,
  type PaperOrientation,
  type RuledPage,
} from './types';

export type BlankPaperKind = 'graph' | 'ruled';
export type BlankGraphRulingPreset = 'standard-2mm' | 'fine-1mm' | 'coarse-5mm';
export type BlankPaperSizePreset = 'A4' | 'A3' | 'custom';
export type BlankPaperColorPreset =
  | 'classic-green'
  | 'blueprint-blue'
  | 'neutral-grey'
  | 'high-contrast'
  | 'custom';
export type BlankAxisPlacement = 'four-quadrants' | 'centre' | 'bottom-left';

export interface BlankPaperGeneratorOptions {
  paperKind: BlankPaperKind;
  rulingPreset: BlankGraphRulingPreset;
  ruledSpacingMm: number;
  ruledShowMargin: boolean;
  ruledMarginXmm: number;
  ruledTopHeaderMm: number;
  paperPreset: BlankPaperSizePreset;
  orientation: PaperOrientation;
  customWidthMm: number;
  customHeightMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  colorPreset: BlankPaperColorPreset;
  paperColor: string;
  minorColor: string;
  middleColor: string;
  majorColor: string;
  ruledColor: string;
  marginLineColor: string;
  showAxes: boolean;
  axisPlacement: BlankAxisPlacement;
  axisNameX: string;
  axisNameY: string;
  showTickNumbers: boolean;
  showScaleLabel: boolean;
  scaleX: AxisScale;
  scaleY: AxisScale;
  sheetTitle: string;
}

export const BLANK_COLOR_PRESETS: Record<
  Exclude<BlankPaperColorPreset, 'custom'>,
  {
    label: string;
    paperColor: string;
    minorColor: string;
    middleColor: string;
    majorColor: string;
    ruledColor: string;
    marginLineColor: string;
  }
> = {
  'classic-green': {
    label: 'Classic Green Booklet',
    paperColor: '#FEFEFC',
    minorColor: '#B8DCC8',
    middleColor: '#6BB892',
    majorColor: '#3F8F6B',
    ruledColor: '#A9C4E8',
    marginLineColor: '#D9534F',
  },
  'blueprint-blue': {
    label: 'Engineering Blue',
    paperColor: '#FEFEFC',
    minorColor: '#CFE2F5',
    middleColor: '#8FBCE6',
    majorColor: '#3B78B8',
    ruledColor: '#9DC0E6',
    marginLineColor: '#C94A4A',
  },
  'neutral-grey': {
    label: 'Photocopy Grey',
    paperColor: '#FFFFFF',
    minorColor: '#D4D9DF',
    middleColor: '#A3ACB8',
    majorColor: '#5B6573',
    ruledColor: '#B6BFC9',
    marginLineColor: '#64748B',
  },
  'high-contrast': {
    label: 'High Contrast',
    paperColor: '#FFFFFF',
    minorColor: '#CBD5E1',
    middleColor: '#64748B',
    majorColor: '#1E293B',
    ruledColor: '#64748B',
    marginLineColor: '#B91C1C',
  },
};

export function createDefaultBlankPaperOptions(): BlankPaperGeneratorOptions {
  const colors = BLANK_COLOR_PRESETS['classic-green'];
  return {
    paperKind: 'graph',
    rulingPreset: 'standard-2mm',
    ruledSpacingMm: 8,
    ruledShowMargin: true,
    ruledMarginXmm: 28,
    ruledTopHeaderMm: 36,
    paperPreset: 'A4',
    orientation: 'portrait',
    customWidthMm: A4_WIDTH_MM,
    customHeightMm: A4_HEIGHT_MM,
    marginLeftMm: 15,
    marginRightMm: 15,
    marginTopMm: 18.5,
    marginBottomMm: 18.5,
    colorPreset: 'classic-green',
    ...colors,
    showAxes: true,
    axisPlacement: 'four-quadrants',
    axisNameX: 'x',
    axisNameY: 'y',
    showTickNumbers: true,
    showScaleLabel: true,
    scaleX: { cm: 2, units: 1 },
    scaleY: { cm: 2, units: 1 },
    sheetTitle: '',
  };
}

export function resolveBlankPaperDimensionsMm(
  options: Pick<
    BlankPaperGeneratorOptions,
    'paperPreset' | 'orientation' | 'customWidthMm' | 'customHeightMm'
  >,
): { widthMm: number; heightMm: number } {
  if (options.paperPreset === 'A4') {
    return options.orientation === 'portrait'
      ? { widthMm: A4_WIDTH_MM, heightMm: A4_HEIGHT_MM }
      : { widthMm: A4_HEIGHT_MM, heightMm: A4_WIDTH_MM };
  }
  if (options.paperPreset === 'A3') {
    return options.orientation === 'portrait'
      ? { widthMm: A3_WIDTH_MM, heightMm: A3_HEIGHT_MM }
      : { widthMm: A3_HEIGHT_MM, heightMm: A3_WIDTH_MM };
  }
  const w = Math.max(80, Math.min(1200, Number(options.customWidthMm) || A4_WIDTH_MM));
  const h = Math.max(80, Math.min(1200, Number(options.customHeightMm) || A4_HEIGHT_MM));
  return options.orientation === 'landscape' && h > w
    ? { widthMm: h, heightMm: w }
    : options.orientation === 'portrait' && w > h
      ? { widthMm: h, heightMm: w }
      : { widthMm: w, heightMm: h };
}

export function getRulingStepsMm(preset: BlankGraphRulingPreset): {
  minorStepMm: number;
  middleStepMm: number;
  majorStepMm: number;
} {
  if (preset === 'fine-1mm') {
    return { minorStepMm: 1, middleStepMm: 5, majorStepMm: 10 };
  }
  if (preset === 'coarse-5mm') {
    return { minorStepMm: 5, middleStepMm: 10, majorStepMm: 20 };
  }
  return { minorStepMm: 2, middleStepMm: 10, majorStepMm: 20 };
}

export function buildBlankPaperScaleHeader(options: BlankPaperGeneratorOptions): string {
  const parts: string[] = [];
  if (options.sheetTitle.trim()) {
    parts.push(options.sheetTitle.trim());
  }
  if (options.paperKind === 'graph' && options.showScaleLabel) {
    const xLbl = options.axisNameX.trim() || 'x';
    const yLbl = options.axisNameY.trim() || 'y';
    parts.push(
      `Scale: ${xLbl} = ${formatScaleShort(options.scaleX)}, ${yLbl} = ${formatScaleShort(options.scaleY)}`,
    );
  }
  return parts.join('  ·  ');
}

export function buildGeneratedBookletPage(
  options: BlankPaperGeneratorOptions,
  pageNumber = 1,
): BookletPage {
  const idSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const { widthMm, heightMm } = resolveBlankPaperDimensionsMm(options);

  if (options.paperKind === 'ruled') {
    const ruledPage: RuledPage = {
      id: `page-ruled-gen-${idSuffix}`,
      kind: 'ruled',
      pageNumber,
      config: {
        pageWidthMm: widthMm,
        pageHeightMm: heightMm,
        lineSpacingMm: Math.max(4, Math.min(24, Number(options.ruledSpacingMm) || 8)),
        marginXmm: Math.max(8, Math.min(widthMm - 20, Number(options.ruledMarginXmm) || 28)),
        showMargin: options.ruledShowMargin,
        topHeaderMm: Math.max(12, Math.min(80, Number(options.ruledTopHeaderMm) || 36)),
        title: options.sheetTitle.trim(),
        date: '',
        paperBg: options.paperColor,
        lineColor: options.ruledColor,
        marginColor: options.marginLineColor,
      },
      objects: [],
    };
    return ruledPage;
  }

  const { minorStepMm, middleStepMm, majorStepMm } = getRulingStepsMm(options.rulingPreset);
  const mLeft = Math.max(4, Number(options.marginLeftMm) || 10);
  const mRight = Math.max(4, Number(options.marginRightMm) || 10);
  const mTop = Math.max(6, Number(options.marginTopMm) || 12);
  const mBottom = Math.max(6, Number(options.marginBottomMm) || 12);

  const availW = Math.max(majorStepMm * 2, widthMm - mLeft - mRight);
  const availH = Math.max(majorStepMm * 2, heightMm - mTop - mBottom);

  const gridWidthMm = Math.max(majorStepMm * 2, Math.floor(availW / majorStepMm) * majorStepMm);
  const gridHeightMm = Math.max(majorStepMm * 2, Math.floor(availH / majorStepMm) * majorStepMm);

  const extraW = availW - gridWidthMm;
  const extraH = availH - gridHeightMm;
  const gridOffsetXmm = Math.round((mLeft + extraW / 2) * 100) / 100;
  const gridOffsetYmm = Math.round((mTop + extraH / 2) * 100) / 100;

  const defaults = createDefaultGridSettings();
  const originRaw = computeOriginForPreset(options.axisPlacement, {
    gridWidthMm,
    gridHeightMm,
    majorStepMm,
    middleStepMm,
  });
  const originMm = {
    x: snapMmToGridline(originRaw.x, middleStepMm, gridWidthMm),
    y: snapMmToGridline(originRaw.y, middleStepMm, gridHeightMm),
  };

  const scaleHeaderText = buildBlankPaperScaleHeader(options);

  const graphPage: GraphPage = {
    id: `page-graph-gen-${idSuffix}`,
    kind: 'graph',
    pageNumber,
    config: {
      paperPreset: options.paperPreset,
      paperOrientation: options.orientation,
      pageWidthMm: widthMm,
      pageHeightMm: heightMm,
      gridWidthMm,
      gridHeightMm,
      gridOffsetXmm,
      gridOffsetYmm,
      minorStepMm,
      middleStepMm,
      majorStepMm,
      originMm,
      scaleX: {
        cm: Math.max(0.1, Number(options.scaleX.cm) || 2),
        units: Math.max(0.001, Number(options.scaleX.units) || 1),
      },
      scaleY: {
        cm: Math.max(0.1, Number(options.scaleY.cm) || 2),
        units: Math.max(0.001, Number(options.scaleY.units) || 1),
      },
      axisNames: {
        x: options.axisNameX.trim() || 'x',
        y: options.axisNameY.trim() || 'y',
      },
      showAxes: options.showAxes,
      showTickNumbers: options.showTickNumbers,
      scaleHeaderText: scaleHeaderText || undefined,
      paperBg: options.paperColor,
      gridSettings: {
        minor: { ...defaults.minor, color: options.minorColor },
        middle: { ...defaults.middle, color: options.middleColor },
        major: { ...defaults.major, color: options.majorColor },
      },
    },
    objects: [],
    dataTable: createDefaultDataTableState(),
  };

  return graphPage;
}
