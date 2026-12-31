/**
 * Bulk importer for real community GCam .xml and .agc config folders.
 * Usage: npx tsx server/scripts/importConfigs.ts ./path/to/configs-folder
 */
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { getDb } from '../db'
import { seedDatabase } from '../db/seed'
import { DEVICE_CATALOG } from '../domain/devices'
import { parseGcamConfig } from '../domain/gcamParser'
import { poolCompatibleDevices } from '../domain/pooling'
import { getPortByIdOrName } from '../domain/ports'
import { saveUploadedFile } from '../storage/adapter'

async function collectConfigFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const out: string[] = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...(await collectConfigFiles(full)))
    } else if (/\.(xml|agc)$/i.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

function guessDevice(hints: string[], filename: string) {
  const hay = [...hints, filename].join(' ').toLowerCase()
  return (
    DEVICE_CATALOG.find(
      (d) =>
        hay.includes(d.name.toLowerCase()) ||
        hay.includes(d.codename.toLowerCase()) ||
        hay.includes(d.id.replace(/-/g, ' ')),
    ) ?? DEVICE_CATALOG[0]
  )
}

async function main() {
  const targetDir = process.argv[2]
  if (!targetDir) {
    console.error('Usage: npx tsx server/scripts/importConfigs.ts <folder>')
    process.exit(1)
  }

  const db = getDb()
  seedDatabase(db)

  const files = await collectConfigFiles(path.resolve(targetDir))
  console.log(`Found ${files.length} config file(s) in ${targetDir}`)

  let imported = 0
  let skipped = 0

  for (const filePath of files) {
    try {
      const filename = path.basename(filePath)
      const bytes = new Uint8Array(await fs.readFile(filePath))
      const text = new TextDecoder('utf-8').decode(bytes)
      const parsed = parseGcamConfig(text, filename)
      const device = guessDevice(parsed.deviceHints, filename)
      const portSpec = getPortByIdOrName(parsed.detectedPort)
      const stored = await saveUploadedFile(filename, bytes, 5 * 1024 * 1024)

      const stem = filename
        .replace(/\.(xml|agc)$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim()
      const title = stem.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 48) || 'Imported Preset'
      const slug = `${stem.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 6)}`

      const siblings = poolCompatibleDevices(device, DEVICE_CATALOG)
        .filter((m) => m.matchTier === 'exact-sensor')
        .map((m) => m.device.name)
      const compatibility = Array.from(new Set([device.name, ...siblings]))

      const category =
        parsed.styleCluster === 'Monochrome Silver'
          ? 'Monochrome'
          : parsed.styleCluster === 'Clean Night'
            ? 'Night'
            : parsed.styleCluster === 'Soft Portrait'
              ? 'Portrait'
              : parsed.styleCluster === 'Film Warm'
                ? 'Film'
                : 'Natural'

      const params = Object.entries(parsed.lookKeys)
        .slice(0, 8)
        .map(([k, v]) => ({
          key: k,
          xmlTag: k,
          label: k.replace(/^(lib_|pref_|tun_)/i, '').replace(/_key$/i, '').replace(/_/g, ' '),
          stock: '1.00',
          preset: v,
        }))

      db.prepare(`
        INSERT OR IGNORE INTO presets (
          id, slug, title, subtitle, category, style_cluster, author, user_id,
          version, port_id, port_name, source_device_id, compatibility_json,
          downloads, updated_at, aspect_ratio, width, height, before_src,
          after_src, description, tags_json, exif_json, curve_json,
          params_json, look_keys_json, look_vector_json, lut_reference, raw_config_filename
        ) VALUES (?, ?, ?, ?, ?, ?, 'community-import', NULL, 'v1.0', ?, ?, ?, ?, 0, 'Imported', '4 / 3', 1200, 900, '/photos/natural-minimal-before.jpg', '/photos/natural-minimal-after.jpg', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        slug,
        slug,
        title,
        `${parsed.styleCluster} preset imported for ${device.name}`,
        category,
        parsed.styleCluster,
        portSpec.id,
        portSpec.name,
        device.id,
        JSON.stringify(compatibility),
        `Imported from ${filename} (${parsed.totalKeys} total keys, ${Object.keys(parsed.hardwareKeys).length} hardware keys isolated, ${parsed.unsafeKeys.length} unsafe keys quarantined).`,
        JSON.stringify([parsed.styleCluster.toLowerCase(), portSpec.extension.slice(1), device.sensorFamily.toLowerCase()]),
        JSON.stringify({
          device: device.name,
          sensor: device.sensor,
          focalLength: '24mm eq.',
          aperture: 'f/1.7',
          shutter: '1/125s',
          iso: '100',
          port: portSpec.name,
          verified: false,
        }),
        JSON.stringify(parsed.curve),
        JSON.stringify(params),
        JSON.stringify(parsed.lookKeys),
        JSON.stringify(parsed.lookVector),
        parsed.lutReference,
        stored.key,
      )
      imported += 1
      console.log(`  OK  ${filename} -> ${portSpec.name} / ${device.name} (${parsed.styleCluster})`)
    } catch (err) {
      skipped += 1
      console.warn(`  SKIP ${filePath}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  console.log(`Done. Imported: ${imported}, Skipped: ${skipped}`)
}

main()
