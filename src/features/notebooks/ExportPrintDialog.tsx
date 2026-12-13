import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Printer,
  Ruler,
  X,
} from 'lucide-react';
import {
  downloadBytesFile,
  downloadTextFile,
  exportPageAsRasterBlob,
  downloadBlobFile,
  printBookletPagesTrueSize,
} from '../../core/browserExport';
import { exportTableToCsv } from '../../core/dataTable';
import { resolveActiveGraphPage, resolveActiveRuledPage } from '../../core/notebooks';
import {
  exportPagesToPdfBytes,
  exportPageToSvgString,
  mmToPdfPoints,
} from '../../core/pageExport';
import { resolveThemePalette } from '../../core/themes';
import { A4_HEIGHT_MM, A4_WIDTH_MM, type BookletPage } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

type ExportScope = 'active-graph' | 'active-ruled' | 'spread' | 'all-pages';

function sanitiseFilenamePart(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'graphbook-pro'
  );
}

export function ExportPrintDialog() {
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const appearance = useAppStore((s) => s.appearance);
  const notebook = useAppStore((s) => s.notebook);
  const activeGraphPageId = useAppStore((s) => s.activeGraphPageId);
  const activeRuledPageId = useAppStore((s) => s.activeRuledPageId);

  const palette = useMemo(() => resolveThemePalette(appearance), [appearance]);
  const activeGraph = resolveActiveGraphPage(notebook, activeGraphPageId);
  const activeRuled = resolveActiveRuledPage(notebook, activeRuledPageId);

  const [scope, setScope] = useState<ExportScope>('active-graph');
  const [dpi, setDpi] = useState<150 | 300>(300);
  const [includeBackground, setIncludeBackground] = useState(true);
  const [includeScaleHeader, setIncludeScaleHeader] = useState(true);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'export-print') return;
    setStatusMessage(null);
    setErrorMessage(null);
    setScope((prev) => {
      if (!activeGraph && activeRuled) return 'active-ruled';
      if (activeGraph && prev === 'active-ruled' && !activeRuled) return 'active-graph';
      return prev;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal('none');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeGraph, activeModal, activeRuled, setActiveModal]);

  const targetPages = useMemo<BookletPage[]>(() => {
    if (scope === 'active-graph') {
      return activeGraph ? [activeGraph] : notebook.pages.slice(0, 1);
    }
    if (scope === 'active-ruled') {
      return activeRuled ? [activeRuled] : notebook.pages.slice(0, 1);
    }
    if (scope === 'spread') {
      const spread: BookletPage[] = [];
      if (activeGraph) spread.push(activeGraph);
      if (activeRuled) spread.push(activeRuled);
      return spread.length > 0 ? spread : notebook.pages.slice(0, 1);
    }
    return notebook.pages;
  }, [activeGraph, activeRuled, notebook.pages, scope]);

  useEffect(() => {
    if (activeModal !== 'export-print') {
      setPreviewUrls((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const urls = targetPages.map((pg) => {
      const svg = exportPageToSvgString(pg, {
        palette,
        includeBackground,
        includeScaleHeader,
      });
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      return URL.createObjectURL(blob);
    });
    setPreviewUrls(urls);
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [activeModal, includeBackground, includeScaleHeader, palette, targetPages]);

  if (activeModal !== 'export-print') return null;

  const firstPage = targetPages[0];
  const firstW = firstPage?.config.pageWidthMm ?? A4_WIDTH_MM;
  const firstH = firstPage?.config.pageHeightMm ?? A4_HEIGHT_MM;
  const firstWPt = mmToPdfPoints(firstW);
  const firstHPt = mmToPdfPoints(firstH);
  const fileBase = sanitiseFilenamePart(notebook.title);

  const exportOptions = {
    palette,
    includeBackground,
    includeScaleHeader,
  };

  const handlePrint = () => {
    setErrorMessage(null);
    printBookletPagesTrueSize(targetPages, exportOptions);
    setStatusMessage(
      'Print dialog opened. Ensure Scale is set to "Actual size" or "100%" (not Fit to page).',
    );
  };

  const handleDownloadPdf = async () => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const bytes = await exportPagesToPdfBytes(targetPages, exportOptions);
      downloadBytesFile(bytes, `${fileBase}-true-size.pdf`, 'application/pdf');
      setStatusMessage(
        `Downloaded true-size PDF (${targetPages.length} page${targetPages.length === 1 ? '' : 's'}, 1 mm = 72/25.4 pt).`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not build PDF export.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadRaster = async (format: 'png' | 'jpeg') => {
    if (!firstPage) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const blob = await exportPageAsRasterBlob(firstPage, format, dpi, exportOptions);
      downloadBlobFile(blob, `${fileBase}-page-${firstPage.pageNumber}.${format}`);
      setStatusMessage(
        `Downloaded page ${firstPage.pageNumber} as ${format.toUpperCase()} (${dpi} DPI).`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : `Could not export ${format.toUpperCase()} image.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!firstPage) return;
    setErrorMessage(null);
    const svg = exportPageToSvgString(firstPage, exportOptions);
    downloadTextFile(
      svg,
      `${fileBase}-page-${firstPage.pageNumber}.svg`,
      'image/svg+xml',
    );
    setStatusMessage(
      `Downloaded page ${firstPage.pageNumber} as vector SVG (${firstW} × ${firstH} mm).`,
    );
  };

  const handleDownloadCsv = () => {
    if (!activeGraph) return;
    const rows = activeGraph.dataTable?.rows ?? [];
    const csv = exportTableToCsv(rows);
    downloadTextFile(
      csv,
      `${fileBase}-page-${activeGraph.pageNumber}-table.csv`,
      'text/csv',
    );
    setStatusMessage(`Downloaded data table CSV (${rows.length} rows).`);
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
        aria-label="Export and true-size print preview"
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
              <Printer className="h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
              <span>Export &amp; True-Size Print Preview</span>
            </h2>
            <p className="text-xs" style={{ color: palette.textMuted }}>
              True-size millimetre PDF, vector SVG, high-resolution PNG/JPEG, CSV table export, and direct printing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="Close export and print dialog"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded hover:opacity-80"
            style={{ color: palette.textMuted }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Controls */}
          <div
            className="space-y-4 border-b p-4 lg:col-span-5 lg:border-b-0 lg:border-r"
            style={{ borderColor: palette.borderColor }}
          >
            {/* Scope */}
            <div>
              <p className="mb-1.5 text-xs font-bold">Pages to export or print</p>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {(
                  [
                    { id: 'active-graph', label: 'Current Graph page', disabled: !activeGraph },
                    { id: 'active-ruled', label: 'Current Ruled page', disabled: !activeRuled },
                    { id: 'spread', label: 'Active spread (both)', disabled: false },
                    {
                      id: 'all-pages',
                      label: `All pages (${notebook.pages.length})`,
                      disabled: false,
                    },
                  ] as Array<{ id: ExportScope; label: string; disabled: boolean }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => setScope(item.id)}
                    className="min-h-[40px] rounded border px-2.5 text-left font-bold disabled:opacity-40"
                    style={
                      scope === item.id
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
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* True-size print reminder */}
            <div
              role="note"
              className="rounded border p-3 text-xs"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.accent,
              }}
            >
              <div className="flex items-start gap-2">
                <Ruler className="mt-0.5 h-4 w-4 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
                <div>
                  <p className="font-bold">True-size printing: select "Actual size" or 100%</p>
                  <p className="mt-1 leading-relaxed" style={{ color: palette.textMuted }}>
                    PDF dimensions are built in exact millimetres (1 mm = 72/25.4 pt). Turn off "Fit to page" or "Shrink to printable area" in your printer dialog so each 20 mm major square measures 2 cm with a physical ruler.
                  </p>
                  <p className="mt-1.5 font-bold tabular-nums">
                    Sheet: {firstW} × {firstH} mm ({firstWPt.toFixed(2)} × {firstHPt.toFixed(2)} pt) · 20 mm square = {mmToPdfPoints(20).toFixed(2)} pt
                  </p>
                </div>
              </div>
            </div>

            {/* Options */}
            <div className="space-y-2 text-xs">
              <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2">
                <span className="font-bold">Include paper background colour</span>
                <input
                  type="checkbox"
                  checked={includeBackground}
                  onChange={(e) => setIncludeBackground(e.target.checked)}
                  className="h-4 w-4 accent-[#1F5FBF]"
                />
              </label>

              <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2">
                <span className="font-bold">Show scale header on graph pages</span>
                <input
                  type="checkbox"
                  checked={includeScaleHeader}
                  onChange={(e) => setIncludeScaleHeader(e.target.checked)}
                  className="h-4 w-4 accent-[#1F5FBF]"
                />
              </label>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-bold">PNG / JPEG resolution</span>
                <div className="flex gap-1">
                  {([150, 300] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDpi(val)}
                      className="min-h-[36px] rounded border px-2.5 font-bold tabular-nums"
                      style={
                        dpi === val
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
                      {val} DPI
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePrint}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded px-3 text-xs font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.accentContrast,
                  }}
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  Print (Actual size 100%)
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDownloadPdf()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded border px-3 text-xs font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Download PDF ({targetPages.length}p)
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDownloadRaster('png')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded border px-2 text-xs font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <FileImage className="h-4 w-4" aria-hidden="true" />
                  PNG
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDownloadRaster('jpeg')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded border px-2 text-xs font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <FileImage className="h-4 w-4" aria-hidden="true" />
                  JPEG
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDownloadSvg}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded border px-2 text-xs font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <FileCode2 className="h-4 w-4" aria-hidden="true" />
                  SVG
                </button>
              </div>
              {targetPages.length > 1 && (
                <p className="text-[11px]" style={{ color: palette.textMuted }}>
                  PNG, JPEG and SVG export page {firstPage.pageNumber}; use PDF or Print for all {targetPages.length} pages.
                </p>
              )}

              {activeGraph && (
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded border px-3 text-xs font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  Download data table as CSV ({activeGraph.dataTable?.rows.length ?? 0} rows)
                </button>
              )}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-3 py-2 text-xs font-bold text-[#B42318]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}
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
          </div>

          {/* Print Preview Pane */}
          <div
            className="flex min-h-[340px] flex-col p-4 lg:col-span-7"
            style={{ backgroundColor: palette.deskBg }}
          >
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-bold">
                Print Preview ({targetPages.length} sheet{targetPages.length === 1 ? '' : 's'})
              </span>
              <span className="tabular-nums" style={{ color: palette.textMuted }}>
                True-size vector preview
              </span>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto pr-1">
              {targetPages.map((pg, idx) => (
                <div key={pg.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]" style={{ color: palette.textMuted }}>
                    <span className="font-bold">
                      Page {pg.pageNumber} ({pg.kind === 'graph' ? 'Graph' : 'Ruled'})
                    </span>
                    <span className="tabular-nums">
                      {pg.config.pageWidthMm ?? A4_WIDTH_MM} × {pg.config.pageHeightMm ?? A4_HEIGHT_MM} mm
                    </span>
                  </div>
                  {previewUrls[idx] && (
                    <div
                      className="flex justify-center rounded border p-2 shadow-sm"
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderColor: palette.borderColor,
                      }}
                    >
                      <img
                        src={previewUrls[idx]}
                        alt={`Print preview of page ${pg.pageNumber}`}
                        className="max-h-[430px] w-auto border object-contain"
                        style={{ borderColor: palette.borderColor }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
