import { getDesktopApi } from './desktop';
import { exportPageToSvgString, type PageExportOptions } from './pageExport';
import { A4_HEIGHT_MM, A4_WIDTH_MM, type BookletPage } from './types';

function triggerAnchorDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadBlobFile(blob: Blob, fileName: string): void {
  const desktopApi = getDesktopApi();
  if (desktopApi) {
    void blob
      .arrayBuffer()
      .then((buffer) =>
        desktopApi.saveFile({
          data: buffer,
          suggestedName: fileName,
          mimeType: blob.type || undefined,
        }),
      )
      .then((result) => {
        if (!result.ok && !result.cancelled) {
          triggerAnchorDownload(blob, fileName);
        }
      })
      .catch(() => {
        triggerAnchorDownload(blob, fileName);
      });
    return;
  }
  triggerAnchorDownload(blob, fileName);
}

export function downloadTextFile(text: string, fileName: string, mimeType: string): void {
  const blob = new Blob([text], { type: `${mimeType};charset=utf-8` });
  downloadBlobFile(blob, fileName);
}

export function downloadBytesFile(bytes: Uint8Array, fileName: string, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  downloadBlobFile(blob, fileName);
}

export async function rasterizeSvgToImageBlob(
  svgString: string,
  widthMm: number,
  heightMm: number,
  dpi: number,
  format: 'png' | 'jpeg',
): Promise<Blob> {
  const safeDpi = Math.max(72, Math.min(600, dpi));
  const targetW = Math.max(100, Math.round((widthMm / 25.4) * safeDpi));
  const targetH = Math.max(100, Math.round((heightMm / 25.4) * safeDpi));

  // Replace mm width/height with pixel dimensions on root <svg> so browser rasterisation matches target DPI cleanly
  const pxSvg = svgString.replace(
    /(<svg[^>]*?)width="[^"]*"\s+height="[^"]*"/,
    `$1width="${targetW}" height="${targetH}"`,
  );

  const svgBlob = new Blob([pxSvg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not rasterise SVG page image.'));
      image.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not create 2D canvas context for image export.');
    }

    if (format === 'jpeg') {
      ctx.fillStyle = '#FEFEFC';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const quality = format === 'jpeg' ? 0.94 : undefined;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error(`Browser failed to encode ${format.toUpperCase()} image.`));
        },
        mime,
        quality,
      );
    });
    return blob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export async function exportPageAsRasterBlob(
  page: BookletPage,
  format: 'png' | 'jpeg',
  dpi = 300,
  options: PageExportOptions = {},
): Promise<Blob> {
  const widthMm = page.config.pageWidthMm ?? A4_WIDTH_MM;
  const heightMm = page.config.pageHeightMm ?? A4_HEIGHT_MM;
  const svg = exportPageToSvgString(page, options);
  return rasterizeSvgToImageBlob(svg, widthMm, heightMm, dpi, format);
}

/**
 * Prints one or more pages at true physical millimetre dimensions using a hidden print iframe
 * (never triggers window.open popups). Uses @page CSS with exact mm sizes.
 */
export function printBookletPagesTrueSize(
  pages: ReadonlyArray<BookletPage>,
  options: PageExportOptions = {},
): void {
  if (pages.length === 0) return;

  const firstW = pages[0].config.pageWidthMm ?? A4_WIDTH_MM;
  const firstH = pages[0].config.pageHeightMm ?? A4_HEIGHT_MM;

  const pageRules = pages
    .map((page, index) => {
      const wMm = page.config.pageWidthMm ?? A4_WIDTH_MM;
      const hMm = page.config.pageHeightMm ?? A4_HEIGHT_MM;
      return `  @page gbpage-${index} { size: ${wMm}mm ${hMm}mm; margin: 0; }`;
    })
    .join('\n');

  const svgSheets = pages.map((page, index) => {
    const wMm = page.config.pageWidthMm ?? A4_WIDTH_MM;
    const hMm = page.config.pageHeightMm ?? A4_HEIGHT_MM;
    const svg = exportPageToSvgString(page, options);
    const pageBreak = index < pages.length - 1 ? 'page-break-after: always; break-after: page;' : '';
    return `<section class="sheet" style="page:gbpage-${index};width:${wMm}mm;height:${hMm}mm;${pageBreak}">${svg}</section>`;
  });

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>GraphBook Pro Print</title>
<style>
  @page {
    size: ${firstW}mm ${firstH}mm;
    margin: 0;
  }
${pageRules}
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
  }
  .sheet {
    margin: 0;
    padding: 0;
    overflow: hidden;
  }
  .sheet svg {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
</head>
<body>
${svgSheets.join('\n')}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '1px';
  iframe.style.height = '1px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  };

  const doc = iframe.contentDocument;
  if (!doc) {
    cleanup();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(cleanup, 3000);
    }
  }, 180);
}
