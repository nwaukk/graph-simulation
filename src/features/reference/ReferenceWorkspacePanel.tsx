import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Eraser,
  FileText,
  FolderOpen,
  Hand,
  Highlighter,
  Lasso,
  Lock,
  Maximize,
  MessageSquare,
  Minimize,
  Minus,
  MousePointer2,
  PanelLeft,
  Pencil,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Rows3,
  Search,
  Sparkles,
  Square,
  StickyNote,
  TextSelect,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  checkReferenceFileSize,
  classifyPdfError,
  formatFileSizeLabel,
  PDF_WARN_PAGE_COUNT,
  type PdfLoadErrorInfo,
} from '../../core/pdfErrorMessages';
import { createPdfPageTransform, normalizePdfRotation } from '../../core/pdfCoordinates';
import { createSampleMathWorksheetPdf, exportAnnotatedPdf } from '../../core/pdfExport';
import { resolveThemePalette } from '../../core/themes';
import type {
  PdfAnnotation,
  PdfAnnotationTool,
  PdfRotationDeg,
  PdfShapeSubKind,
} from '../../core/types';
import { isCanvasGestureActive, useContextMenuTrigger } from '../../core/useContextMenuTrigger';
import {
  getReferenceToolbarPrefs,
  getViewPanelPrefs,
  resolveActiveWorkspaceView,
  resolveLayoutPreset,
} from '../../core/workspace';
import { CollapsibleSidePanel } from '../../components/CollapsibleSidePanel';
import { useAppStore } from '../../state/useAppStore';
import { ContinuousPdfPageItem } from './ContinuousPdfPageItem';
import { PdfAnnotationLayer } from './PdfAnnotationLayer';
import { ReferenceToolbar } from './ReferenceToolbar';
import {
  convertImageBytesToPng,
  destroyPdfDocumentProxy,
  loadPdfDocumentProxy,
  pdfjsLib,
  readImageDimensions,
  searchPdfDocumentText,
  type PdfSearchMatch,
} from './pdfService';

interface ThumbnailTileProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  userRotation: PdfRotationDeg;
  annotationCount: number;
  accentColor: string;
  borderColor: string;
  textPrimary: string;
  textMuted: string;
  onSelect: (pageNumber: number) => void;
}

function PdfThumbnailTile({
  pdfDoc,
  pageNumber,
  active,
  userRotation,
  annotationCount,
  accentColor,
  borderColor,
  textPrimary,
  textMuted,
  onSelect,
}: ThumbnailTileProps) {
  const tileRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = tileRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
        }
      },
      { rootMargin: '140px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderThumb = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const inherent = normalizePdfRotation(page.rotate);
        const rot = normalizePdfRotation(inherent + userRotation);
        const vp1 = page.getViewport({ scale: 1, rotation: rot });
        const targetWidth = 104;
        const scale = targetWidth / Math.max(1, vp1.width);
        const vp = page.getViewport({ scale, rotation: rot });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(vp.width * dpr));
        canvas.height = Math.max(1, Math.floor(vp.height * dpr));
        canvas.style.width = `${Math.floor(vp.width)}px`;
        canvas.style.height = `${Math.floor(vp.height)}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvas, canvasContext: ctx, viewport: vp });
        await renderTask.promise;
      } catch {
        // Ignore cancelled thumbnail render
      }
    };

    void renderThumb();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pageNumber, pdfDoc, userRotation, visible]);

  return (
    <button
      ref={tileRef}
      type="button"
      onClick={() => onSelect(pageNumber)}
      aria-current={active ? 'page' : undefined}
      className="flex w-full flex-col items-center gap-1 rounded border p-1.5 text-center transition-colors hover:opacity-95"
      style={{
        borderColor: active ? accentColor : borderColor,
        borderWidth: active ? '2px' : '1px',
        backgroundColor: active ? `${accentColor}12` : 'transparent',
        color: textPrimary,
      }}
    >
      <div className="flex min-h-[72px] w-full items-center justify-center overflow-hidden rounded bg-[#FEFEFC] shadow-xs">
        <canvas ref={canvasRef} className="block max-w-full" />
      </div>
      <div className="flex w-full items-center justify-between px-0.5 text-[11px] tabular-nums">
        <span className="font-bold">Page {pageNumber}</span>
        {annotationCount > 0 && (
          <span style={{ color: textMuted }}>{annotationCount}</span>
        )}
      </div>
    </button>
  );
}

interface ReferenceWorkspacePanelProps {
  panelFullscreen?: boolean;
  onTogglePanelFullscreen?: () => void;
  isActivePanel?: boolean;
}

export function ReferenceWorkspacePanel({
  panelFullscreen = false,
  onTogglePanelFullscreen,
  isActivePanel = false,
}: ReferenceWorkspacePanelProps) {
  const appearance = useAppStore((s) => s.appearance);
  const layout = useAppStore((s) => s.layout);
  const spacePanActive = useAppStore((s) => s.spacePanActive);
  const setActivePanel = useAppStore((s) => s.setActivePanel);
  const referenceDoc = useAppStore((s) => s.referenceDoc);
  const referenceBytes = useAppStore((s) => s.referenceBytes);
  const referenceWarning = useAppStore((s) => s.referenceWarning);
  const referenceError = useAppStore((s) => s.referenceError);
  const referenceUndoStack = useAppStore((s) => s.referenceUndoStack);
  const referenceRedoStack = useAppStore((s) => s.referenceRedoStack);
  const pdfTool = useAppStore((s) => s.pdfTool);
  const pdfShapeType = useAppStore((s) => s.pdfShapeType);
  const pdfStrokeColor = useAppStore((s) => s.pdfStrokeColor);
  const pdfHighlighterColor = useAppStore((s) => s.pdfHighlighterColor);
  const pdfStickyColor = useAppStore((s) => s.pdfStickyColor);
  const pdfStrokeWidthPt = useAppStore((s) => s.pdfStrokeWidthPt);
  const pdfFontSizePt = useAppStore((s) => s.pdfFontSizePt);
  const pdfSelectedIds = useAppStore((s) => s.pdfSelectedAnnotationIds);

  const openReferenceDocument = useAppStore((s) => s.openReferenceDocument);
  const setReferenceError = useAppStore((s) => s.setReferenceError);
  const setReferenceWarning = useAppStore((s) => s.setReferenceWarning);
  const closeReferenceDocument = useAppStore((s) => s.closeReferenceDocument);
  const setReferencePage = useAppStore((s) => s.setReferencePage);
  const setReferenceViewState = useAppStore((s) => s.setReferenceViewState);
  const rotateReferenceBy = useAppStore((s) => s.rotateReferenceBy);
  const setReferenceLayout = useAppStore((s) => s.setReferenceLayout);
  const setLayoutPreset = useAppStore((s) => s.setLayoutPreset);
  const updateReferenceToolbarPrefs = useAppStore((s) => s.updateReferenceToolbarPrefs);
  const toggleReferenceToolbarBars = useAppStore((s) => s.toggleReferenceToolbarBars);
  const addReferenceRecentColor = useAppStore((s) => s.addReferenceRecentColor);
  const setReferenceOpen = useAppStore((s) => s.setReferenceOpen);
  const setPdfTool = useAppStore((s) => s.setPdfTool);
  const setPdfShapeType = useAppStore((s) => s.setPdfShapeType);
  const setPdfStrokeColor = useAppStore((s) => s.setPdfStrokeColor);
  const setPdfHighlighterColor = useAppStore((s) => s.setPdfHighlighterColor);
  const setPdfStickyColor = useAppStore((s) => s.setPdfStickyColor);
  const setPdfStrokeWidthPt = useAppStore((s) => s.setPdfStrokeWidthPt);
  const setPdfFontSizePt = useAppStore((s) => s.setPdfFontSizePt);
  const setPdfSelectedIds = useAppStore((s) => s.setPdfSelectedAnnotationIds);
  const setPdfActiveCommentId = useAppStore((s) => s.setPdfActiveCommentId);
  const updatePdfAnnotation = useAppStore((s) => s.updatePdfAnnotation);
  const deletePdfAnnotations = useAppStore((s) => s.deletePdfAnnotations);
  const clearCurrentPdfPageAnnotations = useAppStore((s) => s.clearCurrentPdfPageAnnotations);
  const undoPdfAnnotation = useAppStore((s) => s.undoPdfAnnotation);
  const redoPdfAnnotation = useAppStore((s) => s.redoPdfAnnotation);
  const openContextMenu = useAppStore((s) => s.openContextMenu);
  const referenceExportRequestNonce = useAppStore((s) => s.referenceExportRequestNonce);
  const updateViewPanelPrefs = useAppStore((s) => s.updateViewPanelPrefs);
  const setReferenceScrollMode = useAppStore((s) => s.setReferenceScrollMode);

  const palette = resolveThemePalette(appearance);
  const activeView = resolveActiveWorkspaceView(layout);
  const activePreset = resolveLayoutPreset(layout);
  const isFullReferenceView = activeView === 'reference';
  const refPanelPrefs = getViewPanelPrefs(layout, 'reference');
  const toolbarPrefs = getReferenceToolbarPrefs(layout);
  const scrollMode = layout.referenceScrollMode ?? 'single';
  const lastExportNonceRef = useRef(referenceExportRequestNonce);
  const handPanRef = useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageSheetRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);

  const headerContextTrigger = useContextMenuTrigger({
    onOpen: ({ clientX, clientY }) => {
      openContextMenu(
        {
          area: 'panel-header',
          panelId: 'reference',
          panelTitle: 'Reference PDF',
        },
        clientX,
        clientY,
      );
    },
  });

  const pageContextTrigger = useContextMenuTrigger({
    isDrawingActive: () => isCanvasGestureActive(),
    onOpen: ({ clientX, clientY }) => {
      if (!referenceDoc) return;
      const rect = pageSheetRef.current?.getBoundingClientRect();
      const vpX = rect ? Math.max(0, Math.min(pageGeometry.widthPx, clientX - rect.left)) : pageGeometry.widthPx * 0.5;
      const vpY = rect ? Math.max(0, Math.min(pageGeometry.heightPx, clientY - rect.top)) : pageGeometry.heightPx * 0.5;
      const tf = createPdfPageTransform(
        pageGeometry.viewBox,
        pageGeometry.zoom,
        pageGeometry.effectiveRotation,
      );
      const pdfPoint = tf.viewportToPdf({ x: vpX, y: vpY });
      const selectedText = window.getSelection()?.toString() ?? '';
      openContextMenu(
        {
          area: 'reference',
          pageNumber: referenceDoc.currentPage,
          pdfPoint,
          selectedText,
          originRotDeg: pageGeometry.effectiveRotation,
        },
        clientX,
        clientY,
      );
    },
  });

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [imageObjectUrl, setImageObjectUrl] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 600,
    height: 700,
  });
  const [pageGeometry, setPageGeometry] = useState<{
    viewBox: [number, number, number, number];
    effectiveRotation: PdfRotationDeg;
    zoom: number;
    widthPx: number;
    heightPx: number;
  }>({
    viewBox: [0, 0, 595, 842],
    effectiveRotation: 0,
    zoom: 1,
    widthPx: 595,
    heightPx: 842,
  });

  const [thumbnailsOpen, setThumbnailsOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<PdfSearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [searching, setSearching] = useState(false);
  const [pageInput, setPageInput] = useState('1');
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [textLayerVersion, setTextLayerVersion] = useState(0);

  const refId = referenceDoc?.id ?? null;
  const refSourceKind = referenceDoc?.sourceKind ?? null;
  const refCurrentPage = referenceDoc?.currentPage ?? 1;
  const refZoom = referenceDoc?.zoom ?? 1;
  const refFitMode = referenceDoc?.fitMode ?? 'fit-page';
  const refUserRotation = referenceDoc?.userRotation ?? 0;
  const refImageWidthPx = referenceDoc?.imageWidthPx ?? 800;
  const refImageHeightPx = referenceDoc?.imageHeightPx ?? 600;

  // Pending locked PDF state when a user selects a password-protected PDF
  const [pendingLockedFile, setPendingLockedFile] = useState<{
    fileName: string;
    mimeType: string;
    bytes: Uint8Array;
    warning: string | null;
  } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [activePassword, setActivePassword] = useState<string | undefined>(undefined);

  // Open thumbnails automatically when switching into Annotate mode on wide panels
  const prevToolbarModeRef = useRef(toolbarPrefs.mode);
  useEffect(() => {
    const prev = prevToolbarModeRef.current;
    prevToolbarModeRef.current = toolbarPrefs.mode;
    if (prev !== 'annotate' && toolbarPrefs.mode === 'annotate' && viewportSize.width >= 760) {
      setThumbnailsOpen(true);
    }
  }, [toolbarPrefs.mode, viewportSize.width]);

  useEffect(() => {
    if (referenceDoc) {
      setPageInput(String(referenceDoc.currentPage));
    }
  }, [referenceDoc?.currentPage, referenceDoc]);

  // Measure scroll viewport for Fit Page and Fit Width calculations
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rawW = el.clientWidth;
      const rawH = el.clientHeight;
      if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW <= 0 || rawH <= 0) {
        return;
      }
      const nextW = Math.round(rawW);
      const nextH = Math.round(rawH);
      setViewportSize((prev) =>
        Math.abs(prev.width - nextW) < 2 && Math.abs(prev.height - nextH) < 2
          ? prev
          : { width: nextW, height: nextH },
      );
    };
    const handleVisible = (event: Event) => {
      const detail = (event as CustomEvent<{ panelId?: string }>).detail;
      if (!detail?.panelId || detail.panelId === 'reference') {
        updateSize();
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener('graphbook:panel-visible', handleVisible);
    return () => {
      ro.disconnect();
      window.removeEventListener('graphbook:panel-visible', handleVisible);
    };
  }, []);

  // Support Ctrl/Meta/pinch wheel zoom directly under pointer even before clicking Reference
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const doc = useAppStore.getState().referenceDoc;
      if (!doc) return;
      e.preventDefault();
      const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
      const factor = Math.exp(-clampedDelta * 0.008);
      const nextZoom = Math.max(0.25, Math.min(4, Math.round(doc.zoom * factor * 100) / 100));
      setReferenceViewState({ fitMode: 'custom', zoom: nextZoom });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setReferenceViewState]);

  // Load PDFDocumentProxy or Image URL whenever source bytes change
  useEffect(() => {
    let cancelled = false;
    let loadedProxy: pdfjsLib.PDFDocumentProxy | null = null;
    let createdUrl: string | null = null;

    if (!referenceDoc || !referenceBytes) {
      setPdfDoc(null);
      setImageObjectUrl(null);
      return;
    }

    if (referenceDoc.sourceKind === 'image') {
      setPdfDoc(null);
      const copy = new Uint8Array(referenceBytes.byteLength);
      copy.set(referenceBytes);
      const blob = new Blob([copy], { type: referenceDoc.mimeType || 'image/png' });
      createdUrl = URL.createObjectURL(blob);
      setImageObjectUrl(createdUrl);
      return () => {
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }

    setImageObjectUrl(null);
    setLoadingDoc(true);
    void loadPdfDocumentProxy(referenceBytes, activePassword)
      .then((proxy) => {
        if (cancelled) {
          void destroyPdfDocumentProxy(proxy);
          return;
        }
        loadedProxy = proxy;
        setPdfDoc(proxy);
        setLoadingDoc(false);
        if (proxy.numPages !== referenceDoc.pageCount) {
          setReferenceViewState({ pageCount: proxy.numPages });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadingDoc(false);
        setPdfDoc(null);
        const info = classifyPdfError(err);
        if (info.kind === 'password-required' || info.kind === 'password-incorrect') {
          setPendingLockedFile({
            fileName: referenceDoc.fileName,
            mimeType: referenceDoc.mimeType,
            bytes: referenceBytes.slice(),
            warning: referenceWarning,
          });
        }
        setReferenceError(info);
      });

    return () => {
      cancelled = true;
      if (loadedProxy) {
        void destroyPdfDocumentProxy(loadedProxy);
      }
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
    // Re-load proxy only when binary reference or unlock password changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [referenceDoc?.id, referenceDoc?.sourceKind, referenceBytes, activePassword]);

  // Compute zoom & render current PDF page + TextLayer, or image geometry
  // Intentionally depends ONLY on view/page primitives so annotation edits and search never re-rasterise the PDF
  useEffect(() => {
    if (!refId || !refSourceKind) return;

    if (refSourceKind === 'image') {
      const w = refImageWidthPx;
      const h = refImageHeightPx;
      const rot = normalizePdfRotation(refUserRotation);
      const dispW = rot === 90 || rot === 270 ? h : w;
      const dispH = rot === 90 || rot === 270 ? w : h;

      let effectiveZoom = refZoom;
      if (refFitMode === 'fit-width') {
        effectiveZoom = (viewportSize.width - 36) / Math.max(1, dispW);
      } else if (refFitMode === 'fit-page') {
        effectiveZoom = Math.min(
          (viewportSize.width - 36) / Math.max(1, dispW),
          (viewportSize.height - 36) / Math.max(1, dispH),
        );
      }
      effectiveZoom = Math.max(0.2, Math.min(4, effectiveZoom));

      setPageGeometry((prev) =>
        prev.viewBox[0] === 0 &&
        prev.viewBox[1] === 0 &&
        prev.viewBox[2] === w &&
        prev.viewBox[3] === h &&
        prev.effectiveRotation === rot &&
        Math.abs(prev.zoom - effectiveZoom) < 1e-4 &&
        Math.abs(prev.widthPx - dispW * effectiveZoom) < 0.2 &&
        Math.abs(prev.heightPx - dispH * effectiveZoom) < 0.2
          ? prev
          : {
              viewBox: [0, 0, w, h],
              effectiveRotation: rot,
              zoom: effectiveZoom,
              widthPx: dispW * effectiveZoom,
              heightPx: dispH * effectiveZoom,
            },
      );
      return;
    }

    if (!pdfDoc) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let textLayerInstance: pdfjsLib.TextLayer | null = null;

    const renderPage = async () => {
      try {
        const pageNum = Math.max(1, Math.min(pdfDoc.numPages, refCurrentPage));
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;

        const inherentRot = normalizePdfRotation(page.rotate);
        const effRot = normalizePdfRotation(inherentRot + refUserRotation);
        const baseViewport = page.getViewport({ scale: 1, rotation: effRot });

        let effZoom = refZoom;
        if (refFitMode === 'fit-width') {
          effZoom = (viewportSize.width - 36) / Math.max(1, baseViewport.width);
        } else if (refFitMode === 'fit-page') {
          effZoom = Math.min(
            (viewportSize.width - 36) / Math.max(1, baseViewport.width),
            (viewportSize.height - 36) / Math.max(1, baseViewport.height),
          );
        }
        effZoom = Math.max(0.25, Math.min(4, effZoom));

        const viewport = page.getViewport({ scale: effZoom, rotation: effRot });
        const rawView = page.view as [number, number, number, number];

        setPageGeometry((prev) =>
          prev.viewBox[0] === rawView[0] &&
          prev.viewBox[1] === rawView[1] &&
          prev.viewBox[2] === rawView[2] &&
          prev.viewBox[3] === rawView[3] &&
          prev.effectiveRotation === effRot &&
          Math.abs(prev.zoom - effZoom) < 1e-4 &&
          Math.abs(prev.widthPx - viewport.width) < 0.2 &&
          Math.abs(prev.heightPx - viewport.height) < 0.2
            ? prev
            : {
                viewBox: rawView,
                effectiveRotation: effRot,
                zoom: effZoom,
                widthPx: viewport.width,
                heightPx: viewport.height,
              },
        );

        const canvas = canvasRef.current;
        if (canvas && !cancelled) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
          canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
          canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderTask = page.render({ canvas, canvasContext: ctx, viewport });
            await renderTask.promise;
          }
        }

        if (cancelled) return;
        const textLayerDiv = textLayerRef.current;
        if (textLayerDiv) {
          textLayerDiv.innerHTML = '';
          textLayerDiv.style.width = `${viewport.width}px`;
          textLayerDiv.style.height = `${viewport.height}px`;
          textLayerDiv.style.setProperty('--total-scale-factor', String(viewport.scale));

          const textContent = await page.getTextContent();
          if (cancelled) return;
          textLayerInstance = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container: textLayerDiv,
            viewport,
          });
          await textLayerInstance.render();
          if (!cancelled) {
            setTextLayerVersion((v) => v + 1);
          }
        }
      } catch (err) {
        const name = (err as { name?: string })?.name ?? '';
        if (name === 'RenderingCancelledException' || cancelled) return;
        setReferenceError(classifyPdfError(err));
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayerInstance?.cancel();
    };
  }, [
    pdfDoc,
    refCurrentPage,
    refFitMode,
    refId,
    refImageHeightPx,
    refImageWidthPx,
    refSourceKind,
    refUserRotation,
    refZoom,
    setReferenceError,
    viewportSize.height,
    viewportSize.width,
  ]);

  // Apply search highlights on already-rendered TextLayer spans without re-rasterising the PDF
  useEffect(() => {
    const textLayerDiv = textLayerRef.current;
    if (!textLayerDiv || refSourceKind !== 'pdf') return;

    const spans = Array.from(textLayerDiv.querySelectorAll('span'));
    const cleanQuery = searchQuery.trim().toLowerCase();
    const activeMatch = searchMatches[activeMatchIdx];
    const isMatchPage = activeMatch?.pageNumber === refCurrentPage;
    let seenOnPage = 0;

    for (const sp of spans) {
      sp.classList.remove('pdf-search-hit', 'pdf-search-hit-active');
      if (!cleanQuery) continue;
      const txt = (sp.textContent ?? '').toLowerCase();
      if (txt.includes(cleanQuery)) {
        const isActiveSpan =
          isMatchPage && seenOnPage === (activeMatch?.occurrenceOnPage ?? 0);
        sp.classList.add(isActiveSpan ? 'pdf-search-hit-active' : 'pdf-search-hit');
        seenOnPage += 1;
      }
    }
  }, [activeMatchIdx, refCurrentPage, refSourceKind, searchMatches, searchQuery, textLayerVersion]);

  const handleOpenFile = useCallback(
    async (file: File) => {
      setExportNote(null);
      setReferenceError(null);
      setPendingLockedFile(null);

      const sizeCheck = checkReferenceFileSize(file.size);
      if (sizeCheck.status === 'reject') {
        setReferenceError(sizeCheck.error);
        return;
      }
      const sizeWarning = sizeCheck.status === 'warn' ? sizeCheck.message : null;

      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const lowerName = file.name.toLowerCase();
        const isPdf =
          file.type === 'application/pdf' ||
          lowerName.endsWith('.pdf');
        const isImage =
          file.type.startsWith('image/') ||
          /\.(png|jpe?g|webp|gif)$/i.test(lowerName);

        if (!isPdf && !isImage) {
          setReferenceError({
            kind: 'unsupported',
            title: 'Unsupported reference file',
            message: `"${file.name}" is not a PDF document or standard image.`,
            suggestion: 'Choose a .pdf, .png, .jpg or .webp file to open beside your booklet.',
          });
          return;
        }

        if (isImage) {
          const dims = await readImageDimensions(bytes, file.type || 'image/png');
          setActivePassword(undefined);
          openReferenceDocument({
            sourceKind: 'image',
            fileName: file.name,
            mimeType: file.type || 'image/png',
            bytes,
            pageCount: 1,
            imageWidthPx: dims.width,
            imageHeightPx: dims.height,
            warning: sizeWarning,
          });
          return;
        }

        setLoadingDoc(true);
        try {
          const proxy = await loadPdfDocumentProxy(bytes);
          const numPages = proxy.numPages;
          await destroyPdfDocumentProxy(proxy);
          setLoadingDoc(false);
          setActivePassword(undefined);
          const pageWarning =
            !sizeWarning && numPages > PDF_WARN_PAGE_COUNT
              ? `Large document (${numPages} pages): pages and thumbnails render on demand.`
              : sizeWarning;

          openReferenceDocument({
            sourceKind: 'pdf',
            fileName: file.name,
            mimeType: 'application/pdf',
            bytes,
            pageCount: numPages,
            warning: pageWarning,
          });
        } catch (pdfErr) {
          setLoadingDoc(false);
          const info: PdfLoadErrorInfo = classifyPdfError(pdfErr);
          if (info.kind === 'password-required' || info.kind === 'password-incorrect') {
            setPendingLockedFile({
              fileName: file.name,
              mimeType: 'application/pdf',
              bytes,
              warning: sizeWarning,
            });
          }
          setReferenceError(info);
        }
      } catch (err) {
        setLoadingDoc(false);
        setReferenceError(classifyPdfError(err));
      }
    },
    [openReferenceDocument, setReferenceError],
  );

  const handleUnlockLockedPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingLockedFile) return;
    setLoadingDoc(true);
    try {
      const proxy = await loadPdfDocumentProxy(pendingLockedFile.bytes, passwordInput);
      const numPages = proxy.numPages;
      await destroyPdfDocumentProxy(proxy);
      setLoadingDoc(false);
      setActivePassword(passwordInput);
      const pageWarning =
        !pendingLockedFile.warning && numPages > PDF_WARN_PAGE_COUNT
          ? `Large document (${numPages} pages): pages and thumbnails render on demand.`
          : pendingLockedFile.warning;
      openReferenceDocument({
        sourceKind: 'pdf',
        fileName: pendingLockedFile.fileName,
        mimeType: pendingLockedFile.mimeType,
        bytes: pendingLockedFile.bytes,
        pageCount: numPages,
        warning: pageWarning,
      });
      setPendingLockedFile(null);
      setPasswordInput('');
      setReferenceError(null);
    } catch (err) {
      setLoadingDoc(false);
      setReferenceError(classifyPdfError(err));
    }
  };

  const handleLoadSampleWorksheet = async () => {
    setReferenceError(null);
    setPendingLockedFile(null);
    setActivePassword(undefined);
    const bytes = await createSampleMathWorksheetPdf();
    openReferenceDocument({
      sourceKind: 'pdf',
      fileName: 'maths-practice-worksheet.pdf',
      mimeType: 'application/pdf',
      bytes,
      pageCount: 2,
    });
  };

  const handleRunSearch = async (queryText: string) => {
    setSearchQuery(queryText);
    if (!pdfDoc || !queryText.trim()) {
      setSearchMatches([]);
      setActiveMatchIdx(0);
      return;
    }
    setSearching(true);
    try {
      const res = await searchPdfDocumentText(pdfDoc, queryText);
      setSearchMatches(res.matches);
      setActiveMatchIdx(0);
      if (res.matches.length > 0) {
        setReferencePage(res.matches[0].pageNumber);
      }
    } finally {
      setSearching(false);
    }
  };

  const jumpToSearchMatch = (idx: number) => {
    if (searchMatches.length === 0) return;
    const wrapped = (idx + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(wrapped);
    setReferencePage(searchMatches[wrapped].pageNumber);
  };

  const handleExportPdf = async () => {
    if (!referenceDoc || !referenceBytes) return;
    setExporting(true);
    setExportNote(null);
    try {
      let bytesForExport = referenceBytes;
      let mimeForExport = referenceDoc.mimeType;
      let imgW = referenceDoc.imageWidthPx;
      let imgH = referenceDoc.imageHeightPx;

      if (referenceDoc.sourceKind === 'image' && !/png|jpe?g/i.test(referenceDoc.mimeType)) {
        const converted = await convertImageBytesToPng(referenceBytes, referenceDoc.mimeType);
        bytesForExport = converted.pngBytes;
        mimeForExport = 'image/png';
        imgW = converted.width;
        imgH = converted.height;
      }

      const exportedBytes = await exportAnnotatedPdf(
        bytesForExport,
        referenceDoc.sourceKind,
        mimeForExport,
        referenceDoc.annotations,
        {
          userRotation: referenceDoc.userRotation,
          imageWidthPx: imgW,
          imageHeightPx: imgH,
        },
      );

      const outCopy = new Uint8Array(exportedBytes.byteLength);
      outCopy.set(exportedBytes);
      const blob = new Blob([outCopy], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const stem = referenceDoc.fileName.replace(/\.[^.]+$/, '') || 'reference';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${stem}-annotated.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportNote(`Exported ${stem}-annotated.pdf (${referenceDoc.annotations.length} marks).`);
    } catch (err) {
      setExportNote(
        err instanceof Error ? `Export failed: ${err.message}` : 'Could not export annotated PDF.',
      );
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (referenceExportRequestNonce !== lastExportNonceRef.current) {
      lastExportNonceRef.current = referenceExportRequestNonce;
      if (referenceDoc && referenceBytes) {
        void handleExportPdf();
      } else {
        setExportNote('Open a PDF or image before exporting an annotated PDF.');
      }
    }
  }, [referenceExportRequestNonce]);

  const currentPageAnnotations = useMemo(() => {
    if (!referenceDoc) return [];
    return referenceDoc.annotations.filter((a) => a.pageNumber === referenceDoc.currentPage);
  }, [referenceDoc]);

  const annotationCountsByPage = useMemo(() => {
    const counts = new Map<number, number>();
    if (!referenceDoc) return counts;
    for (const a of referenceDoc.annotations) {
      counts.set(a.pageNumber, (counts.get(a.pageNumber) ?? 0) + 1);
    }
    return counts;
  }, [referenceDoc]);

  const commentAndStickyItems = useMemo(() => {
    if (!referenceDoc) return [];
    return referenceDoc.annotations.filter(
      (a): a is Extract<PdfAnnotation, { kind: 'comment' | 'sticky-note' }> =>
        a.kind === 'comment' || a.kind === 'sticky-note',
    );
  }, [referenceDoc]);

  const handleSelectColor = (hex: string) => {
    if (pdfTool === 'highlighter') setPdfHighlighterColor(hex);
    else if (pdfTool === 'sticky-note') setPdfStickyColor(hex);
    else setPdfStrokeColor(hex);
    addReferenceRecentColor(hex);
  };

  const handleZoomBy = (factor: number) => {
    const next = Math.max(0.25, Math.min(4, Math.round(pageGeometry.zoom * factor * 100) / 100));
    setReferenceViewState({ fitMode: 'custom', zoom: next });
  };

  const canUndoRef = referenceUndoStack.length > 0;
  const canRedoRef = referenceRedoStack.length > 0;

  return (
    <section
      aria-label="Reference PDF and image workspace"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void handleOpenFile(file);
      }}
      className="ref-panel-container relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden"
      style={{
        backgroundColor: palette.deskBg,
        color: palette.textPrimary,
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleOpenFile(file);
          e.target.value = '';
        }}
      />

      <ReferenceToolbar
        palette={palette}
        isActivePanel={isActivePanel}
        hasDocument={Boolean(referenceDoc)}
        isPdf={referenceDoc?.sourceKind === 'pdf'}
        pageCount={referenceDoc?.pageCount ?? 0}
        currentPage={referenceDoc?.currentPage ?? 1}
        pageInput={pageInput}
        setPageInput={setPageInput}
        onGoToPage={setReferencePage}
        zoomPct={Math.round(pageGeometry.zoom * 100)}
        fitMode={referenceDoc?.fitMode ?? 'fit-width'}
        onZoomBy={handleZoomBy}
        onSetZoomPreset={(preset) => {
          if (preset.fitMode) {
            setReferenceViewState({ fitMode: preset.fitMode });
          } else if (preset.zoom !== undefined) {
            setReferenceViewState({ fitMode: 'custom', zoom: preset.zoom });
          }
        }}
        effectiveRotation={pageGeometry.effectiveRotation}
        onRotateBy={rotateReferenceBy}
        scrollMode={scrollMode}
        onToggleScrollMode={() =>
          setReferenceScrollMode(scrollMode === 'continuous' ? 'single' : 'continuous')
        }
        thumbnailsOpen={
          isFullReferenceView
            ? refPanelPrefs.sidePanelOpen && refPanelPrefs.activeTab === 'thumbnails'
            : thumbnailsOpen
        }
        onToggleThumbnails={() => {
          if (isFullReferenceView) {
            const isOpen = refPanelPrefs.sidePanelOpen && refPanelPrefs.activeTab === 'thumbnails';
            updateViewPanelPrefs('reference', { sidePanelOpen: !isOpen, activeTab: 'thumbnails' });
          } else {
            setThumbnailsOpen((p) => !p);
          }
        }}
        searchActive={
          isFullReferenceView
            ? refPanelPrefs.sidePanelOpen && refPanelPrefs.activeTab === 'search'
            : searchOpen
        }
        onToggleSearch={() => {
          if (isFullReferenceView) {
            const isOpen = refPanelPrefs.sidePanelOpen && refPanelPrefs.activeTab === 'search';
            updateViewPanelPrefs('reference', { sidePanelOpen: !isOpen, activeTab: 'search' });
          } else {
            setSearchOpen((p) => !p);
          }
        }}
        notesActive={
          isFullReferenceView
            ? refPanelPrefs.sidePanelOpen && refPanelPrefs.activeTab === 'notes'
            : commentsOpen
        }
        notesCount={commentAndStickyItems.length}
        onToggleNotes={() => {
          if (isFullReferenceView) {
            const isOpen = refPanelPrefs.sidePanelOpen && refPanelPrefs.activeTab === 'notes';
            updateViewPanelPrefs('reference', { sidePanelOpen: !isOpen, activeTab: 'notes' });
          } else {
            setCommentsOpen((p) => !p);
          }
        }}
        activePreset={activePreset}
        onSelectLayoutPreset={setLayoutPreset}
        exporting={exporting}
        onOpenFile={() => fileInputRef.current?.click()}
        onExportPdf={() => void handleExportPdf()}
        onRemoveFile={closeReferenceDocument}
        panelFullscreen={panelFullscreen}
        onTogglePanelFullscreen={onTogglePanelFullscreen}
        onClosePanel={() => setReferenceOpen(false)}
        onHeaderDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('button, input, select')) return;
          if (onTogglePanelFullscreen) onTogglePanelFullscreen();
        }}
        headerContextTrigger={headerContextTrigger}
        toolbarPrefs={toolbarPrefs}
        onUpdateToolbarPrefs={updateReferenceToolbarPrefs}
        onToggleBarsShortcut={toggleReferenceToolbarBars}
        pdfTool={pdfTool}
        onSelectPdfTool={setPdfTool}
        pdfShapeType={pdfShapeType}
        onSelectPdfShapeType={setPdfShapeType}
        pdfStrokeColor={pdfStrokeColor}
        pdfHighlighterColor={pdfHighlighterColor}
        pdfStickyColor={pdfStickyColor}
        onSelectColor={handleSelectColor}
        pdfStrokeWidthPt={pdfStrokeWidthPt}
        onSelectStrokeWidthPt={setPdfStrokeWidthPt}
        pdfFontSizePt={pdfFontSizePt}
        onSelectFontSizePt={setPdfFontSizePt}
        canUndo={canUndoRef}
        canRedo={canRedoRef}
        onUndo={undoPdfAnnotation}
        onRedo={redoPdfAnnotation}
        selectedCount={pdfSelectedIds.length}
        onDeleteSelected={() => deletePdfAnnotations(pdfSelectedIds)}
        currentPageAnnotationCount={currentPageAnnotations.length}
        onClearCurrentPage={clearCurrentPdfPageAnnotations}
      />

      {/* Search bar */}
      {referenceDoc?.sourceKind === 'pdf' && searchOpen && (
        <div
          className="flex flex-wrap items-center gap-2 border-b px-3 py-1.5 text-xs"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRunSearch(searchQuery);
            }}
            className="flex flex-1 items-center gap-1.5"
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: palette.textMuted }} aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => void handleRunSearch(e.target.value)}
              placeholder="Search text across pages (e.g. quadratic, sin, question)…"
              className="min-w-[160px] flex-1 rounded border px-2 py-1 text-xs"
              style={{
                backgroundColor: palette.paperBg,
                borderColor: palette.borderColor,
                color: palette.textPrimary,
              }}
            />
          </form>
          <span className="tabular-nums font-bold" style={{ color: palette.textMuted }}>
            {searching
              ? 'Searching…'
              : searchQuery.trim()
                ? searchMatches.length > 0
                  ? `${activeMatchIdx + 1} of ${searchMatches.length}`
                  : '0 matches'
                : 'Type to search'}
          </span>
          <button
            type="button"
            disabled={searchMatches.length === 0}
            onClick={() => jumpToSearchMatch(activeMatchIdx - 1)}
            aria-label="Previous search match"
            className="min-h-[28px] rounded border px-2 font-bold disabled:opacity-40"
            style={{ borderColor: palette.borderColor }}
          >
            Prev
          </button>
          <button
            type="button"
            disabled={searchMatches.length === 0}
            onClick={() => jumpToSearchMatch(activeMatchIdx + 1)}
            aria-label="Next search match"
            className="min-h-[28px] rounded border px-2 font-bold disabled:opacity-40"
            style={{ borderColor: palette.borderColor }}
          >
            Next
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery('');
              setSearchMatches([]);
            }}
            aria-label="Close search"
            className="min-h-[28px] rounded px-1.5"
            style={{ color: palette.textMuted }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Warnings & Export Feedback Banners */}
      {referenceWarning && (
        <div
          className="flex items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-50 px-3 py-1.5 text-xs text-amber-950"
        >
          <span>{referenceWarning}</span>
          <button
            type="button"
            onClick={() => setReferenceWarning(null)}
            className="rounded px-1.5 py-0.5 font-bold hover:bg-amber-200/50"
          >
            Dismiss
          </button>
        </div>
      )}

      {exportNote && (
        <div
          className="flex items-center justify-between gap-2 border-b px-3 py-1.5 text-xs font-bold"
          style={{
            backgroundColor: palette.surfaceBg,
            borderColor: palette.borderColor,
            color: palette.accent,
          }}
        >
          <span>{exportNote}</span>
          <button
            type="button"
            onClick={() => setExportNote(null)}
            aria-label="Dismiss export note"
            className="rounded p-0.5"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Content Area: Thumbnails + Scrollable Document Stage + Comments Drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Split-mode Left Thumbnails Rail (full Reference view uses unified right CollapsibleSidePanel) */}
        {!isFullReferenceView && referenceDoc?.sourceKind === 'pdf' && thumbnailsOpen && pdfDoc && (
          <aside
            aria-label="PDF page thumbnails"
            className="flex w-36 shrink-0 flex-col gap-2 overflow-y-auto border-r p-2"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
            }}
          >
            <div className="flex items-center justify-between px-1 text-xs font-bold">
              <span>Pages ({referenceDoc.pageCount})</span>
              <button
                type="button"
                onClick={() => setThumbnailsOpen(false)}
                aria-label="Close thumbnails"
                className="rounded p-0.5"
                style={{ color: palette.textMuted }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {Array.from({ length: referenceDoc.pageCount }, (_, i) => i + 1).map((pageNum) => (
              <PdfThumbnailTile
                key={pageNum}
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                active={referenceDoc.currentPage === pageNum}
                userRotation={referenceDoc.userRotation}
                annotationCount={annotationCountsByPage.get(pageNum) ?? 0}
                accentColor={palette.accent}
                borderColor={palette.borderColor}
                textPrimary={palette.textPrimary}
                textMuted={palette.textMuted}
                onSelect={setReferencePage}
              />
            ))}
          </aside>
        )}

        {/* Central Scrollable PDF / Image / Empty / Error Stage */}
        <div
          ref={scrollContainerRef}
          onPointerDown={(e) => {
            setActivePanel('reference');
            if ((pdfTool !== 'hand' && !spacePanActive) || e.button !== 0) return;
            const el = scrollContainerRef.current;
            if (!el) return;
            handPanRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              scrollLeft: el.scrollLeft,
              scrollTop: el.scrollTop,
            };
            el.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!handPanRef.current || !scrollContainerRef.current) return;
            scrollContainerRef.current.scrollLeft =
              handPanRef.current.scrollLeft - (e.clientX - handPanRef.current.startX);
            scrollContainerRef.current.scrollTop =
              handPanRef.current.scrollTop - (e.clientY - handPanRef.current.startY);
          }}
          onPointerUp={(e) => {
            handPanRef.current = null;
            if (scrollContainerRef.current?.hasPointerCapture(e.pointerId)) {
              scrollContainerRef.current.releasePointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={() => {
            handPanRef.current = null;
          }}
          className={`relative flex min-h-0 flex-1 flex-col items-center overflow-auto p-4 ${
            pdfTool === 'hand' || spacePanActive ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
          style={{ backgroundColor: palette.deskBg }}
        >
          {referenceError ? (
            <div
              role="alert"
              className="my-auto w-full max-w-md rounded border border-[#B42318]/45 p-5 shadow-sm"
              style={{
                backgroundColor: palette.surfaceBg,
                color: palette.textPrimary,
              }}
            >
              <div className="flex items-center gap-2 text-[#B42318]">
                <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h2 className="text-base font-bold">{referenceError.title}</h2>
              </div>
              <p className="mt-2 text-sm">{referenceError.message}</p>
              <p className="mt-1.5 text-xs" style={{ color: palette.textMuted }}>
                {referenceError.suggestion}
              </p>

              {(referenceError.kind === 'password-required' ||
                referenceError.kind === 'password-incorrect') &&
                pendingLockedFile && (
                  <form onSubmit={handleUnlockLockedPdf} className="mt-4 flex flex-col gap-2">
                    <label className="text-xs font-bold">
                      Document password ({pendingLockedFile.fileName})
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Enter PDF password…"
                        className="min-h-[40px] flex-1 rounded border px-2.5 text-sm"
                        style={{
                          backgroundColor: palette.paperBg,
                          borderColor: palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] rounded px-3 text-xs font-bold"
                        style={{
                          backgroundColor: palette.accent,
                          color: palette.accentContrast,
                        }}
                      >
                        Unlock PDF
                      </button>
                    </div>
                  </form>
                )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded border px-3 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Choose another file</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReferenceError(null);
                    setPendingLockedFile(null);
                  }}
                  className="inline-flex min-h-[40px] items-center rounded border px-3 text-xs font-bold"
                  style={{
                    backgroundColor: palette.surfaceBg,
                    borderColor: palette.borderColor,
                    color: palette.textMuted,
                  }}
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : !referenceDoc ? (
            <div
              className="my-auto flex w-full max-w-md flex-col items-center rounded border-2 border-dashed p-6 text-center shadow-sm"
              style={{
                backgroundColor: palette.surfaceBg,
                borderColor: dragOver ? palette.accent : palette.borderColor,
              }}
            >
              <FileText
                className="h-10 w-10"
                style={{ color: palette.accent }}
                aria-hidden="true"
              />
              <h2 className="mt-3 text-base font-bold">Reference PDF &amp; Worksheet Space</h2>
              <p className="mt-1.5 text-sm" style={{ color: palette.textMuted }}>
                Open a past paper, worksheet PDF or diagram image to read and annotate beside your
                graph and writing pages.
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded px-4 text-sm font-bold hover:opacity-90"
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.accentContrast,
                  }}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Open PDF or image</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleLoadSampleWorksheet()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded border px-4 text-sm font-bold hover:opacity-85"
                  style={{
                    backgroundColor: palette.surfaceAltBg,
                    borderColor: palette.borderColor,
                    color: palette.textPrimary,
                  }}
                >
                  <Sparkles className="h-4 w-4" style={{ color: palette.accent }} aria-hidden="true" />
                  <span>Load sample worksheet</span>
                </button>
              </div>

              <p className="mt-3 text-xs" style={{ color: palette.textMuted }}>
                Or drag and drop a PDF, PNG or JPEG straight onto this panel.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              {/* Quiet metadata line */}
              <div
                className="flex flex-wrap items-center gap-3 text-xs"
                style={{ color: palette.textMuted }}
              >
                <span className="font-bold" style={{ color: palette.textPrimary }}>
                  {referenceDoc.fileName}
                </span>
                <span className="tabular-nums">
                  {formatFileSizeLabel(referenceDoc.fileSizeBytes)}
                </span>
                {pageGeometry.effectiveRotation !== 0 && (
                  <span className="tabular-nums">
                    Rotated {pageGeometry.effectiveRotation}°
                  </span>
                )}
                <button
                  type="button"
                  onClick={closeReferenceDocument}
                  className="underline hover:opacity-80"
                >
                  Remove file
                </button>
              </div>

              {/* Document Page Sheet(s) + TextLayer + Canonical PDF Annotation Overlay */}
              {referenceDoc.sourceKind === 'pdf' && scrollMode === 'continuous' && pdfDoc ? (
                <div className="flex flex-col items-center gap-4 pb-6">
                  {Array.from({ length: referenceDoc.pageCount }, (_, i) => i + 1).map(
                    (pageNum) => (
                      <ContinuousPdfPageItem
                        key={`cont-${pageNum}`}
                        pdfDoc={pdfDoc}
                        pageNumber={pageNum}
                        zoom={pageGeometry.zoom}
                        userRotation={referenceDoc.userRotation}
                        annotations={referenceDoc.annotations.filter(
                          (a) => a.pageNumber === pageNum,
                        )}
                        allCommentCount={
                          referenceDoc.annotations.filter((a) => a.kind === 'comment').length
                        }
                        isCurrent={referenceDoc.currentPage === pageNum}
                        onVisible={(n) => {
                          if (referenceDoc.currentPage !== n) setReferencePage(n);
                        }}
                        onSelect={(n) => {
                          if (referenceDoc.currentPage !== n) setReferencePage(n);
                        }}
                      />
                    ),
                  )}
                </div>
              ) : (
                <div
                  ref={pageSheetRef}
                  {...pageContextTrigger}
                  className="relative shrink-0 overflow-hidden bg-[#FEFEFC] shadow-[0_6px_22px_rgba(15,23,42,0.18)]"
                  style={{
                    width: `${Math.max(1, pageGeometry.widthPx)}px`,
                    height: `${Math.max(1, pageGeometry.heightPx)}px`,
                  }}
                >
                  {referenceDoc.sourceKind === 'pdf' ? (
                    <>
                      <canvas ref={canvasRef} className="block" />
                      <div ref={textLayerRef} className="pdf-text-layer z-10" />
                    </>
                  ) : (
                    imageObjectUrl && (
                      <img
                        src={imageObjectUrl}
                        alt={referenceDoc.fileName}
                        draggable={false}
                        style={{
                          position: 'absolute',
                          left: '50%',
                          top: '50%',
                          width: `${(referenceDoc.imageWidthPx || 800) * pageGeometry.zoom}px`,
                          height: `${(referenceDoc.imageHeightPx || 600) * pageGeometry.zoom}px`,
                          maxWidth: 'none',
                          transform: `translate(-50%, -50%) rotate(${pageGeometry.effectiveRotation}deg)`,
                        }}
                      />
                    )
                  )}

                  <PdfAnnotationLayer
                    pageNumber={referenceDoc.currentPage}
                    viewBox={pageGeometry.viewBox}
                    zoom={pageGeometry.zoom}
                    effectiveRotation={pageGeometry.effectiveRotation}
                    annotations={currentPageAnnotations}
                    allAnnotationsCountForComments={
                      referenceDoc.annotations.filter((a) => a.kind === 'comment').length
                    }
                  />

                  {loadingDoc && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/75 text-xs font-bold text-[#1B2A4A]">
                      Loading PDF page…
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Unified Right Collapsible Side Panel (Thumbnails | Search | Notes) in full Reference view */}
        {isFullReferenceView && !layout.focusMode && (
          <CollapsibleSidePanel
            ariaLabel="Reference side panel"
            tabs={[
              {
                id: 'thumbnails',
                label: 'Pages',
                icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
                badge: referenceDoc?.pageCount,
              },
              {
                id: 'search',
                label: 'Search',
                icon: <Search className="h-3.5 w-3.5" aria-hidden="true" />,
                badge: searchMatches.length > 0 ? searchMatches.length : undefined,
              },
              {
                id: 'notes',
                label: 'Notes',
                icon: <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />,
                badge: commentAndStickyItems.length,
              },
            ]}
            activeTabId={refPanelPrefs.activeTab}
            isOpen={refPanelPrefs.sidePanelOpen}
            widthPx={refPanelPrefs.sidePanelWidthPx}
            palette={palette}
            onSelectTab={(tabId) => updateViewPanelPrefs('reference', { activeTab: tabId })}
            onToggleOpen={(open) => updateViewPanelPrefs('reference', { sidePanelOpen: open })}
            onResizeWidth={(w) => updateViewPanelPrefs('reference', { sidePanelWidthPx: w })}
          >
            {refPanelPrefs.activeTab === 'thumbnails' && (
              <div className="flex flex-col gap-2 p-2.5">
                {referenceDoc?.sourceKind === 'pdf' && pdfDoc ? (
                  Array.from({ length: referenceDoc.pageCount }, (_, i) => i + 1).map((pageNum) => (
                    <PdfThumbnailTile
                      key={pageNum}
                      pdfDoc={pdfDoc}
                      pageNumber={pageNum}
                      active={referenceDoc.currentPage === pageNum}
                      userRotation={referenceDoc.userRotation}
                      annotationCount={annotationCountsByPage.get(pageNum) ?? 0}
                      accentColor={palette.accent}
                      borderColor={palette.borderColor}
                      textPrimary={palette.textPrimary}
                      textMuted={palette.textMuted}
                      onSelect={setReferencePage}
                    />
                  ))
                ) : (
                  <p className="p-2 text-xs" style={{ color: palette.textMuted }}>
                    {referenceDoc
                      ? 'Single image document loaded.'
                      : 'Open a PDF worksheet to browse page thumbnails.'}
                  </p>
                )}
              </div>
            )}

            {refPanelPrefs.activeTab === 'search' && (
              <div className="flex flex-col gap-2 p-2.5 text-xs">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRunSearch(searchQuery);
                  }}
                  className="flex gap-1"
                >
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => void handleRunSearch(e.target.value)}
                    placeholder="Search PDF text…"
                    className="min-h-[34px] flex-1 rounded border px-2 text-xs"
                    style={{
                      backgroundColor: palette.paperBg,
                      borderColor: palette.borderColor,
                      color: palette.textPrimary,
                    }}
                  />
                </form>
                {searching && <p style={{ color: palette.textMuted }}>Searching…</p>}
                {!searching && searchQuery.trim() && searchMatches.length === 0 && (
                  <p style={{ color: palette.textMuted }}>No matches found.</p>
                )}
                {searchMatches.length > 0 && (
                  <div className="space-y-1.5">
                    {searchMatches.map((m, idx) => (
                      <button
                        key={`${m.pageNumber}-${idx}`}
                        type="button"
                        onClick={() => jumpToSearchMatch(idx)}
                        className="w-full rounded border p-2 text-left hover:opacity-90"
                        style={{
                          backgroundColor:
                            idx === activeMatchIdx ? palette.surfaceAltBg : palette.paperBg,
                          borderColor:
                            idx === activeMatchIdx ? palette.accent : palette.borderColor,
                          color: palette.textPrimary,
                        }}
                      >
                        <div className="font-bold">Page {m.pageNumber}</div>
                        <div className="mt-0.5 line-clamp-2 text-[11px]" style={{ color: palette.textMuted }}>
                          {m.snippet}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {!referenceDoc && (
                  <p style={{ color: palette.textMuted }}>
                    Open a PDF document to search its text.
                  </p>
                )}
              </div>
            )}

            {refPanelPrefs.activeTab === 'notes' && (
              <div className="flex flex-col gap-2 p-2.5 text-xs">
                {commentAndStickyItems.length === 0 ? (
                  <p style={{ color: palette.textMuted }}>
                    No comments or sticky notes yet. Select Comment or Sticky note and click anywhere on the page.
                  </p>
                ) : (
                  commentAndStickyItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded border p-2"
                      style={{
                        backgroundColor:
                          item.kind === 'sticky-note' ? item.color : palette.paperBg,
                        borderColor: palette.borderColor,
                        color: '#1B2A4A',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1 font-bold">
                        <button
                          type="button"
                          onClick={() => {
                            setReferencePage(item.pageNumber);
                            setPdfSelectedIds([item.id]);
                            if (item.kind === 'comment') setPdfActiveCommentId(item.id);
                          }}
                          className="text-left underline"
                        >
                          {item.kind === 'comment'
                            ? `Comment #${item.numberLabel} · p.${item.pageNumber}`
                            : `Sticky Note · p.${item.pageNumber}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePdfAnnotations([item.id])}
                          aria-label="Delete item"
                          className="rounded p-0.5 text-[#B42318] hover:bg-black/10"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[11px] leading-snug">
                        {item.text || '(Empty note)'}
                      </p>
                      {item.kind === 'comment' && (
                        <button
                          type="button"
                          onClick={() =>
                            updatePdfAnnotation(item.id, { resolved: !item.resolved })
                          }
                          className="mt-1.5 text-[11px] font-bold underline"
                          style={{ color: item.resolved ? '#009E73' : '#4A5A78' }}
                        >
                          {item.resolved ? 'Resolved (reopen)' : 'Mark resolved'}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </CollapsibleSidePanel>
        )}

        {/* Split-mode Comments & Sticky Notes Drawer */}
        {!isFullReferenceView && referenceDoc && commentsOpen && (
          <aside
            aria-label="Comments and sticky notes"
            className="flex w-64 shrink-0 flex-col border-l"
            style={{
              backgroundColor: palette.surfaceBg,
              borderColor: palette.borderColor,
            }}
          >
            <div
              className="flex items-center justify-between border-b px-3 py-2 text-xs font-bold"
              style={{ borderColor: palette.borderColor }}
            >
              <span>Comments &amp; Notes ({commentAndStickyItems.length})</span>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                aria-label="Close comments drawer"
                className="rounded p-0.5"
                style={{ color: palette.textMuted }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-2.5 text-xs">
              {commentAndStickyItems.length === 0 ? (
                <p style={{ color: palette.textMuted }}>
                  No comments or sticky notes yet. Select Comment or Sticky in the toolbar and click
                  anywhere on the page.
                </p>
              ) : (
                commentAndStickyItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded border p-2"
                    style={{
                      backgroundColor:
                        item.kind === 'sticky-note' ? item.color : palette.paperBg,
                      borderColor: palette.borderColor,
                      color: '#1B2A4A',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          setReferencePage(item.pageNumber);
                          setPdfSelectedIds([item.id]);
                          if (item.kind === 'comment') {
                            setPdfActiveCommentId(item.id);
                          }
                        }}
                        className="text-left underline"
                      >
                        {item.kind === 'comment'
                          ? `Comment #${item.numberLabel} · p.${item.pageNumber}`
                          : `Sticky Note · p.${item.pageNumber}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePdfAnnotations([item.id])}
                        aria-label="Delete item"
                        className="rounded p-0.5 text-[#B42318] hover:bg-black/10"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[11px] leading-snug">
                      {item.text || '(Empty note)'}
                    </p>
                    {item.kind === 'comment' && (
                      <button
                        type="button"
                        onClick={() =>
                          updatePdfAnnotation(item.id, { resolved: !item.resolved })
                        }
                        className="mt-1.5 text-[11px] font-bold underline"
                        style={{ color: item.resolved ? '#009E73' : '#4A5A78' }}
                      >
                        {item.resolved ? 'Resolved (reopen)' : 'Mark resolved'}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
