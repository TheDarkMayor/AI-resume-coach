import fs from 'fs/promises'
import path from 'path'
import { config } from '../../shared/utils/config'

// Store files under <project-root>/uploads inside the container
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads')

async function ensureDir(filePath: string) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
}

function localPath(storageKey: string): string {
  return path.join(UPLOAD_DIR, storageKey)
}

export const storageService = {
  async upload(storageKey: string, buffer: Buffer, _mimeType: string): Promise<void> {
    const dest = localPath(storageKey)
    await ensureDir(dest)
    await fs.writeFile(dest, buffer)
  },

  async getSignedDownloadUrl(storageKey: string, _ttlSeconds = 900): Promise<string> {
    // Return a direct API URL — the frontend hits /api/v1/files/:key to download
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
