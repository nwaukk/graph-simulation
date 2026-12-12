import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Delete,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { KatexFormula } from '../../components/KatexFormula';
import {
  equationLineDashArray,
  equationToLatex,
  parseEquation,
} from '../../core/equations';
import type { ThemePalette } from '../../core/themes';
import {
  EQUATION_PALETTE,
  type AngleUnit,
  type EquationLineStyle,
  type EquationObject,
  type GraphPage,
} from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface EquationsPanelProps {
  graphPage: GraphPage;
  palette: ThemePalette;
  onGenerateTableForEquation: (equationId: string) => void;
}

const LINE_STYLES: Array<{ id: EquationLineStyle; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'dash-dot', label: 'Dash-dot' },
  { id: 'long-dash', label: 'Long dash' },
];

interface KeypadKey {
  label: string;
  insert: string;
  title: string;
  caretBack?: number;
}

const KEYPAD_ROWS: KeypadKey[][] = [
  [
    { label: 'x', insert: 'x', title: 'Variable x' },
    { label: 'y', insert: 'y', title: 'Variable y' },
    { label: '=', insert: ' = ', title: 'Equals sign' },
    { label: 'x²', insert: '^2', title: 'Squared' },
    { label: 'xⁿ', insert: '^', title: 'Power / exponent' },
    { label: 'a/b', insert: '()/()', title: 'Fraction', caretBack: 4 },
  ],
  [
    { label: '(', insert: '(', title: 'Open bracket' },
    { label: ')', insert: ')', title: 'Close bracket' },
    { label: '√', insert: 'sqrt()', title: 'Square root', caretBack: 1 },
    { label: 'π', insert: 'pi', title: 'Pi (π)' },
    { label: 'e', insert: 'e', title: "Euler's constant (e)" },
    { label: '|x|', insert: 'abs()', title: 'Absolute value', caretBack: 1 },
  ],
  [
    { label: 'sin', insert: 'sin()', title: 'Sine', caretBack: 1 },
    { label: 'cos', insert: 'cos()', title: 'Cosine', caretBack: 1 },
    { label: 'tan', insert: 'tan()', title: 'Tangent', caretBack: 1 },
    { label: 'log', insert: 'log()', title: 'Logarithm base 10', caretBack: 1 },
    { label: 'ln', insert: 'ln()', title: 'Natural logarithm (base e)', caretBack: 1 },
    { label: '÷', insert: '/', title: 'Divide' },
  ],
  [
    { label: '7', insert: '7', title: '7' },
    { label: '8', insert: '8', title: '8' },
    { label: '9', insert: '9', title: '9' },
    { label: '+', insert: ' + ', title: 'Add' },
    { label: '−', insert: ' - ', title: 'Subtract / negative' },
    { label: '×', insert: '*', title: 'Multiply' },
  ],
  [
    { label: '4', insert: '4', title: '4' },
    { label: '5', insert: '5', title: '5' },
    { label: '6', insert: '6', title: '6' },
    { label: '1', insert: '1', title: '1' },
    { label: '2', insert: '2', title: '2' },
    { label: '3', insert: '3', title: '3' },
  ],
  [
    { label: '0', insert: '0', title: '0' },
    { label: '.', insert: '.', title: 'Decimal point' },
    { label: '−x', insert: '-', title: 'Negative sign' },
  ],
];

function LineSample({
  color,
  style,
}: {
  color: string;
  style: EquationLineStyle;
}) {
  return (
    <svg width="28" height="10" className="shrink-0" aria-hidden="true">
      <line
        x1="1"
        y1="5"
        x2="27"
        y2="5"
        stroke={color}
        strokeWidth="2.5"
        strokeDasharray={equationLineDashArray(style, 2)}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EquationsPanel({
  graphPage,
  palette,
  onGenerateTableForEquation,
}: EquationsPanelProps) {
  const addEquation = useAppStore((s) => s.addEquation);
  const updateEquation = useAppStore((s) => s.updateEquation);
  const deleteEquation = useAppStore((s) => s.deleteEquation);

  const equations = useMemo(
    () => graphPage.objects.filter((o): o is EquationObject => o.kind === 'equation'),
    [graphPage.objects],
  );

  const nextPaletteSlot = EQUATION_PALETTE[equations.length % EQUATION_PALETTE.length];

  const [draftExpr, setDraftExpr] = useState('');
  const [draftLabel, setDraftLabel] = useState('');
  const [draftAngleUnit, setDraftAngleUnit] = useState<AngleUnit>('deg');
  const [draftColor, setDraftColor] = useState<string>(nextPaletteSlot.color);
  const [draftLineStyle, setDraftLineStyle] = useState<EquationLineStyle>(
    nextPaletteSlot.lineStyle,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [showKeypad, setShowKeypad] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editExpr, setEditExpr] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editAngleUnit, setEditAngleUnit] = useState<AngleUnit>('deg');
  const [editError, setEditError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const liveLatex = useMemo(() => equationToLatex(draftExpr), [draftExpr]);

  const insertToken = (insert: string, caretBack = 0) => {
    const input = inputRef.current;
    if (!input) {
      setDraftExpr((prev) => prev + insert);
      setFormError(null);
      return;
    }
    const start = input.selectionStart ?? draftExpr.length;
    const end = input.selectionEnd ?? draftExpr.length;
    const nextValue = draftExpr.slice(0, start) + insert + draftExpr.slice(end);
    const nextPos = Math.max(0, start + insert.length - caretBack);
    setDraftExpr(nextValue);
    setFormError(null);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(nextPos, nextPos);
    });
  };

  const handleBackspace = () => {
    const input = inputRef.current;
    if (!input) {
      setDraftExpr((prev) => prev.slice(0, -1));
      setFormError(null);
      return;
    }
    const start = input.selectionStart ?? draftExpr.length;
    const end = input.selectionEnd ?? draftExpr.length;
    let nextValue = draftExpr;
    let nextPos = start;
    if (start !== end) {
      nextValue = draftExpr.slice(0, start) + draftExpr.slice(end);
      nextPos = start;
    } else if (start > 0) {
      nextValue = draftExpr.slice(0, start - 1) + draftExpr.slice(start);
      nextPos = start - 1;
    }
    setDraftExpr(nextValue);
    setFormError(null);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(nextPos, nextPos);
    });
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseEquation(draftExpr, draftAngleUnit);
    if (!parsed.ok) {
      // Keep the user's draft intact and leave existing graphs untouched
      setFormError(parsed.error);
      return;
    }

    addEquation(graphPage.id, {
      expression: draftExpr.trim(),
      label: draftLabel.trim(),
      color: draftColor,
      lineStyle: draftLineStyle,
      angleUnit: draftAngleUnit,
      visible: true,
      showLegend: true,
    });

    const nextSlot = EQUATION_PALETTE[(equations.length + 1) % EQUATION_PALETTE.length];
    setDraftExpr('');
    setDraftLabel('');
    setDraftColor(nextSlot.color);
    setDraftLineStyle(nextSlot.lineStyle);
    setFormError(null);
  };

  const beginEdit = (eq: EquationObject) => {
    setEditingId(eq.id);
    setEditExpr(eq.expression);
    setEditLabel(eq.label);
    setEditAngleUnit(eq.angleUnit);
    setEditError(null);
  };

  const saveEdit = (eq: EquationObject) => {
    const parsed = parseEquation(editExpr, editAngleUnit);
    if (!parsed.ok) {
      setEditError(parsed.error);
      return;
    }
    updateEquation(
      graphPage.id,
      eq.id,
      {
        expression: editExpr.trim(),
        label: editLabel.trim(),
        angleUnit: editAngleUnit,
      },
      'Edit equation',
    );
    setEditingId(null);
    setEditError(null);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Add Equation Form */}
      <form
        onSubmit={handleAddSubmit}
        className="space-y-2.5 rounded border p-3"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="eq-expr-input" className="text-xs font-bold">
            Draw from equation
          </label>
          <div className="flex items-center gap-1" role="group" aria-label="Angle unit">
            {(['deg', 'rad'] as AngleUnit[]).map((unit) => {
              const active = draftAngleUnit === unit;
              return (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setDraftAngleUnit(unit)}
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

        <input
          ref={inputRef}
          id="eq-expr-input"
          type="text"
          value={draftExpr}
          onChange={(e) => {
            setDraftExpr(e.target.value);
            setFormError(null);
          }}
          placeholder="e.g. y = 2x + 3, y = x² − 4x + 3, 2x + y = 8"
          className="min-h-[44px] w-full rounded border px-3 text-sm font-medium"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: formError ? '#D9534F' : palette.borderColor,
            color: palette.textPrimary,
          }}
        />

        {/* Live KaTeX preview */}
        <div
          aria-live="polite"
          className="flex min-h-[38px] items-center justify-between gap-2 rounded border px-3 py-1.5"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
          }}
        >
          <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
            Preview
          </span>
          <div className="min-w-0 overflow-x-auto text-sm">
            {draftExpr.trim() ? (
              <KatexFormula latex={liveLatex} fallbackText={draftExpr} />
            ) : (
              <span className="text-xs" style={{ color: palette.textMuted }}>
                Type an equation above to preview maths notation
              </span>
            )}
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-2.5 py-2 text-xs font-medium text-[#B42318]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        {/* Colour, line style & optional label */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-[11px] font-bold">
            <span>Label (optional)</span>
            <input
              type="text"
              value={draftLabel}
              onChange={(e) => setDraftLabel(e.target.value)}
              placeholder="e.g. Line A"
              className="min-h-[36px] rounded border px-2 text-xs font-medium"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-bold">
            <span>Line style</span>
            <select
              value={draftLineStyle}
              onChange={(e) => setDraftLineStyle(e.target.value as EquationLineStyle)}
              className="min-h-[36px] rounded border px-2 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              {LINE_STYLES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="group" aria-label="Equation colour">
            {EQUATION_PALETTE.map((slot) => {
              const selected = draftColor.toLowerCase() === slot.color.toLowerCase();
              return (
                <button
                  key={slot.color}
                  type="button"
                  onClick={() => {
                    setDraftColor(slot.color);
                    setDraftLineStyle(slot.lineStyle);
                  }}
                  aria-label={`${slot.name} (${slot.lineStyle})`}
                  aria-pressed={selected}
                  title={`${slot.name} (${slot.lineStyle})`}
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2"
                  style={{
                    backgroundColor: slot.color,
                    borderColor: selected ? palette.textPrimary : '#FFFFFF',
                  }}
                >
                  {selected && <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded px-4 text-xs font-bold hover:opacity-95"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Plot equation
          </button>
        </div>

        {/* Toggleable Maths Keypad */}
        <div className="border-t pt-2" style={{ borderColor: palette.borderColor }}>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold" style={{ color: palette.textMuted }}>
              Maths keypad
            </span>
            <button
              type="button"
              onClick={() => setShowKeypad((p) => !p)}
              className="text-[11px] font-bold hover:underline"
              style={{ color: palette.accent }}
            >
              {showKeypad ? 'Hide keypad' : 'Show keypad'}
            </button>
          </div>

          {showKeypad && (
            <div className="space-y-1">
              {KEYPAD_ROWS.map((row, rIdx) => (
                <div key={rIdx} className="grid grid-cols-6 gap-1">
                  {row.map((key) => (
                    <button
                      key={key.label}
                      type="button"
                      title={key.title}
                      aria-label={key.title}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertToken(key.insert, key.caretBack)}
                      className="min-h-[38px] rounded border text-xs font-bold hover:opacity-85"
                      style={{
                        backgroundColor: palette.surfaceBg,
                        borderColor: palette.borderColor,
                        color: palette.textPrimary,
                      }}
                    >
                      {key.label}
                    </button>
                  ))}
                  {rIdx === KEYPAD_ROWS.length - 1 && (
                    <>
                      <button
                        type="button"
                        title="Backspace"
                        aria-label="Backspace"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handleBackspace}
                        className="col-span-2 inline-flex min-h-[38px] items-center justify-center gap-1 rounded border text-xs font-bold hover:opacity-85"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      >
                        <Delete className="h-3.5 w-3.5" aria-hidden="true" />
                        Back
                      </button>
                      <button
                        type="button"
                        title="Clear expression"
                        onClick={() => {
                          setDraftExpr('');
                          setFormError(null);
                          inputRef.current?.focus();
                        }}
                        className="min-h-[38px] rounded border text-xs font-bold hover:opacity-85"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                          color: palette.textMuted,
                        }}
                      >
                        Clear
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </form>

      {/* Saved / Plotted Equations List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: palette.textMuted }}>
            Plotted equations ({equations.length})
          </h3>
          <span className="text-[11px]" style={{ color: palette.textMuted }}>
            log = log₁₀ · ln = logₑ
          </span>
        </div>

        {equations.length === 0 ? (
          <div
            className="rounded border p-4 text-center text-xs"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: palette.textMuted,
            }}
          >
            No equations yet. Enter one above such as <strong>y = 2x + 3</strong> or <strong>y = 6/x</strong>.
          </div>
        ) : (
          <ul className="space-y-2">
            {equations.map((eq) => {
              const isEditing = editingId === eq.id;
              const parsed = parseEquation(eq.expression, eq.angleUnit);

              return (
                <li
                  key={eq.id}
                  className="rounded border p-2.5"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    opacity: eq.visible ? 1 : 0.72,
                  }}
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editExpr}
                        onChange={(e) => {
                          setEditExpr(e.target.value);
                          setEditError(null);
                        }}
                        aria-label="Edit equation expression"
                        className="min-h-[40px] w-full rounded border px-2.5 text-sm font-medium"
                        style={{
                          backgroundColor: palette.surfaceAltBg,
                          borderColor: editError ? '#D9534F' : palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          placeholder="Label"
                          aria-label="Edit equation label"
                          className="min-h-[36px] flex-1 rounded border px-2 text-xs"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                            color: palette.textPrimary,
                          }}
                        />
                        <select
                          value={editAngleUnit}
                          onChange={(e) => setEditAngleUnit(e.target.value as AngleUnit)}
                          aria-label="Edit angle unit"
                          className="min-h-[36px] rounded border px-2 text-xs font-bold"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                            color: palette.textPrimary,
                          }}
                        >
                          <option value="deg">Degrees</option>
                          <option value="rad">Radians</option>
                        </select>
                      </div>
                      {editError && (
                        <p role="alert" className="text-xs font-medium text-[#B42318]">
                          {editError}
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 text-xs font-bold"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                            color: palette.textPrimary,
                          }}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(eq)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded px-3 text-xs font-bold"
                          style={{
                            backgroundColor: palette.accent,
                            color: palette.accentContrast,
                          }}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <LineSample color={eq.color} style={eq.lineStyle} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {eq.label && (
                                <span
                                  className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                                  style={{
                                    backgroundColor: palette.surfaceAltBg,
                                    color: palette.textPrimary,
                                  }}
                                >
                                  {eq.label}
                                </span>
                              )}
                              <span
                                className="rounded border px-1 py-0.5 text-[10px] font-bold uppercase"
                                style={{
                                  borderColor: palette.borderColor,
                                  color: palette.textMuted,
                                }}
                              >
                                {eq.angleUnit}
                              </span>
                            </div>
                            <div className="mt-0.5 overflow-x-auto text-sm">
                              <KatexFormula
                                latex={equationToLatex(eq.expression)}
                                fallbackText={eq.expression}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateEquation(
                                graphPage.id,
                                eq.id,
                                { visible: !eq.visible },
                                eq.visible ? 'Hide equation curve' : 'Show equation curve',
                              )
                            }
                            aria-pressed={eq.visible}
                            aria-label={eq.visible ? 'Hide curve' : 'Show curve'}
                            title={eq.visible ? 'Hide curve' : 'Draw from equation'}
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
                            style={{ color: eq.visible ? palette.accent : palette.textMuted }}
                          >
                            {eq.visible ? (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => beginEdit(eq)}
                            aria-label={`Edit ${eq.expression}`}
                            title="Edit equation"
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded hover:opacity-80"
                            style={{ color: palette.textPrimary }}
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteEquation(graphPage.id, eq.id)}
                            aria-label={`Delete ${eq.expression}`}
                            title="Delete equation"
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded text-[#B42318] hover:opacity-80"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Quick colour, style, legend & generate-table row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-1.5 text-[11px]" style={{ borderColor: palette.borderColor }}>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={eq.lineStyle}
                            aria-label={`Line style for ${eq.expression}`}
                            onChange={(e) =>
                              updateEquation(
                                graphPage.id,
                                eq.id,
                                { lineStyle: e.target.value as EquationLineStyle },
                                'Change equation line style',
                              )
                            }
                            className="min-h-[30px] rounded border px-1.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: palette.surfaceAltBg,
                              borderColor: palette.borderColor,
                              color: palette.textPrimary,
                            }}
                          >
                            {LINE_STYLES.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.label}
                              </option>
                            ))}
                          </select>

                          <label className="inline-flex cursor-pointer items-center gap-1 font-bold">
                            <input
                              type="checkbox"
                              checked={eq.showLegend !== false}
                              onChange={(e) =>
                                updateEquation(
                                  graphPage.id,
                                  eq.id,
                                  { showLegend: e.target.checked },
                                  'Toggle equation in legend',
                                )
                              }
                              className="h-3.5 w-3.5 accent-[#1F5FBF]"
                            />
                            Legend
                          </label>
                        </div>

                        {parsed.ok && parsed.kind !== 'vertical-x' && (
                          <button
                            type="button"
                            onClick={() => onGenerateTableForEquation(eq.id)}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded border px-2 font-bold hover:opacity-90"
                            style={{
                              backgroundColor: palette.surfaceAltBg,
                              borderColor: palette.borderColor,
                              color: palette.accent,
                            }}
                          >
                            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Generate table
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
