import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

function getStorageRoot(): string {
  const envDir = process.env.UPLOAD_DIR?.trim()
  if (envDir) return path.resolve(envDir)
  if (process.env.VERCEL) return path.resolve('/tmp', 'tonal-uploads')
  return path.resolve(process.cwd(), 'server', 'storage')
}

const ALLOWED_EXTENSIONS = new Set([
  '.xml',
  '.agc',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
])

export function sanitizeUploadFilename(original: string): string {
  const base = path.basename(original).replace(/[^a-zA-Z0-9._-]/g, '_')
  const ext = path.extname(base).toLowerCase()
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file extension "${ext || '(none)'}". Allowed: .xml, .agc, .jpg, .png, .webp`)
  }
  const id = crypto.randomBytes(8).toString('hex')
  const stem = base.slice(0, Math.max(1, base.length - ext.length)).slice(0, 48)
  return `${Date.now()}-${id}-${stem}${ext}`
}

export function resolveSafeStoragePath(filename: string): string {
  if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    throw new Error('Invalid storage filename.')
  }
  const root = getStorageRoot()
  const full = path.resolve(root, filename)
  if (!full.startsWith(root + path.sep)) {
    throw new Error('Path traversal rejected.')
  }
  return full
}

export async function ensureStorageDir(): Promise<void> {
  await fs.mkdir(getStorageRoot(), { recursive: true })
}

export async function saveUploadedFile(
  originalName: string,
  bytes: Uint8Array,
  maxBytes = 12 * 1024 * 1024,
): Promise<{ key: string; publicUrl: string; size: number }> {
  if (bytes.byteLength === 0) {
    throw new Error('Uploaded file is empty.')
  }
  if (bytes.byteLength > maxBytes) {
    throw new Error(`File exceeds maximum size (${Math.round(maxBytes / (1024 * 1024))} MB).`)
  }
  await ensureStorageDir()
  const key = sanitizeUploadFilename(originalName)
  const full = resolveSafeStoragePath(key)
  await fs.writeFile(full, bytes)
  return {
    key,
    publicUrl: `/api/uploads/${key}`,
    size: bytes.byteLength,
  }
}

export async function readStoredFile(filename: string): Promise<{ bytes: Buffer; contentType: string }> {
  const full = resolveSafeStoragePath(filename)
  const bytes = await fs.readFile(full)
  const ext = path.extname(filename).toLowerCase()
  const contentType =
    ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : 'application/xml; charset=utf-8'
  return { bytes, contentType }
}

/**
 * Returns presigned upload target metadata. Uses Cloudflare R2 endpoint contract
 * when R2_ACCOUNT_ID/R2_BUCKET are configured; falls back cleanly to local API storage.
 */
export function createPresignPlan(filename: string, contentType: string) {
  const key = sanitizeUploadFilename(filename)
  const r2Bucket = process.env.R2_BUCKET
  const r2Endpoint = process.env.R2_PUBLIC_URL

  if (r2Bucket && r2Endpoint) {
    return {
      mode: 'r2' as const,
      key,
      uploadUrl: `${r2Endpoint.replace(/\/$/, '')}/${key}`,
      publicUrl: `${r2Endpoint.replace(/\/$/, '')}/${key}`,
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      expiresInSeconds: 300,
      note: 'Configure AWS Signature V4 signing using R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY in production.',
    }
  }

  return {
    mode: 'local' as const,
    key,
    uploadUrl: '/api/presets',
    publicUrl: `/api/uploads/${key}`,
    method: 'POST',
    headers: {},
    expiresInSeconds: 300,
    note: 'Local persistent disk storage active (set R2_BUCKET + R2_PUBLIC_URL for Cloudflare R2).',
  }
}
