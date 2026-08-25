import fs from 'fs/promises'
import path from 'path'
import { config } from '../../shared/utils/config'

// Store files under <project-root>/uploads inside the container
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads')
const UPLOAD_DIR_PREFIX = UPLOAD_DIR + path.sep

async function ensureDir(filePath: string) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
}

function localPath(storageKey: string): string {
  const resolved = path.resolve(UPLOAD_DIR, storageKey)
  if (resolved !== UPLOAD_DIR && !resolved.startsWith(UPLOAD_DIR_PREFIX)) {
    throw new Error(`Path traversal detected in storageKey: ${storageKey}`)
  }
  return resolved
}

export const storageService = {
  async upload(storageKey: string, buffer: Buffer, _mimeType: string): Promise<void> {
    const dest = localPath(storageKey)
    await ensureDir(dest)
    await fs.writeFile(dest, buffer)
  },

  async getSignedDownloadUrl(storageKey: string, _ttlSeconds = 900): Promise<string> {
    // Validate boundary before constructing the URL — prevents traversal via crafted storageKey
    localPath(storageKey)
    const encoded = encodeURIComponent(storageKey)
    return `${config.app.apiBaseUrl}/api/v1/files/${encoded}`
  },

  async delete(storageKey: string): Promise<void> {
    try {
      await fs.unlink(localPath(storageKey))
    } catch {
      // Ignore if file doesn't exist
    }
  },

  buildStorageKey(userId: string, resumeId: string, versionId: string, ext: string): string {
    return `resumes/${userId}/${resumeId}/${versionId}.${ext}`
  },
}
