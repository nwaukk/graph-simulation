import { useState } from 'react';
import { AlertCircle, Crosshair, Plus, Trash2, X } from 'lucide-react';
import { resolveActiveGraphPage } from '../../core/notebooks';
import { formatCleanNumber } from '../../core/scalesAndAxes';
import { resolveThemePalette } from '../../core/themes';
import {
  GRAPH_OBJECT_COLORS,
  type PlottedPointObject,
  type PointMarkerStyle,
} from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

export function PointsDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const appearance = useAppStore((s) => s.appearance);
  const pointSnapEnabled = useAppStore((s) => s.pointSnapEnabled);
  const setPointSnapEnabled = useAppStore((s) => s.setPointSnapEnabled);
  const selectedPointId = useAppStore((s) => s.selectedPointId);
  const setSelectedPointId = useAppStore((s) => s.setSelectedPointId);
  const addPlottedPoint = useAppStore((s) => s.addPlottedPoint);
  const updatePlottedPoint = useAppStore((s) => s.updatePlottedPoint);
  const deletePlottedPoint = useAppStore((s) => s.deletePlottedPoint);
  const clearPlottedPoints = useAppStore((s) => s.clearPlottedPoints);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const hideCoordinates = useAppStore((s) => s.teaching.hideCoordinates);

  const [xInput, setXInput] = useState('');
  const [yInput, setYInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [markerInput, setMarkerInput] = useState<PointMarkerStyle>('cross');
  const [colorInput, setColorInput] = useState<string>(GRAPH_OBJECT_COLORS[0]);
  const [showCoordsInput, setShowCoordsInput] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const palette = resolveThemePalette(appearance);
  const graphPage = resolveActiveGraphPage(notebook, activeGraphPageId);

  if (activeModal !== 'points' || !graphPage || graphPage.kind !== 'graph') {
    return null;
  }

  const points = graphPage.objects.filter(
    (o): o is PlottedPointObject => o.kind === 'point',
  );

  const handleAddPoint = (e: React.FormEvent) => {
    e.preventDefault();
    const xTrim = xInput.trim();
    const yTrim = yInput.trim();
    if (!xTrim || !yTrim) {
      setFormError('Enter both X and Y graph coordinates (for example, 2 and 10).');
      return;
    }
    const xVal = Number(xTrim);
    const yVal = Number(yTrim);
    if (!Number.isFinite(xVal) || !Number.isFinite(yVal)) {
      setFormError('Coordinates must be valid numbers.');
      return;
    }
    setFormError(null);
    addPlottedPoint(graphPage.id, {
      x: xVal,
      y: yVal,
      label: labelInput.trim() ? labelInput.trim() : undefined,
      color: colorInput,
      marker: markerInput,
      showCoordinates: showCoordsInput,
    });
    setXInput('');
    setYInput('');
    setLabelInput('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Plotted points"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4"
      onClick={() => setActiveModal('none')}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded border shadow-xl"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div className="flex items-center gap-2">
            <Crosshair className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
            <h2 className="text-base font-bold">Plotted points ({points.length})</h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close plotted points"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4">
          {/* Snap & Click-to-plot controls */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <label className="flex min-h-[36px] cursor-pointer items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={pointSnapEnabled}
                onChange={(e) => setPointSnapEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#1F5FBF]"
              />
              Snap clicked/dragged points to gridlines
            </label>
            <button
              type="button"
              onClick={() => {
                setActiveTool('point');
                setActiveModal('none');
              }}
              className="min-h-[36px] rounded border px-2.5 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.accent,
              }}
            >
              Use click-to-plot tool
            </button>
          </div>

          {/* Exact coordinates form */}
          <form
            onSubmit={handleAddPoint}
            className="rounded border p-3"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
            }}
          >
            <h3 className="text-sm font-bold">Plot exact coordinates</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs font-bold">
                <span>X (units)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={xInput}
                  onChange={(e) => {
                    setXInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. 2"
                  className="min-h-[40px] rounded border px-2.5 text-xs font-bold tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: formError ? '#D9534F' : palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold">
                <span>Y (units)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={yInput}
                  onChange={(e) => {
                    setYInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. 10"
                  className="min-h-[40px] rounded border px-2.5 text-xs font-bold tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: formError ? '#D9534F' : palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold">
                <span>Label</span>
                <input
                  type="text"
                  maxLength={16}
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="Auto (A, B…)"
                  className="min-h-[40px] rounded border px-2.5 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold">
                <span>Marker</span>
                <select
                  value={markerInput}
                  onChange={(e) => setMarkerInput(e.target.value as PointMarkerStyle)}
                  className="min-h-[40px] rounded border px-2 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                >
                  <option value="cross">Cross (×)</option>
                  <option value="dot">Dot (●)</option>
                  <option value="circle">Circle (○)</option>
                </select>
              </label>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold">Colour:</span>
                {GRAPH_OBJECT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColorInput(hex)}
                    aria-label={`Select colour ${hex}`}
                    aria-pressed={colorInput === hex}
                    className="h-7 w-7 rounded-full border-2"
                    style={{
                      backgroundColor: hex,
                      borderColor: colorInput === hex ? palette.textPrimary : 'transparent',
                    }}
                  />
                ))}
              </div>

              <label className="flex min-h-[36px] cursor-pointer items-center gap-1.5 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={showCoordsInput}
                  onChange={(e) => setShowCoordsInput(e.target.checked)}
                  className="h-4 w-4 accent-[#1F5FBF]"
                />
                Show (x, y)
              </label>

              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded px-3.5 text-xs font-bold"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentContrast,
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Plot point
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-2 flex items-start gap-1.5 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-2.5 py-1.5 text-xs font-medium text-[#B42318]"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
          </form>

          {/* Existing points list */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold">Points on this graph</h3>
              {points.length > 0 && (
                !confirmClearAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="min-h-[36px] rounded border px-2.5 text-xs font-bold text-[#D9534F]"
                    style={{ borderColor: palette.borderColor }}
                  >
                    Clear all
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        clearPlottedPoints(graphPage.id);
                        setConfirmClearAll(false);
                      }}
                      className="min-h-[36px] rounded bg-[#D9534F] px-2.5 text-xs font-bold text-white"
                    >
                      Confirm clear all
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="min-h-[36px] rounded border px-2.5 text-xs font-bold"
                      style={{ borderColor: palette.borderColor }}
                    >
                      Cancel
                    </button>
                  </div>
                )
              )}
            </div>

            {points.length === 0 ? (
              <p
                className="rounded border p-4 text-center text-xs"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textMuted,
                }}
              >
                No points plotted yet. Choose the Point tool to click on the grid, or enter exact coordinates above.
              </p>
            ) : (
              <div className="space-y-2">
                {points.map((pt) => (
                  <PointRow
                    key={pt.id}
                    pageId={graphPage.id}
                    point={pt}
                    hideCoordinates={hideCoordinates}
                    isSelected={selectedPointId === pt.id}
                    confirmingDelete={confirmDeleteId === pt.id}
                    palette={palette}
                    onSelect={() => setSelectedPointId(pt.id)}
                    onUpdate={(patch, label) => updatePlottedPoint(graphPage.id, pt.id, patch, label)}
                    onRequestDelete={() => setConfirmDeleteId(pt.id)}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                    onConfirmDelete={() => {
                      deletePlottedPoint(graphPage.id, pt.id);
                      setConfirmDeleteId(null);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          className="flex justify-end border-t px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="min-h-[44px] rounded px-4 text-sm font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

interface PointRowProps {
  pageId: string;
  point: PlottedPointObject;
  hideCoordinates: boolean;
  isSelected: boolean;
  confirmingDelete: boolean;
  palette: ReturnType<typeof resolveThemePalette>;
  onSelect: () => void;
  onUpdate: (
    patch: Partial<Omit<PlottedPointObject, 'id' | 'kind' | 'createdAt'>>,
    label: string,
  ) => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}

function PointRow({
  point,
  hideCoordinates,
  isSelected,
  confirmingDelete,
  palette,
  onSelect,
  onUpdate,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: PointRowProps) {
  const [xText, setXText] = useState(formatCleanNumber(point.x));
  const [yText, setYText] = useState(formatCleanNumber(point.y));
  const [labelText, setLabelText] = useState(point.label);
  const [rowError, setRowError] = useState<string | null>(null);

  const commitCoords = () => {
    const xVal = Number(xText.trim());
    const yVal = Number(yText.trim());
    if (!xText.trim() || !yText.trim() || !Number.isFinite(xVal) || !Number.isFinite(yVal)) {
      setRowError('Enter valid numeric X and Y coordinates.');
      return;
    }
    setRowError(null);
    if (xVal !== point.x || yVal !== point.y) {
      onUpdate({ x: xVal, y: yVal }, `Edit coordinates of ${point.label || 'point'}`);
    }
  };

  return (
    <div
      onClick={onSelect}
      className="rounded border p-2.5"
      style={{
        backgroundColor: palette.surfaceAltBg,
        borderColor: isSelected ? palette.accent : palette.borderColor,
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 rounded-full"
          style={{ backgroundColor: point.color }}
        />

        <input
          type="text"
          aria-label="Point label"
          value={labelText}
          maxLength={16}
          onChange={(e) => setLabelText(e.target.value)}
          onBlur={() => {
            if (labelText !== point.label) {
              onUpdate({ label: labelText }, 'Rename point');
            }
          }}
          placeholder="Label"
          className="min-h-[36px] w-16 rounded border px-2 text-xs font-bold"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        />

        {hideCoordinates ? (
          <span
            className="inline-flex min-h-[36px] items-center rounded border px-2.5 text-xs italic"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textMuted,
            }}
          >
            Coordinates hidden
          </span>
        ) : (
          <>
            <span className="text-xs font-bold">(</span>
            <input
              type="text"
              aria-label="Point X coordinate"
              inputMode="decimal"
              value={xText}
              onChange={(e) => {
                setXText(e.target.value);
                if (rowError) setRowError(null);
              }}
              onBlur={commitCoords}
              className="min-h-[36px] w-16 rounded border px-2 text-xs font-bold tabular-nums"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: rowError ? '#D9534F' : palette.borderColor,
                color: palette.textPrimary,
              }}
            />
            <span className="text-xs font-bold">,</span>
            <input
              type="text"
              aria-label="Point Y coordinate"
              inputMode="decimal"
              value={yText}
              onChange={(e) => {
                setYText(e.target.value);
                if (rowError) setRowError(null);
              }}
              onBlur={commitCoords}
              className="min-h-[36px] w-16 rounded border px-2 text-xs font-bold tabular-nums"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: rowError ? '#D9534F' : palette.borderColor,
                color: palette.textPrimary,
              }}
            />
            <span className="text-xs font-bold">)</span>
          </>
        )}

        <select
          aria-label="Point marker style"
          value={point.marker}
          onChange={(e) =>
            onUpdate({ marker: e.target.value as PointMarkerStyle }, 'Change point marker')
          }
          className="min-h-[36px] rounded border px-1.5 text-xs font-bold"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <option value="cross">×</option>
          <option value="dot">●</option>
          <option value="circle">○</option>
        </select>

        <div className="ml-auto flex items-center gap-1">
          {!confirmingDelete ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequestDelete();
              }}
              aria-label={`Delete point ${point.label || ''}`}
              title="Delete point"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border text-[#D9534F] hover:opacity-80"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onConfirmDelete();
                }}
                className="min-h-[36px] rounded bg-[#D9534F] px-2 text-xs font-bold text-white"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCancelDelete();
                }}
                className="min-h-[36px] rounded border px-2 text-xs font-bold"
                style={{
                  backgroundColor: palette.surfaceBg,
                  borderColor: palette.borderColor,
                }}
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {rowError && (
        <p className="mt-1.5 text-xs font-medium text-[#B42318]">{rowError}</p>
      )}
    </div>
  );
}
