import multer from 'multer'
import path from 'path'
import { AppError } from '../../shared/errors/AppError'

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

// Sanitize originalname — strip path separators and traversal sequences
// so user-controlled filenames cannot be used in path construction or logs
function sanitizeFilename(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 255)
}

// Magic bytes for allowed file types
// These are read from the actual buffer — cannot be spoofed via Content-Type header
const MAGIC_BYTES: Array<{ mime: string; bytes: number[]; offset: number }> = [
  // PDF: %PDF
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46], offset: 0 },
  // DOCX (ZIP-based): PK\x03\x04
  {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    bytes: [0x50, 0x4b, 0x03, 0x04],
    offset: 0,
  },
]

function detectMimeFromBuffer(buffer: Buffer): string | null {
  for (const sig of MAGIC_BYTES) {
    if (buffer.length < sig.offset + sig.bytes.length) continue
    const match = sig.bytes.every((byte, i) => buffer[sig.offset + i] === byte)
    if (match) return sig.mime
  }
  return null
}

export function validateFileBuffer(buffer: Buffer, declaredMime: string): string {
  const detectedMime = detectMimeFromBuffer(buffer)

  if (!detectedMime) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'File type not supported. Only PDF and DOCX are accepted.')
  }

  // Declared MIME must match detected MIME — prevents Content-Type spoofing
  if (detectedMime !== declaredMime) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'File content does not match declared file type.')
  }

  return detectedMime
}

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,       // Only one file per request
    fields: 0,      // No extra form fields allowed on upload endpoint
  },
  fileFilter(_req, file, cb) {
    // Sanitize originalname before any downstream use
    file.originalname = sanitizeFilename(file.originalname)
    // First-pass: reject obviously wrong MIME types before reading the buffer
    const allowedMimes = MAGIC_BYTES.map((m) => m.mime)
    if (!allowedMimes.includes(file.mimetype)) {
      return cb(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only PDF and DOCX files are accepted'))
    }
    cb(null, true)
  },
})
