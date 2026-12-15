import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Lock, RotateCw, X } from 'lucide-react';
import { mmToScreen, screenToMm } from '../../core/coordinates';
import {
  anchorToPageMm,
  computeAngleBetweenRaysDegMm,
  computeParallelLineSegmentMm,
  computePerpendicularLineSegmentMm,
  doesObjectIntersectLassoMm,
  doesObjectIntersectRectMm,
  extractReferenceLineSegmentMm,
  getObjectBoundsMm,
  getSelectionGroupBoundsMm,
  hitTestObjectMm,
  mmRadiiToAnchor,
  pageMmToAnchor,
  resizeObjectInBoxMm,
  rotateObjectAroundCenterMm,
  snapPointToRulerEdgeMm,
  translateObjectMm,
  type MmBox,
  type MmPoint,
} from '../../core/geometry';
import { formatCleanNumber, snapMmToGridline } from '../../core/scalesAndAxes';
import type { ThemePalette } from '../../core/themes';
import {
  markCanvasGestureEnd,
  markCanvasGestureStart,
} from '../../core/useContextMenuTrigger';
import type {
  AnchorPoint,
  AnchorSpace,
  GraphPageConfig,
  InkStrokeObject,
  PageObject,
  ShapeKind,
  ShapeObject,
  TextObject,
} from '../../core/types';
import { useAppStore, type PanelId } from '../../state/useAppStore';

interface PageWorkspaceOverlayProps {
  pageId: string;
  panelId: PanelId;
  pageWidthMm: number;
  pageHeightMm: number;
  objects: PageObject[];
  graphConfig?: GraphPageConfig;
  cssWidth: number;
  cssHeight: number;
  palette: ThemePalette;
  onPreviewObjectsChange: (next: PageObject[] | null) => void;
  onDraftShapeChange: (draft: ShapeObject | null) => void;
  onHighlightObjectChange?: (id: string | null) => void;
}

type ResizeHandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

type ActiveOverlayGesture =
  | {
      kind: 'move';
      pointerId: number;
      startMm: MmPoint;
      origObjects: PageObject[];
      latestObjects: PageObject[];
      moved: boolean;
    }
  | {
      kind: 'resize';
      pointerId: number;
      handle: ResizeHandleId;
      origBox: MmBox;
      origObjects: PageObject[];
      latestObjects: PageObject[];
      moved: boolean;
    }
  | {
      kind: 'rotate';
      pointerId: number;
      centerMm: MmPoint;
      startAngleDeg: number;
      origObjects: PageObject[];
      latestObjects: PageObject[];
      moved: boolean;
    }
  | {
      kind: 'select-rect';
      pointerId: number;
      startMm: MmPoint;
      currMm: MmPoint;
      additive: boolean;
    }
  | {
      kind: 'select-lasso';
      pointerId: number;
      pointsMm: MmPoint[];
      additive: boolean;
    }
  | {
      kind: 'erase-object';
      pointerId: number;
      erasedIds: Set<string>;
    }
  | {
      kind: 'erase-rect';
      pointerId: number;
      startMm: MmPoint;
      currMm: MmPoint;
    }
  | {
      kind: 'erase-lasso';
      pointerId: number;
      pointsMm: MmPoint[];
    }
  | {
      kind: 'draw-shape';
      pointerId: number;
      shapeType: ShapeKind;
      anchorSpace: AnchorSpace;
      startMm: MmPoint;
      currMm: MmPoint;
    }
  | {
      kind: 'draw-text-box';
      pointerId: number;
      startMm: MmPoint;
      currMm: MmPoint;
    };

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isMultiClickShape(kind: ShapeKind): boolean {
  return kind === 'polyline' || kind === 'curve' || kind === 'polygon';
}

export function PageWorkspaceOverlay({
  pageId,
  panelId,
  pageWidthMm,
  pageHeightMm,
  objects,
  graphConfig,
  cssWidth,
  cssHeight,
  palette,
  onPreviewObjectsChange,
  onDraftShapeChange,
  onHighlightObjectChange,
}: PageWorkspaceOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const view = useAppStore((s) => s.views[panelId]);
  const activeTool = useAppStore((s) => s.activeTool);
  const spacePanActive = useAppStore((s) => s.spacePanActive);
  const selectionMode = useAppStore((s) => s.selectionMode);
  const selectedObjectIds = useAppStore((s) => s.selectedObjectIds);
  const editingTextId = useAppStore((s) => s.editingTextId);
  const inkSettings = useAppStore((s) => s.inkSettings);
  const shapeSettings = useAppStore((s) => s.shapeSettings);
  const activeMathsTool = useAppStore((s) => s.activeMathsTool);
  const rulerInstrument = useAppStore((s) => s.instruments.ruler);

  const setActivePageKind = useAppStore((s) => s.setActivePageKind);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const setSelectedObjectIds = useAppStore((s) => s.setSelectedObjectIds);
  const setSelectedPointId = useAppStore((s) => s.setSelectedPointId);
  const setEditingTextId = useAppStore((s) => s.setEditingTextId);
  const addPageObjects = useAppStore((s) => s.addPageObjects);
  const updatePageObjects = useAppStore((s) => s.updatePageObjects);
  const deletePageObjects = useAppStore((s) => s.deletePageObjects);

  const gestureRef = useRef<ActiveOverlayGesture | null>(null);

  // Live SVG visual feedback states
  const [marqueeRectMm, setMarqueeRectMm] = useState<{
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    isErase: boolean;
  } | null>(null);
  const [lassoPointsMm, setLassoPointsMm] = useState<{
    pts: MmPoint[];
    isErase: boolean;
  } | null>(null);
  const [multiPointsMm, setMultiPointsMm] = useState<MmPoint[]>([]);
  const [hoverMm, setHoverMm] = useState<MmPoint | null>(null);
  const [mathsRefLine, setMathsRefLine] = useState<{
    aMm: MmPoint;
    bMm: MmPoint;
    objId?: string;
  } | null>(null);
  const [anglePointsMm, setAnglePointsMm] = useState<MmPoint[]>([]);
  const [previewBoundsOverride, setPreviewBoundsOverride] = useState<MmBox | null>(null);
  const [snapBadge, setSnapBadge] = useState<string | null>(null);
  const [textDraftValue, setTextDraftValue] = useState('');

  // Clear pending multi-step creation when tool/mode changes
  useEffect(() => {
    setMultiPointsMm([]);
    setMathsRefLine(null);
    setAnglePointsMm([]);
    onDraftShapeChange(null);
    onHighlightObjectChange?.(null);
    setSnapBadge(null);
  }, [activeMathsTool, activeTool, onDraftShapeChange, onHighlightObjectChange, shapeSettings.shapeType]);

  // Keep text draft synced with selected editingTextId
  const editingTextObj = useMemo(
    () =>
      editingTextId
        ? objects.find((o): o is TextObject => o.id === editingTextId && o.kind === 'text') ?? null
        : null,
    [editingTextId, objects],
  );

  useEffect(() => {
    if (editingTextObj) {
      setTextDraftValue(editingTextObj.text);
    }
  }, [editingTextObj]);

  const commitTextEdit = useCallback(
    (save: boolean) => {
      if (!editingTextObj) {
        setEditingTextId(null);
        return;
      }
      const trimmed = textDraftValue;
      if (save && trimmed !== editingTextObj.text) {
        const updated: TextObject = {
          ...editingTextObj,
          text: trimmed || 'Text',
        };
        updatePageObjects(pageId, 'Edit text box', [editingTextObj], [updated]);
      }
      setEditingTextId(null);
    },
    [editingTextObj, pageId, setEditingTextId, textDraftValue, updatePageObjects],
  );

  const selectedObjectsOnPage = useMemo(() => {
    const idSet = new Set(selectedObjectIds);
    return objects.filter((o) => idSet.has(o.id));
  }, [objects, selectedObjectIds]);

  const unlockedSelectedObjects = useMemo(
    () => selectedObjectsOnPage.filter((o) => !o.locked),
    [selectedObjectsOnPage],
  );
  const hasLockedSelection = useMemo(
    () => selectedObjectsOnPage.some((o) => Boolean(o.locked)),
    [selectedObjectsOnPage],
  );
  const allLockedSelection =
    selectedObjectsOnPage.length > 0 && unlockedSelectedObjects.length === 0;

  const selectionBounds = useMemo(() => {
    if (previewBoundsOverride) return previewBoundsOverride;
    if (selectedObjectsOnPage.length === 0) return null;
    return getSelectionGroupBoundsMm(selectedObjectsOnPage, graphConfig);
  }, [graphConfig, previewBoundsOverride, selectedObjectsOnPage]);

  const getRawPaperMm = useCallback(
    (clientX: number, clientY: number): MmPoint | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      const raw = screenToMm({ xPx: clientX - rect.left, yPx: clientY - rect.top }, view);
      return {
        xMm: Math.max(0, Math.min(pageWidthMm, raw.xMm)),
        yMm: Math.max(0, Math.min(pageHeightMm, raw.yMm)),
      };
    },
    [pageHeightMm, pageWidthMm, view],
  );

  const snapForDrawing = useCallback(
    (rawMm: MmPoint, allowRulerSnap: boolean, altPressed: boolean): MmPoint => {
      if (altPressed) {
        setSnapBadge(null);
        return rawMm;
      }
      if (allowRulerSnap && rulerInstrument.visible) {
        const rulerRes = snapPointToRulerEdgeMm(rawMm, rulerInstrument, 4.5);
        if (rulerRes.snapped) {
          setSnapBadge('Ruler edge');
          return rulerRes.pointMm;
        }
      }
      if (shapeSettings.gridSnap && graphConfig) {
        const gx = snapMmToGridline(
          rawMm.xMm - graphConfig.gridOffsetXmm,
          graphConfig.minorStepMm,
          graphConfig.gridWidthMm,
        );
        const gy = snapMmToGridline(
          rawMm.yMm - graphConfig.gridOffsetYmm,
          graphConfig.minorStepMm,
          graphConfig.gridHeightMm,
        );
        setSnapBadge('Grid snap');
        return {
          xMm: graphConfig.gridOffsetXmm + gx,
          yMm: graphConfig.gridOffsetYmm + gy,
        };
      }
      setSnapBadge(null);
      return rawMm;
    },
    [graphConfig, rulerInstrument, shapeSettings.gridSnap],
  );

  const resolveAnchorSpace = useCallback(
    (forced?: AnchorSpace): AnchorSpace => {
      if (!graphConfig) return 'paper';
      return forced ?? shapeSettings.defaultAnchorSpace;
    },
    [graphConfig, shapeSettings.defaultAnchorSpace],
  );

  const buildShapeFromSettings = useCallback(
    (
      shapeType: ShapeKind,
      anchorSpace: AnchorSpace,
      ptsMm: MmPoint[],
      extra?: Partial<ShapeObject>,
    ): ShapeObject => {
      const effectiveSpace = graphConfig ? anchorSpace : 'paper';
      const anchorPts: AnchorPoint[] = ptsMm.map((mm) =>
        pageMmToAnchor(mm, effectiveSpace, graphConfig),
      );
      const fillGradient =
        shapeSettings.useGradientFill && shapeSettings.fillColor
          ? {
              color1: shapeSettings.fillColor,
              color2: shapeSettings.gradientColor2,
              angleDeg: shapeSettings.gradientAngleDeg,
            }
          : null;

      return {
        id: makeId('shp'),
        kind: 'shape',
        zIndex: objects.length + 1,
        createdAt: new Date().toISOString(),
        shapeType,
        anchorSpace: effectiveSpace,
        points: anchorPts,
        strokeColor: shapeSettings.strokeColor,
        strokeWidthMm: shapeSettings.strokeWidthMm,
        dashStyle: shapeSettings.dashStyle,
        fillColor: shapeSettings.fillColor,
        fillGradient,
        opacity: shapeSettings.opacity,
        ...extra,
      };
    },
    [graphConfig, objects.length, shapeSettings],
  );

  const buildDraggedShape = useCallback(
    (
      shapeType: ShapeKind,
      anchorSpace: AnchorSpace,
      startMm: MmPoint,
      currMm: MmPoint,
      shiftHeld = false,
    ): ShapeObject => {
      let p2 = currMm;
      if (
        shiftHeld &&
        (shapeType === 'line' ||
          shapeType === 'arrow' ||
          shapeType === 'double-arrow')
      ) {
        // Snap angle to nearest 15 deg
        const dx = currMm.xMm - startMm.xMm;
        const dy = currMm.yMm - startMm.yMm;
        const len = Math.hypot(dx, dy);
        const angle = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) / 15) * 15;
        const rad = (angle * Math.PI) / 180;
        p2 = {
          xMm: startMm.xMm + Math.cos(rad) * len,
          yMm: startMm.yMm + Math.sin(rad) * len,
        };
      }

      if (shapeType === 'rectangle') {
        let end = p2;
        if (shiftHeld) {
          const dx = p2.xMm - startMm.xMm;
          const dy = p2.yMm - startMm.yMm;
          const s = Math.max(Math.abs(dx), Math.abs(dy));
          end = {
            xMm: startMm.xMm + (dx >= 0 ? s : -s),
            yMm: startMm.yMm + (dy >= 0 ? s : -s),
          };
        }
        return buildShapeFromSettings('rectangle', anchorSpace, [startMm, end]);
      }

      if (shapeType === 'triangle') {
        const minX = Math.min(startMm.xMm, p2.xMm);
        const maxX = Math.max(startMm.xMm, p2.xMm);
        const minY = Math.min(startMm.yMm, p2.yMm);
        const maxY = Math.max(startMm.yMm, p2.yMm);
        const apex: MmPoint = { xMm: (minX + maxX) / 2, yMm: minY };
        const left: MmPoint = { xMm: minX, yMm: maxY };
        const right: MmPoint = { xMm: maxX, yMm: maxY };
        return buildShapeFromSettings('triangle', anchorSpace, [apex, right, left]);
      }

      if (shapeType === 'circle') {
        const rMm = Math.max(1, Math.hypot(p2.xMm - startMm.xMm, p2.yMm - startMm.yMm));
        const radii = mmRadiiToAnchor(rMm, rMm, anchorSpace, 'circle', graphConfig);
        return buildShapeFromSettings('circle', anchorSpace, [startMm], {
          rx: radii.rx,
          ry: radii.rx,
        });
      }

      if (shapeType === 'ellipse') {
        const cx = (startMm.xMm + p2.xMm) / 2;
        const cy = (startMm.yMm + p2.yMm) / 2;
        const rxMm = Math.max(1, Math.abs(p2.xMm - startMm.xMm) / 2);
        const ryMm = Math.max(1, Math.abs(p2.yMm - startMm.yMm) / 2);
        const radii = mmRadiiToAnchor(rxMm, ryMm, anchorSpace, 'ellipse', graphConfig);
        return buildShapeFromSettings('ellipse', anchorSpace, [{ xMm: cx, yMm: cy }], {
          rx: radii.rx,
          ry: radii.ry,
        });
      }

      if (shapeType === 'arc') {
        const dx = p2.xMm - startMm.xMm;
        const dy = p2.yMm - startMm.yMm;
        const rMm = Math.max(3, Math.hypot(dx, dy));
        const endDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        const radii = mmRadiiToAnchor(rMm, rMm, anchorSpace, 'arc', graphConfig);
        return buildShapeFromSettings('arc', anchorSpace, [startMm], {
          rx: radii.rx,
          ry: radii.rx,
          startAngleDeg: endDeg - 120,
          endAngleDeg: endDeg,
        });
      }

      if (shapeType === 'axis-x-ruled') {
        return buildShapeFromSettings(
          'axis-x-ruled',
          graphConfig ? 'graph' : 'paper',
          [startMm, { xMm: p2.xMm, yMm: startMm.yMm }],
          { label: graphConfig?.axisNames.x || 'x' },
        );
      }

      if (shapeType === 'axis-y-ruled') {
        return buildShapeFromSettings(
          'axis-y-ruled',
          graphConfig ? 'graph' : 'paper',
          [startMm, { xMm: startMm.xMm, yMm: p2.yMm }],
          { label: graphConfig?.axisNames.y || 'y' },
        );
      }

      return buildShapeFromSettings(shapeType, anchorSpace, [startMm, p2]);
    },
    [buildShapeFromSettings, graphConfig],
  );

  const commitMultiClickShape = useCallback(() => {
    const kind = activeTool === 'shape' ? shapeSettings.shapeType : 'polyline';
    if (multiPointsMm.length < 2) {
      setMultiPointsMm([]);
      onDraftShapeChange(null);
      return;
    }
    if (kind === 'polygon' && multiPointsMm.length < 3) {
      setMultiPointsMm([]);
      onDraftShapeChange(null);
      return;
    }
    const shape = buildShapeFromSettings(
      kind,
      resolveAnchorSpace(),
      multiPointsMm,
    );
    addPageObjects(pageId, `Add ${kind}`, [shape]);
    setMultiPointsMm([]);
    onDraftShapeChange(null);
  }, [
    activeTool,
    addPageObjects,
    buildShapeFromSettings,
    multiPointsMm,
    onDraftShapeChange,
    pageId,
    resolveAnchorSpace,
    shapeSettings.shapeType,
  ]);

  // Enter / Escape support during multi-point polygon/polyline/curve or maths step
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && multiPointsMm.length >= 2) {
        e.preventDefault();
        commitMultiClickShape();
      } else if (e.key === 'Escape') {
        if (multiPointsMm.length > 0 || mathsRefLine || anglePointsMm.length > 0) {
          setMultiPointsMm([]);
          setMathsRefLine(null);
          setAnglePointsMm([]);
          onDraftShapeChange(null);
          onHighlightObjectChange?.(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    anglePointsMm.length,
    commitMultiClickShape,
    mathsRefLine,
    multiPointsMm.length,
    onDraftShapeChange,
    onHighlightObjectChange,
  ]);

  // Update live preview for multi-point shapes or maths tools on pointer hover
  useEffect(() => {
    if (!hoverMm) return;

    if (activeTool === 'shape' && isMultiClickShape(shapeSettings.shapeType) && multiPointsMm.length >= 1) {
      const pts = [...multiPointsMm, hoverMm];
      const previewKind =
        shapeSettings.shapeType === 'polygon' && pts.length < 3 ? 'polyline' : shapeSettings.shapeType;
      onDraftShapeChange(
        buildShapeFromSettings(previewKind, resolveAnchorSpace(), pts),
      );
      return;
    }

    if (activeTool === 'maths-tool') {
      if (
        (activeMathsTool === 'parallel' || activeMathsTool === 'perpendicular') &&
        mathsRefLine
      ) {
        const seg =
          activeMathsTool === 'parallel'
            ? computeParallelLineSegmentMm(mathsRefLine.aMm, mathsRefLine.bMm, hoverMm)
            : computePerpendicularLineSegmentMm(mathsRefLine.aMm, mathsRefLine.bMm, hoverMm);
        if (seg) {
          onDraftShapeChange(
            buildShapeFromSettings('line', resolveAnchorSpace(), seg),
          );
        }
      } else if (activeMathsTool === 'projection' && graphConfig) {
        onDraftShapeChange(
          buildShapeFromSettings('projection', 'graph', [hoverMm], {
            dashStyle: 'dashed',
          }),
        );
      } else if (activeMathsTool === 'angle-mark' && anglePointsMm.length === 2) {
        onDraftShapeChange(
          buildShapeFromSettings(
            'angle-mark',
            resolveAnchorSpace(),
            [anglePointsMm[0], anglePointsMm[1], hoverMm],
            { rx: 10, ry: 10 },
          ),
        );
      }
    }
  }, [
    activeMathsTool,
    activeTool,
    anglePointsMm,
    buildShapeFromSettings,
    graphConfig,
    hoverMm,
    mathsRefLine,
    multiPointsMm,
    onDraftShapeChange,
    resolveAnchorSpace,
    shapeSettings.shapeType,
  ]);

  const expandGroupedIds = useCallback(
    (ids: string[]): string[] => {
      const result = new Set(ids);
      const groupIds = new Set<string>();
      for (const o of objects) {
        if (result.has(o.id) && o.groupId) {
          groupIds.add(o.groupId);
        }
      }
      if (groupIds.size > 0) {
        for (const o of objects) {
          if (o.groupId && groupIds.has(o.groupId)) {
            result.add(o.id);
          }
        }
      }
      return Array.from(result);
    },
    [objects],
  );

  const selectByHit = (hitObj: PageObject, shiftKey: boolean): PageObject[] => {
    const groupExpanded = expandGroupedIds([hitObj.id]);
    let nextIds: string[];
    if (shiftKey) {
      const currentlyAllSelected = groupExpanded.every((id) => selectedObjectIds.includes(id));
      nextIds = currentlyAllSelected
        ? selectedObjectIds.filter((id) => !groupExpanded.includes(id))
        : Array.from(new Set([...selectedObjectIds, ...groupExpanded]));
    } else if (groupExpanded.every((id) => selectedObjectIds.includes(id)) && selectedObjectIds.length > 1) {
      nextIds = selectedObjectIds;
    } else {
      nextIds = groupExpanded;
    }
    setSelectedObjectIds(nextIds);
    setSelectedPointId(nextIds.length === 1 && hitObj.kind === 'point' ? hitObj.id : null);
    const idSet = new Set(nextIds);
    return objects.filter((o) => idSet.has(o.id));
  };

  const startMoveSelection = (
    e: React.PointerEvent<Element>,
    startMm: MmPoint,
    targetObjs: PageObject[],
  ) => {
    const movableObjs = targetObjs.filter((o) => !o.locked);
    if (movableObjs.length === 0) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    markCanvasGestureStart();
    gestureRef.current = {
      kind: 'move',
      pointerId: e.pointerId,
      startMm,
      origObjects: movableObjs,
      latestObjects: movableObjs,
      moved: false,
    };
  };

  const startResizeSelection = (
    e: React.PointerEvent<Element>,
    handle: ResizeHandleId,
  ) => {
    if (e.button !== 0 || (e.buttons & 2) !== 0) return;
    if (!selectionBounds || unlockedSelectedObjects.length === 0) return;
    e.stopPropagation();
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    markCanvasGestureStart();
    gestureRef.current = {
      kind: 'resize',
      pointerId: e.pointerId,
      handle,
      origBox: selectionBounds,
      origObjects: unlockedSelectedObjects,
      latestObjects: unlockedSelectedObjects,
      moved: false,
    };
  };

  const startRotateSelection = (e: React.PointerEvent<Element>) => {
    if (e.button !== 0 || (e.buttons & 2) !== 0) return;
    if (!selectionBounds || unlockedSelectedObjects.length === 0) return;
    const rawMm = getRawPaperMm(e.clientX, e.clientY);
    if (!rawMm) return;
    e.stopPropagation();
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    markCanvasGestureStart();
    const centerMm = { xMm: selectionBounds.cx, yMm: selectionBounds.cy };
    const startAngleDeg =
      (Math.atan2(rawMm.yMm - centerMm.yMm, rawMm.xMm - centerMm.xMm) * 180) / Math.PI;
    gestureRef.current = {
      kind: 'rotate',
      pointerId: e.pointerId,
      centerMm,
      startAngleDeg,
      origObjects: unlockedSelectedObjects,
      latestObjects: unlockedSelectedObjects,
      moved: false,
    };
  };

  const handleMathsToolClick = (rawMm: MmPoint, e: React.PointerEvent<Element>) => {
    const snapped = snapForDrawing(rawMm, true, e.altKey);

    if (activeMathsTool === 'rule-x-axis' || activeMathsTool === 'rule-y-axis') {
      const kind: ShapeKind =
        activeMathsTool === 'rule-x-axis' ? 'axis-x-ruled' : 'axis-y-ruled';
      markCanvasGestureStart();
      gestureRef.current = {
        kind: 'draw-shape',
        pointerId: e.pointerId,
        shapeType: kind,
        anchorSpace: graphConfig ? 'graph' : 'paper',
        startMm: snapped,
        currMm: snapped,
      };
      svgRef.current?.setPointerCapture(e.pointerId);
      return;
    }

    if (activeMathsTool === 'parallel' || activeMathsTool === 'perpendicular') {
      if (!mathsRefLine) {
        const tol = 4 / Math.max(0.4, view.zoom);
        // Find topmost line/arrow/polyline/polygon/ruled-axis hit
        const hit = [...objects]
          .reverse()
          .find(
            (o) =>
              o.kind === 'shape' &&
              extractReferenceLineSegmentMm(o, graphConfig) !== null &&
              hitTestObjectMm(o, rawMm, tol, graphConfig),
          );
        if (hit) {
          const seg = extractReferenceLineSegmentMm(hit, graphConfig);
          if (seg) {
            setMathsRefLine({ aMm: seg.aMm, bMm: seg.bMm, objId: hit.id });
            onHighlightObjectChange?.(hit.id);
            return;
          }
        }
        // Fallback: if no object hit, allow dragging a temporary reference direction
        if (graphConfig && graphConfig.showAxes) {
          // If clicked near X-axis or Y-axis on graph, allow referencing the axes cleanly too!
          const originPage = {
            xMm: graphConfig.gridOffsetXmm + graphConfig.originMm.x,
            yMm: graphConfig.gridOffsetYmm + graphConfig.originMm.y,
          };
          if (Math.abs(rawMm.yMm - originPage.yMm) <= tol) {
            setMathsRefLine({
              aMm: { xMm: graphConfig.gridOffsetXmm, yMm: originPage.yMm },
              bMm: {
                xMm: graphConfig.gridOffsetXmm + graphConfig.gridWidthMm,
                yMm: originPage.yMm,
              },
            });
            return;
          }
          if (Math.abs(rawMm.xMm - originPage.xMm) <= tol) {
            setMathsRefLine({
              aMm: { xMm: originPage.xMm, yMm: graphConfig.gridOffsetYmm + graphConfig.gridHeightMm },
              bMm: { xMm: originPage.xMm, yMm: graphConfig.gridOffsetYmm },
            });
            return;
          }
        }
        return;
      }

      // Step 2: construct parallel/perpendicular line in paper mm
      const seg =
        activeMathsTool === 'parallel'
          ? computeParallelLineSegmentMm(mathsRefLine.aMm, mathsRefLine.bMm, snapped)
          : computePerpendicularLineSegmentMm(mathsRefLine.aMm, mathsRefLine.bMm, snapped);
      if (seg) {
        const newShape = buildShapeFromSettings('line', resolveAnchorSpace(), seg);
        addPageObjects(
          pageId,
          activeMathsTool === 'parallel' ? 'Parallel line' : 'Perpendicular line',
          [newShape],
        );
      }
      setMathsRefLine(null);
      onHighlightObjectChange?.(null);
      onDraftShapeChange(null);
      return;
    }

    if (activeMathsTool === 'projection') {
      if (!graphConfig) return;
      const gAnchor = pageMmToAnchor(snapped, 'graph', graphConfig);
      // Snap to nearest plotted point if within 5 mm
      let bestAnchor = gAnchor;
      let bestDist = 5;
      for (const o of objects) {
        if (o.kind !== 'point') continue;
        const pMm = anchorToPageMm({ x: o.x, y: o.y }, 'graph', graphConfig);
        const d = Math.hypot(snapped.xMm - pMm.xMm, snapped.yMm - pMm.yMm);
        if (d < bestDist) {
          bestDist = d;
          bestAnchor = { x: o.x, y: o.y };
        }
      }
      const pMm = anchorToPageMm(bestAnchor, 'graph', graphConfig);
      const proj = buildShapeFromSettings('projection', 'graph', [pMm], {
        dashStyle: 'dashed',
      });
      addPageObjects(pageId, 'Axis projection lines', [proj]);
      onDraftShapeChange(null);
      return;
    }

    if (activeMathsTool === 'coordinate-label') {
      if (!graphConfig) return;
      let targetAnchor = pageMmToAnchor(snapped, 'graph', graphConfig);
      let prefix = '';
      let bestDist = 5;
      for (const o of objects) {
        if (o.kind !== 'point') continue;
        const pMm = anchorToPageMm({ x: o.x, y: o.y }, 'graph', graphConfig);
        const d = Math.hypot(snapped.xMm - pMm.xMm, snapped.yMm - pMm.yMm);
        if (d < bestDist) {
          bestDist = d;
          targetAnchor = { x: o.x, y: o.y };
          prefix = o.label ? `${o.label} ` : '';
        }
      }
      const textVal = `${prefix}(${formatCleanNumber(targetAnchor.x)}, ${formatCleanNumber(targetAnchor.y)})`;
      const posMm = anchorToPageMm(targetAnchor, 'graph', graphConfig);
      const textAnchor = pageMmToAnchor(
        { xMm: posMm.xMm + 2.5, yMm: posMm.yMm - 7 },
        'graph',
        graphConfig,
      );
      const txt: TextObject = {
        id: makeId('txt'),
        kind: 'text',
        zIndex: objects.length + 1,
        createdAt: new Date().toISOString(),
        anchorSpace: 'graph',
        x: textAnchor.x,
        y: textAnchor.y,
        widthMm: Math.max(24, textVal.length * 2.5 + 6),
        heightMm: 9,
        text: textVal,
        fontSizeMm: shapeSettings.fontSizeMm,
        color: shapeSettings.strokeColor,
        backgroundColor: null,
        opacity: 1,
      };
      addPageObjects(pageId, 'Add coordinate label', [txt]);
      return;
    }

    if (activeMathsTool === 'intercept-mark') {
      if (!graphConfig) return;
      const gAnchor = pageMmToAnchor(snapped, 'graph', graphConfig);
      const xAxisDistMm = Math.abs(
        snapped.yMm - (graphConfig.gridOffsetYmm + graphConfig.originMm.y),
      );
      const yAxisDistMm = Math.abs(
        snapped.xMm - (graphConfig.gridOffsetXmm + graphConfig.originMm.x),
      );
      const snappedGraphPt: AnchorPoint =
        xAxisDistMm <= yAxisDistMm
          ? { x: Number(gAnchor.x.toFixed(2)), y: 0 }
          : { x: 0, y: Number(gAnchor.y.toFixed(2)) };
      const finalMm = anchorToPageMm(snappedGraphPt, 'graph', graphConfig);
      const label = `(${formatCleanNumber(snappedGraphPt.x)}, ${formatCleanNumber(snappedGraphPt.y)})`;
      const mark = buildShapeFromSettings('intercept-mark', 'graph', [finalMm], { label });
      addPageObjects(pageId, 'Add intercept mark', [mark]);
      return;
    }

    if (activeMathsTool === 'angle-mark') {
      const next = [...anglePointsMm, snapped];
      if (next.length < 3) {
        setAnglePointsMm(next);
      } else {
        const info = computeAngleBetweenRaysDegMm(next[0], next[1], next[2]);
        if (info) {
          const angleObj = buildShapeFromSettings(
            'angle-mark',
            resolveAnchorSpace(),
            next,
            {
              rx: 10,
              ry: 10,
              label: info.isRightAngle ? '90°' : `${info.angleDeg.toFixed(1)}°`,
            },
          );
          addPageObjects(pageId, 'Add angle mark', [angleObj]);
        }
        setAnglePointsMm([]);
        onDraftShapeChange(null);
      }
    }
  };

  const isCustomEraserMode =
    activeTool === 'eraser' &&
    (inkSettings.eraserMode === 'object' ||
      inkSettings.eraserMode === 'rectangle' ||
      inkSettings.eraserMode === 'lasso');

  const overlayCapturesBackground =
    !spacePanActive &&
    activeTool !== 'hand' &&
    activeTool !== 'pen' &&
    activeTool !== 'highlighter' &&
    activeTool !== 'point' &&
    activeTool !== 'pointer' &&
    activeTool !== 'trace' &&
    activeTool !== 'gradient' &&
    activeTool !== 'tangent' &&
    (activeTool !== 'eraser' || isCustomEraserMode) &&
    !(activeTool === 'interact' && selectionMode === 'click');

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    setActivePageKind(panelId);
    if (
      spacePanActive ||
      activeTool === 'hand' ||
      activeTool === 'pointer' ||
      e.button !== 0 ||
      (e.buttons & 2) !== 0 ||
      e.altKey
    ) {
      return;
    }
    const rawMm = getRawPaperMm(e.clientX, e.clientY);
    if (!rawMm) return;

    // 1. Custom Erasers: Object, Rectangle, Lasso
    if (activeTool === 'eraser' && isCustomEraserMode) {
      e.stopPropagation();
      e.preventDefault();
      svgRef.current?.setPointerCapture(e.pointerId);
      markCanvasGestureStart();

      if (inkSettings.eraserMode === 'object') {
        const tol = Math.max(2.5, 4 / Math.max(0.4, view.zoom));
        const hit = [...objects]
          .reverse()
          .find((o) => !o.locked && hitTestObjectMm(o, rawMm, tol, graphConfig));
        const erasedIds = new Set<string>();
        if (hit) {
          erasedIds.add(hit.id);
          onPreviewObjectsChange(objects.filter((o) => !erasedIds.has(o.id)));
        }
        gestureRef.current = {
          kind: 'erase-object',
          pointerId: e.pointerId,
          erasedIds,
        };
      } else if (inkSettings.eraserMode === 'rectangle') {
        setMarqueeRectMm({
          minX: rawMm.xMm,
          minY: rawMm.yMm,
          maxX: rawMm.xMm,
          maxY: rawMm.yMm,
          isErase: true,
        });
        gestureRef.current = {
          kind: 'erase-rect',
          pointerId: e.pointerId,
          startMm: rawMm,
          currMm: rawMm,
        };
      } else {
        setLassoPointsMm({ pts: [rawMm], isErase: true });
        gestureRef.current = {
          kind: 'erase-lasso',
          pointerId: e.pointerId,
          pointsMm: [rawMm],
        };
      }
      return;
    }

    // 2. Selection in Rectangle / Lasso mode
    if (activeTool === 'interact' && (selectionMode === 'rectangle' || selectionMode === 'lasso')) {
      e.stopPropagation();
      e.preventDefault();

      // If clicking inside existing selection box, allow moving it directly
      if (
        selectionBounds &&
        selectedObjectsOnPage.length > 0 &&
        rawMm.xMm >= selectionBounds.minX &&
        rawMm.xMm <= selectionBounds.maxX &&
        rawMm.yMm >= selectionBounds.minY &&
        rawMm.yMm <= selectionBounds.maxY
      ) {
        startMoveSelection(e, rawMm, selectedObjectsOnPage);
        return;
      }

      svgRef.current?.setPointerCapture(e.pointerId);
      markCanvasGestureStart();
      if (selectionMode === 'rectangle') {
        setMarqueeRectMm({
          minX: rawMm.xMm,
          minY: rawMm.yMm,
          maxX: rawMm.xMm,
          maxY: rawMm.yMm,
          isErase: false,
        });
        gestureRef.current = {
          kind: 'select-rect',
          pointerId: e.pointerId,
          startMm: rawMm,
          currMm: rawMm,
          additive: e.shiftKey,
        };
      } else {
        setLassoPointsMm({ pts: [rawMm], isErase: false });
        gestureRef.current = {
          kind: 'select-lasso',
          pointerId: e.pointerId,
          pointsMm: [rawMm],
          additive: e.shiftKey,
        };
      }
      return;
    }

    // 3. Text Box Tool
    if (activeTool === 'text') {
      e.stopPropagation();
      e.preventDefault();
      svgRef.current?.setPointerCapture(e.pointerId);
      markCanvasGestureStart();
      const snapped = snapForDrawing(rawMm, false, e.altKey);
      gestureRef.current = {
        kind: 'draw-text-box',
        pointerId: e.pointerId,
        startMm: snapped,
        currMm: snapped,
      };
      setMarqueeRectMm({
        minX: snapped.xMm,
        minY: snapped.yMm,
        maxX: snapped.xMm,
        maxY: snapped.yMm,
        isErase: false,
      });
      return;
    }

    // 4. Line or Shape creation
    if (activeTool === 'line' || activeTool === 'shape') {
      e.stopPropagation();
      e.preventDefault();
      const targetShape: ShapeKind =
        activeTool === 'line' ? 'line' : shapeSettings.shapeType;
      const allowRuler =
        targetShape === 'line' ||
        targetShape === 'arrow' ||
        targetShape === 'double-arrow' ||
        targetShape === 'polyline';
      const snapped = snapForDrawing(rawMm, allowRuler, e.altKey);

      if (isMultiClickShape(targetShape)) {
        // Double click or closing click finishes polyline/curve/polygon
        if (
          targetShape === 'polygon' &&
          multiPointsMm.length >= 3 &&
          Math.hypot(
            snapped.xMm - multiPointsMm[0].xMm,
            snapped.yMm - multiPointsMm[0].yMm,
          ) <= 4
        ) {
          commitMultiClickShape();
          return;
        }
        if (e.detail >= 2 && multiPointsMm.length >= 2) {
          commitMultiClickShape();
          return;
        }
        const next = [...multiPointsMm, snapped];
        setMultiPointsMm(next);
        if (next.length >= 2) {
          const previewKind =
            targetShape === 'polygon' && next.length < 3 ? 'polyline' : targetShape;
          onDraftShapeChange(
            buildShapeFromSettings(previewKind, resolveAnchorSpace(), next),
          );
        }
        return;
      }

      svgRef.current?.setPointerCapture(e.pointerId);
      markCanvasGestureStart();
      const space = resolveAnchorSpace();
      gestureRef.current = {
        kind: 'draw-shape',
        pointerId: e.pointerId,
        shapeType: targetShape,
        anchorSpace: space,
        startMm: snapped,
        currMm: snapped,
      };
      onDraftShapeChange(buildDraggedShape(targetShape, space, snapped, snapped, e.shiftKey));
      return;
    }

    // 5. Maths Construction Tools
    if (activeTool === 'maths-tool') {
      e.stopPropagation();
      e.preventDefault();
      handleMathsToolClick(rawMm, e);
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rawMm = getRawPaperMm(e.clientX, e.clientY);
    if (!rawMm) return;

    const g = gestureRef.current;
    if (!g) {
      if (
        (activeTool === 'shape' && isMultiClickShape(shapeSettings.shapeType) && multiPointsMm.length > 0) ||
        activeTool === 'maths-tool'
      ) {
        const allowRuler =
          activeTool === 'shape' && shapeSettings.shapeType === 'polyline';
        setHoverMm(snapForDrawing(rawMm, allowRuler, e.altKey));
      }
      return;
    }

    if (g.pointerId !== e.pointerId) return;
    e.stopPropagation();

    if (g.kind === 'move') {
      const dx = rawMm.xMm - g.startMm.xMm;
      const dy = rawMm.yMm - g.startMm.yMm;
      if (!g.moved && Math.hypot(dx, dy) < 0.6) return;
      g.moved = true;
      const movedMap = new Map(
        g.origObjects.map((o) => [o.id, translateObjectMm(o, dx, dy, graphConfig)]),
      );
      g.latestObjects = g.origObjects.map((o) => movedMap.get(o.id) ?? o);
      onPreviewObjectsChange(objects.map((o) => movedMap.get(o.id) ?? o));
      setPreviewBoundsOverride(getSelectionGroupBoundsMm(g.latestObjects, graphConfig));
      return;
    }

    if (g.kind === 'resize') {
      const b = g.origBox;
      let minX = b.minX;
      let maxX = b.maxX;
      let minY = b.minY;
      let maxY = b.maxY;
      if (g.handle.includes('w')) minX = Math.min(b.maxX - 2, rawMm.xMm);
      if (g.handle.includes('e')) maxX = Math.max(b.minX + 2, rawMm.xMm);
      if (g.handle.includes('n')) minY = Math.min(b.maxY - 2, rawMm.yMm);
      if (g.handle.includes('s')) maxY = Math.max(b.minY + 2, rawMm.yMm);

      if (e.shiftKey && b.width > 1 && b.height > 1) {
        const aspect = b.width / b.height;
        const w = maxX - minX;
        const h = maxY - minY;
        if (w / h > aspect) {
          const targetW = h * aspect;
          if (g.handle.includes('w')) minX = maxX - targetW;
          else maxX = minX + targetW;
        } else {
          const targetH = w / aspect;
          if (g.handle.includes('n')) minY = maxY - targetH;
          else maxY = minY + targetH;
        }
      }

      const toBox: MmBox = {
        minX,
        minY,
        maxX,
        maxY,
        width: Math.max(2, maxX - minX),
        height: Math.max(2, maxY - minY),
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
      };
      g.moved = true;
      const resizedMap = new Map(
        g.origObjects.map((o) => [o.id, resizeObjectInBoxMm(o, b, toBox, graphConfig)]),
      );
      g.latestObjects = g.origObjects.map((o) => resizedMap.get(o.id) ?? o);
      onPreviewObjectsChange(objects.map((o) => resizedMap.get(o.id) ?? o));
      setPreviewBoundsOverride(toBox);
      return;
    }

    if (g.kind === 'rotate') {
      const currAngle =
        (Math.atan2(rawMm.yMm - g.centerMm.yMm, rawMm.xMm - g.centerMm.xMm) * 180) / Math.PI;
      let delta = currAngle - g.startAngleDeg;
      if (e.shiftKey) {
        delta = Math.round(delta / 15) * 15;
      }
      g.moved = true;
      const rotMap = new Map(
        g.origObjects.map((o) => [
          o.id,
          rotateObjectAroundCenterMm(o, g.centerMm, delta, graphConfig),
        ]),
      );
      g.latestObjects = g.origObjects.map((o) => rotMap.get(o.id) ?? o);
      onPreviewObjectsChange(objects.map((o) => rotMap.get(o.id) ?? o));
      setPreviewBoundsOverride(getSelectionGroupBoundsMm(g.latestObjects, graphConfig));
      return;
    }

    if (g.kind === 'erase-object') {
      const tol = Math.max(2.5, 4 / Math.max(0.4, view.zoom));
      const hit = [...objects]
        .reverse()
        .find((o) => !o.locked && !g.erasedIds.has(o.id) && hitTestObjectMm(o, rawMm, tol, graphConfig));
      if (hit) {
        g.erasedIds.add(hit.id);
        onPreviewObjectsChange(objects.filter((o) => !g.erasedIds.has(o.id)));
      }
      return;
    }

    if (g.kind === 'select-rect' || g.kind === 'erase-rect' || g.kind === 'draw-text-box') {
      g.currMm = rawMm;
      setMarqueeRectMm({
        minX: Math.min(g.startMm.xMm, rawMm.xMm),
        minY: Math.min(g.startMm.yMm, rawMm.yMm),
        maxX: Math.max(g.startMm.xMm, rawMm.xMm),
        maxY: Math.max(g.startMm.yMm, rawMm.yMm),
        isErase: g.kind === 'erase-rect',
      });
      return;
    }

    if (g.kind === 'select-lasso' || g.kind === 'erase-lasso') {
      const prev = g.pointsMm[g.pointsMm.length - 1];
      if (!prev || Math.hypot(rawMm.xMm - prev.xMm, rawMm.yMm - prev.yMm) >= 1) {
        g.pointsMm.push(rawMm);
        setLassoPointsMm({
          pts: [...g.pointsMm],
          isErase: g.kind === 'erase-lasso',
        });
      }
      return;
    }

    if (g.kind === 'draw-shape') {
      const allowRuler =
        g.shapeType === 'line' ||
        g.shapeType === 'arrow' ||
        g.shapeType === 'double-arrow';
      const snapped = snapForDrawing(rawMm, allowRuler, e.altKey);
      g.currMm = snapped;
      onDraftShapeChange(
        buildDraggedShape(g.shapeType, g.anchorSpace, g.startMm, snapped, e.shiftKey),
      );
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>, cancelled: boolean) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    e.stopPropagation();

    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    gestureRef.current = null;
    markCanvasGestureEnd();
    setPreviewBoundsOverride(null);
    onPreviewObjectsChange(null);
    onDraftShapeChange(null);
    setMarqueeRectMm(null);
    setLassoPointsMm(null);

    if (cancelled) return;

    if (g.kind === 'move' || g.kind === 'resize' || g.kind === 'rotate') {
      if (g.moved) {
        const label =
          g.kind === 'move'
            ? 'Move selection'
            : g.kind === 'resize'
              ? 'Resize selection'
              : 'Rotate selection';
        updatePageObjects(pageId, label, g.origObjects, g.latestObjects);
      }
      return;
    }

    if (g.kind === 'erase-object') {
      if (g.erasedIds.size > 0) {
        deletePageObjects(pageId, 'Erase object', Array.from(g.erasedIds));
      }
      return;
    }

    if (g.kind === 'erase-rect') {
      const rect = {
        minX: Math.min(g.startMm.xMm, g.currMm.xMm),
        minY: Math.min(g.startMm.yMm, g.currMm.yMm),
        maxX: Math.max(g.startMm.xMm, g.currMm.xMm),
        maxY: Math.max(g.startMm.yMm, g.currMm.yMm),
      };
      const hitIds = objects
        .filter((o) => !o.locked && doesObjectIntersectRectMm(o, rect, graphConfig))
        .map((o) => o.id);
      if (hitIds.length > 0) {
        deletePageObjects(pageId, 'Rectangle erase', hitIds);
      }
      return;
    }

    if (g.kind === 'erase-lasso') {
      if (g.pointsMm.length >= 3) {
        const hitIds = objects
          .filter((o) => !o.locked && doesObjectIntersectLassoMm(o, g.pointsMm, graphConfig))
          .map((o) => o.id);
        if (hitIds.length > 0) {
          deletePageObjects(pageId, 'Lasso erase', hitIds);
        }
      }
      return;
    }

    if (g.kind === 'select-rect') {
      const rect = {
        minX: Math.min(g.startMm.xMm, g.currMm.xMm),
        minY: Math.min(g.startMm.yMm, g.currMm.yMm),
        maxX: Math.max(g.startMm.xMm, g.currMm.xMm),
        maxY: Math.max(g.startMm.yMm, g.currMm.yMm),
      };
      const rawHitIds = objects
        .filter((o) => doesObjectIntersectRectMm(o, rect, graphConfig))
        .map((o) => o.id);
      const expanded = expandGroupedIds(rawHitIds);
      const finalIds = g.additive
        ? Array.from(new Set([...selectedObjectIds, ...expanded]))
        : expanded;
      setSelectedObjectIds(finalIds);
      return;
    }

    if (g.kind === 'select-lasso') {
      if (g.pointsMm.length >= 3) {
        const rawHitIds = objects
          .filter((o) => doesObjectIntersectLassoMm(o, g.pointsMm, graphConfig))
          .map((o) => o.id);
        const expanded = expandGroupedIds(rawHitIds);
        const finalIds = g.additive
          ? Array.from(new Set([...selectedObjectIds, ...expanded]))
          : expanded;
        setSelectedObjectIds(finalIds);
      }
      return;
    }

    if (g.kind === 'draw-text-box') {
      const x1 = Math.min(g.startMm.xMm, g.currMm.xMm);
      const y1 = Math.min(g.startMm.yMm, g.currMm.yMm);
      const dragW = Math.abs(g.currMm.xMm - g.startMm.xMm);
      const dragH = Math.abs(g.currMm.yMm - g.startMm.yMm);
      const widthMm = dragW >= 8 ? dragW : 44;
      const heightMm = dragH >= 6 ? dragH : 12;
      const space = resolveAnchorSpace();
      const anchorPt = pageMmToAnchor({ xMm: x1, yMm: y1 }, space, graphConfig);
      const newText: TextObject = {
        id: makeId('txt'),
        kind: 'text',
        zIndex: objects.length + 1,
        createdAt: new Date().toISOString(),
        anchorSpace: space,
        x: anchorPt.x,
        y: anchorPt.y,
        widthMm: Number(widthMm.toFixed(2)),
        heightMm: Number(heightMm.toFixed(2)),
        text: 'Text',
        fontSizeMm: shapeSettings.fontSizeMm,
        color: shapeSettings.strokeColor,
        backgroundColor: null,
        opacity: shapeSettings.opacity,
      };
      addPageObjects(pageId, 'Add text box', [newText]);
      setSelectedObjectIds([newText.id]);
      setActiveTool('interact');
      setEditingTextId(newText.id);
      return;
    }

    if (g.kind === 'draw-shape') {
      const span = Math.hypot(g.currMm.xMm - g.startMm.xMm, g.currMm.yMm - g.startMm.yMm);
      if (span < 1.5) return;
      const shape = buildDraggedShape(
        g.shapeType,
        g.anchorSpace,
        g.startMm,
        g.currMm,
        e.shiftKey,
      );
      addPageObjects(pageId, `Draw ${g.shapeType}`, [shape]);
    }
  };

  // Screen helper for selection handles and interactive hit targets
  const toScreen = (mm: MmPoint) => mmToScreen(mm, view);
  const scaleToCssPx = view.pxPerMm * view.zoom;

  const selTopLeft = selectionBounds
    ? toScreen({ xMm: selectionBounds.minX, yMm: selectionBounds.minY })
    : null;
  const selBottomRight = selectionBounds
    ? toScreen({ xMm: selectionBounds.maxX, yMm: selectionBounds.maxY })
    : null;

  const handlePositions: Array<{ id: ResizeHandleId; x: number; y: number; cursor: string }> =
    selTopLeft && selBottomRight
      ? [
          { id: 'nw', x: selTopLeft.xPx, y: selTopLeft.yPx, cursor: 'nwse-resize' },
          { id: 'n', x: (selTopLeft.xPx + selBottomRight.xPx) / 2, y: selTopLeft.yPx, cursor: 'ns-resize' },
          { id: 'ne', x: selBottomRight.xPx, y: selTopLeft.yPx, cursor: 'nesw-resize' },
          { id: 'e', x: selBottomRight.xPx, y: (selTopLeft.yPx + selBottomRight.yPx) / 2, cursor: 'ew-resize' },
          { id: 'se', x: selBottomRight.xPx, y: selBottomRight.yPx, cursor: 'nwse-resize' },
          { id: 's', x: (selTopLeft.xPx + selBottomRight.xPx) / 2, y: selBottomRight.yPx, cursor: 'ns-resize' },
          { id: 'sw', x: selTopLeft.xPx, y: selBottomRight.yPx, cursor: 'nesw-resize' },
          { id: 'w', x: selTopLeft.xPx, y: (selTopLeft.yPx + selBottomRight.yPx) / 2, cursor: 'ew-resize' },
        ]
      : [];

  // Inline editor box screen position
  const editEditorStyle = useMemo(() => {
    if (!editingTextObj) return null;
    const posMm = anchorToPageMm(
      { x: editingTextObj.x, y: editingTextObj.y },
      editingTextObj.anchorSpace,
      graphConfig,
    );
    const tl = mmToScreen(posMm, view);
    const wPx = Math.max(90, editingTextObj.widthMm * scaleToCssPx);
    const hPx = Math.max(36, editingTextObj.heightMm * scaleToCssPx);
    return {
      left: `${tl.xPx}px`,
      top: `${tl.yPx}px`,
      width: `${wPx}px`,
      height: `${hPx}px`,
      fontSize: `${Math.max(11, editingTextObj.fontSizeMm * scaleToCssPx)}px`,
    };
  }, [editingTextObj, graphConfig, scaleToCssPx, view]);

  // Render transparent SVG hit targets for click selection (shapes, text, ink strokes)
  const renderClickHitTarget = (obj: PageObject) => {
    if (activeTool !== 'interact' || selectionMode !== 'click' || spacePanActive) return null;

    if (obj.kind === 'text' || obj.kind === 'image') {
      const pos = anchorToPageMm({ x: obj.x, y: obj.y }, obj.anchorSpace, graphConfig);
      const tl = toScreen(pos);
      const w = Math.max(24, obj.widthMm * scaleToCssPx);
      const h = Math.max(18, obj.heightMm * scaleToCssPx);
      return (
        <rect
          key={`hit-${obj.id}`}
          x={tl.xPx}
          y={tl.yPx}
          width={w}
          height={h}
          fill="transparent"
          className={`pointer-events-auto ${obj.locked ? 'cursor-pointer' : 'cursor-move'}`}
          onDoubleClick={(e) => {
            if (obj.kind !== 'text' || obj.locked) return;
            e.stopPropagation();
            setSelectedObjectIds([obj.id]);
            setEditingTextId(obj.id);
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
            e.stopPropagation();
            const rawMm = getRawPaperMm(e.clientX, e.clientY);
            if (!rawMm) return;
            const objsToMove = selectByHit(obj, e.shiftKey);
            startMoveSelection(e, rawMm, objsToMove);
          }}
        />
      );
    }

    if (obj.kind === 'stroke' || obj.kind === 'shape') {
      const box = getObjectBoundsMm(obj, graphConfig);
      if (!box) return null;
      const tl = toScreen({ xMm: box.minX, yMm: box.minY });
      const br = toScreen({ xMm: box.maxX, yMm: box.maxY });

      // For thin lines/strokes, use a stroke path if it's a stroke/line, else box
      if (obj.kind === 'stroke') {
        const d = obj.points
          .map((p, idx) => {
            const s = toScreen({ xMm: p.xMm, yMm: p.yMm });
            return `${idx === 0 ? 'M' : 'L'} ${s.xPx.toFixed(1)} ${s.yPx.toFixed(1)}`;
          })
          .join(' ');
        return (
          <path
            key={`hit-${obj.id}`}
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(14, (obj as InkStrokeObject).widthMm * scaleToCssPx + 10)}
            strokeLinecap="round"
            className={`pointer-events-auto ${obj.locked ? 'cursor-pointer' : 'cursor-move'}`}
            onPointerDown={(e) => {
              if (e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
              e.stopPropagation();
              const rawMm = getRawPaperMm(e.clientX, e.clientY);
              if (!rawMm) return;
              const objsToMove = selectByHit(obj, e.shiftKey);
              startMoveSelection(e, rawMm, objsToMove);
            }}
          />
        );
      }

      if (
        (obj.shapeType === 'line' ||
          obj.shapeType === 'arrow' ||
          obj.shapeType === 'double-arrow' ||
          obj.shapeType === 'axis-x-ruled' ||
          obj.shapeType === 'axis-y-ruled') &&
        obj.points.length >= 2
      ) {
        const p1 = toScreen(anchorToPageMm(obj.points[0], obj.anchorSpace, graphConfig));
        const p2 = toScreen(anchorToPageMm(obj.points[1], obj.anchorSpace, graphConfig));
        return (
          <line
            key={`hit-${obj.id}`}
            x1={p1.xPx}
            y1={p1.yPx}
            x2={p2.xPx}
            y2={p2.yPx}
            stroke="transparent"
            strokeWidth={16}
            className={`pointer-events-auto ${obj.locked ? 'cursor-pointer' : 'cursor-move'}`}
            onPointerDown={(e) => {
              if (e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
              e.stopPropagation();
              const rawMm = getRawPaperMm(e.clientX, e.clientY);
              if (!rawMm) return;
              const objsToMove = selectByHit(obj, e.shiftKey);
              startMoveSelection(e, rawMm, objsToMove);
            }}
          />
        );
      }

      return (
        <rect
          key={`hit-${obj.id}`}
          x={tl.xPx - 4}
          y={tl.yPx - 4}
          width={Math.max(12, br.xPx - tl.xPx + 8)}
          height={Math.max(12, br.yPx - tl.yPx + 8)}
          fill="transparent"
          className={`pointer-events-auto ${obj.locked ? 'cursor-pointer' : 'cursor-move'}`}
          onPointerDown={(e) => {
            if (e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
            e.stopPropagation();
            const rawMm = getRawPaperMm(e.clientX, e.clientY);
            if (!rawMm) return;
            const objsToMove = selectByHit(obj, e.shiftKey);
            startMoveSelection(e, rawMm, objsToMove);
          }}
        />
      );
    }

    return null;
  };

  // Maths status prompt banner
  const mathsPromptText = useMemo(() => {
    if (activeTool !== 'maths-tool') return null;
    switch (activeMathsTool) {
      case 'rule-x-axis':
        return 'Drag horizontally to rule an X-axis';
      case 'rule-y-axis':
        return 'Drag vertically to rule a Y-axis';
      case 'parallel':
        return mathsRefLine
          ? 'Parallel line: Click where the parallel line should pass through (Esc to reset)'
          : 'Parallel line: Click an existing line or axis first';
      case 'perpendicular':
        return mathsRefLine
          ? 'Perpendicular line: Click a point to drop a 90° perpendicular (Esc to reset)'
          : 'Perpendicular line: Click a reference line or axis first';
      case 'projection':
        return 'Click any point to draw dashed projections to both axes';
      case 'coordinate-label':
        return 'Click a point or grid intersection to place a (x, y) coordinate label';
      case 'intercept-mark':
        return 'Click along the X or Y axis to mark an intercept';
      case 'angle-mark':
        return anglePointsMm.length === 0
          ? 'Angle mark: Click 1st ray point (A)'
          : anglePointsMm.length === 1
            ? 'Angle mark: Click the vertex (B)'
            : 'Angle mark: Click 2nd ray point (C)';
    }
  }, [activeMathsTool, activeTool, anglePointsMm.length, mathsRefLine]);

  return (
    <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden">
      <svg
        ref={svgRef}
        width={cssWidth}
        height={cssHeight}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={(e) => handleSvgPointerUp(e, false)}
        onPointerCancel={(e) => handleSvgPointerUp(e, true)}
        className={`block h-full w-full ${
          overlayCapturesBackground
            ? activeTool === 'text'
              ? 'pointer-events-auto cursor-text touch-none'
              : 'pointer-events-auto cursor-crosshair touch-none'
            : 'pointer-events-none'
        }`}
      >
        {/* Object hit targets for click selection */}
        {objects.map(renderClickHitTarget)}

        {/* Active selection bounding box, move body, 8 resize handles + rotate handle */}
        {activeTool === 'interact' && !spacePanActive && selTopLeft && selBottomRight && (
          <g>
            <rect
              x={selTopLeft.xPx}
              y={selTopLeft.yPx}
              width={Math.max(4, selBottomRight.xPx - selTopLeft.xPx)}
              height={Math.max(4, selBottomRight.yPx - selTopLeft.yPx)}
              fill={allLockedSelection ? 'rgba(180, 83, 9, 0.06)' : 'rgba(31, 95, 191, 0.05)'}
              stroke={allLockedSelection ? '#B45309' : palette.accent}
              strokeWidth={1.6}
              strokeDasharray="5 3"
              className={`pointer-events-auto ${allLockedSelection ? 'cursor-default' : 'cursor-move'}`}
              onPointerDown={(e) => {
                if (e.button !== 0 || (e.buttons & 2) !== 0 || e.altKey) return;
                e.stopPropagation();
                if (allLockedSelection) return;
                const rawMm = getRawPaperMm(e.clientX, e.clientY);
                if (!rawMm) return;
                startMoveSelection(e, rawMm, selectedObjectsOnPage);
              }}
            />

            {hasLockedSelection && (
              <g
                transform={`translate(${selTopLeft.xPx}, ${Math.max(4, selTopLeft.yPx - 20)})`}
                className="pointer-events-none"
              >
                <rect x={0} y={0} width={54} height={16} rx={3} fill="#B45309" />
                <Lock x={4} y={2.5} width={10} height={10} color="#FFFFFF" />
                <text
                  x={17}
                  y={11.5}
                  fontSize={10}
                  fontWeight={700}
                  fill="#FFFFFF"
                >
                  Locked
                </text>
              </g>
            )}

            {!allLockedSelection && (
              <>
                {/* Rotation stem + handle */}
                <line
                  x1={(selTopLeft.xPx + selBottomRight.xPx) / 2}
                  y1={selTopLeft.yPx}
                  x2={(selTopLeft.xPx + selBottomRight.xPx) / 2}
                  y2={selTopLeft.yPx - 22}
                  stroke={palette.accent}
                  strokeWidth={1.4}
                  className="pointer-events-none"
                />
                <g
                  transform={`translate(${(selTopLeft.xPx + selBottomRight.xPx) / 2}, ${selTopLeft.yPx - 24})`}
                  className="pointer-events-auto cursor-grab active:cursor-grabbing"
                  onPointerDown={startRotateSelection}
                >
                  <circle
                    cx={0}
                    cy={0}
                    r={10}
                    fill={palette.surfaceBg}
                    stroke={palette.accent}
                    strokeWidth={1.8}
                  />
                  <RotateCw
                    x={-7}
                    y={-7}
                    width={14}
                    height={14}
                    color={palette.accent}
                    className="pointer-events-none"
                  />
                </g>

                {/* 8 Resize handles */}
                {handlePositions.map((h) => (
                  <rect
                    key={h.id}
                    x={h.x - 5}
                    y={h.y - 5}
                    width={10}
                    height={10}
                    rx={1.5}
                    fill={palette.surfaceBg}
                    stroke={palette.accent}
                    strokeWidth={1.8}
                    style={{ cursor: h.cursor }}
                    className="pointer-events-auto"
                    onPointerDown={(e) => startResizeSelection(e, h.id)}
                  />
                ))}
              </>
            )}
          </g>
        )}

        {/* Rectangle Marquee (select or erase) */}
        {marqueeRectMm &&
          (() => {
            const tl = toScreen({ xMm: marqueeRectMm.minX, yMm: marqueeRectMm.minY });
            const br = toScreen({ xMm: marqueeRectMm.maxX, yMm: marqueeRectMm.maxY });
            const color = marqueeRectMm.isErase ? '#D9534F' : palette.accent;
            return (
              <rect
                x={tl.xPx}
                y={tl.yPx}
                width={Math.max(1, br.xPx - tl.xPx)}
                height={Math.max(1, br.yPx - tl.yPx)}
                fill={marqueeRectMm.isErase ? 'rgba(217, 83, 79, 0.12)' : `${palette.accent}1A`}
                stroke={color}
                strokeWidth={1.6}
                strokeDasharray="5 3"
                className="pointer-events-none"
              />
            );
          })()}

        {/* Freehand Lasso (select or erase) */}
        {lassoPointsMm && lassoPointsMm.pts.length >= 2 && (
          <polygon
            points={lassoPointsMm.pts
              .map((p) => {
                const s = toScreen(p);
                return `${s.xPx.toFixed(1)},${s.yPx.toFixed(1)}`;
              })
              .join(' ')}
            fill={lassoPointsMm.isErase ? 'rgba(217, 83, 79, 0.12)' : `${palette.accent}1A`}
            stroke={lassoPointsMm.isErase ? '#D9534F' : palette.accent}
            strokeWidth={1.6}
            strokeDasharray="5 3"
            className="pointer-events-none"
          />
        )}

        {/* Multi-click vertex markers */}
        {multiPointsMm.map((pt, idx) => {
          const s = toScreen(pt);
          return (
            <circle
              key={idx}
              cx={s.xPx}
              cy={s.yPx}
              r={4}
              fill={idx === 0 ? palette.accent : palette.surfaceBg}
              stroke={palette.accent}
              strokeWidth={1.8}
              className="pointer-events-none"
            />
          );
        })}

        {/* Angle click markers */}
        {anglePointsMm.map((pt, idx) => {
          const s = toScreen(pt);
          return (
            <circle
              key={`ang-${idx}`}
              cx={s.xPx}
              cy={s.yPx}
              r={4.5}
              fill={palette.accent}
              stroke={palette.paperBg}
              strokeWidth={1.5}
              className="pointer-events-none"
            />
          );
        })}
      </svg>

      {/* Inline Text Editor overlay */}
      {editingTextObj && editEditorStyle && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute z-30 flex flex-col gap-1"
          style={{ left: editEditorStyle.left, top: editEditorStyle.top }}
        >
          <textarea
            autoFocus
            value={textDraftValue}
            onChange={(e) => setTextDraftValue(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') {
                e.preventDefault();
                commitTextEdit(false);
              } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                commitTextEdit(true);
              }
            }}
            onBlur={() => commitTextEdit(true)}
            aria-label="Edit text box content"
            className="resize rounded border-2 p-1.5 font-semibold shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-accent)]"
            style={{
              width: editEditorStyle.width,
              minHeight: editEditorStyle.height,
              fontSize: editEditorStyle.fontSize,
              lineHeight: 1.3,
              backgroundColor: editingTextObj.backgroundColor ?? palette.paperBg,
              borderColor: palette.accent,
              color: editingTextObj.color,
            }}
          />
          <div className="flex gap-1 self-end">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                commitTextEdit(true);
              }}
              className="inline-flex min-h-[28px] items-center gap-1 rounded px-2 text-[11px] font-bold shadow-xs"
              style={{ backgroundColor: palette.accent, color: palette.accentContrast }}
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              Done
            </button>
          </div>
        </div>
      )}

      {/* Multi-click finish bar for Polyline / Curve / Polygon */}
      {activeTool === 'shape' &&
        isMultiClickShape(shapeSettings.shapeType) &&
        multiPointsMm.length >= 2 && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded border px-3 py-1.5 text-xs font-bold shadow-md"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
              color: palette.textPrimary,
            }}
          >
            <span>{multiPointsMm.length} vertices placed</span>
            <button
              type="button"
              onClick={commitMultiClickShape}
              className="inline-flex min-h-[32px] items-center gap-1 rounded px-2.5 font-bold"
              style={{ backgroundColor: palette.accent, color: palette.accentContrast }}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Finish
            </button>
            <button
              type="button"
              onClick={() => {
                setMultiPointsMm([]);
                onDraftShapeChange(null);
              }}
              className="inline-flex min-h-[32px] items-center gap-1 rounded border px-2"
              style={{ borderColor: palette.borderColor }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </button>
          </div>
        )}

      {/* Quiet Maths Tool instruction / snap indicator */}
      {(mathsPromptText || snapBadge) && (
        <div
          className="pointer-events-none absolute bottom-3 left-3 z-20 rounded border px-2.5 py-1 text-[11px] font-bold shadow-xs"
          style={{
            backgroundColor: `${palette.surfaceBg}EB`,
            borderColor: palette.borderColor,
            color: palette.textPrimary,
          }}
        >
          {mathsPromptText ?? snapBadge}
          {mathsPromptText && snapBadge ? ` · ${snapBadge}` : ''}
        </div>
      )}
    </div>
  );
}
