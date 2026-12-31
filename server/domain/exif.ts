import exifr from 'exifr'

export interface ExtractedExifResult {
  hasExif: boolean
  device: string | null
  focalLength: string | null
  aperture: string | null
  shutter: string | null
  iso: string | null
  software: string | null
  editedExternally: boolean
  verified: boolean
  flags: string[]
}

const EDIT_SOFTWARE_PATTERNS = [
  /lightroom/i,
  /photoshop/i,
  /snapseed/i,
  /vsco/i,
  /capture one/i,
  /darktable/i,
  /rawtherapee/i,
  /affinity/i,
  /gimp/i,
  /picsart/i,
  /polarr/i,
]

function formatShutter(exposureTime: unknown): string | null {
  const t = Number(exposureTime)
  if (!Number.isFinite(t) || t <= 0) return null
  if (t >= 1) return `${t.toFixed(1)}s`
  return `1/${Math.round(1 / t)}s`
}

export async function extractSampleExif(
  buffer: Uint8Array,
  expectedDeviceName?: string,
): Promise<ExtractedExifResult> {
  try {
    const data = await exifr.parse(buffer, {
      pick: [
        'Make',
        'Model',
        'FocalLengthIn35mmFormat',
        'FocalLength',
        'FNumber',
        'ExposureTime',
        'ISO',
        'Software',
      ],
    })

    if (!data || typeof data !== 'object') {
      return {
        hasExif: false,
        device: null,
        focalLength: null,
        aperture: null,
        shutter: null,
        iso: null,
        software: null,
        editedExternally: false,
        verified: false,
        flags: ['No EXIF metadata embedded (likely stripped by messaging app or screenshot).'],
      }
    }

    const make = typeof data.Make === 'string' ? data.Make.trim() : ''
    const model = typeof data.Model === 'string' ? data.Model.trim() : ''
    const device = [make, model].filter(Boolean).join(' ').trim() || null
    const software = typeof data.Software === 'string' ? data.Software.trim() : null
    const focalRaw = Number(data.FocalLengthIn35mmFormat ?? data.FocalLength)
    const focalLength =
      Number.isFinite(focalRaw) && focalRaw > 0 ? `${Math.round(focalRaw)}mm eq.` : null
    const fnum = Number(data.FNumber)
    const aperture = Number.isFinite(fnum) && fnum > 0 ? `f/${fnum}` : null
    const shutter = formatShutter(data.ExposureTime)
    const isoRaw = Number(data.ISO)
    const iso = Number.isFinite(isoRaw) && isoRaw > 0 ? String(Math.round(isoRaw)) : null

    const flags: string[] = []
    const editedExternally = Boolean(
      software && EDIT_SOFTWARE_PATTERNS.some((p) => p.test(software)),
    )
    if (editedExternally) {
      flags.push(`Post-processing software detected: "${software}"`)
    }

    if (expectedDeviceName && device) {
      const exp = expectedDeviceName.toLowerCase()
      const got = device.toLowerCase()
      const firstWordMatch = exp.split(/\s+/).some((tok) => tok.length > 2 && got.includes(tok))
      if (!firstWordMatch) {
        flags.push(`Device mismatch: photo EXIF says "${device}", preset expects "${expectedDeviceName}".`)
      }
    }

    const verified = Boolean(device) && !editedExternally && flags.length === 0

    return {
      hasExif: true,
      device,
      focalLength,
      aperture,
      shutter,
      iso,
      software,
      editedExternally,
      verified,
      flags,
    }
  } catch {
    return {
      hasExif: false,
      device: null,
      focalLength: null,
      aperture: null,
      shutter: null,
      iso: null,
      software: null,
      editedExternally: false,
      verified: false,
      flags: ['Could not decode EXIF header from uploaded image.'],
    }
  }
}
