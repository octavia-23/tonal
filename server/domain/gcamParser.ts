import { XMLParser, XMLValidator } from 'fast-xml-parser'
import type { PortId } from './ports'

export interface ToneCurvePoint {
  x: number
  y: number
}

/**
 * Normalized 10-D aesthetic look vector used for style clustering and
 * cross-device preset similarity matching.
 * All axes normalized roughly to [0, 1] (0.5 = neutral baseline where applicable).
 */
export interface LookVector {
  sharpness: number       // 0 soft, 0.5 baseline, 1 crunchy
  saturation: number      // 0 monochrome, 0.5 neutral, 1 punchy
  contrast: number        // 0 flat, 0.5 neutral, 1 dramatic S-curve
  shadowLift: number      // 0 crushed deep blacks, 0.5 neutral, 1 airy lifted matte
  highlightRolloff: number // 0 clipped bright, 0.5 neutral, 1 creamy rolled-off
  warmth: number          // 0 cool blue, 0.5 neutral, 1 warm amber
  lumaDenoise: number     // 0 grainy texture, 0.5 baseline, 1 smooth/clean
  chromaDenoise: number   // 0 raw chroma, 0.5 baseline, 1 heavily suppressed
  grain: number           // 0 clean digital, 1 strong analog grain
  isMonochrome: number    // 0 color, 1 monochrome
}

export type KeyBucket = 'look' | 'hardware' | 'unsafe'

export interface ClassifiedKey {
  key: string
  rawValue: string
  normalizedNumeric: number | null
  bucket: KeyBucket
  canonical?: string
}

export interface ParsedConfigResult {
  detectedPort: PortId
  extension: '.xml' | '.agc'
  rootTag: 'map' | 'set' | 'unknown'
  totalKeys: number
  lookKeys: Record<string, string>
  hardwareKeys: Record<string, string>
  unsafeKeys: string[]
  classified: ClassifiedKey[]
  curve: ToneCurvePoint[]
  hasExplicitCurve: boolean
  lookVector: LookVector
  styleCluster: string
  lutReference: string | null
  profiles: string[]
  hdrFrames: number
  deviceHints: string[]
  warnings: string[]
}

const HARDWARE_PATTERNS = [
  /aux/i,
  /camera_?id/i,
  /lens_?id/i,
  /stream_?config/i,
  /opmode/i,
  /noise_?model/i,
  /black_?level/i,
  /raw_?format/i,
  /viewfinder/i,
  /interface_?device/i,
  /pref_interface_key/i,
  /pref_device_model/i,
  /pref_sensor/i,
  /hardware_?level/i,
  /api_?level/i,
  /shasta_?force/i,
  /pref_awb_model/i,
  /pref_hdr_model/i,
]

const UNSAFE_PATTERNS = [
  /force_?crash/i,
  /vendor_?tag_?override/i,
  /deprecated/i,
  /sdk_?unsafe/i,
  /debug_?abort/i,
]

const LOOK_CANONICAL_RULES: { canonical: string; patterns: RegExp[] }[] = [
  {
    canonical: 'sharpness',
    patterns: [
      /sharpness_a_key/i,
      /sharpness/i,
      /sharp_gain_micro/i,
      /lib_sharp_gain/i,
      /lib_sabre_sharp_tuning_l1_key/i,
      /lib_sabre_sharp/i,
      /lib_sharp_depth_1/i,
      /lib_sharp_depth/i,
      /polysharp/i,
      /lib_sharp/i,
    ],
  },
  {
    canonical: 'saturation',
    patterns: [
      /^pref_satCCT_key$/i,
      /^pref_satCCT_G_key$/i,
      /^pref_satCCT_G_1$/i,
      /lib_pref_satcct_g_key/i,
      /lib_pref_satcct_c_key/i,
      /lib_saturation_key/i,
      /saturation/i,
      /tun_col_sat_par_1/i,
      /global_sat/i,
    ],
  },
  {
    canonical: 'contrast',
    patterns: [
      /lib_contrast_black_key/i,
      /lib_contrast_2_key/i,
      /contrast/i,
      /lib_contrast_black/i,
      /libpatch_contrast/i,
      /tun_col_sat_par_2/i,
    ],
  },
  {
    canonical: 'lumaDenoise',
    patterns: [/lib_luma_a_key/i, /lib_luma_b_key/i, /lib_luma_dm_sabre_l3/i, /lib_luma_denoise_new_a/i, /lib_luma/i, /luma_?denoise/i, /spatial_?denoise/i],
  },
  {
    canonical: 'chromaDenoise',
    patterns: [/lib_chroma_a_key/i, /lib_chroma_b_key/i, /lib_chroma/i, /chroma_?denoise/i],
  },
  {
    canonical: 'shadows',
    patterns: [/shadow/i, /black_lift/i, /lib_lighting/i],
  },
  {
    canonical: 'highlights',
    patterns: [/highlight/i, /hl_comp/i],
  },
  {
    canonical: 'warmth',
    patterns: [/lib_pref_cct_wb_offset/i, /awb_?warmth/i, /warm_?bias/i, /cct_?warm/i, /gawb_user_/i, /^cg3$/i, /^cf2$/i],
  },
  {
    canonical: 'greenGain',
    patterns: [/green_?sat/i, /^cf1$/i],
  },
  {
    canonical: 'clarity',
    patterns: [/clarity/i, /micro_?contrast/i, /sharp_distrib_rad/i],
  },
  {
    canonical: 'grain',
    patterns: [/grain/i, /analog_?noise/i],
  },
  {
    canonical: 'hdrFrames',
    patterns: [/hdr_?frames/i, /pref_hdr_plus_frames/i, /frame_?count/i],
  },
  {
    canonical: 'lutFilename',
    patterns: [/lut_?filename/i, /lut_?path/i],
  },
  {
    canonical: 'lutEnable',
    patterns: [/lut_?enable/i, /pref_lut_enable/i],
  },
  {
    canonical: 'sabre',
    patterns: [/sabre_?[12]/i],
  },
  {
    canonical: 'curve',
    patterns: [/tone_?curve/i, /gamma_?curve/i],
  },
]

function classifyKey(key: string): { bucket: KeyBucket; canonical?: string } {
  if (UNSAFE_PATTERNS.some((p) => p.test(key))) {
    return { bucket: 'unsafe' }
  }
  if (HARDWARE_PATTERNS.some((p) => p.test(key))) {
    return { bucket: 'hardware' }
  }
  for (const rule of LOOK_CANONICAL_RULES) {
    if (rule.patterns.some((p) => p.test(key))) {
      return { bucket: 'look', canonical: rule.canonical }
    }
  }
  // Treat explicit lib_/libpatch_/tun_/cf/cg/pref_lut keys as look keys
  if (/^(lib_|libpatch|tun_|sabre|gawb_|pref_satCCT|cf[1-6]|cg3|pref_lut|lut_)/i.test(key)) {
    return { bucket: 'look' }
  }
  // Default unknown pref_ keys to hardware so we never accidentally break another phone
  if (/^pref_/i.test(key)) {
    return { bucket: 'hardware' }
  }
  return { bucket: 'look' }
}

/**
 * Normalizes real GCam numeric encoding:
 * - "1000" -> 1.0 (common integer-scaled libpatcher convention in LMC/BSG/SGCam)
 * - "1125" -> 1.125
 * - "0.84" -> 0.84
 * - "-1" / "OFF" / "" -> null (library default)
 */
export function normalizeGcamNumber(raw: string): number | null {
  // Strip community inline annotations like "1.0 (Default by Google)" or "0.45 (Default)"
  const trimmed = raw.replace(/\s*\([^)]*\)\s*$/g, '').trim()
  if (
    !trimmed ||
    trimmed === '-1' ||
    trimmed === '0' || // In LMC/SGCam XMLs, integer "0" usually means default/disabled
    /^off$/i.test(trimmed) ||
    /^off\s*\(as in library\)$/i.test(raw.trim()) ||
    /^default$/i.test(trimmed) ||
    /^[0-9A-Fa-f]{8}$/.test(trimmed) // ARM64 hex libpatch instruction word (e.g. 4800E8D2)
  ) {
    return null
  }
  if (/^(true|false)$/i.test(trimmed)) {
    return /^true$/i.test(trimmed) ? 1 : 0
  }
  const num = Number(trimmed)
  if (!Number.isFinite(num)) return null
  // Integer-scaled multiplier convention (e.g. 620..2500 representing 0.62..2.50)
  if (Number.isInteger(num) && num >= 200 && num <= 4000) {
    return num / 1000
  }
  return num
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number(v.toFixed(3))))
}

function parseExplicitToneCurve(raw: string | undefined): ToneCurvePoint[] | null {
  if (!raw) return null
  const pairs = raw
    .split(/[,;\s]+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => {
      const [xs, ys] = token.split(':')
      if (xs === undefined || ys === undefined || xs === '' || ys === '') return null
      const x = Number(xs)
      const y = Number(ys)
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null
      return { x: clamp01(x), y: clamp01(y) }
    })
    .filter((p): p is ToneCurvePoint => p !== null)
    .sort((a, b) => a.x - b.x)

  return pairs.length >= 2 ? pairs : null
}

function deriveCurveFromParams(params: Map<string, number>): ToneCurvePoint[] {
  const shadows = params.get('shadows') ?? 1.0
  const contrast = params.get('contrast') ?? 1.0
  const highlights = params.get('highlights') ?? 1.0

  const lift = (shadows - 1.0) * 0.14
  const punch = (contrast - 1.0) * 0.12
  const roll = (1.0 - highlights) * 0.35

  return [
    { x: 0, y: clamp01(0.012 + Math.max(-0.01, lift * 0.45)) },
    { x: 0.18, y: clamp01(0.165 + lift - punch * 0.45) },
    { x: 0.5, y: clamp01(0.5 + lift * 0.25) },
    { x: 0.8, y: clamp01(0.81 + punch * 0.35 - roll * 0.45) },
    { x: 1, y: clamp01(0.975 - roll * 0.35) },
  ]
}

function classifyStyleCluster(v: LookVector): string {
  if (v.isMonochrome >= 0.8 || v.saturation <= 0.12) return 'Monochrome Silver'
  if (v.lumaDenoise >= 0.56 && v.chromaDenoise >= 0.66 && v.highlightRolloff >= 0.58) {
    return 'Clean Night'
  }
  if (v.shadowLift >= 0.58 && v.sharpness <= 0.38 && v.warmth >= 0.56) {
    return 'Soft Portrait'
  }
  if (v.warmth >= 0.58 && v.highlightRolloff >= 0.58 && v.saturation <= 0.62) {
    return 'Film Warm'
  }
  if (v.saturation <= 0.54 && v.sharpness <= 0.46 && v.contrast <= 0.56) {
    return 'Earth Muted'
  }
  if (v.contrast >= 0.6 && v.shadowLift <= 0.44) {
    return 'High-Contrast Street'
  }
  return 'Natural Minimal'
}

function extractEntries(node: unknown, out: { key: string; value: string }[], depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 5) return
  const obj = node as Record<string, unknown>

  for (const tag of ['string', 'int', 'float', 'long', 'boolean']) {
    const raw = obj[tag]
    if (!raw) continue
    const list = Array.isArray(raw) ? raw : [raw]
    for (const item of list) {
      if (item && typeof item === 'object') {
        const entry = item as Record<string, unknown>
        const key = String(entry['@_name'] ?? '').trim()
        if (!key) continue
        const attrVal = entry['@_value']
        const textVal = entry['#text']
        const value = attrVal !== undefined ? String(attrVal) : textVal !== undefined ? String(textVal) : ''
        out.push({ key, value })
      }
    }
  }

  // Handle nested <map name="lens_settings_main"> blocks common in AGC configs
  if (obj['map']) {
    const maps = Array.isArray(obj['map']) ? obj['map'] : [obj['map']]
    for (const m of maps) {
      extractEntries(m, out, depth + 1)
    }
  }
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

function detectPort(
  filename: string,
  rootTag: 'map' | 'set' | 'unknown',
  entries: { key: string; value: string }[],
): PortId {
  const fn = filename.toLowerCase()
  const kv = new Map<string, string>()
  for (const e of entries) {
    if (/^(info_version_key|pref_gcam_version_key|info_gcam_version_key|pref_upgrade_version|pref_last_installed_version_code)$/i.test(e.key)) {
      kv.set(e.key.toLowerCase(), e.value.trim())
    }
  }
  const infoVer = (kv.get('info_version_key') ?? '').toLowerCase()
  const gcamVer = (kv.get('pref_gcam_version_key') || kv.get('info_gcam_version_key') || '').toLowerCase()
  const upgradeVer = kv.get('pref_upgrade_version') ?? ''
  const versionCode = kv.get('pref_last_installed_version_code') ?? ''

  const keyJoined = entries.map((e) => e.key).join(' ').toLowerCase()
  const isAgc =
    fn.endsWith('.agc') ||
    rootTag === 'set' ||
    /lut_filename|tun_col_sat_par|sabre_1|sharp_gain_micro|lib_profile_title_key/.test(keyJoined)

  if (isAgc) {
    if (
      infoVer.includes('agc9.2') ||
      infoVer.includes('agc9.6') ||
      gcamVer.startsWith('9.2') ||
      gcamVer.startsWith('9.6') ||
      versionCode === '67152686' ||
      versionCode === '68013614' ||
      fn.includes('agc9.2') ||
      fn.includes('agcv9.2') ||
      fn.includes('agc92')
    ) {
      return 'agc-9.2'
    }
    if (upgradeVer === '23' || versionCode === '64764891' || gcamVer.startsWith('8.4') || fn.includes('agc8.4') || fn.includes('agc84')) {
      return 'agc-8.4'
    }
    if (upgradeVer === '24' || gcamVer.startsWith('8.8') || fn.includes('agc8.8') || fn.includes('agc88')) {
      return 'agc-8.8'
    }
    return 'agc-9.1'
  }
  if (fn.includes('sgcam') || fn.includes('shamim') || /raisrzftuning|sharpshastamotion/.test(keyJoined)) {
    return 'sgcam-8.5'
  }
  if (fn.includes('bsg') || fn.includes('mgc') || /pref_lib_saturation_key|pref_blacklevel_key/.test(keyJoined)) {
    return 'bsg-9.2'
  }
  return 'lmc-8.4'
}

export function parseGcamConfig(content: string, filename = 'config.xml'): ParsedConfigResult {
  if (!content || !content.trim()) {
    throw new Error('Config file is empty.')
  }
  if (content.length > 5 * 1024 * 1024) {
    throw new Error('Config file exceeds 5 MB limit.')
  }
  // Security: strictly reject DTD/ENTITY declarations to block XXE & entity expansion attacks
  if (/<!\s*(ENTITY|DOCTYPE)/i.test(content)) {
    throw new Error('XML entity or DOCTYPE declarations are rejected for security.')
  }
  // Defense-in-depth: reject embedded XHTML / active script content inside GCam configs
  if (/<(?:\w+:)?script\b|xmlns(?::\w+)?=["']http:\/\/www\.w3\.org\/1999\/xhtml["']/i.test(content)) {
    throw new Error('Embedded HTML/XHTML script content is rejected for security.')
  }

  const validation = XMLValidator.validate(content)
  if (validation !== true) {
    throw new Error(`Malformed XML/AGC config: ${validation.err.msg}`)
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    parseTagValue: false,
    processEntities: false,
    allowBooleanAttributes: true,
    trimValues: true,
  })

  const parsed = parser.parse(content) as Record<string, unknown>
  const rootTag: 'map' | 'set' | 'unknown' = parsed['map']
    ? 'map'
    : parsed['set']
      ? 'set'
      : 'unknown'

  if (rootTag === 'unknown') {
    throw new Error('Unsupported config root element. Expected <map> (LMC/BSG/SGCam) or <set> (AGC).')
  }

  const entries: { key: string; value: string }[] = []
  extractEntries(parsed[rootTag], entries)

  const lookKeys: Record<string, string> = {}
  const hardwareKeys: Record<string, string> = {}
  const unsafeKeys: string[] = []
  const classified: ClassifiedKey[] = []
  const canonicalNumbers = new Map<string, number>()
  const deviceHints: string[] = []
  const warnings: string[] = []
  const profileSet = new Set<string>()
  let rawCurve: string | undefined
  let lutReference: string | null = null

  // Prefer primary-lens global saturation/sharpness keys over obscure sub-mode toggles
  const isPrimaryKey = (k: string, canonical: string): boolean => {
    if (canonical === 'saturation') {
      return /^(pref_satCCT_key|lib_saturation_key(_p[0-9]+_0)?|pref_lib_saturation_key|lib_tun_col_sat_par_1_key(_p[0-9]+_0)?|lib_pref_satcct_g_key(_p[0-9]+_0)?|pref_satCCT_G_1)$/i.test(k)
    }
    if (canonical === 'sharpness') {
      return /^(lib_sharpness_key|lib_sharpness_a_key(_p[0-9]+_0)?|sharp_gain_micro|lib_sharp_gain_key|lib_sabre_sharp_2_key|lib_sabre_sharp_tuning_l1_key(_p[0-9]+_0)?)$/i.test(k)
    }
    if (canonical === 'contrast') {
      return /^(lib_contrast_key|lib_contrast_black_key(_p[0-9]+_0)?|lib_contrast_2_key(_p[0-9]+_0)?|tun_col_sat_par_2|lib_tun_col_sat_par_2_key(_p[0-9]+_0)?)$/i.test(k)
    }
    if (canonical === 'lumaDenoise') {
      return /^(lib_luma_a_key(_p[0-9]+_0)?|lib_luma_b_key(_p[0-9]+_0)?|lib_luma_denoise_new_a_key(_p[0-9]+_0)?)$/i.test(k)
    }
    if (canonical === 'chromaDenoise') {
      return /^(lib_chroma_a_key(_p[0-9]+_0)?|lib_chroma_b_key(_p[0-9]+_0)?)$/i.test(k)
    }
    if (canonical === 'warmth') {
      return /^(lib_pref_cct_wb_offset_key(_p[0-9]+_0)?|awb_warmth_key)$/i.test(k)
    }
    return false
  }

  const primarySet = new Set<string>()
  const sharpMicroValues: number[] = []

  for (const { key, value } of entries) {
    if (/^lib_profile_title_key/i.test(key) && value.trim()) {
      const cleaned = decodeXmlEntities(value)
      if (cleaned && cleaned !== 'Off' && profileSet.size < 12) profileSet.add(cleaned)
    }
    if (/lib_sharp_gain_micro_key/i.test(key)) {
      const micro = normalizeGcamNumber(value)
      if (micro !== null && micro > 0 && micro <= 40) sharpMicroValues.push(micro)
    }
    const { bucket, canonical } = classifyKey(key)
    const normalizedNumeric = normalizeGcamNumber(value)
    classified.push({ key, rawValue: value, normalizedNumeric, bucket, canonical })

    if (bucket === 'unsafe') {
      unsafeKeys.push(key)
      continue
    }

    if (bucket === 'hardware') {
      hardwareKeys[key] = value
      if (/device_model|sensor_key/i.test(key) && value.trim()) {
        deviceHints.push(value.trim())
      }
      continue
    }

    lookKeys[key] = value
    if (canonical === 'curve') rawCurve = value
    if (canonical === 'lutFilename' && value.trim()) lutReference = value.trim()
    if (canonical && normalizedNumeric !== null) {
      const isPrimary = isPrimaryKey(key, canonical)
      // Normalize AGC micro sharpness (typically 5..25) separately when > 4.0 so it doesn't distort 0..4 multipliers
      if (canonical === 'sharpness' && /sharp_gain_micro/i.test(key) && normalizedNumeric > 4.0) continue
      const validRange =
        canonical === 'saturation' || canonical === 'sharpness' || canonical === 'contrast'
          ? normalizedNumeric >= 0 && normalizedNumeric <= 4.0
          : canonical === 'lumaDenoise' || canonical === 'chromaDenoise'
            ? normalizedNumeric >= 0 && normalizedNumeric <= 4.0
            : true
      if (validRange && (isPrimary || (!canonicalNumbers.has(canonical) && !primarySet.has(canonical)))) {
        canonicalNumbers.set(canonical, normalizedNumeric)
        if (isPrimary) primarySet.add(canonical)
      }
    }
  }

  // Fallback to normalized micro sharpness if no primary multiplier sharpness key existed
  if (!canonicalNumbers.has('sharpness') && sharpMicroValues.length > 0) {
    const avgMicro = sharpMicroValues.reduce((a, b) => a + b, 0) / sharpMicroValues.length
    canonicalNumbers.set('sharpness', Number((avgMicro / 10).toFixed(3)))
  }

  if (unsafeKeys.length > 0) {
    warnings.push(
      `Quarantined ${unsafeKeys.length} unsafe/deprecated key(s) that could force-close GCam.`,
    )
  }
  if (Object.keys(hardwareKeys).length > 0) {
    warnings.push(
      `Detected ${Object.keys(hardwareKeys).length} hardware/Camera2 keys — isolated during look transplant.`,
    )
  }
  if (lutReference) {
    warnings.push(`References external .cube LUT "${lutReference}" (place in AGC /luts/ folder).`)
  }

  const rawSat = canonicalNumbers.get('saturation') ?? 1.0
  const rawSharp = canonicalNumbers.get('sharpness') ?? 1.0
  const rawContrast = canonicalNumbers.get('contrast') ?? 1.0
  const rawShadows = canonicalNumbers.get('shadows') ?? 1.0
  const rawHighlights = canonicalNumbers.get('highlights') ?? 1.0
  const rawWarmth = canonicalNumbers.get('warmth') ?? 1.0
  const rawLuma = canonicalNumbers.get('lumaDenoise') ?? 1.0
  const rawChroma = canonicalNumbers.get('chromaDenoise') ?? 1.0
  const rawGrain = canonicalNumbers.get('grain') ?? 0.0
  const hdrFramesRaw = canonicalNumbers.get('hdrFrames') ?? 9

  const explicitCurve = parseExplicitToneCurve(rawCurve)
  const hasExplicitCurve = explicitCurve !== null
  const curve = explicitCurve ?? deriveCurveFromParams(canonicalNumbers)
  if (!hasExplicitCurve) {
    warnings.push(
      'No explicit tone_curve key found — preview curve is estimated from libpatcher contrast/shadow keys.',
    )
  }
  const isMono = rawSat <= 0.05 && primarySet.has('saturation') ? 1 : 0

  const lookVector: LookVector = {
    sharpness: clamp01(rawSharp / 1.6),
    saturation: clamp01(rawSat / 1.6),
    contrast: clamp01(0.5 + (rawContrast - 1.0) * 0.9),
    shadowLift: clamp01(0.5 + (rawShadows - 1.0) * 1.4),
    highlightRolloff: clamp01(0.5 + (1.0 - rawHighlights) * 3.0),
    warmth: clamp01(0.5 + (rawWarmth - 1.0) * 2.8),
    lumaDenoise: clamp01(rawLuma / 1.8),
    chromaDenoise: clamp01(rawChroma / 1.8),
    grain: clamp01(rawGrain / 0.5),
    isMonochrome: isMono,
  }

  const detectedPort = detectPort(filename, rootTag, entries)

  return {
    detectedPort,
    extension: detectedPort.startsWith('agc') ? '.agc' : '.xml',
    rootTag,
    totalKeys: entries.length,
    lookKeys,
    hardwareKeys,
    unsafeKeys,
    classified,
    curve,
    hasExplicitCurve,
    lookVector,
    styleCluster: classifyStyleCluster(lookVector),
    lutReference,
    profiles: Array.from(profileSet),
    hdrFrames: Math.round(Math.max(1, Math.min(45, hdrFramesRaw > 100 ? hdrFramesRaw / 1000 : hdrFramesRaw))),
    deviceHints: Array.from(new Set(deviceHints)),
    warnings,
  }
}
