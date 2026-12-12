import { all, create, type MathNode } from 'mathjs';
import type { AngleUnit, EquationLineStyle } from './types';

const math = create(all, {});

export interface EquationSamplePoint {
  x: number;
  y: number;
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
      ok: false;
      normalised: string;
      latex: string;
      error: string;
    };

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

  // Replace Unicode arithmetic operators and minus signs
  s = s
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/');

  // Replace pi symbol and square root symbol
  s = s.replace(/π/g, 'pi');
  // √(...) -> sqrt(...)
  s = s.replace(/√\s*\(/g, 'sqrt(');
  // √x or √25 -> sqrt(x) or sqrt(25)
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

  // Normalise common implicit multiplications like 2sin(x), 3pi, 2(x+1), (x+1)(x-1)
  // and preserve exact function calls like sin(x)
  s = s.replace(/\s+/g, ' ');
  s = s.replace(/(\d)\s*(pi|e|x|y|sin|cos|tan|asin|acos|atan|log|ln|sqrt|cbrt|abs|exp)\b/gi, '$1*$2');
  s = s.replace(/\b(pi|e|x|y)\s*(\()/gi, '$1*$2');
  s = s.replace(/(\))\s*(\()/g, '$1*$2');
  s = s.replace(/(\))\s*([a-zA-Z0-9])/g, '$1*$2');
  s = s.replace(/(\d)\s*(\()/g, '$1*$2');
  // Handle adjacent single-letter variables like xy -> x*y (avoid breaking words)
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
      if (Math.abs(c) < 1e-12) return NaN;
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

      if (lower === 'x' || lower === 'y') {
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
    // Allow function only if its arguments don't contain x or y (e.g. sin(30)*x + y = 5)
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
    .replace(/\bpi\b/gi, '\\pi')
    .replace(/\bsqrt\b/gi, '\\sqrt')
    .replace(/\*/g, ' \\cdot ');
}

export function equationToLatex(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const normalised = normaliseEquationInput(trimmed);
  const parts = normalised.split('=');
  if (parts.length === 1) {
    return nodeToLatexSafe(parts[0]);
  }
  return parts.map((p) => (p.trim() ? nodeToLatexSafe(p) : '?')).join(' = ');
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
      // Validate call signature with a harmless test evaluation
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

  // Case 2: Vertical line x = k or Linear equation ax + by = c
  const isLinear = checkIsAstLinearInXY(lhsNode) && checkIsAstLinearInXY(rhsNode);
  if (!isLinear) {
    return {
      ok: false,
      normalised,
      latex,
      error: 'Rearrange this equation as y = f(x), x = k, or a linear equation ax + by = c.',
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
      // a * x + c0 = 0 => x = -c0 / a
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

    // a * x + b * y + c0 = 0 => y = (-a * x - c0) / b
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

export function sampleEquationSegments(
  parsed: Extract<ParsedEquation, { ok: true }>,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  sampleCount = 480,
): EquationSamplePoint[][] {
  if (parsed.kind === 'vertical-x') {
    const k = parsed.xConstant;
    if (!Number.isFinite(k)) return [];
    const margin = Math.max(1, (xMax - xMin) * 0.25);
    if (k < xMin - margin || k > xMax + margin) return [];
    const yPad = Math.max(1, (yMax - yMin) * 0.15);
    return [
      [
        { x: k, y: yMin - yPad },
        { x: k, y: yMax + yPad },
      ],
    ];
  }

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
  // Ensure x = 0 is sampled explicitly if inside range so poles like 6/x split cleanly at x = 0
  if (xMin < 0 && xMax > 0 && !xs.some((v) => Math.abs(v) < 1e-12)) {
    xs.push(0);
    xs.sort((a, b) => a - b);
  }

  const evalClamped = (x: number): { y: number | null; rawY: number | null } => {
    const rawY = parsed.evaluateY(x);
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

  // Recursively bridge or split an interval [x0, x1] when there is a large jump or undefined boundary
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

    // Both y0 and y1 are non-null
    const r0 = rawY0!;
    const r1 = rawY1!;
    const jump = Math.abs(r1 - r0);
    const oppositeSigns = (r0 > 0 && r1 < 0) || (r0 < 0 && r1 > 0);
    const hugeJump = jump > ySpan * 0.55;
    const bothOutOpposite =
      (r0 > yMax && r1 < yMin) || (r0 < yMin && r1 > yMax);

    if ((hugeJump || bothOutOpposite) && (oppositeSigns || depth < 4)) {
      if (depth < 6) {
        const xm = (x0 + x1) / 2;
        const m = evalClamped(xm);
        if (m.rawY === null) {
          if (current.length === 0) pushPoint({ x: x0, y: y0! });
          flushSegment();
          pushPoint({ x: x1, y: y1! });
          return;
        }
        // Check for asymptote blow-up: midpoint magnitude exceeds both endpoints while signs flip
        if (
          oppositeSigns &&
          Math.abs(m.rawY) > Math.max(Math.abs(r0), Math.abs(r1)) * 1.15 &&
          Math.abs(m.rawY) > ySpan * 0.4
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
      // Reached max recursion depth and still jumping across opposite sides -> break across asymptote!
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
