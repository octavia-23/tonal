export interface ToneCurvePoint {
  x: number
  y: number
}

export interface ParameterDiff {
  key: string
  xmlTag: string
  label: string
  stock: string
  preset: string
  delta?: string
}

export interface ExifData {
  device: string
  sensor: string
  focalLength: string
  aperture: string
  shutter: string
  iso: string
  port: string
  verified: boolean
  flags?: string[]
}

export interface LookVector {
  sharpness: number
  saturation: number
  contrast: number
  shadowLift: number
  highlightRolloff: number
  warmth: number
  lumaDenoise: number
  chromaDenoise: number
  grain: number
  isMonochrome: number
}

export interface GcamPortSpec {
  id: string
  name: string
  developer: string
  version: string
  extension: '.xml' | '.agc'
  rootTag: 'map' | 'set'
  valueFormat: 'text' | 'attr'
  supportsLut: boolean
  xmlFolderTemplate: string
  importHint: string
  minAndroid: string
  downloadUrl: string
}

export interface DeviceRecord {
  id: string
  name: string
  brand: string
  codename: string
  releaseYear: number
  sensor: string
  sensorFamily: string
  sensorSize: string
  ispFamily: 'Snapdragon' | 'Tensor' | 'Dimensity' | 'Exynos'
  soc: string
  recommendedPort: string
  supportedPorts: string[]
  auxIds: {
    main: string
    ultrawide: string
    telephoto?: string
    periscope?: string
  }
  auxTopology: 'dual' | 'triple-tele' | 'quad-periscope'
  noiseModelKey: string
  awbModel: string
  interfaceDevice: string
  blackLevel: string
  notes: string
}

export interface SensorPoolSummary {
  sensorFamily: string
  sensorSize: string
  deviceCount: number
  devices: string[]
}

export interface PooledDeviceMatch {
  device: DeviceRecord
  compatibilityScore: number
  reasons: string[]
  matchTier: 'exact-sensor' | 'isp-sibling' | 'safe-transplant'
}

export interface GcamPreset {
  id: string
  slug: string
  title: string
  subtitle: string
  category: string
  styleCluster: string
  author: string
  version: string
  portId: string
  port: string
  sourceDeviceId: string
  compatibility: string[]
  downloadsCount: number
  downloads: string
  updatedAt: string
  aspectRatio: string
  width: number
  height: number
  beforeSrc: string
  afterSrc: string
  description: string
  tags: string[]
  exif: ExifData
  curve: ToneCurvePoint[]
  params: ParameterDiff[]
  rawLibpatcher: Record<string, string>
  lookVector: LookVector
  lutReference: string | null
  rawConfigUrl?: string | null
  similarityScore?: number
}

export interface MergeOutput {
  filename: string
  contentType: string
  targetPort: GcamPortSpec
  content: string
  strippedHardwareKeys: string[]
  installPath: string
  downloadsCount?: number
  downloads?: string
}

export interface ParsedPreviewResponse {
  parsed: {
    detectedPort: string
    extension: '.xml' | '.agc'
    rootTag: 'map' | 'set' | 'unknown'
    totalKeys: number
    lookKeys: Record<string, string>
    hardwareKeys: Record<string, string>
    unsafeKeys: string[]
    curve: ToneCurvePoint[]
    styleCluster: string
    lutReference: string | null
    hdrFrames: number
    deviceHints: string[]
    warnings: string[]
  }
  suggestedDevices: DeviceRecord[]
  similar: { id: string; title: string; styleCluster: string; similarityScore: number }[]
}

export interface CompareResponse {
  similarityScore: number
  a: { id: string; title: string; curve: ToneCurvePoint[]; styleCluster: string; port: string }
  b: { id: string; title: string; curve: ToneCurvePoint[]; styleCluster: string; port: string }
  diffs: { key: string; valueA: string; valueB: string; changed: boolean }[]
}

export interface PresetDetailResponse {
  preset: GcamPreset
  similarPresets: GcamPreset[]
  pooledDevices: PooledDeviceMatch[]
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`)
  }
  return data as T
}

export const api = {
  getDevices: () =>
    fetchJson<{ devices: DeviceRecord[]; sensorPools: SensorPoolSummary[] }>('/api/devices'),

  getPorts: () => fetchJson<{ ports: GcamPortSpec[] }>('/api/ports'),

  getPresets: (params: {
    category?: string
    port?: string
    device?: string
    sensorFamily?: string
    styleCluster?: string
    q?: string
  } = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v && v !== 'All') qs.set(k, v)
    })
    const query = qs.toString()
    return fetchJson<{ presets: GcamPreset[]; total: number }>(
      `/api/presets${query ? `?${query}` : ''}`,
    )
  },

  getPresetDetail: (id: string) =>
    fetchJson<PresetDetailResponse>(`/api/presets/${encodeURIComponent(id)}`),

  comparePresets: (id: string, otherId: string) =>
    fetchJson<CompareResponse>(`/api/presets/${encodeURIComponent(id)}/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ otherId }),
    }),

  mergePreset: (presetId: string, deviceId: string, portId?: string) =>
    fetchJson<MergeOutput>('/api/presets/merge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ presetId, deviceId, portId }),
    }),

  downloadPreset: (presetId: string, deviceId: string, portId?: string) =>
    fetchJson<MergeOutput>(`/api/presets/${encodeURIComponent(presetId)}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId, portId }),
    }),

  parseConfigFile: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return fetchJson<ParsedPreviewResponse>('/api/presets/parse', {
      method: 'POST',
      body: form,
    })
  },

  uploadPreset: (form: FormData) =>
    fetchJson<{ preset: GcamPreset }>('/api/presets', {
      method: 'POST',
      body: form,
    }),

  getAuthMe: () => fetchJson<{ user: { id: string; username: string } | null }>('/api/auth/me'),
}

export function triggerTextDownload(filename: string, content: string, contentType: string): void {
  const blob = new Blob([content], { type: contentType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
