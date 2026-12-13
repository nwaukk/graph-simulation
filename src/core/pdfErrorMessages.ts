export const PDF_WARN_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB warning threshold
export const PDF_MAX_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB hard browser safety limit
export const PDF_WARN_PAGE_COUNT = 120;

export interface PdfLoadErrorInfo {
  kind: 'password-required' | 'password-incorrect' | 'damaged' | 'too-large' | 'unsupported';
  title: string;
  message: string;
  suggestion: string;
}

export function formatFileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function checkReferenceFileSize(
  bytes: number,
):
  | { status: 'ok' }
  | { status: 'warn'; message: string }
  | { status: 'reject'; error: PdfLoadErrorInfo } {
  if (bytes <= 0) {
    return {
      status: 'reject',
      error: {
        kind: 'damaged',
        title: 'File is empty',
        message: 'The selected file contains 0 bytes and cannot be opened.',
        suggestion: 'Check that the file finished saving or export a fresh copy and try again.',
      },
    };
  }
  if (bytes > PDF_MAX_SIZE_BYTES) {
    return {
      status: 'reject',
      error: {
        kind: 'too-large',
        title: 'File is too large for browser memory',
        message: `This file is ${formatFileSizeLabel(bytes)}, above the ${formatFileSizeLabel(PDF_MAX_SIZE_BYTES)} browser safety limit.`,
        suggestion:
          'Split the PDF into smaller chapters or export at a lower image resolution before opening.',
      },
    };
  }
  if (bytes > PDF_WARN_SIZE_BYTES) {
    return {
      status: 'warn',
      message: `Large file (${formatFileSizeLabel(bytes)}): pages and thumbnails will render on demand to keep GraphBook Pro responsive.`,
    };
  }
  return { status: 'ok' };
}

export function hasPdfHeaderSignature(bytes: Uint8Array): boolean {
  const scanLen = Math.min(bytes.length, 1024);
  const headerSlice = bytes.subarray(0, scanLen);
  const text = String.fromCharCode(...headerSlice);
  return text.includes('%PDF-');
}

export function classifyPdfError(err: unknown): PdfLoadErrorInfo {
  const errObj = err as { name?: string; message?: string; code?: number } | null;
  const name = (errObj?.name ?? '').toLowerCase();
  const message = (errObj?.message ?? '').toLowerCase();
  const code = errObj?.code;

  if (
    name.includes('password') ||
    message.includes('password') ||
    code === 1 ||
    code === 2
  ) {
    // PDF.js PasswordResponses: NEED_PASSWORD = 1, INCORRECT_PASSWORD = 2
    if (code === 2 || message.includes('incorrect')) {
      return {
        kind: 'password-incorrect',
        title: 'Incorrect PDF password',
        message: 'That password did not unlock this PDF document.',
        suggestion: 'Re-enter the document password or save an unlocked copy of the PDF.',
      };
    }
    return {
      kind: 'password-required',
      title: 'Password-protected PDF',
      message: 'This PDF is encrypted and requires a password before pages can be viewed.',
      suggestion: 'Enter the password below to unlock it in memory, or save an unencrypted PDF.',
    };
  }

  if (
    name.includes('invalidpdf') ||
    name.includes('format') ||
    message.includes('invalid pdf') ||
    message.includes('corrupt') ||
    message.includes('damaged') ||
    message.includes('xref') ||
    message.includes('no pdf header')
  ) {
    return {
      kind: 'damaged',
      title: 'Damaged or unreadable PDF',
      message:
        'GraphBook Pro could not read this PDF because the file structure is damaged, incomplete or not a valid PDF.',
      suggestion:
        'Check that the download completed, or open the file in a PDF viewer and print/export a clean copy.',
    };
  }

  return {
    kind: 'damaged',
    title: 'Could not open PDF file',
    message: err instanceof Error ? err.message : 'An unexpected error occurred while reading this file.',
    suggestion: 'Verify the file is a valid PDF or PNG/JPEG image and try again.',
  };
}
