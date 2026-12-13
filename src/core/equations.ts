import { all, create, type MathNode } from 'mathjs';
import type { AngleUnit, EquationLineStyle, InequalityShadeMode } from './types';

const math = create(all, {});

export interface EquationSamplePoint {
  x: number;
  y: number;
}

export type InequalityOperator = '<' | '<=' | '>' | '>=';

export interface PiecewiseBranch {
  expr: string;
  condText: string;
  latexExpr: string;
  latexCond: string;
  minX: number | null;
  minInclusive: boolean;
  maxX: number | null;
  maxInclusive: boolean;
  exactX: number | null;
  isOtherwise: boolean;
  matchesX: (x: number) => boolean;
  evaluateY: (x: number) => number | null;
}

export type ParsedEquation =
  | {
      ok: true;
      kind: 'explicit-y' | 'linear-implicit';
      normalised: string;
      latex: string;
      evaluateY: (x: number) => number | null;
      linearCoeffs?: { a: number; b: number; c: number };
    }
  | {
      ok: true;
      kind: 'vertical-x';
      normalised: string;
      latex: string;
      xConstant: number;
      evaluateY: (x: number) => number | null;
    }
  | {
      ok: true;
      kind: 'circle';
      normalised: string;
      latex: string;
      cx: number;
      cy: number;
      r: number;
      evaluateY: (x: number) => number | null;
      evaluateBothY: (x: number) => [number, number] | null;
    }
  | {
      ok: true;
      kind: 'piecewise';
      normalised: string;
      latex: string;
      branches: PiecewiseBranch[];
      evaluateY: (x: number) => number | null;
    }
  | {
      ok: true;
      kind: 'parametric';
      normalised: string;
      latex: string;
      xExpr: string;
      yExpr: string;
      tMin: number;
      tMax: number;
      evaluateY: (x: number) => number | null;
      evaluateParametric: (t: number) => EquationSamplePoint | null;
    }
  | {
      ok: true;
      kind: 'inequality';
      normalised: string;
      latex: string;
      operator: InequalityOperator;
      strict: boolean;
      subKind: 'y-ineq' | 'vertical-ineq' | 'circle-ineq';
      normalizedOp: InequalityOperator;
      xConstant?: number;
      circle?: { cx: number; cy: number; r: number };
      evaluateY: (x: number) => number | null;
      satisfiesPoint: (x: number, y: number) => boolean;
    }
  | {
      ok: false;
      normalised: string;
      latex: string;
      error: string;
    };

export interface SampledEquationGeometry {
  segments: EquationSamplePoint[][];
  endpoints: Array<{ x: number; y: number; inclusive: boolean }>;
  closedLoop?: boolean;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
};

const KNOWN_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'sqrt',
  'cbrt',
  'abs',
  'exp',
  'floor',
  'ceil',
  'round',
]);

const KNOWN_CONSTANTS = new Set(['pi', 'e', 'tau', 'phi']);

export function normaliseEquationInput(raw: string): string {
  let s = raw.trim();
  if (!s) return '';

  // Replace Unicode arithmetic operators, inequality symbols, and minus signs
  s = s
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=');

  // Replace pi symbol and square root symbol
  s = s.replace(/π/g, 'pi');
  s = s.replace(/√\s*\(/g, 'sqrt(');
  s = s.replace(/√\s*([a-zA-Z0-9_.]+)/g, 'sqrt($1)');

  // Convert Unicode superscript runs (e.g. x² -> x^2, x⁻² -> x^(-2), (x+1)² -> (x+1)^2)
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g, (run) => {
    const mapped = Array.from(run)
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? '')
      .join('');
    if (!mapped) return '';
    if (mapped.length === 1 && /^[0-9]$/.test(mapped)) {
      return `^${mapped}`;
    }
    return `^(${mapped})`;
  });

  // Normalise common implicit multiplications while avoiding breaking words like "for" or "tan"
  s = s.replace(/\s+/g, ' ');
  s = s.replace(
    /(\d)\s*(asin|acos|atan|sinh|cosh|tanh|sqrt|cbrt|floor|ceil|round|sin|cos|tan|log|ln|abs|exp|pi|e|x|y|t)\b/gi,
    '$1*$2',
  );
  s = s.replace(/\b(pi|e|x|y|t)\s*(\()/gi, '$1*$2');
  s = s.replace(/(\))\s*(\()/g, '$1*$2');
  s = s.replace(/(\))\s*([a-zA-Z0-9])/g, (m, p1: string, p2: string, offset: number, full: string) => {
    const rest = full.slice(offset + m.length - 1);
    if (/^(for|if|in|else|otherwise|and)\b/i.test(rest)) {
      return `${p1} ${p2}`;
    }
    return `${p1}*${p2}`;
  });
  s = s.replace(/(\d)\s*(\()/g, '$1*$2');
  // Adjacent single-letter variables like xy -> x*y
  s = s.replace(/\b([xy])([xy])\b/gi, '$1*$2');

  return s.trim();
}

function snapTrigZeroOneHalf(val: number): number {
  if (Math.abs(val) < 1e-12) return 0;
  if (Math.abs(val - 0.5) < 1e-12) return 0.5;
  if (Math.abs(val + 0.5) < 1e-12) return -0.5;
  if (Math.abs(val - 1) < 1e-12) return 1;
  if (Math.abs(val + 1) < 1e-12) return -1;
  return val;
}

function makeMathScope(
  angleUnit: AngleUnit,
  vars: Record<string, number>,
): Record<string, unknown> {
  const toRad = (v: number) => (angleUnit === 'deg' ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (angleUnit === 'deg' ? (v * 180) / Math.PI : v);

  return {
    ...vars,
    pi: Math.PI,
    e: Math.E,
    tau: Math.PI * 2,
    phi: (1 + Math.sqrt(5)) / 2,
    log: (v: number, base?: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return NaN;
      if (base !== undefined) {
        if (typeof base !== 'number' || !Number.isFinite(base) || base <= 0 || base === 1) {
          return NaN;
        }
        return Math.log(v) / Math.log(base);
      }
      return Math.log10(v);
    },
    ln: (v: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return NaN;
      return Math.log(v);
    },
    sqrt: (v: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return NaN;
      return Math.sqrt(v);
    },
    cbrt: (v: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.cbrt(v) : NaN),
    abs: (v: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.abs(v) : NaN),
    exp: (v: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.exp(v) : NaN),
    floor: (v: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : NaN),
    ceil: (v: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.ceil(v) : NaN),
    round: (v: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : NaN),
    sin: (v: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) return NaN;
      return snapTrigZeroOneHalf(Math.sin(toRad(v)));
    },
    cos: (v: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) return NaN;
      return snapTrigZeroOneHalf(Math.cos(toRad(v)));
    },
    tan: (v: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) return NaN;
      const rad = toRad(v);
      const c = Math.cos(rad);
      if (Math.abs(c) < 1e-11) return NaN;
      const s = Math.sin(rad);
      return snapTrigZeroOneHalf(s / c);
    },
    asin: (v: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < -1 || v > 1) return NaN;
      return fromRad(Math.asin(v));
    },
    acos: (v: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < -1 || v > 1) return NaN;
      return fromRad(Math.acos(v));
    },
    atan: (v: number) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) return NaN;
      return fromRad(Math.atan(v));
    },
  };
}

function extractRealNumber(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (val && typeof val === 'object') {
    const obj = val as { re?: unknown; im?: unknown; valueOf?: () => unknown };
    if (typeof obj.re === 'number' && typeof obj.im === 'number') {
      if (Math.abs(obj.im) > 1e-10) return null;
      return Number.isFinite(obj.re) ? obj.re : null;
    }
    if (typeof obj.valueOf === 'function') {
      const prim = obj.valueOf();
      if (typeof prim === 'number') {
        return Number.isFinite(prim) ? prim : null;
      }
    }
  }
  return null;
}

function collectNodeSymbols(
  node: MathNode,
  allowedLowerCase: Set<string>,
): { unknownSymbols: string[]; usedVars: Set<string> } {
  const unknown = new Set<string>();
  const usedVars = new Set<string>();

  node.traverse((child, _path, parent) => {
    if (child.type === 'SymbolNode') {
      const name = (child as unknown as { name: string }).name;
      const lower = name.toLowerCase();
      const isFnCall =
        parent !== null &&
        parent !== undefined &&
        parent.type === 'FunctionNode' &&
        (parent as unknown as { fn: MathNode }).fn === child;

      if (isFnCall) {
        if (!KNOWN_FUNCTIONS.has(lower)) {
          unknown.add(name);
        }
        return;
      }

      if (lower === 'x' || lower === 'y' || lower === 't') {
        usedVars.add(lower);
        if (!allowedLowerCase.has(lower)) {
          unknown.add(name);
        }
        return;
      }

      if (KNOWN_CONSTANTS.has(lower)) {
        return;
      }

      unknown.add(name);
    }
  });

  return { unknownSymbols: Array.from(unknown), usedVars };
}

function checkIsAstLinearInXY(node: MathNode): boolean {
  const containsVar = (n: MathNode): boolean => {
    let found = false;
    n.traverse((c, _p, parent) => {
      if (c.type === 'SymbolNode') {
        const isFnCall =
          parent &&
          parent.type === 'FunctionNode' &&
          (parent as unknown as { fn: MathNode }).fn === c;
        if (!isFnCall) {
          const nm = (c as unknown as { name: string }).name.toLowerCase();
          if (nm === 'x' || nm === 'y') found = true;
        }
      }
    });
    return found;
  };

  if (node.type === 'ConstantNode') return true;
  if (node.type === 'SymbolNode') return true;
  if (node.type === 'ParenthesisNode') {
    const content = (node as unknown as { content: MathNode }).content;
    return checkIsAstLinearInXY(content);
  }
  if (node.type === 'FunctionNode') {
    const args = (node as unknown as { args: MathNode[] }).args;
    return args.every((arg) => !containsVar(arg));
  }
  if (node.type === 'OperatorNode') {
    const op = node as unknown as { op: string; args: MathNode[] };
    if (op.op === '+' || op.op === '-') {
      return op.args.every((a) => checkIsAstLinearInXY(a));
    }
    if (op.op === '*') {
      if (op.args.length !== 2) return false;
      const a0Var = containsVar(op.args[0]);
      const a1Var = containsVar(op.args[1]);
      if (a0Var && a1Var) return false;
      return checkIsAstLinearInXY(op.args[0]) && checkIsAstLinearInXY(op.args[1]);
    }
    if (op.op === '/') {
      if (op.args.length !== 2) return false;
      if (containsVar(op.args[1])) return false;
      return checkIsAstLinearInXY(op.args[0]);
    }
    if (op.op === '^') {
      if (op.args.length !== 2) return false;
      return !containsVar(op.args[0]) && !containsVar(op.args[1]);
    }
  }
  return false;
}

/**
 * Polynomial in (x, y) represented as [c, x, y, x^2, xy, y^2].
 * Used for exact quadratic / circle detection (e.g. (x-2)^2 + (y+1)^2 = 16).
 */
type QuadXY = [number, number, number, number, number, number];

function addQuad(a: QuadXY, b: QuadXY): QuadXY {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4], a[5] + b[5]];
}

function subQuad(a: QuadXY, b: QuadXY): QuadXY {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3], a[4] - b[4], a[5] - b[5]];
}

function mulQuad(a: QuadXY, b: QuadXY): QuadXY | null {
  const degOf = (q: QuadXY): number => {
    if (Math.abs(q[3]) > 1e-11 || Math.abs(q[4]) > 1e-11 || Math.abs(q[5]) > 1e-11) return 2;
    if (Math.abs(q[1]) > 1e-11 || Math.abs(q[2]) > 1e-11) return 1;
    return 0;
  };
  if (degOf(a) + degOf(b) > 2) return null;
  return [
    a[0] * b[0],
    a[0] * b[1] + a[1] * b[0],
    a[0] * b[2] + a[2] * b[0],
    a[0] * b[3] + a[3] * b[0] + a[1] * b[1],
    a[0] * b[4] + a[4] * b[0] + a[1] * b[2] + a[2] * b[1],
    a[0] * b[5] + a[5] * b[0] + a[2] * b[2],
  ];
}

function extractQuadraticInXYFromNode(
  node: MathNode,
  angleUnit: AngleUnit,
): QuadXY | null {
  const containsXY = (n: MathNode): boolean => {
    let found = false;
    n.traverse((c, _p, parent) => {
      if (c.type === 'SymbolNode') {
        const isFnCall =
          parent &&
          parent.type === 'FunctionNode' &&
          (parent as unknown as { fn: MathNode }).fn === c;
        if (!isFnCall) {
          const nm = (c as unknown as { name: string }).name.toLowerCase();
          if (nm === 'x' || nm === 'y') found = true;
        }
      }
    });
    return found;
  };

  if (node.type === 'ConstantNode') {
    const v = Number((node as unknown as { value: unknown }).value);
    return Number.isFinite(v) ? [v, 0, 0, 0, 0, 0] : null;
  }
  if (node.type === 'SymbolNode') {
    const nm = (node as unknown as { name: string }).name.toLowerCase();
    if (nm === 'x') return [0, 1, 0, 0, 0, 0];
    if (nm === 'y') return [0, 0, 1, 0, 0, 0];
    if (nm === 'pi') return [Math.PI, 0, 0, 0, 0, 0];
    if (nm === 'e') return [Math.E, 0, 0, 0, 0, 0];
    if (nm === 'tau') return [Math.PI * 2, 0, 0, 0, 0, 0];
    if (nm === 'phi') return [(1 + Math.sqrt(5)) / 2, 0, 0, 0, 0, 0];
    return null;
  }
  if (node.type === 'ParenthesisNode') {
    return extractQuadraticInXYFromNode(
      (node as unknown as { content: MathNode }).content,
      angleUnit,
    );
  }
  if (node.type === 'FunctionNode') {
    const fnNode = node as unknown as { args: MathNode[] };
    if (fnNode.args.some((a) => containsXY(a))) return null;
    try {
      const val = extractRealNumber(node.compile().evaluate(makeMathScope(angleUnit, {})));
      return val !== null ? [val, 0, 0, 0, 0, 0] : null;
    } catch {
      return null;
    }
  }
  if (node.type === 'OperatorNode') {
    const op = node as unknown as { op: string; args: MathNode[] };
    if (op.op === '-' && op.args.length === 1) {
      const p = extractQuadraticInXYFromNode(op.args[0], angleUnit);
      return p ? (p.map((v) => -v) as QuadXY) : null;
    }
    if (op.op === '+' && op.args.length === 1) {
      return extractQuadraticInXYFromNode(op.args[0], angleUnit);
    }
    if (op.args.length !== 2) return null;

    const l = extractQuadraticInXYFromNode(op.args[0], angleUnit);
    const r = extractQuadraticInXYFromNode(op.args[1], angleUnit);
    if (!l || !r) return null;

    if (op.op === '+') return addQuad(l, r);
    if (op.op === '-') return subQuad(l, r);
    if (op.op === '*') return mulQuad(l, r);
    if (op.op === '/') {
      const isConst =
        Math.abs(r[1]) < 1e-12 &&
        Math.abs(r[2]) < 1e-12 &&
        Math.abs(r[3]) < 1e-12 &&
        Math.abs(r[4]) < 1e-12 &&
        Math.abs(r[5]) < 1e-12;
      if (!isConst || Math.abs(r[0]) < 1e-12) return null;
      return l.map((v) => v / r[0]) as QuadXY;
    }
    if (op.op === '^') {
      const isConst =
        Math.abs(r[1]) < 1e-12 &&
        Math.abs(r[2]) < 1e-12 &&
        Math.abs(r[3]) < 1e-12 &&
        Math.abs(r[4]) < 1e-12 &&
        Math.abs(r[5]) < 1e-12;
      if (!isConst) return null;
      const exp = r[0];
      if (!Number.isInteger(exp) || exp < 0 || exp > 2) return null;
      if (exp === 0) return [1, 0, 0, 0, 0, 0];
      if (exp === 1) return l;
      return mulQuad(l, l);
    }
  }
  return null;
}

function tryExtractCircleParams(
  lhsNode: MathNode,
  rhsNode: MathNode,
  angleUnit: AngleUnit,
):
  | { kind: 'circle'; cx: number; cy: number; r: number; leadSign: 1 | -1 }
  | { kind: 'invalid-circle'; error: string }
  | null {
  const lq = extractQuadraticInXYFromNode(lhsNode, angleUnit);
  const rq = extractQuadraticInXYFromNode(rhsNode, angleUnit);
  if (!lq || !rq) return null;
  const diff = subQuad(lq, rq);
  const [c, ax, ay, axx, axy, ayy] = diff;
  if (Math.abs(axx) < 1e-10 && Math.abs(ayy) < 1e-10) {
    return null; // Not quadratic in both
  }
  if (Math.abs(axy) > 1e-9 || Math.abs(axx - ayy) > 1e-9 || Math.abs(axx) < 1e-10) {
    return null;
  }
  const D = ax / axx;
  const E = ay / axx;
  const F = c / axx;
  const cx = Math.abs(D) < 1e-11 ? 0 : -D / 2;
  const cy = Math.abs(E) < 1e-11 ? 0 : -E / 2;
  const rSq = cx * cx + cy * cy - F;
  if (rSq <= 1e-11) {
    return {
      kind: 'invalid-circle',
      error:
        rSq < -1e-9
          ? 'This circle equation has a negative radius squared (r² < 0), so no real points exist.'
          : 'Radius is 0 — increase r² above 0 to plot a circle.',
    };
  }
  return {
    kind: 'circle',
    cx,
    cy,
    r: Math.sqrt(rSq),
    leadSign: axx >= 0 ? 1 : -1,
  };
}

function friendlyParseError(rawExpr: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/unexpected end of expression/i.test(msg)) {
    return `Incomplete expression in "${rawExpr}". Finish typing after the operator (for example y = 2x + 3).`;
  }
  if (/parenthesis\s*\)\s*expected/i.test(msg)) {
    return `Missing a closing bracket ")" in "${rawExpr}".`;
  }
  if (/unexpected operator/i.test(msg)) {
    return `Check the operators in "${rawExpr}" — two operators may be next to each other.`;
  }
  return `Could not read "${rawExpr}". Check brackets, operators, and variable names (use x and y).`;
}

function nodeToLatexSafe(expr: string): string {
  const norm = normaliseEquationInput(expr);
  if (!norm) return '';
  try {
    const parsed = math.parse(norm);
    let tex = parsed.toTex({
      handler: (node: MathNode, options: Record<string, unknown>) => {
        if (node.type === 'FunctionNode') {
          const fnNode = node as unknown as { fn: MathNode; args: MathNode[] };
          const fnName =
            fnNode.fn.type === 'SymbolNode'
              ? (fnNode.fn as unknown as { name: string }).name.toLowerCase()
              : '';
          const argsTex = fnNode.args.map((a) => a.toTex(options)).join(', ');
          if (fnName === 'ln') return `\\ln\\left(${argsTex}\\right)`;
          if (fnName === 'log') return `\\log\\left(${argsTex}\\right)`;
          if (fnName === 'sqrt') return `\\sqrt{${argsTex}}`;
          if (fnName === 'cbrt') return `\\sqrt[3]{${argsTex}}`;
          if (fnName === 'abs') return `\\left|${argsTex}\\right|`;
          if (fnName === 'sin' || fnName === 'cos' || fnName === 'tan') {
            return `\\${fnName}\\left(${argsTex}\\right)`;
          }
          if (fnName === 'asin' || fnName === 'acos' || fnName === 'atan') {
            const base = fnName.slice(1);
            return `\\${base}^{-1}\\left(${argsTex}\\right)`;
          }
        }
        return undefined;
      },
    });
    tex = tex.replace(/\\cdot/g, ' ');
    return tex;
  } catch {
    return rawToFallbackLatex(norm);
  }
}

function rawToFallbackLatex(s: string): string {
  return s
    .replace(/<=/g, '\\le ')
    .replace(/>=/g, '\\ge ')
    .replace(/\bpi\b/gi, '\\pi')
    .replace(/\bsqrt\b/gi, '\\sqrt')
    .replace(/\*/g, ' \\cdot ');
}

function conditionToLatex(cond: string): string {
  const c = normaliseEquationInput(cond);
  if (/^(else|otherwise)$/i.test(c)) return '\\text{otherwise}';
  return c
    .replace(/<=/g, ' \\le ')
    .replace(/>=/g, ' \\ge ')
    .replace(/</g, ' < ')
    .replace(/>/g, ' > ')
    .replace(/\bpi\b/gi, '\\pi');
}

function flipInequalityOperator(op: InequalityOperator): InequalityOperator {
  if (op === '<') return '>';
  if (op === '<=') return '>=';
  if (op === '>') return '<';
  return '<=';
}

function compareWithOperator(lhs: number, op: InequalityOperator, rhs: number): boolean {
  const eps = 1e-10;
  if (op === '<') return lhs < rhs - eps;
  if (op === '<=') return lhs <= rhs + eps;
  if (op === '>') return lhs > rhs + eps;
  return lhs >= rhs - eps;
}

function extractPiecewiseRaw(raw: string): string | null {
  const trimmed = raw.trim();
  const m = trimmed.match(/^(?:y\s*=\s*)?\{([\s\S]+)\}$/i);
  return m ? m[1].trim() : null;
}

function tryMatchParametricSpec(raw: string): {
  xExpr: string;
  yExpr: string;
  tMinStr: string | null;
  tMaxStr: string | null;
} | null {
  const norm = normaliseEquationInput(raw);
  // Pattern: x = ..., y = ... [, t in [a, b]] or [; a <= t <= b]
  const m = norm.match(
    /^x(?:\(\s*t\s*\))?\s*=\s*([^,;]+)[,;]\s*y(?:\(\s*t\s*\))?\s*=\s*([^,;]+)(?:[,;]\s*(.+))?$/i,
  );
  if (!m) return null;
  const xExpr = m[1].trim();
  const yExpr = m[2].trim();
  const rangePart = (m[3] ?? '').trim();

  let tMinStr: string | null = null;
  let tMaxStr: string | null = null;
  if (rangePart) {
    const bracketMatch = rangePart.match(
      /(?:t\s*(?:in|=)\s*)?\[\s*([^,\]]+)\s*,\s*([^\]]+)\s*\]/i,
    );
    const ineqMatch = rangePart.match(
      /^(.+?)\s*<=?\s*t\s*<=?\s*(.+)$/i,
    );
    if (bracketMatch) {
      tMinStr = bracketMatch[1].trim();
      tMaxStr = bracketMatch[2].trim();
    } else if (ineqMatch) {
      tMinStr = ineqMatch[1].trim();
      tMaxStr = ineqMatch[2].trim();
    } else {
      return null;
    }
  }
  return { xExpr, yExpr, tMinStr, tMaxStr };
}

function detectTopLevelInequality(raw: string): {
  lhs: string;
  operator: InequalityOperator;
  rhs: string;
} | null {
  const norm = normaliseEquationInput(raw);
  if (!norm) return null;
  if (/\{[\s\S]*\}/.test(norm)) return null;
  if (/=/.test(norm.replace(/<=|>=/g, ''))) return null;

  const matches = Array.from(norm.matchAll(/<=|>=|<|>/g));
  if (matches.length !== 1) return null;
  const m = matches[0];
  const idx = m.index ?? -1;
  if (idx < 0) return null;
  const operator = m[0] as InequalityOperator;
  return {
    lhs: norm.slice(0, idx).trim(),
    operator,
    rhs: norm.slice(idx + operator.length).trim(),
  };
}

export function equationToLatex(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // Piecewise LaTeX
  const pwBody = extractPiecewiseRaw(trimmed);
  if (pwBody !== null) {
    const branchParts = pwBody
      .split(/[;\n]+/)
      .map((b) => b.trim())
      .filter(Boolean);
    if (branchParts.length > 0) {
      const rows = branchParts.map((bp) => {
        const forSplit = bp.match(/^(.+?)\s+(?:for|if)\s+(.+)$/i);
        const colonSplit = bp.match(/^([^:]+):(.+)$/);
        if (forSplit) {
          return `${nodeToLatexSafe(forSplit[1])} & \\text{for } ${conditionToLatex(forSplit[2])}`;
        }
        if (colonSplit) {
          return `${nodeToLatexSafe(colonSplit[2])} & \\text{for } ${conditionToLatex(colonSplit[1])}`;
        }
        return `${nodeToLatexSafe(bp)} & \\text{for all } x`;
      });
      return `y = \\begin{cases} ${rows.join(' \\\\ ')} \\end{cases}`;
    }
  }

  // Parametric LaTeX
  const param = tryMatchParametricSpec(trimmed);
  if (param) {
    const xTex = nodeToLatexSafe(param.xExpr);
    const yTex = nodeToLatexSafe(param.yExpr);
    if (param.tMinStr && param.tMaxStr) {
      return `x = ${xTex},\\; y = ${yTex},\\; ${nodeToLatexSafe(param.tMinStr)} \\le t \\le ${nodeToLatexSafe(param.tMaxStr)}`;
    }
    return `x = ${xTex},\\; y = ${yTex}`;
  }

  // Inequality LaTeX
  const ineq = detectTopLevelInequality(trimmed);
  if (ineq) {
    const opTex =
      ineq.operator === '<='
        ? '\\le'
        : ineq.operator === '>='
          ? '\\ge'
          : ineq.operator;
    const lhsTex = ineq.lhs ? nodeToLatexSafe(ineq.lhs) : '?';
    const rhsTex = ineq.rhs ? nodeToLatexSafe(ineq.rhs) : '?';
    return `${lhsTex} ${opTex} ${rhsTex}`;
  }

  const normalised = normaliseEquationInput(trimmed);
  const parts = normalised.split('=');
  if (parts.length === 1) {
    return nodeToLatexSafe(parts[0]);
  }
  return parts.map((p) => (p.trim() ? nodeToLatexSafe(p) : '?')).join(' = ');
}

function parsePiecewiseCondition(
  rawCond: string,
  angleUnit: AngleUnit,
): {
  ok: true;
  minX: number | null;
  minInclusive: boolean;
  maxX: number | null;
  maxInclusive: boolean;
  exactX: number | null;
  isOtherwise: boolean;
  matchesX: (x: number) => boolean;
} | {
  ok: false;
  error: string;
} {
  const c = normaliseEquationInput(rawCond);
  if (!c || /^(else|otherwise|all|real)$/i.test(c)) {
    return {
      ok: true,
      minX: null,
      minInclusive: false,
      maxX: null,
      maxInclusive: false,
      exactX: null,
      isOtherwise: true,
      matchesX: () => true,
    };
  }

  // Chained interval: a <= x < b
  const chained = c.match(/^(.+?)\s*(<=|<)\s*x\s*(<=|<)\s*(.+)$/i);
  if (chained) {
    const a = evaluateExpressionScalar(chained[1], angleUnit);
    const b = evaluateExpressionScalar(chained[4], angleUnit);
    if (a === null || b === null) {
      return { ok: false, error: `Could not read interval bounds in "${rawCond}".` };
    }
    if (a > b) {
      return { ok: false, error: `Lower bound exceeds upper bound in "${rawCond}".` };
    }
    const minInc = chained[2] === '<=';
    const maxInc = chained[3] === '<=';
    return {
      ok: true,
      minX: a,
      minInclusive: minInc,
      maxX: b,
      maxInclusive: maxInc,
      exactX: null,
      isOtherwise: false,
      matchesX: (x) =>
        (minInc ? x >= a - 1e-10 : x > a + 1e-10) &&
        (maxInc ? x <= b + 1e-10 : x < b - 1e-10),
    };
  }

  // Single inequality with x on left: x < a, x <= a, x > a, x >= a, x = a
  const leftX = c.match(/^x\s*(<=|>=|<|>|=)\s*(.+)$/i);
  if (leftX) {
    const val = evaluateExpressionScalar(leftX[2], angleUnit);
    if (val === null) {
      return { ok: false, error: `Could not read numeric threshold in "${rawCond}".` };
    }
    const op = leftX[1];
    if (op === '=') {
      return {
        ok: true,
        minX: val,
        minInclusive: true,
        maxX: val,
        maxInclusive: true,
        exactX: val,
        isOtherwise: false,
        matchesX: (x) => Math.abs(x - val) < 1e-9,
      };
    }
    if (op === '<' || op === '<=') {
      const inc = op === '<=';
      return {
        ok: true,
        minX: null,
        minInclusive: false,
        maxX: val,
        maxInclusive: inc,
        exactX: null,
        isOtherwise: false,
        matchesX: (x) => (inc ? x <= val + 1e-10 : x < val - 1e-10),
      };
    }
    const inc = op === '>=';
    return {
      ok: true,
      minX: val,
      minInclusive: inc,
      maxX: null,
      maxInclusive: false,
      exactX: null,
      isOtherwise: false,
      matchesX: (x) => (inc ? x >= val - 1e-10 : x > val + 1e-10),
    };
  }

  // Single inequality with x on right: a <= x
  const rightX = c.match(/^(.+?)\s*(<=|>=|<|>)\s*x$/i);
  if (rightX) {
    const val = evaluateExpressionScalar(rightX[1], angleUnit);
    if (val === null) {
      return { ok: false, error: `Could not read numeric threshold in "${rawCond}".` };
    }
    const flipped = flipInequalityOperator(rightX[2] as InequalityOperator);
    return parsePiecewiseCondition(`x ${flipped} ${val}`, angleUnit);
  }

  return {
    ok: false,
    error: `Unsupported piecewise condition "${rawCond}". Use conditions such as x < 0, x >= 0, or -2 <= x < 3.`,
  };
}

function parsePiecewiseEquation(
  rawInput: string,
  body: string,
  angleUnit: AngleUnit,
): ParsedEquation {
  const normalised = normaliseEquationInput(rawInput);
  const latex = equationToLatex(rawInput);
  const rawBranches = body
    .split(/[;\n]+/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (rawBranches.length === 0) {
    return {
      ok: false,
      normalised,
      latex,
      error: 'Enter at least one piecewise branch, e.g. { x + 2 for x < 0; x² for x >= 0 }.',
    };
  }

  const branches: PiecewiseBranch[] = [];
  for (const rb of rawBranches) {
    let exprStr = rb;
    let condStr = 'otherwise';
    const forMatch = rb.match(/^(.+?)\s+(?:for|if)\s+(.+)$/i);
    const colonMatch = rb.match(/^([^:]+):(.+)$/);
    if (forMatch) {
      exprStr = forMatch[1].trim();
      condStr = forMatch[2].trim();
    } else if (colonMatch) {
      condStr = colonMatch[1].trim();
      exprStr = colonMatch[2].trim();
    }
    exprStr = exprStr.replace(/^y\s*=\s*/i, '').trim();
    const normExpr = normaliseEquationInput(exprStr);
    if (!normExpr) {
      return {
        ok: false,
        normalised,
        latex,
        error: `Missing expression in piecewise branch "${rb}".`,
      };
    }

    let node: MathNode;
    try {
      node = math.parse(normExpr);
    } catch (err) {
      return {
        ok: false,
        normalised,
        latex,
        error: friendlyParseError(exprStr, err),
      };
    }

    const syms = collectNodeSymbols(node, new Set(['x']));
    if (syms.unknownSymbols.length > 0) {
      return {
        ok: false,
        normalised,
        latex,
        error: `Unknown symbol "${syms.unknownSymbols[0]}" in piecewise branch "${exprStr}".`,
      };
    }

    const cond = parsePiecewiseCondition(condStr, angleUnit);
    if (!cond.ok) {
      return {
        ok: false,
        normalised,
        latex,
        error: cond.error,
      };
    }

    const compiled = node.compile();
    const evaluateBranchY = (x: number): number | null => {
      if (!Number.isFinite(x)) return null;
      try {
        return extractRealNumber(compiled.evaluate(makeMathScope(angleUnit, { x })));
      } catch {
        return null;
      }
    };

    branches.push({
      expr: exprStr,
      condText: condStr,
      latexExpr: nodeToLatexSafe(exprStr),
      latexCond: conditionToLatex(condStr),
      minX: cond.minX,
      minInclusive: cond.minInclusive,
      maxX: cond.maxX,
      maxInclusive: cond.maxInclusive,
      exactX: cond.exactX,
      isOtherwise: cond.isOtherwise,
      matchesX: cond.matchesX,
      evaluateY: evaluateBranchY,
    });
  }

  const evaluateY = (x: number): number | null => {
    for (const br of branches) {
      if (br.matchesX(x)) {
        return br.evaluateY(x);
      }
    }
    return null;
  };

  return {
    ok: true,
    kind: 'piecewise',
    normalised,
    latex,
    branches,
    evaluateY,
  };
}

function parseParametricEquation(
  rawInput: string,
  spec: { xExpr: string; yExpr: string; tMinStr: string | null; tMaxStr: string | null },
  angleUnit: AngleUnit,
): ParsedEquation {
  const normalised = normaliseEquationInput(rawInput);
  const latex = equationToLatex(rawInput);

  let xNode: MathNode;
  let yNode: MathNode;
  try {
    xNode = math.parse(normaliseEquationInput(spec.xExpr));
  } catch (err) {
    return { ok: false, normalised, latex, error: friendlyParseError(spec.xExpr, err) };
  }
  try {
    yNode = math.parse(normaliseEquationInput(spec.yExpr));
  } catch (err) {
    return { ok: false, normalised, latex, error: friendlyParseError(spec.yExpr, err) };
  }

  const xSyms = collectNodeSymbols(xNode, new Set(['t']));
  const ySyms = collectNodeSymbols(yNode, new Set(['t']));
  const unknown = [...xSyms.unknownSymbols, ...ySyms.unknownSymbols];
  if (unknown.length > 0) {
    return {
      ok: false,
      normalised,
      latex,
      error: `Use parameter "t" in parametric equations (found "${unknown[0]}"). Example: x = 3cos(t), y = 3sin(t), t in [0, 360].`,
    };
  }

  const tMin =
    spec.tMinStr !== null ? evaluateExpressionScalar(spec.tMinStr, angleUnit) : 0;
  const tMax =
    spec.tMaxStr !== null
      ? evaluateExpressionScalar(spec.tMaxStr, angleUnit)
      : angleUnit === 'deg'
        ? 360
        : 2 * Math.PI;

  if (tMin === null || tMax === null || tMin >= tMax) {
    return {
      ok: false,
      normalised,
      latex,
      error: 'Enter valid parameter bounds [tMin, tMax] with tMin < tMax.',
    };
  }

  const xComp = xNode.compile();
  const yComp = yNode.compile();

  const evaluateParametric = (t: number): EquationSamplePoint | null => {
    if (!Number.isFinite(t)) return null;
    try {
      const scope = makeMathScope(angleUnit, { t });
      const xv = extractRealNumber(xComp.evaluate(scope));
      const yv = extractRealNumber(yComp.evaluate(scope));
      if (xv === null || yv === null) return null;
      return { x: xv, y: yv };
    } catch {
      return null;
    }
  };

  return {
    ok: true,
    kind: 'parametric',
    normalised,
    latex,
    xExpr: spec.xExpr,
    yExpr: spec.yExpr,
    tMin,
    tMax,
    evaluateY: () => null,
    evaluateParametric,
  };
}

function parseInequalityEquation(
  rawInput: string,
  ineq: { lhs: string; operator: InequalityOperator; rhs: string },
  angleUnit: AngleUnit,
): ParsedEquation {
  const normalised = normaliseEquationInput(rawInput);
  const latex = equationToLatex(rawInput);

  if (!ineq.lhs || !ineq.rhs) {
    return {
      ok: false,
      normalised,
      latex,
      error: 'Complete both sides of the inequality, e.g. y < 2x + 1 or 2x + y <= 8.',
    };
  }

  let lhsNode: MathNode;
  let rhsNode: MathNode;
  try {
    lhsNode = math.parse(ineq.lhs);
  } catch (err) {
    return { ok: false, normalised, latex, error: friendlyParseError(ineq.lhs, err) };
  }
  try {
    rhsNode = math.parse(ineq.rhs);
  } catch (err) {
    return { ok: false, normalised, latex, error: friendlyParseError(ineq.rhs, err) };
  }

  const lhsSyms = collectNodeSymbols(lhsNode, new Set(['x', 'y']));
  const rhsSyms = collectNodeSymbols(rhsNode, new Set(['x', 'y']));
  const unknownAll = [...lhsSyms.unknownSymbols, ...rhsSyms.unknownSymbols];
  if (unknownAll.length > 0) {
    return {
      ok: false,
      normalised,
      latex,
      error: `Unknown symbol "${unknownAll[0]}" in inequality.`,
    };
  }

  const strict = ineq.operator === '<' || ineq.operator === '>';
  const lhsComp = lhsNode.compile();
  const rhsComp = rhsNode.compile();

  const satisfiesPoint = (x: number, y: number): boolean => {
    try {
      const l = extractRealNumber(lhsComp.evaluate(makeMathScope(angleUnit, { x, y })));
      const r = extractRealNumber(rhsComp.evaluate(makeMathScope(angleUnit, { x, y })));
      if (l === null || r === null) return false;
      return compareWithOperator(l, ineq.operator, r);
    } catch {
      return false;
    }
  };

  // Case 1: Explicit y op f(x) or f(x) op y
  const lhsIsPureY = ineq.lhs.toLowerCase() === 'y' && !rhsSyms.usedVars.has('y');
  const rhsIsPureY = ineq.rhs.toLowerCase() === 'y' && !lhsSyms.usedVars.has('y');
  if (lhsIsPureY || rhsIsPureY) {
    const fnComp = (lhsIsPureY ? rhsComp : lhsComp);
    const normalizedOp = lhsIsPureY
      ? ineq.operator
      : flipInequalityOperator(ineq.operator);
    const evaluateY = (x: number): number | null => {
      if (!Number.isFinite(x)) return null;
      try {
        return extractRealNumber(fnComp.evaluate(makeMathScope(angleUnit, { x })));
      } catch {
        return null;
      }
    };
    return {
      ok: true,
      kind: 'inequality',
      normalised,
      latex,
      operator: ineq.operator,
      strict,
      subKind: 'y-ineq',
      normalizedOp,
      evaluateY,
      satisfiesPoint,
    };
  }

  // Case 2: Linear inequality ax + by op c
  if (checkIsAstLinearInXY(lhsNode) && checkIsAstLinearInXY(rhsNode)) {
    const evalDiff = (x: number, y: number): number | null => {
      const l = extractRealNumber(lhsComp.evaluate(makeMathScope(angleUnit, { x, y })));
      const r = extractRealNumber(rhsComp.evaluate(makeMathScope(angleUnit, { x, y })));
      return l !== null && r !== null ? l - r : null;
    };
    const c0 = evalDiff(0, 0);
    const f10 = evalDiff(1, 0);
    const f01 = evalDiff(0, 1);
    if (c0 !== null && f10 !== null && f01 !== null) {
      const a = f10 - c0;
      const b = f01 - c0;
      if (Math.abs(a) <= 1e-12 && Math.abs(b) <= 1e-12) {
        return {
          ok: false,
          normalised,
          latex,
          error: 'Both x and y cancelled out in this inequality.',
        };
      }
      if (Math.abs(b) <= 1e-12) {
        const xConst = -c0 / a;
        const normalizedOp = a > 0 ? ineq.operator : flipInequalityOperator(ineq.operator);
        return {
          ok: true,
          kind: 'inequality',
          normalised,
          latex,
          operator: ineq.operator,
          strict,
          subKind: 'vertical-ineq',
          normalizedOp,
          xConstant: xConst,
          evaluateY: () => null,
          satisfiesPoint,
        };
      }
      // a*x + b*y + c0 op 0 => y op' (-a*x - c0) / b
      const normalizedOp = b > 0 ? ineq.operator : flipInequalityOperator(ineq.operator);
      const evaluateY = (x: number): number | null => {
        if (!Number.isFinite(x)) return null;
        const val = (-a * x - c0) / b;
        return Number.isFinite(val) ? val : null;
      };
      return {
        ok: true,
        kind: 'inequality',
        normalised,
        latex,
        operator: ineq.operator,
        strict,
        subKind: 'y-ineq',
        normalizedOp,
        evaluateY,
        satisfiesPoint,
      };
    }
  }

  // Case 3: Circle inequality (x-h)^2 + (y-k)^2 op r^2
  const circleInfo = tryExtractCircleParams(lhsNode, rhsNode, angleUnit);
  if (circleInfo && circleInfo.kind === 'circle') {
    const normalizedOp =
      circleInfo.leadSign > 0 ? ineq.operator : flipInequalityOperator(ineq.operator);
    return {
      ok: true,
      kind: 'inequality',
      normalised,
      latex,
      operator: ineq.operator,
      strict,
      subKind: 'circle-ineq',
      normalizedOp,
      circle: { cx: circleInfo.cx, cy: circleInfo.cy, r: circleInfo.r },
      evaluateY: (x) => {
        const dx = x - circleInfo.cx;
        const inside = circleInfo.r * circleInfo.r - dx * dx;
        return inside >= 0 ? circleInfo.cy + Math.sqrt(inside) : null;
      },
      satisfiesPoint,
    };
  }
  if (circleInfo && circleInfo.kind === 'invalid-circle') {
    return { ok: false, normalised, latex, error: circleInfo.error };
  }

  return {
    ok: false,
    normalised,
    latex,
    error: 'Write inequalities in the form y < f(x), x <= k, ax + by >= c, or x² + y² <= r².',
  };
}

export function parseEquation(rawInput: string, angleUnit: AngleUnit = 'deg'): ParsedEquation {
  const trimmed = rawInput.trim();
  const normalised = normaliseEquationInput(trimmed);
  const latex = equationToLatex(trimmed);

  if (!normalised) {
    return {
      ok: false,
      normalised,
      latex,
      error: 'Enter an equation, such as y = 2x + 3, 2x + y = 8, or x = 4.',
    };
  }

  // Check Piecewise first
  const pwBody = extractPiecewiseRaw(trimmed);
  if (pwBody !== null) {
    return parsePiecewiseEquation(trimmed, pwBody, angleUnit);
  }

  // Check Parametric second
  const param = tryMatchParametricSpec(trimmed);
  if (param) {
    return parseParametricEquation(trimmed, param, angleUnit);
  }

  // Check Inequality third
  const ineq = detectTopLevelInequality(trimmed);
  if (ineq) {
    return parseInequalityEquation(trimmed, ineq, angleUnit);
  }

  const eqParts = normalised.split('=');
  if (eqParts.length > 2) {
    return {
      ok: false,
      normalised,
      latex,
      error: 'An equation can only have one "=" sign.',
    };
  }

  let lhsRaw = '';
  let rhsRaw = '';
  if (eqParts.length === 1) {
    lhsRaw = 'y';
    rhsRaw = eqParts[0].trim();
  } else {
    lhsRaw = eqParts[0].trim();
    rhsRaw = eqParts[1].trim();
    if (!lhsRaw) {
      return {
        ok: false,
        normalised,
        latex,
        error: 'Write a left-hand side before "=", for example y = 2x + 3.',
      };
    }
    if (!rhsRaw) {
      return {
        ok: false,
        normalised,
        latex,
        error: 'Complete the right-hand side after "=", for example y = 2x + 3.',
      };
    }
  }

  let lhsNode: MathNode;
  let rhsNode: MathNode;
  try {
    lhsNode = math.parse(lhsRaw);
  } catch (err) {
    return {
      ok: false,
      normalised,
      latex,
      error: friendlyParseError(lhsRaw, err),
    };
  }

  try {
    rhsNode = math.parse(rhsRaw);
  } catch (err) {
    return {
      ok: false,
      normalised,
      latex,
      error: friendlyParseError(rhsRaw, err),
    };
  }

  const lhsSymbols = collectNodeSymbols(lhsNode, new Set(['x', 'y']));
  const rhsSymbols = collectNodeSymbols(rhsNode, new Set(['x', 'y']));
  const unknownAll = [...lhsSymbols.unknownSymbols, ...rhsSymbols.unknownSymbols];
  if (unknownAll.length > 0) {
    return {
      ok: false,
      normalised,
      latex,
      error: `Unknown symbol "${unknownAll[0]}". Use x, y, numbers, pi, e, or functions such as sin, cos, tan, log, ln and sqrt.`,
    };
  }

  // Case 1: Explicit y = f(x) or f(x) = y
  const lhsIsPureY = lhsRaw.toLowerCase() === 'y' && !rhsSymbols.usedVars.has('y');
  const rhsIsPureY = rhsRaw.toLowerCase() === 'y' && !lhsSymbols.usedVars.has('y');
  if (lhsIsPureY || rhsIsPureY) {
    const fnNode = lhsIsPureY ? rhsNode : lhsNode;
    try {
      const compiled = fnNode.compile();
      compiled.evaluate(makeMathScope(angleUnit, { x: 1 }));
      const evaluateY = (x: number): number | null => {
        if (!Number.isFinite(x)) return null;
        try {
          const rawVal = compiled.evaluate(makeMathScope(angleUnit, { x }));
          return extractRealNumber(rawVal);
        } catch {
          return null;
        }
      };
      return {
        ok: true,
        kind: 'explicit-y',
        normalised,
        latex,
        evaluateY,
      };
    } catch (err) {
      return {
        ok: false,
        normalised,
        latex,
        error: friendlyParseError(lhsIsPureY ? rhsRaw : lhsRaw, err),
      };
    }
  }

  // Case 2: Circle equation (x-h)^2 + (y-k)^2 = r^2 or x^2 + y^2 + Dx + Ey + F = 0
  const circleCheck = tryExtractCircleParams(lhsNode, rhsNode, angleUnit);
  if (circleCheck) {
    if (circleCheck.kind === 'invalid-circle') {
      return {
        ok: false,
        normalised,
        latex,
        error: circleCheck.error,
      };
    }
    const { cx, cy, r } = circleCheck;
    return {
      ok: true,
      kind: 'circle',
      normalised,
      latex,
      cx,
      cy,
      r,
      evaluateY: (x: number) => {
        const dx = x - cx;
        const inside = r * r - dx * dx;
        if (inside < -1e-11) return null;
        return cy + Math.sqrt(Math.max(0, inside));
      },
      evaluateBothY: (x: number) => {
        const dx = x - cx;
        const inside = r * r - dx * dx;
        if (inside < -1e-11) return null;
        const root = Math.sqrt(Math.max(0, inside));
        return [cy - root, cy + root];
      },
    };
  }

  // Case 3: Vertical line x = k or Linear equation ax + by = c
  const isLinear = checkIsAstLinearInXY(lhsNode) && checkIsAstLinearInXY(rhsNode);
  if (!isLinear) {
    return {
      ok: false,
      normalised,
      latex,
      error: 'Rearrange this equation as y = f(x), x = k, ax + by = c, or a circle such as x² + y² = 25.',
    };
  }

  try {
    const lhsComp = lhsNode.compile();
    const rhsComp = rhsNode.compile();
    const evalDiff = (x: number, y: number): number | null => {
      const l = extractRealNumber(lhsComp.evaluate(makeMathScope(angleUnit, { x, y })));
      const r = extractRealNumber(rhsComp.evaluate(makeMathScope(angleUnit, { x, y })));
      if (l === null || r === null) return null;
      return l - r;
    };

    const c0 = evalDiff(0, 0);
    const f10 = evalDiff(1, 0);
    const f01 = evalDiff(0, 1);
    const testPt = evalDiff(2.3, -1.7);
    if (c0 === null || f10 === null || f01 === null || testPt === null) {
      return {
        ok: false,
        normalised,
        latex,
        error: 'Could not evaluate coefficients in this equation.',
      };
    }

    const a = f10 - c0;
    const b = f01 - c0;
    const expectedTest = a * 2.3 + b * -1.7 + c0;
    if (Math.abs(testPt - expectedTest) > 1e-6) {
      return {
        ok: false,
        normalised,
        latex,
        error: 'Rearrange this equation as y = f(x), x = k, or a linear equation ax + by = c.',
      };
    }

    if (Math.abs(a) <= 1e-12 && Math.abs(b) <= 1e-12) {
      return {
        ok: false,
        normalised,
        latex,
        error: 'Both x and y cancelled out. Include x or y (for example 2x + y = 8 or x = 3).',
      };
    }

    if (Math.abs(b) <= 1e-12) {
      const xConstant = -c0 / a;
      return {
        ok: true,
        kind: 'vertical-x',
        normalised,
        latex,
        xConstant,
        evaluateY: () => null,
      };
    }

    const evaluateY = (x: number): number | null => {
      if (!Number.isFinite(x)) return null;
      const val = (-a * x - c0) / b;
      return Number.isFinite(val) ? val : null;
    };

    return {
      ok: true,
      kind: 'linear-implicit',
      normalised,
      latex,
      evaluateY,
      linearCoeffs: { a, b, c: -c0 },
    };
  } catch (err) {
    return {
      ok: false,
      normalised,
      latex,
      error: friendlyParseError(trimmed, err),
    };
  }
}

export function evaluateExpressionScalar(
  rawExpr: string,
  angleUnit: AngleUnit = 'deg',
): number | null {
  const norm = normaliseEquationInput(rawExpr);
  if (!norm) return null;
  try {
    const node = math.parse(norm);
    const { unknownSymbols, usedVars } = collectNodeSymbols(node, new Set());
    if (unknownSymbols.length > 0 || usedVars.size > 0) return null;
    const compiled = node.compile();
    return extractRealNumber(compiled.evaluate(makeMathScope(angleUnit, {})));
  } catch {
    return null;
  }
}

function sampleFunctionOverInterval(
  evalY: (x: number) => number | null,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  sampleCount: number,
  extraCriticalXs: number[] = [],
): EquationSamplePoint[][] {
  const xSpan = xMax - xMin;
  const ySpan = Math.max(1e-6, yMax - yMin);
  if (xSpan <= 0) return [];

  const yClipMin = yMin - ySpan * 0.75;
  const yClipMax = yMax + ySpan * 0.75;

  const xs: number[] = [];
  const count = Math.max(60, sampleCount);
  for (let i = 0; i <= count; i++) {
    xs.push(xMin + (xSpan * i) / count);
  }
  if (xMin < 0 && xMax > 0 && !xs.some((v) => Math.abs(v) < 1e-12)) {
    xs.push(0);
  }
  for (const cx of extraCriticalXs) {
    if (cx > xMin && cx < xMax && !xs.some((v) => Math.abs(v - cx) < 1e-9)) {
      xs.push(cx);
    }
  }
  xs.sort((a, b) => a - b);

  const evalClamped = (x: number): { y: number | null; rawY: number | null } => {
    const rawY = evalY(x);
    if (rawY === null) return { y: null, rawY: null };
    return { y: Math.max(yClipMin, Math.min(yClipMax, rawY)), rawY };
  };

  const segments: EquationSamplePoint[][] = [];
  let current: EquationSamplePoint[] = [];

  const pushPoint = (pt: EquationSamplePoint) => {
    current.push(pt);
  };

  const flushSegment = () => {
    if (current.length >= 2) {
      segments.push(current);
    }
    current = [];
  };

  const processInterval = (
    x0: number,
    y0: number | null,
    rawY0: number | null,
    x1: number,
    y1: number | null,
    rawY1: number | null,
    depth: number,
  ) => {
    if (y0 === null && y1 === null) {
      flushSegment();
      return;
    }

    if (y0 === null && y1 !== null) {
      flushSegment();
      if (depth < 5) {
        const xm = (x0 + x1) / 2;
        const m = evalClamped(xm);
        processInterval(x0, y0, rawY0, xm, m.y, m.rawY, depth + 1);
        processInterval(xm, m.y, m.rawY, x1, y1, rawY1, depth + 1);
        return;
      }
      pushPoint({ x: x1, y: y1 });
      return;
    }

    if (y0 !== null && y1 === null) {
      if (depth < 5) {
        const xm = (x0 + x1) / 2;
        const m = evalClamped(xm);
        processInterval(x0, y0, rawY0, xm, m.y, m.rawY, depth + 1);
        processInterval(xm, m.y, m.rawY, x1, y1, rawY1, depth + 1);
        return;
      }
      if (current.length === 0) pushPoint({ x: x0, y: y0 });
      flushSegment();
      return;
    }

    const r0 = rawY0!;
    const r1 = rawY1!;
    const jump = Math.abs(r1 - r0);
    const oppositeSigns = (r0 > 0 && r1 < 0) || (r0 < 0 && r1 > 0);
    const hugeJump = jump > ySpan * 0.55;
    const bothOutOpposite =
      (r0 > yMax && r1 < yMin) || (r0 < yMin && r1 > yMax);

    // Also test midpoint whenever signs flip across a non-trivial gap so asymptotes like tan(x)
    // or 1/(x-a) are caught even when both endpoints lie inside a large Y window.
    let midpointBlowup = false;
    let cachedMid: { y: number | null; rawY: number | null } | null = null;
    if (oppositeSigns && jump > Math.min(2, ySpan * 0.08) && depth < 6) {
      const xm = (x0 + x1) / 2;
      cachedMid = evalClamped(xm);
      if (
        cachedMid.rawY === null ||
        Math.abs(cachedMid.rawY) > Math.max(Math.abs(r0), Math.abs(r1)) * 1.05
      ) {
        midpointBlowup = true;
      }
    }

    if ((hugeJump || bothOutOpposite || midpointBlowup) && (oppositeSigns || depth < 4)) {
      if (depth < 6) {
        const xm = (x0 + x1) / 2;
        const m = cachedMid ?? evalClamped(xm);
        if (m.rawY === null) {
          if (current.length === 0) pushPoint({ x: x0, y: y0! });
          flushSegment();
          pushPoint({ x: x1, y: y1! });
          return;
        }
        if (
          oppositeSigns &&
          Math.abs(m.rawY) > Math.max(Math.abs(r0), Math.abs(r1)) * 1.1 &&
          Math.abs(m.rawY) > Math.min(4, ySpan * 0.25)
        ) {
          processInterval(x0, y0, rawY0, xm, m.y, m.rawY, depth + 1);
          flushSegment();
          processInterval(xm, m.y, m.rawY, x1, y1, rawY1, depth + 1);
          return;
        }
        processInterval(x0, y0, rawY0, xm, m.y, m.rawY, depth + 1);
        processInterval(xm, m.y, m.rawY, x1, y1, rawY1, depth + 1);
        return;
      }
      if (oppositeSigns || bothOutOpposite) {
        if (current.length === 0) pushPoint({ x: x0, y: y0! });
        flushSegment();
        pushPoint({ x: x1, y: y1! });
        return;
      }
    }

    if (current.length === 0) {
      pushPoint({ x: x0, y: y0! });
    }
    pushPoint({ x: x1, y: y1! });
  };

  let prevX = xs[0];
  let prev = evalClamped(prevX);
  if (prev.y !== null) {
    pushPoint({ x: prevX, y: prev.y });
  }

  for (let i = 1; i < xs.length; i++) {
    const currX = xs[i];
    const curr = evalClamped(currX);
    processInterval(prevX, prev.y, prev.rawY, currX, curr.y, curr.rawY, 0);
    prevX = currX;
    prev = curr;
  }

  flushSegment();
  return segments;
}

function sampleCircleLoop(cx: number, cy: number, r: number, steps = 240): EquationSamplePoint[] {
  const pts: EquationSamplePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (2 * Math.PI * i) / steps;
    pts.push({
      x: cx + r * Math.cos(theta),
      y: cy + r * Math.sin(theta),
    });
  }
  return pts;
}

export function sampleEquationGeometry(
  parsed: Extract<ParsedEquation, { ok: true }>,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  sampleCount = 480,
): SampledEquationGeometry {
  if (parsed.kind === 'vertical-x') {
    const k = parsed.xConstant;
    if (!Number.isFinite(k)) return { segments: [], endpoints: [] };
    const margin = Math.max(1, (xMax - xMin) * 0.25);
    if (k < xMin - margin || k > xMax + margin) return { segments: [], endpoints: [] };
    const yPad = Math.max(1, (yMax - yMin) * 0.15);
    return {
      segments: [
        [
          { x: k, y: yMin - yPad },
          { x: k, y: yMax + yPad },
        ],
      ],
      endpoints: [],
    };
  }

  if (parsed.kind === 'circle') {
    return {
      segments: [sampleCircleLoop(parsed.cx, parsed.cy, parsed.r, 240)],
      endpoints: [],
      closedLoop: true,
    };
  }

  if (parsed.kind === 'parametric') {
    const steps = Math.max(240, Math.min(900, sampleCount));
    const spanT = parsed.tMax - parsed.tMin;
    const xSpan = Math.max(1e-6, xMax - xMin);
    const ySpan = Math.max(1e-6, yMax - yMin);
    const jumpLimit = Math.hypot(xSpan, ySpan) * 0.85;
    const segments: EquationSamplePoint[][] = [];
    let current: EquationSamplePoint[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = parsed.tMin + (spanT * i) / steps;
      const pt = parsed.evaluateParametric(t);
      if (!pt) {
        if (current.length >= 2) segments.push(current);
        current = [];
        continue;
      }
      if (current.length > 0) {
        const prev = current[current.length - 1];
        if (Math.hypot(pt.x - prev.x, pt.y - prev.y) > jumpLimit) {
          if (current.length >= 2) segments.push(current);
          current = [];
        }
      }
      current.push(pt);
    }
    if (current.length >= 2) segments.push(current);
    return { segments, endpoints: [] };
  }

  if (parsed.kind === 'piecewise') {
    const segments: EquationSamplePoint[][] = [];
    const endpoints: Array<{ x: number; y: number; inclusive: boolean }> = [];
    const branchSamples = Math.max(90, Math.round(sampleCount / parsed.branches.length));

    for (const br of parsed.branches) {
      if (br.exactX !== null) {
        const yv = br.evaluateY(br.exactX);
        if (yv !== null) {
          endpoints.push({ x: br.exactX, y: yv, inclusive: true });
        }
        continue;
      }

      const bMin = br.minX !== null ? Math.max(xMin, br.minX) : xMin;
      const bMax = br.maxX !== null ? Math.min(xMax, br.maxX) : xMax;
      if (bMax <= bMin) continue;

      const span = bMax - bMin;
      const stepEps = Math.min(1e-6, span * 1e-4);
      const evalStart = br.minX !== null && !br.minInclusive && bMin === br.minX ? bMin + stepEps : bMin;
      const evalEnd = br.maxX !== null && !br.maxInclusive && bMax === br.maxX ? bMax - stepEps : bMax;
      if (evalEnd <= evalStart) continue;

      const branchSegs = sampleFunctionOverInterval(
        (x) => {
          // Ensure earlier higher-priority branches don't get overwritten if overlapping
          if (br.isOtherwise && parsed.branches.some((other) => other !== br && other.matchesX(x))) {
            return null;
          }
          return br.evaluateY(x);
        },
        evalStart,
        evalEnd,
        yMin,
        yMax,
        branchSamples,
      );
      segments.push(...branchSegs);

      if (br.minX !== null && br.minX >= xMin && br.minX <= xMax) {
        const yEdge = br.evaluateY(br.minX);
        if (yEdge !== null) {
          endpoints.push({ x: br.minX, y: yEdge, inclusive: br.minInclusive });
        }
      }
      if (br.maxX !== null && br.maxX >= xMin && br.maxX <= xMax) {
        const yEdge = br.evaluateY(br.maxX);
        if (yEdge !== null) {
          endpoints.push({ x: br.maxX, y: yEdge, inclusive: br.maxInclusive });
        }
      }
    }

    return { segments, endpoints };
  }

  if (parsed.kind === 'inequality') {
    if (parsed.subKind === 'vertical-ineq' && parsed.xConstant !== undefined) {
      const k = parsed.xConstant;
      const yPad = Math.max(1, (yMax - yMin) * 0.15);
      return {
        segments: [
          [
            { x: k, y: yMin - yPad },
            { x: k, y: yMax + yPad },
          ],
        ],
        endpoints: [],
      };
    }
    if (parsed.subKind === 'circle-ineq' && parsed.circle) {
      return {
        segments: [sampleCircleLoop(parsed.circle.cx, parsed.circle.cy, parsed.circle.r, 240)],
        endpoints: [],
        closedLoop: true,
      };
    }
    return {
      segments: sampleFunctionOverInterval(
        parsed.evaluateY,
        xMin,
        xMax,
        yMin,
        yMax,
        sampleCount,
      ),
      endpoints: [],
    };
  }

  // Standard explicit or linear implicit
  const extraCrit: number[] = [];
  if (/\btan\b/i.test(parsed.normalised)) {
    // Inject common degree/radian pole points if within range and count is small
    for (const halfPeriod of [90, Math.PI / 2]) {
      const kStart = Math.ceil((xMin / halfPeriod - 1) / 2);
      const kEnd = Math.floor((xMax / halfPeriod - 1) / 2);
      if (kEnd - kStart >= 0 && kEnd - kStart <= 40) {
        for (let k = kStart; k <= kEnd; k++) {
          extraCrit.push((2 * k + 1) * halfPeriod);
        }
      }
    }
  }

  return {
    segments: sampleFunctionOverInterval(
      parsed.evaluateY,
      xMin,
      xMax,
      yMin,
      yMax,
      sampleCount,
      extraCrit,
    ),
    endpoints: [],
  };
}

export function sampleEquationSegments(
  parsed: Extract<ParsedEquation, { ok: true }>,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  sampleCount = 480,
): EquationSamplePoint[][] {
  return sampleEquationGeometry(parsed, xMin, xMax, yMin, yMax, sampleCount).segments;
}

export interface InequalityShadingGeometry {
  polygons: EquationSamplePoint[][];
  useEvenOddGridCutout?: {
    outerRect: EquationSamplePoint[];
    innerCircle: EquationSamplePoint[];
  };
}

/**
 * Computes closed polygon geometry in graph coordinates for shading either the
 * required (satisfied) or unwanted (excluded) region of an inequality within [xMin..xMax, yMin..yMax].
 */
export function buildInequalityShadingGeometry(
  parsed: Extract<ParsedEquation, { ok: true; kind: 'inequality' }>,
  shadeMode: InequalityShadeMode,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  sampleCount = 320,
): InequalityShadingGeometry {
  const yPad = Math.max(0.5, (yMax - yMin) * 0.05);
  const xPad = Math.max(0.5, (xMax - xMin) * 0.05);
  const xL = xMin - xPad;
  const xR = xMax + xPad;
  const yBot = yMin - yPad;
  const yTop = yMax + yPad;

  const wantSatisfied = shadeMode === 'required';
  const effectiveOp = wantSatisfied
    ? parsed.normalizedOp
    : flipInequalityOperator(parsed.normalizedOp);
  const shadeAboveOrRightOrOutside = effectiveOp === '>' || effectiveOp === '>=';

  if (parsed.subKind === 'vertical-ineq' && parsed.xConstant !== undefined) {
    const k = parsed.xConstant;
    if (shadeAboveOrRightOrOutside) {
      if (k >= xR) return { polygons: [] };
      const left = Math.max(xL, k);
      return {
        polygons: [
          [
            { x: left, y: yBot },
            { x: xR, y: yBot },
            { x: xR, y: yTop },
            { x: left, y: yTop },
          ],
        ],
      };
    } else {
      if (k <= xL) return { polygons: [] };
      const right = Math.min(xR, k);
      return {
        polygons: [
          [
            { x: xL, y: yBot },
            { x: right, y: yBot },
            { x: right, y: yTop },
            { x: xL, y: yTop },
          ],
        ],
      };
    }
  }

  if (parsed.subKind === 'circle-ineq' && parsed.circle) {
    const loop = sampleCircleLoop(parsed.circle.cx, parsed.circle.cy, parsed.circle.r, 180);
    if (!shadeAboveOrRightOrOutside) {
      return { polygons: [loop] };
    }
    return {
      polygons: [],
      useEvenOddGridCutout: {
        outerRect: [
          { x: xL, y: yBot },
          { x: xR, y: yBot },
          { x: xR, y: yTop },
          { x: xL, y: yTop },
        ],
        innerCircle: loop,
      },
    };
  }

  // y op f(x): close each sampled segment to yTop (if > / >=) or yBot (if < / <=)
  const boundarySegments = sampleFunctionOverInterval(
    parsed.evaluateY,
    xMin,
    xMax,
    yMin,
    yMax,
    sampleCount,
  );
  const horizonY = shadeAboveOrRightOrOutside ? yTop : yBot;
  const polygons: EquationSamplePoint[][] = [];

  for (const seg of boundarySegments) {
    if (seg.length < 2) continue;
    const first = seg[0];
    const last = seg[seg.length - 1];
    polygons.push([
      ...seg,
      { x: last.x, y: horizonY },
      { x: first.x, y: horizonY },
    ]);
  }

  return { polygons };
}

export function equationLineDashArray(
  style: EquationLineStyle,
  strokeWidthPx: number,
): string | undefined {
  const u = Math.max(1.5, strokeWidthPx);
  if (style === 'dashed') return `${u * 4} ${u * 2.5}`;
  if (style === 'dotted') return `${u * 0.9} ${u * 2.2}`;
  if (style === 'dash-dot') return `${u * 4.5} ${u * 2} ${u * 1} ${u * 2}`;
  if (style === 'long-dash') return `${u * 7.5} ${u * 2.5}`;
  return undefined;
}
