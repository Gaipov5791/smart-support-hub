import mammoth from 'mammoth';

export type SupportedFileType = 'PDF' | 'DOCX';

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function detectFileType(file: File): SupportedFileType | null {
  const name = file.name.toLowerCase();
  const mime = file.type;

  if (mime === 'application/pdf' || name.endsWith('.pdf')) {
    return 'PDF';
  }

  if (mime === DOCX_MIME || name.endsWith('.docx')) {
    return 'DOCX';
  }

  return null;
}

export async function extractTextFromBuffer(
  buffer: Buffer,
  fileType: SupportedFileType
): Promise<string> {
  if (fileType === 'PDF') {
    // The package entry point runs a browser compatibility check during import.
    // Use the server parser directly to avoid that check in the route.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
      data: Buffer
    ) => Promise<{ text: string }>;
    const pdfData = await pdfParse(buffer);
    return pdfData.text ?? '';
  }

  const result = await mammoth.extractRawText({ buffer });
  return result.value ?? '';
}
