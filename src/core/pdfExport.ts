import {
  BlendMode,
  degrees,
  LineCapStyle,
  PDFDocument,
  type PDFFont,
  type PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import {
  COMMENT_PIN_RADIUS_PT,
  getPdfInkOutlinePolygon,
  getPdfVisualBasis,
  normalizePdfRotation,
  STICKY_NOTE_SIZE_PT,
  triangleVerticesForShapePdf,
} from './pdfCoordinates';
import type {
  PdfAnnotation,
  PdfPoint,
  PdfRotationDeg,
} from './types';

function hexToRgbColor(hex: string) {
  const clean = hex.replace(/^#/, '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return rgb(
    (Number.isFinite(r) ? r : 27) / 255,
    (Number.isFinite(g) ? g : 42) / 255,
    (Number.isFinite(b) ? b : 74) / 255,
  );
}

/**
 * Replaces characters outside WinAnsi so pdf-lib's StandardFonts never throw on Unicode math symbols.
 */
function sanitizeWinAnsiText(input: string): string {
  return input
    .replace(/\u2212/g, '-') // Unicode minus
    .replace(/\u2013|\u2014/g, '-') // En/em dash
    .replace(/\u00d7/g, 'x') // Multiplication sign
    .replace(/\u00f7/g, '/') // Division sign
    .replace(/\u2248/g, '~=') // Approx
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u00b2/g, '^2')
    .replace(/\u00b3/g, '^3')
    .replace(/\u03c0/g, 'pi')
    .replace(/\u221a/g, 'sqrt')
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, '?');
}

function wrapTextToLines(text: string, maxCharsPerLine: number): string[] {
  const clean = sanitizeWinAnsiText(text || '');
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.length === 0) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        if (word.length <= maxCharsPerLine) {
          current = word;
        } else {
          for (let i = 0; i < word.length; i += maxCharsPerLine) {
            lines.push(word.slice(i, i + maxCharsPerLine));
          }
          current = '';
        }
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

function polygonToPdfLibSvgPath(poly: PdfPoint[]): string {
  if (poly.length === 0) return '';
  const parts = [`M ${poly[0].x.toFixed(2)} ${(-poly[0].y).toFixed(2)}`];
  for (let i = 1; i < poly.length; i++) {
    parts.push(`L ${poly[i].x.toFixed(2)} ${(-poly[i].y).toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

function drawAnnotationOnPdfPage(
  page: PDFPage,
  annot: PdfAnnotation,
  fontRegular: PDFFont,
  fontBold: PDFFont,
): void {
  const strokeColor = hexToRgbColor(annot.color);

  switch (annot.kind) {
    case 'pen':
    case 'pencil':
    case 'highlighter': {
      const poly = getPdfInkOutlinePolygon(annot);
      if (poly.length < 3) return;
      const svgPath = polygonToPdfLibSvgPath(poly);
      page.drawSvgPath(svgPath, {
        x: 0,
        y: 0,
        color: strokeColor,
        opacity: Math.max(0.05, Math.min(1, annot.opacity)),
        borderWidth: 0,
        blendMode: annot.kind === 'highlighter' ? BlendMode.Multiply : BlendMode.Normal,
      });
      return;
    }

    case 'line':
    case 'arrow': {
      const opacity = Math.max(0.05, Math.min(1, annot.opacity));
      page.drawLine({
        start: { x: annot.start.x, y: annot.start.y },
        end: { x: annot.end.x, y: annot.end.y },
        thickness: Math.max(0.5, annot.widthPt),
        color: strokeColor,
        opacity,
        lineCap: LineCapStyle.Round,
      });
      if (annot.kind === 'arrow') {
        const dx = annot.end.x - annot.start.x;
        const dy = annot.end.y - annot.start.y;
        const len = Math.hypot(dx, dy);
        if (len > 2) {
          const ux = dx / len;
          const uy = dy / len;
          const px = -uy;
          const py = ux;
          const headLen = Math.min(len * 0.45, Math.max(8, annot.widthPt * 4.5));
          const headHalf = headLen * 0.45;
          const leftWing = {
            x: annot.end.x - ux * headLen + px * headHalf,
            y: annot.end.y - uy * headLen + py * headHalf,
          };
          const rightWing = {
            x: annot.end.x - ux * headLen - px * headHalf,
            y: annot.end.y - uy * headLen - py * headHalf,
          };
          const headPoly = [annot.end, leftWing, rightWing];
          page.drawSvgPath(polygonToPdfLibSvgPath(headPoly), {
            x: 0,
            y: 0,
            color: strokeColor,
            opacity,
            borderWidth: 0,
          });
        }
      }
      return;
    }

    case 'shape': {
      const opacity = Math.max(0.05, Math.min(1, annot.opacity));
      const fill = annot.fillColor ? hexToRgbColor(annot.fillColor) : undefined;
      if (annot.shapeType === 'rectangle') {
        page.drawRectangle({
          x: annot.x,
          y: annot.y,
          width: Math.max(1, annot.width),
          height: Math.max(1, annot.height),
          borderColor: strokeColor,
          borderWidth: Math.max(0.5, annot.widthPt),
          borderOpacity: opacity,
          color: fill,
          opacity: fill ? opacity * 0.35 : undefined,
        });
      } else if (annot.shapeType === 'ellipse') {
        page.drawEllipse({
          x: annot.x + annot.width / 2,
          y: annot.y + annot.height / 2,
          xScale: Math.max(0.5, annot.width / 2),
          yScale: Math.max(0.5, annot.height / 2),
          borderColor: strokeColor,
          borderWidth: Math.max(0.5, annot.widthPt),
          borderOpacity: opacity,
          color: fill,
          opacity: fill ? opacity * 0.35 : undefined,
        });
      } else {
        const tri = triangleVerticesForShapePdf(annot);
        page.drawSvgPath(polygonToPdfLibSvgPath(tri), {
          x: 0,
          y: 0,
          borderColor: strokeColor,
          borderWidth: Math.max(0.5, annot.widthPt),
          borderOpacity: opacity,
          color: fill,
          opacity: fill ? opacity * 0.35 : undefined,
          borderLineCap: LineCapStyle.Round,
        });
      }
      return;
    }

    case 'text': {
      const rot = normalizePdfRotation(annot.originRotDeg);
      const { right, down } = getPdfVisualBasis(rot);
      const lines = wrapTextToLines(
        annot.text || 'Note',
        Math.max(10, Math.floor((annot.widthPt - 8) / (annot.fontSizePt * 0.56))),
      );
      const lineStep = annot.fontSizePt * 1.3;
      const boxHeight = Math.max(annot.fontSizePt * 1.5, lines.length * lineStep + 8);

      if (annot.backgroundColor) {
        const bgBotLeftX = annot.x + down.dx * boxHeight;
        const bgBotLeftY = annot.y + down.dy * boxHeight;
        page.drawRectangle({
          x: bgBotLeftX,
          y: bgBotLeftY,
          width: annot.widthPt,
          height: boxHeight,
          rotate: degrees(rot),
          color: hexToRgbColor(annot.backgroundColor),
          opacity: 0.92,
          borderColor: strokeColor,
          borderWidth: 0.75,
        });
      }

      for (let i = 0; i < lines.length; i++) {
        const baselineDownDist = 4 + annot.fontSizePt * 0.88 + i * lineStep;
        const bx = annot.x + right.dx * 4 + down.dx * baselineDownDist;
        const by = annot.y + right.dy * 4 + down.dy * baselineDownDist;
        page.drawText(lines[i], {
          x: bx,
          y: by,
          size: annot.fontSizePt,
          font: fontRegular,
          color: strokeColor,
          rotate: degrees(rot),
        });
      }
      return;
    }

    case 'sticky-note': {
      const rot = normalizePdfRotation(annot.originRotDeg);
      const { right, down } = getPdfVisualBasis(rot);
      const cardW = STICKY_NOTE_SIZE_PT.width;
      const cardH = STICKY_NOTE_SIZE_PT.height;
      const botLeftX = annot.x + down.dx * cardH;
      const botLeftY = annot.y + down.dy * cardH;

      page.drawRectangle({
        x: botLeftX,
        y: botLeftY,
        width: cardW,
        height: cardH,
        rotate: degrees(rot),
        color: hexToRgbColor(annot.color),
        opacity: 0.94,
        borderColor: rgb(0.28, 0.25, 0.16),
        borderWidth: 1,
      });

      // Header strip on sticky note
      const hdrBotLeftX = annot.x + down.dx * 16;
      const hdrBotLeftY = annot.y + down.dy * 16;
      page.drawRectangle({
        x: hdrBotLeftX,
        y: hdrBotLeftY,
        width: cardW,
        height: 16,
        rotate: degrees(rot),
        color: rgb(0.18, 0.2, 0.26),
        opacity: 0.14,
      });

      page.drawText('NOTE', {
        x: annot.x + right.dx * 6 + down.dx * 11,
        y: annot.y + right.dy * 6 + down.dy * 11,
        size: 7.5,
        font: fontBold,
        color: rgb(0.15, 0.18, 0.28),
        rotate: degrees(rot),
      });

      const lines = wrapTextToLines(annot.text || 'Sticky note', 22).slice(0, 5);
      for (let i = 0; i < lines.length; i++) {
        const downDist = 28 + i * 11.5;
        page.drawText(lines[i], {
          x: annot.x + right.dx * 6 + down.dx * downDist,
          y: annot.y + right.dy * 6 + down.dy * downDist,
          size: 9,
          font: fontRegular,
          color: rgb(0.11, 0.16, 0.29),
          rotate: degrees(rot),
        });
      }
      return;
    }

    case 'comment': {
      const rot = normalizePdfRotation(annot.originRotDeg);
      const { right, down } = getPdfVisualBasis(rot);
      const pinColor = hexToRgbColor(annot.color);

      page.drawCircle({
        x: annot.x,
        y: annot.y,
        size: COMMENT_PIN_RADIUS_PT,
        color: pinColor,
        borderColor: rgb(1, 1, 1),
        borderWidth: 1.5,
        opacity: annot.resolved ? 0.55 : 0.96,
      });

      const numText = String(annot.numberLabel);
      page.drawText(numText, {
        x: annot.x - right.dx * (numText.length > 1 ? 5 : 2.8) + down.dx * 3,
        y: annot.y - right.dy * (numText.length > 1 ? 5 : 2.8) + down.dy * 3,
        size: 8.5,
        font: fontBold,
        color: rgb(1, 1, 1),
        rotate: degrees(rot),
      });

      if (annot.text.trim()) {
        const calloutTopLeftX = annot.x + right.dx * (COMMENT_PIN_RADIUS_PT + 5) - down.dx * 10;
        const calloutTopLeftY = annot.y + right.dy * (COMMENT_PIN_RADIUS_PT + 5) - down.dy * 10;
        const lines = wrapTextToLines(
          `${annot.resolved ? '[Resolved] ' : ''}${annot.text}`,
          24,
        ).slice(0, 4);
        const boxW = 128;
        const boxH = Math.max(24, lines.length * 10.5 + 10);
        page.drawRectangle({
          x: calloutTopLeftX + down.dx * boxH,
          y: calloutTopLeftY + down.dy * boxH,
          width: boxW,
          height: boxH,
          rotate: degrees(rot),
          color: rgb(0.99, 0.99, 0.97),
          opacity: 0.95,
          borderColor: pinColor,
          borderWidth: 0.9,
        });
        for (let i = 0; i < lines.length; i++) {
          const d = 12 + i * 10.5;
          page.drawText(lines[i], {
            x: calloutTopLeftX + right.dx * 5 + down.dx * d,
            y: calloutTopLeftY + right.dy * 5 + down.dy * d,
            size: 8,
            font: fontRegular,
            color: rgb(0.11, 0.16, 0.29),
            rotate: degrees(rot),
          });
        }
      }
      return;
    }
  }
}

export interface ExportAnnotatedPdfOptions {
  userRotation?: PdfRotationDeg;
  imageWidthPx?: number;
  imageHeightPx?: number;
}

/**
 * Creates a brand-new annotated PDF copy using pdf-lib.
 * Never mutates the caller's sourceBytes.
 */
export async function exportAnnotatedPdf(
  sourceBytes: Uint8Array,
  sourceKind: 'pdf' | 'image',
  mimeType: string,
  annotations: PdfAnnotation[],
  options: ExportAnnotatedPdfOptions = {},
): Promise<Uint8Array> {
  const userRot = normalizePdfRotation(options.userRotation ?? 0);

  if (sourceKind === 'image') {
    const pdfDoc = await PDFDocument.create();
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const bytesCopy = sourceBytes.slice();
    const isJpg = /jpe?g/i.test(mimeType);
    const embedded = isJpg
      ? await pdfDoc.embedJpg(bytesCopy)
      : await pdfDoc.embedPng(bytesCopy);

    const w = options.imageWidthPx || embedded.width || 800;
    const h = options.imageHeightPx || embedded.height || 600;
    const page = pdfDoc.addPage([w, h]);
    page.drawImage(embedded, { x: 0, y: 0, width: w, height: h });

    if (userRot !== 0) {
      page.setRotation(degrees(userRot));
    }

    const sorted = annotations
      .filter((a) => a.pageNumber === 1)
      .slice()
      .sort((a, b) => a.zIndex - b.zIndex);
    for (const annot of sorted) {
      drawAnnotationOnPdfPage(page, annot, fontRegular, fontBold);
    }

    return pdfDoc.save();
  }

  // Never alter the original array buffer: always clone first
  const pdfDoc = await PDFDocument.load(sourceBytes.slice(), { ignoreEncryption: false });
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pages = pdfDoc.getPages();
  for (let idx = 0; idx < pages.length; idx++) {
    const pageNumber = idx + 1;
    const page = pages[idx];
    const inherent = normalizePdfRotation(page.getRotation().angle);
    const effective = normalizePdfRotation(inherent + userRot);
    if (effective !== inherent) {
      page.setRotation(degrees(effective));
    }

    const pageAnnots = annotations
      .filter((a) => a.pageNumber === pageNumber)
      .slice()
      .sort((a, b) => a.zIndex - b.zIndex);

    for (const annot of pageAnnots) {
      drawAnnotationOnPdfPage(page, annot, fontRegular, fontBold);
    }
  }

  return pdfDoc.save();
}

/**
 * Generates an interactive multi-page mathematics sample worksheet PDF (with page 2
 * natively rotated 90° clockwise to showcase rotated-page reading, annotation and export).
 */
export async function createSampleMathWorksheetPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Page 1: A4 Portrait (595 x 842 pt)
  const p1 = doc.addPage([595, 842]);
  p1.drawText('GraphBook Pro - Practice Mathematics Questions', {
    x: 48,
    y: 786,
    size: 16,
    font: bold,
    color: rgb(0.11, 0.16, 0.29),
  });
  p1.drawText('Use the highlight, pen, sticky note or text tools, or solve on the graph beside this sheet.', {
    x: 48,
    y: 764,
    size: 10.5,
    font,
    color: rgb(0.29, 0.35, 0.47),
  });
  p1.drawLine({
    start: { x: 48, y: 752 },
    end: { x: 547, y: 752 },
    thickness: 1,
    color: rgb(0.77, 0.82, 0.8),
  });

  const q1Lines = [
    'Question 1: Linear and Quadratic Graphs',
    '(a) Copy and complete a table of values for y = x^2 - 4x + 3 for -1 <= x <= 5.',
    '(b) Plot y = x^2 - 4x + 3 using a scale of 2 cm to 1 unit on the X-axis and',
    '    1 cm to 1 unit on the Y-axis.',
    '(c) State the turning point, axis of symmetry and roots of the curve.',
    '(d) On the same axes, draw y = 2x - 2 and find the intersections.',
  ];
  q1Lines.forEach((line, i) => {
    p1.drawText(line, {
      x: 48,
      y: 710 - i * 22,
      size: i === 0 ? 12.5 : 11,
      font: i === 0 ? bold : font,
      color: rgb(0.11, 0.16, 0.29),
    });
  });

  const q2Lines = [
    'Question 2: Simultaneous Equations',
    'Solve simultaneously using both graphical and algebraic methods:',
    '    2x + y = 8',
    '     x + y = 5',
    'Mark the intersection P on your graph and draw dotted projections to both axes.',
  ];
  q2Lines.forEach((line, i) => {
    p1.drawText(line, {
      x: 48,
      y: 520 - i * 22,
      size: i === 0 ? 12.5 : 11,
      font: i === 0 ? bold : font,
      color: rgb(0.11, 0.16, 0.29),
    });
  });

  p1.drawText('Page 1 of 2', {
    x: 492,
    y: 36,
    size: 9.5,
    font,
    color: rgb(0.4, 0.46, 0.55),
  });

  // Page 2: Stored as 595 x 842 MediaBox with native /Rotate = 90 (displays landscape 842 x 595)
  const p2 = doc.addPage([595, 842]);
  p2.setRotation(degrees(90));
  p2.drawText('Question 3: Trigonometry, Circles & Inequalities (Landscape Page)', {
    x: 70,
    y: 48,
    size: 14,
    font: bold,
    color: rgb(0.11, 0.16, 0.29),
    rotate: degrees(90),
  });
  const q3Lines = [
    '(a) Switch angle mode to Degrees and plot y = sin(x) for 0 <= x <= 360.',
    '    Verify that the curve passes through (90, 1) and (270, -1).',
    '(b) Plot x^2 + y^2 = 25 using equal X and Y scales (e.g. 1 cm to 1 unit).',
    '(c) Shade the unwanted region for the inequality y < 2x + 1.',
    '(d) Use the Transformation Laboratory to compare y = x^2 with y = (x - 2)^2.',
  ];
  q3Lines.forEach((line, i) => {
    p2.drawText(line, {
      x: 112 + i * 26,
      y: 48,
      size: 11,
      font,
      color: rgb(0.11, 0.16, 0.29),
      rotate: degrees(90),
    });
  });
  p2.drawText('Page 2 of 2 (Rotated /Rotate 90 sheet)', {
    x: 540,
    y: 48,
    size: 9.5,
    font,
    color: rgb(0.4, 0.46, 0.55),
    rotate: degrees(90),
  });

  return doc.save();
}
