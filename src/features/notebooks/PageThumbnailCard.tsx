import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Trash2 } from 'lucide-react';
import { exportPageToSvgString } from '../../core/pageExport';
import type { ThemePalette } from '../../core/themes';
import { A4_HEIGHT_MM, A4_WIDTH_MM, type BookletPage } from '../../core/types';
import { useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import { useAppStore } from '../../state/useAppStore';

interface PageThumbnailCardProps {
  page: BookletPage;
  index: number;
  totalPages: number;
  isActiveGraph: boolean;
  isActiveRuled: boolean;
  palette: ThemePalette;
  onOpen: () => void;
  onDuplicate: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}

export function PageThumbnailCard({
  page,
  index,
  totalPages,
  isActiveGraph,
  isActiveRuled,
  palette,
  onOpen,
  onDuplicate,
  onMoveUp,
  onMoveDown,
  onDelete,
}: PageThumbnailCardProps) {
  const openContextMenu = useAppStore((s) => s.openContextMenu);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    const svg = exportPageToSvgString(page, { palette, includeScaleHeader: false });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [page, palette]);

  useEffect(() => {
    setConfirmDelete(false);
  }, [page.id, totalPages]);

  const widthMm = page.config.pageWidthMm ?? A4_WIDTH_MM;
  const heightMm = page.config.pageHeightMm ?? A4_HEIGHT_MM;
  const isActive = isActiveGraph || isActiveRuled;

  const eqCount =
    page.kind === 'graph' ? page.objects.filter((o) => o.kind === 'equation').length : 0;
  const ptCount =
    page.kind === 'graph' ? page.objects.filter((o) => o.kind === 'point').length : 0;
  const shapeTextCount = page.objects.filter(
    (o) => o.kind === 'shape' || o.kind === 'text',
  ).length;
  const strokeCount = page.objects.filter((o) => o.kind === 'stroke').length;

  const pageTitle =
    page.kind === 'graph'
      ? page.config.customTitle?.trim() || `Page ${index + 1} (Graph)`
      : page.config.title?.trim() || `Page ${index + 1} (Ruled)`;

  const cardContextTrigger = useContextMenuTrigger({
    onOpen: ({ clientX, clientY }) => {
      openContextMenu(
        {
          area: 'page-thumbnail',
          pageId: page.id,
          pageIndex: index,
          pageCount: totalPages,
          pageKind: page.kind,
          pageTitle,
        },
        clientX,
        clientY,
      );
    },
  });

  return (
    <div
      {...cardContextTrigger}
      className="flex flex-col rounded border p-2.5 transition-colors"
      style={{
        backgroundColor: isActive ? palette.surfaceAltBg : palette.surfaceBg,
        borderColor: isActive ? palette.accent : palette.borderColor,
        borderWidth: isActive ? 2 : 1,
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <span className="tabular-nums">Page {index + 1}</span>
            <span style={{ color: palette.textMuted }}>·</span>
            <span>{page.kind === 'graph' ? 'Graph' : 'Ruled'}</span>
            {isActive && (
              <span
                className="border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                style={{
                  borderColor: palette.accent,
                  color: palette.accent,
                }}
              >
                Active
              </span>
            )}
          </div>
          <p className="truncate text-[11px] tabular-nums" style={{ color: palette.textMuted }}>
            {Math.round(widthMm)} × {Math.round(heightMm)} mm
            {page.kind === 'graph' && page.config.customTitle
              ? ` · ${page.config.customTitle}`
              : page.kind === 'ruled' && page.config.title
                ? ` · ${page.config.title}`
                : ''}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpen}
        title={`Open page ${index + 1} in workspace`}
        className="group relative flex h-36 w-full items-center justify-center overflow-hidden rounded border p-2"
        style={{
          backgroundColor: palette.deskBg,
          borderColor: palette.borderColor,
        }}
      >
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={`Preview of page ${index + 1} (${page.kind})`}
            className="max-h-full max-w-full border object-contain shadow-xs transition-transform group-hover:scale-[1.02]"
            style={{ borderColor: palette.borderColor }}
          />
        ) : null}
      </button>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px]" style={{ color: palette.textMuted }}>
        <span className="tabular-nums">
          {page.kind === 'graph'
            ? `${eqCount} eq · ${ptCount} pt · ${shapeTextCount + strokeCount} marks`
            : `${shapeTextCount + strokeCount} marks`}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded px-2 text-xs font-bold whitespace-nowrap"
          style={
            isActive
              ? { backgroundColor: palette.accent, color: palette.accentContrast }
              : {
                  backgroundColor: palette.surfaceAltBg,
                  border: `1px solid ${palette.borderColor}`,
                  color: palette.textPrimary,
                }
          }
        >
          {isActive ? 'Open' : 'Switch to'}
        </button>

        <button
          type="button"
          onClick={onDuplicate}
          title="Duplicate page"
          aria-label={`Duplicate page ${index + 1}`}
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border hover:opacity-80"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onMoveUp}
          disabled={index === 0}
          title="Move page earlier"
          aria-label={`Move page ${index + 1} up`}
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border hover:opacity-80 disabled:opacity-35"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onMoveDown}
          disabled={index >= totalPages - 1}
          title="Move page later"
          aria-label={`Move page ${index + 1} down`}
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border hover:opacity-80 disabled:opacity-35"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {totalPages > 1 && !confirmDelete && (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            title="Delete page"
            aria-label={`Delete page ${index + 1}`}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border hover:opacity-80"
            style={{
              backgroundColor: palette.surfaceAltBg,
              borderColor: palette.borderColor,
              color: '#B42318',
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {confirmDelete && totalPages > 1 && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded border border-[#D9534F]/50 bg-[#D9534F]/10 p-1.5 text-xs">
          <span className="font-bold text-[#B42318]">Delete page {index + 1}?</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                onDelete();
              }}
              className="min-h-[32px] rounded bg-[#B42318] px-2 text-xs font-bold text-white"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[32px] rounded border px-2 text-xs font-bold"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
