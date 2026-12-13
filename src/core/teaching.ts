import {
  analyseEquation,
  computeTwoPointGradient,
  formatExactOrApprox,
  formatPointText,
} from './analysis';
import { parseEquation, sampleEquationSegments } from './equations';
import { getMmPerUnit } from './coordinates';
import {
  computeVisibleGraphRange,
  formatCleanNumber,
  formatScaleShort,
  snapMmToGridline,
} from './scalesAndAxes';
import { solveSimultaneousPair } from './solver';
import type { AngleUnit, AxisScale, EquationObject, GraphPageConfig } from './types';

export type ConstructionAnimationKind = 'linear' | 'quadratic' | 'simultaneous';
export type DynamicDemoKind = 'axis-movement' | 'scale-change' | 'gradient-triangle';
export type TeachingAnimationKind = ConstructionAnimationKind | DynamicDemoKind;
export type TeachingAnimationSpeed = 0.5 | 1 | 1.5 | 2;

export interface TeachingStepDefinition {
  id: string;
  title: string;
  description: string;
}

export interface TeachingChecklistItem {
  id: string;
  stepNumber: number;
  title: string;
  guidance: string;
}

export interface FormulaReferenceEntry {
  label: string;
  latex: string;
  fallback: string;
  note?: string;
}

export interface FormulaReferenceTopic {
  id:
    | 'gradient'
    | 'straight-line'
    | 'quadratic'
    | 'simultaneous'
    | 'roots-intercepts'
    | 'coordinate-geometry';
  title: string;
  items: FormulaReferenceEntry[];
}

export interface LinearConstructionScene {
  kind: 'linear';
  expression: string;
  m: number;
  c: number;
  tableRows: Array<{ x: number; y: number }>;
  segments: Array<Array<{ x: number; y: number }>>;
  yIntercept: { x: number; y: number };
  xIntercept: { x: number; y: number } | null;
  gradientP1: { x: number; y: number };
  gradientP2: { x: number; y: number };
  gradientText: string;
  steps: TeachingStepDefinition[];
}

export interface QuadraticConstructionScene {
  kind: 'quadratic';
  expression: string;
  a: number;
  b: number;
  c: number;
  points: Array<{ x: number; y: number }>;
  segments: Array<Array<{ x: number; y: number }>>;
  turningPoint: { x: number; y: number; extremum: 'minimum' | 'maximum' };
  roots: number[];
  hasRealRoots: boolean;
  axisOfSymmetryX: number;
  steps: TeachingStepDefinition[];
}

export interface SimultaneousConstructionScene {
  kind: 'simultaneous';
  eq1Expression: string;
  eq2Expression: string;
  segments1: Array<Array<{ x: number; y: number }>>;
  segments2: Array<Array<{ x: number; y: number }>>;
  intersections: Array<{ x: number; y: number }>;
  relationKind: 'unique' | 'parallel' | 'coincident' | 'none';
  summary: string;
  steps: TeachingStepDefinition[];
}

export type ConstructionScene =
  | LinearConstructionScene
  | QuadraticConstructionScene
  | SimultaneousConstructionScene;

export interface DynamicDemoSnapshot {
  kind: DynamicDemoKind;
  stepIndex: number;
  stepCount: number;
  title: string;
  description: string;
  configOverride?: GraphPageConfig;
  gradientOverride?: {
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    runFraction: number;
    riseFraction: number;
    chordFraction: number;
    showResult: boolean;
    formulaText: string;
  };
}

export const CONSTRUCTION_STEP_DEFS: Record<
  ConstructionAnimationKind,
  TeachingStepDefinition[]
> = {
  linear: [
    {
      id: 'table',
      title: '1. Build a table of values',
      description: 'Substitute simple integer values of x into the rule to calculate y.',
    },
    {
      id: 'points',
      title: '2. Plot the points',
      description: 'Mark each (x, y) coordinate neatly with a sharp cross on the grid.',
    },
    {
      id: 'line',
      title: '3. Draw the straight line',
      description: 'Align a straightedge through all points and extend across the grid.',
    },
    {
      id: 'intercepts',
      title: '4. Mark the intercepts',
      description: 'Identify where the line crosses the Y-axis (x = 0) and X-axis (y = 0).',
    },
    {
      id: 'gradient',
      title: '5. Show the gradient triangle',
      description: 'Draw a right triangle between two points to show rise / run (Δy / Δx).',
    },
  ],
  quadratic: [
    {
      id: 'points',
      title: '1. Plot table points',
      description: 'Plot symmetric (x, y) points either side of the turning point.',
    },
    {
      id: 'curve',
      title: '2. Draw the smooth curve',
      description: 'Join the plotted crosses in one smooth continuous parabolic arc.',
    },
    {
      id: 'turning-point',
      title: '3. Mark the turning point',
      description: 'Locate the minimum or maximum vertex where the gradient is zero.',
    },
    {
      id: 'roots',
      title: '4. Mark roots on the X-axis',
      description: 'Read the x-intercepts where y = 0 (or note if there are no real roots).',
    },
    {
      id: 'axis-of-symmetry',
      title: '5. Draw the axis of symmetry',
      description: 'Sketch the dashed vertical mirror line through the vertex.',
    },
  ],
  simultaneous: [
    {
      id: 'first-line',
      title: '1. Draw the first line',
      description: 'Plot and label the first equation cleanly on the Cartesian axes.',
    },
    {
      id: 'second-line',
      title: '2. Draw the second line',
      description: 'Plot the second equation on the same set of axes.',
    },
    {
      id: 'intersection',
      title: '3. Locate the intersection',
      description: 'Find the point where both graphs cross and satisfy both equations.',
    },
    {
      id: 'projections',
      title: '4. Drop dotted projections',
      description: 'Draw dotted vertical and horizontal guides down to both axes.',
    },
    {
      id: 'solution',
      title: '5. State the solution',
      description: 'Read the exact (x, y) coordinate pair from the axes.',
    },
  ],
};

export const DYNAMIC_DEMO_STEPS: Record<DynamicDemoKind, TeachingStepDefinition[]> = {
  'axis-movement': [
    {
      id: 'origin-centre',
      title: '1. Centred axes',
      description: 'Origin near the centre displays all four quadrants equally.',
    },
    {
      id: 'origin-q1',
      title: '2. Shift to Quadrant I',
      description: 'Move the origin bottom-left when all x and y values are positive.',
    },
    {
      id: 'origin-upper',
      title: '3. Shift up for negative Y',
      description: 'Move the X-axis higher when negative y values need more space.',
    },
    {
      id: 'origin-restore',
      title: '4. Align to major gridlines',
      description: 'Axes rest cleanly on major 2 cm gridlines so every tick reads easily.',
    },
  ],
  'scale-change': [
    {
      id: 'scale-1-1',
      title: '1. Standard scale (1 cm : 1 unit)',
      description: '2 cm major square equals 2 units on both axes.',
    },
    {
      id: 'scale-2-1',
      title: '2. Stretched X-axis (2 cm : 1 unit)',
      description: 'Zooms in horizontally; curve spreads wider across the paper.',
    },
    {
      id: 'scale-1-2',
      title: '3. Compressed Y-axis (1 cm : 2 units)',
      description: 'Doubles the vertical range without changing the paper size.',
    },
    {
      id: 'scale-1-5',
      title: '4. Wide Y range (1 cm : 5 units)',
      description: 'Fits steep quadratics or high-value tables cleanly on one page.',
    },
  ],
  'gradient-triangle': [
    {
      id: 'pick-points',
      title: '1. Choose two grid points',
      description: 'Select P₁ and P₂ cleanly on grid intersections or on the line.',
    },
    {
      id: 'draw-run',
      title: '2. Measure Run (Δx)',
      description: 'Draw the horizontal leg from x₁ to x₂.',
    },
    {
      id: 'draw-rise',
      title: '3. Measure Rise (Δy)',
      description: 'Draw the vertical leg from y₁ up or down to y₂.',
    },
    {
      id: 'compute-m',
      title: '4. Divide Rise by Run',
      description: 'Join P₁ to P₂ and compute m = Δy / Δx.',
    },
  ],
};

export const TEACHING_CHECKLIST_ITEMS: TeachingChecklistItem[] = [
  {
    id: 'identify-variables',
    stepNumber: 1,
    title: 'Identify variables',
    guidance: 'Decide which quantity goes on the horizontal (X) axis and vertical (Y) axis.',
  },
  {
    id: 'x-range',
    stepNumber: 2,
    title: 'X range',
    guidance: 'Find the minimum and maximum X values required by the question or table.',
  },
  {
    id: 'y-range',
    stepNumber: 3,
    title: 'Y range',
    guidance: 'Find the minimum and maximum Y values so every point stays on the grid.',
  },
  {
    id: 'choose-scales',
    stepNumber: 4,
    title: 'Choose scales',
    guidance: 'Pick clean 1, 2, or 5 (× 10ⁿ) steps per 1 cm or 2 cm square that fill most of the page.',
  },
  {
    id: 'position-axes',
    stepNumber: 5,
    title: 'Position axes',
    guidance: 'Draw axes along major gridlines using a ruler, leaving space for numbers and titles.',
  },
  {
    id: 'label-axes',
    stepNumber: 6,
    title: 'Label axes',
    guidance: 'Write variable symbols or titles with units beside both arrowheads.',
  },
  {
    id: 'number-axes',
    stepNumber: 7,
    title: 'Number axes',
    guidance: 'Mark even intervals along major gridlines with a clear 0 at the origin.',
  },
  {
    id: 'plot-points',
    stepNumber: 8,
    title: 'Plot points',
    guidance: 'Plot each coordinate pair carefully using sharp × crosses.',
  },
  {
    id: 'draw-graph',
    stepNumber: 9,
    title: 'Draw graph',
    guidance: 'Rule straight lines with a straightedge or draw curves smoothly without feathering.',
  },
  {
    id: 'label-graph',
    stepNumber: 10,
    title: 'Label graph',
    guidance: 'Write the equation beside the line/curve or include a clear legend.',
  },
  {
    id: 'mark-solutions',
    stepNumber: 11,
    title: 'Mark solutions',
    guidance: 'Highlight intercepts, roots, turning points or intersections with dotted axis guides.',
  },
  {
    id: 'state-conclusion',
    stepNumber: 12,
    title: 'State conclusion',
    guidance: 'Write out the final answer clearly with correct units and precision.',
  },
];

export const FORMULA_REFERENCE_TOPICS: FormulaReferenceTopic[] = [
  {
    id: 'gradient',
    title: 'Gradient',
    items: [
      {
        label: 'Gradient between two points',
        latex: 'm = \\frac{y_2 - y_1}{x_2 - x_1}',
        fallback: 'm = (y2 - y1) / (x2 - x1)',
        note: 'Positive slopes upwards; negative slopes downwards; 0 is horizontal; Δx = 0 is undefined.',
      },
      {
        label: 'Parallel & perpendicular lines',
        latex: 'm_1 = m_2 \\qquad m_1 m_2 = -1',
        fallback: 'Parallel: m1 = m2; Perpendicular: m1 * m2 = -1',
        note: 'Perpendicularity is geometric on paper only when X and Y scales are equal.',
      },
    ],
  },
  {
    id: 'straight-line',
    title: 'Straight line',
    items: [
      {
        label: 'Gradient-intercept form',
        latex: 'y = mx + c',
        fallback: 'y = mx + c',
        note: 'm is the gradient; c is the y-intercept at (0, c).',
      },
      {
        label: 'Point-gradient & standard forms',
        latex: 'y - y_1 = m(x - x_1) \\qquad ax + by = c',
        fallback: 'y - y1 = m(x - x1); ax + by = c',
      },
    ],
  },
  {
    id: 'quadratic',
    title: 'Quadratic',
    items: [
      {
        label: 'Standard & completed-square forms',
        latex: 'y = ax^2 + bx + c = a(x - h)^2 + k',
        fallback: 'y = ax^2 + bx + c = a(x - h)^2 + k',
        note: 'Turning point is (h, k) where h = -b/(2a). Minimum if a > 0, maximum if a < 0.',
      },
      {
        label: 'Quadratic formula & discriminant',
        latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}, \\qquad \\Delta = b^2 - 4ac',
        fallback: 'x = (-b +/- sqrt(b^2 - 4ac)) / (2a), Delta = b^2 - 4ac',
        note: 'Δ > 0 gives 2 real roots; Δ = 0 gives 1 repeated root; Δ < 0 gives no real roots.',
      },
    ],
  },
  {
    id: 'simultaneous',
    title: 'Simultaneous equations',
    items: [
      {
        label: 'Graphical intersection',
        latex: '\\text{Line 1} \\cap \\text{Line 2} = (x, y)',
        fallback: 'Intersection (x, y) satisfies both equations',
        note: 'Parallel lines (same gradient, different c) have no solution; coincident lines have infinitely many.',
      },
      {
        label: 'Elimination & substitution',
        latex: 'a_1x + b_1y = c_1, \\quad a_2x + b_2y = c_2',
        fallback: 'a1x + b1y = c1, a2x + b2y = c2',
      },
    ],
  },
  {
    id: 'roots-intercepts',
    title: 'Roots and intercepts',
    items: [
      {
        label: 'Axes intercepts',
        latex: '\\text{Y-intercept: } x = 0 \\qquad \\text{X-intercept (roots): } y = 0',
        fallback: 'Y-intercept: set x = 0; X-intercept (roots): set y = 0',
      },
      {
        label: 'Quadratic root sum, product & symmetry',
        latex: 'x_{\\text{sym}} = \\frac{r_1 + r_2}{2} = -\\frac{b}{2a}, \\qquad r_1 r_2 = \\frac{c}{a}',
        fallback: 'x_sym = (r1 + r2)/2 = -b/(2a), r1*r2 = c/a',
      },
    ],
  },
  {
    id: 'coordinate-geometry',
    title: 'Coordinate geometry',
    items: [
      {
        label: 'Midpoint & distance',
        latex: 'M = \\left(\\frac{x_1+x_2}{2},\\, \\frac{y_1+y_2}{2}\\right), \\quad d = \\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}',
        fallback: 'M = ((x1+x2)/2, (y1+y2)/2), d = sqrt((x2-x1)^2 + (y2-y1)^2)',
      },
      {
        label: 'Circle equation',
        latex: '(x - h)^2 + (y - k)^2 = r^2',
        fallback: '(x - h)^2 + (y - k)^2 = r^2',
        note: 'Centre (h, k), radius r. Appears circular on paper when X and Y scales are equal.',
      },
    ],
  },
];

export function buildConstructionScene(
  kind: ConstructionAnimationKind,
  pageEquations: EquationObject[],
  config: GraphPageConfig,
): ConstructionScene {
  const visibleRange = computeVisibleGraphRange(config);
  const visibleEqs = pageEquations.filter((e) => e.visible);

  if (kind === 'linear') {
    let targetExpr = 'y = 2x + 3';
    let targetAngleUnit: AngleUnit = 'deg';
    let analysis = analyseEquation(targetExpr, targetAngleUnit);

    for (const eq of visibleEqs) {
      const a = analyseEquation(eq.expression, eq.angleUnit);
      if (a.kind === 'linear') {
        targetExpr = eq.expression;
        targetAngleUnit = eq.angleUnit;
        analysis = a;
        break;
      }
    }

    const parsed = parseEquation(targetExpr, targetAngleUnit);
    const lin =
      analysis.kind === 'linear'
        ? analysis
        : (analyseEquation('y = 2x + 3', 'deg') as Extract<
            ReturnType<typeof analyseEquation>,
            { kind: 'linear' }
          >);

    const xMinInt = Math.max(-3, Math.ceil(visibleRange.xMin));
    const xMaxInt = Math.min(3, Math.floor(visibleRange.xMax));
    const tableRows: Array<{ x: number; y: number }> = [];
    for (let x = xMinInt; x <= xMaxInt && tableRows.length < 6; x++) {
      const y = Number((lin.m * x + lin.c).toFixed(4));
      tableRows.push({ x, y });
    }
    if (tableRows.length < 2) {
      for (let x = -2; x <= 2; x++) {
        tableRows.push({ x, y: Number((lin.m * x + lin.c).toFixed(4)) });
      }
    }

    const segments = parsed.ok
      ? sampleEquationSegments(
          parsed,
          visibleRange.xMin,
          visibleRange.xMax,
          visibleRange.yMin,
          visibleRange.yMax,
          240,
        )
      : [
          [
            { x: visibleRange.xMin, y: lin.m * visibleRange.xMin + lin.c },
            { x: visibleRange.xMax, y: lin.m * visibleRange.xMax + lin.c },
          ],
        ];

    const p1 = tableRows[0] ?? { x: 0, y: lin.c };
    const p2 = tableRows[Math.min(2, tableRows.length - 1)] ?? { x: 2, y: lin.m * 2 + lin.c };
    const grad = computeTwoPointGradient(p1, p2);

    return {
      kind: 'linear',
      expression: targetExpr,
      m: lin.m,
      c: lin.c,
      tableRows,
      segments,
      yIntercept: lin.yIntercept,
      xIntercept: lin.xIntercept,
      gradientP1: p1,
      gradientP2: p2,
      gradientText: grad.shortText,
      steps: CONSTRUCTION_STEP_DEFS.linear,
    };
  }

  if (kind === 'quadratic') {
    let targetExpr = 'y = x² - 4x + 3';
    let targetAngleUnit: AngleUnit = 'deg';
    let analysis = analyseEquation(targetExpr, targetAngleUnit);

    for (const eq of visibleEqs) {
      const a = analyseEquation(eq.expression, eq.angleUnit);
      if (a.kind === 'quadratic') {
        targetExpr = eq.expression;
        targetAngleUnit = eq.angleUnit;
        analysis = a;
        break;
      }
    }

    const q =
      analysis.kind === 'quadratic'
        ? analysis
        : (analyseEquation('y = x² - 4x + 3', 'deg') as Extract<
            ReturnType<typeof analyseEquation>,
            { kind: 'quadratic' }
          >);
    const parsed = parseEquation(targetExpr, targetAngleUnit);

    const hRound = Math.round(q.turningPoint.x);
    const points: Array<{ x: number; y: number }> = [];
    for (let dx = -3; dx <= 3; dx++) {
      const x = hRound + dx;
      const y = Number((q.a * x * x + q.b * x + q.c).toFixed(4));
      points.push({ x, y });
    }

    const segments = parsed.ok
      ? sampleEquationSegments(
          parsed,
          visibleRange.xMin,
          visibleRange.xMax,
          visibleRange.yMin,
          visibleRange.yMax,
          360,
        )
      : [];

    return {
      kind: 'quadratic',
      expression: targetExpr,
      a: q.a,
      b: q.b,
      c: q.c,
      points,
      segments,
      turningPoint: q.turningPoint,
      roots: q.roots,
      hasRealRoots: q.hasRealRoots,
      axisOfSymmetryX: q.axisOfSymmetryX,
      steps: CONSTRUCTION_STEP_DEFS.quadratic,
    };
  }

  // Simultaneous
  let eq1Expression = '2x + y = 8';
  let eq2Expression = 'x + y = 5';
  let angleUnit: AngleUnit = 'deg';

  const intersectableVisible = visibleEqs.filter((eq) => {
    const p = parseEquation(eq.expression, eq.angleUnit);
    return p.ok && p.kind !== 'inequality' && p.kind !== 'parametric';
  });
  if (intersectableVisible.length >= 2) {
    eq1Expression = intersectableVisible[0].expression;
    eq2Expression = intersectableVisible[1].expression;
    angleUnit = intersectableVisible[0].angleUnit;
  }

  const p1 = parseEquation(eq1Expression, angleUnit);
  const p2 = parseEquation(eq2Expression, angleUnit);
  const segments1 = p1.ok
    ? sampleEquationSegments(
        p1,
        visibleRange.xMin,
        visibleRange.xMax,
        visibleRange.yMin,
        visibleRange.yMax,
        280,
      )
    : [];
  const segments2 = p2.ok
    ? sampleEquationSegments(
        p2,
        visibleRange.xMin,
        visibleRange.xMax,
        visibleRange.yMin,
        visibleRange.yMax,
        280,
      )
    : [];

  const solved = solveSimultaneousPair(eq1Expression, eq2Expression, angleUnit, visibleRange);
  const relationKind =
    solved.kind === 'unique'
      ? 'unique'
      : solved.kind === 'parallel'
        ? 'parallel'
        : solved.kind === 'coincident'
          ? 'coincident'
          : 'none';

  return {
    kind: 'simultaneous',
    eq1Expression,
    eq2Expression,
    segments1,
    segments2,
    intersections: solved.valid ? solved.intersections : [],
    relationKind,
    summary: solved.summary,
    steps: CONSTRUCTION_STEP_DEFS.simultaneous,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function computeDynamicDemoSnapshot(
  kind: DynamicDemoKind,
  stepIndex: number,
  progress: number,
  baseConfig: GraphPageConfig,
  reducedMotion: boolean,
  userGradient?: { p1: { x: number; y: number } | null; p2: { x: number; y: number } | null },
): DynamicDemoSnapshot {
  const stepDefs = DYNAMIC_DEMO_STEPS[kind];
  const clampedStep = Math.max(0, Math.min(stepDefs.length - 1, stepIndex));
  const stepMeta = stepDefs[clampedStep];
  const t = reducedMotion ? 1 : Math.max(0, Math.min(1, progress));

  if (kind === 'axis-movement') {
    const centreX = snapMmToGridline(
      baseConfig.gridWidthMm / 2,
      baseConfig.majorStepMm,
      baseConfig.gridWidthMm,
    );
    const centreY = snapMmToGridline(
      baseConfig.gridHeightMm / 2,
      baseConfig.majorStepMm,
      baseConfig.gridHeightMm,
    );
    const q1X = snapMmToGridline(
      baseConfig.majorStepMm * 1,
      baseConfig.majorStepMm,
      baseConfig.gridWidthMm,
    );
    const q1Y = snapMmToGridline(
      Math.max(baseConfig.majorStepMm, baseConfig.gridHeightMm - baseConfig.majorStepMm),
      baseConfig.majorStepMm,
      baseConfig.gridHeightMm,
    );
    const upperY = snapMmToGridline(
      baseConfig.majorStepMm * 2,
      baseConfig.majorStepMm,
      baseConfig.gridHeightMm,
    );

    const targets = [
      { x: centreX, y: centreY },
      { x: q1X, y: q1Y },
      { x: centreX, y: upperY },
      { x: baseConfig.originMm.x, y: baseConfig.originMm.y },
    ];
    const prevIdx = (clampedStep + targets.length - 1) % targets.length;
    const from = clampedStep === 0 ? baseConfig.originMm : targets[prevIdx];
    const to = targets[clampedStep];
    const originX = Number(lerp(from.x, to.x, t).toFixed(2));
    const originY = Number(lerp(from.y, to.y, t).toFixed(2));

    const overrideConfig: GraphPageConfig = {
      ...baseConfig,
      originMm: { x: originX, y: originY },
      scaleX: { ...baseConfig.scaleX },
      scaleY: { ...baseConfig.scaleY },
      axisNames: { ...baseConfig.axisNames },
      gridSettings: {
        minor: { ...baseConfig.gridSettings.minor },
        middle: { ...baseConfig.gridSettings.middle },
        major: { ...baseConfig.gridSettings.major },
      },
    };

    const range = computeVisibleGraphRange(overrideConfig);
    return {
      kind,
      stepIndex: clampedStep,
      stepCount: stepDefs.length,
      title: stepMeta.title,
      description: `${stepMeta.description} Visible X: [${formatCleanNumber(range.xMin)}, ${formatCleanNumber(range.xMax)}], Y: [${formatCleanNumber(range.yMin)}, ${formatCleanNumber(range.yMax)}].`,
      configOverride: overrideConfig,
    };
  }

  if (kind === 'scale-change') {
    const scalePresets: Array<{ scaleX: AxisScale; scaleY: AxisScale }> = [
      { scaleX: { cm: 1, units: 1 }, scaleY: { cm: 1, units: 1 } },
      { scaleX: { cm: 2, units: 1 }, scaleY: { cm: 1, units: 1 } },
      { scaleX: { cm: 1, units: 1 }, scaleY: { cm: 1, units: 2 } },
      { scaleX: { cm: 1, units: 1 }, scaleY: { cm: 1, units: 5 } },
    ];

    const from =
      clampedStep === 0
        ? { scaleX: baseConfig.scaleX, scaleY: baseConfig.scaleY }
        : scalePresets[clampedStep - 1];
    const to = scalePresets[clampedStep];

    const fromMmX = getMmPerUnit(from.scaleX);
    const toMmX = getMmPerUnit(to.scaleX);
    const fromMmY = getMmPerUnit(from.scaleY);
    const toMmY = getMmPerUnit(to.scaleY);

    const interpMmX = lerp(fromMmX, toMmX, t);
    const interpMmY = lerp(fromMmY, toMmY, t);

    const overrideScaleX: AxisScale =
      t >= 0.99
        ? { ...to.scaleX }
        : { cm: Number((interpMmX / 10).toFixed(3)), units: 1 };
    const overrideScaleY: AxisScale =
      t >= 0.99
        ? { ...to.scaleY }
        : { cm: Number((interpMmY / 10).toFixed(3)), units: 1 };

    const overrideConfig: GraphPageConfig = {
      ...baseConfig,
      originMm: { ...baseConfig.originMm },
      scaleX: overrideScaleX,
      scaleY: overrideScaleY,
      axisNames: { ...baseConfig.axisNames },
      gridSettings: {
        minor: { ...baseConfig.gridSettings.minor },
        middle: { ...baseConfig.gridSettings.middle },
        major: { ...baseConfig.gridSettings.major },
      },
    };

    const range = computeVisibleGraphRange(overrideConfig);
    return {
      kind,
      stepIndex: clampedStep,
      stepCount: stepDefs.length,
      title: stepMeta.title,
      description: `${stepMeta.description} Scale X ${formatScaleShort(overrideScaleX)}, Y ${formatScaleShort(overrideScaleY)} · Range X [${formatCleanNumber(range.xMin)}, ${formatCleanNumber(range.xMax)}], Y [${formatCleanNumber(range.yMin)}, ${formatCleanNumber(range.yMax)}].`,
      configOverride: overrideConfig,
    };
  }

  // gradient-triangle
  const p1 = userGradient?.p1 ?? { x: 0, y: 1 };
  const p2 = userGradient?.p2 ?? { x: 3, y: 7 };
  const grad = computeTwoPointGradient(p1, p2);

  const runFraction =
    clampedStep === 0 ? 0 : clampedStep === 1 ? t : 1;
  const riseFraction =
    clampedStep <= 1 ? 0 : clampedStep === 2 ? t : 1;
  const chordFraction =
    clampedStep <= 2 ? 0 : t;
  const showResult = clampedStep >= 3 && t >= 0.5;

  return {
    kind,
    stepIndex: clampedStep,
    stepCount: stepDefs.length,
    title: stepMeta.title,
    description: showResult ? `${stepMeta.description} Result: ${grad.formulaText}` : stepMeta.description,
    gradientOverride: {
      p1,
      p2,
      runFraction,
      riseFraction,
      chordFraction,
      showResult,
      formulaText: grad.formulaText,
    },
  };
}

export function getAnimationStepCount(kind: TeachingAnimationKind): number {
  if (kind === 'linear' || kind === 'quadratic' || kind === 'simultaneous') {
    return CONSTRUCTION_STEP_DEFS[kind].length;
  }
  return DYNAMIC_DEMO_STEPS[kind].length;
}

export function getAnimationStepList(kind: TeachingAnimationKind): TeachingStepDefinition[] {
  if (kind === 'linear' || kind === 'quadratic' || kind === 'simultaneous') {
    return CONSTRUCTION_STEP_DEFS[kind];
  }
  return DYNAMIC_DEMO_STEPS[kind];
}

// =========================================================================
// Answer Masking Helpers (Zero-leak guarantee for Hide Coordinates / Solutions)
// =========================================================================

export function formatPointTextRespectingPrivacy(
  pt: { x: number; y: number },
  hideCoordinates: boolean,
  label?: string,
  hiddenFallback = 'Hidden',
): string {
  if (hideCoordinates) {
    return label && label.trim() ? label.trim() : hiddenFallback;
  }
  const coords = formatPointText(pt);
  return label && label.trim() ? `${label.trim()} ${coords}` : coords;
}

export function formatLegendItemRespectingPrivacy(
  eq: Pick<EquationObject, 'expression' | 'label'>,
  index: number,
  hideSolutions: boolean,
): { masked: boolean; text: string } {
  if (hideSolutions) {
    const cleanLabel = eq.label?.trim();
    return {
      masked: true,
      text: cleanLabel ? `${cleanLabel} (hidden)` : `Function ${index + 1} (hidden)`,
    };
  }
  const cleanLabel = eq.label?.trim();
  return {
    masked: false,
    text: cleanLabel ? `${cleanLabel}: ${eq.expression}` : eq.expression,
  };
}

export function formatTraceHudRespectingPrivacy(
  pt: { x: number; y: number } | null,
  hideCoordinates: boolean,
): string {
  if (!pt) return 'Move or click along a curve';
  if (hideCoordinates) return 'Coordinates hidden';
  return formatPointText(pt);
}

export function formatGradientHudRespectingPrivacy(
  p1: { x: number; y: number } | null,
  p2: { x: number; y: number } | null,
  hideCoordinates: boolean,
  hideSolutions: boolean,
): string {
  if (!p1) return 'Click 1st point on grid or curve';
  if (!p2) return 'Click 2nd point to draw rise/run triangle';
  const res = computeTwoPointGradient(p1, p2);
  if (hideSolutions) {
    return 'Gradient triangle drawn (result hidden)';
  }
  if (hideCoordinates) {
    return `m = ${res.shortText}`;
  }
  return res.formulaText;
}

export function formatInterceptLabelRespectingPrivacy(
  prefix: 'x-int' | 'y-int',
  pt: { x: number; y: number },
  hideCoordinates: boolean,
  hideSolutions: boolean,
): string | null {
  if (hideSolutions) return null;
  if (hideCoordinates) return prefix;
  return `${prefix} ${formatPointText(pt)}`;
}

export function formatQuadraticSummarySolution(
  roots: number[],
  hasRealRoots: boolean,
  hideSolutions: boolean,
): string {
  if (hideSolutions) return 'Hidden';
  if (!hasRealRoots) return 'No real roots';
  return `x = ${roots.map((r) => formatExactOrApprox(r).text).join(', ')}`;
}
