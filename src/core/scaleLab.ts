import {
  formatCleanNumber,
  formatScaleLabel,
  type ValidationResult,
} from './scalesAndAxes';
import type { AxisScale, PlottedPointObject } from './types';

export type ScaleFitStatus = 'Too large' | 'Suitable' | 'Too small';

export interface ScaleLabRange {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface AxisScaleEvaluation {
  axis: 'x' | 'y';
  unitsPerCm: number;
  scale: AxisScale;
  scaleLabel: string;
  neededCm: number;
  negNeededCm: number;
  posNeededCm: number;
  gridCm: number;
  fits: boolean;
  isRecommended: boolean;
  status: ScaleFitStatus;
  reason: string;
  coveragePct: number;
  recommendedOriginMm: number; // origin coordinate along this axis in grid-area mm
  visibleMin: number;
  visibleMax: number;
}

export interface ScaleLabAxisReport {
  axis: 'x' | 'y';
  dataMin: number;
  dataMax: number;
  spanUnits: number;
  gridCm: number;
  majorStepCm: number;
  rawMinUnitsPerCm: number;
  recommended: AxisScaleEvaluation;
  candidates: AxisScaleEvaluation[];
}

export interface ScaleLabAnalysis {
  range: ScaleLabRange;
  gridWidthMm: number;
  gridHeightMm: number;
  majorStepMm: number;
  xReport: ScaleLabAxisReport;
  yReport: ScaleLabAxisReport;
}

const MANTISSAS = [1, 2, 2.5, 5] as const;

function cleanPow10(coeff: number, exp: number): number {
  const raw = coeff * Math.pow(10, exp);
  return Number(raw.toPrecision(8));
}

export function generateAllowedUnitsPerCmList(minExp = -3, maxExp = 6): number[] {
  const values: number[] = [];
  for (let exp = minExp; exp <= maxExp; exp++) {
    for (const m of MANTISSAS) {
      values.push(cleanPow10(m, exp));
    }
  }
  return values;
}

export function unitsPerCmToAxisScale(unitsPerCm: number): AxisScale {
  const exp = Math.floor(Math.log10(unitsPerCm) + 1e-9);
  const mantissa = unitsPerCm / Math.pow(10, exp);

  if (Math.abs(mantissa - 2.5) < 1e-5) {
    return { cm: 2, units: cleanPow10(5, exp) };
  }
  if (Math.abs(mantissa - 5) < 1e-5 && unitsPerCm < 1) {
    return { cm: 2, units: cleanPow10(1, exp + 1) };
  }
  return { cm: 1, units: unitsPerCm };
}

export function validateScaleLabRange(
  xMinInput: string | number,
  xMaxInput: string | number,
  yMinInput: string | number,
  yMaxInput: string | number,
): ValidationResult<ScaleLabRange> {
  const fields = [
    { name: 'X minimum', raw: xMinInput },
    { name: 'X maximum', raw: xMaxInput },
    { name: 'Y minimum', raw: yMinInput },
    { name: 'Y maximum', raw: yMaxInput },
  ];

  const parsed: number[] = [];
  for (const f of fields) {
    const str = typeof f.raw === 'string' ? f.raw.trim() : String(f.raw);
    if (!str) {
      return {
        ok: false,
        error: `${f.name} cannot be blank. Enter numeric minimum and maximum values for both X and Y.`,
      };
    }
    const num = Number(str);
    if (!Number.isFinite(num)) {
      return {
        ok: false,
        error: `${f.name} must be a valid number.`,
      };
    }
    parsed.push(num);
  }

  const [xMin, xMax, yMin, yMax] = parsed;

  if (xMin >= xMax) {
    return {
      ok: false,
      error: `X minimum (${formatCleanNumber(xMin)}) must be less than X maximum (${formatCleanNumber(xMax)}).`,
    };
  }

  if (yMin >= yMax) {
    return {
      ok: false,
      error: `Y minimum (${formatCleanNumber(yMin)}) must be less than Y maximum (${formatCleanNumber(yMax)}).`,
    };
  }

  return {
    ok: true,
    value: { xMin, xMax, yMin, yMax },
  };
}

export function extractRangeFromPlottedPoints(
  points: PlottedPointObject[],
): ValidationResult<ScaleLabRange & { padded: boolean }> {
  if (points.length === 0) {
    return {
      ok: false,
      error: 'There are no plotted points on the graph yet. Plot points first or type a minimum and maximum range.',
    };
  }

  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;

  for (const pt of points) {
    if (pt.x < xMin) xMin = pt.x;
    if (pt.x > xMax) xMax = pt.x;
    if (pt.y < yMin) yMin = pt.y;
    if (pt.y > yMax) yMax = pt.y;
  }

  let padded = false;
  if (xMin >= xMax) {
    xMin -= 1;
    xMax += 1;
    padded = true;
  }
  if (yMin >= yMax) {
    yMin -= 1;
    yMax += 1;
    padded = true;
  }

  return {
    ok: true,
    value: { xMin, xMax, yMin, yMax, padded },
  };
}

function chooseMajorGridlineOriginCm(
  axis: 'x' | 'y',
  reqNegCm: number,
  reqPosCm: number,
  gridCm: number,
  majorStepCm: number,
): { fits: boolean; originCm: number } {
  const startDistCm = axis === 'x' ? reqNegCm : reqPosCm;
  const endDistCm = axis === 'x' ? reqPosCm : reqNegCm;

  const minOriginCm = Math.ceil((startDistCm - 1e-9) / majorStepCm) * majorStepCm;
  const maxOriginCm = Math.floor((gridCm - endDistCm + 1e-9) / majorStepCm) * majorStepCm;

  if (minOriginCm > maxOriginCm + 1e-9 || maxOriginCm < -1e-9 || minOriginCm > gridCm + 1e-9) {
    // Best effort clamped origin for previewing overflow on "Too large" scales
    const fallback = Math.max(
      0,
      Math.min(gridCm, Math.round((gridCm / 2) / majorStepCm) * majorStepCm),
    );
    return { fits: false, originCm: fallback };
  }

  const boundedMin = Math.max(0, minOriginCm);
  const boundedMax = Math.min(gridCm, maxOriginCm);
  if (boundedMin > boundedMax + 1e-9) {
    return { fits: false, originCm: 0 };
  }

  const totalUsedCm = startDistCm + endDistCm;
  const slackCm = Math.max(0, gridCm - totalUsedCm);
  const idealOriginCm = startDistCm + slackCm / 2;

  let bestOriginCm = boundedMin;
  let bestDist = Infinity;
  const count = Math.round((boundedMax - boundedMin) / majorStepCm);
  for (let i = 0; i <= count; i++) {
    const cand = boundedMin + i * majorStepCm;
    const dist = Math.abs(cand - idealOriginCm);
    // Prefer slightly smaller index on exact ties (e.g. 8 cm on 18 cm, 12 cm on 26 cm)
    if (dist < bestDist - 1e-9) {
      bestDist = dist;
      bestOriginCm = cand;
    }
  }

  return {
    fits: true,
    originCm: Math.round(bestOriginCm * 1000) / 1000,
  };
}

export function evaluateAxisCandidate(
  axis: 'x' | 'y',
  dataMin: number,
  dataMax: number,
  gridCm: number,
  majorStepCm: number,
  unitsPerCm: number,
  isRecommended: boolean,
): AxisScaleEvaluation {
  const scale = unitsPerCmToAxisScale(unitsPerCm);
  const scaleLabel = formatScaleLabel(scale);

  const negNeededCm = Math.max(0, -dataMin) / unitsPerCm;
  const posNeededCm = Math.max(0, dataMax) / unitsPerCm;
  const neededCm = negNeededCm + posNeededCm;
  const coveragePct = gridCm > 0 ? (neededCm / gridCm) * 100 : 0;

  const placement = chooseMajorGridlineOriginCm(
    axis,
    negNeededCm,
    posNeededCm,
    gridCm,
    majorStepCm,
  );

  const originCm = placement.originCm;
  const originMm = Math.round(originCm * 10 * 1000) / 1000;
  const visibleMin =
    axis === 'x'
      ? -originCm * unitsPerCm
      : -(gridCm - originCm) * unitsPerCm;
  const visibleMax =
    axis === 'x'
      ? (gridCm - originCm) * unitsPerCm
      : originCm * unitsPerCm;

  let status: ScaleFitStatus;
  let reason: string;

  if (!placement.fits) {
    status = 'Too large';
    if (neededCm > gridCm + 1e-9) {
      reason = `Needs ${neededCm.toFixed(1)} cm, exceeding the ${gridCm.toFixed(1)} cm ${axis === 'x' ? 'grid width' : 'grid height'}.`;
    } else {
      reason = `Needs ${neededCm.toFixed(1)} cm, which cannot fit with the origin on a ${majorStepCm} cm major gridline.`;
    }
  } else if (isRecommended) {
    status = 'Suitable';
    reason = `Recommended: uses ${neededCm.toFixed(1)} cm of ${gridCm.toFixed(1)} cm (${Math.round(coveragePct)}%) with the origin on a major gridline.`;
  } else if (coveragePct >= 50) {
    status = 'Suitable';
    reason = `Fits comfortably using ${neededCm.toFixed(1)} cm (${Math.round(coveragePct)}% of grid), though slightly more compact than the widest fit.`;
  } else {
    status = 'Too small';
    reason = `Uses only ${neededCm.toFixed(1)} cm (${Math.round(coveragePct)}% of ${gridCm.toFixed(1)} cm); points would appear cramped.`;
  }

  return {
    axis,
    unitsPerCm,
    scale,
    scaleLabel,
    neededCm,
    negNeededCm,
    posNeededCm,
    gridCm,
    fits: placement.fits,
    isRecommended,
    status,
    reason,
    coveragePct,
    recommendedOriginMm: originMm,
    visibleMin,
    visibleMax,
  };
}

export function analyzeAxisScale(
  axis: 'x' | 'y',
  dataMin: number,
  dataMax: number,
  gridCm: number,
  majorStepCm: number,
): ScaleLabAxisReport {
  const spanUnits = dataMax - dataMin;
  const negUnits = Math.max(0, -dataMin);
  const posUnits = Math.max(0, dataMax);
  const rawMinUnitsPerCm = (negUnits + posUnits) / gridCm;

  const allowed = generateAllowedUnitsPerCmList(-3, 6);
  let recIdx = allowed.findIndex((u) => {
    const negCm = negUnits / u;
    const posCm = posUnits / u;
    return chooseMajorGridlineOriginCm(axis, negCm, posCm, gridCm, majorStepCm).fits;
  });

  if (recIdx < 0) {
    recIdx = allowed.length - 1;
  }

  const startIdx = Math.max(0, recIdx - 2);
  const endIdx = Math.min(allowed.length - 1, recIdx + 3);

  const candidates: AxisScaleEvaluation[] = [];
  for (let i = startIdx; i <= endIdx; i++) {
    candidates.push(
      evaluateAxisCandidate(
        axis,
        dataMin,
        dataMax,
        gridCm,
        majorStepCm,
        allowed[i],
        i === recIdx,
      ),
    );
  }

  const recommended =
    candidates.find((c) => c.isRecommended) ??
    evaluateAxisCandidate(
      axis,
      dataMin,
      dataMax,
      gridCm,
      majorStepCm,
      allowed[recIdx],
      true,
    );

  return {
    axis,
    dataMin,
    dataMax,
    spanUnits,
    gridCm,
    majorStepCm,
    rawMinUnitsPerCm,
    recommended,
    candidates,
  };
}

export function analyzeScaleLab(
  range: ScaleLabRange,
  gridWidthMm: number,
  gridHeightMm: number,
  majorStepMm = 20,
): ScaleLabAnalysis {
  const gridWidthCm = gridWidthMm / 10;
  const gridHeightCm = gridHeightMm / 10;
  const majorStepCm = majorStepMm / 10;

  return {
    range,
    gridWidthMm,
    gridHeightMm,
    majorStepMm,
    xReport: analyzeAxisScale('x', range.xMin, range.xMax, gridWidthCm, majorStepCm),
    yReport: analyzeAxisScale('y', range.yMin, range.yMax, gridHeightCm, majorStepCm),
  };
}
