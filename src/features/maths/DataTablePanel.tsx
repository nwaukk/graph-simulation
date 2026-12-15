import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ClipboardPaste,
  Download,
  FlaskConical,
  MapPin,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  checkPointsOutsidePage,
  exportTableToCsv,
  generateTableRowsFromEquation,
  parseSpreadsheetOrCsvText,
  parseTableNumberCell,
} from '../../core/dataTable';
import { createDefaultDataTableState } from '../../core/defaults';
import { parseEquation } from '../../core/equations';
import type { ThemePalette } from '../../core/themes';
import {
  EQUATION_PALETTE,
  type DataTableRow,
  type EquationLineStyle,
  type EquationObject,
  type GraphPage,
  type PlottedPointObject,
  type TableJoinMode,
} from '../../core/types';
import { useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import { useAppStore } from '../../state/useAppStore';

interface DataTablePanelProps {
  graphPage: GraphPage;
  palette: ThemePalette;
}

const LINE_STYLES: Array<{ id: EquationLineStyle; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'dash-dot', label: 'Dash-dot' },
  { id: 'long-dash', label: 'Long dash' },
];

export function DataTablePanel({ graphPage, palette }: DataTablePanelProps) {
  const dataTable = graphPage.dataTable ?? createDefaultDataTableState();
  const updateDataTable = useAppStore((s) => s.updateDataTable);
  const plotTablePointsNow = useAppStore((s) => s.plotTablePointsNow);
  const selectTableRow = useAppStore((s) => s.selectTableRow);
  const selectedTableRowId = useAppStore((s) => s.selectedTableRowId);
  const selectedPointId = useAppStore((s) => s.selectedPointId);
  const openScaleLabWithRange = useAppStore((s) => s.openScaleLabWithRange);
  const openContextMenu = useAppStore((s) => s.openContextMenu);
  const hideCoordinates = useAppStore((s) => s.teaching.hideCoordinates);
  const hideSolutions = useAppStore((s) => s.teaching.hideSolutions);

  const tableContextTrigger = useContextMenuTrigger({
    onOpen: ({ clientX, clientY, target }) => {
      if (!(target instanceof Element)) return;
      const rowEl = target.closest('tr[data-row-id]');
      if (!rowEl) return;
      const rowId = rowEl.getAttribute('data-row-id');
      const idxRaw = rowEl.getAttribute('data-row-index');
      if (!rowId) return;
      const rowIndex = idxRaw ? Number(idxRaw) : Math.max(0, dataTable.rows.findIndex((r) => r.id === rowId));
      selectTableRow(graphPage.id, rowId);
      openContextMenu(
        {
          area: 'data-table',
          pageId: graphPage.id,
          rowId,
          rowIndex: Number.isFinite(rowIndex) ? rowIndex : 0,
        },
        clientX,
        clientY,
      );
    },
  });

  const equations = useMemo(
    () =>
      graphPage.objects.filter((o): o is EquationObject => {
        if (o.kind !== 'equation') return false;
        const parsed = parseEquation(o.expression, o.angleUnit);
        return parsed.ok && parsed.kind !== 'vertical-x';
      }),
    [graphPage.objects],
  );

  const plottedPoints = useMemo(
    () => graphPage.objects.filter((o): o is PlottedPointObject => o.kind === 'point'),
    [graphPage.objects],
  );

  // Resolve selected row either directly via selectedTableRowId or via selectedPointId
  const activeSelectedRowId = useMemo(() => {
    if (selectedTableRowId) return selectedTableRowId;
    if (selectedPointId) {
      const pt = plottedPoints.find((p) => p.id === selectedPointId);
      if (pt?.tableRowId) return pt.tableRowId;
    }
    return null;
  }, [plottedPoints, selectedPointId, selectedTableRowId]);

  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [tableScrollTop, setTableScrollTop] = useState(0);

  const ROW_HEIGHT_PX = 40;
  const TABLE_VIEWPORT_PX = 360;
  const VIRTUALISE_THRESHOLD = 60;
  const isVirtualised = dataTable.rows.length > VIRTUALISE_THRESHOLD;

  const { startRowIdx, endRowIdx, topSpacerPx, bottomSpacerPx } = useMemo(() => {
    const total = dataTable.rows.length;
    if (!isVirtualised) {
      return { startRowIdx: 0, endRowIdx: total, topSpacerPx: 0, bottomSpacerPx: 0 };
    }
    const overscan = 8;
    const rawStart = Math.floor(tableScrollTop / ROW_HEIGHT_PX) - overscan;
    const visibleRowsCount = Math.ceil(TABLE_VIEWPORT_PX / ROW_HEIGHT_PX) + overscan * 2;
    const start = Math.max(0, rawStart);
    const end = Math.min(total, start + visibleRowsCount);
    return {
      startRowIdx: start,
      endRowIdx: end,
      topSpacerPx: start * ROW_HEIGHT_PX,
      bottomSpacerPx: Math.max(0, (total - end) * ROW_HEIGHT_PX),
    };
  }, [dataTable.rows.length, isVirtualised, tableScrollTop]);

  const visibleTableRows = useMemo(
    () => (isVirtualised ? dataTable.rows.slice(startRowIdx, endRowIdx) : dataTable.rows),
    [dataTable.rows, endRowIdx, isVirtualised, startRowIdx],
  );

  useEffect(() => {
    if (!activeSelectedRowId) return;
    if (isVirtualised) {
      const idx = dataTable.rows.findIndex((r) => r.id === activeSelectedRowId);
      const container = tableContainerRef.current;
      if (idx >= 0 && container) {
        const rowTop = idx * ROW_HEIGHT_PX;
        const rowBottom = rowTop + ROW_HEIGHT_PX;
        const viewTop = container.scrollTop;
        const viewBottom = viewTop + container.clientHeight - 36;
        if (rowTop < viewTop) {
          container.scrollTop = rowTop;
        } else if (rowBottom > viewBottom) {
          container.scrollTop = Math.max(0, rowBottom - container.clientHeight + 36);
        }
      }
      return;
    }
    const tr = rowRefs.current[activeSelectedRowId];
    if (tr) {
      tr.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeSelectedRowId, dataTable.rows, isVirtualised]);

  const effectiveGenEqId =
    dataTable.genEquationId && equations.some((eq) => eq.id === dataTable.genEquationId)
      ? dataTable.genEquationId
      : equations[0]?.id ?? '';

  const [genStart, setGenStart] = useState(dataTable.genStart);
  const [genEnd, setGenEnd] = useState(dataTable.genEnd);
  const [genStep, setGenStep] = useState(dataTable.genStep);
  const [genError, setGenError] = useState<string | null>(null);

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [tableNotice, setTableNotice] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // Keep draft inputs synced if store changes genStart/End/Step (e.g. undo/redo)
  useEffect(() => {
    setGenStart(dataTable.genStart);
    setGenEnd(dataTable.genEnd);
    setGenStep(dataTable.genStep);
  }, [dataTable.genEnd, dataTable.genStart, dataTable.genStep]);

  const outOfBounds = useMemo(
    () => checkPointsOutsidePage(graphPage.config, plottedPoints, dataTable),
    [dataTable, graphPage.config, plottedPoints],
  );

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(null);
    setTableNotice(null);

    const targetEq = equations.find((eq) => eq.id === effectiveGenEqId);
    if (!targetEq) {
      setGenError('Add an equation on the Equations tab first (for example y = 2x + 3).');
      return;
    }

    const parsed = parseEquation(targetEq.expression, targetEq.angleUnit);
    if (!parsed.ok || parsed.kind === 'vertical-x') {
      setGenError('Choose a valid equation in the form y = f(x) or ax + by = c.');
      return;
    }

    const result = generateTableRowsFromEquation(
      genStart,
      genEnd,
      genStep,
      parsed.evaluateY,
      targetEq.id,
    );

    if (!result.ok) {
      setGenError(result.error);
      return;
    }

    updateDataTable(graphPage.id, `Generate table for ${targetEq.expression}`, (prev) => ({
      ...prev,
      rows: result.rows,
      genStart,
      genEnd,
      genStep,
      genEquationId: targetEq.id,
    }));

    const undefCount = result.rows.filter((r) => r.yNum === null).length;
    setTableNotice(
      undefCount > 0
        ? `Generated ${result.rows.length} rows (${undefCount} undefined).`
        : `Generated ${result.rows.length} rows.`,
    );
  };

  const handleCellChange = (
    rowId: string,
    field: 'x' | 'y' | 'label' | 'notes',
    rawValue: string,
  ) => {
    updateDataTable(graphPage.id, 'Edit data table cell', (prev) => ({
      ...prev,
      rows: prev.rows.map((row) => {
        if (row.id !== rowId) return row;
        if (field === 'x') {
          const parsedNum = parseTableNumberCell(rawValue);
          const changedValue = rawValue !== row.x;
          return {
            ...row,
            x: rawValue,
            xNum: parsedNum,
            source:
              changedValue && row.source === 'generated'
                ? 'generated-edited'
                : row.source,
          };
        }
        if (field === 'y') {
          const parsedNum = parseTableNumberCell(rawValue);
          const changedValue = rawValue !== row.y;
          return {
            ...row,
            y: rawValue,
            yNum: parsedNum,
            source:
              changedValue && row.source === 'generated'
                ? 'generated-edited'
                : row.source,
          };
        }
        if (field === 'label') {
          return { ...row, label: rawValue };
        }
        return { ...row, notes: rawValue };
      }),
    }));
  };

  const handleAddRow = () => {
    const newRow: DataTableRow = {
      id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      x: '',
      y: '',
      xNum: null,
      yNum: null,
      label: '',
      notes: '',
      source: 'manual',
    };
    updateDataTable(graphPage.id, 'Add table row', (prev) => ({
      ...prev,
      rows: [...prev.rows, newRow],
    }));
    selectTableRow(graphPage.id, newRow.id);
  };

  const handleDeleteRow = (rowId: string) => {
    updateDataTable(graphPage.id, 'Delete table row', (prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.id !== rowId),
    }));
  };

  const handleImportParsedRows = (text: string, mode: 'replace' | 'append', label: string) => {
    const parsed = parseSpreadsheetOrCsvText(text);
    if (parsed.error) {
      setPasteError(parsed.error);
      return false;
    }
    updateDataTable(graphPage.id, label, (prev) => {
      const combined = mode === 'append' ? [...prev.rows, ...parsed.rows] : parsed.rows;
      return {
        ...prev,
        rows: combined.slice(0, 2000),
      };
    });
    setPasteError(null);
    setPasteText('');
    setPasteOpen(false);
    setTableNotice(
      `Imported ${parsed.rows.length} row${parsed.rows.length === 1 ? '' : 's'}${
        parsed.skippedRows > 0 ? ` (${parsed.skippedRows} header/blank skipped)` : ''
      }.`,
    );
    return true;
  };

  const handleSpreadsheetCellPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (text.includes('\n') || text.includes('\t')) {
      e.preventDefault();
      handleImportParsedRows(text, dataTable.rows.length === 0 ? 'replace' : 'append', 'Paste spreadsheet rows');
    }
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      handleImportParsedRows(content, 'replace', `Import ${file.name}`);
    } catch {
      setPasteError(`Could not read "${file.name}". Ensure it is a plain CSV or TSV text file.`);
    }
  };

  const handleExportCsv = () => {
    const csv = exportTableToCsv(dataTable.rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'graphbook-data-table.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setTableNotice(`Exported ${dataTable.rows.length} row(s) to CSV.`);
  };

  const handleClearTable = () => {
    updateDataTable(graphPage.id, 'Clear data table', (prev) => ({
      ...prev,
      rows: [],
    }));
    setConfirmClear(false);
    setTableNotice('Cleared table rows.');
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Generate from equation */}
      <form
        onSubmit={handleGenerate}
        className="space-y-2 rounded border p-3"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <h3 className="text-xs font-bold">Generate values from equation</h3>

        <label className="flex flex-col gap-1 text-[11px] font-bold">
          <span>Equation</span>
          <select
            value={effectiveGenEqId}
            onChange={(e) => {
              const id = e.target.value;
              updateDataTable(graphPage.id, 'Select equation for table', (prev) => ({
                ...prev,
                genEquationId: id || null,
              }));
              setGenError(null);
            }}
            className="min-h-[38px] w-full rounded border px-2 text-xs font-medium"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            {equations.length === 0 ? (
              <option value="">No equations yet — add one in Equations tab</option>
            ) : (
              equations.map((eq, idx) => (
                <option key={eq.id} value={eq.id}>
                  {hideSolutions
                    ? eq.label
                      ? `${eq.label} (hidden)`
                      : `Function ${idx + 1} (hidden)`
                    : eq.label
                      ? `${eq.label}: ${eq.expression}`
                      : eq.expression}
                </option>
              ))
            )}
          </select>
        </label>

        <div className="grid grid-cols-3 gap-2">
          <label className="flex flex-col gap-1 text-[11px] font-bold">
            <span>Start X</span>
            <input
              type="text"
              inputMode="decimal"
              value={genStart}
              onChange={(e) => {
                setGenStart(e.target.value);
                setGenError(null);
              }}
              className="min-h-[38px] rounded border px-2 text-xs font-bold tabular-nums"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold">
            <span>End X</span>
            <input
              type="text"
              inputMode="decimal"
              value={genEnd}
              onChange={(e) => {
                setGenEnd(e.target.value);
                setGenError(null);
              }}
              className="min-h-[38px] rounded border px-2 text-xs font-bold tabular-nums"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold">
            <span>Step</span>
            <input
              type="text"
              inputMode="decimal"
              value={genStep}
              onChange={(e) => {
                setGenStep(e.target.value);
                setGenError(null);
              }}
              className="min-h-[38px] rounded border px-2 text-xs font-bold tabular-nums"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </label>
        </div>

        {genError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-2.5 py-1.5 text-xs font-medium text-[#B42318]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{genError}</span>
          </div>
        )}

        <button
          type="submit"
          className="inline-flex min-h-[40px] w-full items-center justify-center rounded px-3 text-xs font-bold hover:opacity-95"
          style={{
            backgroundColor: palette.accent,
            color: palette.accentContrast,
          }}
        >
          Generate values (max 2,000 rows)
        </button>
      </form>

      {/* Out-of-bounds Scale Laboratory offer */}
      {outOfBounds.outOfBoundsCount > 0 && outOfBounds.suggestedRange && !hideCoordinates && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded border border-[#D9534F]/60 bg-[#D9534F]/10 p-2.5 text-xs"
        >
          <div className="flex items-start gap-2 font-medium text-[#B42318]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {outOfBounds.outOfBoundsCount} point{outOfBounds.outOfBoundsCount === 1 ? ' falls' : 's fall'} outside the current graph grid.
            </span>
          </div>
          <button
            type="button"
            onClick={() => openScaleLabWithRange(outOfBounds.suggestedRange!)}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded px-3 text-xs font-bold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentContrast,
            }}
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            Open Scale Laboratory
          </button>
        </div>
      )}

      {/* Plotting & Join Table Points controls (clearly separate from Draw from equation) */}
      <div
        className="space-y-2.5 rounded border p-3"
        style={{
          backgroundColor: palette.surfaceAltBg,
          borderColor: palette.borderColor,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={dataTable.autoPlot}
              onChange={(e) =>
                updateDataTable(
                  graphPage.id,
                  e.target.checked ? 'Enable automatic table plotting' : 'Switch to manual plotting',
                  (prev) => ({ ...prev, autoPlot: e.target.checked }),
                  e.target.checked,
                )
              }
              className="h-4 w-4 accent-[#1F5FBF]"
            />
            Automatic plotting
          </label>

          {!dataTable.autoPlot && (
            <button
              type="button"
              onClick={() => plotTablePointsNow(graphPage.id)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded border px-2.5 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.accent,
                color: palette.accent,
              }}
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Plot points now
            </button>
          )}
        </div>

        <div className="border-t pt-2" style={{ borderColor: palette.borderColor }}>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold">
              Join table points <span style={{ color: palette.textMuted }}>(separate from equations)</span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'none', label: 'No join' },
                { id: 'straight', label: 'Straight' },
                { id: 'smooth', label: 'Smooth' },
              ] as Array<{ id: TableJoinMode; label: string }>
            ).map((opt) => {
              const active = dataTable.joinMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateDataTable(graphPage.id, `Join table points: ${opt.label}`, (prev) => ({
                      ...prev,
                      joinMode: opt.id,
                      joinVisible: opt.id !== 'none',
                    }))
                  }
                  aria-pressed={active}
                  className="min-h-[36px] rounded border text-xs font-bold"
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
                  {opt.label}
                </button>
              );
            })}
          </div>

          {dataTable.joinMode !== 'none' && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1" role="group" aria-label="Join line colour">
                {EQUATION_PALETTE.map((slot) => (
                  <button
                    key={slot.color}
                    type="button"
                    aria-label={`Join colour ${slot.name}`}
                    onClick={() =>
                      updateDataTable(graphPage.id, 'Change table join colour', (prev) => ({
                        ...prev,
                        joinColor: slot.color,
                      }))
                    }
                    className="h-6 w-6 rounded-full border-2"
                    style={{
                      backgroundColor: slot.color,
                      borderColor:
                        dataTable.joinColor.toLowerCase() === slot.color.toLowerCase()
                          ? palette.textPrimary
                          : '#FFFFFF',
                    }}
                  />
                ))}
              </div>
              <select
                value={dataTable.joinLineStyle}
                aria-label="Join line style"
                onChange={(e) =>
                  updateDataTable(graphPage.id, 'Change table join line style', (prev) => ({
                    ...prev,
                    joinLineStyle: e.target.value as EquationLineStyle,
                  }))
                }
                className="min-h-[32px] rounded border px-1.5 text-[11px] font-bold"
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
            </div>
          )}
        </div>
      </div>

      {/* Toolbar: Add, Paste, Import CSV, Export CSV, Clear */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleAddRow}
          className="inline-flex min-h-[38px] items-center gap-1 rounded border px-2.5 text-xs font-bold hover:opacity-90"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add row
        </button>

        <button
          type="button"
          onClick={() => {
            setPasteOpen((p) => !p);
            setPasteError(null);
          }}
          aria-expanded={pasteOpen}
          className="inline-flex min-h-[38px] items-center gap-1 rounded border px-2.5 text-xs font-bold hover:opacity-90"
          style={{
            backgroundColor: pasteOpen ? palette.accent : palette.surfaceBg,
            borderColor: pasteOpen ? palette.accent : palette.borderColor,
            color: pasteOpen ? palette.accentContrast : palette.textPrimary,
          }}
        >
          <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
          Paste
        </button>

        <input
          ref={csvInputRef}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
          onChange={handleCsvFileChange}
          className="hidden"
          aria-hidden="true"
        />
        <button
          type="button"
          onClick={() => csvInputRef.current?.click()}
          className="inline-flex min-h-[38px] items-center gap-1 rounded border px-2.5 text-xs font-bold hover:opacity-90"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Import CSV
        </button>

        <button
          type="button"
          disabled={dataTable.rows.length === 0}
          onClick={handleExportCsv}
          className="inline-flex min-h-[38px] items-center gap-1 rounded border px-2.5 text-xs font-bold hover:opacity-90 disabled:opacity-45"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </button>

        {dataTable.rows.length > 0 && !confirmClear && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex min-h-[38px] items-center gap-1 rounded border px-2.5 text-xs font-bold text-[#B42318] hover:opacity-90"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
            }}
          >
            Clear
          </button>
        )}

        {confirmClear && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleClearTable}
              className="min-h-[38px] rounded bg-[#B42318] px-2.5 text-xs font-bold text-white"
            >
              Confirm clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="min-h-[38px] rounded border px-2.5 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Paste from spreadsheet box */}
      {pasteOpen && (
        <div
          className="space-y-2 rounded border p-2.5"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
          }}
        >
          <label htmlFor="table-paste-area" className="block text-xs font-bold">
            Paste columns from Excel, Google Sheets or CSV (X, Y, Label, Notes)
          </label>
          <textarea
            id="table-paste-area"
            rows={4}
            value={pasteText}
            onChange={(e) => {
              setPasteText(e.target.value);
              setPasteError(null);
            }}
            placeholder={'-2\t-1\n0\t3\n2\t7'}
            className="w-full rounded border p-2 font-mono text-xs"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          />
          {pasteError && (
            <p role="alert" className="text-xs font-medium text-[#B42318]">
              {pasteError}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="min-h-[36px] rounded border px-2.5 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleImportParsedRows(pasteText, 'append', 'Append pasted rows')}
              className="min-h-[36px] rounded border px-2.5 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.accent,
                color: palette.accent,
              }}
            >
              Append rows
            </button>
            <button
              type="button"
              onClick={() => handleImportParsedRows(pasteText, 'replace', 'Replace table with pasted data')}
              className="min-h-[36px] rounded px-3 text-xs font-bold"
              style={{
                backgroundColor: palette.accent,
                color: palette.accentContrast,
              }}
            >
              Replace table
            </button>
          </div>
        </div>
      )}

      {pasteError && !pasteOpen && (
        <div
          role="alert"
          className="rounded border border-[#D9534F]/50 bg-[#D9534F]/10 px-2.5 py-1.5 text-xs font-medium text-[#B42318]"
        >
          {pasteError}
        </div>
      )}

      {tableNotice && (
        <p className="text-xs font-medium" style={{ color: palette.accent }}>
          {tableNotice}
        </p>
      )}

      {/* Editable Table (virtualised cleanly when > 60 rows so 2,000 rows scroll at 60 fps) */}
      <div
        ref={tableContainerRef}
        {...tableContextTrigger}
        onScroll={(e) => {
          if (isVirtualised) {
            setTableScrollTop(e.currentTarget.scrollTop);
          }
        }}
        className="max-h-[360px] overflow-auto rounded border"
        style={{
          backgroundColor: palette.surfaceBg,
          borderColor: palette.borderColor,
        }}
      >
        {dataTable.rows.length === 0 ? (
          <div className="p-4 text-center text-xs" style={{ color: palette.textMuted }}>
            No rows yet. Generate values from an equation, paste from a spreadsheet, or click <strong>Add row</strong>.
          </div>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead
              className="sticky top-0 z-10 border-b text-left"
              style={{
                backgroundColor: palette.surfaceAltBg,
                borderColor: palette.borderColor,
              }}
            >
              <tr>
                <th className="w-8 px-1.5 py-2 text-center font-bold" style={{ color: palette.textMuted }}>
                  #
                </th>
                <th className="px-2 py-2 font-bold">X</th>
                <th className="px-2 py-2 font-bold">Y</th>
                <th className="px-2 py-2 font-bold">Label</th>
                <th className="px-2 py-2 font-bold">Notes</th>
                <th className="px-1.5 py-2 font-bold">Type</th>
                <th className="px-1 py-2 text-right font-bold">
                  <span className="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {topSpacerPx > 0 && (
                <tr aria-hidden="true" style={{ height: `${topSpacerPx}px` }}>
                  <td colSpan={7} className="p-0" />
                </tr>
              )}
              {visibleTableRows.map((row, localIdx) => {
                const isSelected = activeSelectedRowId === row.id;
                const isUndefined = row.yNum === null || /^undefined$/i.test(row.y.trim());
                const absoluteIdx = startRowIdx + localIdx;
                return (
                  <tr
                    key={row.id}
                    data-row-id={row.id}
                    data-row-index={absoluteIdx}
                    ref={(el) => {
                      if (!isVirtualised) {
                        rowRefs.current[row.id] = el;
                      }
                    }}
                    onClick={() => selectTableRow(graphPage.id, row.id)}
                    className="cursor-pointer border-b transition-colors"
                    style={{
                      height: isVirtualised ? `${ROW_HEIGHT_PX}px` : undefined,
                      borderColor: palette.borderColor,
                      backgroundColor: isSelected ? `${palette.accent}18` : 'transparent',
                    }}
                  >
                    <td
                      className="cursor-context-menu px-1.5 py-1 text-center text-[11px] font-bold tabular-nums select-none"
                      style={{ color: palette.textMuted }}
                      title="Right-click or long-press for row actions"
                    >
                      {absoluteIdx + 1}
                    </td>
                    <td className="p-1">
                      {hideCoordinates ? (
                        <span
                          className="inline-block w-16 rounded border px-1.5 py-1 text-xs italic"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                            color: palette.textMuted,
                          }}
                        >
                          Hidden
                        </span>
                      ) : (
                        <input
                          type="text"
                          value={row.x}
                          aria-label={`Row X value`}
                          onPaste={handleSpreadsheetCellPaste}
                          onFocus={() => selectTableRow(graphPage.id, row.id)}
                          onChange={(e) => handleCellChange(row.id, 'x', e.target.value)}
                          className="w-16 rounded border px-1.5 py-1 text-xs font-bold tabular-nums"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: isSelected ? palette.accent : palette.borderColor,
                            color: palette.textPrimary,
                          }}
                        />
                      )}
                    </td>
                    <td className="p-1">
                      {hideCoordinates || hideSolutions ? (
                        <span
                          className="inline-block w-20 rounded border px-1.5 py-1 text-xs italic"
                          style={{
                            backgroundColor: palette.surfaceAltBg,
                            borderColor: palette.borderColor,
                            color: palette.textMuted,
                          }}
                        >
                          Hidden
                        </span>
                      ) : (
                        <input
                          type="text"
                          value={row.y}
                          aria-label={`Row Y value`}
                          onPaste={handleSpreadsheetCellPaste}
                          onFocus={() => selectTableRow(graphPage.id, row.id)}
                          onChange={(e) => handleCellChange(row.id, 'y', e.target.value)}
                          className="w-20 rounded border px-1.5 py-1 text-xs font-bold tabular-nums"
                          style={{
                            backgroundColor: palette.surfaceBg,
                            borderColor: isSelected ? palette.accent : palette.borderColor,
                            color: isUndefined ? '#B42318' : palette.textPrimary,
                          }}
                        />
                      )}
                    </td>
                    <td className="p-1">
                      <input
                        type="text"
                        value={row.label}
                        placeholder="—"
                        aria-label="Row label"
                        onFocus={() => selectTableRow(graphPage.id, row.id)}
                        onChange={(e) => handleCellChange(row.id, 'label', e.target.value)}
                        className="w-14 rounded border px-1.5 py-1 text-xs"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="text"
                        value={row.notes}
                        placeholder="Notes"
                        aria-label="Row notes"
                        onFocus={() => selectTableRow(graphPage.id, row.id)}
                        onChange={(e) => handleCellChange(row.id, 'notes', e.target.value)}
                        className="w-20 rounded border px-1.5 py-1 text-xs"
                        style={{
                          backgroundColor: palette.surfaceBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      />
                    </td>
                    <td className="px-1.5 py-1 whitespace-nowrap">
                      <span
                        className="inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold"
                        style={
                          row.source === 'generated-edited'
                            ? {
                                backgroundColor: '#FEF3C7',
                                borderColor: '#F59E0B',
                                color: '#92400E',
                              }
                            : row.source === 'generated'
                              ? {
                                  backgroundColor: palette.surfaceAltBg,
                                  borderColor: palette.borderColor,
                                  color: palette.textMuted,
                                }
                              : {
                                  backgroundColor: `${palette.accent}18`,
                                  borderColor: palette.accent,
                                  color: palette.accent,
                                }
                        }
                        title={
                          row.source === 'generated-edited'
                            ? 'Generated value was manually edited (marked as a manual point)'
                            : row.source === 'generated'
                              ? 'Calculated from equation'
                              : 'Manually entered'
                        }
                      >
                        {row.source === 'generated-edited'
                          ? 'Manual*'
                          : row.source === 'generated'
                            ? 'Auto'
                            : 'Manual'}
                      </span>
                    </td>
                    <td className="p-1 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteRow(row.id);
                        }}
                        aria-label="Delete row"
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[#B42318] hover:opacity-80"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {bottomSpacerPx > 0 && (
                <tr aria-hidden="true" style={{ height: `${bottomSpacerPx}px` }}>
                  <td colSpan={7} className="p-0" />
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {dataTable.rows.some((r) => r.source === 'generated-edited') && (
        <p className="text-[11px]" style={{ color: palette.textMuted }}>
          <strong>Manual*</strong> flags a generated value you edited manually; it is plotted as a circle marker on the graph.
        </p>
      )}
    </div>
  );
}
