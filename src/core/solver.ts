import { all, create, type MathNode } from 'mathjs';
import {
  analyseEquation,
  estimateDerivativeAt,
  formatExactOrApprox,
  formatPointText,
  formatPolynomialEquation,
  type AnalysisPoint,
  type EquationAnalysisResult,
} from './analysis';
import { normaliseEquationInput, parseEquation } from './equations';
import type { AngleUnit } from './types';

const math = create(all, {});

export type SimultaneousMethod = 'graphical' | 'substitution' | 'elimination';

export interface LinearStandardForm {
  a: number;
  b: number;
  c: number;
}

export interface SimultaneousPairResult {
  eq1: string;
  eq2: string;
  valid: boolean;
  error?: string;
  kind: 'unique' | 'parallel' | 'coincident' | 'multiple-curves' | 'none';
  intersections: AnalysisPoint[];
  summary: string;
  isBothLinear: boolean;
  methods: Record<SimultaneousMethod, string[]>;
}

export interface ThreeLinesPairSummary {
  pairLabel: string;
  eqA: string;
  eqB: string;
  status: SimultaneousPairResult['kind'];
  intersections: AnalysisPoint[];
  summary: string;
}

export interface ThreeEquationsResult {
  valid: boolean;
  error?: string;
  kind: 'common-point' | 'pairwise-only' | 'coincident' | 'no-intersections';
  commonPoints: AnalysisPoint[];
  pairwise: ThreeLinesPairSummary[];
  summary: string;
}

export interface YFromXResult {
  ok: boolean;
  error?: string;
  x: number;
  y: number | null;
  isVerticalMatchAllY?: boolean;
  formattedY: string;
  working: string[];
}

export interface XFromYResult {
  ok: boolean;
  error?: string;
  targetY: number;
  solutions: number[];
  points: AnalysisPoint[];
  infinitelyMany?: boolean;
  summary: string;
  working: string[];
}

export type EquationSolverFamily =
  | 'linear'
  | 'quadratic'
  | 'cubic'
  | 'higher-polynomial'
  | 'general'
  | 'identity'
  | 'contradiction'
  | 'invalid';

export interface QuadraticSolveDetails {
  a: number;
  b: number;
  c: number;
  discriminant: number;
  nature: 'two-real-distinct' | 'one-repeated' | 'no-real';
  natureLabel: string;
  sumOfRoots: number;
  productOfRoots: number;
  factorisation: string | null;
  factorisationLatex: string | null;
}

export interface SingleEquationSolveResult {
  ok: boolean;
  error?: string;
  family: EquationSolverFamily;
  normalisedEquation: string;
  degree: number | null;
  roots: number[];
  summary: string;
  quadratic?: QuadraticSolveDetails;
  working: string[];
}

export interface EquationComparisonResult {
  eq1: string;
  eq2: string;
  analysis1: EquationAnalysisResult;
  analysis2: EquationAnalysisResult;
  simultaneous: SimultaneousPairResult;
  gradientsSummary1: string;
  gradientsSummary2: string;
  gradientsAtIntersections: Array<{
    point: AnalysisPoint;
    m1: number | null;
    m2: number | null;
  }>;
}

function cleanZero(v: number): number {
  return Math.abs(v) < 1e-11 ? 0 : v;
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

function containsSymbol(node: MathNode, targetVar: 'x' | 'y'): boolean {
  let found = false;
  node.traverse((c, _p, parent) => {
    if (c.type === 'SymbolNode') {
      const isFnCall =
        parent &&
        parent.type === 'FunctionNode' &&
        (parent as unknown as { fn: MathNode }).fn === c;
      if (!isFnCall) {
        const name = (c as unknown as { name: string }).name.toLowerCase();
        if (name === targetVar) found = true;
      }
    }
  });
  return found;
}

function trimPolyAsc(coeffs: number[]): number[] {
  const copy = [...coeffs];
  while (copy.length > 1 && Math.abs(copy[copy.length - 1]) <= 1e-11) {
    copy.pop();
  }
  return copy.map((v) => cleanZero(v));
}

function addPolys(a: number[], b: number[]): number[] {
  const len = Math.max(a.length, b.length);
  const out = new Array<number>(len).fill(0);
  for (let i = 0; i < len; i++) out[i] = (a[i] ?? 0) + (b[i] ?? 0);
  return trimPolyAsc(out);
}

function subPolys(a: number[], b: number[]): number[] {
  const len = Math.max(a.length, b.length);
  const out = new Array<number>(len).fill(0);
  for (let i = 0; i < len; i++) out[i] = (a[i] ?? 0) - (b[i] ?? 0);
  return trimPolyAsc(out);
}

function mulPolysAny(a: number[], b: number[], maxDeg = 14): number[] | null {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] += a[i] * b[j];
    }
  }
  const trimmed = trimPolyAsc(out);
  if (trimmed.length - 1 > maxDeg) return null;
  return trimmed;
}

/**
 * Extracts polynomial coefficients `[c0, c1, ..., cn]` in x up to degree `maxDeg`.
 */
export function extractPolyInXFromNode(
  node: MathNode,
  angleUnit: AngleUnit,
  maxDeg = 14,
): number[] | null {
  if (node.type === 'ConstantNode') {
    const v = Number((node as unknown as { value: unknown }).value);
    return Number.isFinite(v) ? [v] : null;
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
    return extractPolyInXFromNode(
      (node as unknown as { content: MathNode }).content,
      angleUnit,
      maxDeg,
    );
  }

  if (node.type === 'FunctionNode') {
    const fnNode = node as unknown as { args: MathNode[] };
    if (fnNode.args.some((a) => containsSymbol(a, 'x') || containsSymbol(a, 'y'))) {
      return null;
    }
    try {
      const val = Number(node.compile().evaluate(makeScalarScope(angleUnit)));
      return Number.isFinite(val) ? [val] : null;
    } catch {
      return null;
    }
  }

  if (node.type === 'OperatorNode') {
    const op = node as unknown as { op: string; args: MathNode[] };
    if (op.op === '-' && op.args.length === 1) {
      const p = extractPolyInXFromNode(op.args[0], angleUnit, maxDeg);
      return p ? trimPolyAsc(p.map((v) => -v)) : null;
    }
    if (op.op === '+' && op.args.length === 1) {
      return extractPolyInXFromNode(op.args[0], angleUnit, maxDeg);
    }
    if (op.args.length !== 2) return null;

    const l = extractPolyInXFromNode(op.args[0], angleUnit, maxDeg);
    const r = extractPolyInXFromNode(op.args[1], angleUnit, maxDeg);
    if (!l || !r) return null;

    if (op.op === '+') return addPolys(l, r);
    if (op.op === '-') return subPolys(l, r);
    if (op.op === '*') return mulPolysAny(l, r, maxDeg);
    if (op.op === '/') {
      const den = trimPolyAsc(r);
      if (den.length !== 1 || Math.abs(den[0]) < 1e-12) return null;
      return trimPolyAsc(l.map((v) => v / den[0]));
    }
    if (op.op === '^') {
      const exp = trimPolyAsc(r);
      if (exp.length !== 1) return null;
      const n = exp[0];
      if (!Number.isInteger(n) || n < 0 || n > maxDeg) return null;
      let acc: number[] | null = [1];
      for (let i = 0; i < n; i++) {
        if (!acc) return null;
        acc = mulPolysAny(acc, l, maxDeg);
      }
      return acc;
    }
  }

  return null;
}

export function extractExplicitYPolyCoeffs(
  rawExpression: string,
  angleUnit: AngleUnit = 'deg',
): number[] | null {
  const parsed = parseEquation(rawExpression, angleUnit);
  if (!parsed.ok) return null;
  if (parsed.kind !== 'explicit-y' && parsed.kind !== 'linear-implicit') return null;
  if (parsed.kind === 'linear-implicit' && parsed.linearCoeffs) {
    const { a, b, c } = parsed.linearCoeffs;
    return trimPolyAsc([cleanZero(c / b), cleanZero(-a / b)]);
  }

  const norm = normaliseEquationInput(rawExpression);
  const parts = norm.split('=');
  const rhsRaw =
    parts.length === 1
      ? parts[0].trim()
      : parts[0].trim().toLowerCase() === 'y'
        ? parts[1].trim()
        : parts[0].trim();

  try {
    const node = math.parse(rhsRaw);
    return extractPolyInXFromNode(node, angleUnit, 14);
  } catch {
    return null;
  }
}

export function extractLinearStandardForm(
  rawExpression: string,
  angleUnit: AngleUnit = 'deg',
): LinearStandardForm | null {
  const parsed = parseEquation(rawExpression, angleUnit);
  if (!parsed.ok) return null;
  if (parsed.kind === 'vertical-x') {
    return { a: 1, b: 0, c: cleanZero(parsed.xConstant) };
  }
  if (parsed.kind === 'linear-implicit' && parsed.linearCoeffs) {
    return {
      a: cleanZero(parsed.linearCoeffs.a),
      b: cleanZero(parsed.linearCoeffs.b),
      c: cleanZero(parsed.linearCoeffs.c),
    };
  }
  const poly = extractExplicitYPolyCoeffs(rawExpression, angleUnit);
  if (poly && poly.length <= 2) {
    const c0 = poly[0] ?? 0;
    const c1 = poly[1] ?? 0;
    // y = c1*x + c0 => -c1*x + 1*y = c0
    return { a: cleanZero(-c1), b: 1, c: cleanZero(c0) };
  }
  return null;
}

function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function lcmInt(a: number, b: number): number {
  return (Math.abs(a) * Math.abs(b)) / gcdInt(a, b);
}

function toExactRational(val: number, maxDen = 1000): { num: number; den: number } | null {
  const v = cleanZero(val);
  if (v === 0) return { num: 0, den: 1 };
  for (let den = 1; den <= maxDen; den++) {
    const num = Math.round(v * den);
    if (Math.abs(v - num / den) < 1e-9) {
      const g = gcdInt(num, den);
      return { num: num / g, den: den / g };
    }
  }
  return null;
}

function formatLinearCombinationText(a: number, b: number, c: number): string {
  const parts: string[] = [];
  const ac = cleanZero(a);
  const bc = cleanZero(b);
  const cc = cleanZero(c);

  if (ac !== 0) {
    const absA = Math.abs(ac);
    const sign = ac < 0 ? '-' : '';
    const coef = Math.abs(absA - 1) < 1e-9 ? '' : formatExactOrApprox(absA).text.replace(/^≈ /, '');
    parts.push(`${sign}${coef}x`);
  }

  if (bc !== 0) {
    const absB = Math.abs(bc);
    const sign = bc < 0 ? (parts.length > 0 ? ' - ' : '-') : parts.length > 0 ? ' + ' : '';
    const coef = Math.abs(absB - 1) < 1e-9 ? '' : formatExactOrApprox(absB).text.replace(/^≈ /, '');
    parts.push(`${sign}${coef}y`);
  }

  const lhs = parts.length > 0 ? parts.join('') : '0';
  return `${lhs} = ${formatExactOrApprox(cc).text}`;
}

export function evalPolyAsc(coeffsAsc: number[], x: number): number {
  let acc = 0;
  for (let i = coeffsAsc.length - 1; i >= 0; i--) {
    acc = acc * x + coeffsAsc[i];
  }
  return cleanZero(acc);
}

export function diffPolyAsc(coeffsAsc: number[]): number[] {
  if (coeffsAsc.length <= 1) return [0];
  const out: number[] = [];
  for (let i = 1; i < coeffsAsc.length; i++) {
    out.push(coeffsAsc[i] * i);
  }
  return trimPolyAsc(out);
}

function solveQuadraticNumeric(a: number, b: number, c: number): number[] {
  const disc = cleanZero(b * b - 4 * a * c);
  if (disc < -1e-11) return [];
  if (Math.abs(disc) <= 1e-11) return [cleanZero(-b / (2 * a))];
  const s = Math.sqrt(disc);
  return [cleanZero((-b - s) / (2 * a)), cleanZero((-b + s) / (2 * a))].sort((x1, x2) => x1 - x2);
}

/**
 * Finds all real roots of any polynomial `coeffsAsc[0] + coeffsAsc[1]*x + ... + coeffsAsc[n]*x^n = 0`
 * using exact closed-form for degree <= 2 and recursive Rolle/derivative monotonic bracketing + Newton/bisection for degree >= 3.
 */
export function solvePolynomialRealRoots(rawCoeffsAsc: number[]): number[] {
  const coeffs = trimPolyAsc(rawCoeffsAsc);
  const deg = coeffs.length - 1;
  if (deg <= 0) return [];
  if (deg === 1) {
    return [cleanZero(-coeffs[0] / coeffs[1])];
  }
  if (deg === 2) {
    return solveQuadraticNumeric(coeffs[2], coeffs[1], coeffs[0]);
  }

  const deriv = diffPolyAsc(coeffs);
  const critXs = solvePolynomialRealRoots(deriv);
  const f = (x: number) => evalPolyAsc(coeffs, x);
  const fp = (x: number) => evalPolyAsc(deriv, x);
  const lead = coeffs[deg];

  const roots: number[] = [];
  const pushRoot = (r: number) => {
    const cr = cleanZero(r);
    if (!roots.some((existing) => Math.abs(existing - cr) < 1e-6)) {
      roots.push(cr);
    }
  };

  if (Math.abs(f(0)) < 1e-11) pushRoot(0);
  for (const cx of critXs) {
    if (Math.abs(f(cx)) < 1e-8) {
      pushRoot(cx);
    }
  }

  // Cauchy upper bound on polynomial roots
  const maxOther = coeffs.slice(0, deg).reduce((mx, v) => Math.max(mx, Math.abs(v)), 0);
  let radius = Math.max(
    10,
    1 + maxOther / Math.max(1e-12, Math.abs(lead)),
    ...critXs.map((cx) => Math.abs(cx) + 2),
  );

  // Asymptotic signs
  const leftSign = deg % 2 === 0 ? Math.sign(lead) : -Math.sign(lead);
  const rightSign = Math.sign(lead);

  let leftBound = -radius;
  for (let i = 0; i < 40; i++) {
    if (Math.sign(f(leftBound)) === leftSign) break;
    leftBound *= 2;
  }

  let rightBound = radius;
  for (let i = 0; i < 40; i++) {
    if (Math.sign(f(rightBound)) === rightSign) break;
    rightBound *= 2;
  }

  const sortedCrit = [...critXs].sort((x1, x2) => x1 - x2);
  const knots = [leftBound, ...sortedCrit, rightBound];

  const bisectPolish = (lo0: number, hi0: number): number => {
    let lo = lo0;
    let hi = hi0;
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
      pushRoot(bisectPolish(l, r));
    }
  }

  return roots.sort((x1, x2) => x1 - x2);
}

function formatLinearFactorText(q: number, p: number): string {
  // Represents (q*x - p)
  const xPart = q === 1 ? 'x' : `${q}x`;
  if (p === 0) return q === 1 ? 'x' : `${q}x`;
  return p > 0 ? `(${xPart} - ${p})` : `(${xPart} + ${Math.abs(p)})`;
}

function computeQuadraticFactorisation(
  a: number,
  b: number,
  c: number,
): { factorisation: string | null; factorisationLatex: string | null } {
  const ra = toExactRational(a);
  const rb = toExactRational(b);
  const rc = toExactRational(c);
  if (!ra || !rb || !rc) {
    return { factorisation: null, factorisationLatex: null };
  }

  const L = lcmInt(lcmInt(ra.den, rb.den), rc.den);
  const A = Math.round(ra.num * (L / ra.den));
  const B = Math.round(rb.num * (L / rb.den));
  const C = Math.round(rc.num * (L / rc.den));

  const D = B * B - 4 * A * C;
  if (D < 0) return { factorisation: null, factorisationLatex: null };
  const s = Math.round(Math.sqrt(D));
  if (s * s !== D) return { factorisation: null, factorisationLatex: null };

  // Roots in lowest terms r = p/q with q > 0
  const makeRootFrac = (numRaw: number, denRaw: number) => {
    if (numRaw === 0) return { p: 0, q: 1 };
    const sign = denRaw < 0 ? -1 : 1;
    const num = numRaw * sign;
    const den = Math.abs(denRaw);
    const g = gcdInt(num, den);
    return { p: num / g, q: den / g };
  };

  const r1 = makeRootFrac(-B + s, 2 * A);
  const r2 = makeRootFrac(-B - s, 2 * A);

  // Sort factors so smaller root (e.g. -2.5 -> 2x+5) comes first, larger root (1 -> x-1) second
  const val1 = r1.p / r1.q;
  const val2 = r2.p / r2.q;
  const ordered = val1 <= val2 ? [r1, r2] : [r2, r1];

  const gCoeff = gcdInt(gcdInt(A, B), C);
  const scalar = cleanZero((A < 0 ? -gCoeff : gCoeff) / L);

  let prefix = '';
  let prefixLatex = '';
  if (Math.abs(scalar + 1) < 1e-9) {
    prefix = '-';
    prefixLatex = '-';
  } else if (Math.abs(scalar - 1) >= 1e-9) {
    const sFmt = formatExactOrApprox(scalar).text.replace(/^≈ /, '');
    prefix = sFmt;
    prefixLatex = sFmt;
  }

  if (ordered[0].p === ordered[1].p && ordered[0].q === ordered[1].q) {
    const fStr = formatLinearFactorText(ordered[0].q, ordered[0].p);
    const wrapped = ordered[0].p === 0 && ordered[0].q === 1 ? 'x' : fStr;
    return {
      factorisation: `${prefix}${wrapped}²`,
      factorisationLatex: `${prefixLatex}${wrapped}^2`,
    };
  }

  const f1 = formatLinearFactorText(ordered[0].q, ordered[0].p);
  const f2 = formatLinearFactorText(ordered[1].q, ordered[1].p);
  return {
    factorisation: `${prefix}${f1}${f2}`,
    factorisationLatex: `${prefixLatex}${f1}${f2}`,
  };
}

/**
 * Numerical root scanner for non-polynomial equations `g(x) = 0`.
 */
function scanNumericalRoots(
  fn: (x: number) => number | null,
  xMin: number,
  xMax: number,
  samples = 800,
): number[] {
  const roots: number[] = [];
  const pushRoot = (r: number) => {
    const cr = cleanZero(r);
    if (!roots.some((existing) => Math.abs(existing - cr) < 1e-5)) {
      roots.push(cr);
    }
  };

  const step = (xMax - xMin) / samples;
  let prevX = xMin;
  let prevY = fn(prevX);

  for (let i = 1; i <= samples; i++) {
    const currX = xMin + step * i;
    const currY = fn(currX);

    if (currY !== null && Math.abs(currY) < 1e-11) {
      pushRoot(currX);
    } else if (
      prevY !== null &&
      currY !== null &&
      ((prevY > 0 && currY < 0) || (prevY < 0 && currY > 0))
    ) {
      // Guard against poles/discontinuities where |y| blows up near the crossing
      const jump = Math.abs(currY - prevY);
      if (jump < 100) {
        let lo = prevX;
        let hi = currX;
        let flo = prevY;
        let valid = true;
        for (let iter = 0; iter < 60; iter++) {
          const mid = 0.5 * (lo + hi);
          const fmid = fn(mid);
          if (fmid === null || Math.abs(fmid) > jump * 3 + 100) {
            valid = false;
            break;
          }
          if (Math.abs(fmid) < 1e-12 || Math.abs(hi - lo) < 1e-12) {
            lo = mid;
            hi = mid;
            break;
          }
          if (flo * fmid <= 0) {
            hi = mid;
          } else {
            lo = mid;
            flo = fmid;
          }
        }
        if (valid) {
          const root = 0.5 * (lo + hi);
          const verify = fn(root);
          if (verify !== null && Math.abs(verify) < 1e-4) {
            pushRoot(root);
          }
        }
      }
    }
    prevX = currX;
    prevY = currY;
  }

  return roots.sort((a, b) => a - b);
}

/**
 * Solves two equations simultaneously (exact linear with Graphical, Substitution, Elimination steps,
 * or exact polynomial difference / numerical curve intersections).
 */
export function solveSimultaneousPair(
  eq1Raw: string,
  eq2Raw: string,
  angleUnit: AngleUnit = 'deg',
  visibleRange?: { xMin: number; xMax: number; yMin: number; yMax: number },
): SimultaneousPairResult {
  const p1 = parseEquation(eq1Raw, angleUnit);
  const p2 = parseEquation(eq2Raw, angleUnit);
  const emptyMethods: Record<SimultaneousMethod, string[]> = {
    graphical: [],
    substitution: [],
    elimination: [],
  };

  if (!p1.ok || !p2.ok) {
    return {
      eq1: eq1Raw,
      eq2: eq2Raw,
      valid: false,
      error: !p1.ok ? p1.error : !p2.ok ? p2.error : 'Invalid equation.',
      kind: 'none',
      intersections: [],
      summary: !p1.ok ? p1.error : !p2.ok ? p2.error : 'Invalid equation.',
      isBothLinear: false,
      methods: emptyMethods,
    };
  }

  if (
    p1.kind === 'inequality' ||
    p2.kind === 'inequality' ||
    p1.kind === 'parametric' ||
    p2.kind === 'parametric'
  ) {
    return {
      eq1: eq1Raw,
      eq2: eq2Raw,
      valid: true,
      kind: 'none',
      intersections: [],
      summary:
        'Simultaneous intersections apply to equations (switch inequalities or parametric forms to y = ... or standard equations).',
      isBothLinear: false,
      methods: emptyMethods,
    };
  }

  if (p1.kind === 'circle' || p2.kind === 'circle') {
    const pts: AnalysisPoint[] = [];
    const pushPt = (pt: AnalysisPoint) => {
      if (!pts.some((e) => Math.hypot(e.x - pt.x, e.y - pt.y) < 1e-4)) {
        pts.push({ x: cleanZero(pt.x), y: cleanZero(pt.y) });
      }
    };

    if (p1.kind === 'circle' && p2.kind === 'vertical-x') {
      const dx = p2.xConstant - p1.cx;
      const rem = p1.r * p1.r - dx * dx;
      if (rem >= -1e-9) {
        const s = Math.sqrt(Math.max(0, rem));
        pushPt({ x: p2.xConstant, y: p1.cy + s });
        if (s > 1e-7) pushPt({ x: p2.xConstant, y: p1.cy - s });
      }
    } else if (p2.kind === 'circle' && p1.kind === 'vertical-x') {
      return solveSimultaneousPair(eq2Raw, eq1Raw, angleUnit, visibleRange);
    } else if (p1.kind === 'circle' && p2.kind === 'circle') {
      const dx = p2.cx - p1.cx;
      const dy = p2.cy - p1.cy;
      const d = Math.hypot(dx, dy);
      if (d > 1e-9 && d <= p1.r + p2.r + 1e-7 && d >= Math.abs(p1.r - p2.r) - 1e-7) {
        const a = (p1.r * p1.r - p2.r * p2.r + d * d) / (2 * d);
        const h = Math.sqrt(Math.max(0, p1.r * p1.r - a * a));
        const xm = p1.cx + (a * dx) / d;
        const ym = p1.cy + (a * dy) / d;
        pushPt({ x: xm + (h * dy) / d, y: ym - (h * dx) / d });
        if (h > 1e-7) {
          pushPt({ x: xm - (h * dy) / d, y: ym + (h * dx) / d });
        }
      }
    } else {
      const circ = p1.kind === 'circle' ? p1 : p2.kind === 'circle' ? p2 : null;
      const other = p1.kind === 'circle' ? p2 : p1;
      if (circ) {
        const xLo = circ.cx - circ.r;
        const xHi = circ.cx + circ.r;
        const checkBranch = (sign: 1 | -1) => {
          const xs = scanNumericalRoots(
            (x) => {
              const both = circ.evaluateBothY(x);
              const oy = other.evaluateY(x);
              if (!both || oy === null) return null;
              const cyVal = sign === 1 ? both[0] : both[1];
              return cyVal - oy;
            },
            xLo,
            xHi,
            700,
          );
          for (const rx of xs) {
            const oy = other.evaluateY(rx);
            if (oy !== null) pushPt({ x: rx, y: oy });
          }
        };
        checkBranch(1);
        checkBranch(-1);
      }
    }

    pts.sort((a, b) => a.x - b.x || a.y - b.y);
    const ptsStr = pts.map(formatPointText).join(', ');
    return {
      eq1: eq1Raw,
      eq2: eq2Raw,
      valid: true,
      kind: pts.length === 0 ? 'none' : pts.length === 1 ? 'unique' : 'multiple-curves',
      intersections: pts,
      summary:
        pts.length === 0
          ? 'No real intersections with the circle.'
          : `${pts.length} intersection${pts.length === 1 ? '' : 's'}: ${ptsStr}`,
      isBothLinear: false,
      methods: {
        graphical: [
          `Plot ${eq1Raw} and ${eq2Raw} on the grid.`,
          pts.length === 0 ? 'Observe that the circle and second graph do not meet.' : `Intersections: ${ptsStr}.`,
        ],
        substitution: [
          `Substitute the second equation into the circle equation (x − h)² + (y − k)² = r².`,
          pts.length === 0 ? 'No real solutions.' : `Solutions: ${ptsStr}.`,
        ],
        elimination: [
          'Solve along upper and lower branches y = k ± √(r² − (x − h)²).',
          pts.length === 0 ? 'No real intersections.' : `Coordinates: ${ptsStr}.`,
        ],
      },
    };
  }

  const lin1 = extractLinearStandardForm(eq1Raw, angleUnit);
  const lin2 = extractLinearStandardForm(eq2Raw, angleUnit);

  // Case A: Both equations are linear -> full Graphical, Substitution & Elimination step-by-step working
  if (lin1 && lin2) {
    const { a: a1, b: b1, c: c1 } = lin1;
    const { a: a2, b: b2, c: c2 } = lin2;
    const det = cleanZero(a1 * b2 - a2 * b1);

    const eq1Std = formatLinearCombinationText(a1, b1, c1);
    const eq2Std = formatLinearCombinationText(a2, b2, c2);

    // Graphical slope-intercept description helper
    const describeLine = (a: number, b: number, c: number, label: string): string => {
      if (Math.abs(b) < 1e-11) {
        const xk = formatExactOrApprox(c / a).text;
        return `${label} is a vertical line x = ${xk} (x-intercept at (${xk}, 0)).`;
      }
      const m = cleanZero(-a / b);
      const yInt = cleanZero(c / b);
      const eqStr = formatPolynomialEquation([m, yInt]).text;
      return `${label}: ${eqStr} (gradient ${formatExactOrApprox(m).text}, y-intercept (0, ${formatExactOrApprox(yInt).rawText})).`;
    };

    if (Math.abs(det) <= 1e-10) {
      // Parallel or coincident: compare c1*a2 vs c2*a1 and c1*b2 vs c2*b1
      const cMatchA = Math.abs(c1 * a2 - c2 * a1) <= 1e-9;
      const cMatchB = Math.abs(c1 * b2 - c2 * b1) <= 1e-9;
      const isCoincident = cMatchA && cMatchB;

      const elimSteps = [
        `Write both equations in standard form: (1) ${eq1Std} and (2) ${eq2Std}.`,
        'Compare the coefficients of x and y to eliminate a variable.',
        isCoincident
          ? 'All terms scale by the same factor, subtracting leaves 0 = 0 (always true).'
          : 'Eliminating both variables leaves 0 = k (a false statement).',
        isCoincident
          ? 'Conclusion: Infinitely many solutions (the equations represent the same line).'
          : 'Conclusion: No solution (parallel lines never meet).',
      ];

      const subSteps = [
        `Write the system: (1) ${eq1Std} and (2) ${eq2Std}.`,
        'Express one variable from Equation (1) and substitute it into Equation (2).',
        isCoincident
          ? 'The variables cancel out to give an identity (0 = 0), so every point on the line satisfies both equations.'
          : 'The variables cancel out to give a contradiction, so no (x, y) satisfies both equations.',
        isCoincident
          ? 'Infinitely many solutions (coincident lines).'
          : 'No solution (parallel lines).',
      ];

      const graphSteps = [
        describeLine(a1, b1, c1, 'Line (1)'),
        describeLine(a2, b2, c2, 'Line (2)'),
        isCoincident
          ? 'Both lines lie completely on top of each other (coincident lines).'
          : 'Both lines have the same gradient (or are both vertical) with different intercepts, so they are parallel.',
        isCoincident
          ? 'Result: Infinitely many solutions.'
          : 'Result: No solution (they never intersect).',
      ];

      return {
        eq1: eq1Raw,
        eq2: eq2Raw,
        valid: true,
        kind: isCoincident ? 'coincident' : 'parallel',
        intersections: [],
        summary: isCoincident
          ? 'Infinitely many solutions (coincident lines — exact same line).'
          : 'No solution (parallel lines — they never intersect).',
        isBothLinear: true,
        methods: {
          graphical: graphSteps,
          substitution: subSteps,
          elimination: elimSteps,
        },
      };
    }

    // Unique intersection
    const xSol = cleanZero((c1 * b2 - c2 * b1) / det);
    const ySol = cleanZero((a1 * c2 - a2 * c1) / det);
    const xFmt = formatExactOrApprox(xSol);
    const yFmt = formatExactOrApprox(ySol);
    const pt = { x: xSol, y: ySol };

    // 1. Graphical working
    const graphicalSteps = [
      `Line (1): ${describeLine(a1, b1, c1, 'Plot')}`,
      `Line (2): ${describeLine(a2, b2, c2, 'Plot')}`,
      `Locate where the two straight lines cross on the grid: ${formatPointText(pt)}.`,
      `Project dotted lines down to the X-axis (x = ${xFmt.text}) and across to the Y-axis (y = ${yFmt.text}).`,
    ];

    // 2. Substitution working (pick easiest variable with |coeff| === 1 if available)
    const substitutionSteps: string[] = [
      `Label the equations: (1) ${eq1Std}   and   (2) ${eq2Std}.`,
    ];
    let subTarget: { eqIdx: 1 | 2; solveFor: 'x' | 'y' } = { eqIdx: 1, solveFor: 'x' };
    if (Math.abs(a1) === 1) subTarget = { eqIdx: 1, solveFor: 'x' };
    else if (Math.abs(b1) === 1) subTarget = { eqIdx: 1, solveFor: 'y' };
    else if (Math.abs(a2) === 1) subTarget = { eqIdx: 2, solveFor: 'x' };
    else if (Math.abs(b2) === 1) subTarget = { eqIdx: 2, solveFor: 'y' };
    else if (Math.abs(b1) > 1e-11) subTarget = { eqIdx: 1, solveFor: 'y' };
    else if (Math.abs(a1) > 1e-11) subTarget = { eqIdx: 1, solveFor: 'x' };

    const src = subTarget.eqIdx === 1 ? { a: a1, b: b1, c: c1 } : { a: a2, b: b2, c: c2 };
    const dst = subTarget.eqIdx === 1 ? { a: a2, b: b2, c: c2 } : { a: a1, b: b1, c: c1 };
    const srcLabel = `(${subTarget.eqIdx})`;
    const dstLabel = `(${subTarget.eqIdx === 1 ? 2 : 1})`;

    if (subTarget.solveFor === 'x') {
      const kC = cleanZero(src.c / src.a);
      const kY = cleanZero(-src.b / src.a);
      const rhsStr =
        Math.abs(kY) < 1e-11
          ? formatExactOrApprox(kC).text
          : `${formatExactOrApprox(kC).text} ${kY < 0 ? '-' : '+'} ${Math.abs(Math.abs(kY) - 1) < 1e-9 ? '' : formatExactOrApprox(Math.abs(kY)).text.replace(/^≈ /, '')}y`;
      substitutionSteps.push(`From ${srcLabel}, make x the subject: x = ${rhsStr}.`);
      if (Math.abs(dst.b) < 1e-11 && Math.abs(dst.a) > 1e-11) {
        substitutionSteps.push(`Substitute into ${dstLabel} and solve directly: x = ${xFmt.text}.`);
      } else {
        const netY = cleanZero(dst.a * kY + dst.b);
        const rhsVal = cleanZero(dst.c - dst.a * kC);
        substitutionSteps.push(
          `Substitute into ${dstLabel}: ${formatExactOrApprox(dst.a).text}(${rhsStr}) + ${formatExactOrApprox(dst.b).text}y = ${formatExactOrApprox(dst.c).text}.`,
        );
        substitutionSteps.push(
          `Collect y terms: ${formatExactOrApprox(netY).text}y = ${formatExactOrApprox(rhsVal).text}  =>  y = ${yFmt.text}.`,
        );
      }
      substitutionSteps.push(
        `Substitute y = ${yFmt.text} back into x = ${rhsStr}  =>  x = ${xFmt.text}.`,
      );
    } else {
      const kC = cleanZero(src.c / src.b);
      const kX = cleanZero(-src.a / src.b);
      const rhsStr =
        Math.abs(kX) < 1e-11
          ? formatExactOrApprox(kC).text
          : `${formatExactOrApprox(kC).text} ${kX < 0 ? '-' : '+'} ${Math.abs(Math.abs(kX) - 1) < 1e-9 ? '' : formatExactOrApprox(Math.abs(kX)).text.replace(/^≈ /, '')}x`;
      substitutionSteps.push(`From ${srcLabel}, make y the subject: y = ${rhsStr}.`);
      const netX = cleanZero(dst.a + dst.b * kX);
      const rhsVal = cleanZero(dst.c - dst.b * kC);
      substitutionSteps.push(
        `Substitute into ${dstLabel}: ${formatExactOrApprox(dst.a).text}x + ${formatExactOrApprox(dst.b).text}(${rhsStr}) = ${formatExactOrApprox(dst.c).text}.`,
      );
      substitutionSteps.push(
        `Collect x terms: ${formatExactOrApprox(netX).text}x = ${formatExactOrApprox(rhsVal).text}  =>  x = ${xFmt.text}.`,
      );
      substitutionSteps.push(
        `Substitute x = ${xFmt.text} back into y = ${rhsStr}  =>  y = ${yFmt.text}.`,
      );
    }
    substitutionSteps.push(`Solution: x = ${xFmt.text}, y = ${yFmt.text} (point ${formatPointText(pt)}).`);

    // 3. Elimination working (prefer eliminating whichever variable already has matching |coeff| or simpler multipliers)
    const eliminationSteps: string[] = [
      `Write both equations: (1) ${eq1Std}   and   (2) ${eq2Std}.`,
    ];
    if (Math.abs(a1) < 1e-11 || Math.abs(b1) < 1e-11 || Math.abs(a2) < 1e-11 || Math.abs(b2) < 1e-11) {
      if (Math.abs(b1) < 1e-11) {
        eliminationSteps.push(`Equation (1) directly gives x = ${xFmt.text}.`);
        eliminationSteps.push(`Substitute x = ${xFmt.text} into Equation (2) to find y = ${yFmt.text}.`);
      } else if (Math.abs(b2) < 1e-11) {
        eliminationSteps.push(`Equation (2) directly gives x = ${xFmt.text}.`);
        eliminationSteps.push(`Substitute x = ${xFmt.text} into Equation (1) to find y = ${yFmt.text}.`);
      } else if (Math.abs(a1) < 1e-11) {
        eliminationSteps.push(`Equation (1) directly gives y = ${yFmt.text}.`);
        eliminationSteps.push(`Substitute y = ${yFmt.text} into Equation (2) to find x = ${xFmt.text}.`);
      } else {
        eliminationSteps.push(`Equation (2) directly gives y = ${yFmt.text}.`);
        eliminationSteps.push(`Substitute y = ${yFmt.text} into Equation (1) to find x = ${xFmt.text}.`);
      }
      eliminationSteps.push(`Solution: x = ${xFmt.text}, y = ${yFmt.text} (point ${formatPointText(pt)}).`);
    } else {
      const ySameMag = Math.abs(Math.abs(b1) - Math.abs(b2)) < 1e-9;
      const xSameMag = Math.abs(Math.abs(a1) - Math.abs(a2)) < 1e-9;
      const elimVar: 'x' | 'y' = ySameMag ? 'y' : xSameMag ? 'x' : 'y';

      if (elimVar === 'y') {
        const m1 = b2;
        const m2 = b1;
        const needScale = !(Math.abs(Math.abs(b1) - Math.abs(b2)) < 1e-9);
        const s1 = needScale
          ? { a: a1 * m1, b: b1 * m1, c: c1 * m1 }
          : { a: a1, b: b1, c: c1 };
        const s2 = needScale
          ? { a: a2 * m2, b: b2 * m2, c: c2 * m2 }
          : { a: a2, b: b2, c: c2 };
        if (needScale) {
          eliminationSteps.push(
            `Match y coefficients: multiply (1) by ${formatExactOrApprox(m1).text} -> ${formatLinearCombinationText(s1.a, s1.b, s1.c)}; multiply (2) by ${formatExactOrApprox(m2).text} -> ${formatLinearCombinationText(s2.a, s2.b, s2.c)}.`,
          );
        }
        const addOp = s1.b * s2.b < 0;
        const netA = cleanZero(addOp ? s1.a + s2.a : s1.a - s2.a);
        const netC = cleanZero(addOp ? s1.c + s2.c : s1.c - s2.c);
        eliminationSteps.push(
          `${addOp ? 'Add' : 'Subtract'} the equations to eliminate y: ${formatExactOrApprox(netA).text}x = ${formatExactOrApprox(netC).text}  =>  x = ${xFmt.text}.`,
        );
        eliminationSteps.push(
          `Substitute x = ${xFmt.text} into (2): ${formatExactOrApprox(a2).text}(${xFmt.text}) + ${formatExactOrApprox(b2).text}y = ${formatExactOrApprox(c2).text}  =>  y = ${yFmt.text}.`,
        );
      } else {
        const addOp = a1 * a2 < 0;
        const netB = cleanZero(addOp ? b1 + b2 : b1 - b2);
        const netC = cleanZero(addOp ? c1 + c2 : c1 - c2);
        eliminationSteps.push(
          `${addOp ? 'Add' : 'Subtract'} the equations to eliminate x: ${formatExactOrApprox(netB).text}y = ${formatExactOrApprox(netC).text}  =>  y = ${yFmt.text}.`,
        );
        eliminationSteps.push(
          `Substitute y = ${yFmt.text} into (2): ${formatExactOrApprox(a2).text}x + ${formatExactOrApprox(b2).text}(${yFmt.text}) = ${formatExactOrApprox(c2).text}  =>  x = ${xFmt.text}.`,
        );
      }
      eliminationSteps.push(`Check both equations: x = ${xFmt.text}, y = ${yFmt.text} satisfies (1) and (2).`);
    }

    return {
      eq1: eq1Raw,
      eq2: eq2Raw,
      valid: true,
      kind: 'unique',
      intersections: [pt],
      summary: `Unique intersection: x = ${xFmt.text}, y = ${yFmt.text}`,
      isBothLinear: true,
      methods: {
        graphical: graphicalSteps,
        substitution: substitutionSteps,
        elimination: eliminationSteps,
      },
    };
  }

  // Case B: One vertical line x = k paired with y = f(x)
  if (p1.kind === 'vertical-x' && p2.kind !== 'vertical-x') {
    const k = cleanZero(p1.xConstant);
    const yVal = p2.evaluateY(k);
    if (yVal === null) {
      return {
        eq1: eq1Raw,
        eq2: eq2Raw,
        valid: true,
        kind: 'none',
        intersections: [],
        summary: `No intersection (${eq2Raw} is undefined at x = ${formatExactOrApprox(k).text}).`,
        isBothLinear: false,
        methods: {
          graphical: [`Vertical line x = ${formatExactOrApprox(k).text} does not cross ${eq2Raw}.`],
          substitution: [`Substitute x = ${formatExactOrApprox(k).text} into ${eq2Raw}: undefined.`],
          elimination: ['Substitution of vertical x is undefined on the second curve.'],
        },
      };
    }
    const pt = { x: k, y: cleanZero(yVal) };
    return {
      eq1: eq1Raw,
      eq2: eq2Raw,
      valid: true,
      kind: 'unique',
      intersections: [pt],
      summary: `Intersection at ${formatPointText(pt)}.`,
      isBothLinear: false,
      methods: {
        graphical: [`Plot vertical line x = ${formatExactOrApprox(k).text} and curve ${eq2Raw}; they cross at ${formatPointText(pt)}.`],
        substitution: [`Substitute x = ${formatExactOrApprox(k).text} into ${eq2Raw} -> y = ${formatExactOrApprox(pt.y).text}.`],
        elimination: ['Substitute x directly into the second equation to obtain y.'],
      },
    };
  }

  if (p2.kind === 'vertical-x' && p1.kind !== 'vertical-x') {
    return solveSimultaneousPair(eq2Raw, eq1Raw, angleUnit, visibleRange);
  }

  // Case C: Polynomial or general curves y = f1(x), y = f2(x)
  const poly1 = extractExplicitYPolyCoeffs(eq1Raw, angleUnit);
  const poly2 = extractExplicitYPolyCoeffs(eq2Raw, angleUnit);

  if (poly1 && poly2) {
    const diff = subPolys(poly1, poly2);
    if (diff.length === 1 && Math.abs(diff[0]) < 1e-11) {
      return {
        eq1: eq1Raw,
        eq2: eq2Raw,
        valid: true,
        kind: 'coincident',
        intersections: [],
        summary: 'Infinitely many solutions (both equations define the identical curve).',
        isBothLinear: false,
        methods: {
          graphical: ['Both curves overlap identically everywhere.'],
          substitution: ['Equating both expressions gives 0 = 0 (always true).'],
          elimination: ['Subtracting the two equations eliminates all terms: 0 = 0.'],
        },
      };
    }
    if (diff.length === 1) {
      return {
        eq1: eq1Raw,
        eq2: eq2Raw,
        valid: true,
        kind: 'none',
        intersections: [],
        summary: 'No real intersections.',
        isBothLinear: false,
        methods: {
          graphical: ['The two curves do not meet anywhere on the plane.'],
          substitution: [`Setting f₁(x) = f₂(x) leaves ${formatExactOrApprox(diff[0]).text} = 0, which has no solution.`],
          elimination: ['Subtracting y gives no real solutions.'],
        },
      };
    }

    const xs = solvePolynomialRealRoots(diff);
    const pts = xs.map((x) => ({ x, y: evalPolyAsc(poly1, x) }));
    const ptsStr = pts.map(formatPointText).join(', ');
    const diffDesc = [...diff].reverse();
    const diffEqStr = formatPolynomialEquation(diffDesc).text.replace(/^y\s*=\s*/, '') + ' = 0';

    return {
      eq1: eq1Raw,
      eq2: eq2Raw,
      valid: true,
      kind: pts.length === 0 ? 'none' : pts.length === 1 ? 'unique' : 'multiple-curves',
      intersections: pts,
      summary:
        pts.length === 0
          ? 'No real intersections (curves do not cross).'
          : `${pts.length} intersection${pts.length === 1 ? '' : 's'}: ${ptsStr}`,
      isBothLinear: false,
      methods: {
        graphical: [
          `Plot both ${eq1Raw} and ${eq2Raw} on the same axes.`,
          pts.length === 0
            ? 'Observe that the curves do not intersect.'
            : `Read the intersection coordinates: ${ptsStr}.`,
        ],
        substitution: [
          `Set the two expressions for y equal: (${eq1Raw}) = (${eq2Raw}).`,
          `Rearrange to zero: ${diffEqStr}.`,
          pts.length === 0
            ? 'Solve for x: no real roots exist.'
            : `Solve for x -> x = ${xs.map((x) => formatExactOrApprox(x).text).join(', ')}.`,
          ...(pts.length > 0 ? [`Substitute back to get points: ${ptsStr}.`] : []),
        ],
        elimination: [
          'Subtract Equation (2) from Equation (1) to eliminate y.',
          `This gives ${diffEqStr}.`,
          pts.length === 0
            ? 'No real solutions.'
            : `Solving yields intersection points ${ptsStr}.`,
        ],
      },
    };
  }

  // Numerical scan across visible range (union [-40, 40]) for general non-polynomial curves
  const xLo = Math.min(-40, visibleRange?.xMin ?? -40);
  const xHi = Math.max(40, visibleRange?.xMax ?? 40);
  const xs = scanNumericalRoots(
    (x) => {
      const y1 = p1.evaluateY(x);
      const y2 = p2.evaluateY(x);
      if (y1 === null || y2 === null) return null;
      return y1 - y2;
    },
    xLo,
    xHi,
    1000,
  );
  const pts: AnalysisPoint[] = [];
  for (const x of xs) {
    const y = p1.evaluateY(x);
    if (y !== null) pts.push({ x, y: cleanZero(y) });
  }
  const ptsStr = pts.map(formatPointText).join(', ');
  return {
    eq1: eq1Raw,
    eq2: eq2Raw,
    valid: true,
    kind: pts.length === 0 ? 'none' : pts.length === 1 ? 'unique' : 'multiple-curves',
    intersections: pts,
    summary:
      pts.length === 0
        ? `No intersections found in [${xLo}, ${xHi}].`
        : `Intersections found: ${ptsStr}`,
    isBothLinear: false,
    methods: {
      graphical: [
        `Plot ${eq1Raw} and ${eq2Raw}.`,
        pts.length === 0
          ? `No crossing points detected in [${xLo}, ${xHi}].`
          : `Intersections: ${ptsStr}.`,
      ],
      substitution: [
        `Equate f₁(x) = f₂(x) and solve numerically.`,
        pts.length === 0 ? 'No intersections in search range.' : `Solutions: ${ptsStr}.`,
      ],
      elimination: [
        'Subtract the two y = f(x) equations: f₁(x) − f₂(x) = 0.',
        pts.length === 0 ? 'No solutions found in range.' : `Points: ${ptsStr}.`,
      ],
    },
  };
}

function doesEquationSatisfyPoint(
  rawExpression: string,
  angleUnit: AngleUnit,
  pt: AnalysisPoint,
): boolean {
  const lin = extractLinearStandardForm(rawExpression, angleUnit);
  if (lin) {
    return Math.abs(lin.a * pt.x + lin.b * pt.y - lin.c) <= 1e-6;
  }
  const parsed = parseEquation(rawExpression, angleUnit);
  if (!parsed.ok) return false;
  if (parsed.kind === 'vertical-x') {
    return Math.abs(parsed.xConstant - pt.x) <= 1e-6;
  }
  if (parsed.kind === 'circle') {
    return (
      Math.abs((pt.x - parsed.cx) ** 2 + (pt.y - parsed.cy) ** 2 - parsed.r ** 2) <= 1e-5
    );
  }
  if (parsed.kind === 'inequality') {
    return parsed.satisfiesPoint(pt.x, pt.y);
  }
  if (parsed.kind === 'parametric') {
    return false;
  }
  const yEval = parsed.evaluateY(pt.x);
  return yEval !== null && Math.abs(yEval - pt.y) <= 1e-6;
}

/**
 * Solves a system of three equations: determines if all three share a common intersection point
 * (e.g. 2x+y=8, x+y=5, x-y=1 => (3, 2)) or only pairwise intersections (e.g. replacing with y=x).
 */
export function solveThreeEquationsSystem(
  eq1Raw: string,
  eq2Raw: string,
  eq3Raw: string,
  angleUnit: AngleUnit = 'deg',
  visibleRange?: { xMin: number; xMax: number; yMin: number; yMax: number },
): ThreeEquationsResult {
  const pair12 = solveSimultaneousPair(eq1Raw, eq2Raw, angleUnit, visibleRange);
  const pair13 = solveSimultaneousPair(eq1Raw, eq3Raw, angleUnit, visibleRange);
  const pair23 = solveSimultaneousPair(eq2Raw, eq3Raw, angleUnit, visibleRange);

  if (!pair12.valid || !pair13.valid || !pair23.valid) {
    const err = pair12.error || pair13.error || pair23.error || 'Invalid equation in system.';
    return {
      valid: false,
      error: err,
      kind: 'no-intersections',
      commonPoints: [],
      pairwise: [],
      summary: err,
    };
  }

  const pairwise: ThreeLinesPairSummary[] = [
    {
      pairLabel: 'Eq (1) & Eq (2)',
      eqA: eq1Raw,
      eqB: eq2Raw,
      status: pair12.kind,
      intersections: pair12.intersections,
      summary: pair12.summary,
    },
    {
      pairLabel: 'Eq (1) & Eq (3)',
      eqA: eq1Raw,
      eqB: eq3Raw,
      status: pair13.kind,
      intersections: pair13.intersections,
      summary: pair13.summary,
    },
    {
      pairLabel: 'Eq (2) & Eq (3)',
      eqA: eq2Raw,
      eqB: eq3Raw,
      status: pair23.kind,
      intersections: pair23.intersections,
      summary: pair23.summary,
    },
  ];

  if (pair12.kind === 'coincident' && pair13.kind === 'coincident' && pair23.kind === 'coincident') {
    return {
      valid: true,
      kind: 'coincident',
      commonPoints: [],
      pairwise,
      summary: 'All three equations are coincident (infinitely many common solutions).',
    };
  }

  const candidates = [
    ...pair12.intersections,
    ...pair13.intersections,
    ...pair23.intersections,
  ];
  const commonPoints: AnalysisPoint[] = [];
  for (const pt of candidates) {
    if (
      doesEquationSatisfyPoint(eq1Raw, angleUnit, pt) &&
      doesEquationSatisfyPoint(eq2Raw, angleUnit, pt) &&
      doesEquationSatisfyPoint(eq3Raw, angleUnit, pt)
    ) {
      if (!commonPoints.some((c) => Math.hypot(c.x - pt.x, c.y - pt.y) < 1e-6)) {
        commonPoints.push(pt);
      }
    }
  }

  if (commonPoints.length > 0) {
    return {
      valid: true,
      kind: 'common-point',
      commonPoints,
      pairwise,
      summary: `Common solution for all three equations: ${commonPoints.map(formatPointText).join(', ')}.`,
    };
  }

  const hasAnyPairwise = pairwise.some((p) => p.intersections.length > 0 || p.status === 'coincident');
  if (hasAnyPairwise) {
    return {
      valid: true,
      kind: 'pairwise-only',
      commonPoints: [],
      pairwise,
      summary:
        'No common solution where all three equations meet — pairwise intersections only.',
    };
  }

  return {
    valid: true,
    kind: 'no-intersections',
    commonPoints: [],
    pairwise,
    summary: 'No intersections among any pair (all lines are parallel).',
  };
}

export function solveYFromX(
  rawExpression: string,
  angleUnit: AngleUnit,
  xVal: number,
): YFromXResult {
  const parsed = parseEquation(rawExpression, angleUnit);
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      x: xVal,
      y: null,
      formattedY: '—',
      working: [],
    };
  }

  const xFmt = formatExactOrApprox(xVal);
  if (parsed.kind === 'vertical-x') {
    const matches = Math.abs(parsed.xConstant - xVal) < 1e-9;
    return {
      ok: true,
      x: xVal,
      y: null,
      isVerticalMatchAllY: matches,
      formattedY: matches ? 'Any y (on vertical line)' : 'No solution',
      working: [
        `Equation is a vertical line x = ${formatExactOrApprox(parsed.xConstant).text}.`,
        matches
          ? `Since x = ${xFmt.text} lies on this line, y can take any real value.`
          : `x = ${xFmt.text} does not lie on x = ${formatExactOrApprox(parsed.xConstant).text}.`,
      ],
    };
  }

  if (parsed.kind === 'parametric') {
    return {
      ok: true,
      x: xVal,
      y: null,
      formattedY: 'Parametric (uses parameter t)',
      working: [
        'Parametric curves are defined in terms of t: (x(t), y(t)).',
        'Use the equation parameter t to evaluate points along the curve.',
      ],
    };
  }

  if (parsed.kind === 'circle') {
    const both = parsed.evaluateBothY(xVal);
    if (!both) {
      return {
        ok: true,
        x: xVal,
        y: null,
        formattedY: 'Outside circle domain',
        working: [
          `Circle centre (${formatExactOrApprox(parsed.cx).text}, ${formatExactOrApprox(parsed.cy).text}), radius ${formatExactOrApprox(parsed.r).text}.`,
          `x = ${xFmt.text} lies outside [${formatExactOrApprox(parsed.cx - parsed.r).text}, ${formatExactOrApprox(parsed.cx + parsed.r).text}].`,
        ],
      };
    }
    const yHi = cleanZero(both[0]);
    const yLo = cleanZero(both[1]);
    const same = Math.abs(yHi - yLo) < 1e-9;
    return {
      ok: true,
      x: xVal,
      y: yHi,
      formattedY: same
        ? formatExactOrApprox(yHi).text
        : `${formatExactOrApprox(yLo).text} and ${formatExactOrApprox(yHi).text}`,
      working: [
        `Substitute x = ${xFmt.text} into the circle equation.`,
        same
          ? `Single tangent point y = ${formatExactOrApprox(yHi).text}.`
          : `Upper branch y = ${formatExactOrApprox(yHi).text}, lower branch y = ${formatExactOrApprox(yLo).text}.`,
      ],
    };
  }

  const y = parsed.evaluateY(xVal);
  if (y === null) {
    return {
      ok: true,
      x: xVal,
      y: null,
      formattedY: 'undefined',
      working: [
        `Substitute x = ${xFmt.text} into ${rawExpression.trim()}.`,
        'The expression is undefined at this value of x.',
      ],
    };
  }

  const yClean = cleanZero(y);
  const yFmt = formatExactOrApprox(yClean);
  return {
    ok: true,
    x: xVal,
    y: yClean,
    formattedY: yFmt.text,
    working: [
      `Start with ${rawExpression.trim()}.`,
      `Substitute x = ${xFmt.text}.`,
      parsed.kind === 'inequality'
        ? `Boundary at x = ${xFmt.text} is y = ${yFmt.text} (inequality condition ${parsed.normalizedOp}).`
        : `Evaluate to get y = ${yFmt.text} -> point ${formatPointText({ x: xVal, y: yClean })}.`,
    ],
  };
}

export function solveXFromY(
  rawExpression: string,
  angleUnit: AngleUnit,
  targetY: number,
  visibleRange?: { xMin: number; xMax: number; yMin: number; yMax: number },
): XFromYResult {
  const parsed = parseEquation(rawExpression, angleUnit);
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      targetY,
      solutions: [],
      points: [],
      summary: parsed.error,
      working: [],
    };
  }

  const yFmt = formatExactOrApprox(targetY);

  if (parsed.kind === 'vertical-x') {
    const k = cleanZero(parsed.xConstant);
    const kFmt = formatExactOrApprox(k);
    return {
      ok: true,
      targetY,
      solutions: [k],
      points: [{ x: k, y: targetY }],
      summary: `x = ${kFmt.text}`,
      working: [
        `Vertical line x = ${kFmt.text} always has x = ${kFmt.text} for any y (including y = ${yFmt.text}).`,
      ],
    };
  }

  if (parsed.kind === 'parametric' || parsed.kind === 'inequality') {
    return {
      ok: true,
      targetY,
      solutions: [],
      points: [],
      summary:
        parsed.kind === 'parametric'
          ? 'Parametric curves use t; use the Numerical Interval Solver for general equations in x.'
          : 'Inequalities define regions rather than discrete x values for a given y.',
      working: [],
    };
  }

  if (parsed.kind === 'circle') {
    const dy = targetY - parsed.cy;
    const rem = parsed.r * parsed.r - dy * dy;
    if (rem < -1e-9) {
      return {
        ok: true,
        targetY,
        solutions: [],
        points: [],
        summary: `No real solutions: y = ${yFmt.text} misses the circle.`,
        working: [
          `Circle covers y in [${formatExactOrApprox(parsed.cy - parsed.r).text}, ${formatExactOrApprox(parsed.cy + parsed.r).text}].`,
        ],
      };
    }
    const s = Math.sqrt(Math.max(0, rem));
    const xs = s < 1e-8 ? [cleanZero(parsed.cx)] : [cleanZero(parsed.cx - s), cleanZero(parsed.cx + s)];
    return {
      ok: true,
      targetY,
      solutions: xs,
      points: xs.map((x) => ({ x, y: cleanZero(targetY) })),
      summary: `x = ${xs.map((r) => formatExactOrApprox(r).text).join(', ')}`,
      working: [
        `Substitute y = ${yFmt.text} into (x − ${formatExactOrApprox(parsed.cx).text})² + (y − ${formatExactOrApprox(parsed.cy).text})² = ${formatExactOrApprox(parsed.r * parsed.r).text}.`,
        `Solve for x -> ${xs.map((r) => formatExactOrApprox(r).text).join(' and ')}.`,
      ],
    };
  }

  const poly = extractExplicitYPolyCoeffs(rawExpression, angleUnit);
  if (poly) {
    const shifted = [...poly];
    shifted[0] = (shifted[0] ?? 0) - targetY;
    const trimmed = trimPolyAsc(shifted);
    if (trimmed.length === 1) {
      const inf = Math.abs(trimmed[0]) < 1e-11;
      return {
        ok: true,
        targetY,
        solutions: [],
        points: [],
        infinitelyMany: inf,
        summary: inf ? `All real x satisfy y = ${yFmt.text}.` : `No solution for y = ${yFmt.text}.`,
        working: [
          `Set y = ${yFmt.text} in ${rawExpression.trim()}.`,
          inf ? 'Both sides match identically -> every real x is a solution.' : 'Horizontal line does not reach this y value -> no solution.',
        ],
      };
    }

    const roots = solvePolynomialRealRoots(trimmed);
    const pts = roots.map((x) => ({ x, y: cleanZero(targetY) }));
    const shiftedEqText =
      formatPolynomialEquation([...trimmed].reverse()).text.replace(/^y\s*=\s*/, '') + ' = 0';

    return {
      ok: true,
      targetY,
      solutions: roots,
      points: pts,
      summary:
        roots.length === 0
          ? `No real solutions for y = ${yFmt.text}.`
          : `x = ${roots.map((r) => formatExactOrApprox(r).text).join(', ')}`,
      working: [
        `Set y = ${yFmt.text} in ${rawExpression.trim()}.`,
        `Rearrange to ${shiftedEqText}.`,
        roots.length === 0
          ? 'Solve the equation: no real roots exist.'
          : `All real solutions: x = ${roots.map((r) => formatExactOrApprox(r).text).join(', ')}.`,
      ],
    };
  }

  // Numerical search for non-polynomial curves
  const xLo = Math.min(-60, visibleRange?.xMin ?? -60);
  const xHi = Math.max(60, visibleRange?.xMax ?? 60);
  const roots = scanNumericalRoots(
    (x) => {
      const yv = parsed.evaluateY(x);
      return yv === null ? null : yv - targetY;
    },
    xLo,
    xHi,
    1200,
  );
  const pts = roots.map((x) => ({ x, y: cleanZero(targetY) }));
  return {
    ok: true,
    targetY,
    solutions: roots,
    points: pts,
    summary:
      roots.length === 0
        ? `No solutions found for y = ${yFmt.text} in [${xLo}, ${xHi}].`
        : `x = ${roots.map((r) => formatExactOrApprox(r).text).join(', ')}`,
    working: [
      `Set ${rawExpression.trim()} equal to y = ${yFmt.text}.`,
      `Scan [${xLo}, ${xHi}] numerically for crossings.`,
      roots.length === 0
        ? 'No solutions detected in the scan range.'
        : `Solutions: x = ${roots.map((r) => formatExactOrApprox(r).text).join(', ')}.`,
    ],
  };
}

/**
 * Solves any single-variable equation in x (linear, quadratic with discriminant/nature/sum/product/factorisation,
 * cubic, higher polynomial, or general numerical equation).
 */
export function solveSingleVariableEquation(
  rawInput: string,
  angleUnit: AngleUnit = 'deg',
): SingleEquationSolveResult {
  const norm = normaliseEquationInput(rawInput);
  if (!norm) {
    return {
      ok: false,
      error: 'Enter an equation such as 2x² + 3x - 5 = 0 or x³ - 2x + 1 = 0.',
      family: 'invalid',
      normalisedEquation: '',
      degree: null,
      roots: [],
      summary: 'Enter an equation to solve.',
      working: [],
    };
  }

  const eqParts = norm.split('=');
  if (eqParts.length > 2) {
    return {
      ok: false,
      error: 'Use at most one "=" sign.',
      family: 'invalid',
      normalisedEquation: norm,
      degree: null,
      roots: [],
      summary: 'Too many "=" signs.',
      working: [],
    };
  }

  let exprToZero = '';
  if (eqParts.length === 1) {
    exprToZero = eqParts[0].trim();
  } else {
    const lhs = eqParts[0].trim();
    const rhs = eqParts[1].trim();
    if (!lhs || !rhs) {
      return {
        ok: false,
        error: 'Complete both sides of the "=" sign.',
        family: 'invalid',
        normalisedEquation: norm,
        degree: null,
        roots: [],
        summary: 'Incomplete equation.',
        working: [],
      };
    }
    if (lhs.toLowerCase() === 'y' && !rhs.toLowerCase().includes('y')) {
      exprToZero = rhs;
    } else if (rhs.toLowerCase() === 'y' && !lhs.toLowerCase().includes('y')) {
      exprToZero = lhs;
    } else {
      exprToZero = `(${lhs}) - (${rhs})`;
    }
  }

  let ast: MathNode;
  try {
    ast = math.parse(exprToZero);
  } catch {
    return {
      ok: false,
      error: `Could not read "${rawInput.trim()}". Check brackets and operators.`,
      family: 'invalid',
      normalisedEquation: norm,
      degree: null,
      roots: [],
      summary: 'Syntax error.',
      working: [],
    };
  }

  if (containsSymbol(ast, 'y')) {
    return {
      ok: false,
      error: 'Single-equation solver expects x only (use Simultaneous Equations for two variables x and y).',
      family: 'invalid',
      normalisedEquation: norm,
      degree: null,
      roots: [],
      summary: 'Contains y — use Simultaneous solver.',
      working: [],
    };
  }

  const polyAsc = extractPolyInXFromNode(ast, angleUnit, 14);
  if (polyAsc) {
    const coeffs = trimPolyAsc(polyAsc);
    const deg = coeffs.length - 1;
    const canonExpr =
      formatPolynomialEquation([...coeffs].reverse()).text.replace(/^y\s*=\s*/, '') + ' = 0';

    if (deg === 0) {
      const isZero = Math.abs(coeffs[0]) < 1e-11;
      return {
        ok: true,
        family: isZero ? 'identity' : 'contradiction',
        normalisedEquation: canonExpr,
        degree: 0,
        roots: [],
        summary: isZero
          ? 'Identity (0 = 0): every real number x is a solution.'
          : `Contradiction (${formatExactOrApprox(coeffs[0]).text} = 0): no solution.`,
        working: [
          `Simplify to standard form: ${canonExpr}.`,
          isZero ? 'Always true for all real x.' : 'Never true -> no real solutions.',
        ],
      };
    }

    if (deg === 1) {
      const b = coeffs[1];
      const c = coeffs[0];
      const root = cleanZero(-c / b);
      const bFmt = formatExactOrApprox(b);
      const cFmt = formatExactOrApprox(c);
      const rFmt = formatExactOrApprox(root);
      return {
        ok: true,
        family: 'linear',
        normalisedEquation: canonExpr,
        degree: 1,
        roots: [root],
        summary: `x = ${rFmt.text}`,
        working: [
          `Standard linear form: ${canonExpr}.`,
          `Isolate x: ${bFmt.text}x = ${formatExactOrApprox(-c).text}.`,
          `Divide by ${bFmt.text}: x = ${formatExactOrApprox(-c).text} / ${bFmt.text} = ${rFmt.text} (where c = ${cFmt.text}).`,
        ],
      };
    }

    if (deg === 2) {
      const a = coeffs[2];
      const b = coeffs[1];
      const c = coeffs[0];
      const disc = cleanZero(b * b - 4 * a * c);
      const roots = solveQuadraticNumeric(a, b, c);
      const sum = cleanZero(-b / a);
      const product = cleanZero(c / a);

      const nature: QuadraticSolveDetails['nature'] =
        disc > 1e-11 ? 'two-real-distinct' : Math.abs(disc) <= 1e-11 ? 'one-repeated' : 'no-real';
      const natureLabel =
        nature === 'two-real-distinct'
          ? 'Two distinct real roots (Δ > 0)'
          : nature === 'one-repeated'
            ? 'One repeated real root (Δ = 0)'
            : 'No real roots (Δ < 0)';

      const { factorisation, factorisationLatex } = computeQuadraticFactorisation(a, b, c);
      const aFmt = formatExactOrApprox(a);
      const bFmt = formatExactOrApprox(b);
      const cFmt = formatExactOrApprox(c);
      const discFmt = formatExactOrApprox(disc);
      const sumFmt = formatExactOrApprox(sum);
      const prodFmt = formatExactOrApprox(product);

      const working = [
        `Standard form ax² + bx + c = 0: ${canonExpr}  (a = ${aFmt.text}, b = ${bFmt.text}, c = ${cFmt.text}).`,
        `Discriminant Δ = b² − 4ac = (${bFmt.text})² − 4(${aFmt.text})(${cFmt.text}) = ${discFmt.text}.`,
        `Nature of roots: ${natureLabel}.`,
        `Sum of roots = −b / a = ${sumFmt.text}; Product of roots = c / a = ${prodFmt.text}.`,
      ];

      if (factorisation) {
        working.push(`Rational factorisation: ${factorisation} = 0.`);
      } else {
        working.push('Does not factorise with rational coefficients (discriminant is not a rational square).');
      }

      if (roots.length === 0) {
        working.push('No real solutions exist.');
      } else {
        working.push(
          `Quadratic formula: x = (−b ± √Δ) / (2a) -> x = ${roots.map((r) => formatExactOrApprox(r).text).join(' and ')}.`,
        );
      }

      return {
        ok: true,
        family: 'quadratic',
        normalisedEquation: canonExpr,
        degree: 2,
        roots,
        summary:
          roots.length === 0
            ? `No real roots (Δ = ${discFmt.text})`
            : `x = ${roots.map((r) => formatExactOrApprox(r).text).join(', ')}`,
        quadratic: {
          a,
          b,
          c,
          discriminant: disc,
          nature,
          natureLabel,
          sumOfRoots: sum,
          productOfRoots: product,
          factorisation,
          factorisationLatex,
        },
        working,
      };
    }

    // Cubic or higher polynomial (deg >= 3)
    const roots = solvePolynomialRealRoots(coeffs);
    const family: EquationSolverFamily = deg === 3 ? 'cubic' : 'higher-polynomial';
    const rootStr =
      roots.length === 0
        ? 'No real roots found'
        : roots.map((r) => formatExactOrApprox(r).text).join(', ');

    return {
      ok: true,
      family,
      normalisedEquation: canonExpr,
      degree: deg,
      roots,
      summary: roots.length === 0 ? 'No real roots' : `x = ${rootStr}`,
      working: [
        `Standard degree-${deg} polynomial: ${canonExpr}.`,
        `Locate stationary intervals via derivative f'(x) = 0 and bracket monotonic sign changes.`,
        roots.length === 0
          ? 'No real sign-change roots exist (degree is even and curve does not touch the X-axis).'
          : `Polish roots with Newton/bisection -> real roots: x = ${rootStr}.`,
      ],
    };
  }

  // Non-polynomial general single-variable equation
  try {
    const compiled = ast.compile();
    const evalFn = (x: number): number | null => {
      try {
        const v = Number(compiled.evaluate({ ...makeScalarScope(angleUnit), x }));
        return Number.isFinite(v) ? v : null;
      } catch {
        return null;
      }
    };
    const roots = scanNumericalRoots(evalFn, -80, 80, 1200);
    const rootStr = roots.map((r) => formatExactOrApprox(r).text).join(', ');
    return {
      ok: true,
      family: 'general',
      normalisedEquation: norm,
      degree: null,
      roots,
      summary:
        roots.length === 0
          ? 'No real roots found in [-80, 80].'
          : `x = ${rootStr}`,
      working: [
        `Rearrange ${norm} into f(x) = 0.`,
        'Scan [-80, 80] for sign changes and refine each bracket by bisection.',
        roots.length === 0 ? 'No real roots detected in [-80, 80].' : `Approximate roots: x = ${rootStr}.`,
      ],
    };
  } catch {
    return {
      ok: false,
      error: `Could not evaluate "${rawInput.trim()}".`,
      family: 'invalid',
      normalisedEquation: norm,
      degree: null,
      roots: [],
      summary: 'Evaluation error.',
      working: [],
    };
  }
}

function describeEquationGradient(
  rawExpression: string,
  angleUnit: AngleUnit,
  analysis: EquationAnalysisResult,
): string {
  if (analysis.kind === 'vertical') return 'Undefined (vertical line)';
  if (analysis.kind === 'linear') {
    return `${formatExactOrApprox(analysis.m).text} (${analysis.gradientType})`;
  }
  if (analysis.kind === 'quadratic') {
    const deriv = formatPolynomialEquation([2 * analysis.a, analysis.b]).text.replace(
      /^y\s*=\s*/,
      "f'(x) = ",
    );
    return `Varies: ${deriv}`;
  }
  if (analysis.kind === 'cubic') {
    const deriv = formatPolynomialEquation([3 * analysis.a, 2 * analysis.b, analysis.c]).text.replace(
      /^y\s*=\s*/,
      "f'(x) = ",
    );
    return `Varies: ${deriv}`;
  }
  const atOrigin = estimateDerivativeAt(rawExpression, angleUnit, 0);
  return atOrigin !== null
    ? `Varies (at x = 0, gradient ${formatExactOrApprox(atOrigin).text})`
    : 'Varies along the curve';
}

export interface IntervalSolveResult {
  ok: boolean;
  error?: string;
  normalisedEquation: string;
  intervalMin: number;
  intervalMax: number;
  solutions: number[];
  intervalNotice: string;
  summary: string;
  working: string[];
}

/**
 * Numerical equation solver over a stated closed interval [intervalMin, intervalMax]
 * for equations without exact closed-form solutions (e.g. cos(x) = x, 2^x = x + 3, sin(x) = 0.5).
 * Explicitly states that solutions outside the stated interval are not listed.
 */
export function solveEquationInInterval(
  rawInput: string,
  angleUnit: AngleUnit,
  intervalMin: number,
  intervalMax: number,
): IntervalSolveResult {
  const norm = normaliseEquationInput(rawInput);
  const minFmt = Number.isFinite(intervalMin) ? formatExactOrApprox(intervalMin).text : String(intervalMin);
  const maxFmt = Number.isFinite(intervalMax) ? formatExactOrApprox(intervalMax).text : String(intervalMax);
  const intervalNotice = `Solutions outside [${minFmt}, ${maxFmt}] are not listed.`;

  if (!norm) {
    return {
      ok: false,
      error: 'Enter an equation in x such as cos(x) = x or 2^x = x + 3.',
      normalisedEquation: '',
      intervalMin,
      intervalMax,
      solutions: [],
      intervalNotice,
      summary: 'Enter an equation to solve numerically.',
      working: [],
    };
  }

  if (!Number.isFinite(intervalMin) || !Number.isFinite(intervalMax) || intervalMin >= intervalMax) {
    return {
      ok: false,
      error: 'Enter a valid interval with Minimum < Maximum.',
      normalisedEquation: norm,
      intervalMin,
      intervalMax,
      solutions: [],
      intervalNotice,
      summary: 'Invalid interval.',
      working: [],
    };
  }

  const eqParts = norm.split('=');
  if (eqParts.length > 2) {
    return {
      ok: false,
      error: 'Use at most one "=" sign.',
      normalisedEquation: norm,
      intervalMin,
      intervalMax,
      solutions: [],
      intervalNotice,
      summary: 'Too many "=" signs.',
      working: [],
    };
  }

  const exprToZero =
    eqParts.length === 1
      ? eqParts[0].trim()
      : `(${eqParts[0].trim()}) - (${eqParts[1].trim()})`;

  if (!eqParts.every((p) => p.trim().length > 0)) {
    return {
      ok: false,
      error: 'Complete both sides of the "=" sign.',
      normalisedEquation: norm,
      intervalMin,
      intervalMax,
      solutions: [],
      intervalNotice,
      summary: 'Incomplete equation.',
      working: [],
    };
  }

  let ast: MathNode;
  try {
    ast = math.parse(exprToZero);
  } catch {
    return {
      ok: false,
      error: `Could not read "${rawInput.trim()}". Check brackets and operators.`,
      normalisedEquation: norm,
      intervalMin,
      intervalMax,
      solutions: [],
      intervalNotice,
      summary: 'Syntax error.',
      working: [],
    };
  }

  if (containsSymbol(ast, 'y')) {
    return {
      ok: false,
      error: 'Numerical interval solver expects one variable (x) only.',
      normalisedEquation: norm,
      intervalMin,
      intervalMax,
      solutions: [],
      intervalNotice,
      summary: 'Contains y — use x only.',
      working: [],
    };
  }

  try {
    const compiled = ast.compile();
    const evalFn = (x: number): number | null => {
      try {
        const v = Number(compiled.evaluate({ ...makeScalarScope(angleUnit), x }));
        return Number.isFinite(v) ? v : null;
      } catch {
        return null;
      }
    };

    const samples = 1800;
    const gridXs: number[] = [];
    for (let i = 0; i <= samples; i++) {
      gridXs.push(intervalMin + ((intervalMax - intervalMin) * i) / samples);
    }

    // If tan(...) appears, insert sample points tight around asymptotic poles so we do not cross them blindly
    if (/\btan\b/i.test(norm)) {
      const halfPeriod = angleUnit === 'deg' ? 90 : Math.PI / 2;
      const kStart = Math.ceil((intervalMin / halfPeriod - 1) / 2);
      const kEnd = Math.floor((intervalMax / halfPeriod - 1) / 2);
      if (kEnd - kStart >= 0 && kEnd - kStart <= 40) {
        const eps = Math.max(1e-6, (intervalMax - intervalMin) * 1e-5);
        for (let k = kStart; k <= kEnd; k++) {
          const pole = (2 * k + 1) * halfPeriod;
          if (pole - eps > intervalMin) gridXs.push(pole - eps);
          if (pole + eps < intervalMax) gridXs.push(pole + eps);
        }
        gridXs.sort((a, b) => a - b);
      }
    }

    const roots: number[] = [];
    const pushRoot = (r: number) => {
      if (r < intervalMin - 1e-7 || r > intervalMax + 1e-7) return;
      const clamped = cleanZero(Math.min(intervalMax, Math.max(intervalMin, r)));
      if (!roots.some((existing) => Math.abs(existing - clamped) < 1e-4)) {
        roots.push(clamped);
      }
    };

    const ys = gridXs.map((x) => evalFn(x));

    for (let i = 0; i < gridXs.length; i++) {
      const yCurr = ys[i];
      if (yCurr !== null && Math.abs(yCurr) < 1e-9) {
        pushRoot(gridXs[i]);
      }

      if (i === 0) continue;
      const x0 = gridXs[i - 1];
      const x1 = gridXs[i];
      const y0 = ys[i - 1];
      const y1 = yCurr;
      if (y0 === null || y1 === null) continue;

      // Sign-change bisection with pole/asymptote rejection
      if ((y0 > 0 && y1 < 0) || (y0 < 0 && y1 > 0)) {
        const xmCheck = 0.5 * (x0 + x1);
        const ymCheck = evalFn(xmCheck);
        const maxEnd = Math.max(Math.abs(y0), Math.abs(y1));
        if (ymCheck !== null && Math.abs(ymCheck) <= maxEnd * 1.15 + 1e-6) {
          let lo = x0;
          let hi = x1;
          let flo = y0;
          let valid = true;
          for (let iter = 0; iter < 65; iter++) {
            const mid = 0.5 * (lo + hi);
            const fmid = evalFn(mid);
            if (fmid === null || Math.abs(fmid) > Math.max(Math.abs(y0), Math.abs(y1)) * 2 + 50) {
              valid = false;
              break;
            }
            if (Math.abs(fmid) < 1e-12 || Math.abs(hi - lo) < 1e-12) {
              lo = mid;
              hi = mid;
              break;
            }
            if (flo * fmid <= 0) {
              hi = mid;
            } else {
              lo = mid;
              flo = fmid;
            }
          }
          if (valid) {
            const root = 0.5 * (lo + hi);
            const verify = evalFn(root);
            if (verify !== null && Math.abs(verify) < 1e-4) {
              pushRoot(root);
            }
          }
        }
      }

      // Tangential local minimum of |f(x)| (golden-section search)
      if (i >= 2) {
        const yPrev2 = ys[i - 2];
        if (
          yPrev2 !== null &&
          Math.abs(y0) < 0.25 &&
          Math.abs(y0) <= Math.abs(yPrev2) &&
          Math.abs(y0) <= Math.abs(y1)
        ) {
          let a = gridXs[i - 2];
          let b = x1;
          const invPhi = (Math.sqrt(5) - 1) / 2;
          let c = b - invPhi * (b - a);
          let d = a + invPhi * (b - a);
          let fc = evalFn(c);
          let fd = evalFn(d);
          for (let iter = 0; iter < 50; iter++) {
            if (fc === null || fd === null) break;
            if (Math.abs(fc) < Math.abs(fd)) {
              b = d;
              d = c;
              fd = fc;
              c = b - invPhi * (b - a);
              fc = evalFn(c);
            } else {
              a = c;
              c = d;
              fc = fd;
              d = a + invPhi * (b - a);
              fd = evalFn(d);
            }
          }
          const cand = 0.5 * (a + b);
          const fCand = evalFn(cand);
          if (fCand !== null && Math.abs(fCand) < 1e-5) {
            pushRoot(cand);
          }
        }
      }
    }

    roots.sort((a, b) => a - b);
    const rootStr = roots.map((r) => formatExactOrApprox(r).text).join(', ');
    return {
      ok: true,
      normalisedEquation: norm,
      intervalMin,
      intervalMax,
      solutions: roots,
      intervalNotice,
      summary:
        roots.length === 0
          ? `No solutions found inside [${minFmt}, ${maxFmt}].`
          : `x = ${rootStr}`,
      working: [
        `Rewrite ${norm} as f(x) = (${exprToZero}) = 0 (${angleUnit === 'deg' ? 'degrees' : 'radians'}).`,
        `Scan the stated interval [${minFmt}, ${maxFmt}] across ${samples} sub-intervals and refine each bracket by bisection.`,
        roots.length === 0
          ? `No real solutions detected within [${minFmt}, ${maxFmt}].`
          : `Numerical solutions inside [${minFmt}, ${maxFmt}]: x = ${rootStr}.`,
        intervalNotice,
      ],
    };
  } catch {
    return {
      ok: false,
      error: `Could not evaluate "${rawInput.trim()}".`,
      normalisedEquation: norm,
      intervalMin,
      intervalMax,
      solutions: [],
      intervalNotice,
      summary: 'Evaluation error.',
      working: [],
    };
  }
}

export function compareTwoEquations(
  eq1Raw: string,
  eq2Raw: string,
  angleUnit: AngleUnit = 'deg',
  visibleRange?: { xMin: number; xMax: number; yMin: number; yMax: number },
): EquationComparisonResult {
  const analysis1 = analyseEquation(eq1Raw, angleUnit);
  const analysis2 = analyseEquation(eq2Raw, angleUnit);
  const simultaneous = solveSimultaneousPair(eq1Raw, eq2Raw, angleUnit, visibleRange);

  const gradientsAtIntersections = simultaneous.intersections.map((pt) => ({
    point: pt,
    m1: estimateDerivativeAt(eq1Raw, angleUnit, pt.x),
    m2: estimateDerivativeAt(eq2Raw, angleUnit, pt.x),
  }));

  return {
    eq1: eq1Raw,
    eq2: eq2Raw,
    analysis1,
    analysis2,
    simultaneous,
    gradientsSummary1: describeEquationGradient(eq1Raw, angleUnit, analysis1),
    gradientsSummary2: describeEquationGradient(eq2Raw, angleUnit, analysis2),
    gradientsAtIntersections,
  };
}
