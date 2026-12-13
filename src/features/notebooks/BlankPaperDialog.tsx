import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileCode2,
  FileImage,
  FilePlus2,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import {
  BLANK_COLOR_PRESETS,
  buildGeneratedBookletPage,
  createDefaultBlankPaperOptions,
  resolveBlankPaperDimensionsMm,
  type BlankAxisPlacement,
  type BlankGraphRulingPreset,
  type BlankPaperColorPreset,
  type BlankPaperGeneratorOptions,
  type BlankPaperKind,
  type BlankPaperSizePreset,
} from '../../core/blankPaperGenerator';
import {
  downloadBlobFile,
  downloadBytesFile,
  downloadTextFile,
  exportPageAsRasterBlob,
  printBookletPagesTrueSize,
} from '../../core/browserExport';
import { exportPagesToPdfBytes, exportPageToSvgString } from '../../core/pageExport';
import { resolveThemePalette } from '../../core/themes';
import type { PaperOrientation } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

export function BlankPaperDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const notebook = useAppStore((s) => s.notebook);
  const addNotebookPage = useAppStore((s) => s.addNotebookPage);

  const palette = useMemo(() => resolveThemePalette(appearance), [appearance]);
  const [options, setOptions] = useState<BlankPaperGeneratorOptions>(() =>
    createDefaultBlankPaperOptions(),
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'blank-paper') return;
    setStatusMessage(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal('none');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, setActiveModal]);

  const generatedPage = useMemo(
    () => buildGeneratedBookletPage(options, notebook.pages.length + 1),
    [notebook.pages.length, options],
  );

  useEffect(() => {
    if (activeModal !== 'blank-paper') {
      setPreviewUrl((prev) => (prev === null ? prev : null));
      return;
    }
    const svg = exportPageToSvgString(generatedPage, {
      palette,
      includeBackground: true,
      includeScaleHeader: true,
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [activeModal, generatedPage, palette]);

  if (activeModal !== 'blank-paper') return null;

  const dims = resolveBlankPaperDimensionsMm(options);

  const selectColorPreset = (preset: BlankPaperColorPreset) => {
    if (preset === 'custom') {
      setOptions((prev) => ({ ...prev, colorPreset: 'custom' }));
      return;
    }
    const colors = BLANK_COLOR_PRESETS[preset];
    setOptions((prev) => ({
      ...prev,
      colorPreset: preset,
      paperColor: colors.paperColor,
      minorColor: colors.minorColor,
      middleColor: colors.middleColor,
      majorColor: colors.majorColor,
      ruledColor: colors.ruledColor,
      marginLineColor: colors.marginLineColor,
    }));
  };

  const handleAddToNotebook = () => {
    addNotebookPage(generatedPage.kind, generatedPage);
    setActiveModal('none');
  };

  const handleDownloadPdf = async () => {
    setBusy(true);
    try {
      const bytes = await exportPagesToPdfBytes([generatedPage], {
        palette,
        includeBackground: true,
        includeScaleHeader: true,
      });
      downloadBytesFile(
        bytes,
        `blank-${options.paperKind}-${options.paperPreset.toLowerCase()}-${options.orientation}.pdf`,
        'application/pdf',
      );
      setStatusMessage(
        `Downloaded true-size PDF (${dims.widthMm} × ${dims.heightMm} mm). Print at "Actual size" / 100%.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSvg = () => {
    const svg = exportPageToSvgString(generatedPage, {
      palette,
      includeBackground: true,
      includeScaleHeader: true,
    });
    downloadTextFile(
      svg,
      `blank-${options.paperKind}-${options.paperPreset.toLowerCase()}.svg`,
      'image/svg+xml',
    );
    setStatusMessage('Downloaded vector SVG blank sheet.');
  };

  const handleDownloadPng = async () => {
    setBusy(true);
    try {
      const blob = await exportPageAsRasterBlob(generatedPage, 'png', 300, {
        palette,
        includeBackground: true,
        includeScaleHeader: true,
      });
      downloadBlobFile(
        blob,
        `blank-${options.paperKind}-${options.paperPreset.toLowerCase()}-300dpi.png`,
      );
      setStatusMessage('Downloaded 300 DPI PNG blank sheet.');
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = () => {
    printBookletPagesTrueSize([generatedPage], {
      palette,
      includeBackground: true,
      includeScaleHeader: true,
    });
    setStatusMessage('Print dialog opened. Choose "Actual size" or 100% scale.');
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-3 sm:p-5"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setActiveModal('none');
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Blank graph paper generator"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded border shadow-2xl"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
          color: palette.textPrimary,
        }}
      >
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: palette.borderColor }}
        >
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <FilePlus2 className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
              <span>Blank Graph &amp; Ruled Paper Generator</span>
            </h2>
            <p className="text-xs" style={{ color: palette.textMuted }}>
              Configure ruling, size, margins, colours, axes and scale labels, then print true-size or add to your notebook.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close blank paper generator"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Options column */}
          <div
            className="space-y-4 border-b p-4 text-xs lg:col-span-6 lg:border-b-0 lg:border-r"
            style={{ borderColor: palette.borderColor }}
          >
            {/* Sheet type + Size + Orientation */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 font-bold">Sheet type</p>
                <div className="flex gap-1">
                  {(['graph', 'ruled'] as BlankPaperKind[]).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setOptions((prev) => ({ ...prev, paperKind: kind }))}
                      className="min-h-[40px] flex-1 rounded border px-2 font-bold capitalize"
                      style={
                        options.paperKind === kind
                          ? {
                              backgroundColor: palette.accent,
                              borderColor: palette.accent,
                              color: palette.accentContrast,
                            }
                          : {
                              backgroundColor: palette.surfaceAltBg,
                              borderColor: palette.borderColor,
                            }
                      }
                    >
                      {kind === 'graph' ? 'Graph grid' : 'Ruled lines'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1 font-bold">Orientation</p>
                <div className="flex gap-1">
                  {(['portrait', 'landscape'] as PaperOrientation[]).map((ori) => (
                    <button
                      key={ori}
                      type="button"
                      onClick={() => setOptions((prev) => ({ ...prev, orientation: ori }))}
                      className="min-h-[40px] flex-1 rounded border px-2 font-bold capitalize"
                      style={
                        options.orientation === ori
                          ? {
                              backgroundColor: palette.accent,
                              borderColor: palette.accent,
                              color: palette.accentContrast,
                            }
                          : {
                              backgroundColor: palette.surfaceAltBg,
                              borderColor: palette.borderColor,
                            }
                      }
                    >
                      {ori}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Paper size */}
            <div>
              <p className="mb-1 font-bold">Paper size ({dims.widthMm} × {dims.heightMm} mm)</p>
              <div className="flex flex-wrap gap-1.5">
                {(['A4', 'A3', 'custom'] as BlankPaperSizePreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setOptions((prev) => ({ ...prev, paperPreset: preset }))}
                    className="min-h-[40px] rounded border px-3 font-bold"
                    style={
                      options.paperPreset === preset
                        ? {
                            backgroundColor: palette.accent,
                            borderColor: palette.accent,
                            color: palette.accentContrast,
                          }
                        : {
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                          }
                    }
                  >
                    {preset === 'custom' ? 'Custom mm' : preset}
                  </button>
                ))}
              </div>
              {options.paperPreset === 'custom' && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="font-bold">Width (mm)</span>
                    <input
                      type="number"
                      min={80}
                      max={1200}
                      value={options.customWidthMm}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          customWidthMm: Number(e.target.value) || 210,
                        }))
                      }
                      className="mt-1 min-h-[38px] w-full rounded border px-2 tabular-nums"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                      }}
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold">Height (mm)</span>
                    <input
                      type="number"
                      min={80}
                      max={1200}
                      value={options.customHeightMm}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          customHeightMm: Number(e.target.value) || 297,
                        }))
                      }
                      className="mt-1 min-h-[38px] w-full rounded border px-2 tabular-nums"
                      style={{
                        backgroundColor: palette.surfaceAltBg,
                        borderColor: palette.borderColor,
                      }}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Ruling & Margins */}
            {options.paperKind === 'graph' ? (
              <>
                <div>
                  <p className="mb-1 font-bold">Graph ruling</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'standard-2mm', label: '2 mm / 10 / 20 mm' },
                        { id: 'fine-1mm', label: '1 mm / 5 / 10 mm' },
                        { id: 'coarse-5mm', label: '5 mm / 10 / 20 mm' },
                      ] as Array<{ id: BlankGraphRulingPreset; label: string }>
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setOptions((p) => ({ ...p, rulingPreset: r.id }))}
                        className="min-h-[40px] rounded border px-2 font-bold tabular-nums"
                        style={
                          options.rulingPreset === r.id
                            ? {
                                backgroundColor: palette.accent,
                                borderColor: palette.accent,
                                color: palette.accentContrast,
                              }
                            : {
                                backgroundColor: palette.surfaceAltBg,
                                borderColor: palette.borderColor,
                              }
                        }
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1 font-bold">Page margins (mm)</p>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        ['marginLeftMm', 'Left'],
                        ['marginRightMm', 'Right'],
                        ['marginTopMm', 'Top'],
                        ['marginBottomMm', 'Bottom'],
                      ] as const
                    ).map(([key, lbl]) => (
                      <label key={key} className="block">
                        <span style={{ color: palette.textMuted }}>{lbl}</span>
                        <input
                          type="number"
                          min={4}
                          max={60}
                          step={0.5}
                          value={options[key]}
                          onChange={(e) =>
                            setOptions((p) => ({
                              ...p,
                              [key]: Math.max(4, Number(e.target.value) || 4),
                            }))
                          }
                          className="mt-1 min-h-[38px] w-full rounded border px-2 tabular-nums"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="font-bold">Line spacing (mm)</span>
                  <input
                    type="number"
                    min={4}
                    max={20}
                    step={0.5}
                    value={options.ruledSpacingMm}
                    onChange={(e) =>
                      setOptions((p) => ({
                        ...p,
                        ruledSpacingMm: Number(e.target.value) || 8,
                      }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded border px-2 tabular-nums"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                    }}
                  />
                </label>
                <label className="block">
                  <span className="font-bold">Margin X (mm)</span>
                  <input
                    type="number"
                    min={10}
                    max={80}
                    value={options.ruledMarginXmm}
                    onChange={(e) =>
                      setOptions((p) => ({
                        ...p,
                        ruledMarginXmm: Number(e.target.value) || 28,
                      }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded border px-2 tabular-nums"
                    style={{
                      backgroundColor: palette.surfaceAltBg,
                      borderColor: palette.borderColor,
                    }}
                  />
                </label>
                <label className="flex min-h-[38px] cursor-pointer items-center gap-2 self-end pb-1.5">
                  <input
                    type="checkbox"
                    checked={options.ruledShowMargin}
                    onChange={(e) =>
                      setOptions((p) => ({ ...p, ruledShowMargin: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#1F5FBF]"
                  />
                  <span className="font-bold">Margin line</span>
                </label>
              </div>
            )}

            {/* Colours */}
            <div>
              <p className="mb-1 font-bold">Colours</p>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(BLANK_COLOR_PRESETS) as Array<Exclude<BlankPaperColorPreset, 'custom'>>).map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => selectColorPreset(preset)}
                      className="min-h-[36px] rounded border px-2.5 font-bold"
                      style={
                        options.colorPreset === preset
                          ? {
                              backgroundColor: palette.accent,
                              borderColor: palette.accent,
                              color: palette.accentContrast,
                            }
                          : {
                              backgroundColor: palette.surfaceAltBg,
                              borderColor: palette.borderColor,
                            }
                      }
                    >
                      {BLANK_COLOR_PRESETS[preset].label}
                    </button>
                  ),
                )}
              </div>

              <div className="mt-2 grid grid-cols-4 gap-2">
                <label className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={options.paperColor}
                    onChange={(e) =>
                      setOptions((p) => ({
                        ...p,
                        colorPreset: 'custom',
                        paperColor: e.target.value,
                      }))
                    }
                    className="h-8 w-8 cursor-pointer rounded border p-0"
                  />
                  <span>Paper</span>
                </label>

                {options.paperKind === 'graph' ? (
                  <>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={options.minorColor}
                        onChange={(e) =>
                          setOptions((p) => ({
                            ...p,
                            colorPreset: 'custom',
                            minorColor: e.target.value,
                          }))
                        }
                        className="h-8 w-8 cursor-pointer rounded border p-0"
                      />
                      <span>Minor</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={options.middleColor}
                        onChange={(e) =>
                          setOptions((p) => ({
                            ...p,
                            colorPreset: 'custom',
                            middleColor: e.target.value,
                          }))
                        }
                        className="h-8 w-8 cursor-pointer rounded border p-0"
                      />
                      <span>Middle</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={options.majorColor}
                        onChange={(e) =>
                          setOptions((p) => ({
                            ...p,
                            colorPreset: 'custom',
                            majorColor: e.target.value,
                          }))
                        }
                        className="h-8 w-8 cursor-pointer rounded border p-0"
                      />
                      <span>Major</span>
                    </label>
                  </>
                ) : (
                  <>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={options.ruledColor}
                        onChange={(e) =>
                          setOptions((p) => ({
                            ...p,
                            colorPreset: 'custom',
                            ruledColor: e.target.value,
                          }))
                        }
                        className="h-8 w-8 cursor-pointer rounded border p-0"
                      />
                      <span>Lines</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={options.marginLineColor}
                        onChange={(e) =>
                          setOptions((p) => ({
                            ...p,
                            colorPreset: 'custom',
                            marginLineColor: e.target.value,
                          }))
                        }
                        className="h-8 w-8 cursor-pointer rounded border p-0"
                      />
                      <span>Margin</span>
                    </label>
                  </>
                )}
              </div>
            </div>

            {/* Axes & Scale labels */}
            <div className="space-y-2 rounded border p-3" style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}>
              <label className="block">
                <span className="font-bold">Sheet title / heading (optional)</span>
                <input
                  type="text"
                  value={options.sheetTitle}
                  onChange={(e) => setOptions((p) => ({ ...p, sheetTitle: e.target.value }))}
                  placeholder="e.g. Name: ____________  Date: ________"
                  className="mt-1 min-h-[38px] w-full rounded border px-2.5 text-xs"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                  }}
                />
              </label>

              {options.paperKind === 'graph' && (
                <>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="flex cursor-pointer items-center gap-1.5 font-bold">
                      <input
                        type="checkbox"
                        checked={options.showAxes}
                        onChange={(e) =>
                          setOptions((p) => ({ ...p, showAxes: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#1F5FBF]"
                      />
                      Include axes
                    </label>

                    <label className="flex cursor-pointer items-center gap-1.5 font-bold">
                      <input
                        type="checkbox"
                        checked={options.showTickNumbers}
                        onChange={(e) =>
                          setOptions((p) => ({ ...p, showTickNumbers: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#1F5FBF]"
                      />
                      Number axes
                    </label>

                    <label className="flex cursor-pointer items-center gap-1.5 font-bold">
                      <input
                        type="checkbox"
                        checked={options.showScaleLabel}
                        onChange={(e) =>
                          setOptions((p) => ({ ...p, showScaleLabel: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#1F5FBF]"
                      />
                      Print scale header
                    </label>
                  </div>

                  {options.showAxes && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <label className="block">
                        <span>Axes origin</span>
                        <select
                          value={options.axisPlacement}
                          onChange={(e) =>
                            setOptions((p) => ({
                              ...p,
                              axisPlacement: e.target.value as BlankAxisPlacement,
                            }))
                          }
                          className="mt-1 min-h-[36px] w-full rounded border px-2"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: palette.borderColor,
                          }}
                        >
                          <option value="four-quadrants">Four quadrants</option>
                          <option value="centre">Centre</option>
                          <option value="bottom-left">Bottom-left</option>
                        </select>
                      </label>
                      <label className="block">
                        <span>X axis name</span>
                        <input
                          type="text"
                          value={options.axisNameX}
                          onChange={(e) =>
                            setOptions((p) => ({ ...p, axisNameX: e.target.value }))
                          }
                          className="mt-1 min-h-[36px] w-full rounded border px-2"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: palette.borderColor,
                          }}
                        />
                      </label>
                      <label className="block">
                        <span>Y axis name</span>
                        <input
                          type="text"
                          value={options.axisNameY}
                          onChange={(e) =>
                            setOptions((p) => ({ ...p, axisNameY: e.target.value }))
                          }
                          className="mt-1 min-h-[36px] w-full rounded border px-2"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: palette.borderColor,
                          }}
                        />
                      </label>
                    </div>
                  )}

                  {(options.showAxes || options.showScaleLabel) && (
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      <label className="block">
                        <span>X cm</span>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={options.scaleX.cm}
                          onChange={(e) =>
                            setOptions((p) => ({
                              ...p,
                              scaleX: { ...p.scaleX, cm: Number(e.target.value) || 2 },
                            }))
                          }
                          className="mt-1 min-h-[36px] w-full rounded border px-2 tabular-nums"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: palette.borderColor,
                          }}
                        />
                      </label>
                      <label className="block">
                        <span>X units</span>
                        <input
                          type="number"
                          min={0.01}
                          step={0.5}
                          value={options.scaleX.units}
                          onChange={(e) =>
                            setOptions((p) => ({
                              ...p,
                              scaleX: { ...p.scaleX, units: Number(e.target.value) || 1 },
                            }))
                          }
                          className="mt-1 min-h-[36px] w-full rounded border px-2 tabular-nums"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: palette.borderColor,
                          }}
                        />
                      </label>
                      <label className="block">
                        <span>Y cm</span>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={options.scaleY.cm}
                          onChange={(e) =>
                            setOptions((p) => ({
                              ...p,
                              scaleY: { ...p.scaleY, cm: Number(e.target.value) || 2 },
                            }))
                          }
                          className="mt-1 min-h-[36px] w-full rounded border px-2 tabular-nums"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: palette.borderColor,
                          }}
                        />
                      </label>
                      <label className="block">
                        <span>Y units</span>
                        <input
                          type="number"
                          min={0.01}
                          step={0.5}
                          value={options.scaleY.units}
                          onChange={(e) =>
                            setOptions((p) => ({
                              ...p,
                              scaleY: { ...p.scaleY, units: Number(e.target.value) || 1 },
                            }))
                          }
                          className="mt-1 min-h-[36px] w-full rounded border px-2 tabular-nums"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: palette.borderColor,
                          }}
                        />
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>

            {statusMessage && (
              <div
                role="status"
                className="flex items-center gap-2 rounded border px-3 py-2 text-xs font-bold"
                style={{
                  borderColor: palette.accent,
                  backgroundColor: `${palette.accent}12`,
                }}
              >
                <Check className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleAddToNotebook}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded px-4 text-sm font-bold"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentContrast,
                }}
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                Add this sheet to "{notebook.title}"
              </button>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePrint}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded border px-2 font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  Print
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDownloadPdf()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded border px-2 font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  PDF
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDownloadSvg}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded border px-2 font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <FileCode2 className="h-4 w-4" aria-hidden="true" />
                  SVG
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDownloadPng()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded border px-2 font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <FileImage className="h-4 w-4" aria-hidden="true" />
                  PNG
                </button>
              </div>
            </div>
          </div>

          {/* Live preview column */}
          <div
            className="flex min-h-[340px] flex-col p-4 lg:col-span-6"
            style={{ backgroundColor: palette.deskBg }}
          >
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-bold">Live sheet preview</span>
              <span className="tabular-nums" style={{ color: palette.textMuted }}>
                {dims.widthMm} × {dims.heightMm} mm · Print at 100% / Actual size
              </span>
            </div>
            <div className="flex flex-1 items-center justify-center">
              {previewUrl && (
                <div
                  className="flex max-h-[540px] items-center justify-center rounded border p-2 shadow-sm"
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: palette.borderColor,
                  }}
                >
                  <img
                    src={previewUrl}
                    alt="Preview of generated blank graph or ruled sheet"
                    className="max-h-[510px] w-auto border object-contain"
                    style={{ borderColor: palette.borderColor }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
