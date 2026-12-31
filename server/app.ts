import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { cors } from 'hono/cors'
import { z } from 'zod'
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  verifyPassword,
  verifySessionToken,
} from './auth'
import { createSqliteClient, type DbClient } from './db/client'
import { seedDatabase } from './db/seed'
import type { DeviceRecord } from './domain/devices'
import { extractSampleExif } from './domain/exif'
import { mergePresetForDevice } from './domain/gcamMerger'
import { parseGcamConfig, type LookVector, type ToneCurvePoint } from './domain/gcamParser'
import { computeLookSimilarity, poolCompatibleDevices } from './domain/pooling'
import { getPortByIdOrName } from './domain/ports'
import {
  createPresignPlan,
  readStoredFile,
  saveUploadedFile,
} from './storage/adapter'

interface DeviceRow {
  id: string
  name: string
  brand: string
  codename: string
  release_year: number
  sensor: string
  sensor_family: string
  sensor_size: string
  isp_family: DeviceRecord['ispFamily']
  soc: string
  recommended_port: DeviceRecord['recommendedPort']
  supported_ports_json: string
  aux_ids_json: string
  aux_topology: DeviceRecord['auxTopology']
  noise_model_key: string
  awb_model: string
  interface_device: string
  black_level: string
  notes: string
}

interface PresetRow {
  id: string
  slug: string
  title: string
  subtitle: string
  category: string
  style_cluster: string
  author: string
  version: string
  port_id: string
  port_name: string
  source_device_id: string
  compatibility_json: string
  downloads: number
  updated_at: string
  aspect_ratio: string
  width: number
  height: number
  before_src: string
  after_src: string
  description: string
  tags_json: string
  exif_json: string
  curve_json: string
  params_json: string
  look_keys_json: string
  look_vector_json: string
  lut_reference: string | null
  raw_config_filename: string | null
}

function rowToDevice(r: DeviceRow): DeviceRecord {
  return {
    id: r.id,
    name: r.name,
    brand: r.brand,
    codename: r.codename,
    releaseYear: r.release_year,
    sensor: r.sensor,
    sensorFamily: r.sensor_family,
    sensorSize: r.sensor_size,
    ispFamily: r.isp_family,
    soc: r.soc,
    recommendedPort: r.recommended_port,
    supportedPorts: JSON.parse(r.supported_ports_json),
    auxIds: JSON.parse(r.aux_ids_json),
    auxTopology: r.aux_topology,
    noiseModelKey: r.noise_model_key,
    awbModel: r.awb_model,
    interfaceDevice: r.interface_device,
    blackLevel: r.black_level,
    notes: r.notes,
  }
}

function formatDownloads(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function rowToPreset(r: PresetRow, includeRawKeys = true) {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    subtitle: r.subtitle,
    category: r.category,
    styleCluster: r.style_cluster,
    author: r.author,
    version: r.version,
    portId: r.port_id,
    port: r.port_name,
    sourceDeviceId: r.source_device_id,
    compatibility: JSON.parse(r.compatibility_json) as string[],
    downloadsCount: Number(r.downloads),
    downloads: formatDownloads(Number(r.downloads)),
    updatedAt: r.updated_at,
    aspectRatio: r.aspect_ratio,
    width: Number(r.width),
    height: Number(r.height),
    beforeSrc: r.before_src,
    afterSrc: r.after_src,
    description: r.description,
    tags: JSON.parse(r.tags_json) as string[],
    exif: JSON.parse(r.exif_json),
    curve: JSON.parse(r.curve_json) as ToneCurvePoint[],
    params: JSON.parse(r.params_json),
    rawLibpatcher: includeRawKeys && r.look_keys_json ? (JSON.parse(r.look_keys_json) as Record<string, string>) : {},
    lookVector: JSON.parse(r.look_vector_json) as LookVector,
    lutReference: r.lut_reference,
    rawConfigUrl: r.raw_config_filename?.startsWith('/real-configs/') ? r.raw_config_filename : null,
  }
}

const PRESET_LIST_COLUMNS = `
  id, slug, title, subtitle, category, style_cluster, author, version,
  port_id, port_name, source_device_id, compatibility_json, downloads,
  updated_at, aspect_ratio, width, height, before_src, after_src,
  description, tags_json, exif_json, curve_json, params_json,
  '' as look_keys_json, look_vector_json, lut_reference, raw_config_filename
`

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'preset'
}

async function readJsonBody(c: import('hono').Context): Promise<unknown | null> {
  try {
    return await c.req.json()
  } catch {
    return null
  }
}

async function loadFullMergeablePreset(row: PresetRow) {
  const preset = rowToPreset(row)
  const rawName = row.raw_config_filename
  if (rawName) {
    try {
      let xmlText: string | null = null
      if (rawName.startsWith('/real-configs/')) {
        const base = path.basename(rawName)
        const candidates = [
          path.resolve(process.cwd(), 'public', 'real-configs', base),
          path.resolve(process.cwd(), 'dist', 'real-configs', base),
        ]
        for (const candidate of candidates) {
          try {
            xmlText = await fs.readFile(candidate, 'utf8')
            break
          } catch {
            // Try next asset directory
          }
        }
      } else {
        const stored = await readStoredFile(rawName)
        xmlText = stored.bytes.toString('utf8')
      }

      if (xmlText) {
        const parsed = parseGcamConfig(xmlText, path.basename(rawName))
        return {
          slug: preset.slug,
          title: preset.title,
          version: preset.version,
          author: preset.author,
          sourcePort: preset.port,
          sourcePortId: preset.portId,
          curve: parsed.curve,
          hasExplicitCurve: parsed.hasExplicitCurve,
          lookKeys: parsed.lookKeys,
          lutReference: parsed.lutReference ?? preset.lutReference,
        }
      }
    } catch {
      // Fall back to DB snapshot if original file is temporarily unavailable
    }
  }

  return {
    slug: preset.slug,
    title: preset.title,
    version: preset.version,
    author: preset.author,
    sourcePort: preset.port,
    sourcePortId: preset.portId,
    curve: preset.curve,
    hasExplicitCurve: false,
    lookKeys: preset.rawLibpatcher,
    lutReference: preset.lutReference,
  }
}

const MAX_CONFIG_BYTES = 5 * 1024 * 1024
const MAX_IMAGE_BYTES = 12 * 1024 * 1024

function resolveAllowedOrigin(origin: string | undefined): string {
  if (!origin) return ''
  const envAllowed = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (envAllowed.includes(origin)) return origin
  if (process.env.NODE_ENV !== 'production') {
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return origin
    }
  }
  return ''
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>()
  return async (c: import('hono').Context, next: import('hono').Next) => {
    const ip =
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
      c.req.header('x-real-ip')?.trim() ||
      'local'
    const now = Date.now()
    const cutoff = now - windowMs
    const recent = (buckets.get(ip) || []).filter((t) => t > cutoff)
    if (recent.length >= maxRequests) {
      return c.json({ error: 'Too many requests. Please slow down and try again shortly.' }, 429)
    }
    recent.push(now)
    buckets.set(ip, recent)
    // Bound memory growth on long-lived processes
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (!v.some((t) => t > cutoff)) buckets.delete(k)
      }
    }
    await next()
  }
}

export async function createApiApp(dbInput: DbClient | import('node:sqlite').DatabaseSync) {
  const db: DbClient = 'dialect' in dbInput ? dbInput : createSqliteClient(dbInput)
  await seedDatabase(db)

  const app = new Hono()

  app.use('/api/*', cors({
    origin: (origin) => resolveAllowedOrigin(origin),
    credentials: true,
  }))

  const parseLimiter = createRateLimiter(60, 60_000)
  const downloadLimiter = createRateLimiter(30, 60_000)
  const uploadLimiter = createRateLimiter(20, 60_000)
  const authLimiter = createRateLimiter(20, 60_000)

  // Short-TTL in-memory cache for read-heavy endpoints (eliminates repeated Neon round trips)
  const responseCache = new Map<string, { expiresAt: number; payload: unknown }>()
  function getCached<T>(key: string): T | null {
    const entry = responseCache.get(key)
    if (!entry) return null
    if (entry.expiresAt < Date.now()) {
      responseCache.delete(key)
      return null
    }
    return entry.payload as T
  }
  function setCached(key: string, payload: unknown, ttlMs = 60_000): void {
    if (responseCache.size > 200) responseCache.clear()
    responseCache.set(key, { expiresAt: Date.now() + ttlMs, payload })
  }
  function invalidatePresetCache(): void {
    for (const k of responseCache.keys()) {
      if (k.startsWith('presets:')) responseCache.delete(k)
    }
  }

  // ─── Health ───
  app.get('/api/health', async (c) => {
    const [devices, presets, ports] = await Promise.all([
      db.get<{ c: number | string }>('SELECT COUNT(*) as c FROM devices'),
      db.get<{ c: number | string }>('SELECT COUNT(*) as c FROM presets'),
      db.get<{ c: number | string }>('SELECT COUNT(*) as c FROM ports'),
    ])
    return c.json({
      ok: true,
      engine: db.dialect,
      counts: {
        ports: Number(ports?.c ?? 0),
        devices: Number(devices?.c ?? 0),
        presets: Number(presets?.c ?? 0),
      },
    })
  })

  // ─── Ports ───
  app.get('/api/ports', async (c) => {
    c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
    const cached = getCached<{ ports: unknown[] }>('ports:all')
    if (cached) return c.json(cached)
    const rows = await db.query<Record<string, unknown>>('SELECT * FROM ports ORDER BY name ASC')
    const payload = {
      ports: rows.map((r) => ({
        id: r.id,
        name: r.name,
        developer: r.developer,
        version: r.version,
        extension: r.extension,
        rootTag: r.root_tag,
        valueFormat: r.value_format,
        supportsLut: Boolean(Number(r.supports_lut)),
        xmlFolderTemplate: r.xml_folder_template,
        importHint: r.import_hint,
        minAndroid: r.min_android,
        downloadUrl: r.download_url,
      })),
    }
    setCached('ports:all', payload, 300_000)
    return c.json(payload)
  })

  // ─── Devices & Pooling ───
  app.get('/api/devices', async (c) => {
    c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
    const sensorFamily = c.req.query('sensorFamily')
    const cacheKey = `devices:${sensorFamily || 'all'}`
    const cached = getCached(cacheKey)
    if (cached) return c.json(cached)
    const rows = sensorFamily
      ? await db.query<DeviceRow>('SELECT * FROM devices WHERE sensor_family = ? ORDER BY release_year DESC, name ASC', [sensorFamily])
      : await db.query<DeviceRow>('SELECT * FROM devices ORDER BY sensor_family ASC, release_year DESC, name ASC')

    const devices = rows.map(rowToDevice)
    const familyMap = new Map<string, { sensorFamily: string; sensorSize: string; deviceCount: number; devices: string[] }>()
    for (const d of devices) {
      const existing = familyMap.get(d.sensorFamily)
      if (existing) {
        existing.deviceCount += 1
        existing.devices.push(d.name)
      } else {
        familyMap.set(d.sensorFamily, {
          sensorFamily: d.sensorFamily,
          sensorSize: d.sensorSize,
          deviceCount: 1,
          devices: [d.name],
        })
      }
    }

    const payload = {
      devices,
      sensorPools: Array.from(familyMap.values()),
    }
    setCached(cacheKey, payload, 300_000)
    return c.json(payload)
  })

  app.get('/api/devices/:id/pool', async (c) => {
    const deviceId = c.req.param('id')
    const targetRow = await db.get<DeviceRow>('SELECT * FROM devices WHERE id = ?', [deviceId])
    if (!targetRow) return c.json({ error: 'Device not found' }, 404)

    const target = rowToDevice(targetRow)
    const allRows = await db.query<DeviceRow>('SELECT * FROM devices')
    const allDevices = allRows.map(rowToDevice)
    const pool = poolCompatibleDevices(target, allDevices)

    const siblingNames = new Set([
      target.name,
      ...pool.filter((m) => m.matchTier === 'exact-sensor').map((m) => m.device.name),
    ])

    const presetRows = await db.query<PresetRow>('SELECT * FROM presets ORDER BY downloads DESC, id ASC')
    const compatiblePresets = presetRows
      .map((r) => rowToPreset(r))
      .filter((p) =>
        p.sourceDeviceId === target.id ||
        p.compatibility.some((name) => siblingNames.has(name)),
      )

    return c.json({ target, pool, compatiblePresets })
  })

  // ─── Style Clusters ───
  app.get('/api/clusters', async (c) => {
    const rows = await db.query<PresetRow>('SELECT * FROM presets ORDER BY downloads DESC, id ASC')
    const presets = rows.map((r) => rowToPreset(r))
    const clusterMap = new Map<string, typeof presets>()
    for (const p of presets) {
      const list = clusterMap.get(p.styleCluster) ?? []
      list.push(p)
      clusterMap.set(p.styleCluster, list)
    }
    const clusters = Array.from(clusterMap.entries()).map(([name, items]) => ({
      name,
      count: items.length,
      presetIds: items.map((i) => i.id),
      coverSrc: items[0]?.afterSrc ?? null,
    }))
    return c.json({ clusters })
  })

  // ─── Presets Query & Search ───
  app.get('/api/presets', async (c) => {
    c.header('Cache-Control', 'public, max-age=15, stale-while-revalidate=60')
    const category = c.req.query('category')
    const port = c.req.query('port')
    const device = c.req.query('device')
    const sensorFamily = c.req.query('sensorFamily')
    const styleCluster = c.req.query('styleCluster')
    const q = c.req.query('q')?.trim().toLowerCase()
    const sort = c.req.query('sort') || 'popular'

    const cacheKey = `presets:${category || ''}|${port || ''}|${device || ''}|${sensorFamily || ''}|${styleCluster || ''}|${q || ''}|${sort}`
    const cached = getCached(cacheKey)
    if (cached) return c.json(cached)

    const where: string[] = []
    const args: string[] = []

    if (category && category !== 'All') {
      where.push('category = ?')
      args.push(category)
    }
    if (port && port !== 'All') {
      where.push('port_id = ?')
      args.push(port)
    }
    if (styleCluster && styleCluster !== 'All') {
      where.push('style_cluster = ?')
      args.push(styleCluster)
    }

    const orderBy =
      sort === 'recent'
        ? 'created_at DESC, id ASC'
        : sort === 'title'
          ? 'title ASC'
          : 'downloads DESC, id ASC'

    const sql = `SELECT ${PRESET_LIST_COLUMNS} FROM presets ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${orderBy}`
    const rows = await db.query<PresetRow>(sql, args)

    let presets = rows.map((r) => rowToPreset(r, false))

    if (device && device !== 'All') {
      presets = presets.filter(
        (p) =>
          p.sourceDeviceId === device ||
          p.exif?.device === device ||
          p.compatibility.includes(device),
      )
    }

    if (sensorFamily && sensorFamily !== 'All') {
      const famRows = await db.query<{ id: string; name: string }>(
        'SELECT id, name FROM devices WHERE sensor_family = ?',
        [sensorFamily],
      )
      const ids = new Set(famRows.map((f) => f.id))
      const names = new Set(famRows.map((f) => f.name))
      presets = presets.filter(
        (p) => ids.has(p.sourceDeviceId) || p.compatibility.some((n) => names.has(n)),
      )
    }

    if (q) {
      presets = presets.filter((p) => {
        const hay = [
          p.title,
          p.subtitle,
          p.category,
          p.styleCluster,
          p.port,
          p.author,
          p.exif?.device,
          p.exif?.sensor,
          ...p.compatibility,
          ...p.tags,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      })
    }

    const payload = { presets, total: presets.length }
    setCached(cacheKey, payload, 60_000)
    return c.json(payload)
  })

  // ─── Single Preset w/ Similar Styles & Device Pool ───
  app.get('/api/presets/:id', async (c) => {
    const id = c.req.param('id')
    const row = await db.get<PresetRow>('SELECT * FROM presets WHERE id = ? OR slug = ?', [id, id])
    if (!row) return c.json({ error: 'Preset not found' }, 404)

    const preset = rowToPreset(row)
    const allRows = await db.query<PresetRow>('SELECT * FROM presets WHERE id != ?', [row.id])
    const similarPresets = allRows
      .map((r) => rowToPreset(r))
      .map((other) => ({
        ...other,
        similarityScore: Math.round(computeLookSimilarity(preset.lookVector, other.lookVector) * 100),
      }))
      .sort((a, b) => b.similarityScore - a.similarityScore)
      .slice(0, 4)

    const deviceRow = await db.get<DeviceRow>('SELECT * FROM devices WHERE id = ?', [preset.sourceDeviceId])
    const allDeviceRows = await db.query<DeviceRow>('SELECT * FROM devices')
    const pooledDevices = deviceRow
      ? poolCompatibleDevices(rowToDevice(deviceRow), allDeviceRows.map(rowToDevice)).slice(0, 6)
      : []

    return c.json({ preset, similarPresets, pooledDevices })
  })

  // ─── Compare Preset A vs Preset B ───
  app.post('/api/presets/:id/compare', async (c) => {
    const aId = c.req.param('id')
    const rawBody = await readJsonBody(c)
    if (rawBody === null) return c.json({ error: 'Invalid JSON body.' }, 400)
    const body = z.object({ otherId: z.string().min(1) }).safeParse(rawBody)
    if (!body.success) return c.json({ error: 'Provide { otherId }' }, 400)

    const rowA = await db.get<PresetRow>('SELECT * FROM presets WHERE id = ?', [aId])
    const rowB = await db.get<PresetRow>('SELECT * FROM presets WHERE id = ?', [body.data.otherId])
    if (!rowA || !rowB) return c.json({ error: 'Preset not found' }, 404)

    const a = rowToPreset(rowA)
    const b = rowToPreset(rowB)

    const keys = Array.from(new Set([...Object.keys(a.rawLibpatcher), ...Object.keys(b.rawLibpatcher)]))
    const diffs = keys.map((key) => ({
      key,
      valueA: a.rawLibpatcher[key] ?? '—',
      valueB: b.rawLibpatcher[key] ?? '—',
      changed: (a.rawLibpatcher[key] ?? '—') !== (b.rawLibpatcher[key] ?? '—'),
    }))

    return c.json({
      similarityScore: Math.round(computeLookSimilarity(a.lookVector, b.lookVector) * 100),
      a: { id: a.id, title: a.title, curve: a.curve, styleCluster: a.styleCluster, port: a.port },
      b: { id: b.id, title: b.title, curve: b.curve, styleCluster: b.styleCluster, port: b.port },
      diffs,
    })
  })

  // ─── Real XML / AGC Parser Endpoint ───
  app.post('/api/presets/parse', parseLimiter, async (c) => {
    try {
      const contentType = c.req.header('content-type') || ''
      let xmlText = ''
      let filename = 'config.xml'

      if (contentType.includes('multipart/form-data')) {
        const form = await c.req.formData()
        const file = form.get('file')
        if (!(file instanceof File)) return c.json({ error: 'Missing config file field "file"' }, 400)
        if (file.size > MAX_CONFIG_BYTES) {
          return c.json({ error: 'Config file exceeds maximum size (5 MB).' }, 413)
        }
        filename = file.name
        xmlText = await file.text()
      } else {
        const rawBody = await c.req.text()
        if (Buffer.byteLength(rawBody, 'utf8') > MAX_CONFIG_BYTES + 1024 * 64) {
          return c.json({ error: 'Request payload exceeds maximum size (5 MB).' }, 413)
        }
        const body = z
          .object({ content: z.string().min(1), filename: z.string().default('config.xml') })
          .parse(JSON.parse(rawBody))
        if (Buffer.byteLength(body.content, 'utf8') > MAX_CONFIG_BYTES) {
          return c.json({ error: 'Config content exceeds maximum size (5 MB).' }, 413)
        }
        xmlText = body.content
        filename = body.filename
      }

      const parsed = parseGcamConfig(xmlText, filename)

      // Suggest matching devices from real catalog based on hints
      const allDevices = (await db.query<DeviceRow>('SELECT * FROM devices')).map(rowToDevice)
      const hintText = parsed.deviceHints.join(' ').toLowerCase()
      const suggestedDevices = hintText
        ? allDevices.filter(
            (d) =>
              hintText.includes(d.name.toLowerCase()) ||
              hintText.includes(d.codename.toLowerCase()) ||
              hintText.includes(d.sensorFamily.toLowerCase()),
          )
        : []

      // Find nearest existing style matches
      const existingPresets = (await db.query<PresetRow>('SELECT * FROM presets')).map((r) => rowToPreset(r))
      const similar = existingPresets
        .map((p) => ({
          id: p.id,
          title: p.title,
          styleCluster: p.styleCluster,
          similarityScore: Math.round(computeLookSimilarity(parsed.lookVector, p.lookVector) * 100),
        }))
        .sort((a, b) => b.similarityScore - a.similarityScore)
        .slice(0, 3)

      return c.json({ parsed, suggestedDevices, similar })
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : 'Failed to parse config' }, 400)
    }
  })

  // ─── Deterministic Cross-Device / Cross-Port Merger ───
  app.post('/api/presets/merge', async (c) => {
    const schema = z.object({
      presetId: z.string().min(1),
      deviceId: z.string().min(1),
      portId: z.string().optional(),
    })
    const rawBody = await readJsonBody(c)
    if (rawBody === null) return c.json({ error: 'Invalid JSON body.' }, 400)
    const parsed = schema.safeParse(rawBody)
    if (!parsed.success) return c.json({ error: 'Invalid merge payload' }, 400)

    const pRow = await db.get<PresetRow>('SELECT * FROM presets WHERE id = ?', [parsed.data.presetId])
    const dRow = await db.get<DeviceRow>('SELECT * FROM devices WHERE id = ?', [parsed.data.deviceId])
    if (!pRow || !dRow) return c.json({ error: 'Preset or device not found' }, 404)

    const mergeable = await loadFullMergeablePreset(pRow)
    const device = rowToDevice(dRow)
    const merged = mergePresetForDevice(mergeable, device, parsed.data.portId)

    return c.json(merged)
  })

  // ─── Real Download Counter + File Attachment ───
  app.post('/api/presets/:id/download', downloadLimiter, async (c) => {
    const id = c.req.param('id')
    const rawBody = await readJsonBody(c)
    if (rawBody === null) return c.json({ error: 'Invalid JSON body.' }, 400)
    const body = z
      .object({
        deviceId: z.string().min(1),
        portId: z.string().optional(),
      })
      .safeParse(rawBody)
    if (!body.success) return c.json({ error: 'Provide { deviceId, portId? }' }, 400)

    const pRow = await db.get<PresetRow>('SELECT * FROM presets WHERE id = ?', [id])
    const dRow = await db.get<DeviceRow>('SELECT * FROM devices WHERE id = ?', [body.data.deviceId])
    if (!pRow || !dRow) return c.json({ error: 'Preset or device not found' }, 404)

    const mergeable = await loadFullMergeablePreset(pRow)
    const device = rowToDevice(dRow)
    const merged = mergePresetForDevice(mergeable, device, body.data.portId)

    await db.run('UPDATE presets SET downloads = downloads + 1 WHERE id = ?', [pRow.id])
    await db.run(
      'INSERT INTO download_events (preset_id, device_id, port_id, filename) VALUES (?, ?, ?, ?)',
      [pRow.id, device.id, merged.targetPort.id, merged.filename],
    )
    invalidatePresetCache()

    const updated = await db.get<{ downloads: number | string }>(
      'SELECT downloads FROM presets WHERE id = ?',
      [pRow.id],
    )
    const count = Number(updated?.downloads ?? 0)

    return c.json({
      ...merged,
      downloadsCount: count,
      downloads: formatDownloads(count),
    })
  })

  // ─── Real Upload & Create Preset (multipart/form-data) ───
  app.post('/api/presets', uploadLimiter, async (c) => {
    try {
      const contentLength = Number(c.req.header('content-length') || '0')
      if (contentLength > MAX_CONFIG_BYTES + MAX_IMAGE_BYTES * 2 + 1024 * 1024) {
        return c.json({ error: 'Upload request exceeds maximum allowed size.' }, 413)
      }

      const form = await c.req.formData()
      const title = String(form.get('title') ?? '').trim()
      const subtitle = String(form.get('subtitle') ?? '').trim() || 'Community-uploaded GCam look preset'
      const category = String(form.get('category') ?? 'Natural').trim()
      const author = String(form.get('author') ?? 'community').trim() || 'community'
      const deviceId = String(form.get('deviceId') ?? 'oneplus-12').trim()
      const description = String(form.get('description') ?? '').trim() || subtitle
      const configFile = form.get('configFile')
      const beforeFile = form.get('beforePhoto')
      const afterFile = form.get('afterPhoto')

      if (!title) return c.json({ error: 'Title is required.' }, 400)
      if (!(configFile instanceof File)) {
        return c.json({ error: 'Config file (.xml or .agc) is required.' }, 400)
      }
      if (configFile.size > MAX_CONFIG_BYTES) {
        return c.json({ error: 'Config file exceeds maximum size (5 MB).' }, 413)
      }

      const dRow = await db.get<DeviceRow>('SELECT * FROM devices WHERE id = ?', [deviceId])
      if (!dRow) return c.json({ error: 'Selected device not found.' }, 400)
      const device = rowToDevice(dRow)

      const configBytes = new Uint8Array(await configFile.arrayBuffer())
      const configText = new TextDecoder('utf-8').decode(configBytes)
      const parsed = parseGcamConfig(configText, configFile.name)
      const storedConfig = await saveUploadedFile(configFile.name, configBytes, MAX_CONFIG_BYTES)

      // Config-only presets leave image URLs empty so the UI renders clean spec cards instead of 404 images.
      let beforeSrc = ''
      let afterSrc = ''
      let exifResult = {
        device: device.name,
        sensor: device.sensor,
        focalLength: '—',
        aperture: '—',
        shutter: '—',
        iso: '—',
        port: getPortByIdOrName(parsed.detectedPort).name,
        verified: false,
        flags: ['Config file only — no sample photo uploaded yet.'],
      }

      if (beforeFile instanceof File && beforeFile.size > 0) {
        if (beforeFile.size > MAX_IMAGE_BYTES) {
          return c.json({ error: 'Before photo exceeds maximum size (12 MB).' }, 413)
        }
        const bytes = new Uint8Array(await beforeFile.arrayBuffer())
        const stored = await saveUploadedFile(beforeFile.name, bytes, MAX_IMAGE_BYTES)
        beforeSrc = stored.publicUrl
      }

      if (afterFile instanceof File && afterFile.size > 0) {
        if (afterFile.size > MAX_IMAGE_BYTES) {
          return c.json({ error: 'After photo exceeds maximum size (12 MB).' }, 413)
        }
        const bytes = new Uint8Array(await afterFile.arrayBuffer())
        const stored = await saveUploadedFile(afterFile.name, bytes, MAX_IMAGE_BYTES)
        afterSrc = stored.publicUrl
        if (!beforeSrc) beforeSrc = afterSrc
        const extracted = await extractSampleExif(bytes, device.name)
        exifResult = {
          device: extracted.device || device.name,
          sensor: device.sensor,
          focalLength: extracted.focalLength || '—',
          aperture: extracted.aperture || '—',
          shutter: extracted.shutter || '—',
          iso: extracted.iso || '—',
          port: getPortByIdOrName(parsed.detectedPort).name,
          verified: extracted.verified,
          flags: extracted.flags,
        }
      }

      const id = `${slugify(title)}-${crypto.randomBytes(3).toString('hex')}`
      const portSpec = getPortByIdOrName(parsed.detectedPort)

      // Auto-pool sibling devices sharing the exact same sensor family
      const allDevices = (await db.query<DeviceRow>('SELECT * FROM devices')).map(rowToDevice)
      const siblings = poolCompatibleDevices(device, allDevices)
        .filter((m) => m.matchTier === 'exact-sensor')
        .map((m) => m.device.name)
      const compatibility = Array.from(new Set([device.name, ...siblings]))

      const paramList = Object.entries(parsed.lookKeys)
        .slice(0, 8)
        .map(([k, v]) => ({
          key: k,
          xmlTag: k,
          label: k.replace(/^(lib_|pref_|tun_)/i, '').replace(/_key$/i, '').replace(/_/g, ' '),
          stock: '1.00',
          preset: v,
        }))

      const session = verifySessionToken(getCookie(c, SESSION_COOKIE_NAME))

      await db.run(`
        INSERT INTO presets (
          id, slug, title, subtitle, category, style_cluster, author, user_id,
          version, port_id, port_name, source_device_id, compatibility_json,
          downloads, updated_at, aspect_ratio, width, height, before_src,
          after_src, description, tags_json, exif_json, curve_json,
          params_json, look_keys_json, look_vector_json, lut_reference, raw_config_filename
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'v1.0', ?, ?, ?, ?, 0, 'Just now', '4 / 3', 1200, 900, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        id,
        id,
        title,
        subtitle,
        category,
        parsed.styleCluster,
        session?.username ?? author,
        session?.userId ?? null,
        portSpec.id,
        portSpec.name,
        device.id,
        JSON.stringify(compatibility),
        beforeSrc,
        afterSrc,
        description,
        JSON.stringify([parsed.styleCluster.toLowerCase(), portSpec.extension.slice(1), device.sensorFamily.toLowerCase()]),
        JSON.stringify(exifResult),
        JSON.stringify(parsed.curve),
        JSON.stringify(paramList),
        JSON.stringify(parsed.lookKeys),
        JSON.stringify(parsed.lookVector),
        parsed.lutReference,
        storedConfig.key,
      ])

      invalidatePresetCache()
      const created = await db.get<PresetRow>('SELECT * FROM presets WHERE id = ?', [id])
      if (!created) return c.json({ error: 'Failed to reload created preset' }, 500)
      return c.json({ preset: rowToPreset(created), parsed, exif: exifResult }, 201)
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : 'Upload failed' }, 400)
    }
  })

  // ─── Safe Uploaded File Serving (Hardened against Stored XSS) ───
  app.get('/api/uploads/:filename', async (c) => {
    try {
      const filename = c.req.param('filename')
      const { bytes, contentType } = await readStoredFile(filename)
      const ext = path.extname(filename).toLowerCase()
      const isConfig = ext === '.xml' || ext === '.agc'
      const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_')
      return c.body(new Uint8Array(bytes), 200, {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
        'Content-Disposition': isConfig
          ? `attachment; filename="${safeName}"`
          : `inline; filename="${safeName}"`,
        'Cache-Control': 'public, max-age=31536000, immutable',
      })
    } catch {
      return c.json({ error: 'File not found' }, 404)
    }
  })

  // ─── Presign Abstraction (Cloudflare R2 / Local) ───
  app.post('/api/storage/presign', async (c) => {
    const rawBody = await readJsonBody(c)
    if (rawBody === null) return c.json({ error: 'Invalid JSON body.' }, 400)
    const body = z
      .object({
        filename: z.string().min(1),
        contentType: z.string().default('application/octet-stream'),
      })
      .safeParse(rawBody)
    if (!body.success) return c.json({ error: 'Invalid presign request' }, 400)

    try {
      return c.json(createPresignPlan(body.data.filename, body.data.contentType))
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : 'Invalid filename' }, 400)
    }
  })

  // ─── Session Auth ───
  app.get('/api/auth/me', (c) => {
    const session = verifySessionToken(getCookie(c, SESSION_COOKIE_NAME))
    return c.json({ user: session ? { id: session.userId, username: session.username } : null })
  })

  app.post('/api/auth/register', authLimiter, async (c) => {
    const rawBody = await readJsonBody(c)
    if (rawBody === null) return c.json({ error: 'Invalid JSON body.' }, 400)
    const body = z
      .object({
        username: z.string().min(2).max(24).regex(/^[a-zA-Z0-9._-]+$/),
        email: z.string().email(),
        password: z.string().min(8).max(128),
      })
      .safeParse(rawBody)
    if (!body.success) {
      return c.json({ error: 'Username (2-24 chars), valid email, and password (8+ chars) required.' }, 400)
    }

    const exists = await db.get(
      'SELECT id FROM users WHERE username = ? OR email = ?',
      [body.data.username, body.data.email.toLowerCase()],
    )
    if (exists) return c.json({ error: 'Username or email already registered.' }, 409)

    const userId = crypto.randomUUID()
    const pwHash = hashPassword(body.data.password)
    await db.run('INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)', [
      userId,
      body.data.username,
      body.data.email.toLowerCase(),
      pwHash,
    ])

    const token = createSessionToken(userId, body.data.username)
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === 'production',
    })
    return c.json({ user: { id: userId, username: body.data.username } }, 201)
  })

  app.post('/api/auth/login', authLimiter, async (c) => {
    const rawBody = await readJsonBody(c)
    if (rawBody === null) return c.json({ error: 'Invalid JSON body.' }, 400)
    const body = z
      .object({ email: z.string().email(), password: z.string().min(1) })
      .safeParse(rawBody)
    if (!body.success) return c.json({ error: 'Valid email and password required.' }, 400)

    const user = await db.get<{ id: string; username: string; password_hash: string }>(
      'SELECT id, username, password_hash FROM users WHERE email = ?',
      [body.data.email.toLowerCase()],
    )
    if (!user || !verifyPassword(body.data.password, user.password_hash)) {
      return c.json({ error: 'Invalid email or password.' }, 401)
    }

    const token = createSessionToken(user.id, user.username)
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === 'production',
    })
    return c.json({ user: { id: user.id, username: user.username } })
  })

  app.post('/api/auth/logout', (c) => {
    deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' })
    return c.json({ ok: true })
  })

  return app
}
