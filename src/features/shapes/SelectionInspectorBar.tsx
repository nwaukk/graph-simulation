import {
  Anchor,
  ArrowDown,
  ArrowUp,
  Clipboard,
  Copy,
  CopyPlus,
  Group,
  Trash2,
  Type,
  Ungroup,
  X,
} from 'lucide-react';
import { clonePageObject } from '../../core/commands';
import { resolveThemePalette } from '../../core/themes';
import type { AnchorSpace, StrokeDashStyle } from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

export function SelectionInspectorBar() {
  const notebook = useAppStore((s) => s.notebook);
  const selectedObjectIds = useAppStore((s) => s.selectedObjectIds);
  const clipboardObjects = useAppStore((s) => s.clipboardObjects);
  const appearance = useAppStore((s) => s.appearance);

  const clearSelection = useAppStore((s) => s.clearSelection);
  const deletePageObjects = useAppStore((s) => s.deletePageObjects);
  const duplicateSelectedObjects = useAppStore((s) => s.duplicateSelectedObjects);
  const copySelectedObjects = useAppStore((s) => s.copySelectedObjects);
  const pasteClipboardObjects = useAppStore((s) => s.pasteClipboardObjects);
  const groupSelectedObjects = useAppStore((s) => s.groupSelectedObjects);
  const ungroupSelectedObjects = useAppStore((s) => s.ungroupSelectedObjects);
  const convertSelectedAnchorSpace = useAppStore((s) => s.convertSelectedAnchorSpace);
  const reorderSelectedObjects = useAppStore((s) => s.reorderSelectedObjects);
  const updatePageObjects = useAppStore((s) => s.updatePageObjects);
  const setEditingTextId = useAppStore((s) => s.setEditingTextId);

  const palette = resolveThemePalette(appearance);

  if (selectedObjectIds.length === 0) {
    return null;
  }

  const idSet = new Set(selectedObjectIds);
  const ownerPage = notebook.pages.find((p) => p.objects.some((o) => idSet.has(o.id)));
  if (!ownerPage) {
    return null;
  }

  const selectedObjs = ownerPage.objects.filter((o) => idSet.has(o.id));
  if (selectedObjs.length === 0) return null;

  const hasGrouped = selectedObjs.some((o) => Boolean(o.groupId));
  const anchorableObjs = selectedObjs.filter((o) => o.kind === 'shape' || o.kind === 'text');
  const firstAnchorSpace: AnchorSpace | null =
    anchorableObjs.length > 0 && (anchorableObjs[0].kind === 'shape' || anchorableObjs[0].kind === 'text')
      ? anchorableObjs[0].anchorSpace
      : null;

  const singleText =
    selectedObjs.length === 1 && selectedObjs[0].kind === 'text' ? selectedObjs[0] : null;
  const shapeObjs = selectedObjs.filter((o) => o.kind === 'shape');

  const applyDashToSelected = (dashStyle: StrokeDashStyle) => {
    if (shapeObjs.length === 0) return;
    const prev = shapeObjs.map(clonePageObject);
    const next = shapeObjs.map((s) => ({ ...clonePageObject(s), dashStyle }));
    updatePageObjects(ownerPage.id, `Change line style to ${dashStyle}`, prev, next);
  };

  return (
    <div
      role="region"
      aria-label="Selection actions"
      className="fixed bottom-3 left-1/2 z-[55] flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-wrap items-center gap-1 rounded border px-2 py-1 text-xs shadow-[0_10px_28px_rgba(15,23,42,0.22)]"
      style={{
        backgroundColor: palette.surfaceBg,
        borderColor: palette.borderColor,
        color: palette.textPrimary,
      }}
    >
      <span className="px-1.5 font-bold tabular-nums" style={{ color: palette.accent }}>
        {selectedObjs.length === 1 ? '1 object' : `${selectedObjs.length} objects`}
      </span>

      {/* Anchor toggle (Paper vs Graph) on Graph Page */}
      {ownerPage.kind === 'graph' && anchorableObjs.length > 0 && (
        <div
          className="flex items-center gap-1 border-l pl-1.5"
          style={{ borderColor: palette.borderColor }}
        >
          <Anchor className="h-3.5 w-3.5 shrink-0" style={{ color: palette.textMuted }} aria-hidden="true" />
          {(['paper', 'graph'] as AnchorSpace[]).map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => convertSelectedAnchorSpace(sp, ownerPage.id)}
              title={
                sp === 'graph'
                  ? 'Anchor to Graph: moves with axes & scales'
                  : 'Anchor to Paper: stays fixed in millimetres'
              }
              className="min-h-[34px] rounded border px-2 text-[11px] font-bold capitalize"
              style={
                firstAnchorSpace === sp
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
              {sp}
            </button>
          ))}
        </div>
      )}

      {/* Stroke dash style quick edit for shapes */}
      {shapeObjs.length > 0 && (
        <div
          className="flex items-center gap-1 border-l pl-1.5"
          style={{ borderColor: palette.borderColor }}
        >
          {(['solid', 'dashed', 'dotted'] as StrokeDashStyle[]).map((d) => {
            const active = shapeObjs[0].kind === 'shape' && shapeObjs[0].dashStyle === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => applyDashToSelected(d)}
                className="min-h-[34px] rounded border px-1.5 text-[11px] font-bold capitalize"
                style={
                  active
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
                {d}
              </button>
            );
          })}
        </div>
      )}

      {/* Edit text button when 1 text box is selected */}
      {singleText && (
        <button
          type="button"
          onClick={() => setEditingTextId(singleText.id)}
          className="inline-flex min-h-[34px] items-center gap-1 rounded border px-2 text-[11px] font-bold"
          style={{
            backgroundColor: palette.surfaceAltBg,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          <Type className="h-3.5 w-3.5" aria-hidden="true" />
          Edit text
        </button>
      )}

      <div
        className="flex items-center gap-1 border-l pl-1.5"
        style={{ borderColor: palette.borderColor }}
      >
        <button
          type="button"
          onClick={() => duplicateSelectedObjects(ownerPage.id)}
          title="Duplicate (Ctrl+D)"
          aria-label="Duplicate selection"
          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded border px-2 text-[11px] font-bold hover:opacity-85"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => copySelectedObjects()}
          title="Copy (Ctrl+C)"
          aria-label="Copy selection"
          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded border px-2 text-[11px] font-bold hover:opacity-85"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {clipboardObjects.length > 0 && (
          <button
            type="button"
            onClick={() => pasteClipboardObjects()}
            title="Paste (Ctrl+V)"
            aria-label="Paste"
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded border px-2 text-[11px] font-bold hover:opacity-85"
            style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
          >
            <Clipboard className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {selectedObjs.length >= 2 && (
          <button
            type="button"
            onClick={() => groupSelectedObjects(ownerPage.id)}
            title="Group (Ctrl+G)"
            aria-label="Group selection"
            className="inline-flex min-h-[34px] items-center gap-1 rounded border px-2 text-[11px] font-bold hover:opacity-85"
            style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
          >
            <Group className="h-3.5 w-3.5" aria-hidden="true" />
            Group
          </button>
        )}

        {hasGrouped && (
          <button
            type="button"
            onClick={() => ungroupSelectedObjects(ownerPage.id)}
            title="Ungroup (Ctrl+Shift+G)"
            aria-label="Ungroup selection"
            className="inline-flex min-h-[34px] items-center gap-1 rounded border px-2 text-[11px] font-bold hover:opacity-85"
            style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
          >
            <Ungroup className="h-3.5 w-3.5" aria-hidden="true" />
            Ungroup
          </button>
        )}

        <button
          type="button"
          onClick={() => reorderSelectedObjects('forward', ownerPage.id)}
          title="Bring forward"
          aria-label="Bring forward"
          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded border hover:opacity-85"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => reorderSelectedObjects('backward', ownerPage.id)}
          title="Send backward"
          aria-label="Send backward"
          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded border hover:opacity-85"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() =>
            deletePageObjects(
              ownerPage.id,
              'Delete selection',
              selectedObjs.map((o) => o.id),
            )
          }
          title="Delete (Backspace / Delete)"
          aria-label="Delete selection"
          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded border text-[#B42318] hover:opacity-85"
          style={{ backgroundColor: palette.surfaceAltBg, borderColor: palette.borderColor }}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={clearSelection}
          title="Clear selection"
          aria-label="Clear selection"
          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded hover:opacity-80"
          style={{ color: palette.textMuted }}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
