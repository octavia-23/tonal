/**
 * Real Telegram GCam Config Importer.
 *
 * Mode 1 (recommended for full .xml/.agc + uncompressed photos):
 *   Export any Telegram group/channel in Telegram Desktop (Settings -> Advanced -> Export chat data)
 *   checking "Photos" and "Files", then run:
 *     npx tsx server/scripts/importTelegram.ts ./path/to/ChatExport_folder
 *
 * Mode 2 (public channel metadata & photo preview check via official t.me/s/<channel>):
 *   npx tsx server/scripts/importTelegram.ts --channel xmlshamimmod
 */
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { getDb } from '../db'
import { seedDatabase } from '../db/seed'
import { DEVICE_CATALOG } from '../domain/devices'
import { extractSampleExif } from '../domain/exif'
import { parseGcamConfig } from '../domain/gcamParser'
import { poolCompatibleDevices } from '../domain/pooling'
import { getPortByIdOrName } from '../domain/ports'
import { saveUploadedFile } from '../storage/adapter'

interface TgMessage {
  id: number
  type: string
  date?: string
  from?: string
  text?: string | Array<string | { text?: string }>
  photo?: string
  file?: string
  file_name?: string
  reply_to_message_id?: number
}

function flattenText(text: TgMessage['text']): string {
  if (!text) return ''
  if (typeof text === 'string') return text
  return text.map((part) => (typeof part === 'string' ? part : part.text ?? '')).join('')
}

function guessDevice(hintText: string) {
  const hay = hintText.toLowerCase()
  return (
    DEVICE_CATALOG.find(
      (d) =>
        hay.includes(d.name.toLowerCase()) ||
        hay.includes(d.codename.toLowerCase()) ||
        hay.includes(d.id.replace(/-/g, ' ')),
    ) ?? DEVICE_CATALOG[0]
  )
}

async function importTelegramExport(exportDir: string) {
  const resolved = path.resolve(exportDir)
  const resultPath = path.join(resolved, 'result.json')
  const raw = JSON.parse(await fs.readFile(resultPath, 'utf8')) as {
    name?: string
    messages?: TgMessage[]
  }
  const messages = raw.messages ?? []
  const byId = new Map(messages.map((m) => [m.id, m]))
  const db = getDb()
  seedDatabase(db)

  let imported = 0
  let skipped = 0

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]
    if (msg.type !== 'message' || !msg.file) continue
    const ext = path.extname(msg.file_name || msg.file).toLowerCase()
    if (ext !== '.xml' && ext !== '.agc') continue

    const cfgPath = path.join(resolved, msg.file)
    try {
      const cfgBytes = new Uint8Array(await fs.readFile(cfgPath))
      const cfgText = new TextDecoder('utf-8').decode(cfgBytes)
      const parsed = parseGcamConfig(cfgText, msg.file_name || path.basename(msg.file))
      const caption = flattenText(msg.text)
      const device = guessDevice([caption, ...parsed.deviceHints, msg.file_name || ''].join(' '))
      const portSpec = getPortByIdOrName(parsed.detectedPort)

      // Pair with real photo: reply target -> same message -> adjacent message within +/-2
      let photoRel: string | undefined = msg.photo
      if (!photoRel && msg.reply_to_message_id) {
        photoRel = byId.get(msg.reply_to_message_id)?.photo
      }
      if (!photoRel) {
        for (const delta of [-1, 1, -2, 2]) {
          const neighbor = messages[i + delta]
          if (neighbor?.photo) {
            photoRel = neighbor.photo
            break
          }
        }
      }

      if (!photoRel) {
        skipped += 1
        continue
      }

      const photoBytes = new Uint8Array(await fs.readFile(path.join(resolved, photoRel)))
      const storedPhoto = await saveUploadedFile(path.basename(photoRel), photoBytes, 25 * 1024 * 1024)
      const storedCfg = await saveUploadedFile(msg.file_name || path.basename(msg.file), cfgBytes, 5 * 1024 * 1024)
      const exif = await extractSampleExif(photoBytes, device.name)

      const stem = (msg.file_name || path.basename(msg.file)).replace(/\.(xml|agc)$/i, '')
      const title = stem.replace(/[_-]+/g, ' ').trim().slice(0, 48) || `Telegram Preset ${msg.id}`
      const id = `tg-${msg.id}-${crypto.createHash('sha1').update(cfgBytes).digest('hex').slice(0, 6)}`
      const siblings = poolCompatibleDevices(device, DEVICE_CATALOG)
        .filter((m) => m.matchTier === 'exact-sensor')
        .map((m) => m.device.name)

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

      db.prepare(`
        INSERT OR IGNORE INTO presets (
          id, slug, title, subtitle, category, style_cluster, author, user_id,
          version, port_id, port_name, source_device_id, compatibility_json,
          downloads, updated_at, aspect_ratio, width, height, before_src,
          after_src, description, tags_json, exif_json, curve_json,
          params_json, look_keys_json, look_vector_json, lut_reference, raw_config_filename
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'v1.0', ?, ?, ?, ?, 0, ?, '4 / 3', 1200, 900, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        id,
        title,
        caption.slice(0, 110) || `Imported from Telegram (${raw.name ?? 'export'})`,
        category,
        parsed.styleCluster,
        msg.from || raw.name || 'telegram',
        portSpec.id,
        portSpec.name,
        device.id,
        JSON.stringify(Array.from(new Set([device.name, ...siblings]))),
        msg.date ? msg.date.slice(0, 10) : 'Telegram',
        storedPhoto.publicUrl,
        storedPhoto.publicUrl,
        caption || `Real Telegram config (${msg.file_name}) from ${raw.name ?? 'export'}.`,
        JSON.stringify(['telegram', portSpec.extension.slice(1), parsed.styleCluster.toLowerCase()]),
        JSON.stringify({
          device: exif.device || device.name,
          sensor: device.sensor,
          focalLength: exif.focalLength || '24mm eq.',
          aperture: exif.aperture || 'f/1.7',
          shutter: exif.shutter || '—',
          iso: exif.iso || '—',
          port: portSpec.name,
          verified: exif.verified,
          flags: exif.flags,
        }),
        JSON.stringify(parsed.curve),
        JSON.stringify(
          Object.entries(parsed.lookKeys)
            .slice(0, 6)
            .map(([k, v]) => ({
              key: k,
              xmlTag: k,
              label: k.replace(/^(lib_|pref_|tun_)/i, '').replace(/_key$/i, '').replace(/_/g, ' '),
              stock: 'lib',
              preset: v,
            })),
        ),
        JSON.stringify(parsed.lookKeys),
        JSON.stringify(parsed.lookVector),
        parsed.lutReference,
        storedCfg.key,
      )
      imported += 1
      console.log(`  OK  ${title} -> ${portSpec.name} (${device.name})`)
    } catch (err) {
      skipped += 1
      console.warn(`  SKIP msg ${msg.id}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  console.log(`Telegram export done. Imported: ${imported}, Skipped: ${skipped}`)
}

async function previewPublicChannel(channel: string) {
  const clean = channel.replace(/^@/, '').trim()
  const url = `https://t.me/s/${encodeURIComponent(clean)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to fetch ${url} (${res.status})`)
  const html = await res.text()
  const docs = Array.from(
    new Set(html.match(/[^\s"<>]{3,90}\.(?:xml|agc)/gi) ?? []),
  )
  const photos = Array.from(
    new Set(html.match(/https:\/\/cdn\d*\.telesco\.pe\/file\/[^"')\s]+/g) ?? []),
  )
  console.log(`Public channel @${clean}: ${docs.length} .xml/.agc filenames, ${photos.length} sample photo URLs visible in preview.`)
  console.log('Note: Telegram requires Telegram Desktop export (result.json) to download attached .xml/.agc document bytes.')
  docs.slice(0, 15).forEach((d) => console.log(`  - ${d}`))
}

async function main() {
  const args = process.argv.slice(2)
  if (args[0] === '--channel' && args[1]) {
    await previewPublicChannel(args[1])
  } else if (args[0]) {
    await importTelegramExport(args[0])
  } else {
    console.error('Usage:')
    console.error('  npx tsx server/scripts/importTelegram.ts <ChatExport_folder>')
    console.error('  npx tsx server/scripts/importTelegram.ts --channel <public_channel>')
    process.exit(1)
  }
}

main()
