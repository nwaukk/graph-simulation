import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  createPdfPageTransform,
  normalizePdfRotation,
} from '../../core/pdfCoordinates';
import type {
  PdfAnnotation,
  PdfRotationDeg,
} from '../../core/types';
import { PdfAnnotationLayer } from './PdfAnnotationLayer';

interface ContinuousPdfPageItemProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  userRotation: PdfRotationDeg;
  annotations: PdfAnnotation[];
  allCommentCount: number;
  isCurrent: boolean;
  onVisible: (pageNumber: number) => void;
  onSelect: (pageNumber: number) => void;
}

export function ContinuousPdfPageItem({
  pdfDoc,
  pageNumber,
  zoom,
  userRotation,
  annotations,
  allCommentCount,
  isCurrent,
  onVisible,
  onSelect,
}: ContinuousPdfPageItemProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(pageNumber <= 2);
  const [viewBox, setViewBox] = useState<[number, number, number, number]>([0, 0, 595, 842]);
  const [inherentRot, setInherentRot] = useState<PdfRotationDeg>(0);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            if (entry.intersectionRatio >= 0.35) {
              onVisible(pageNumber);
            }
          }
        }
      },
      { rootMargin: '300px 0px', threshold: [0.05, 0.35] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageNumber, onVisible]);

  const effectiveRotation = useMemo(
    () => normalizePdfRotation(inherentRot + userRotation),
    [inherentRot, userRotation],
  );

  const dims = useMemo(() => {
    const transform = createPdfPageTransform(viewBox, zoom, effectiveRotation);
    return {
      widthPx: transform.width,
      heightPx: transform.height,
    };
  }, [viewBox, zoom, effectiveRotation]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;
    void (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const vb = page.view as [number, number, number, number];
        const normInh = normalizePdfRotation(page.rotate);
        setViewBox([vb[0], vb[1], vb[2], vb[3]]);
        setInherentRot(normInh);
        const eff = normalizePdfRotation(normInh + userRotation);
        const vp = page.getViewport({ scale: zoom, rotation: eff });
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
        // Ignore transient cancellation when scrolling or zooming rapidly
      }
    })();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [inView, pdfDoc, pageNumber, zoom, userRotation]);

  return (
    <div
      ref={wrapperRef}
      onPointerDown={() => onSelect(pageNumber)}
      className="relative shrink-0 overflow-hidden bg-[#FEFEFC] shadow-[0_6px_22px_rgba(15,23,42,0.18)]"
      style={{
        width: `${Math.max(1, dims.widthPx)}px`,
        height: `${Math.max(1, dims.heightPx)}px`,
        outline: isCurrent ? '2px solid #1F5FBF' : undefined,
        outlineOffset: isCurrent ? '2px' : undefined,
      }}
    >
      <canvas ref={canvasRef} className="block" />
      <PdfAnnotationLayer
        pageNumber={pageNumber}
        viewBox={viewBox}
        zoom={zoom}
        effectiveRotation={effectiveRotation}
        annotations={annotations}
        allAnnotationsCountForComments={allCommentCount}
      />
      <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
        {pageNumber}
      </span>
    </div>
  );
}
