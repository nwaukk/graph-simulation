import { computeVisibleGraphRange, formatCleanNumber } from './scalesAndAxes';
import type {
  DataTableRow,
  DataTableState,
  GraphPageConfig,
  PlottedPointObject,
} from './types';

export const MAX_TABLE_GENERATED_ROWS = 2000;

export function parseTableNumberCell(raw: string): number | null {
  const t = raw.trim();
  if (!t || /^undefined$/i.test(t) || /^nan$/i.test(t) || t === '—' || t === '-') {
    return null;
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function formatTableCellNumber(val: number | null): string {
  if (val === null || !Number.isFinite(val)) {
    return 'undefined';
  }
  const cleaned = Math.abs(val) < 1e-12 ? 0 : val;
  return formatCleanNumber(Number(cleaned.toFixed(6)));
}

export type GenerateTableResult =
  | { ok: true; rows: DataTableRow[] }
  | { ok: false; error: string };

export function generateTableRowsFromEquation(
  startStr: string,
  endStr: string,
  stepStr: string,
  evaluateY: (x: number) => number | null,
  equationId?: string,
  idPrefix = 'row',
): GenerateTableResult {
  const start = parseTableNumberCell(startStr);
  const end = parseTableNumberCell(endStr);
  const step = parseTableNumberCell(stepStr);

  if (start === null) {
    return { ok: false, error: 'Enter a valid numeric Start X value (for example -5).' };
  }
  if (end === null) {
    return { ok: false, error: 'Enter a valid numeric End X value (for example 5).' };
  }
  if (step === null) {
    return { ok: false, error: 'Enter a valid numeric Step value (for example 1).' };
  }
  if (Math.abs(step) < 1e-12) {
    return {
      ok: false,
      error: 'Step cannot be 0. Enter a non-zero step (for example 1 or 0.5).',
    };
  }
  if (end > start && step < 0) {
    return {
      ok: false,
      error: 'Step must be positive when End X is greater than Start X.',
    };
  }
  if (end < start && step > 0) {
    return {
      ok: false,
      error: 'Step must be negative when End X is less than Start X.',
    };
  }

  const span = Math.abs(end - start);
  const absStep = Math.abs(step);
  const estimatedCount = Math.floor(span / absStep + 1e-9) + 1;

  if (estimatedCount > MAX_TABLE_GENERATED_ROWS) {
    return {
      ok: false,
      error: `This range and step would generate ${estimatedCount.toLocaleString('en-GB')} rows, which exceeds the ${MAX_TABLE_GENERATED_ROWS.toLocaleString('en-GB')}-row limit. Use a larger step or narrower range.`,
    };
  }

  const rows: DataTableRow[] = [];
  const dir = step > 0 ? 1 : -1;
  const nowToken = Date.now().toString(36);

  for (let i = 0; i < estimatedCount; i++) {
    const rawX = start + i * step;
    if (dir > 0 && rawX > end + absStep * 1e-7) break;
    if (dir < 0 && rawX < end - absStep * 1e-7) break;

    const xVal = Math.abs(rawX) < 1e-12 ? 0 : Number(rawX.toFixed(9));
    const yRaw = evaluateY(xVal);
    const yVal = yRaw !== null && Number.isFinite(yRaw) ? yRaw : null;

    rows.push({
      id: `${idPrefix}-${nowToken}-${i}`,
      x: formatTableCellNumber(xVal),
      y: formatTableCellNumber(yVal),
      xNum: xVal,
      yNum: yVal,
      label: '',
      notes: '',
      source: 'generated',
      equationId,
    });
  }

  return { ok: true, rows };
}

function splitCsvLine(line: string, delimiter: ',' | '\t'): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map((c) => c.trim());
  }
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseSpreadsheetOrCsvText(text: string): {
  rows: DataTableRow[];
  skippedRows: number;
  error?: string;
} {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      rows: [],
      skippedRows: 0,
      error: 'No rows found. Paste columns of X and Y values (or X, Y, Label, Notes).',
    };
  }

  if (lines.length > MAX_TABLE_GENERATED_ROWS) {
    return {
      rows: [],
      skippedRows: 0,
      error: `Import contains ${lines.length} rows, exceeding the ${MAX_TABLE_GENERATED_ROWS.toLocaleString('en-GB')}-row limit.`,
    };
  }

  const delimiter: ',' | '\t' = lines[0].includes('\t') ? '\t' : ',';
  const rows: DataTableRow[] = [];
  let skippedRows = 0;
  const nowToken = Date.now().toString(36);

  lines.forEach((line, idx) => {
    const cols = splitCsvLine(line, delimiter);
    const xRaw = cols[0] ?? '';
    const yRaw = cols[1] ?? '';

    const xNum = parseTableNumberCell(xRaw);
    const yIsUndefined = /^undefined$/i.test(yRaw.trim());
    const yNum = parseTableNumberCell(yRaw);

    // Skip likely header row (first row with non-numeric X & Y text)
    if (idx === 0 && xNum === null && yNum === null && !yIsUndefined) {
      skippedRows++;
      return;
    }

    if (xNum === null && yNum === null && !yIsUndefined) {
      skippedRows++;
      return;
    }

    rows.push({
      id: `imp-${nowToken}-${idx}`,
      x: xNum !== null ? formatTableCellNumber(xNum) : xRaw,
      y: yIsUndefined ? 'undefined' : yNum !== null ? formatTableCellNumber(yNum) : yRaw || 'undefined',
      xNum,
      yNum,
      label: cols[2] ?? '',
      notes: cols[3] ?? '',
      source: 'manual',
    });
  });

  if (rows.length === 0) {
    return {
      rows: [],
      skippedRows,
      error: 'Could not find numeric X and Y columns. Format each line as "X, Y" or paste two spreadsheet columns.',
    };
  }

  return { rows, skippedRows };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportTableToCsv(rows: ReadonlyArray<DataTableRow>): string {
  const header = ['X', 'Y', 'Label', 'Notes', 'Source'].join(',');
  const body = rows.map((r) =>
    [
      escapeCsvCell(r.x),
      escapeCsvCell(r.y),
      escapeCsvCell(r.label),
      escapeCsvCell(r.notes),
      escapeCsvCell(
        r.source === 'generated-edited'
          ? 'Manual (edited)'
          : r.source === 'generated'
            ? 'Generated'
            : 'Manual',
      ),
    ].join(','),
  );
  return [header, ...body].join('\n');
}

export function buildSyncedTablePlottedPoints(
  rows: ReadonlyArray<DataTableRow>,
  existingPoints: ReadonlyArray<PlottedPointObject>,
  tableColor: string,
  baseZIndex: number,
): PlottedPointObject[] {
  const existingByRowId = new Map<string, PlottedPointObject>();
  for (const pt of existingPoints) {
    if (pt.tableRowId) {
      existingByRowId.set(pt.tableRowId, pt);
    }
  }

  const out: PlottedPointObject[] = [];
  let idx = 0;
  for (const row of rows) {
    if (row.xNum === null || row.yNum === null) continue;
    const prev = existingByRowId.get(row.id);
    out.push({
      id: prev?.id ?? `pt-tbl-${row.id}`,
      kind: 'point',
      zIndex: prev?.zIndex ?? baseZIndex + idx,
      createdAt: prev?.createdAt ?? new Date().toISOString(),
      x: row.xNum,
      y: row.yNum,
      label: row.label,
      color: prev?.color ?? tableColor,
      marker:
        row.source === 'generated-edited'
          ? 'circle'
          : (prev?.marker ?? 'cross'),
      showCoordinates: prev?.showCoordinates ?? false,
      tableRowId: row.id,
    });
    idx++;
  }
  return out;
}

export interface OutOfBoundsSummary {
  outOfBoundsCount: number;
  totalFiniteCount: number;
  suggestedRange: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
  } | null;
}

export function checkPointsOutsidePage(
  config: GraphPageConfig,
  plottedPoints: ReadonlyArray<PlottedPointObject>,
  tableState?: DataTableState,
): OutOfBoundsSummary {
  const visible = computeVisibleGraphRange(config);
  const eps = 1e-6;
  const coords: Array<{ x: number; y: number }> = [];
  const seenRowIds = new Set<string>();

  for (const pt of plottedPoints) {
    if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
      coords.push({ x: pt.x, y: pt.y });
      if (pt.tableRowId) seenRowIds.add(pt.tableRowId);
    }
  }

  if (tableState) {
    for (const row of tableState.rows) {
      if (!seenRowIds.has(row.id) && row.xNum !== null && row.yNum !== null) {
        coords.push({ x: row.xNum, y: row.yNum });
      }
    }
  }

  if (coords.length === 0) {
    return { outOfBoundsCount: 0, totalFiniteCount: 0, suggestedRange: null };
  }

  let outCount = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const c of coords) {
    if (
      c.x < visible.xMin - eps ||
      c.x > visible.xMax + eps ||
      c.y < visible.yMin - eps ||
      c.y > visible.yMax + eps
    ) {
      outCount++;
    }
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }

  if (minX === maxX) {
    minX -= 1;
    maxX += 1;
  }
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }

  return {
    outOfBoundsCount: outCount,
    totalFiniteCount: coords.length,
    suggestedRange: { xMin: minX, xMax: maxX, yMin: minY, yMax: maxY },
  };
}
