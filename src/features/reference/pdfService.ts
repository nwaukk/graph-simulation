import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { hasPdfHeaderSignature } from '../../core/pdfErrorMessages';

// Always bundle the matching PDF.js worker from the installed package (zero CDN).
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

export async function loadPdfDocumentProxy(
  bytes: Uint8Array,
  password?: string,
): Promise<pdfjsLib.PDFDocumentProxy> {
  if (!hasPdfHeaderSignature(bytes)) {
    const err = new Error('No %PDF header found in file.');
    err.name = 'InvalidPDFException';
    throw err;
  }

  // Pass a copy so PDF.js worker transfer never detaches the caller's source buffer
  const task = pdfjsLib.getDocument({
    data: bytes.slice(),
    password,
    useSystemFonts: true,
  });

  return task.promise;
}

export async function destroyPdfDocumentProxy(
  proxy: pdfjsLib.PDFDocumentProxy | null | undefined,
): Promise<void> {
  if (!proxy) return;
  try {
    await proxy.loadingTask.destroy();
  } catch {
    // Ignore cleanup errors on already-destroyed tasks
  }
}

export interface PdfSearchMatch {
  pageNumber: number;
  snippet: string;
  occurrenceOnPage: number;
}

export async function searchPdfDocumentText(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  query: string,
): Promise<{ pageTexts: string[]; matches: PdfSearchMatch[] }> {
  const cleanQuery = query.trim().toLowerCase();
  const pageTexts: string[] = [];
  const matches: PdfSearchMatch[] = [];

  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const parts: string[] = [];
    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string') {
        parts.push(item.str);
      }
    }
    const pageText = parts.join(' ');
    pageTexts.push(pageText);

    if (cleanQuery) {
      const lower = pageText.toLowerCase();
      let idx = lower.indexOf(cleanQuery, 0);
      let occ = 0;
      while (idx !== -1 && matches.length < 400) {
        const start = Math.max(0, idx - 24);
        const end = Math.min(pageText.length, idx + cleanQuery.length + 32);
        const snippet =
          (start > 0 ? '…' : '') +
          pageText.slice(start, end).trim() +
          (end < pageText.length ? '…' : '');
        matches.push({
          pageNumber: p,
          snippet,
          occurrenceOnPage: occ,
        });
        occ += 1;
        idx = lower.indexOf(cleanQuery, idx + Math.max(1, cleanQuery.length));
      }
    }
  }

  return { pageTexts, matches };
}

export async function convertImageBytesToPng(
  bytes: Uint8Array,
  mimeType: string,
): Promise<{ pngBytes: Uint8Array; width: number; height: number }> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType || 'image/png' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = url;
    });
    const width = Math.max(1, img.naturalWidth || img.width || 800);
    const height = Math.max(1, img.naturalHeight || img.height || 600);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable for image export.');
    ctx.drawImage(img, 0, 0, width, height);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode image as PNG.'))),
        'image/png',
      );
    });
    const buf = await pngBlob.arrayBuffer();
    return { pngBytes: new Uint8Array(buf), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readImageDimensions(
  bytes: Uint8Array,
  mimeType: string,
): Promise<{ width: number; height: number }> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType || 'image/png' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image dimensions.'));
      el.src = url;
    });
    return {
      width: Math.max(1, img.naturalWidth || img.width || 800),
      height: Math.max(1, img.naturalHeight || img.height || 600),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
