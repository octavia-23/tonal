import fs from 'node:fs'
import path from 'node:path'
import { parseGcamConfig } from '../domain/gcamParser'

const dir = path.resolve('public/real-configs')
let ok = 0
let bad = 0
for (const f of fs.readdirSync(dir).sort()) {
  const txt = fs.readFileSync(path.join(dir, f), 'utf8')
  try {
    const r = parseGcamConfig(txt, f)
    console.log(
      'OK ',
      f.padEnd(32),
      r.detectedPort.padEnd(11),
      `keys=${String(r.totalKeys).padStart(4)}`,
      `look=${String(Object.keys(r.lookKeys).length).padStart(4)}`,
      `hw=${String(Object.keys(r.hardwareKeys).length).padStart(4)}`,
      `profs=${String(r.profiles.length).padStart(2)}`,
      r.styleCluster,
    )
    ok++
  } catch (e) {
    console.log('ERR', f, e instanceof Error ? e.message : String(e))
    bad++
  }
}
console.log(`\nSUMMARY: ok=${ok} bad=${bad}`)
