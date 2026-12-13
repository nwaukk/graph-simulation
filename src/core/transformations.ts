import { all, create, type MathNode } from 'mathjs';
import { normaliseEquationInput, parseEquation } from './equations';
import { formatCleanNumber } from './scalesAndAxes';
import type { AngleUnit } from './types';

const math = create(all, {});

export interface TransformationPreset {
  id: string;
  label: string;
  expression: string;
  angleUnit: AngleUnit;
}

export const TRANSFORMATION_PRESETS: ReadonlyArray<TransformationPreset> = [
  { id: 'quad', label: 'Quadratic: y = x²', expression: 'y = x^2', angleUnit: 'deg' },
  { id: 'cubic', label: 'Cubic: y = x³', expression: 'y = x^3', angleUnit: 'deg' },
  { id: 'abs', label: 'Absolute: y = |x|', expression: 'y = abs(x)', angleUnit: 'deg' },
  { id: 'recip', label: 'Reciprocal: y = 6/x', expression: 'y = 6/x', angleUnit: 'deg' },
  { id: 'exp', label: 'Exponential: y = 2^x', expression: 'y = 2^x', angleUnit: 'deg' },
  { id: 'log', label: 'Logarithmic: y = log(x)', expression: 'y = log(x)', angleUnit: 'deg' },
  { id: 'sin', label: 'Sine: y = sin(x)', expression: 'y = sin(x)', angleUnit: 'deg' },
  { id: 'cos', label: 'Cosine: y = cos(x)', expression: 'y = cos(x)', angleUnit: 'deg' },
];

function cleanZero(v: number): number {
  return Math.abs(v) < 1e-10 ? 0 : v;
}

/**
 * Extracts `f(x)` body from `y = f(x)` (or bare `f(x)`), rejecting non-explicit equations.
 */
export function extractTransformBaseBody(
  rawExpr: string,
  angleUnit: AngleUnit = 'deg',
): { ok: true; body: string; originalEquation: string } | { ok: false; error: string } {
  const parsed = parseEquation(rawExpr, angleUnit);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  if (parsed.kind === 'vertical-x' || parsed.kind === 'circle' || parsed.kind === 'piecewise' || parsed.kind === 'parametric' || parsed.kind === 'inequality') {
    return {
      ok: false,
      error: 'Transformation Laboratory requires a function of the form y = f(x), such as y = x², y = sin(x), or y = 2^x.',
    };
  }
  if (parsed.kind === 'linear-implicit' && parsed.linearCoeffs) {
    const { a, b, c } = parsed.linearCoeffs;
    const m = cleanZero(-a / b);
    const intercept = cleanZero(c / b);
    const body =
      Math.abs(m) < 1e-11
        ? formatCleanNumber(intercept)
        : Math.abs(intercept) < 1e-11
          ? `${formatCleanNumber(m)}*x`
          : `${formatCleanNumber(m)}*x ${intercept > 0 ? '+' : '-'} ${formatCleanNumber(Math.abs(intercept))}`;
    return { ok: true, body, originalEquation: `y = ${body}` };
  }

  const norm = normaliseEquationInput(rawExpr);
  const parts = norm.split('=');
  const body =
    parts.length === 1
      ? parts[0].trim()
      : parts[0].trim().toLowerCase() === 'y'
        ? parts[1].trim()
        : parts[0].trim();

  return { ok: true, body, originalEquation: `y = ${body}` };
}

function buildShiftedXString(h: number): string {
  const hc = cleanZero(h);
  if (hc === 0) return 'x';
  const absStr = formatCleanNumber(Math.abs(hc));
  return hc > 0 ? `(x - ${absStr})` : `(x + ${absStr})`;
}

/**
 * Replaces `x` inside `f(x)` with `(x - h)` cleanly using AST inspection so expressions like
 * `y = x^2` with `h = 2` become `y = (x - 2)^2` and `y = sin(x)` becomes `y = sin(x - 2)`.
 */
export function buildTransformedEquationText(
  rawBaseExpr: string,
  a: number,
  h: number,
  k: number,
  angleUnit: AngleUnit = 'deg',
): {
  ok: true;
  originalEquation: string;
  transformedEquation: string;
  symbolicForm: string;
} | {
  ok: false;
  error: string;
} {
  const base = extractTransformBaseBody(rawBaseExpr, angleUnit);
  if (!base.ok) return base;

  const ac = cleanZero(a);
  const hc = cleanZero(h);
  const kc = cleanZero(k);

  let shiftedBody = base.body;
  if (hc !== 0) {
    try {
      const ast = math.parse(base.body);
      const absHStr = formatCleanNumber(Math.abs(hc));
      const innerXExpr = hc > 0 ? `x - ${absHStr}` : `x + ${absHStr}`;

      const substituteNode = (node: MathNode, parentIsCallArg: boolean): MathNode => {
        if (
          node.type === 'SymbolNode' &&
          (node as unknown as { name: string }).name.toLowerCase() === 'x'
        ) {
          return math.parse(parentIsCallArg ? innerXExpr : `(${innerXExpr})`);
        }
        if (node.type === 'FunctionNode') {
          const fn = node as unknown as { fn: MathNode; args: MathNode[] };
          const nextArgs = fn.args.map((arg) => substituteNode(arg, true));
          return new (node.constructor as new (fn: MathNode, args: MathNode[]) => MathNode)(
            fn.fn,
            nextArgs,
          );
        }
        return node.map((child) => substituteNode(child, false));
      };

      const replaced = substituteNode(ast, false);
      shiftedBody = replaced.toString({ parenthesis: 'keep' });
    } catch {
      shiftedBody = base.body.replace(/\bx\b/gi, buildShiftedXString(hc));
    }
  }

  let expr = '';
  if (ac === 0) {
    expr = formatCleanNumber(kc);
  } else {
    const needsWrap =
      shiftedBody.includes('+') ||
      (shiftedBody.includes('-') && !/^\([^)]+\)$/.test(shiftedBody));

    let scaled = shiftedBody;
    if (ac === 1) {
      scaled = shiftedBody;
    } else if (ac === -1) {
      scaled = needsWrap ? `-(${shiftedBody})` : `-${shiftedBody}`;
    } else {
      const aStr = formatCleanNumber(ac);
      scaled = needsWrap ? `${aStr}*(${shiftedBody})` : `${aStr}*${shiftedBody}`;
    }

    if (kc === 0) {
      expr = scaled;
    } else if (kc > 0) {
      expr = `${scaled} + ${formatCleanNumber(kc)}`;
    } else {
      expr = `${scaled} - ${formatCleanNumber(Math.abs(kc))}`;
    }
  }

  // Build crisp symbolic f(x - h) description
  const aSym = ac === 1 ? '' : ac === -1 ? '-' : `${formatCleanNumber(ac)}·`;
  const innerSym =
    hc === 0
      ? 'f(x)'
      : hc > 0
        ? `f(x - ${formatCleanNumber(hc)})`
        : `f(x + ${formatCleanNumber(Math.abs(hc))})`;
  const kSym =
    kc === 0
      ? ''
      : kc > 0
        ? ` + ${formatCleanNumber(kc)}`
        : ` - ${formatCleanNumber(Math.abs(kc))}`;
  const symbolicForm = ac === 0 ? `y = ${formatCleanNumber(kc)}` : `y = ${aSym}${innerSym}${kSym}`;

  return {
    ok: true,
    originalEquation: base.originalEquation,
    transformedEquation: `y = ${expr}`,
    symbolicForm,
  };
}

export function evaluateTransformedY(
  rawBaseExpr: string,
  a: number,
  h: number,
  k: number,
  x: number,
  angleUnit: AngleUnit = 'deg',
): number | null {
  const parsed = parseEquation(rawBaseExpr, angleUnit);
  if (!parsed.ok) return null;
  const fx = parsed.evaluateY(x - h);
  if (fx === null) return null;
  const val = a * fx + k;
  return Number.isFinite(val) ? val : null;
}

export function describeTransformation(a: number, h: number, k: number): string[] {
  const ac = cleanZero(a);
  const hc = cleanZero(h);
  const kc = cleanZero(k);
  const notes: string[] = [];

  if (ac === 0) {
    notes.push(`a = 0 flattens the curve to the horizontal line y = ${formatCleanNumber(kc)}.`);
  } else {
    if (ac < 0) {
      notes.push('Negative a reflects the graph across the X-axis.');
    }
    const mag = Math.abs(ac);
    if (Math.abs(mag - 1) > 1e-9) {
      notes.push(
        mag > 1
          ? `Vertical stretch by scale factor ${formatCleanNumber(mag)}.`
          : `Vertical compression by scale factor ${formatCleanNumber(mag)}.`,
      );
    }
  }

  if (hc > 0) {
    notes.push(
      `f(x − ${formatCleanNumber(hc)}) translates the graph ${formatCleanNumber(hc)} unit${Math.abs(hc) === 1 ? '' : 's'} to the right.`,
    );
  } else if (hc < 0) {
    const absH = Math.abs(hc);
    notes.push(
      `f(x + ${formatCleanNumber(absH)}) translates the graph ${formatCleanNumber(absH)} unit${absH === 1 ? '' : 's'} to the left.`,
    );
  }

  if (kc > 0) {
    notes.push(
      `+ ${formatCleanNumber(kc)} translates the graph ${formatCleanNumber(kc)} unit${Math.abs(kc) === 1 ? '' : 's'} up.`,
    );
  } else if (kc < 0) {
    const absK = Math.abs(kc);
    notes.push(
      `− ${formatCleanNumber(absK)} translates the graph ${formatCleanNumber(absK)} unit${absK === 1 ? '' : 's'} down.`,
    );
  }

  if (notes.length === 0) {
    notes.push('Identity transformation (a = 1, h = 0, k = 0): matches the original curve.');
  }

  return notes;
}
