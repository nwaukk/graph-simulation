import { useMemo, useState } from 'react';
import { Eye, Plus, RotateCcw } from 'lucide-react';
import { KatexFormula } from '../../components/KatexFormula';
import { equationToLatex, parseEquation } from '../../core/equations';
import { formatCleanNumber } from '../../core/scalesAndAxes';
import type { ThemePalette } from '../../core/themes';
import {
  buildTransformedEquationText,
  describeTransformation,
  TRANSFORMATION_PRESETS,
} from '../../core/transformations';
import type { AngleUnit, EquationObject, GraphPage } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface TransformLabPanelProps {
  graphPage: GraphPage;
  palette: ThemePalette;
}

export function TransformLabPanel({ graphPage, palette }: TransformLabPanelProps) {
  const lab = useAppStore((s) => s.transformationLab);
  const setTransformationLab = useAppStore((s) => s.setTransformationLab);
  const resetTransformationLab = useAppStore((s) => s.resetTransformationLab);
  const commitTransformationToGraph = useAppStore((s) => s.commitTransformationToGraph);

  const [includeOriginalOnPlot, setIncludeOriginalOnPlot] = useState(true);

  const plottedExplicit = useMemo(
    () =>
      graphPage.objects.filter((o): o is EquationObject => {
        if (o.kind !== 'equation') return false;
        const p = parseEquation(o.expression, o.angleUnit);
        return p.ok && (p.kind === 'explicit-y' || p.kind === 'linear-implicit');
      }),
    [graphPage.objects],
  );

  const built = useMemo(
    () =>
      buildTransformedEquationText(
        lab.baseExpression,
        lab.a,
        lab.h,
        lab.k,
        lab.angleUnit,
      ),
    [lab.a, lab.angleUnit, lab.baseExpression, lab.h, lab.k],
  );

  const descriptions = useMemo(
    () => describeTransformation(lab.a, lab.h, lab.k),
    [lab.a, lab.h, lab.k],
  );

  const updateNumSlider = (field: 'a' | 'h' | 'k', raw: string) => {
    const val = Number(raw);
    if (Number.isFinite(val)) {
      setTransformationLab({ [field]: val, activePreview: true });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header & Equation Form */}
      <div
        className="space-y-2.5 rounded border p-3"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold">Transformation Laboratory</h3>
            <p className="text-[11px]" style={{ color: palette.textMuted }}>
              Explore <strong>y = a·f(x − h) + k</strong> while keeping the original curve visible.
            </p>
          </div>
          <div className="flex items-center gap-1" role="group" aria-label="Transform angle unit">
            {(['deg', 'rad'] as AngleUnit[]).map((unit) => {
              const active = lab.angleUnit === unit;
              return (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setTransformationLab({ angleUnit: unit, activePreview: true })}
                  aria-pressed={active}
                  className="min-h-[30px] rounded border px-2 text-[11px] font-bold"
                  style={
                    active
                      ? {
                          backgroundColor: palette.accent,
                          borderColor: palette.accent,
                          color: palette.accentContrast,
                        }
                      : {
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }
                  }
                >
                  {unit === 'deg' ? 'Degrees' : 'Radians'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preset base curve picker */}
        <label className="flex flex-col gap-1 text-[11px] font-bold">
          <span>Base curve preset</span>
          <select
            aria-label="Base curve preset"
            value=""
            onChange={(e) => {
              const val = e.target.value;
              if (!val) return;
              const preset = TRANSFORMATION_PRESETS.find((p) => p.id === val);
              if (preset) {
                setTransformationLab({
                  baseExpression: preset.expression,
                  angleUnit: preset.angleUnit,
                  activePreview: true,
                });
                return;
              }
              const plotted = plottedExplicit.find((eq) => eq.id === val);
              if (plotted) {
                setTransformationLab({
                  baseExpression: plotted.expression,
                  angleUnit: plotted.angleUnit,
                  activePreview: true,
                });
              }
            }}
            className="min-h-[36px] rounded border px-2 text-xs font-medium"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <option value="">Choose a standard curve or plotted equation…</option>
            <optgroup label="Standard curves">
              {TRANSFORMATION_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </optgroup>
            {plottedExplicit.length > 0 && (
              <optgroup label="From this graph">
                {plottedExplicit.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.label ? `${eq.label}: ${eq.expression}` : eq.expression}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        {/* Base expression input */}
        <label className="flex flex-col gap-1 text-[11px] font-bold">
          <span>Original function y = f(x)</span>
          <input
            type="text"
            value={lab.baseExpression}
            onChange={(e) =>
              setTransformationLab({ baseExpression: e.target.value, activePreview: true })
            }
            placeholder="e.g. y = x^2"
            className="min-h-[40px] w-full rounded border px-2.5 text-sm font-medium"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: built.ok ? palette.borderColor : '#D9534F',
              color: palette.textPrimary,
            }}
          />
        </label>

        {/* Quick teaching shortcuts */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() =>
              setTransformationLab({
                baseExpression: 'y = x^2',
                a: 1,
                h: 2,
                k: 0,
                activePreview: true,
              })
            }
            className="rounded border px-2 py-1 font-bold hover:opacity-85"
            style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
          >
            y = (x − 2)²
          </button>
          <button
            type="button"
            onClick={() =>
              setTransformationLab({
                a: -1,
                h: 0,
                k: 0,
                activePreview: true,
              })
            }
            className="rounded border px-2 py-1 font-bold hover:opacity-85"
            style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
          >
            Reflect (−f(x))
          </button>
          <button
            type="button"
            onClick={() =>
              setTransformationLab({
                a: 2,
                h: 1,
                k: 3,
                activePreview: true,
              })
            }
            className="rounded border px-2 py-1 font-bold hover:opacity-85"
            style={{ backgroundColor: palette.surfaceBg, borderColor: palette.borderColor }}
          >
            a=2, h=1, k=3
          </button>
        </div>
      </div>

      {/* Sliders: a, h, k */}
      <div
        className="space-y-3 rounded border p-3"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold">Parameters: y = a·f(x − h) + k</span>
          <button
            type="button"
            onClick={resetTransformationLab}
            className="inline-flex min-h-[30px] items-center gap-1 rounded border px-2 text-[11px] font-bold hover:opacity-85"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        {/* Slider a */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="transform-a-slider" className="font-bold">
              a (vertical scale / reflect)
            </label>
            <input
              type="number"
              step={0.25}
              value={lab.a}
              aria-label="Value of a"
              onChange={(e) => updateNumSlider('a', e.target.value)}
              className="w-20 rounded border px-1.5 py-0.5 text-right font-mono text-xs font-bold tabular-nums"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            />
          </div>
          <input
            id="transform-a-slider"
            type="range"
            min={-5}
            max={5}
            step={0.25}
            value={Math.max(-5, Math.min(5, lab.a))}
            onChange={(e) => updateNumSlider('a', e.target.value)}
            className="w-full accent-[#1F5FBF]"
          />
        </div>

        {/* Slider h */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="transform-h-slider" className="font-bold">
              h (horizontal shift: x − h)
            </label>
            <input
              type="number"
              step={0.5}
              value={lab.h}
              aria-label="Value of h"
              onChange={(e) => updateNumSlider('h', e.target.value)}
              className="w-20 rounded border px-1.5 py-0.5 text-right font-mono text-xs font-bold tabular-nums"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            />
          </div>
          <input
            id="transform-h-slider"
            type="range"
            min={-10}
            max={10}
            step={0.5}
            value={Math.max(-10, Math.min(10, lab.h))}
            onChange={(e) => updateNumSlider('h', e.target.value)}
            className="w-full accent-[#1F5FBF]"
          />
          <p className="text-[10px]" style={{ color: palette.textMuted }}>
            {lab.h === 0
              ? 'h = 0 (no horizontal shift)'
              : lab.h > 0
                ? `Positive h = ${formatCleanNumber(lab.h)} shifts right in (x − ${formatCleanNumber(lab.h)}).`
                : `Negative h = ${formatCleanNumber(lab.h)} shifts left in (x + ${formatCleanNumber(Math.abs(lab.h))}).`}
          </p>
        </div>

        {/* Slider k */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="transform-k-slider" className="font-bold">
              k (vertical shift: + k)
            </label>
            <input
              type="number"
              step={0.5}
              value={lab.k}
              aria-label="Value of k"
              onChange={(e) => updateNumSlider('k', e.target.value)}
              className="w-20 rounded border px-1.5 py-0.5 text-right font-mono text-xs font-bold tabular-nums"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            />
          </div>
          <input
            id="transform-k-slider"
            type="range"
            min={-10}
            max={10}
            step={0.5}
            value={Math.max(-10, Math.min(10, lab.k))}
            onChange={(e) => updateNumSlider('k', e.target.value)}
            className="w-full accent-[#1F5FBF]"
          />
        </div>
      </div>

      {/* Live Output & Explanation */}
      <div
        className="space-y-2.5 rounded border p-3"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
        }}
      >
        {!built.ok ? (
          <p className="text-xs font-medium text-[#B42318]">{built.error}</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
                Resulting Equation
              </span>
              <span className="font-bold tabular-nums" style={{ color: palette.accent }}>
                {built.symbolicForm}
              </span>
            </div>

            <div
              className="rounded border px-3 py-2 text-sm"
              style={{
                backgroundColor: `${palette.accent}10`,
                borderColor: palette.accent,
              }}
            >
              <KatexFormula
                latex={equationToLatex(built.transformedEquation)}
                fallbackText={built.transformedEquation}
              />
            </div>

            <ul className="space-y-1 text-xs leading-relaxed">
              {descriptions.map((line, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span style={{ color: palette.accent }}>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <div
              className="space-y-2 border-t pt-2.5 text-xs"
              style={{ borderColor: palette.borderColor }}
            >
              <label className="flex cursor-pointer items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={lab.activePreview}
                  onChange={(e) => setTransformationLab({ activePreview: e.target.checked })}
                  className="h-4 w-4 accent-[#1F5FBF]"
                />
                <Eye className="h-3.5 w-3.5 shrink-0" style={{ color: palette.textMuted }} aria-hidden="true" />
                <span>Show faint dashed original &amp; live preview on graph</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={includeOriginalOnPlot}
                  onChange={(e) => setIncludeOriginalOnPlot(e.target.checked)}
                  className="h-4 w-4 accent-[#1F5FBF]"
                />
                <span>Also add faint dashed original curve when plotting</span>
              </label>

              <button
                type="button"
                onClick={() => commitTransformationToGraph(graphPage.id, includeOriginalOnPlot)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded px-3 text-xs font-bold hover:opacity-95"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentContrast,
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Plot on graph (undoable)
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
