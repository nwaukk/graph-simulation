import { getMmPerUnit, graphToMm, mmToGraph, type GraphPoint, type ViewTransform } from './coordinates';
import {
  A3_HEIGHT_MM,
  A3_WIDTH_MM,
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  GRAPH_GRID_HEIGHT_MM,
  GRAPH_GRID_OFFSET_X_MM,
  GRAPH_GRID_OFFSET_Y_MM,
  GRAPH_GRID_WIDTH_MM,
  LARGE_CANVAS_GRID_MM,
  LARGE_CANVAS_SIZE_MM,
  type AxisScale,
  type GraphPageConfig,
  type PageObject,
  type PaperOrientation,
  type PaperPresetId,
} from './types';

export interface ScalePreset {
  id: string;
  label: string;
  secondaryLabel?: string;
  scale: AxisScale;
  prominent: boolean;
}

export const SCALE_PRESETS: ScalePreset[] = [
  {
    id: '2cm-1',
    label: '2 cm to 1 unit',
    scale: { cm: 2, units: 1 },
    prominent: true,
  },
  {
    id: '1cm-1',
    label: '1 cm to 1 unit',
    scale: { cm: 1, units: 1 },
    prominent: true,
  },
  {
    id: '1cm-2',
    label: '1 cm to 2 units',
    scale: { cm: 1, units: 2 },
    prominent: false,
  },
  {
    id: '2cm-5',
    label: '2 cm to 5 units',
    scale: { cm: 2, units: 5 },
    prominent: false,
  },
  {
    id: '1cm-5',
    label: '1 cm to 5 units',
    secondaryLabel: '2 mm to 1 unit',
    scale: { cm: 1, units: 5 },
    prominent: false,
  },
  {
    id: '1cm-10',
    label: '1 cm to 10 units',
    scale: { cm: 1, units: 10 },
    prominent: false,
  },
];

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function validateScaleInput(
  cmInput: string | number,
  unitsInput: string | number,
): ValidationResult<AxisScale> {
  const cmStr = typeof cmInput === 'string' ? cmInput.trim() : String(cmInput);
  const unitsStr = typeof unitsInput === 'string' ? unitsInput.trim() : String(unitsInput);

  if (!cmStr || !unitsStr) {
    return {
      ok: false,
      error: 'Scale cannot be blank. Enter positive numbers for both centimetres and units (for example, 2 cm to 1 unit).',
    };
  }

  const cm = Number(cmStr);
  const units = Number(unitsStr);

  if (!Number.isFinite(cm) || !Number.isFinite(units)) {
    return {
      ok: false,
      error: 'Scale values must be valid numbers (for example, 2 and 1).',
    };
  }

  if (cm <= 0 || units <= 0) {
    return {
      ok: false,
      error: 'Scale values must be greater than zero. Zero or negative scales cannot be plotted.',
    };
  }

  return { ok: true, value: { cm, units } };
}

export function scalesEqual(a: AxisScale, b: AxisScale): boolean {
  return Math.abs(a.cm - b.cm) < 1e-12 && Math.abs(a.units - b.units) < 1e-12;
}

export function formatCleanNumber(n: number): string {
  if (Math.abs(n) < 1e-10) return '0';
  const roundedInt = Math.round(n);
  if (Math.abs(n - roundedInt) < 1e-9) {
    return String(roundedInt);
  }
  const fixed3 = Number(n.toFixed(3));
  return String(fixed3);
}

export function formatScaleLabel(scale: AxisScale): string {
  const cmStr = formatCleanNumber(scale.cm);
  const unitStr = formatCleanNumber(scale.units);
  const unitWord = Math.abs(scale.units - 1) < 1e-9 ? 'unit' : 'units';
  return `${cmStr} cm to ${unitStr} ${unitWord}`;
}

export function formatScaleShort(scale: AxisScale): string {
  return `${formatCleanNumber(scale.cm)} cm : ${formatCleanNumber(scale.units)}`;
}

export interface PaperGeometry {
  paperPreset: PaperPresetId;
  paperOrientation: PaperOrientation;
  pageWidthMm: number;
  pageHeightMm: number;
  gridWidthMm: number;
  gridHeightMm: number;
  gridOffsetXmm: number;
  gridOffsetYmm: number;
}

export function validateCustomPaperSize(
  widthInput: string | number,
  heightInput: string | number,
): ValidationResult<{ widthMm: number; heightMm: number }> {
  const wStr = typeof widthInput === 'string' ? widthInput.trim() : String(widthInput);
  const hStr = typeof heightInput === 'string' ? heightInput.trim() : String(heightInput);

  if (!wStr || !hStr) {
    return {
      ok: false,
      error: 'Paper width and height are required in millimetres (for example, 210 × 297 mm).',
    };
  }

  const widthMm = Number(wStr);
  const heightMm = Number(hStr);

  if (!Number.isFinite(widthMm) || !Number.isFinite(heightMm)) {
    return {
      ok: false,
      error: 'Paper dimensions must be valid numbers in millimetres.',
    };
  }

  if (widthMm < 80 || heightMm < 80 || widthMm > 2000 || heightMm > 2000) {
    return {
      ok: false,
      error: 'Custom paper dimensions must be between 80 mm and 2000 mm.',
    };
  }

  return { ok: true, value: { widthMm, heightMm } };
}

export function computePaperGeometry(
  preset: PaperPresetId,
  orientation: PaperOrientation,
  customWidthMm = A4_WIDTH_MM,
  customHeightMm = A4_HEIGHT_MM,
): PaperGeometry {
  if (preset === 'A4') {
    if (orientation === 'portrait') {
      return {
        paperPreset: 'A4',
        paperOrientation: 'portrait',
        pageWidthMm: A4_WIDTH_MM,
        pageHeightMm: A4_HEIGHT_MM,
        gridWidthMm: GRAPH_GRID_WIDTH_MM,
        gridHeightMm: GRAPH_GRID_HEIGHT_MM,
        gridOffsetXmm: GRAPH_GRID_OFFSET_X_MM,
        gridOffsetYmm: GRAPH_GRID_OFFSET_Y_MM,
      };
    }
    return {
      paperPreset: 'A4',
      paperOrientation: 'landscape',
      pageWidthMm: A4_HEIGHT_MM,
      pageHeightMm: A4_WIDTH_MM,
      gridWidthMm: GRAPH_GRID_HEIGHT_MM,
      gridHeightMm: GRAPH_GRID_WIDTH_MM,
      gridOffsetXmm: GRAPH_GRID_OFFSET_Y_MM,
      gridOffsetYmm: GRAPH_GRID_OFFSET_X_MM,
    };
  }

  if (preset === 'A3') {
    if (orientation === 'portrait') {
      const gridW = 260; // 13 major squares
      const gridH = 380; // 19 major squares
      return {
        paperPreset: 'A3',
        paperOrientation: 'portrait',
        pageWidthMm: A3_WIDTH_MM,
        pageHeightMm: A3_HEIGHT_MM,
        gridWidthMm: gridW,
        gridHeightMm: gridH,
        gridOffsetXmm: (A3_WIDTH_MM - gridW) / 2,
        gridOffsetYmm: (A3_HEIGHT_MM - gridH) / 2,
      };
    }
    const gridW = 380;
    const gridH = 260;
    return {
      paperPreset: 'A3',
      paperOrientation: 'landscape',
      pageWidthMm: A3_HEIGHT_MM,
      pageHeightMm: A3_WIDTH_MM,
      gridWidthMm: gridW,
      gridHeightMm: gridH,
      gridOffsetXmm: (A3_HEIGHT_MM - gridW) / 2,
      gridOffsetYmm: (A3_WIDTH_MM - gridH) / 2,
    };
  }

  if (preset === 'large-canvas') {
    const margin = (LARGE_CANVAS_SIZE_MM - LARGE_CANVAS_GRID_MM) / 2;
    return {
      paperPreset: 'large-canvas',
      paperOrientation: 'portrait',
      pageWidthMm: LARGE_CANVAS_SIZE_MM,
      pageHeightMm: LARGE_CANVAS_SIZE_MM,
      gridWidthMm: LARGE_CANVAS_GRID_MM,
      gridHeightMm: LARGE_CANVAS_GRID_MM,
      gridOffsetXmm: margin,
      gridOffsetYmm: margin,
    };
  }

  // Custom size: snap grid area cleanly to whole 20 mm major squares with >= 10 mm margins where possible
  const w = Math.max(80, Math.min(2000, customWidthMm));
  const h = Math.max(80, Math.min(2000, customHeightMm));
  const gridW = Math.max(40, Math.floor((w - 20) / 20) * 20);
  const gridH = Math.max(40, Math.floor((h - 20) / 20) * 20);
  return {
    paperPreset: 'custom',
    paperOrientation: w >= h ? 'landscape' : 'portrait',
    pageWidthMm: w,
    pageHeightMm: h,
    gridWidthMm: gridW,
    gridHeightMm: gridH,
    gridOffsetXmm: Math.round(((w - gridW) / 2) * 100) / 100,
    gridOffsetYmm: Math.round(((h - gridH) / 2) * 100) / 100,
  };
}

export type OriginPresetId = 'four-quadrants' | 'centre' | 'bottom-left';

export function snapMmToGridline(mm: number, stepMm: number, maxMm: number): number {
  const safeStep = stepMm > 0 ? stepMm : 2;
  const snapped = Math.round(mm / safeStep) * safeStep;
  const clamped = Math.max(0, Math.min(maxMm, snapped));
  return Math.round(clamped * 1000) / 1000;
}

export function computeOriginForPreset(
  preset: OriginPresetId,
  config: Pick<GraphPageConfig, 'gridWidthMm' | 'gridHeightMm' | 'majorStepMm' | 'middleStepMm'>,
): { x: number; y: number } {
  const majorCols = Math.round(config.gridWidthMm / config.majorStepMm);
  const majorRows = Math.round(config.gridHeightMm / config.majorStepMm);

  if (preset === 'four-quadrants') {
    // On 180 x 260 mm (9 x 13 major squares), this yields (80, 120 mm) on major gridlines
    return {
      x: Math.floor(majorCols / 2) * config.majorStepMm,
      y: Math.floor(majorRows / 2) * config.majorStepMm,
    };
  }

  if (preset === 'centre') {
    return {
      x: snapMmToGridline(config.gridWidthMm / 2, config.middleStepMm, config.gridWidthMm),
      y: snapMmToGridline(config.gridHeightMm / 2, config.middleStepMm, config.gridHeightMm),
    };
  }

  // bottom-left: leave 1 major square margin so labels and arrows remain readable inside the grid
  const xMargin = config.gridWidthMm >= config.majorStepMm * 3 ? config.majorStepMm : 0;
  const yMargin = config.gridHeightMm >= config.majorStepMm * 3 ? config.majorStepMm : 0;
  return {
    x: xMargin,
    y: Math.max(0, config.gridHeightMm - yMargin),
  };
}

export interface VisibleGraphRange {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export function computeVisibleGraphRange(
  config: Pick<GraphPageConfig, 'gridWidthMm' | 'gridHeightMm' | 'originMm' | 'scaleX' | 'scaleY'>,
): VisibleGraphRange {
  const mmPerUnitX = getMmPerUnit(config.scaleX);
  const mmPerUnitY = getMmPerUnit(config.scaleY);

  return {
    xMin: (0 - config.originMm.x) / mmPerUnitX,
    xMax: (config.gridWidthMm - config.originMm.x) / mmPerUnitX,
    yMin: (config.originMm.y - config.gridHeightMm) / mmPerUnitY,
    yMax: (config.originMm.y - 0) / mmPerUnitY,
  };
}

export function formatVisibleRangePair(minVal: number, maxVal: number): string {
  return `${formatCleanNumber(minVal)} to ${formatCleanNumber(maxVal)}`;
}

export interface AxisTick {
  value: number;
  mmPos: number; // grid-area mm along the axis
  label: string;
  showLabel: boolean;
}

function chooseNiceBaseStep(scale: AxisScale): number {
  const mmPerUnit = getMmPerUnit(scale);
  // Start with scale.units (spaced at scale.cm * 10 mm on paper)
  let step = scale.units;
  let spacingMm = step * mmPerUnit;

  const multipliers = [1, 2, 5];

  if (spacingMm < 9.999) {
    const rawMin = 10 / mmPerUnit;
    const exp = Math.floor(Math.log10(rawMin));
    const base = Math.pow(10, exp);
    for (const m of multipliers) {
      if (m * base * mmPerUnit >= 9.999) {
        step = m * base;
        break;
      }
    }
    if (step * mmPerUnit < 9.999) {
      step = 10 * base;
    }
  } else if (spacingMm > 45) {
    const rawTarget = 20 / mmPerUnit;
    const exp = Math.floor(Math.log10(rawTarget));
    const base = Math.pow(10, exp);
    let candidate = base;
    for (const m of multipliers) {
      if (m * base * mmPerUnit >= 9.999) {
        candidate = m * base;
        break;
      }
    }
    step = candidate;
  }

  return step;
}

function niceStrideMultiplier(rawStride: number): number {
  if (rawStride <= 1) return 1;
  const exp = Math.floor(Math.log10(rawStride));
  const base = Math.pow(10, exp);
  for (const m of [1, 2, 5, 10]) {
    if (m * base >= rawStride) {
      return m * base;
    }
  }
  return 10 * base;
}

export function generateAxisTicks(
  axis: 'x' | 'y',
  config: Pick<
    GraphPageConfig,
    'gridWidthMm' | 'gridHeightMm' | 'originMm' | 'scaleX' | 'scaleY'
  >,
  view: Pick<ViewTransform, 'zoom' | 'pxPerMm'>,
): AxisTick[] {
  const scale = axis === 'x' ? config.scaleX : config.scaleY;
  const mmPerUnit = getMmPerUnit(scale);
  const baseStep = chooseNiceBaseStep(scale);
  const range = computeVisibleGraphRange(config);
  const minVal = axis === 'x' ? range.xMin : range.yMin;
  const maxVal = axis === 'x' ? range.xMax : range.yMax;

  const startK = Math.ceil((minVal - 1e-9) / baseStep);
  const endK = Math.floor((maxVal + 1e-9) / baseStep);

  if (endK < startK) return [];

  // Estimate widest label in px to pick a clean uniform stride first
  const pxPerMmScaled = view.pxPerMm * view.zoom;
  const sampleLabels = [
    formatCleanNumber(startK * baseStep),
    formatCleanNumber(endK * baseStep),
    formatCleanNumber(Math.round((startK + endK) / 2) * baseStep),
  ];
  const maxChars = Math.max(...sampleLabels.map((s) => s.length));
  const estLabelWidthPx = Math.max(20, maxChars * 7.5 + 10);
  const estLabelHeightPx = 18;
  const requiredGapPx = axis === 'x' ? estLabelWidthPx : estLabelHeightPx;
  const stepPx = baseStep * mmPerUnit * pxPerMmScaled;
  const stride = stepPx > 0 ? niceStrideMultiplier(requiredGapPx / stepPx) : 1;

  const rawTicks: AxisTick[] = [];
  for (let k = startK; k <= endK; k++) {
    if (k === 0) continue; // Origin "0" is drawn once at the intersection
    const value = k * baseStep;
    const mmPos =
      axis === 'x'
        ? config.originMm.x + value * mmPerUnit
        : config.originMm.y - value * mmPerUnit;

    const withinBounds =
      axis === 'x'
        ? mmPos >= -1e-6 && mmPos <= config.gridWidthMm + 1e-6
        : mmPos >= -1e-6 && mmPos <= config.gridHeightMm + 1e-6;
    if (!withinBounds) continue;

    const label = formatCleanNumber(value);
    const passesStride = Math.abs(k) % stride === 0;
    rawTicks.push({
      value,
      mmPos,
      label,
      showLabel: passesStride,
    });
  }

  // Collision check against origin "0" and adjacent visible labels in screen pixels
  const originCoordPx =
    (axis === 'x' ? config.originMm.x : config.originMm.y) * pxPerMmScaled;
  const originExclusionMin = originCoordPx - (axis === 'x' ? 22 : 16);
  const originExclusionMax = originCoordPx + (axis === 'x' ? 14 : 16);

  // Also avoid colliding with the positive arrowhead/axis name at the positive end
  const positiveEndPx =
    (axis === 'x' ? config.gridWidthMm : 0) * pxPerMmScaled;

  let lastAcceptedRightPx = -Infinity;
  // For Y axis, ticks iterate bottom (largest px) to top (smallest px)
  let lastAcceptedTopPx = Infinity;

  return rawTicks.map((tick) => {
    if (!tick.showLabel) return tick;

    const centrePx = tick.mmPos * pxPerMmScaled;
    const halfSpan =
      axis === 'x'
        ? (tick.label.length * 7.2 + 8) / 2
        : 9;

    // Collides with origin 0 label?
    if (centrePx + halfSpan > originExclusionMin && centrePx - halfSpan < originExclusionMax) {
      return { ...tick, showLabel: false };
    }

    // Collides with axis arrow/name at the very tip?
    if (axis === 'x' && centrePx + halfSpan > positiveEndPx - 12) {
      return { ...tick, showLabel: false };
    }
    if (axis === 'y' && centrePx - halfSpan < positiveEndPx + 14) {
      return { ...tick, showLabel: false };
    }

    if (axis === 'x') {
      if (centrePx - halfSpan < lastAcceptedRightPx + 4) {
        return { ...tick, showLabel: false };
      }
      lastAcceptedRightPx = centrePx + halfSpan;
    } else {
      if (centrePx + halfSpan > lastAcceptedTopPx - 4) {
        return { ...tick, showLabel: false };
      }
      lastAcceptedTopPx = centrePx - halfSpan;
    }

    return tick;
  });
}

export function snapGraphPointToGrid(
  point: GraphPoint,
  config: Pick<GraphPageConfig, 'originMm' | 'scaleX' | 'scaleY' | 'minorStepMm'>,
): GraphPoint {
  const mm = graphToMm(point, {
    originXmm: config.originMm.x,
    originYmm: config.originMm.y,
    scaleX: config.scaleX,
    scaleY: config.scaleY,
  });
  const step = config.minorStepMm > 0 ? config.minorStepMm : 2;
  const snappedMm = {
    xMm: Math.round(mm.xMm / step) * step,
    yMm: Math.round(mm.yMm / step) * step,
  };
  const snappedGraph = mmToGraph(snappedMm, {
    originXmm: config.originMm.x,
    originYmm: config.originMm.y,
    scaleX: config.scaleX,
    scaleY: config.scaleY,
  });
  return {
    x: Number(snappedGraph.x.toFixed(6)),
    y: Number(snappedGraph.y.toFixed(6)),
  };
}

export function computeCalibratedPxPerMm(
  oldPxPerMm: number,
  measuredMmInput: string | number,
): ValidationResult<number> {
  const raw =
    typeof measuredMmInput === 'string' ? measuredMmInput.trim() : String(measuredMmInput);
  if (!raw) {
    return {
      ok: false,
      error: 'Enter the length you measured with your ruler in millimetres.',
    };
  }
  const measuredMm = Number(raw);
  if (!Number.isFinite(measuredMm) || measuredMm <= 0) {
    return {
      ok: false,
      error: 'Measured length must be a positive number in millimetres (for example, 98.5).',
    };
  }
  if (measuredMm < 10 || measuredMm > 1000) {
    return {
      ok: false,
      error: 'Please check your measurement: a 100 mm calibration line should measure between 10 mm and 1000 mm.',
    };
  }
  return {
    ok: true,
    value: (oldPxPerMm * 100) / measuredMm,
  };
}

export function nextPointLabel(objects: PageObject[]): string {
  const existing = new Set(
    objects
      .filter((o) => o.kind === 'point')
      .map((o) => o.label.trim().toUpperCase()),
  );
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let round = 0; round < 10; round++) {
    for (let i = 0; i < alphabet.length; i++) {
      const candidate = round === 0 ? alphabet[i] : `${alphabet[i]}${round}`;
      if (!existing.has(candidate)) {
        return candidate;
      }
    }
  }
  return `P${objects.length + 1}`;
}
