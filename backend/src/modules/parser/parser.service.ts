import pdfParse from 'pdf-parse'
import mammoth from 'mammoth'
import { AppError } from '../../shared/errors/AppError'

const SUPPORTED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const

export type SupportedMimeType = (typeof SUPPORTED_MIME_TYPES)[number]

export function isSupportedMimeType(mime: string): mime is SupportedMimeType {
  return (SUPPORTED_MIME_TYPES as readonly string[]).includes(mime)
}

export const parserService = {
  async extractText(buffer: Buffer, mimeType: string): Promise<string> {
    if (!isSupportedMimeType(mimeType)) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only PDF and DOCX files are supported')
    }

    let raw: string

    if (mimeType === 'application/pdf') {
      const result = await pdfParse(buffer)
      raw = result.text
    } else {
      const result = await mammoth.extractRawText({ buffer })
      raw = result.value
    }

    return normalizeText(raw)
  },
}

function normalizeText(text: string): string {
  return text
    .replace(/\x00/g, '')        // strip null bytes rejected by PostgreSQL UTF-8
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n') // collapse excessive blank lines
    .replace(/[ \t]+/g, ' ')    // collapse horizontal whitespace
    .trim()
}
