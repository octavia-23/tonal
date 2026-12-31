import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApiApp } from '../server/app'
import { getSessionSecret } from '../server/auth'
import { openDatabase, toPostgresPlaceholders } from '../server/db'
import { DEVICE_CATALOG, DEVICE_MAP } from '../server/domain/devices'
import { mergePresetForDevice } from '../server/domain/gcamMerger'
import { normalizeGcamNumber, parseGcamConfig } from '../server/domain/gcamParser'
import { computeLookSimilarity, poolCompatibleDevices } from '../server/domain/pooling'
import { sanitizeUploadFilename, resolveSafeStoragePath } from '../server/storage/adapter'

const REAL_LMC_XML = `<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="pref_device_model_key">Samsung Galaxy S24 Ultra</string>
    <string name="pref_aux_tele_id_key">52</string>
    <string name="pref_aux_periscope_id_key">54</string>
    <string name="pref_noise_model_key">HP2_S24U_WRONG</string>
    <string name="vendor_tag_override_bad">999</string>
    <string name="lib_sharpness_key">620</string>
    <string name="lib_saturation_key">840</string>
    <string name="lib_luma_a_key">-1</string>
    <string name="lib_chroma_a_key">1200</string>
    <string name="lib_shadows_key">820</string>
    <string name="lib_highlight_key">940</string>
    <string name="lib_awb_warmth_key">1080</string>
    <string name="pref_hdr_frames_key">15</string>
</map>`

const REAL_AGC_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<set>
    <string name="pref_device_model_key">Pixel 8 Pro</string>
    <map name="lens_settings_main">
        <int name="lens_id_main" value="0" />
        <int name="lens_id_ultrawide" value="2" />
        <int name="lens_id_tele" value="4" />
        <float name="black_level_r" value="64" />
    </map>
    <float name="sharp_gain_micro" value="0.52" />
    <float name="tun_col_sat_par_1" value="0.90" />
    <float name="lib_shadows_key" value="1.15" />
    <float name="cg3" value="1.08" />
    <boolean name="pref_lut_enable" value="true" />
    <string name="lut_filename">Kodak_Warm.cube</string>
    <int name="pref_hdr_frames_key" value="12" />
</set>`

describe('GCam XML & AGC Parser', () => {
  it('normalizes integer-scaled libpatcher numbers, floats, and sentinel OFF/-1', () => {
    expect(normalizeGcamNumber('1000')).toBe(1)
    expect(normalizeGcamNumber('1125')).toBe(1.125)
    expect(normalizeGcamNumber('620')).toBe(0.62)
    expect(normalizeGcamNumber('0.84')).toBe(0.84)
    expect(normalizeGcamNumber('-1')).toBeNull()
    expect(normalizeGcamNumber('OFF')).toBeNull()
    expect(normalizeGcamNumber('true')).toBe(1)
  })

  it('parses LMC 8.4 <map> XML, isolates hardware keys, and quarantines unsafe keys', () => {
    const parsed = parseGcamConfig(REAL_LMC_XML, 'leica_s24u.xml')
    expect(parsed.detectedPort).toBe('lmc-8.4')
    expect(parsed.extension).toBe('.xml')
    expect(parsed.unsafeKeys).toContain('vendor_tag_override_bad')
    expect(parsed.hardwareKeys['pref_aux_tele_id_key']).toBe('52')
    expect(parsed.hardwareKeys['pref_noise_model_key']).toBe('HP2_S24U_WRONG')
    expect(parsed.lookKeys['pref_aux_tele_id_key']).toBeUndefined()
    expect(parsed.lookKeys['vendor_tag_override_bad']).toBeUndefined()
    expect(parsed.lookKeys['lib_sharpness_key']).toBe('620')
    expect(parsed.hdrFrames).toBe(15)
    expect(parsed.deviceHints).toContain('Samsung Galaxy S24 Ultra')
    expect(parsed.warnings.length).toBeGreaterThanOrEqual(2)
  })

  it('parses BigKaka .agc <set> config with nested <map> lens block & LUT reference', () => {
    const parsed = parseGcamConfig(REAL_AGC_CONFIG, 'portra_p8p.agc')
    expect(parsed.detectedPort).toBe('agc-9.1')
    expect(parsed.extension).toBe('.agc')
    expect(parsed.rootTag).toBe('set')
    expect(parsed.lutReference).toBe('Kodak_Warm.cube')
    expect(parsed.hardwareKeys['lens_id_tele']).toBe('4')
    expect(parsed.lookKeys['sharp_gain_micro']).toBe('0.52')
    expect(parsed.styleCluster).toBe('Soft Portrait')
  })

  it('blocks XXE / DOCTYPE injection and rejects malformed XML', () => {
    expect(() =>
      parseGcamConfig(`<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><map></map>`),
    ).toThrow(/entity|DOCTYPE/i)
    expect(() => parseGcamConfig('<map><string name="a">unclosed</map>')).toThrow(/Malformed/i)
    expect(() => parseGcamConfig('<invalidRoot></invalidRoot>')).toThrow(/Unsupported config root/i)
    expect(() => parseGcamConfig('   ')).toThrow(/empty/i)
  })
})

describe('Deterministic Merger Hardware-Isolation Invariant', () => {
  it('never leaks Samsung aux IDs (52/54) or wrong noise model onto Nothing Phone (2)', () => {
    const nothing = DEVICE_MAP.get('nothing-phone-2')!
    const merged = mergePresetForDevice(
      {
        slug: 'test-leica',
        title: 'Test Leica',
        version: 'v1.0',
        author: 'tester',
        sourcePort: 'LMC 8.4 R18',
        curve: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        lookKeys: {
          lib_sharpness_key: '0.62',
          pref_aux_tele_id_key: '52',
          pref_aux_periscope_id_key: '54',
          pref_noise_model_key: 'HP2_S24U_WRONG',
        },
      },
      nothing,
      'lmc-8.4',
    )

    expect(merged.strippedHardwareKeys).toEqual(
      expect.arrayContaining(['pref_aux_tele_id_key', 'pref_aux_periscope_id_key', 'pref_noise_model_key']),
    )
    expect(merged.content).not.toContain('HP2_S24U_WRONG')
    expect(merged.content).not.toContain('pref_aux_tele_id_key')
    expect(merged.content).toContain('IMX890_NP2_Clean')
    expect(merged.content).toContain('lib_sharpness_key')
    expect(merged.filename.endsWith('.xml')).toBe(true)
  })

  it('converts LMC look cleanly into BigKaka .agc <set> format', () => {
    const op12 = DEVICE_MAP.get('oneplus-12')!
    const merged = mergePresetForDevice(
      {
        slug: 'cross-port',
        title: 'Cross Port',
        version: 'v1.0',
        author: 'tester',
        sourcePort: 'LMC 8.4 R18',
        curve: [{ x: 0, y: 0.02 }, { x: 1, y: 0.95 }],
        lookKeys: {
          lib_sharpness_key: '0.65',
          lib_saturation_key: '0.88',
          lib_awb_warmth_key: '1.05',
        },
        lutReference: 'WarmFilm.cube',
      },
      op12,
      'agc-9.2',
    )

    expect(merged.filename.endsWith('.agc')).toBe(true)
    expect(merged.content).toContain('<set>')
    expect(merged.content).toContain('sharp_gain_micro')
    expect(merged.content).toContain('tun_col_sat_par_1')
    expect(merged.content).toContain('WarmFilm.cube')
    expect(merged.installPath).toContain('AGC.9.2/configs/')
  })
})

describe('Device Pooling & Style Similarity', () => {
  it('pools identical-sensor siblings at the top tier', () => {
    const op12 = DEVICE_MAP.get('oneplus-12')!
    const pool = poolCompatibleDevices(op12, DEVICE_CATALOG)
    expect(pool[0].matchTier).toBe('exact-sensor')
    expect(pool[0].device.sensorFamily).toBe('LYT-808 / 818')
    expect(pool.some((m) => m.device.id === 'oneplus-13' && m.matchTier === 'exact-sensor')).toBe(true)
  })

  it('scores identical look vectors as 1.0 and mono vs warm color far apart', () => {
    const warm = {
      sharpness: 0.4, saturation: 0.5, contrast: 0.55, shadowLift: 0.4,
      highlightRolloff: 0.65, warmth: 0.72, lumaDenoise: 0.45, chromaDenoise: 0.6,
      grain: 0.15, isMonochrome: 0,
    }
    const mono = { ...warm, saturation: 0, isMonochrome: 1, contrast: 0.8 }
    expect(computeLookSimilarity(warm, warm)).toBe(1)
    expect(computeLookSimilarity(warm, mono)).toBeLessThan(0.45)
  })
})

describe('Storage Path Security', () => {
  it('rejects path traversal and unsupported executable extensions', () => {
    expect(() => resolveSafeStoragePath('../secret.db')).toThrow()
    expect(() => resolveSafeStoragePath('sub/file.xml')).toThrow()
    expect(() => sanitizeUploadFilename('evil.exe')).toThrow(/Unsupported/)
    expect(sanitizeUploadFilename('my cool preset!.xml').endsWith('.xml')).toBe(true)
    expect(sanitizeUploadFilename('test.agc').endsWith('.agc')).toBe(true)
  })
})

describe('Hono API Integration (In-Memory SQLite)', () => {
  const prevUploadDir = process.env.UPLOAD_DIR
  const tmpUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tonal-test-uploads-'))
  let sharedApp: Awaited<ReturnType<typeof createApiApp>>

  beforeAll(async () => {
    process.env.UPLOAD_DIR = tmpUploadDir
    const db = openDatabase(':memory:')
    sharedApp = await createApiApp(db)
  }, 60_000)

  afterAll(() => {
    if (prevUploadDir === undefined) delete process.env.UPLOAD_DIR
    else process.env.UPLOAD_DIR = prevUploadDir
    fs.rmSync(tmpUploadDir, { recursive: true, force: true })
  })

  async function setupApp() {
    return sharedApp
  }

  it('serves health, devices, sensor pools, ports, and clusters', async () => {
    const app = await setupApp()
    const health = await (await app.request('/api/health')).json()
    expect(health.ok).toBe(true)
    expect(health.counts.devices).toBeGreaterThanOrEqual(45)
    expect(health.counts.presets).toBeGreaterThanOrEqual(20)
    expect(health.counts.ports).toBe(11)

    const poolRes = await (await app.request('/api/devices/oneplus-12/pool')).json()
    expect(poolRes.target.id).toBe('oneplus-12')
    expect(poolRes.pool.length).toBeGreaterThan(3)
    expect(poolRes.pool[0].matchTier).toBe('exact-sensor')

    const clusters = await (await app.request('/api/clusters')).json()
    expect(clusters.clusters.length).toBeGreaterThanOrEqual(2)
  }, 15_000)

  it('supports filtering, A vs B compare, real download counter increment, and parse API', async () => {
    const app = await setupApp()
    const filmRes = await (await app.request('/api/presets?category=Film')).json()
    expect(filmRes.total).toBeGreaterThanOrEqual(4)

    const allRes = await (await app.request('/api/presets')).json()
    const firstId = allRes.presets[0].id
    const secondId = allRes.presets[1].id
    // List endpoint omits rawLibpatcher to shrink initial payload by ~35%
    expect(Object.keys(allRes.presets[0].rawLibpatcher).length).toBe(0)

    const detail = await (await app.request(`/api/presets/${firstId}`)).json()
    expect(Object.keys(detail.preset.rawLibpatcher).length).toBeGreaterThan(0)
    expect(detail.similarPresets.length).toBeGreaterThan(0)
    expect(detail.pooledDevices.length).toBeGreaterThan(0)
    const beforeDl = detail.preset.downloadsCount

    const dlRes = await (
      await app.request(`/api/presets/${firstId}/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: 'oneplus-12', portId: 'agc-9.2' }),
      })
    ).json()
    expect(dlRes.filename.endsWith('.agc')).toBe(true)
    expect(dlRes.downloadsCount).toBe(beforeDl + 1)

    const cmpRes = await (
      await app.request(`/api/presets/${firstId}/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otherId: secondId }),
      })
    ).json()
    expect(cmpRes.diffs.length).toBeGreaterThan(0)
    expect(cmpRes.similarityScore).toBeGreaterThanOrEqual(0)

    const parseRes = await (
      await app.request('/api/presets/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: REAL_AGC_CONFIG, filename: 'demo.agc' }),
      })
    ).json()
    expect(parseRes.parsed.detectedPort).toBe('agc-9.1')
    expect(parseRes.suggestedDevices.some((d: { id: string }) => d.id === 'pixel-8-pro')).toBe(true)
  }, 20_000)

  it('handles full preset upload (multipart form-data) & auth lifecycle', async () => {
    const app = await setupApp()

    // Register -> cookie -> /me -> logout
    const reg = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'aksha_test', email: 'aksha@example.com', password: 'strongpassword123' }),
    })
    expect(reg.status).toBe(201)
    const setCookieHeader = reg.headers.get('set-cookie') || ''
    expect(setCookieHeader).toContain('tonal_session=')

    const meRes = await (
      await app.request('/api/auth/me', {
        headers: { Cookie: setCookieHeader.split(';')[0] },
      })
    ).json()
    expect(meRes.user.username).toBe('aksha_test')

    // Upload real XML config
    const form = new FormData()
    form.append('title', 'Warm Monsoon')
    form.append('subtitle', 'Tuned for overcast street rain')
    form.append('category', 'Film')
    form.append('deviceId', 'oneplus-12')
    form.append(
      'configFile',
      new File([REAL_LMC_XML], 'warm_monsoon.xml', { type: 'application/xml' }),
    )
    const up = await app.request('/api/presets', { method: 'POST', body: form })
    expect(up.status).toBe(201)
    const upJson = await up.json()
    expect(upJson.preset.title).toBe('Warm Monsoon')
    expect(upJson.preset.compatibility).toContain('OnePlus 13') // Auto-pooled by LYT-808!
    // Config-only upload must leave image URLs empty (never broken legacy /photos/ paths)
    expect(upJson.preset.beforeSrc).toBe('')
    expect(upJson.preset.afterSrc).toBe('')
  }, 20_000)

  it('enforces 5 MB parse limit, production SESSION_SECRET guard, and CORS allowlist', async () => {
    const app = await setupApp()

    // Oversized JSON payload rejected with 413
    const huge = '<map>' + 'a'.repeat(5 * 1024 * 1024 + 1024) + '</map>'
    const parseTooLarge = await app.request('/api/presets/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: huge, filename: 'huge.xml' }),
    })
    expect(parseTooLarge.status).toBe(413)

    // Production guards
    const prevEnv = process.env.NODE_ENV
    const prevSecret = process.env.SESSION_SECRET
    try {
      process.env.NODE_ENV = 'production'
      delete process.env.SESSION_SECRET
      expect(() => getSessionSecret()).toThrow(/SESSION_SECRET/i)

      const untrusted = await app.request('/api/health', {
        headers: { Origin: 'https://evil.example' },
      })
      expect(untrusted.headers.get('access-control-allow-origin')).toBeNull()
    } finally {
      process.env.NODE_ENV = prevEnv
      if (prevSecret === undefined) delete process.env.SESSION_SECRET
      else process.env.SESSION_SECRET = prevSecret
    }
  }, 20_000)

  it('translates SQLite ? placeholders to Postgres $N without touching string literals', () => {
    const sql = `SELECT * FROM presets WHERE category = ? AND subtitle != 'why?''s' AND port_id = ? AND after_src != ''`
    expect(toPostgresPlaceholders(sql)).toBe(
      `SELECT * FROM presets WHERE category = $1 AND subtitle != 'why?''s' AND port_id = $2 AND after_src != ''`,
    )
    const sqliteDdl = fs.readFileSync(path.resolve(process.cwd(), 'server/db/schema.ts'), 'utf8')
    const pgDdl = fs.readFileSync(path.resolve(process.cwd(), 'server/db/postgres.sql'), 'utf8')
    // Ensure critical column parity (ports.download_url drift regression check)
    expect(sqliteDdl).toContain('download_url')
    expect(pgDdl).toContain('download_url')
  })

  it('preserves 100% of real look keys on same-phone export (no 40-key truncation)', async () => {
    const app = await setupApp()
    const op12File = path.resolve(process.cwd(), 'public', 'real-configs', 'Balanced_OP12.agc')
    const rawXml = fs.readFileSync(op12File, 'utf8')
    const originalParsed = parseGcamConfig(rawXml, 'Balanced_OP12.agc')
    const expectedLookCount = Object.keys(originalParsed.lookKeys).length
    expect(expectedLookCount).toBeGreaterThan(200)

    const allRes = await (await app.request('/api/presets')).json()
    const target = allRes.presets.find((p: { rawConfigUrl: string | null }) => p.rawConfigUrl === '/real-configs/Balanced_OP12.agc')
    expect(target).toBeDefined()

    const mergeRes = await app.request('/api/presets/merge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        presetId: target.id,
        deviceId: target.sourceDeviceId,
        portId: target.portId,
      }),
    })
    expect(mergeRes.status).toBe(200)
    const merged = await mergeRes.json()
    expect(merged.preservedLookKeyCount).toBe(expectedLookCount)
    // Verify exported XML actually parses back with every look key preserved and no invented lens_id_main
    expect(merged.content).not.toContain('name="lens_id_main"')
    expect(merged.content).not.toContain('name="lib_tone_curve_points"')
    const reParsed = parseGcamConfig(merged.content, merged.filename)
    expect(Object.keys(reParsed.lookKeys).length).toBe(expectedLookCount)
  }, 20_000)

  it('blocks XHTML script XSS payloads and sandboxes served uploads', async () => {
    const app = await setupApp()
    const xssXml = `<map xmlns:html="http://www.w3.org/1999/xhtml"><html:script>alert(1)</html:script></map>`
    expect(() => parseGcamConfig(xssXml, 'evil.xml')).toThrow(/script|XHTML/i)

    // Even if a file already sits in storage, serving headers must sandbox & force download
    const safeName = `999-test-xss.xml`
    fs.writeFileSync(path.join(tmpUploadDir, safeName), '<map><string name="a">1</string></map>', 'utf8')
    const res = await app.request(`/api/uploads/${safeName}`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-security-policy')).toContain('sandbox')
    expect(res.headers.get('content-disposition')).toContain('attachment')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('returns 400 (never 500) on malformed JSON across mutation endpoints', async () => {
    const app = await setupApp()
    const routes = [
      '/api/presets/merge',
      '/api/presets/some-id/download',
      '/api/presets/some-id/compare',
      '/api/storage/presign',
      '/api/auth/login',
    ]
    for (const route of routes) {
      const res = await app.request(route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{not valid json',
      })
      expect(res.status).toBe(400)
    }
  })

  it('never fabricates EXIF values or marks EXIF-less photos as verified', async () => {
    const app = await setupApp()
    const allRes = await (await app.request('/api/presets')).json()
    for (const p of allRes.presets) {
      const flags: string[] = p.exif?.flags ?? []
      if (flags.some((f) => f.includes('No EXIF metadata embedded'))) {
        expect(p.exif.verified).toBe(false)
        expect(p.exif.focalLength).toBe('—')
        expect(p.exif.aperture).toBe('—')
      }
    }
  })
})
