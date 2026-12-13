import { all, create, type MathNode } from 'mathjs';
import { getMmPerUnit } from './coordinates';
import { normaliseEquationInput, parseEquation } from './equations';
import { formatCleanNumber } from './scalesAndAxes';
import type { AngleUnit, AxisScale } from './types';

const math = create(all, {});

export interface AnalysisFormattedValue {
  value: number;
  text: string;
  rawText: string;
  latex: string;
  exact: boolean;
}

export interface AnalysisPoint {
  x: number;
  y: number;
}

export interface StationaryPointInfo {
  x: number;
  y: number;
  kind: 'local-maximum' | 'local-minimum' | 'stationary-inflection';
}

export type EquationAnalysisResult =
  | {
      kind: 'vertical';
      xConstant: number;
      gradientType: 'undefined';
      xIntercept: AnalysisPoint;
      yIntercept: AnalysisPoint | null;
      yInterceptNote: string;
      canonicalEquation: string;
      canonicalLatex: string;
      working: string[];
    }
  | {
      kind: 'linear';
      m: number;
      c: number;
      gradientType: 'positive' | 'negative' | 'zero';
      yIntercept: AnalysisPoint;
      xIntercept: AnalysisPoint | null;
      xInterceptNote: string;
      canonicalEquation: string;
      canonicalLatex: string;
      working: string[];
    }
  | {
      kind: 'quadratic';
      a: number;
      b: number;
      c: number;
      discriminant: number;
      hasRealRoots: boolean;
      roots: number[];
      rootsNote: string;
      yIntercept: AnalysisPoint;
      turningPoint: {
        x: number;
        y: number;
        extremum: 'minimum' | 'maximum';
      };
      axisOfSymmetryX: number;
      canonicalEquation: string;
      canonicalLatex: string;
      working: string[];
    }
  | {
      kind: 'cubic';
      a: number;
      b: number;
      c: number;
      d: number;
      roots: number[];
      rootsNote: string;
      yIntercept: AnalysisPoint;
      stationaryPoints: StationaryPointInfo[];
      stationaryNote: string;
      inflectionPoint: AnalysisPoint;
      canonicalEquation: string;
      canonicalLatex: string;
      working: string[];
    }
  | {
      kind: 'general';
      yIntercept: AnalysisPoint | null;
      note: string;
    }
  | {
      kind: 'invalid';
      error: string;
    };

export interface TwoPointGradientResult {
  p1: AnalysisPoint;
  p2: AnalysisPoint;
  dx: number;
  dy: number;
  gradient: number | null;
  kind: 'positive' | 'negative' | 'zero' | 'undefined';
  formulaText: string;
  shortText: string;
}

export interface TangentNormalResult {
  ok: true;
  point: AnalysisPoint;
  tangentSlope: number | null; // null => vertical tangent
  normalSlope: number | null; // null => vertical normal (when tangent is horizontal)
  tangentEquation: string;
  tangentLatex: string;
  normalEquation: string;
  normalLatex: string;
  tangentIsVertical: boolean;
  normalIsVertical: boolean;
  scalesEqual: boolean;
  mmPerUnitX: number;
  mmPerUnitY: number;
  scaleNote: string;
}

export type TangentNormalComputed =
  | TangentNormalResult
  | {
      ok: false;
      error: string;
    };

function cleanZero(v: number): number {
  return Math.abs(v) < 1e-11 ? 0 : v;
}

export function formatExactOrApprox(val: number): AnalysisFormattedValue {
  const v = cleanZero(val);
  // Treat up to 4 clean terminating decimal places (e.g. -1.5, 2.5, -0.25, 0.75, 0.125, 0.0625) as exact
  const scaled4 = v * 10000;
  if (Math.abs(scaled4 - Math.round(scaled4)) < 1e-8) {
    const exactNum = cleanZero(Math.round(scaled4) / 10000);
    const txt = formatCleanNumber(exactNum);
    return {
      value: exactNum,
      text: txt,
      rawText: txt,
      latex: txt,
      exact: true,
    };
  }

  const rounded3 = cleanZero(Number(v.toFixed(3)));
  const raw3 = rounded3 === 0 ? '0.000' : rounded3.toFixed(3);
  return {
    value: v,
    text: `≈ ${raw3}`,
    rawText: raw3,
    latex: `\\approx ${raw3}`,
    exact: false,
  };
}

export function formatPointText(pt: AnalysisPoint): string {
  const fx = formatExactOrApprox(pt.x);
  const fy = formatExactOrApprox(pt.y);
  if (fx.exact && fy.exact) {
    return `(${fx.rawText}, ${fy.rawText})`;
  }
  return `≈ (${fx.rawText}, ${fy.rawText})`;
}

export function formatPointLatex(pt: AnalysisPoint): string {
  const fx = formatExactOrApprox(pt.x);
  const fy = formatExactOrApprox(pt.y);
  if (fx.exact && fy.exact) {
    return `\\left(${fx.rawText},\\; ${fy.rawText}\\right)`;
  }
  return `\\approx \\left(${fx.rawText},\\; ${fy.rawText}\\right)`;
}

function makeScalarScope(angleUnit: AngleUnit): Record<string, unknown> {
  const toRad = (v: number) => (angleUnit === 'deg' ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (angleUnit === 'deg' ? (v * 180) / Math.PI : v);
  return {
    pi: Math.PI,
    e: Math.E,
    tau: Math.PI * 2,
    phi: (1 + Math.sqrt(5)) / 2,
    sin: (v: number) => Math.sin(toRad(v)),
    cos: (v: number) => Math.cos(toRad(v)),
    tan: (v: number) => Math.tan(toRad(v)),
    asin: (v: number) => fromRad(Math.asin(v)),
    acos: (v: number) => fromRad(Math.acos(v)),
    atan: (v: number) => fromRad(Math.atan(v)),
    ln: (v: number) => Math.log(v),
    log: (v: number, b?: number) => (b !== undefined ? Math.log(v) / Math.log(b) : Math.log10(v)),
    sqrt: (v: number) => Math.sqrt(v),
    cbrt: (v: number) => Math.cbrt(v),
    abs: (v: number) => Math.abs(v),
    exp: (v: number) => Math.exp(v),
  };
}

function addPolys(a: number[], b: number[]): number[] {
  const len = Math.max(a.length, b.length);
  const out = new Array<number>(len).fill(0);
  for (let i = 0; i < len; i++) {
    out[i] = (a[i] ?? 0) + (b[i] ?? 0);
  }
  return out;
}

function subPolys(a: number[], b: number[]): number[] {
  const len = Math.max(a.length, b.length);
  const out = new Array<number>(len).fill(0);
  for (let i = 0; i < len; i++) {
    out[i] = (a[i] ?? 0) - (b[i] ?? 0);
  }
  return out;
}

function mulPolys(a: number[], b: number[]): number[] | null {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] += a[i] * b[j];
    }
  }
  for (let i = 4; i < out.length; i++) {
    if (Math.abs(out[i]) > 1e-11) return null;
  }
  return trimPoly(out);
}

function trimPoly(coeffs: number[]): number[] {
  const copy = [...coeffs];
  while (copy.length > 1 && Math.abs(copy[copy.length - 1]) <= 1e-11) {
    copy.pop();
  }
  return copy.map((v) => cleanZero(v));
}

function containsX(node: MathNode): boolean {
  let found = false;
  node.traverse((c, _p, parent) => {
    if (c.type === 'SymbolNode') {
      const isFnCall =
        parent &&
        parent.type === 'FunctionNode' &&
        (parent as unknown as { fn: MathNode }).fn === c;
      if (!isFnCall) {
        const name = (c as unknown as { name: string }).name.toLowerCase();
        if (name === 'x') found = true;
      }
    }
  });
  return found;
}

/**
 * Extracts exact polynomial coefficients `[c0, c1, c2, c3]` (c0 + c1*x + c2*x^2 + c3*x^3)
 * directly from a parsed MathNode when the expression is a polynomial in x of degree <= 3.
 */
function extractPolyCoeffsFromNode(
  node: MathNode,
  angleUnit: AngleUnit,
): number[] | null {
  if (node.type === 'ConstantNode') {
    const val = Number((node as unknown as { value: unknown }).value);
    return Number.isFinite(val) ? [val] : null;
  }

  if (node.type === 'SymbolNode') {
    const name = (node as unknown as { name: string }).name.toLowerCase();
    if (name === 'x') return [0, 1];
    if (name === 'pi') return [Math.PI];
    if (name === 'e') return [Math.E];
    if (name === 'tau') return [Math.PI * 2];
    if (name === 'phi') return [(1 + Math.sqrt(5)) / 2];
    return null;
  }

  if (node.type === 'ParenthesisNode') {
    return extractPolyCoeffsFromNode(
      (node as unknown as { content: MathNode }).content,
      angleUnit,
    );
  }

  if (node.type === 'FunctionNode') {
    const fnNode = node as unknown as { args: MathNode[] };
    if (fnNode.args.some((a) => containsX(a))) return null;
    try {
      const val = Number(node.compile().evaluate(makeScalarScope(angleUnit)));
      return Number.isFinite(val) ? [val] : null;
    } catch {
      return null;
    }
  }

  if (node.type === 'OperatorNode') {
    const op = node as unknown as { op: string; args: MathNode[]; fn?: string };
    if (op.op === '-' && op.args.length === 1) {
      const a = extractPolyCoeffsFromNode(op.args[0], angleUnit);
      return a ? trimPoly(a.map((v) => -v)) : null;
    }
    if (op.op === '+' && op.args.length === 1) {
      return extractPolyCoeffsFromNode(op.args[0], angleUnit);
    }
    if (op.args.length !== 2) return null;

    const left = extractPolyCoeffsFromNode(op.args[0], angleUnit);
    const right = extractPolyCoeffsFromNode(op.args[1], angleUnit);
    if (!left || !right) return null;

    if (op.op === '+') return trimPoly(addPolys(left, right));
    if (op.op === '-') return trimPoly(subPolys(left, right));
    if (op.op === '*') return mulPolys(left, right);
    if (op.op === '/') {
      const den = trimPoly(right);
      if (den.length !== 1 || Math.abs(den[0]) < 1e-12) return null;
      return trimPoly(left.map((v) => v / den[0]));
    }
    if (op.op === '^') {
      const exp = trimPoly(right);
      if (exp.length !== 1) return null;
      const n = exp[0];
      if (!Number.isInteger(n) || n < 0 || n > 3) return null;
      let acc: number[] | null = [1];
      for (let i = 0; i < n; i++) {
        if (!acc) return null;
        acc = mulPolys(acc, left);
      }
      return acc ? trimPoly(acc) : null;
    }
  }

  return null;
}

function formatCoeffTerm(coeff: number, power: number, isFirst: boolean): string | null {
  const c = cleanZero(coeff);
  if (c === 0) return null;
  const sign = c < 0 ? (isFirst ? '-' : ' - ') : isFirst ? '' : ' + ';
  const absC = Math.abs(c);
  const absTxt = formatExactOrApprox(absC).text.replace(/^≈ /, '');

  if (power === 0) {
    return `${sign}${absTxt}`;
  }
  const xPart = power === 1 ? 'x' : power === 2 ? 'x²' : 'x³';
  if (Math.abs(absC - 1) < 1e-9) {
    return `${sign}${xPart}`;
  }
  return `${sign}${absTxt}${xPart}`;
}

function formatCoeffTermLatex(coeff: number, power: number, isFirst: boolean): string | null {
  const c = cleanZero(coeff);
  if (c === 0) return null;
  const sign = c < 0 ? (isFirst ? '-' : ' - ') : isFirst ? '' : ' + ';
  const absC = Math.abs(c);
  const fmt = formatExactOrApprox(absC);
  const absNumStr = fmt.rawText;
  const approxPrefix = !fmt.exact && isFirst ? '\\approx ' : '';

  if (power === 0) {
    return `${approxPrefix}${sign}${absNumStr}`;
  }
  const xPart = power === 1 ? 'x' : power === 2 ? 'x^2' : 'x^3';
  if (Math.abs(absC - 1) < 1e-9) {
    return `${sign}${xPart}`;
  }
  return `${sign}${absNumStr}${xPart}`;
}

export function formatPolynomialEquation(coeffsDesc: number[]): {
  text: string;
  latex: string;
} {
  // coeffsDesc: e.g. [m, c] or [a, b, c] or [a, b, c, d]
  const deg = coeffsDesc.length - 1;
  const partsText: string[] = [];
  const partsLatex: string[] = [];
  let allExact = true;

  for (let i = 0; i < coeffsDesc.length; i++) {
    const c = cleanZero(coeffsDesc[i]);
    if (c === 0) continue;
    const absFmt = formatExactOrApprox(Math.abs(c));
    if (!absFmt.exact) allExact = false;
    const power = deg - i;
    const isFirst = partsText.length === 0;
    const t = formatCoeffTerm(coeffsDesc[i], power, isFirst);
    const lx = formatCoeffTermLatex(coeffsDesc[i], power, isFirst);
    if (t !== null && lx !== null) {
      partsText.push(t);
      partsLatex.push(lx);
    }
  }
  if (partsText.length === 0) {
    return { text: 'y = 0', latex: 'y = 0' };
  }
  const eqSign = allExact ? '=' : '≈';
  const eqLatex = allExact ? '=' : '\\approx';
  return {
    text: `y ${eqSign} ${partsText.join('')}`,
    latex: `y ${eqLatex} ${partsLatex.join('').replace(/^\\approx\s*/, '')}`,
  };
}

function solveCubicRealRoots(a: number, b: number, c: number, d: number, stationaryXs: number[]): number[] {
  const f = (x: number) => ((a * x + b) * x + c) * x + d;
  const fp = (x: number) => (3 * a * x + 2 * b) * x + c;

  const roots: number[] = [];
  const pushRoot = (r: number) => {
    const cr = cleanZero(r);
    if (!roots.some((existing) => Math.abs(existing - cr) < 1e-6)) {
      roots.push(cr);
    }
  };

  // Explicit check at x = 0 and at each stationary point (handles repeated/double/triple roots cleanly)
  if (Math.abs(f(0)) < 1e-11) pushRoot(0);
  for (const sx of stationaryXs) {
    if (Math.abs(f(sx)) < 1e-9) {
      pushRoot(sx);
    }
  }

  // Compute safe outer brackets beyond all stationary points where cubic's sign matches its asymptotic ends
  const baseRadius = Math.max(
    10,
    1 + (Math.abs(b) + Math.abs(c) + Math.abs(d)) / Math.max(1e-12, Math.abs(a)),
    ...stationaryXs.map((sx) => Math.abs(sx) + 2),
  );

  let leftBound = -baseRadius;
  for (let i = 0; i < 40; i++) {
    const fl = f(leftBound);
    // As x -> -inf, sign(f(x)) = -sign(a)
    if (fl * -a > 0) break;
    leftBound *= 2;
  }

  let rightBound = baseRadius;
  for (let i = 0; i < 40; i++) {
    const fr = f(rightBound);
    // As x -> +inf, sign(f(x)) = +sign(a)
    if (fr * a > 0) break;
    rightBound *= 2;
  }

  const criticalSorted = [...stationaryXs].sort((x1, x2) => x1 - x2);
  const knots = [leftBound, ...criticalSorted, rightBound];

  const bisectAndPolish = (loStart: number, hiStart: number): number => {
    let lo = loStart;
    let hi = hiStart;
    let flo = f(lo);
    let x = 0.5 * (lo + hi);
    for (let iter = 0; iter < 90; iter++) {
      const fx = f(x);
      if (Math.abs(fx) < 1e-14 || Math.abs(hi - lo) < 1e-14) break;
      if (flo * fx <= 0) {
        hi = x;
      } else {
        lo = x;
        flo = fx;
      }
      const dfx = fp(x);
      let nextX = Math.abs(dfx) > 1e-12 ? x - fx / dfx : 0.5 * (lo + hi);
      if (!(nextX > lo && nextX < hi)) {
        nextX = 0.5 * (lo + hi);
      }
      x = nextX;
    }
    return x;
  };

  for (let i = 0; i < knots.length - 1; i++) {
    const l = knots[i];
    const r = knots[i + 1];
    if (r - l <= 1e-12) continue;
    const fl = f(l);
    const fr = f(r);
    if (Math.abs(fl) < 1e-10) pushRoot(l);
    if (Math.abs(fr) < 1e-10) pushRoot(r);
    if ((fl > 0 && fr < 0) || (fl < 0 && fr > 0)) {
      pushRoot(bisectAndPolish(l, r));
    }
  }

  return roots.sort((x1, x2) => x1 - x2);
}

export function analyseEquation(
  rawExpression: string,
  angleUnit: AngleUnit = 'deg',
): EquationAnalysisResult {
  const parsed = parseEquation(rawExpression, angleUnit);
  if (!parsed.ok) {
    return { kind: 'invalid', error: parsed.error };
  }

  // 1. Vertical line: x = k
  if (parsed.kind === 'vertical-x') {
    const k = cleanZero(parsed.xConstant);
    const kFmt = formatExactOrApprox(k);
    const liesOnYAxis = Math.abs(k) < 1e-11;
    return {
      kind: 'vertical',
      xConstant: k,
      gradientType: 'undefined',
      xIntercept: { x: k, y: 0 },
      yIntercept: liesOnYAxis ? { x: 0, y: 0 } : null,
      yInterceptNote: liesOnYAxis
        ? 'All points on the Y-axis (x = 0)'
        : 'None (parallel to the Y-axis)',
      canonicalEquation: `x = ${kFmt.text.replace(/^≈ /, '')}`,
      canonicalLatex: `x = ${kFmt.rawText}`,
      working: [
        `Vertical line equation: x = ${kFmt.text}.`,
        'Between any two points on this line, change in x = 0.',
        'Gradient = change in y / change in x = change in y / 0 -> undefined.',
        `X-intercept: (${kFmt.rawText}, 0).`,
        liesOnYAxis
          ? 'This line coincides with the Y-axis.'
          : 'This line never crosses the Y-axis (no y-intercept).',
      ],
    };
  }

  // 2. Implicit linear: ax + by = c => y = (-a/b)x + c/b
  if (parsed.kind === 'linear-implicit' && parsed.linearCoeffs) {
    const { a, b, c } = parsed.linearCoeffs;
    const m = cleanZero(-a / b);
    const cVal = cleanZero(c / b);
    const { text, latex } = formatPolynomialEquation([m, cVal]);
    const isZero = Math.abs(m) < 1e-11;
    const xInt = !isZero ? { x: cleanZero(-cVal / m), y: 0 } : null;
    const mFmt = formatExactOrApprox(m);
    const cFmt = formatExactOrApprox(cVal);
    const xIntFmt = xInt ? formatExactOrApprox(xInt.x) : null;

    return {
      kind: 'linear',
      m,
      c: cVal,
      gradientType: isZero ? 'zero' : m > 0 ? 'positive' : 'negative',
      yIntercept: { x: 0, y: cVal },
      xIntercept: xInt,
      xInterceptNote: xIntFmt
        ? `(${xIntFmt.rawText}, 0)`
        : Math.abs(cVal) < 1e-11
          ? 'All points on the X-axis (y = 0)'
          : 'None (parallel to the X-axis)',
      canonicalEquation: text,
      canonicalLatex: latex,
      working: [
        `Rearrange ${rawExpression.trim()} into y = mx + c -> ${text}.`,
        `Gradient m = ${mFmt.text}${isZero ? ' (horizontal line)' : ''}.`,
        `Y-intercept (set x = 0): y = ${cFmt.text} -> (0, ${cFmt.rawText}).`,
        xIntFmt
          ? `X-intercept (set y = 0): ${mFmt.rawText}x + (${cFmt.rawText}) = 0 -> x = ${xIntFmt.text} -> (${xIntFmt.rawText}, 0).`
          : 'Since m = 0, y stays constant so there is no single x-intercept.',
      ],
    };
  }

  if (parsed.kind === 'circle') {
    const bothY = parsed.evaluateBothY(0);
    const yInt = bothY ? { x: 0, y: cleanZero(bothY[1]) } : null;
    return {
      kind: 'general',
      yIntercept: yInt,
      note: `Circle with centre (${formatExactOrApprox(parsed.cx).rawText}, ${formatExactOrApprox(parsed.cy).rawText}) and radius ${formatExactOrApprox(parsed.r).rawText}. Looks circular only when X and Y scales are equal.`,
    };
  }

  if (parsed.kind === 'piecewise') {
    const y0 = parsed.evaluateY(0);
    return {
      kind: 'general',
      yIntercept: y0 !== null ? { x: 0, y: cleanZero(y0) } : null,
      note: `Piecewise function (${parsed.branches.length} branches): use Trace or Gradient directly on the graph.`,
    };
  }

  if (parsed.kind === 'parametric') {
    return {
      kind: 'general',
      yIntercept: null,
      note: `Parametric curve (${formatExactOrApprox(parsed.tMin).rawText} ≤ t ≤ ${formatExactOrApprox(parsed.tMax).rawText}).`,
    };
  }

  if (parsed.kind === 'inequality') {
    const y0 = parsed.evaluateY(0);
    return {
      kind: 'general',
      yIntercept: y0 !== null ? { x: 0, y: cleanZero(y0) } : null,
      note: `Inequality (${parsed.strict ? 'dashed boundary' : 'solid boundary'}). Use the Equations panel to toggle Required vs Unwanted shading.`,
    };
  }

  // 3. Explicit y = f(x) -> try AST polynomial extraction up to degree 3
  const norm = normaliseEquationInput(rawExpression);
  const parts = norm.split('=');
  const rhsRaw =
    parts.length === 1
      ? parts[0].trim()
      : parts[0].trim().toLowerCase() === 'y'
        ? parts[1].trim()
        : parts[0].trim();

  let polyCoeffs: number[] | null = null;
  try {
    const ast = math.parse(rhsRaw);
    polyCoeffs = extractPolyCoeffsFromNode(ast, angleUnit);
  } catch {
    polyCoeffs = null;
  }

  if (polyCoeffs) {
    const trimmed = trimPoly(polyCoeffs);
    const c0 = trimmed[0] ?? 0;
    const c1 = trimmed[1] ?? 0;
    const c2 = trimmed[2] ?? 0;
    const c3 = trimmed[3] ?? 0;

    // Cubic (c3 != 0)
    if (Math.abs(c3) > 1e-11) {
      const a = c3;
      const b = c2;
      const c = c1;
      const d = c0;
      const f = (x: number) => cleanZero(((a * x + b) * x + c) * x + d);

      // Stationary points: f'(x) = 3ax^2 + 2bx + c = 0
      const qa = 3 * a;
      const qb = 2 * b;
      const qc = c;
      const derivDisc = cleanZero(qb * qb - 4 * qa * qc);

      const stationaryPoints: StationaryPointInfo[] = [];
      if (derivDisc > 1e-11) {
        const sqrtD = Math.sqrt(derivDisc);
        const xs = [(-qb - sqrtD) / (2 * qa), (-qb + sqrtD) / (2 * qa)].sort((x1, x2) => x1 - x2);
        for (const sx of xs) {
          const d2 = 6 * a * sx + 2 * b;
          stationaryPoints.push({
            x: cleanZero(sx),
            y: f(sx),
            kind: d2 < -1e-11 ? 'local-maximum' : d2 > 1e-11 ? 'local-minimum' : 'stationary-inflection',
          });
        }
      } else if (Math.abs(derivDisc) <= 1e-11) {
        const sx = cleanZero(-qb / (2 * qa));
        stationaryPoints.push({
          x: sx,
          y: f(sx),
          kind: 'stationary-inflection',
        });
      }

      const infX = cleanZero(-b / (3 * a));
      const infY = f(infX);

      const roots = solveCubicRealRoots(
        a,
        b,
        c,
        d,
        stationaryPoints.map((s) => s.x),
      );

      const { text, latex } = formatPolynomialEquation([a, b, c, d]);
      const dFmt = formatExactOrApprox(d);
      const rootsText = roots.map((r) => formatExactOrApprox(r).text).join(', ');
      const stationaryText =
        stationaryPoints.length === 0
          ? 'No stationary points (f\'(x) = 0 has no real solutions).'
          : stationaryPoints
              .map(
                (sp) =>
                  `${sp.kind === 'local-maximum' ? 'Local max' : sp.kind === 'local-minimum' ? 'Local min' : 'Stationary inflection'} ${formatPointText(sp)}`,
              )
              .join('; ');

      const derivEq = formatPolynomialEquation([3 * a, 2 * b, c]).text.replace(/^y = /, "f'(x) = ");
      const secondDerivEq = formatPolynomialEquation([6 * a, 2 * b]).text.replace(
        /^y = /,
        "f''(x) = ",
      );

      return {
        kind: 'cubic',
        a,
        b,
        c,
        d,
        roots,
        rootsNote: rootsText,
        yIntercept: { x: 0, y: cleanZero(d) },
        stationaryPoints,
        stationaryNote: stationaryText,
        inflectionPoint: { x: infX, y: infY },
        canonicalEquation: text,
        canonicalLatex: latex,
        working: [
          `Cubic form: ${text}.`,
          `Y-intercept (x = 0): y = ${dFmt.text} -> (0, ${dFmt.rawText}).`,
          `First derivative: ${derivEq} = 0 -> ${stationaryText}.`,
          `Second derivative: ${secondDerivEq} = 0 -> x = ${formatExactOrApprox(infX).text}, point of inflection ${formatPointText({ x: infX, y: infY })}.`,
          `Real roots (f(x) = 0): ${rootsText}.`,
        ],
      };
    }

    // Quadratic (c2 != 0)
    if (Math.abs(c2) > 1e-11) {
      const a = c2;
      const b = c1;
      const c = c0;
      const disc = cleanZero(b * b - 4 * a * c);
      let roots: number[] = [];
      if (disc > 1e-11) {
        const sqrtD = Math.sqrt(disc);
        roots = [(-b - sqrtD) / (2 * a), (-b + sqrtD) / (2 * a)]
          .map(cleanZero)
          .sort((x1, x2) => x1 - x2);
      } else if (Math.abs(disc) <= 1e-11) {
        roots = [cleanZero(-b / (2 * a))];
      }

      const vx = cleanZero(-b / (2 * a));
      const vy = cleanZero(a * vx * vx + b * vx + c);
      const extremum = a > 0 ? 'minimum' : 'maximum';
      const { text, latex } = formatPolynomialEquation([a, b, c]);
      const discFmt = formatExactOrApprox(disc);
      const vxFmt = formatExactOrApprox(vx);
      const vyFmt = formatExactOrApprox(vy);
      const cFmt = formatExactOrApprox(c);

      const hasRealRoots = roots.length > 0;
      const rootsNote = !hasRealRoots
        ? `No real roots (discriminant Δ = ${discFmt.text} < 0; curve does not cross the X-axis).`
        : roots.length === 1
          ? `One repeated real root at x = ${formatExactOrApprox(roots[0]).text}`
          : `Roots at x = ${formatExactOrApprox(roots[0]).text} and x = ${formatExactOrApprox(roots[1]).text}`;

      return {
        kind: 'quadratic',
        a,
        b,
        c,
        discriminant: disc,
        hasRealRoots,
        roots,
        rootsNote,
        yIntercept: { x: 0, y: cleanZero(c) },
        turningPoint: { x: vx, y: vy, extremum },
        axisOfSymmetryX: vx,
        canonicalEquation: text,
        canonicalLatex: latex,
        working: [
          `Quadratic coefficients: a = ${formatExactOrApprox(a).text}, b = ${formatExactOrApprox(b).text}, c = ${cFmt.text}.`,
          `Discriminant Δ = b² − 4ac = ${discFmt.text}. ${rootsNote}`,
          `Y-intercept (x = 0): (0, ${cFmt.rawText}).`,
          `Turning point: x = −b / (2a) = ${vxFmt.text}, y = ${vyFmt.text} -> ${formatPointText({ x: vx, y: vy })} (${extremum} since a ${a > 0 ? '> 0' : '< 0'}).`,
          `Axis of symmetry: x = ${vxFmt.text}.`,
        ],
      };
    }

    // Linear (degree 0 or 1)
    const m = cleanZero(c1);
    const c = cleanZero(c0);
    const isZero = Math.abs(m) < 1e-11;
    const xInt = !isZero ? { x: cleanZero(-c / m), y: 0 } : null;
    const { text, latex } = formatPolynomialEquation([m, c]);
    const mFmt = formatExactOrApprox(m);
    const cFmt = formatExactOrApprox(c);
    const xIntFmt = xInt ? formatExactOrApprox(xInt.x) : null;

    return {
      kind: 'linear',
      m,
      c,
      gradientType: isZero ? 'zero' : m > 0 ? 'positive' : 'negative',
      yIntercept: { x: 0, y: c },
      xIntercept: xInt,
      xInterceptNote: xIntFmt
        ? `(${xIntFmt.rawText}, 0)`
        : Math.abs(c) < 1e-11
          ? 'All points on the X-axis (y = 0)'
          : 'None (parallel to the X-axis)',
      canonicalEquation: text,
      canonicalLatex: latex,
      working: [
        `Linear form y = mx + c -> ${text}.`,
        `Gradient m = ${mFmt.text}${isZero ? ' (zero gradient; horizontal line)' : ''}.`,
        `Y-intercept (set x = 0): (0, ${cFmt.rawText}).`,
        xIntFmt
          ? `X-intercept (set y = 0): ${mFmt.rawText}x + (${cFmt.rawText}) = 0 -> x = ${xIntFmt.text} -> (${xIntFmt.rawText}, 0).`
          : 'No single x-intercept (horizontal line parallel to the X-axis).',
      ],
    };
  }

  // Non-polynomial explicit curve (trig, log, rational, root, etc.)
  const y0 = parsed.evaluateY(0);
  return {
    kind: 'general',
    yIntercept: y0 !== null ? { x: 0, y: cleanZero(y0) } : null,
    note: 'General curve: use Trace, Gradient, or Tangent & Normal directly on the graph.',
  };
}

export function computeTwoPointGradient(
  p1: AnalysisPoint,
  p2: AnalysisPoint,
): TwoPointGradientResult {
  const dx = cleanZero(p2.x - p1.x);
  const dy = cleanZero(p2.y - p1.y);
  const dyFmt = formatExactOrApprox(dy);
  const dxFmt = formatExactOrApprox(dx);

  if (Math.abs(dx) < 1e-10) {
    return {
      p1,
      p2,
      dx: 0,
      dy,
      gradient: null,
      kind: 'undefined',
      formulaText: `change in y / change in x = ${dyFmt.rawText} / 0 = undefined`,
      shortText: 'undefined',
    };
  }

  if (Math.abs(dy) < 1e-10) {
    return {
      p1,
      p2,
      dx,
      dy: 0,
      gradient: 0,
      kind: 'zero',
      formulaText: `change in y / change in x = 0 / ${dxFmt.rawText} = 0`,
      shortText: '0',
    };
  }

  const gradient = cleanZero(dy / dx);
  const gFmt = formatExactOrApprox(gradient);
  return {
    p1,
    p2,
    dx,
    dy,
    gradient,
    kind: gradient > 0 ? 'positive' : 'negative',
    formulaText: `change in y / change in x = ${dyFmt.rawText} / ${dxFmt.rawText} = ${gFmt.text}`,
    shortText: gFmt.text,
  };
}

export function estimateDerivativeAt(
  rawExpression: string,
  angleUnit: AngleUnit,
  x0: number,
): number | null {
  const parsed = parseEquation(rawExpression, angleUnit);
  if (!parsed.ok) return null;
  if (parsed.kind === 'vertical-x') return null;
  if (parsed.kind === 'linear-implicit' && parsed.linearCoeffs) {
    return cleanZero(-parsed.linearCoeffs.a / parsed.linearCoeffs.b);
  }

  if (parsed.kind === 'parametric' || parsed.kind === 'inequality') {
    return null;
  }

  if (parsed.kind === 'circle') {
    const dy = parsed.evaluateY(x0);
    if (dy === null) return null;
    const denom = dy - parsed.cy;
    if (Math.abs(denom) < 1e-10) return null;
    return cleanZero(-(x0 - parsed.cx) / denom);
  }

  // Exact derivative for polynomials up to degree 3 (only for explicit-y)
  if (parsed.kind === 'explicit-y') {
    const norm = normaliseEquationInput(rawExpression);
    const parts = norm.split('=');
    const rhsRaw =
      parts.length === 1
        ? parts[0].trim()
        : parts[0].trim().toLowerCase() === 'y'
          ? parts[1].trim()
          : parts[0].trim();

    try {
      const ast = math.parse(rhsRaw);
      const poly = extractPolyCoeffsFromNode(ast, angleUnit);
      if (poly) {
        const c1 = poly[1] ?? 0;
        const c2 = poly[2] ?? 0;
        const c3 = poly[3] ?? 0;
        return cleanZero(c1 + 2 * c2 * x0 + 3 * c3 * x0 * x0);
      }
    } catch {
      // Fall through to Richardson numerical derivative
    }
  }

  const yCenter = parsed.evaluateY(x0);
  if (yCenter === null) return null;

  const h = 1e-4 * Math.max(1, Math.abs(x0));
  const yL1 = parsed.evaluateY(x0 - h);
  const yR1 = parsed.evaluateY(x0 + h);
  const yL2 = parsed.evaluateY(x0 - h * 0.5);
  const yR2 = parsed.evaluateY(x0 + h * 0.5);
  if (yL1 === null || yR1 === null || yL2 === null || yR2 === null) {
    // Try one-sided derivative at domain boundary (e.g. sqrt(x) near 0)
    if (yR1 !== null && yR2 !== null) {
      const d = (4 * (yR2 - yCenter) / (0.5 * h) - (yR1 - yCenter) / h) / 3;
      return Number.isFinite(d) && Math.abs(d) < 1e7 ? cleanZero(d) : null;
    }
    if (yL1 !== null && yL2 !== null) {
      const d = (4 * (yCenter - yL2) / (0.5 * h) - (yCenter - yL1) / h) / 3;
      return Number.isFinite(d) && Math.abs(d) < 1e7 ? cleanZero(d) : null;
    }
    return null;
  }

  const d1 = (yR1 - yL1) / (2 * h);
  const d2 = (yR2 - yL2) / h;

  // Reject sharp corners/poles where left and right slopes disagree significantly
  const leftSlope = (yCenter - yL2) / (0.5 * h);
  const rightSlope = (yR2 - yCenter) / (0.5 * h);
  if (Math.abs(leftSlope - rightSlope) > Math.max(0.5, 0.25 * (Math.abs(leftSlope) + Math.abs(rightSlope)))) {
    return null;
  }

  const richardson = (4 * d2 - d1) / 3;
  if (!Number.isFinite(richardson) || Math.abs(richardson) > 1e7) return null;
  return cleanZero(richardson);
}

export function computeTangentAndNormal(
  rawExpression: string,
  angleUnit: AngleUnit,
  x0: number,
  scaleX: AxisScale,
  scaleY: AxisScale,
): TangentNormalComputed {
  const parsed = parseEquation(rawExpression, angleUnit);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const mmPerUnitX = getMmPerUnit(scaleX);
  const mmPerUnitY = getMmPerUnit(scaleY);
  const scalesEqual =
    Math.abs(mmPerUnitX - mmPerUnitY) <= 1e-6 * Math.max(mmPerUnitX, mmPerUnitY);
  const scaleNote = scalesEqual
    ? 'X and Y scales are equal, so the normal visually meets the tangent at 90° on the paper.'
    : `Your X and Y scales are unequal (1 unit X = ${formatCleanNumber(mmPerUnitX)} mm, 1 unit Y = ${formatCleanNumber(mmPerUnitY)} mm), so the normal is mathematically perpendicular (m₁ × m₂ = −1) even though it may not look at right angles on the paper.`;

  if (parsed.kind === 'vertical-x') {
    const k = cleanZero(parsed.xConstant);
    const y0 = 0;
    const kFmt = formatExactOrApprox(k);
    return {
      ok: true,
      point: { x: k, y: y0 },
      tangentSlope: null,
      normalSlope: 0,
      tangentEquation: `x = ${kFmt.text.replace(/^≈ /, '')}`,
      tangentLatex: `x = ${kFmt.rawText}`,
      normalEquation: 'y = 0',
      normalLatex: 'y = 0',
      tangentIsVertical: true,
      normalIsVertical: false,
      scalesEqual,
      mmPerUnitX,
      mmPerUnitY,
      scaleNote,
    };
  }

  const y0 = parsed.evaluateY(x0);
  if (y0 === null) {
    return {
      ok: false,
      error: `Curve is undefined at x = ${formatCleanNumber(x0)}.`,
    };
  }

  const mt = estimateDerivativeAt(rawExpression, angleUnit, x0);
  if (mt === null) {
    return {
      ok: false,
      error: `Derivative is undefined at x = ${formatCleanNumber(x0)}.`,
    };
  }

  const xClean = cleanZero(x0);
  const yClean = cleanZero(y0);
  const xFmt = formatExactOrApprox(xClean);
  const yFmt = formatExactOrApprox(yClean);

  if (Math.abs(mt) < 1e-10) {
    return {
      ok: true,
      point: { x: xClean, y: yClean },
      tangentSlope: 0,
      normalSlope: null,
      tangentEquation: `y = ${yFmt.text.replace(/^≈ /, '')}`,
      tangentLatex: `y = ${yFmt.rawText}`,
      normalEquation: `x = ${xFmt.text.replace(/^≈ /, '')}`,
      normalLatex: `x = ${xFmt.rawText}`,
      tangentIsVertical: false,
      normalIsVertical: true,
      scalesEqual,
      mmPerUnitX,
      mmPerUnitY,
      scaleNote,
    };
  }

  const ct = cleanZero(yClean - mt * xClean);
  const mn = cleanZero(-1 / mt);
  const cn = cleanZero(yClean - mn * xClean);

  const tPoly = formatPolynomialEquation([mt, ct]);
  const nPoly = formatPolynomialEquation([mn, cn]);

  return {
    ok: true,
    point: { x: xClean, y: yClean },
    tangentSlope: mt,
    normalSlope: mn,
    tangentEquation: tPoly.text,
    tangentLatex: tPoly.latex,
    normalEquation: nPoly.text,
    normalLatex: nPoly.latex,
    tangentIsVertical: false,
    normalIsVertical: false,
    scalesEqual,
    mmPerUnitX,
    mmPerUnitY,
    scaleNote,
  };
}
