import { useEffect, useRef, useState } from 'react';
import { Check, MapPin, Pencil, X } from 'lucide-react';
import { formatCleanNumber } from '../core/scalesAndAxes';
import { resolveThemePalette } from '../core/themes';
import {
  GRAPH_OBJECT_COLORS,
  type PlottedPointObject,
  type PointMarkerStyle,
} from '../core/types';
import { useAppStore } from '../state/useAppStore';

export function PointEditDialog() {
  const notebook = useAppStore((s) => s.notebook);
  const appearance = useAppStore((s) => s.appearance);
  const pointEditModal = useAppStore((s) => s.pointEditModal);
  const closePointEditModal = useAppStore((s) => s.closePointEditModal);
  const updatePlottedPoint = useAppStore((s) => s.updatePlottedPoint);

  const pageRenameModal = useAppStore((s) => s.pageRenameModal);
  const closePageRenameModal = useAppStore((s) => s.closePageRenameModal);
  const renamePageById = useAppStore((s) => s.renamePageById);

  const palette = resolveThemePalette(appearance);

  const activePoint: PlottedPointObject | null = pointEditModal
    ? (() => {
        const pg = notebook.pages.find((p) => p.id === pointEditModal.pageId);
        if (!pg || pg.kind !== 'graph') return null;
        return (
          pg.objects.find(
            (o): o is PlottedPointObject =>
              o.kind === 'point' && o.id === pointEditModal.pointId,
          ) ?? null
        );
      })()
    : null;

  const [xInput, setXInput] = useState('0');
  const [yInput, setYInput] = useState('0');
  const [labelInput, setLabelInput] = useState('');
  const [markerInput, setMarkerInput] = useState<PointMarkerStyle>('cross');
  const [colorInput, setColorInput] = useState<string>(GRAPH_OBJECT_COLORS[0]);
  const [showCoordsInput, setShowCoordsInput] = useState(true);
  const [pointError, setPointError] = useState<string | null>(null);

  const [pageTitleDraft, setPageTitleDraft] = useState('');

  const xInputRef = useRef<HTMLInputElement | null>(null);
  const labelInputRef = useRef<HTMLInputElement | null>(null);
  const pageTitleInputRef = useRef<HTMLInputElement | null>(null);

  const pointModalKey = pointEditModal
    ? `${pointEditModal.pageId}:${pointEditModal.pointId}:${pointEditModal.initialFocus}`
    : null;

  useEffect(() => {
    if (!pointEditModal || !activePoint) return;
    setXInput(formatCleanNumber(activePoint.x));
    setYInput(formatCleanNumber(activePoint.y));
    setLabelInput(activePoint.label);
    setMarkerInput(activePoint.marker);
    setColorInput(activePoint.color);
    setShowCoordsInput(activePoint.showCoordinates);
    setPointError(null);
    requestAnimationFrame(() => {
      if (pointEditModal.initialFocus === 'label') {
        labelInputRef.current?.focus();
        labelInputRef.current?.select();
      } else {
        xInputRef.current?.focus();
        xInputRef.current?.select();
      }
    });
    // Initialise fields once per opened point modal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointModalKey]);

  const renameModalKey = pageRenameModal ? `${pageRenameModal.pageId}:${pageRenameModal.currentTitle}` : null;

  useEffect(() => {
    if (!pageRenameModal) return;
    setPageTitleDraft(pageRenameModal.currentTitle);
    requestAnimationFrame(() => {
      pageTitleInputRef.current?.focus();
      pageTitleInputRef.current?.select();
    });
    // Initialise page rename field once per open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renameModalKey]);

  useEffect(() => {
    if (!pointEditModal && !pageRenameModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (pointEditModal) closePointEditModal();
        if (pageRenameModal) closePageRenameModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closePageRenameModal, closePointEditModal, pageRenameModal, pointEditModal]);

  if (pointEditModal && activePoint) {
    const handleSavePoint = (e: React.FormEvent) => {
      e.preventDefault();
      const parsedX = Number(xInput.trim().replace(/\u2212/g, '-'));
      const parsedY = Number(yInput.trim().replace(/\u2212/g, '-'));
      if (!Number.isFinite(parsedX) || !Number.isFinite(parsedY)) {
        setPointError('Enter valid numbers for both X and Y coordinates.');
        return;
      }
      updatePlottedPoint(
        pointEditModal.pageId,
        activePoint.id,
        {
          x: parsedX,
          y: parsedY,
          label: labelInput.trim(),
          marker: markerInput,
          color: colorInput,
          showCoordinates: showCoordsInput,
        },
        'Edit plotted point',
      );
      closePointEditModal();
    };

    return (
      <div
        className="fixed inset-0 z-[94] flex items-center justify-center bg-black/45 p-4"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) closePointEditModal();
        }}
      >
        <form
          role="dialog"
          aria-modal="true"
          aria-label="Edit plotted point"
          onSubmit={handleSavePoint}
          className="w-full max-w-sm rounded border shadow-xl"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <div
            className="flex items-center justify-between gap-2 border-b px-4 py-3"
            style={{ borderColor: palette.borderColor }}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <MapPin className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
              <h2>Edit plotted point</h2>
            </div>
            <button
              type="button"
              onClick={closePointEditModal}
              aria-label="Close edit point dialog"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
              style={{ color: palette.textMuted }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3 p-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1 font-bold">
                <span>X coordinate</span>
                <input
                  ref={xInputRef}
                  type="text"
                  inputMode="decimal"
                  value={xInput}
                  onChange={(e) => {
                    setXInput(e.target.value);
                    setPointError(null);
                  }}
                  className="min-h-[42px] rounded border px-2.5 text-sm font-bold tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>

              <label className="flex flex-col gap-1 font-bold">
                <span>Y coordinate</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={yInput}
                  onChange={(e) => {
                    setYInput(e.target.value);
                    setPointError(null);
                  }}
                  className="min-h-[42px] rounded border px-2.5 text-sm font-bold tabular-nums"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 font-bold">
              <span>Point label</span>
              <input
                ref={labelInputRef}
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder="e.g. A, P, Turning point"
                className="min-h-[42px] rounded border px-2.5 text-sm"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              />
            </label>

            <div>
              <span className="mb-1 block font-bold">Marker shape</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'cross', label: '× Cross' },
                    { id: 'dot', label: '● Dot' },
                    { id: 'circle', label: '○ Circle' },
                  ] as Array<{ id: PointMarkerStyle; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={markerInput === opt.id}
                    onClick={() => setMarkerInput(opt.id)}
                    className="min-h-[38px] rounded border text-xs font-bold"
                    style={
                      markerInput === opt.id
                        ? {
                            backgroundColor: palette.accent,
                            borderColor: palette.accent,
                            color: palette.accentContrast,
                          }
                        : {
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                            color: palette.textPrimary,
                          }
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block font-bold">Colour</span>
              <div className="flex flex-wrap items-center gap-2">
                {GRAPH_OBJECT_COLORS.map((hex) => {
                  const selected = colorInput.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setColorInput(hex)}
                      aria-label={`Select colour ${hex}`}
                      aria-pressed={selected}
                      className="flex h-8 w-8 items-center justify-center rounded-full border-2"
                      style={{
                        backgroundColor: hex,
                        borderColor: selected ? palette.textPrimary : '#FFFFFF',
                      }}
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex min-h-[38px] cursor-pointer items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={showCoordsInput}
                onChange={(e) => setShowCoordsInput(e.target.checked)}
                className="h-4 w-4 accent-[#1F5FBF]"
              />
              <span>Show coordinates beside point</span>
            </label>

            {pointError && (
              <p role="alert" className="text-xs font-bold text-[#B42318]">
                {pointError}
              </p>
            )}
          </div>

          <div
            className="flex items-center justify-end gap-2 border-t px-4 py-3"
            style={{ borderColor: palette.borderColor }}
          >
            <button
              type="button"
              onClick={closePointEditModal}
              className="inline-flex min-h-[44px] items-center justify-center rounded border px-4 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center rounded px-4 text-xs font-bold"
              style={{
                backgroundColor: palette.accent,
                color: palette.accentContrast,
              }}
            >
              Save changes
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (pageRenameModal) {
    const handleSaveRename = (e: React.FormEvent) => {
      e.preventDefault();
      renamePageById(pageRenameModal.pageId, pageTitleDraft);
      closePageRenameModal();
    };

    return (
      <div
        className="fixed inset-0 z-[94] flex items-center justify-center bg-black/45 p-4"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) closePageRenameModal();
        }}
      >
        <form
          role="dialog"
          aria-modal="true"
          aria-label="Rename page"
          onSubmit={handleSaveRename}
          className="w-full max-w-sm rounded border shadow-xl"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <div
            className="flex items-center justify-between gap-2 border-b px-4 py-3"
            style={{ borderColor: palette.borderColor }}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <Pencil className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
              <h2>Rename page</h2>
            </div>
            <button
              type="button"
              onClick={closePageRenameModal}
              aria-label="Close rename page dialog"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
              style={{ color: palette.textMuted }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-4 text-xs">
            <label className="flex flex-col gap-1.5 font-bold">
              <span>Page title</span>
              <input
                ref={pageTitleInputRef}
                type="text"
                value={pageTitleDraft}
                onChange={(e) => setPageTitleDraft(e.target.value)}
                placeholder="e.g. Quadratic Graphs Exercise"
                className="min-h-[44px] rounded border px-3 text-sm"
                style={{
                  backgroundColor: palette.surfaceAltBg,
                  borderColor: palette.borderColor,
                  color: palette.textPrimary,
                }}
              />
            </label>
          </div>

          <div
            className="flex items-center justify-end gap-2 border-t px-4 py-3"
            style={{ borderColor: palette.borderColor }}
          >
            <button
              type="button"
              onClick={closePageRenameModal}
              className="inline-flex min-h-[44px] items-center justify-center rounded border px-4 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center rounded px-4 text-xs font-bold"
              style={{
                backgroundColor: palette.accent,
                color: palette.accentContrast,
              }}
            >
              Save title
            </button>
          </div>
        </form>
      </div>
    );
  }

  return null;
}
