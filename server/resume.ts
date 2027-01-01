import path from 'node:path';
import { extractText } from 'unpdf';
import mammoth from 'mammoth';

export const MAX_RESUME_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_RESUME_CHARS = 16_000;

const ALLOWED_EXTS = new Set(['.pdf', '.docx', '.txt', '.md']);

export function isSupportedResumeFile(fileName: string): boolean {
  const ext = path.extname(fileName || '').toLowerCase();
  return ALLOWED_EXTS.has(ext);
}

function normalizeResumeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_RESUME_CHARS);
}

/**
 * Extracts plain text from an uploaded PDF, DOCX, TXT, or MD buffer in memory.
 * Uploaded files are never written to disk or persisted by default.
 */
export async function parseResumeBuffer(fileName: string, buffer: Buffer): Promise<string> {
  if (buffer.length === 0) {
    throw new Error('The uploaded resume file is empty.');
  }
  if (buffer.length > MAX_RESUME_BYTES) {
    throw new Error('Resume file exceeds the 2 MB size limit.');
  }
  const ext = path.extname(fileName || '').toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    throw new Error('Unsupported file type. Upload a PDF, DOCX, TXT, or MD resume.');
  }

  if (ext === '.txt' || ext === '.md') {
    return normalizeResumeText(buffer.toString('utf8'));
  }

  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer });
    const text = normalizeResumeText(result.value ?? '');
    if (!text) {
      throw new Error('No readable text found in this DOCX file.');
    }
    return text;
  }

  // .pdf via unpdf (pure JS, no native dependencies)
  const pdfResult = await extractText(new Uint8Array(buffer), { mergePages: true });
  const raw = Array.isArray(pdfResult.text) ? pdfResult.text.join('\n') : String(pdfResult.text ?? '');
  const text = normalizeResumeText(raw);
  if (!text) {
    throw new Error('No selectable text found in this PDF. Try a text-based PDF or paste your resume text.');
  }
  return text;
}
