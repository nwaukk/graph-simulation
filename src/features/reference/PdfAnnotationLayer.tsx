import { useMemo, useRef, useState } from 'react';
import { Check, MessageSquare, StickyNote, Trash2, X } from 'lucide-react';
import {
  COMMENT_PIN_RADIUS_PT,
  createPdfPageTransform,
  doesPdfAnnotationIntersectLasso,
  getPdfAnnotationBoundsPdf,
  getPdfInkOutlinePolygon,
  hitTestPdfAnnotation,
  normalizePdfRotation,
  STICKY_NOTE_SIZE_PT,
  translatePdfAnnotation,
  triangleVerticesForShapePdf,
} from '../../core/pdfCoordinates';
import { shouldAcceptInkPointer } from '../../core/ink';
import type {
  PdfAnnotation,
  PdfCommentAnnotation,
  PdfLineAnnotation,
  PdfPoint,
  PdfRotationDeg,
  PdfShapeAnnotation,
  PdfStickyNoteAnnotation,
  PdfStrokeAnnotation,
  PdfTextAnnotation,
} from '../../core/types';
import { useAppStore } from '../../state/useAppStore';

interface PdfAnnotationLayerProps {
  pageNumber: number;
  viewBox: [number, number, number, number];
  zoom: number;
  effectiveRotation: PdfRotationDeg;
  annotations: PdfAnnotation[];
  allAnnotationsCountForComments: number;
}

function polygonToViewportPath(
  poly: PdfPoint[],
  toVp: (pt: PdfPoint) => { x: number; y: number },
): string {
  if (poly.length === 0) return '';
  const first = toVp(poly[0]);
  const parts = [`M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`];
  for (let i = 1; i < poly.length; i++) {
    const p = toVp(poly[i]);
    parts.push(`L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

export function PdfAnnotationLayer({
  pageNumber,
  viewBox,
  zoom,
  effectiveRotation,
  annotations,
  allAnnotationsCountForComments,
}: PdfAnnotationLayerProps) {
  const pdfTool = useAppStore((s) => s.pdfTool);
  const pdfShapeType = useAppStore((s) => s.pdfShapeType);
  const pdfStrokeColor = useAppStore((s) => s.pdfStrokeColor);
  const pdfHighlighterColor = useAppStore((s) => s.pdfHighlighterColor);
  const pdfStickyColor = useAppStore((s) => s.pdfStickyColor);
  const pdfStrokeWidthPt = useAppStore((s) => s.pdfStrokeWidthPt);
  const pdfStrokeOpacity = useAppStore((s) => s.pdfStrokeOpacity);
  const pdfFontSizePt = useAppStore((s) => s.pdfFontSizePt);
  const pdfSelectedIds = useAppStore((s) => s.pdfSelectedAnnotationIds);
  const pdfActiveCommentId = useAppStore((s) => s.pdfActiveCommentId);
  const pdfEditingId = useAppStore((s) => s.pdfEditingAnnotationId);

  const setPdfTool = useAppStore((s) => s.setPdfTool);
  const setPdfSelectedIds = useAppStore((s) => s.setPdfSelectedAnnotationIds);
  const setPdfActiveCommentId = useAppStore((s) => s.setPdfActiveCommentId);
  const setPdfEditingId = useAppStore((s) => s.setPdfEditingAnnotationId);
  const addPdfAnnotation = useAppStore((s) => s.addPdfAnnotation);
  const updatePdfAnnotation = useAppStore((s) => s.updatePdfAnnotation);
  const replacePdfAnnotations = useAppStore((s) => s.replacePdfAnnotations);
  const deletePdfAnnotations = useAppStore((s) => s.deletePdfAnnotations);
  const referenceDoc = useAppStore((s) => s.referenceDoc);
  const inkSettings = useAppStore((s) => s.inkSettings);

  const layerRef = useRef<HTMLDivElement | null>(null);

  const pageTransform = useMemo(
    () => createPdfPageTransform(viewBox, zoom, effectiveRotation),
    [effectiveRotation, viewBox, zoom],
  );

  const [draftStroke, setDraftStroke] = useState<PdfStrokeAnnotation | null>(null);
  const [draftLine, setDraftLine] = useState<PdfLineAnnotation | null>(null);
  const [draftShape, setDraftShape] = useState<PdfShapeAnnotation | null>(null);
  const [draftLasso, setDraftLasso] = useState<PdfPoint[] | null>(null);
  const [hoverEraserPt, setHoverEraserPt] = useState<{ x: number; y: number } | null>(null);

  const dragSessionRef = useRef<{
    pointerId: number;
    mode: 'stroke' | 'line' | 'shape' | 'lasso' | 'move-selected' | 'eraser';
    startPdf: PdfPoint;
    lastPdf: PdfPoint;
    initialAllAnnots: PdfAnnotation[];
    movingIds: Set<string>;
    erasedIds: Set<string>;
    didMove: boolean;
  } | null>(null);

  const maxZIndex = useMemo(
    () => annotations.reduce((acc, a) => Math.max(acc, a.zIndex), 0),
    [annotations],
  );

  const toLocalViewport = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(rect.width, clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, clientY - rect.top)),
    };
  };

  const selectedSet = useMemo(() => new Set(pdfSelectedIds), [pdfSelectedIds]);

  const selectionOverlayRect = useMemo(() => {
    if (pdfSelectedIds.length === 0) return null;
    const selectedItems = annotations.filter((a) => selectedSet.has(a.id));
    if (selectedItems.length === 0) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const item of selectedItems) {
      const b = getPdfAnnotationBoundsPdf(item);
      const corners = [
        pageTransform.pdfToViewport({ x: b.minX, y: b.minY }),
        pageTransform.pdfToViewport({ x: b.maxX, y: b.minY }),
        pageTransform.pdfToViewport({ x: b.minX, y: b.maxY }),
        pageTransform.pdfToViewport({ x: b.maxX, y: b.maxY }),
      ];
      for (const c of corners) {
        if (c.x < minX) minX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.x > maxX) maxX = c.x;
        if (c.y > maxY) maxY = c.y;
      }
    }
    if (!Number.isFinite(minX)) return null;
    return {
      x: minX - 4,
      y: minY - 4,
      width: Math.max(12, maxX - minX + 8),
      height: Math.max(12, maxY - minY + 8),
    };
  }, [annotations, pageTransform, pdfSelectedIds.length, selectedSet]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.buttons & 2) !== 0) return;
    if (pdfTool === 'text-select' || pdfTool === 'hand') return;
    // Ignore secondary finger contacts (palm resting alongside stylus/finger)
    if (e.pointerType === 'touch' && !e.isPrimary) return;
    // Respect stylus-only palm rejection for marking, drawing, and erasing tools
    if (
      (pdfTool === 'pen' ||
        pdfTool === 'pencil' ||
        pdfTool === 'highlighter' ||
        pdfTool === 'line' ||
        pdfTool === 'arrow' ||
        pdfTool === 'shape' ||
        pdfTool === 'eraser') &&
      !shouldAcceptInkPointer(e.pointerType, inkSettings)
    ) {
      return;
    }
    // Do not intercept clicks inside open textboxes/sticky-notes/popovers
    const target = e.target as HTMLElement;
    if (target.closest('[data-pdf-interactive="true"]')) return;

    e.preventDefault();
    const vp = toLocalViewport(e.clientX, e.clientY);
    const pdfPt = pageTransform.viewportToPdf(vp);
    pdfPt.pressure = e.pressure > 0 ? e.pressure : 0.5;
    const now = new Date().toISOString();

    if (pdfTool === 'text') {
      const id = `pdf-txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const item: PdfTextAnnotation = {
        id,
        kind: 'text',
        pageNumber,
        zIndex: maxZIndex + 1,
        createdAt: now,
        updatedAt: now,
        x: pdfPt.x,
        y: pdfPt.y,
        widthPt: 150,
        text: '',
        fontSizePt: pdfFontSizePt,
        color: pdfStrokeColor,
        backgroundColor: '#FEFEFC',
        originRotDeg: effectiveRotation,
      };
      addPdfAnnotation(item);
      setPdfSelectedIds([id]);
      setPdfEditingId(id);
      setPdfTool('select');
      return;
    }

    if (pdfTool === 'sticky-note') {
      const id = `pdf-sticky-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const item: PdfStickyNoteAnnotation = {
        id,
        kind: 'sticky-note',
        pageNumber,
        zIndex: maxZIndex + 1,
        createdAt: now,
        updatedAt: now,
        x: pdfPt.x,
        y: pdfPt.y,
        text: '',
        color: pdfStickyColor,
        expanded: true,
        originRotDeg: effectiveRotation,
      };
      addPdfAnnotation(item);
      setPdfSelectedIds([id]);
      setPdfEditingId(id);
      setPdfTool('select');
      return;
    }

    if (pdfTool === 'comment') {
      const existingComments =
        referenceDoc?.annotations.filter((a) => a.kind === 'comment').length ??
        allAnnotationsCountForComments;
      const id = `pdf-comment-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const item: PdfCommentAnnotation = {
        id,
        kind: 'comment',
        pageNumber,
        zIndex: maxZIndex + 1,
        createdAt: now,
        updatedAt: now,
        x: pdfPt.x,
        y: pdfPt.y,
        numberLabel: existingComments + 1,
        author: 'Notes',
        text: '',
        resolved: false,
        color: pdfStrokeColor,
        originRotDeg: effectiveRotation,
      };
      addPdfAnnotation(item);
      setPdfSelectedIds([id]);
      setPdfActiveCommentId(id);
      setPdfEditingId(id);
      setPdfTool('select');
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (pdfTool === 'select') {
      setPdfEditingId(null);
      setPdfActiveCommentId(null);
      const hitRadius = Math.max(6, 10 / Math.max(0.3, zoom));
      const hit = [...annotations]
        .sort((a, b) => b.zIndex - a.zIndex)
        .find((a) => hitTestPdfAnnotation(a, pdfPt, hitRadius));

      if (!hit) {
        setPdfSelectedIds([]);
        dragSessionRef.current = null;
        return;
      }

      const nextSelected = selectedSet.has(hit.id) ? pdfSelectedIds : [hit.id];
      if (!selectedSet.has(hit.id)) {
        setPdfSelectedIds(nextSelected);
      }

      dragSessionRef.current = {
        pointerId: e.pointerId,
        mode: 'move-selected',
        startPdf: pdfPt,
        lastPdf: pdfPt,
        initialAllAnnots: referenceDoc?.annotations ?? annotations,
        movingIds: new Set(nextSelected),
        erasedIds: new Set(),
        didMove: false,
      };
      return;
    }

    if (pdfTool === 'lasso') {
      setDraftLasso([pdfPt]);
      dragSessionRef.current = {
        pointerId: e.pointerId,
        mode: 'lasso',
        startPdf: pdfPt,
        lastPdf: pdfPt,
        initialAllAnnots: referenceDoc?.annotations ?? annotations,
        movingIds: new Set(),
        erasedIds: new Set(),
        didMove: false,
      };
      return;
    }

    if (pdfTool === 'eraser') {
      const hitRadius = Math.max(8, 12 / Math.max(0.3, zoom));
      const hitIds = annotations
        .filter((a) => hitTestPdfAnnotation(a, pdfPt, hitRadius))
        .map((a) => a.id);
      const erasedSet = new Set(hitIds);
      dragSessionRef.current = {
        pointerId: e.pointerId,
        mode: 'eraser',
        startPdf: pdfPt,
        lastPdf: pdfPt,
        initialAllAnnots: referenceDoc?.annotations ?? annotations,
        movingIds: new Set(),
        erasedIds: erasedSet,
        didMove: false,
      };
      if (erasedSet.size > 0 && referenceDoc) {
        replacePdfAnnotations(
          referenceDoc.annotations.filter((a) => !erasedSet.has(a.id)),
          true,
        );
      }
      return;
    }

    if (pdfTool === 'pen' || pdfTool === 'pencil' || pdfTool === 'highlighter') {
      const stroke: PdfStrokeAnnotation = {
        id: `pdf-${pdfTool}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: pdfTool,
        pageNumber,
        zIndex: maxZIndex + 1,
        createdAt: now,
        updatedAt: now,
        points: [pdfPt],
        color: pdfTool === 'highlighter' ? pdfHighlighterColor : pdfStrokeColor,
        widthPt:
          pdfTool === 'highlighter'
            ? Math.max(12, pdfStrokeWidthPt * 5)
            : pdfTool === 'pencil'
              ? Math.max(1.2, pdfStrokeWidthPt * 0.72)
              : pdfStrokeWidthPt,
        opacity:
          pdfTool === 'highlighter'
            ? 0.34
            : pdfTool === 'pencil'
              ? Math.max(0.15, Number((pdfStrokeOpacity * 0.78).toFixed(2)))
              : Math.max(0.15, Math.min(1, pdfStrokeOpacity)),
      };
      setDraftStroke(stroke);
      dragSessionRef.current = {
        pointerId: e.pointerId,
        mode: 'stroke',
        startPdf: pdfPt,
        lastPdf: pdfPt,
        initialAllAnnots: [],
        movingIds: new Set(),
        erasedIds: new Set(),
        didMove: false,
      };
      return;
    }

    if (pdfTool === 'line' || pdfTool === 'arrow') {
      const line: PdfLineAnnotation = {
        id: `pdf-${pdfTool}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: pdfTool,
        pageNumber,
        zIndex: maxZIndex + 1,
        createdAt: now,
        updatedAt: now,
        start: pdfPt,
        end: pdfPt,
        color: pdfStrokeColor,
        widthPt: pdfStrokeWidthPt,
        opacity: 0.98,
      };
      setDraftLine(line);
      dragSessionRef.current = {
        pointerId: e.pointerId,
        mode: 'line',
        startPdf: pdfPt,
        lastPdf: pdfPt,
        initialAllAnnots: [],
        movingIds: new Set(),
        erasedIds: new Set(),
        didMove: false,
      };
      return;
    }

    if (pdfTool === 'shape') {
      const shape: PdfShapeAnnotation = {
        id: `pdf-shape-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'shape',
        shapeType: pdfShapeType,
        pageNumber,
        zIndex: maxZIndex + 1,
        createdAt: now,
        updatedAt: now,
        x: pdfPt.x,
        y: pdfPt.y,
        width: 1,
        height: 1,
        color: pdfStrokeColor,
        fillColor: null,
        widthPt: pdfStrokeWidthPt,
        opacity: 0.96,
        originRotDeg: effectiveRotation,
      };
      setDraftShape(shape);
      dragSessionRef.current = {
        pointerId: e.pointerId,
        mode: 'shape',
        startPdf: pdfPt,
        lastPdf: pdfPt,
        initialAllAnnots: [],
        movingIds: new Set(),
        erasedIds: new Set(),
        didMove: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const vp = toLocalViewport(e.clientX, e.clientY);
    if (pdfTool === 'eraser') {
      setHoverEraserPt(vp);
    } else if (hoverEraserPt) {
      setHoverEraserPt(null);
    }

    const ds = dragSessionRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;

    const pdfPt = pageTransform.viewportToPdf(vp);
    pdfPt.pressure = e.pressure > 0 ? e.pressure : 0.5;

    if (ds.mode === 'stroke' && draftStroke) {
      const prev = draftStroke.points[draftStroke.points.length - 1];
      if (!prev || Math.hypot(pdfPt.x - prev.x, pdfPt.y - prev.y) >= 1.1) {
        setDraftStroke({
          ...draftStroke,
          points: [...draftStroke.points, pdfPt],
        });
      }
      return;
    }

    if (ds.mode === 'line' && draftLine) {
      setDraftLine({
        ...draftLine,
        end: pdfPt,
      });
      return;
    }

    if (ds.mode === 'shape' && draftShape) {
      setDraftShape({
        ...draftShape,
        x: Math.min(ds.startPdf.x, pdfPt.x),
        y: Math.min(ds.startPdf.y, pdfPt.y),
        width: Math.max(2, Math.abs(pdfPt.x - ds.startPdf.x)),
        height: Math.max(2, Math.abs(pdfPt.y - ds.startPdf.y)),
      });
      return;
    }

    if (ds.mode === 'lasso' && draftLasso) {
      const prev = draftLasso[draftLasso.length - 1];
      if (!prev || Math.hypot(pdfPt.x - prev.x, pdfPt.y - prev.y) >= 3) {
        setDraftLasso([...draftLasso, pdfPt]);
      }
      return;
    }

    if (ds.mode === 'move-selected') {
      const totalDx = pdfPt.x - ds.startPdf.x;
      const totalDy = pdfPt.y - ds.startPdf.y;
      if (!ds.didMove && Math.hypot(totalDx, totalDy) < 1.5) return;
      ds.didMove = true;
      const nextAll = ds.initialAllAnnots.map((item) =>
        ds.movingIds.has(item.id) ? translatePdfAnnotation(item, totalDx, totalDy) : item,
      );
      replacePdfAnnotations(nextAll, false);
      return;
    }

    if (ds.mode === 'eraser') {
      const hitRadius = Math.max(8, 12 / Math.max(0.3, zoom));
      const newlyHit = annotations.filter(
        (a) => !ds.erasedIds.has(a.id) && hitTestPdfAnnotation(a, pdfPt, hitRadius),
      );
      if (newlyHit.length > 0) {
        for (const h of newlyHit) ds.erasedIds.add(h.id);
        replacePdfAnnotations(
          ds.initialAllAnnots.filter((a) => !ds.erasedIds.has(a.id)),
          false,
        );
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragSessionRef.current;
    if (!ds || ds.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (ds.mode === 'stroke' && draftStroke) {
      if (draftStroke.points.length >= 1) {
        addPdfAnnotation(draftStroke);
      }
      setDraftStroke(null);
    } else if (ds.mode === 'line' && draftLine) {
      if (Math.hypot(draftLine.end.x - draftLine.start.x, draftLine.end.y - draftLine.start.y) >= 3) {
        addPdfAnnotation(draftLine);
      }
      setDraftLine(null);
    } else if (ds.mode === 'shape' && draftShape) {
      if (draftShape.width >= 4 || draftShape.height >= 4) {
        addPdfAnnotation(draftShape);
      }
      setDraftShape(null);
    } else if (ds.mode === 'lasso' && draftLasso) {
      if (draftLasso.length >= 3) {
        const matched = annotations
          .filter((a) => doesPdfAnnotationIntersectLasso(a, draftLasso))
          .map((a) => a.id);
        setPdfSelectedIds(matched);
        if (matched.length > 0) {
          setPdfTool('select');
        }
      }
      setDraftLasso(null);
    } else if (ds.mode === 'move-selected' && ds.didMove) {
      // Commit undo snapshot by saving initial -> current cleanly:
      const current = useAppStore.getState().referenceDoc?.annotations ?? [];
      replacePdfAnnotations(ds.initialAllAnnots, false);
      replacePdfAnnotations(current, true);
    } else if (ds.mode === 'eraser' && ds.erasedIds.size > 0) {
      const next = ds.initialAllAnnots.filter((a) => !ds.erasedIds.has(a.id));
      replacePdfAnnotations(ds.initialAllAnnots, false);
      replacePdfAnnotations(next, true);
    }

    dragSessionRef.current = null;
  };

  const cursorClass =
    pdfTool === 'text-select' || pdfTool === 'hand'
      ? 'pointer-events-none'
      : pdfTool === 'select'
        ? 'cursor-default'
        : pdfTool === 'text'
          ? 'cursor-text'
          : pdfTool === 'eraser'
            ? 'cursor-none'
            : 'cursor-crosshair';

  const renderStrokeSvg = (s: PdfStrokeAnnotation) => {
    const poly = getPdfInkOutlinePolygon(s);
    const d = polygonToViewportPath(poly, pageTransform.pdfToViewport);
    if (!d) return null;
    return (
      <path
        key={s.id}
        d={d}
        fill={s.color}
        fillOpacity={s.opacity}
        style={s.kind === 'highlighter' ? { mixBlendMode: 'multiply' } : undefined}
      />
    );
  };

  const renderLineSvg = (l: PdfLineAnnotation) => {
    const p1 = pageTransform.pdfToViewport(l.start);
    const p2 = pageTransform.pdfToViewport(l.end);
    const strokePx = Math.max(1, l.widthPt * zoom);

    let headPath = '';
    if (l.kind === 'arrow') {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      if (len > 3) {
        const ux = dx / len;
        const uy = dy / len;
        const px = -uy;
        const py = ux;
        const headLen = Math.min(len * 0.45, Math.max(8 * zoom, strokePx * 4.2));
        const headHalf = headLen * 0.45;
        const lx = p2.x - ux * headLen + px * headHalf;
        const ly = p2.y - uy * headLen + py * headHalf;
        const rx = p2.x - ux * headLen - px * headHalf;
        const ry = p2.y - uy * headLen - py * headHalf;
        headPath = `M ${p2.x.toFixed(1)} ${p2.y.toFixed(1)} L ${lx.toFixed(1)} ${ly.toFixed(1)} L ${rx.toFixed(1)} ${ry.toFixed(1)} Z`;
      }
    }

    return (
      <g key={l.id} opacity={l.opacity}>
        <line
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          stroke={l.color}
          strokeWidth={strokePx}
          strokeLinecap="round"
        />
        {headPath && <path d={headPath} fill={l.color} />}
      </g>
    );
  };

  const renderShapeSvg = (sh: PdfShapeAnnotation) => {
    const strokePx = Math.max(1, sh.widthPt * zoom);
    const c1 = pageTransform.pdfToViewport({ x: sh.x, y: sh.y });
    const c2 = pageTransform.pdfToViewport({ x: sh.x + sh.width, y: sh.y + sh.height });
    const minX = Math.min(c1.x, c2.x);
    const minY = Math.min(c1.y, c2.y);
    const w = Math.max(1, Math.abs(c2.x - c1.x));
    const h = Math.max(1, Math.abs(c2.y - c1.y));

    if (sh.shapeType === 'rectangle') {
      return (
        <rect
          key={sh.id}
          x={minX}
          y={minY}
          width={w}
          height={h}
          stroke={sh.color}
          strokeWidth={strokePx}
          fill={sh.fillColor ?? 'none'}
          fillOpacity={sh.fillColor ? 0.25 : undefined}
          opacity={sh.opacity}
        />
      );
    }
    if (sh.shapeType === 'ellipse') {
      return (
        <ellipse
          key={sh.id}
          cx={minX + w / 2}
          cy={minY + h / 2}
          rx={w / 2}
          ry={h / 2}
          stroke={sh.color}
          strokeWidth={strokePx}
          fill={sh.fillColor ?? 'none'}
          fillOpacity={sh.fillColor ? 0.25 : undefined}
          opacity={sh.opacity}
        />
      );
    }
    const tri = triangleVerticesForShapePdf(sh).map(pageTransform.pdfToViewport);
    const pts = tri.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return (
      <polygon
        key={sh.id}
        points={pts}
        stroke={sh.color}
        strokeWidth={strokePx}
        strokeLinejoin="round"
        fill={sh.fillColor ?? 'none'}
        fillOpacity={sh.fillColor ? 0.25 : undefined}
        opacity={sh.opacity}
      />
    );
  };

  const sortedAnnotations = useMemo(
    () => [...annotations].sort((a, b) => a.zIndex - b.zIndex),
    [annotations],
  );

  return (
    <div
      ref={layerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => setHoverEraserPt(null)}
      className={`absolute inset-0 z-20 touch-none select-none ${cursorClass}`}
      style={{
        width: `${pageTransform.width}px`,
        height: `${pageTransform.height}px`,
      }}
    >
      {/* Vector SVG layer: Ink strokes, lines, arrows, shapes, lasso, selection box */}
      <svg
        width={pageTransform.width}
        height={pageTransform.height}
        className="pointer-events-none absolute inset-0 block overflow-visible"
      >
        {sortedAnnotations.map((annot) => {
          if (annot.kind === 'pen' || annot.kind === 'pencil' || annot.kind === 'highlighter') {
            return renderStrokeSvg(annot);
          }
          if (annot.kind === 'line' || annot.kind === 'arrow') {
            return renderLineSvg(annot);
          }
          if (annot.kind === 'shape') {
            return renderShapeSvg(annot);
          }
          return null;
        })}

        {draftStroke && renderStrokeSvg(draftStroke)}
        {draftLine && renderLineSvg(draftLine)}
        {draftShape && renderShapeSvg(draftShape)}

        {draftLasso && draftLasso.length >= 2 && (
          <path
            d={polygonToViewportPath(draftLasso, pageTransform.pdfToViewport)}
            fill="rgba(31, 95, 191, 0.08)"
            stroke="#1F5FBF"
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        )}

        {selectionOverlayRect && (
          <rect
            x={selectionOverlayRect.x}
            y={selectionOverlayRect.y}
            width={selectionOverlayRect.width}
            height={selectionOverlayRect.height}
            fill="none"
            stroke="#1F5FBF"
            strokeWidth={1.5}
            strokeDasharray="5 3"
          />
        )}

        {pdfTool === 'eraser' && hoverEraserPt && (
          <circle
            cx={hoverEraserPt.x}
            cy={hoverEraserPt.y}
            r={12}
            fill="rgba(217, 83, 79, 0.14)"
            stroke="#D9534F"
            strokeWidth={1.5}
          />
        )}
      </svg>

      {/* Interactive HTML layer: Text boxes, Sticky notes, and Comment pins */}
      {sortedAnnotations.map((annot) => {
        if (annot.kind === 'text') {
          const pos = pageTransform.pdfToViewport({ x: annot.x, y: annot.y });
          const relRot = normalizePdfRotation(effectiveRotation - annot.originRotDeg);
          const isEditing = pdfEditingId === annot.id;
          const isSelected = selectedSet.has(annot.id);

          return (
            <div
              key={annot.id}
              data-pdf-interactive="true"
              onClick={(ev) => {
                if (pdfTool !== 'select' && pdfTool !== 'text') return;
                ev.stopPropagation();
                setPdfSelectedIds([annot.id]);
              }}
              onDoubleClick={(ev) => {
                ev.stopPropagation();
                setPdfSelectedIds([annot.id]);
                setPdfEditingId(annot.id);
              }}
              style={{
                position: 'absolute',
                left: `${pos.x}px`,
                top: `${pos.y}px`,
                width: `${annot.widthPt}px`,
                transformOrigin: 'top left',
                transform: `scale(${zoom}) rotate(${relRot}deg)`,
                pointerEvents: pdfTool === 'text-select' || pdfTool === 'hand' ? 'none' : 'auto',
              }}
            >
              {isEditing ? (
                <div
                  className="rounded border bg-[#FEFEFC] p-1 shadow-md"
                  style={{ borderColor: annot.color }}
                >
                  <textarea
                    autoFocus
                    value={annot.text}
                    placeholder="Type text note…"
                    onChange={(ev) =>
                      updatePdfAnnotation(annot.id, { text: ev.target.value }, false)
                    }
                    onBlur={() => setPdfEditingId(null)}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Escape') {
                        setPdfEditingId(null);
                      }
                    }}
                    rows={3}
                    className="w-full resize-y bg-transparent text-[#1B2A4A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-accent)]"
                    style={{
                      fontSize: `${annot.fontSizePt}px`,
                      lineHeight: 1.3,
                      color: annot.color,
                    }}
                  />
                  <div className="mt-1 flex justify-end gap-1">
                    <button
                      type="button"
                      onMouseDown={(ev) => {
                        ev.preventDefault();
                        deletePdfAnnotations([annot.id]);
                      }}
                      className="rounded px-1.5 py-0.5 text-[11px] font-bold text-[#B42318] hover:bg-red-50"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onMouseDown={(ev) => {
                        ev.preventDefault();
                        setPdfEditingId(null);
                      }}
                      className="rounded bg-[#1F5FBF] px-2 py-0.5 text-[11px] font-bold text-white"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className="whitespace-pre-wrap rounded border px-1.5 py-1"
                  style={{
                    backgroundColor: annot.backgroundColor ?? 'rgba(254, 254, 252, 0.9)',
                    borderColor: isSelected ? '#1F5FBF' : annot.color,
                    borderStyle: isSelected ? 'dashed' : 'solid',
                    fontSize: `${annot.fontSizePt}px`,
                    lineHeight: 1.3,
                    color: annot.color,
                    minHeight: `${annot.fontSizePt * 1.5}px`,
                  }}
                >
                  {annot.text || 'Double-click to edit'}
                </div>
              )}
            </div>
          );
        }

        if (annot.kind === 'sticky-note') {
          const pos = pageTransform.pdfToViewport({ x: annot.x, y: annot.y });
          const relRot = normalizePdfRotation(effectiveRotation - annot.originRotDeg);
          const isEditing = pdfEditingId === annot.id;

          return (
            <div
              key={annot.id}
              data-pdf-interactive="true"
              onClick={(ev) => {
                ev.stopPropagation();
                setPdfSelectedIds([annot.id]);
              }}
              style={{
                position: 'absolute',
                left: `${pos.x}px`,
                top: `${pos.y}px`,
                transformOrigin: 'top left',
                transform: `scale(${zoom}) rotate(${relRot}deg)`,
                pointerEvents: 'auto',
              }}
            >
              {annot.expanded ? (
                <div
                  className="flex flex-col rounded border border-[#6B5B2B]/50 shadow-md"
                  style={{
                    width: `${STICKY_NOTE_SIZE_PT.width}px`,
                    minHeight: `${STICKY_NOTE_SIZE_PT.height}px`,
                    backgroundColor: annot.color,
                    color: '#1B2A4A',
                  }}
                >
                  <div className="flex items-center justify-between border-b border-black/10 bg-black/5 px-1.5 py-0.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wide">
                      <StickyNote className="h-3 w-3" aria-hidden="true" />
                      Note
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label="Collapse sticky note"
                        title="Collapse sticky note"
                        onClick={() => updatePdfAnnotation(annot.id, { expanded: false })}
                        className="rounded p-0.5 text-[10px] font-bold hover:bg-black/10"
                      >
                        –
                      </button>
                      <button
                        type="button"
                        aria-label="Delete sticky note"
                        title="Delete sticky note"
                        onClick={() => deletePdfAnnotations([annot.id])}
                        className="rounded p-0.5 text-[#991B1B] hover:bg-black/10"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {isEditing ? (
                    <textarea
                      autoFocus
                      value={annot.text}
                      placeholder="Write sticky note…"
                      onChange={(ev) =>
                        updatePdfAnnotation(annot.id, { text: ev.target.value }, false)
                      }
                      onBlur={() => setPdfEditingId(null)}
                      rows={3}
                      className="flex-1 resize-none bg-transparent p-1.5 text-[11px] leading-snug text-[#1B2A4A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-accent)]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPdfEditingId(annot.id)}
                      className="flex-1 p-1.5 text-left text-[11px] leading-snug whitespace-pre-wrap"
                    >
                      {annot.text || 'Click to write note…'}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  title={annot.text || 'Open sticky note'}
                  aria-label="Expand sticky note"
                  onClick={() => updatePdfAnnotation(annot.id, { expanded: true })}
                  className="flex h-7 w-7 items-center justify-center rounded border border-[#6B5B2B]/60 shadow"
                  style={{ backgroundColor: annot.color, color: '#1B2A4A' }}
                >
                  <StickyNote className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        }

        if (annot.kind === 'comment') {
          const pos = pageTransform.pdfToViewport({ x: annot.x, y: annot.y });
          const isOpen = pdfActiveCommentId === annot.id;

          return (
            <div
              key={annot.id}
              data-pdf-interactive="true"
              style={{
                position: 'absolute',
                left: `${pos.x}px`,
                top: `${pos.y}px`,
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'auto',
                zIndex: isOpen ? 30 : 15,
              }}
            >
              <button
                type="button"
                aria-label={`Comment ${annot.numberLabel}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setPdfSelectedIds([annot.id]);
                  setPdfActiveCommentId(isOpen ? null : annot.id);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow tabular-nums"
                style={{
                  backgroundColor: annot.color,
                  opacity: annot.resolved ? 0.6 : 1,
                }}
              >
                {annot.numberLabel}
              </button>

              {isOpen && (
                <div
                  onClick={(ev) => ev.stopPropagation()}
                  className="absolute left-8 top-0 w-56 rounded border bg-[#FEFEFC] p-2.5 text-xs text-[#1B2A4A] shadow-lg"
                  style={{ borderColor: annot.color }}
                >
                  <div className="mb-1.5 flex items-center justify-between border-b border-slate-200 pb-1">
                    <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                      <MessageSquare className="h-3.5 w-3.5" style={{ color: annot.color }} aria-hidden="true" />
                      Comment #{annot.numberLabel}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updatePdfAnnotation(annot.id, { resolved: !annot.resolved })
                        }
                        title={annot.resolved ? 'Reopen comment' : 'Mark resolved'}
                        className="rounded px-1.5 py-0.5 text-[11px] font-bold hover:bg-slate-100"
                        style={{ color: annot.resolved ? '#009E73' : '#4A5A78' }}
                      >
                        <Check className="inline h-3 w-3" aria-hidden="true" />{' '}
                        {annot.resolved ? 'Resolved' : 'Resolve'}
                      </button>
                      <button
                        type="button"
                        aria-label="Delete comment"
                        onClick={() => deletePdfAnnotations([annot.id])}
                        className="rounded p-1 text-[#B42318] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    autoFocus={pdfEditingId === annot.id}
                    value={annot.text}
                    placeholder="Add question or teaching comment…"
                    onChange={(ev) =>
                      updatePdfAnnotation(annot.id, { text: ev.target.value }, false)
                    }
                    rows={3}
                    className="w-full resize-y rounded border border-slate-200 p-1.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-accent)]"
                  />
                  <div className="mt-1.5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setPdfEditingId(null);
                        setPdfActiveCommentId(null);
                      }}
                      className="rounded bg-[#1F5FBF] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
