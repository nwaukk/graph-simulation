import {
  graphToMm,
  gridMmToPageMm,
  mmToGraph,
  pageMmToGridMm,
} from './coordinates';
import { parseEquation, sampleEquationSegments } from './equations';
import { hitTestObjectMm, type MmPoint } from './geometry';
import { computeVisibleGraphRange } from './scalesAndAxes';
import type {
  BookletPage,
  EquationLineStyle,
  EquationObject,
  GraphPage,
  PageObject,
  PdfRotationDeg,
  PlottedPointObject,
} from './types';

export type ContextMenuAreaId =
  | 'graph-empty'
  | 'plotted-point'
  | 'graph-curve'
  | 'drawn-object'
  | 'ruled-empty'
  | 'data-table'
  | 'reference'
  | 'page-thumbnail'
  | 'panel-header'
  | 'tool-dock';

export type ContextMenuTarget =
  | {
      area: 'graph-empty';
      pageId: string;
      pageMm: MmPoint;
      graphPt: { x: number; y: number };
    }
  | {
      area: 'plotted-point';
      pageId: string;
      pointId: string;
      pageMm: MmPoint;
    }
  | {
      area: 'graph-curve';
      pageId: string;
      equationId: string;
      graphX: number;
      graphY: number;
      pageMm: MmPoint;
    }
  | {
      area: 'drawn-object';
      pageId: string;
      pageKind: 'graph' | 'ruled';
      objectIds: string[];
      pageMm: MmPoint;
    }
  | {
      area: 'ruled-empty';
      pageId: string;
      pageMm: MmPoint;
    }
  | {
      area: 'data-table';
      pageId: string;
      rowId: string;
      rowIndex: number;
    }
  | {
      area: 'reference';
      pageNumber: number;
      pdfPoint: { x: number; y: number };
      selectedText: string;
      originRotDeg?: PdfRotationDeg;
    }
  | {
      area: 'page-thumbnail';
      pageId: string;
      pageIndex: number;
      pageCount: number;
      pageKind: 'graph' | 'ruled';
      pageTitle: string;
    }
  | {
      area: 'panel-header';
      panelId: 'graph' | 'writing' | 'reference' | 'equations' | 'teaching' | 'solver';
      panelTitle: string;
    }
  | {
      area: 'tool-dock';
    };

export type ContextMenuIconName =
  | 'cut'
  | 'copy'
  | 'paste'
  | 'duplicate'
  | 'group'
  | 'ungroup'
  | 'front'
  | 'back'
  | 'lock'
  | 'unlock'
  | 'palette'
  | 'anchor'
  | 'point'
  | 'origin'
  | 'text'
  | 'select-all'
  | 'fit'
  | 'sliders'
  | 'edit'
  | 'tag'
  | 'table'
  | 'projection'
  | 'features'
  | 'tangent'
  | 'normal'
  | 'hide'
  | 'spacing'
  | 'add-page'
  | 'clear-page'
  | 'row-above'
  | 'row-below'
  | 'clear-cells'
  | 'highlighter'
  | 'comment'
  | 'sticky-note'
  | 'rotate'
  | 'fit-width'
  | 'rename'
  | 'move-up'
  | 'move-down'
  | 'maximise'
  | 'dock-left'
  | 'dock-right'
  | 'dock-top'
  | 'dock-bottom'
  | 'float'
  | 'reset'
  | 'panels'
  | 'trash';

export type QuickToolStripId =
  | 'select'
  | 'hand'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'text'
  | 'undo'
  | 'redo'
  | 'zoom-in'
  | 'zoom-out'
  | 'fit'
  | 'fit-width';

export interface QuickToolStripItem {
  id: QuickToolStripId;
  label: string;
  shortcut?: string;
}

export const QUICK_TOOLS_STRIP: ReadonlyArray<QuickToolStripItem> = [
  { id: 'select', label: 'Select', shortcut: 'V' },
  { id: 'hand', label: 'Hand', shortcut: 'Space' },
  { id: 'pen', label: 'Pen', shortcut: 'P' },
  { id: 'highlighter', label: 'Highlighter', shortcut: 'H' },
  { id: 'eraser', label: 'Eraser', shortcut: 'E' },
  { id: 'text', label: 'Text' },
  { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z' },
  { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Y' },
  { id: 'zoom-in', label: 'Zoom in', shortcut: '+' },
  { id: 'zoom-out', label: 'Zoom out', shortcut: '−' },
  { id: 'fit', label: 'Fit', shortcut: '0' },
  { id: 'fit-width', label: 'Fit width', shortcut: 'Alt+W' },
];

export type ContextMenuSection = 'clipboard' | 'area' | 'destructive';

export type ContextMenuItem =
  | {
      kind: 'action';
      section: ContextMenuSection;
      id: string;
      label: string;
      icon: ContextMenuIconName;
      shortcut?: string;
      disabled?: boolean;
      active?: boolean;
      destructive?: boolean;
    }
  | {
      kind: 'color-width';
      section: 'area';
      id: 'object-style';
      label: string;
      color: string;
      thicknessMm: number;
      canEditColor: boolean;
      canEditThickness: boolean;
    }
  | {
      kind: 'curve-style';
      section: 'area';
      id: 'curve-style';
      label: string;
      color: string;
      lineStyle: EquationLineStyle;
      isInequality: boolean;
    }
  | {
      kind: 'line-spacing';
      section: 'area';
      id: 'line-spacing';
      label: string;
      spacingMm: number;
    };

export interface ContextMenuBuildContext {
  page?: BookletPage;
  hasObjectClipboard: boolean;
  hasTableClipboard: boolean;
  hideCoordinates: boolean;
  hideSolutions: boolean;
  analysisVisibleForEquationId: string | null;
  pointHasProjection?: boolean;
  dataTableRowHasContent?: boolean;
  referenceCanRotate?: boolean;
  dockPosition?: 'left' | 'right' | 'top' | 'bottom' | 'floating';
  panelIsMaximised?: boolean;
  panelCanHide?: boolean;
}

export function isSelectableCanvasObject(obj: PageObject): boolean {
  return (
    obj.kind === 'stroke' ||
    obj.kind === 'shape' ||
    obj.kind === 'text' ||
    obj.kind === 'image' ||
    obj.kind === 'point'
  );
}

export function hitTestEquationCurveMm(
  page: GraphPage,
  clickPageMm: MmPoint,
  toleranceMm = 3.5,
): {
  equation: EquationObject;
  graphX: number;
  graphY: number;
  distanceMm: number;
} | null {
  const { config } = page;
  const coordSpace = {
    originXmm: config.originMm.x,
    originYmm: config.originMm.y,
    scaleX: config.scaleX,
    scaleY: config.scaleY,
  };
  const visible = computeVisibleGraphRange(config);
  const equations = page.objects.filter(
    (o): o is EquationObject => o.kind === 'equation' && o.visible,
  );

  let best: {
    equation: EquationObject;
    graphX: number;
    graphY: number;
    distanceMm: number;
  } | null = null;

  for (let i = equations.length - 1; i >= 0; i--) {
    const eq = equations[i];
    const parsed = parseEquation(eq.expression, eq.angleUnit);
    if (!parsed.ok) continue;

    const segs = sampleEquationSegments(
      parsed,
      visible.xMin,
      visible.xMax,
      visible.yMin,
      visible.yMax,
      260,
    );

    for (const seg of segs) {
      for (let j = 0; j < seg.length - 1; j++) {
        const gA = seg[j];
        const gB = seg[j + 1];
        const aMm = gridMmToPageMm(graphToMm(gA, coordSpace), config.gridOffsetXmm, config.gridOffsetYmm);
        const bMm = gridMmToPageMm(graphToMm(gB, coordSpace), config.gridOffsetXmm, config.gridOffsetYmm);

        const dx = bMm.xMm - aMm.xMm;
        const dy = bMm.yMm - aMm.yMm;
        const lenSq = dx * dx + dy * dy;
        const t =
          lenSq > 1e-12
            ? Math.max(
                0,
                Math.min(
                  1,
                  ((clickPageMm.xMm - aMm.xMm) * dx + (clickPageMm.yMm - aMm.yMm) * dy) / lenSq,
                ),
              )
            : 0;
        const projX = aMm.xMm + t * dx;
        const projY = aMm.yMm + t * dy;
        const dist = Math.hypot(clickPageMm.xMm - projX, clickPageMm.yMm - projY);

        if (dist <= toleranceMm && (!best || dist < best.distanceMm)) {
          best = {
            equation: eq,
            graphX: Number((gA.x + t * (gB.x - gA.x)).toFixed(3)),
            graphY: Number((gA.y + t * (gB.y - gA.y)).toFixed(3)),
            distanceMm: dist,
          };
        }
      }
    }
  }

  return best;
}

/**
 * Pure hit-test resolver for right-clicking / long-pressing on a graph or ruled page.
 * Enforces:
 * - Right-clicking an unselected object selects it (or its group).
 * - Right-clicking inside an existing multi-selection preserves the whole selection.
 * - Priority: existing selection box hit > plotted point > topmost drawn object > equation curve > empty space.
 */
export function resolvePageContextTarget(params: {
  page: BookletPage;
  pageMm: MmPoint;
  selectedObjectIds: ReadonlyArray<string>;
  toleranceMm?: number;
}): { target: ContextMenuTarget; nextSelectedObjectIds?: string[]; nextSelectedPointId?: string | null } {
  const { page, pageMm, selectedObjectIds, toleranceMm = 3.5 } = params;
  const graphConfig = page.kind === 'graph' ? page.config : undefined;
  const sortedTopDown = page.objects
    .filter(isSelectableCanvasObject)
    .slice()
    .sort((a, b) => b.zIndex - a.zIndex);

  const selectedSet = new Set(selectedObjectIds);

  // 1. Plotted point directly under pointer
  const hitPoint = sortedTopDown.find(
    (obj): obj is PlottedPointObject =>
      obj.kind === 'point' && hitTestObjectMm(obj, pageMm, toleranceMm, graphConfig),
  );
  if (hitPoint && page.kind === 'graph') {
    if (selectedSet.has(hitPoint.id) && selectedObjectIds.length > 1) {
      return {
        target: {
          area: 'drawn-object',
          pageId: page.id,
          pageKind: 'graph',
          objectIds: [...selectedObjectIds],
          pageMm,
        },
      };
    }
    return {
      target: {
        area: 'plotted-point',
        pageId: page.id,
        pointId: hitPoint.id,
        pageMm,
      },
      nextSelectedObjectIds: [hitPoint.id],
      nextSelectedPointId: hitPoint.id,
    };
  }

  // 2. Drawn object under pointer (keep selection if already inside selection)
  const hitDrawn = sortedTopDown.find(
    (obj) => obj.kind !== 'point' && hitTestObjectMm(obj, pageMm, toleranceMm, graphConfig),
  );
  if (hitDrawn) {
    const keepWhole = selectedSet.has(hitDrawn.id) && selectedObjectIds.length > 0;
    const nextIds = keepWhole
      ? [...selectedObjectIds]
      : hitDrawn.groupId
        ? page.objects.filter((o) => o.groupId === hitDrawn.groupId).map((o) => o.id)
        : [hitDrawn.id];
    return {
      target: {
        area: 'drawn-object',
        pageId: page.id,
        pageKind: page.kind,
        objectIds: nextIds,
        pageMm,
      },
      nextSelectedObjectIds: keepWhole ? undefined : nextIds,
      nextSelectedPointId: keepWhole ? undefined : null,
    };
  }

  // 3. Equation curve on Graph page
  if (page.kind === 'graph') {
    const hitCurve = hitTestEquationCurveMm(page, pageMm, toleranceMm);
    if (hitCurve) {
      return {
        target: {
          area: 'graph-curve',
          pageId: page.id,
          equationId: hitCurve.equation.id,
          graphX: hitCurve.graphX,
          graphY: hitCurve.graphY,
          pageMm,
        },
        nextSelectedObjectIds: [],
        nextSelectedPointId: null,
      };
    }

    const gridMm = pageMmToGridMm(
      pageMm,
      page.config.gridOffsetXmm,
      page.config.gridOffsetYmm,
    );
    const graphPt = mmToGraph(gridMm, {
      originXmm: page.config.originMm.x,
      originYmm: page.config.originMm.y,
      scaleX: page.config.scaleX,
      scaleY: page.config.scaleY,
    });
    return {
      target: {
        area: 'graph-empty',
        pageId: page.id,
        pageMm,
        graphPt: {
          x: Number(graphPt.x.toFixed(3)),
          y: Number(graphPt.y.toFixed(3)),
        },
      },
      nextSelectedObjectIds: [],
      nextSelectedPointId: null,
    };
  }

  // 4. Empty space on Ruled page
  return {
    target: {
      area: 'ruled-empty',
      pageId: page.id,
      pageMm,
    },
    nextSelectedObjectIds: [],
    nextSelectedPointId: null,
  };
}

export function buildContextMenuItems(
  target: ContextMenuTarget,
  ctx: ContextMenuBuildContext,
): ContextMenuItem[] {
  const { page } = ctx;
  const selectableCount = page ? page.objects.filter(isSelectableCanvasObject).length : 0;

  switch (target.area) {
    case 'graph-empty': {
      return [
        {
          kind: 'action',
          section: 'clipboard',
          id: 'paste-here',
          label: 'Paste here',
          icon: 'paste',
          shortcut: 'Ctrl+V',
          disabled: !ctx.hasObjectClipboard,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'plot-point-here',
          label: 'Plot point here',
          icon: 'point',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'move-origin-here',
          label: 'Move origin here',
          icon: 'origin',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'add-text',
          label: 'Add text',
          icon: 'text',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'select-all',
          label: 'Select all',
          icon: 'select-all',
          shortcut: 'Ctrl+A',
          disabled: selectableCount === 0,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'fit-page',
          label: 'Fit page',
          icon: 'fit',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'scale-grid-settings',
          label: 'Scale and grid settings',
          icon: 'sliders',
        },
      ];
    }

    case 'plotted-point': {
      return [
        {
          kind: 'action',
          section: 'clipboard',
          id: 'copy-coordinates',
          label: 'Copy coordinates',
          icon: 'copy',
          shortcut: 'Ctrl+C',
          disabled: ctx.hideCoordinates,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'edit-coordinates',
          label: 'Edit coordinates',
          icon: 'edit',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'edit-point-label',
          label: 'Label',
          icon: 'tag',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'show-in-table',
          label: 'Show in table',
          icon: 'table',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'toggle-projection-lines',
          label: 'Projection lines to axes',
          icon: 'projection',
          active: Boolean(ctx.pointHasProjection),
        },
        {
          kind: 'action',
          section: 'destructive',
          id: 'delete-point',
          label: 'Delete',
          icon: 'trash',
          shortcut: 'Del',
          destructive: true,
        },
      ];
    }

    case 'graph-curve': {
      const eq =
        page?.kind === 'graph'
          ? page.objects.find(
              (o): o is EquationObject => o.kind === 'equation' && o.id === target.equationId,
            )
          : undefined;
      const parsed = eq ? parseEquation(eq.expression, eq.angleUnit) : null;
      const isInequality = Boolean(parsed?.ok && parsed.kind === 'inequality');
      const showingFeatures = ctx.analysisVisibleForEquationId === target.equationId;

      return [
        {
          kind: 'action',
          section: 'clipboard',
          id: 'copy-equation',
          label: 'Copy equation',
          icon: 'copy',
          shortcut: 'Ctrl+C',
          disabled: ctx.hideSolutions,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'edit-equation',
          label: 'Edit equation',
          icon: 'edit',
        },
        {
          kind: 'curve-style',
          section: 'area',
          id: 'curve-style',
          label: 'Colour and line style',
          color: eq?.color ?? '#0072B2',
          lineStyle: eq?.lineStyle ?? 'solid',
          isInequality,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'toggle-curve-features',
          label: showingFeatures
            ? 'Hide intercepts, roots and turning points'
            : 'Show intercepts, roots and turning points',
          icon: 'features',
          active: showingFeatures && !ctx.hideSolutions,
          disabled: ctx.hideSolutions,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'tangent-here',
          label: 'Tangent here',
          icon: 'tangent',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'normal-here',
          label: 'Normal here',
          icon: 'normal',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'hide-curve',
          label: 'Hide',
          icon: 'hide',
        },
        {
          kind: 'action',
          section: 'destructive',
          id: 'delete-curve',
          label: 'Delete',
          icon: 'trash',
          shortcut: 'Del',
          destructive: true,
        },
      ];
    }

    case 'drawn-object': {
      const idSet = new Set(target.objectIds);
      const selected = page ? page.objects.filter((o) => idSet.has(o.id)) : [];
      const allLocked = selected.length > 0 && selected.every((o) => Boolean(o.locked));
      const groupIds = new Set(selected.map((o) => o.groupId).filter(Boolean));
      const isGrouped = groupIds.size === 1 && selected.every((o) => Boolean(o.groupId));

      let color = '#1F5FBF';
      let thicknessMm = 0.65;
      let canEditColor = false;
      let canEditThickness = false;
      for (const obj of selected) {
        if (obj.kind === 'stroke') {
          color = obj.color;
          thicknessMm = obj.widthMm;
          canEditColor = true;
          canEditThickness = true;
          break;
        }
        if (obj.kind === 'shape') {
          color = obj.strokeColor;
          thicknessMm = obj.strokeWidthMm;
          canEditColor = true;
          canEditThickness = true;
          break;
        }
        if (obj.kind === 'text') {
          color = obj.color;
          canEditColor = true;
          break;
        }
        if (obj.kind === 'point') {
          color = obj.color;
          canEditColor = true;
          break;
        }
      }

      const anchorTargets = selected.filter(
        (o) => o.kind === 'shape' || o.kind === 'text' || o.kind === 'image',
      );
      const hasGraphAnchor = anchorTargets.some((o) => o.anchorSpace === 'graph');

      const items: ContextMenuItem[] = [
        {
          kind: 'action',
          section: 'clipboard',
          id: 'cut-selection',
          label: 'Cut',
          icon: 'cut',
          shortcut: 'Ctrl+X',
          disabled: selected.length === 0 || allLocked,
        },
        {
          kind: 'action',
          section: 'clipboard',
          id: 'copy-selection',
          label: 'Copy',
          icon: 'copy',
          shortcut: 'Ctrl+C',
          disabled: selected.length === 0,
        },
        {
          kind: 'action',
          section: 'clipboard',
          id: 'paste-here',
          label: 'Paste',
          icon: 'paste',
          shortcut: 'Ctrl+V',
          disabled: !ctx.hasObjectClipboard,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'duplicate-selection',
          label: 'Duplicate',
          icon: 'duplicate',
          shortcut: 'Ctrl+D',
          disabled: selected.length === 0,
        },
        {
          kind: 'action',
          section: 'area',
          id: isGrouped ? 'ungroup-selection' : 'group-selection',
          label: isGrouped ? 'Ungroup' : 'Group',
          icon: isGrouped ? 'ungroup' : 'group',
          disabled: isGrouped ? false : selected.length < 2,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'bring-to-front',
          label: 'Bring to front',
          icon: 'front',
          disabled: selected.length === 0 || allLocked,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'send-to-back',
          label: 'Send to back',
          icon: 'back',
          disabled: selected.length === 0 || allLocked,
        },
        {
          kind: 'action',
          section: 'area',
          id: allLocked ? 'unlock-selection' : 'lock-selection',
          label: allLocked ? 'Unlock' : 'Lock',
          icon: allLocked ? 'unlock' : 'lock',
          active: allLocked,
          disabled: selected.length === 0,
        },
        {
          kind: 'color-width',
          section: 'area',
          id: 'object-style',
          label: 'Colour and thickness',
          color,
          thicknessMm,
          canEditColor: canEditColor && !allLocked,
          canEditThickness: canEditThickness && !allLocked,
        },
      ];

      if (target.pageKind === 'graph') {
        items.push({
          kind: 'action',
          section: 'area',
          id: 'toggle-anchor-space',
          label: hasGraphAnchor ? 'Anchor to Paper' : 'Anchor to Graph',
          icon: 'anchor',
          disabled: anchorTargets.length === 0 || allLocked,
        });
      }

      items.push({
        kind: 'action',
        section: 'destructive',
        id: 'delete-selection',
        label: 'Delete',
        icon: 'trash',
        shortcut: 'Del',
        disabled: selected.length === 0 || allLocked,
        destructive: true,
      });

      return items;
    }

    case 'ruled-empty': {
      const spacingMm = page?.kind === 'ruled' ? page.config.lineSpacingMm : 8;
      return [
        {
          kind: 'action',
          section: 'clipboard',
          id: 'paste-here',
          label: 'Paste here',
          icon: 'paste',
          shortcut: 'Ctrl+V',
          disabled: !ctx.hasObjectClipboard,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'add-text',
          label: 'Add text',
          icon: 'text',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'select-all',
          label: 'Select all',
          icon: 'select-all',
          shortcut: 'Ctrl+A',
          disabled: selectableCount === 0,
        },
        {
          kind: 'line-spacing',
          section: 'area',
          id: 'line-spacing',
          label: 'Line spacing',
          spacingMm,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'add-ruled-page',
          label: 'Add page',
          icon: 'add-page',
        },
        {
          kind: 'action',
          section: 'destructive',
          id: 'clear-page',
          label: 'Clear page',
          icon: 'clear-page',
          disabled: (page?.objects.length ?? 0) === 0,
          destructive: true,
        },
      ];
    }

    case 'data-table': {
      return [
        {
          kind: 'action',
          section: 'clipboard',
          id: 'table-cut-row',
          label: 'Cut',
          icon: 'cut',
        },
        {
          kind: 'action',
          section: 'clipboard',
          id: 'table-copy-row',
          label: 'Copy',
          icon: 'copy',
        },
        {
          kind: 'action',
          section: 'clipboard',
          id: 'table-paste-row',
          label: 'Paste',
          icon: 'paste',
          disabled: !ctx.hasTableClipboard,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'table-insert-above',
          label: 'Insert row above',
          icon: 'row-above',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'table-insert-below',
          label: 'Insert row below',
          icon: 'row-below',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'table-clear-cells',
          label: 'Clear cells',
          icon: 'clear-cells',
          disabled: ctx.dataTableRowHasContent === false,
        },
        {
          kind: 'action',
          section: 'destructive',
          id: 'table-delete-row',
          label: 'Delete row',
          icon: 'trash',
          destructive: true,
        },
      ];
    }

    case 'reference': {
      return [
        {
          kind: 'action',
          section: 'clipboard',
          id: 'ref-copy-text',
          label: 'Copy selected text',
          icon: 'copy',
          disabled: !target.selectedText.trim(),
        },
        {
          kind: 'action',
          section: 'area',
          id: 'ref-highlight',
          label: 'Highlight',
          icon: 'highlighter',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'ref-add-comment',
          label: 'Add comment',
          icon: 'comment',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'ref-add-sticky',
          label: 'Add sticky note',
          icon: 'sticky-note',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'ref-rotate-page',
          label: 'Rotate page',
          icon: 'rotate',
          disabled: ctx.referenceCanRotate === false,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'ref-fit-width',
          label: 'Fit width',
          icon: 'fit-width',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'ref-toggle-panels',
          label: 'Show or hide panels',
          icon: 'panels',
        },
      ];
    }

    case 'page-thumbnail': {
      return [
        {
          kind: 'action',
          section: 'area',
          id: 'thumb-rename',
          label: 'Rename',
          icon: 'rename',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'thumb-duplicate',
          label: 'Duplicate',
          icon: 'duplicate',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'thumb-move-up',
          label: 'Move up',
          icon: 'move-up',
          disabled: target.pageIndex <= 0,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'thumb-move-down',
          label: 'Move down',
          icon: 'move-down',
          disabled: target.pageIndex >= target.pageCount - 1,
        },
        {
          kind: 'action',
          section: 'destructive',
          id: 'thumb-delete',
          label: 'Delete',
          icon: 'trash',
          disabled: target.pageCount <= 1,
          destructive: true,
        },
      ];
    }

    case 'panel-header': {
      return [
        {
          kind: 'action',
          section: 'area',
          id: 'panel-maximise',
          label: ctx.panelIsMaximised ? 'Restore size' : 'Maximise',
          icon: 'maximise',
          active: Boolean(ctx.panelIsMaximised),
        },
        {
          kind: 'action',
          section: 'area',
          id: 'panel-hide',
          label: 'Hide',
          icon: 'hide',
          disabled: ctx.panelCanHide === false,
        },
        {
          kind: 'action',
          section: 'area',
          id: 'panel-reset',
          label: 'Reset position',
          icon: 'reset',
        },
      ];
    }

    case 'tool-dock': {
      const pos = ctx.dockPosition ?? 'left';
      return [
        {
          kind: 'action',
          section: 'area',
          id: 'dock-left',
          label: 'Dock left',
          icon: 'dock-left',
          active: pos === 'left',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'dock-right',
          label: 'Dock right',
          icon: 'dock-right',
          active: pos === 'right',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'dock-top',
          label: 'Dock top',
          icon: 'dock-top',
          active: pos === 'top',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'dock-bottom',
          label: 'Dock bottom',
          icon: 'dock-bottom',
          active: pos === 'bottom',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'dock-float',
          label: 'Float',
          icon: 'float',
          active: pos === 'floating',
        },
        {
          kind: 'action',
          section: 'area',
          id: 'dock-reset',
          label: 'Reset position',
          icon: 'reset',
        },
      ];
    }
  }
}

export function computeContextMenuPosition(params: {
  anchorX: number;
  anchorY: number;
  menuWidth: number;
  menuHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  edgeMarginPx?: number;
}): { left: number; top: number; maxHeight: number; width: number } {
  const {
    anchorX,
    anchorY,
    menuWidth,
    menuHeight,
    viewportWidth,
    viewportHeight,
    edgeMarginPx = 8,
  } = params;

  const width = Math.min(menuWidth, Math.max(180, viewportWidth - edgeMarginPx * 2));
  const maxAvailHeight = Math.max(140, viewportHeight - edgeMarginPx * 2);
  const effectiveHeight = Math.min(menuHeight, maxAvailHeight);

  let left = anchorX;
  if (left + width > viewportWidth - edgeMarginPx) {
    left = anchorX - width;
  }
  if (left + width > viewportWidth - edgeMarginPx) {
    left = viewportWidth - edgeMarginPx - width;
  }
  if (left < edgeMarginPx) {
    left = edgeMarginPx;
  }

  let top = anchorY;
  if (top + effectiveHeight > viewportHeight - edgeMarginPx) {
    top = anchorY - effectiveHeight;
  }
  if (top + effectiveHeight > viewportHeight - edgeMarginPx) {
    top = viewportHeight - edgeMarginPx - effectiveHeight;
  }
  if (top < edgeMarginPx) {
    top = edgeMarginPx;
  }

  return {
    left: Math.round(left),
    top: Math.round(top),
    maxHeight: Math.round(maxAvailHeight),
    width: Math.round(width),
  };
}
