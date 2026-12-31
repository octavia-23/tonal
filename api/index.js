// server/app.ts
import crypto3 from "node:crypto";
import fs5 from "node:fs/promises";
import path5 from "node:path";
import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { cors } from "hono/cors";
import { z } from "zod";

// server/auth.ts
import crypto from "node:crypto";
var DEV_FALLBACK_SECRET = crypto.createHash("sha256").update(`tonal-dev-session-${process.cwd()}`).digest("hex");
function getSessionSecret() {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable must be set when NODE_ENV=production.");
  }
  return DEV_FALLBACK_SECRET;
}
var SESSION_COOKIE_NAME = "tonal_session";
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
function sign(data) {
  return crypto.createHmac("sha256", getSessionSecret()).update(data).digest("base64url");
}
function createSessionToken(userId, username, ttlSeconds = 60 * 60 * 24 * 7) {
  const payload = {
    userId,
    username,
    exp: Math.floor(Date.now() / 1e3) + ttlSeconds
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}
function verifySessionToken(token) {
  if (!token) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expected = sign(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload.userId || !payload.username || payload.exp < Math.floor(Date.now() / 1e3)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// server/db/client.ts
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "@neondatabase/serverless";

// server/db/schema.ts
function runMigrations(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ports (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      developer TEXT NOT NULL,
      version TEXT NOT NULL,
      extension TEXT NOT NULL,
      root_tag TEXT NOT NULL,
      value_format TEXT NOT NULL,
      supports_lut INTEGER NOT NULL DEFAULT 0,
      xml_folder_template TEXT NOT NULL,
      import_hint TEXT NOT NULL,
      min_android TEXT NOT NULL,
      download_url TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      codename TEXT NOT NULL,
      release_year INTEGER NOT NULL,
      sensor TEXT NOT NULL,
      sensor_family TEXT NOT NULL,
      sensor_size TEXT NOT NULL,
      isp_family TEXT NOT NULL,
      soc TEXT NOT NULL,
      recommended_port TEXT NOT NULL REFERENCES ports(id),
      supported_ports_json TEXT NOT NULL,
      aux_ids_json TEXT NOT NULL,
      aux_topology TEXT NOT NULL,
      noise_model_key TEXT NOT NULL,
      awb_model TEXT NOT NULL,
      interface_device TEXT NOT NULL,
      black_level TEXT NOT NULL,
      notes TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_devices_sensor_family ON devices(sensor_family);
    CREATE INDEX IF NOT EXISTS idx_devices_isp_family ON devices(isp_family);

    CREATE TABLE IF NOT EXISTS presets (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      category TEXT NOT NULL,
      style_cluster TEXT NOT NULL,
      author TEXT NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      version TEXT NOT NULL,
      port_id TEXT NOT NULL REFERENCES ports(id),
      port_name TEXT NOT NULL,
      source_device_id TEXT NOT NULL REFERENCES devices(id),
      compatibility_json TEXT NOT NULL,
      downloads INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      aspect_ratio TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      before_src TEXT NOT NULL,
      after_src TEXT NOT NULL,
      description TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      exif_json TEXT NOT NULL,
      curve_json TEXT NOT NULL,
      params_json TEXT NOT NULL,
      look_keys_json TEXT NOT NULL,
      look_vector_json TEXT NOT NULL,
      lut_reference TEXT,
      raw_config_filename TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_presets_category ON presets(category);
    CREATE INDEX IF NOT EXISTS idx_presets_style_cluster ON presets(style_cluster);
    CREATE INDEX IF NOT EXISTS idx_presets_port_id ON presets(port_id);
    CREATE INDEX IF NOT EXISTS idx_presets_source_device ON presets(source_device_id);
    CREATE INDEX IF NOT EXISTS idx_presets_downloads ON presets(downloads DESC);

    CREATE TABLE IF NOT EXISTS download_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      preset_id TEXT NOT NULL REFERENCES presets(id) ON DELETE CASCADE,
      device_id TEXT NOT NULL REFERENCES devices(id),
      port_id TEXT NOT NULL REFERENCES ports(id),
      filename TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

// server/db/client.ts
function toPostgresPlaceholders(sql) {
  let out = "";
  let idx = 1;
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i += 1;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
      continue;
    }
    if (ch === "?" && !inSingleQuote) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}
var POSTGRES_DDL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS ports (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    developer TEXT NOT NULL,
    version TEXT NOT NULL,
    extension TEXT NOT NULL CHECK (extension IN ('.xml', '.agc')),
    root_tag TEXT NOT NULL CHECK (root_tag IN ('map', 'set')),
    value_format TEXT NOT NULL CHECK (value_format IN ('text', 'attr')),
    supports_lut INTEGER NOT NULL DEFAULT 0,
    xml_folder_template TEXT NOT NULL,
    import_hint TEXT NOT NULL,
    min_android TEXT NOT NULL,
    download_url TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    codename TEXT NOT NULL,
    release_year INTEGER NOT NULL,
    sensor TEXT NOT NULL,
    sensor_family TEXT NOT NULL,
    sensor_size TEXT NOT NULL,
    isp_family TEXT NOT NULL,
    soc TEXT NOT NULL,
    recommended_port TEXT NOT NULL REFERENCES ports(id),
    supported_ports_json TEXT NOT NULL,
    aux_ids_json TEXT NOT NULL,
    aux_topology TEXT NOT NULL,
    noise_model_key TEXT NOT NULL,
    awb_model TEXT NOT NULL,
    interface_device TEXT NOT NULL,
    black_level TEXT NOT NULL,
    notes TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_devices_sensor_family ON devices(sensor_family);
  CREATE INDEX IF NOT EXISTS idx_devices_isp_family ON devices(isp_family);

  CREATE TABLE IF NOT EXISTS presets (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    category TEXT NOT NULL,
    style_cluster TEXT NOT NULL,
    author TEXT NOT NULL,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    version TEXT NOT NULL,
    port_id TEXT NOT NULL REFERENCES ports(id),
    port_name TEXT NOT NULL,
    source_device_id TEXT NOT NULL REFERENCES devices(id),
    compatibility_json TEXT NOT NULL,
    downloads INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    aspect_ratio TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    before_src TEXT NOT NULL,
    after_src TEXT NOT NULL,
    description TEXT NOT NULL,
    tags_json TEXT NOT NULL,
    exif_json TEXT NOT NULL,
    curve_json TEXT NOT NULL,
    params_json TEXT NOT NULL,
    look_keys_json TEXT NOT NULL,
    look_vector_json TEXT NOT NULL,
    lut_reference TEXT,
    raw_config_filename TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_presets_category ON presets(category);
  CREATE INDEX IF NOT EXISTS idx_presets_style_cluster ON presets(style_cluster);
  CREATE INDEX IF NOT EXISTS idx_presets_port_id ON presets(port_id);
  CREATE INDEX IF NOT EXISTS idx_presets_source_device ON presets(source_device_id);
  CREATE INDEX IF NOT EXISTS idx_presets_downloads ON presets(downloads DESC);

  CREATE TABLE IF NOT EXISTS download_events (
    id BIGSERIAL PRIMARY KEY,
    preset_id TEXT NOT NULL REFERENCES presets(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL REFERENCES devices(id),
    port_id TEXT NOT NULL REFERENCES ports(id),
    filename TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;
function createSqliteClient(dbOrPath) {
  let db;
  if (dbOrPath instanceof DatabaseSync) {
    db = dbOrPath;
    runMigrations(db);
  } else {
    const target = dbOrPath ?? process.env.DATABASE_PATH ?? path.resolve(process.cwd(), "data", "tonal.db");
    if (target !== ":memory:") {
      fs.mkdirSync(path.dirname(target), { recursive: true });
    }
    db = new DatabaseSync(target);
    runMigrations(db);
  }
  return {
    dialect: "sqlite",
    async query(sql, params = []) {
      return db.prepare(sql).all(...params);
    },
    async get(sql, params = []) {
      return db.prepare(sql).get(...params);
    },
    async run(sql, params = []) {
      db.prepare(sql).run(...params);
    },
    async exec(sql) {
      db.exec(sql);
    },
    async close() {
      db.close();
    }
  };
}
async function createPostgresClient(databaseUrl) {
  const pool = new Pool({ connectionString: databaseUrl });
  await pool.query(POSTGRES_DDL);
  return {
    dialect: "postgres",
    async query(sql, params = []) {
      const res = await pool.query(toPostgresPlaceholders(sql), params);
      return res.rows;
    },
    async get(sql, params = []) {
      const res = await pool.query(toPostgresPlaceholders(sql), params);
      return res.rows[0];
    },
    async run(sql, params = []) {
      await pool.query(toPostgresPlaceholders(sql), params);
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async close() {
      await pool.end();
    }
  };
}

// server/db/seed.ts
import fs3 from "node:fs";
import path3 from "node:path";

// server/domain/devices.ts
var DEVICE_CATALOG = [
  // ─── 1. 1-Inch Sony (IMX989 / LYT-900) ───
  {
    id: "xiaomi-14-ultra",
    name: "Xiaomi 14 Ultra",
    brand: "Xiaomi",
    codename: "aurora",
    releaseYear: 2024,
    sensor: "Sony LYT-900 (1-type)",
    sensorFamily: "1-Inch Sony",
    sensorSize: '1.0"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "lmc-8.4", "bsg-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3", periscope: "4" },
    auxTopology: "quad-periscope",
    noiseModelKey: "LYT900_X14U_v2",
    awbModel: "LeicaAuthentic_1in",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Quad rear layout; massive natural optical falloff allows very low sharpening (0.45\u20130.65)."
  },
  {
    id: "xiaomi-13-ultra",
    name: "Xiaomi 13 Ultra",
    brand: "Xiaomi",
    codename: "ishtar",
    releaseYear: 2023,
    sensor: "Sony IMX989 (1-type)",
    sensorFamily: "1-Inch Sony",
    sensorSize: '1.0"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "lmc-8.4-r17", "agc-9.1", "agc-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3", periscope: "4" },
    auxTopology: "quad-periscope",
    noiseModelKey: "IMX989_X13U_v3",
    awbModel: "LeicaAuthentic_1in",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Pools directly with Xiaomi 14 Ultra for low-sharpness natural-grain 1-inch looks."
  },
  {
    id: "xiaomi-13-pro",
    name: "Xiaomi 13 Pro",
    brand: "Xiaomi",
    codename: "nuwa",
    releaseYear: 2023,
    sensor: "Sony IMX989 (1-type)",
    sensorFamily: "1-Inch Sony",
    sensorSize: '1.0"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "agc-8.4",
    supportedPorts: ["agc-8.4", "agc-9.1", "lmc-8.4", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX989_X13P_v2",
    awbModel: "LeicaAuthentic_1in",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Same IMX989 main sensor as 13 Ultra; floating tele ID maps to 3."
  },
  {
    id: "oppo-find-x6-pro",
    name: "Oppo Find X6 Pro",
    brand: "Oppo",
    codename: "PGEM10",
    releaseYear: 2023,
    sensor: "Sony IMX989 (1-type)",
    sensorFamily: "1-Inch Sony",
    sensorSize: '1.0"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "agc-8.8",
    supportedPorts: ["agc-8.8", "agc-9.1", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX989_FX6P_v2",
    awbModel: "Hasselblad_1in",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Clean RAW10 dynamic range; shares 1-inch curves with Xiaomi 13/14 Ultra."
  },
  {
    id: "vivo-x100-pro",
    name: "Vivo X100 Pro",
    brand: "Vivo",
    codename: "PD2324",
    releaseYear: 2024,
    sensor: "Sony IMX989 (1-type)",
    sensorFamily: "1-Inch Sony",
    sensorSize: '1.0"',
    ispFamily: "Dimensity",
    soc: "Dimensity 9300",
    recommendedPort: "agc-9.1",
    supportedPorts: ["agc-9.1", "bsg-9.2", "bsg-8.9"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX989_X100P_v1",
    awbModel: "Zeiss_1in",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Keep Sabre sharpening restrained (0.50\u20130.65) on Dimensity 9300 ISP."
  },
  // ─── 2. Sony LYT-808 / LYT-818 ───
  {
    id: "oneplus-12",
    name: "OnePlus 12",
    brand: "OnePlus",
    codename: "waffle",
    releaseYear: 2024,
    sensor: "Sony LYT-808",
    sensorFamily: "LYT-808 / 818",
    sensorSize: '1/1.43"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "agc-9.1", "agc-9.2", "bsg-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "LYT808_OP12_v3",
    awbModel: "LYT808_D65_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Full Camera2 RAW access on all 3 rear lenses; 16-bit HDR+ pipeline stable."
  },
  {
    id: "oneplus-13",
    name: "OnePlus 13",
    brand: "OnePlus",
    codename: "dodge",
    releaseYear: 2025,
    sensor: "Sony LYT-808",
    sensorFamily: "LYT-808 / 818",
    sensorSize: '1/1.43"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Elite",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "LYT808_OP13_v1",
    awbModel: "LYT808_D65_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Shares LYT-808 primary response with OnePlus 12; slightly lower high-ISO chroma noise."
  },
  {
    id: "oppo-find-x7",
    name: "Oppo Find X7",
    brand: "Oppo",
    codename: "PHZ110",
    releaseYear: 2024,
    sensor: "Sony LYT-808",
    sensorFamily: "LYT-808 / 818",
    sensorSize: '1/1.43"',
    ispFamily: "Dimensity",
    soc: "Dimensity 9300",
    recommendedPort: "agc-9.1",
    supportedPorts: ["agc-9.1", "bsg-9.2", "bsg-8.9"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "LYT808_FindX7_v1",
    awbModel: "LYT808_WarmBase",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Same LYT-808 silicon as OnePlus 12; slightly softer luma denoise recommended."
  },
  {
    id: "realme-gt5-pro",
    name: "Realme GT 5 Pro",
    brand: "Realme",
    codename: "RMX3888",
    releaseYear: 2024,
    sensor: "Sony LYT-808",
    sensorFamily: "LYT-808 / 818",
    sensorSize: '1/1.43"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "agc-9.1", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "LYT808_GT5Pro_v2",
    awbModel: "LYT808_D65_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Near drop-in aesthetic compatibility with OnePlus 12 presets."
  },
  {
    id: "vivo-x200-pro",
    name: "Vivo X200 Pro",
    brand: "Vivo",
    codename: "PD2405",
    releaseYear: 2025,
    sensor: "Sony LYT-818",
    sensorFamily: "LYT-808 / 818",
    sensorSize: '1/1.28"',
    ispFamily: "Dimensity",
    soc: "Dimensity 9400",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "LYT818_X200P_v1",
    awbModel: "Zeiss_LYT818",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Stacked dual-conversion-gain Lytia sibling with exceptional night latitude."
  },
  // ─── 3. OmniVision OV50H / OVX9000 / OVH9000 ───
  {
    id: "xiaomi-15",
    name: "Xiaomi 15",
    brand: "Xiaomi",
    codename: "dada",
    releaseYear: 2025,
    sensor: "Light Fusion 900",
    sensorFamily: "OV50H / OVX9000",
    sensorSize: '1/1.31"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Elite",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "LF900_Xiaomi15_v1",
    awbModel: "LeicaAuthentic_Base",
    interfaceDevice: "Pixel 9 Pro",
    blackLevel: "64",
    notes: "Directly inherits Xiaomi 14 Light Fusion 900 response and Leica color curves."
  },
  {
    id: "xiaomi-14",
    name: "Xiaomi 14",
    brand: "Xiaomi",
    codename: "houji",
    releaseYear: 2024,
    sensor: "Light Fusion 900 (OVX9000)",
    sensorFamily: "OV50H / OVX9000",
    sensorSize: '1/1.31"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "agc-9.1",
    supportedPorts: ["agc-9.1", "agc-9.2", "lmc-8.4", "bsg-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "OVX9000_Xiaomi14_v2",
    awbModel: "LeicaAuthentic_Base",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Strong dual-conversion-gain highlights; ideal base for Leica muted warm profiles."
  },
  {
    id: "iqoo-12",
    name: "iQOO 12",
    brand: "iQOO",
    codename: "PD2307",
    releaseYear: 2024,
    sensor: "OmniVision OV50H",
    sensorFamily: "OV50H / OVX9000",
    sensorSize: '1/1.3"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "agc-9.1",
    supportedPorts: ["agc-9.1", "agc-9.2", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "OV50H_iQOO12_v2",
    awbModel: "OV50H_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Same OV50H silicon family as Xiaomi 14; slightly stronger chroma denoise recommended."
  },
  {
    id: "motorola-edge-50-ultra",
    name: "Motorola Edge 50 Ultra",
    brand: "Motorola",
    codename: "eqs",
    releaseYear: 2024,
    sensor: "OmniVision OV50H",
    sensorFamily: "OV50H / OVX9000",
    sensorSize: '1/1.3"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8s Gen 3",
    recommendedPort: "agc-9.1",
    supportedPorts: ["agc-9.1", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "OV50H_Edge50U_v1",
    awbModel: "OV50H_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Shares OV50H highlights with Xiaomi 14 and iQOO 12; neutral Pantone color base."
  },
  {
    id: "honor-magic-6-pro",
    name: "Honor Magic 6 Pro",
    brand: "Honor",
    codename: "BVL-AN16",
    releaseYear: 2024,
    sensor: "OmniVision OVH9000",
    sensorFamily: "OV50H / OVX9000",
    sensorSize: '1/1.3"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.1"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "OVH9000_HM6P_v1",
    awbModel: "OV50H_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Custom OVH9000 HDR sensor with variable f/1.4\u20132.0 aperture."
  },
  {
    id: "vivo-x100",
    name: "Vivo X100",
    brand: "Vivo",
    codename: "PD2309",
    releaseYear: 2024,
    sensor: "Sony IMX920",
    sensorFamily: "OV50H / OVX9000",
    sensorSize: '1/1.49"',
    ispFamily: "Dimensity",
    soc: "Dimensity 9300",
    recommendedPort: "agc-9.1",
    supportedPorts: ["agc-9.1", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX920_X100_v1",
    awbModel: "ZeissNatural_Base",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Grouped by high-DR tuning curve; Dimensity ISP prefers lower Sabre strength."
  },
  // ─── 4. Sony IMX890 (50MP, 1/1.56") ───
  {
    id: "nothing-phone-2",
    name: "Nothing Phone (2)",
    brand: "Nothing",
    codename: "pong",
    releaseYear: 2023,
    sensor: "Sony IMX890",
    sensorFamily: "IMX890",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8+ Gen 1",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "lmc-8.4-r17", "agc-9.1", "bsg-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX890_NP2_Clean",
    awbModel: "IMX890_WarmBias",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "Dual rear layout only \u2014 telephoto aux keys are stripped automatically on merge."
  },
  {
    id: "oneplus-12r",
    name: "OnePlus 12R",
    brand: "OnePlus",
    codename: "aston",
    releaseYear: 2024,
    sensor: "Sony IMX890",
    sensorFamily: "IMX890",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "agc-9.1", "agc-9.2", "bsg-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX890_OP12R_v2",
    awbModel: "IMX890_D65",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Macro ID omitted for stability; matches Nothing Phone (2) tuning curves."
  },
  {
    id: "oneplus-11",
    name: "OnePlus 11",
    brand: "OnePlus",
    codename: "salami",
    releaseYear: 2023,
    sensor: "Sony IMX890",
    sensorFamily: "IMX890",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "agc-9.1",
    supportedPorts: ["lmc-8.4", "agc-9.1", "agc-8.8", "bsg-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX890_OP11_v3",
    awbModel: "IMX890_D65",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Clean RAW10 on all 3 lenses; shares IMX890 main response with 12R and NP2."
  },
  {
    id: "realme-gt-6",
    name: "Realme GT 6",
    brand: "Realme",
    codename: "RMX3851",
    releaseYear: 2024,
    sensor: "Sony IMX890",
    sensorFamily: "IMX890",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8s Gen 3",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.1", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX890_GT6_v1",
    awbModel: "IMX890_D65",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Large community config pool shared directly with OnePlus 11/12R."
  },
  {
    id: "realme-12-pro-plus",
    name: "Realme 12 Pro+",
    brand: "Realme",
    codename: "RMX3840",
    releaseYear: 2024,
    sensor: "Sony IMX890",
    sensorFamily: "IMX890",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 7s Gen 2",
    recommendedPort: "bsg-8.9",
    supportedPorts: ["bsg-8.9", "bsg-9.2", "agc-8.8", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX890_R12PP_v1",
    awbModel: "IMX890_D65",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Strong periscope + IMX890 pairing; BSG 8.9/9.2 handles aux switching cleanly."
  },
  // ─── 5. Sony LYT-700 / IMX906 / IMX921 / IMX800 ───
  {
    id: "oneplus-13r",
    name: "OnePlus 13R",
    brand: "OnePlus",
    codename: "giulia",
    releaseYear: 2025,
    sensor: "Sony LYT-700",
    sensorFamily: "LYT-700 / IMX906",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "LYT700_OP13R_v1",
    awbModel: "LYT700_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: '1/1.56" Lytia successor to IMX890 with improved shadow color retention.'
  },
  {
    id: "motorola-edge-50-pro",
    name: "Motorola Edge 50 Pro",
    brand: "Motorola",
    codename: "macan",
    releaseYear: 2024,
    sensor: "Sony LYT-700C",
    sensorFamily: "LYT-700 / IMX906",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 7 Gen 3",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.1", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "LYT700C_Edge50P_v1",
    awbModel: "LYT700_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Wide f/1.4 lens benefits from slight highlight rolloff (0.93) in daylight."
  },
  {
    id: "galaxy-a55",
    name: "Galaxy A55",
    brand: "Samsung",
    codename: "a55x",
    releaseYear: 2024,
    sensor: "Sony IMX906",
    sensorFamily: "LYT-700 / IMX906",
    sensorSize: '1/1.56"',
    ispFamily: "Exynos",
    soc: "Exynos 1480",
    recommendedPort: "bsg-8.9",
    supportedPorts: ["bsg-8.9", "agc-8.4", "sgcam-8.4"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX906_A55_v1",
    awbModel: "Exynos_Natural",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "Exynos builds prefer BSG 8.9 or SGCam 8.4 for crash-free viewfinder."
  },
  {
    id: "iqoo-13",
    name: "iQOO 13",
    brand: "iQOO",
    codename: "PD2408",
    releaseYear: 2025,
    sensor: "Sony IMX921",
    sensorFamily: "LYT-700 / IMX906",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Elite",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX921_iQOO13_v1",
    awbModel: "IMX921_Neutral",
    interfaceDevice: "Pixel 9 Pro",
    blackLevel: "64",
    notes: 'Very clean VCS-tuned 1/1.56" sensor; shares tone curves with LYT-700/IMX906.'
  },
  {
    id: "xiaomi-13",
    name: "Xiaomi 13",
    brand: "Xiaomi",
    codename: "fuxi",
    releaseYear: 2023,
    sensor: "Sony IMX800",
    sensorFamily: "LYT-700 / IMX906",
    sensorSize: '1/1.49"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "agc-8.8", "agc-9.1", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX800_Xiaomi13_v2",
    awbModel: "LeicaAuthentic_Base",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Popular compact Leica flagship with mature LMC 8.4 & AGC community configs."
  },
  // ─── 6. Sony IMX766 / IMX789 (50MP/48MP, Classic GCam Workhorse) ───
  {
    id: "nothing-phone-1",
    name: "Nothing Phone (1)",
    brand: "Nothing",
    codename: "spacewar",
    releaseYear: 2022,
    sensor: "Sony IMX766",
    sensorFamily: "IMX766 / 789",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 778G+",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "lmc-8.3", "agc-8.4", "sgcam-8.4"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX766_NP1_v3",
    awbModel: "IMX766_Neutral",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "Huge library of proven community configs across LMC 8.4 and SGCam 8.4."
  },
  {
    id: "redmi-note-12-pro",
    name: "Redmi Note 12 Pro",
    brand: "Redmi",
    codename: "ruby",
    releaseYear: 2023,
    sensor: "Sony IMX766",
    sensorFamily: "IMX766 / 789",
    sensorSize: '1/1.56"',
    ispFamily: "Dimensity",
    soc: "Dimensity 1080",
    recommendedPort: "bsg-8.9",
    supportedPorts: ["bsg-8.9", "agc-8.4", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX766_RN12P_v2",
    awbModel: "IMX766_Neutral",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "Massive global install base; Dimensity builds run smoothest on BSG 8.9."
  },
  {
    id: "asus-zenfone-10",
    name: "Asus Zenfone 10",
    brand: "Asus",
    codename: "AI2302",
    releaseYear: 2023,
    sensor: "Sony IMX766",
    sensorFamily: "IMX766 / 789",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "agc-8.8",
    supportedPorts: ["agc-8.8", "agc-9.1", "lmc-8.4", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX766_ZF10_v2",
    awbModel: "IMX766_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Gimbal-stabilized IMX766 handles longer Night Sight shutters cleanly."
  },
  {
    id: "oneplus-10-pro",
    name: "OnePlus 10 Pro",
    brand: "OnePlus",
    codename: "negroni",
    releaseYear: 2022,
    sensor: "Sony IMX789",
    sensorFamily: "IMX766 / 789",
    sensorSize: '1/1.43"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 1",
    recommendedPort: "agc-8.4",
    supportedPorts: ["agc-8.4", "lmc-8.4", "lmc-8.3", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX789_OP10P_v3",
    awbModel: "Hasselblad_D65",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "Very mature custom XML scene; 48MP IMX789 responds well to muted Leica curves."
  },
  // ─── 7. Sony LYT-600 / IMX882 (50MP, 1/1.95") ───
  {
    id: "poco-f6",
    name: "POCO F6",
    brand: "POCO",
    codename: "peridot",
    releaseYear: 2024,
    sensor: "Sony IMX882 / LYT-600",
    sensorFamily: "LYT-600 / IMX882",
    sensorSize: '1/1.95"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8s Gen 3",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "agc-9.1", "bsg-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX882_PocoF6_v2",
    awbModel: "IMX882_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: 'Smaller 1/1.95" sensor benefits from higher HDR+ frame counts (14\u201320) at night.'
  },
  {
    id: "oneplus-nord-4",
    name: "OnePlus Nord 4",
    brand: "OnePlus",
    codename: "avalon",
    releaseYear: 2024,
    sensor: "Sony LYT-600",
    sensorFamily: "LYT-600 / IMX882",
    sensorSize: '1/1.95"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 7+ Gen 3",
    recommendedPort: "agc-9.1",
    supportedPorts: ["agc-9.1", "lmc-8.4", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "LYT600_Nord4_v1",
    awbModel: "IMX882_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Shares exact LYT-600 silicon with POCO F6 and Realme GT 6T."
  },
  {
    id: "redmi-note-14-pro",
    name: "Redmi Note 14 Pro",
    brand: "Redmi",
    codename: "malachite",
    releaseYear: 2025,
    sensor: "Sony LYT-600",
    sensorFamily: "LYT-600 / IMX882",
    sensorSize: '1/1.96"',
    ispFamily: "Dimensity",
    soc: "Dimensity 7300 Ultra",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "bsg-8.9", "agc-9.1"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "LYT600_RN14P_v1",
    awbModel: "IMX882_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: 'Wide f/1.5 optics help overcome 1/1.96" sensor size in dim interiors.'
  },
  {
    id: "realme-gt-6t",
    name: "Realme GT 6T",
    brand: "Realme",
    codename: "RMX3853",
    releaseYear: 2024,
    sensor: "Sony LYT-600",
    sensorFamily: "LYT-600 / IMX882",
    sensorSize: '1/1.95"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 7+ Gen 3",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "agc-9.1", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "LYT600_GT6T_v1",
    awbModel: "IMX882_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Nearly identical Camera2 stack to OnePlus Nord 4."
  },
  // ─── 8. Samsung ISOCELL HP2 (200MP, 1/1.3") ───
  {
    id: "galaxy-s25-ultra",
    name: "Galaxy S25 Ultra",
    brand: "Samsung",
    codename: "pa3q",
    releaseYear: 2025,
    sensor: "Samsung ISOCELL HP2",
    sensorFamily: "ISOCELL HP2",
    sensorSize: '1/1.3"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Elite",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "52", periscope: "54" },
    auxTopology: "quad-periscope",
    noiseModelKey: "HP2_S25U_v1",
    awbModel: "SamsungHP2_Neutral",
    interfaceDevice: "Pixel 9 Pro",
    blackLevel: "64",
    notes: "Shares exact HP2 sensor & Samsung aux IDs (52/54) with S24/S23 Ultra."
  },
  {
    id: "galaxy-s24-ultra",
    name: "Galaxy S24 Ultra",
    brand: "Samsung",
    codename: "e3q",
    releaseYear: 2024,
    sensor: "Samsung ISOCELL HP2",
    sensorFamily: "ISOCELL HP2",
    sensorSize: '1/1.3"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "52", periscope: "54" },
    auxTopology: "quad-periscope",
    noiseModelKey: "HP2_S24U_v3",
    awbModel: "SamsungHP2_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Uses Samsung aux lens IDs (52/54) \u2014 never overwrite these from non-Samsung XMLs."
  },
  {
    id: "galaxy-s23-ultra",
    name: "Galaxy S23 Ultra",
    brand: "Samsung",
    codename: "dm3q",
    releaseYear: 2023,
    sensor: "Samsung ISOCELL HP2",
    sensorFamily: "ISOCELL HP2",
    sensorSize: '1/1.3"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "agc-8.4",
    supportedPorts: ["agc-8.4", "agc-8.8", "agc-9.1", "lmc-8.4", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "52", periscope: "54" },
    auxTopology: "quad-periscope",
    noiseModelKey: "HP2_S23U_v4",
    awbModel: "SamsungHP2_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Arguably the richest Galaxy GCam community library (EGOIST / JavaSaBr / BigKaka)."
  },
  // ─── 9. Samsung ISOCELL HP3 (200MP, 1/1.4") ───
  {
    id: "redmi-note-13-pro",
    name: "Redmi Note 13 Pro",
    brand: "Redmi",
    codename: "garnet",
    releaseYear: 2024,
    sensor: "Samsung ISOCELL HP3",
    sensorFamily: "ISOCELL HP3",
    sensorSize: '1/1.4"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 7s Gen 2",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "agc-9.1", "bsg-9.2", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "HP3_RN13P_v2",
    awbModel: "SamsungHP3_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Popular 200MP binned sensor; keep Sabre gentle to avoid high-frequency ringing."
  },
  // ─── 10. Samsung ISOCELL GN1 / GNV / GNK (1/1.31" Pixel Flagships) ───
  {
    id: "pixel-9-pro",
    name: "Pixel 9 Pro",
    brand: "Google",
    codename: "caiman",
    releaseYear: 2024,
    sensor: "Samsung ISOCELL GNK",
    sensorFamily: "GN1 / GNV / GNK",
    sensorSize: '1/1.31"',
    ispFamily: "Tensor",
    soc: "Google Tensor G4",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "4" },
    auxTopology: "triple-tele",
    noiseModelKey: "GNK_Pixel9Pro_Stock",
    awbModel: "TensorG4_Natural",
    interfaceDevice: "Pixel 9 Pro",
    blackLevel: "64",
    notes: "Updated GNK pixel architecture with cleaner indoor skin tones."
  },
  {
    id: "pixel-8-pro",
    name: "Pixel 8 Pro",
    brand: "Google",
    codename: "husky",
    releaseYear: 2023,
    sensor: 'Samsung ISOCELL GNV (1/1.31")',
    sensorFamily: "GN1 / GNV / GNK",
    sensorSize: '1/1.31"',
    ispFamily: "Tensor",
    soc: "Google Tensor G3",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.1", "agc-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "4" },
    auxTopology: "triple-tele",
    noiseModelKey: "GNV_Pixel8Pro_Stock",
    awbModel: "TensorG3_Natural",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Native Google Camera pipeline; excels at lifted shadow portrait curves."
  },
  {
    id: "pixel-7",
    name: "Pixel 7",
    brand: "Google",
    codename: "panther",
    releaseYear: 2022,
    sensor: "Samsung ISOCELL GN1",
    sensorFamily: "GN1 / GNV / GNK",
    sensorSize: '1/1.31"',
    ispFamily: "Tensor",
    soc: "Google Tensor G2",
    recommendedPort: "agc-8.4",
    supportedPorts: ["agc-8.4", "agc-8.8", "bsg-8.9", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "GN1_Pixel7_Stock",
    awbModel: "TensorG2_Natural",
    interfaceDevice: "Pixel 7",
    blackLevel: "64",
    notes: 'Classic 1/1.31" GN1 lineage; pairs seamlessly with Pixel 8/9 look curves.'
  },
  // ─── 11. Samsung ISOCELL GN3 / GN5 / GN9 (1/1.56") ───
  {
    id: "galaxy-s24",
    name: "Galaxy S24",
    brand: "Samsung",
    codename: "e1q",
    releaseYear: 2024,
    sensor: "Samsung ISOCELL GN3",
    sensorFamily: "GN3 / GN5 / GN9",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "agc-9.1",
    supportedPorts: ["agc-9.1", "agc-9.2", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "52" },
    auxTopology: "triple-tele",
    noiseModelKey: "GN3_S24_v2",
    awbModel: "SamsungGN3_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Samsung aux tele ID is 52 \u2014 isolated strictly during look transplants."
  },
  {
    id: "galaxy-s23",
    name: "Galaxy S23",
    brand: "Samsung",
    codename: "dm1q",
    releaseYear: 2023,
    sensor: "Samsung ISOCELL GN5",
    sensorFamily: "GN3 / GN5 / GN9",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 2",
    recommendedPort: "agc-8.4",
    supportedPorts: ["agc-8.4", "agc-8.8", "lmc-8.4", "sgcam-8.5"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "52" },
    auxTopology: "triple-tele",
    noiseModelKey: "GN5_S23_v3",
    awbModel: "SamsungGN3_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Compact Samsung favorite with well-tested low-sharpening configs."
  },
  {
    id: "nothing-phone-2a",
    name: "Nothing Phone (2a)",
    brand: "Nothing",
    codename: "pacman",
    releaseYear: 2024,
    sensor: "Samsung ISOCELL GN9",
    sensorFamily: "GN3 / GN5 / GN9",
    sensorSize: '1/1.56"',
    ispFamily: "Dimensity",
    soc: "Dimensity 7200 Pro",
    recommendedPort: "bsg-8.9",
    supportedPorts: ["bsg-8.9", "bsg-9.2", "agc-9.1"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "GN9_NP2a_v1",
    awbModel: "Dimensity_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: 'Shares 1/1.56" Samsung GN tuning behavior; BSG 8.9/9.2 avoids Dimensity viewfinder drops.'
  },
  {
    id: "galaxy-a54",
    name: "Galaxy A54",
    brand: "Samsung",
    codename: "a54x",
    releaseYear: 2023,
    sensor: "Samsung ISOCELL GN5 / IMX768",
    sensorFamily: "GN3 / GN5 / GN9",
    sensorSize: '1/1.56"',
    ispFamily: "Exynos",
    soc: "Exynos 1380",
    recommendedPort: "bsg-8.9",
    supportedPorts: ["bsg-8.9", "sgcam-8.4"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "GN5_A54_v1",
    awbModel: "Exynos_Natural",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "Stick to BSG 8.9 or SGCam 8.4 for Exynos stability."
  },
  // ─── 12. OmniVision OV64B (64MP, 1/2.0" Value Flagship) ───
  {
    id: "poco-f5",
    name: "POCO F5",
    brand: "POCO",
    codename: "marble",
    releaseYear: 2023,
    sensor: "OmniVision OV64B",
    sensorFamily: "OV64B",
    sensorSize: '1/2.0"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 7+ Gen 2",
    recommendedPort: "lmc-8.4",
    supportedPorts: ["lmc-8.4", "lmc-8.4-r17", "agc-8.4", "sgcam-8.5", "bsg-8.9"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "OV64B_PocoF5_v3",
    awbModel: "OV64B_Neutral",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "One of the largest GCam communities; higher chroma denoise recommended indoors."
  },
  {
    id: "poco-x6-pro",
    name: "POCO X6 Pro",
    brand: "POCO",
    codename: "duchamp",
    releaseYear: 2024,
    sensor: "OmniVision OV64B",
    sensorFamily: "OV64B",
    sensorSize: '1/2.0"',
    ispFamily: "Dimensity",
    soc: "Dimensity 8300 Ultra",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "bsg-8.9", "agc-9.1"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "OV64B_X6Pro_v1",
    awbModel: "OV64B_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Same OV64B silicon as POCO F5; BSG 9.2 runs best on Dimensity 8300 Ultra."
  },
  // ─── 13. Sony IMX787 (64MP, 1/1.73" Pixel A-Series) ───
  {
    id: "pixel-8a",
    name: "Pixel 8a",
    brand: "Google",
    codename: "akita",
    releaseYear: 2024,
    sensor: "Sony IMX787",
    sensorFamily: "IMX787",
    sensorSize: '1/1.73"',
    ispFamily: "Tensor",
    soc: "Google Tensor G3",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.2"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX787_Pixel8a_Stock",
    awbModel: "TensorG3_Natural",
    interfaceDevice: "Pixel 8a",
    blackLevel: "64",
    notes: "Shares exact IMX787 optics with Pixel 7a on newer Tensor G3 pipeline."
  },
  {
    id: "pixel-7a",
    name: "Pixel 7a",
    brand: "Google",
    codename: "lynx",
    releaseYear: 2023,
    sensor: "Sony IMX787",
    sensorFamily: "IMX787",
    sensorSize: '1/1.73"',
    ispFamily: "Tensor",
    soc: "Google Tensor G2",
    recommendedPort: "agc-8.8",
    supportedPorts: ["agc-8.8", "bsg-8.9", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "IMX787_Pixel7a_Stock",
    awbModel: "TensorG2_Natural",
    interfaceDevice: "Pixel 7a",
    blackLevel: "64",
    notes: "Pools directly with Pixel 8a for identical IMX787 color & noise behavior."
  },
  // ─── 14. Sony IMX582 (48MP, 1/2.0" Alioth Classics) ───
  {
    id: "poco-f3",
    name: "POCO F3 / Mi 11X",
    brand: "POCO",
    codename: "alioth",
    releaseYear: 2021,
    sensor: "Sony IMX582 (48MP)",
    sensorFamily: "IMX582 / IMX586",
    sensorSize: '1/2.0"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 870",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "agc-8.8", "agc-8.4", "lmc-8.4", "bsg-9.2"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX582_Alioth_v4",
    awbModel: "IMX582_Alioth_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Massive Telegram GCam scene (Poco F3/K40/Mi 11X). Wide AGC 8.8\u20139.2 & LMC 8.4 lib community."
  },
  // ─── 15. Samsung ISOCELL GW1 (64MP, 1/1.72" MIATOLL) ───
  {
    id: "redmi-note-9-pro-max",
    name: "Redmi Note 9 Pro Max",
    brand: "Xiaomi",
    codename: "excalibur",
    releaseYear: 2020,
    sensor: "ISOCELL GW1 (64MP)",
    sensorFamily: "ISOCELL GW1 / GW3",
    sensorSize: '1/1.72"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 720G",
    recommendedPort: "agc-8.4",
    supportedPorts: ["agc-8.4", "lmc-8.4", "sgcam-8.4", "bsg-8.9"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "GW1_Miatoll_v3",
    awbModel: "GW1_Miatoll_Daylight",
    interfaceDevice: "Pixel 5",
    blackLevel: "64",
    notes: "MIATOLL unified family (Note 9S/9 Pro/9 Pro Max/Poco M2 Pro) with mature AGC 8.4 sky/daylight configs."
  },
  // ─── 16. Samsung ISOCELL HMX (108MP, 1/1.33") ───
  {
    id: "mi-note-10-pro",
    name: "Mi Note 10 Pro",
    brand: "Xiaomi",
    codename: "tucana",
    releaseYear: 2019,
    sensor: "ISOCELL HMX (108MP)",
    sensorFamily: "ISOCELL HMX / HM2",
    sensorSize: '1/1.33"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 730G",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "agc-8.8", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3", periscope: "4" },
    auxTopology: "quad-periscope",
    noiseModelKey: "HMX_Tucana_v2",
    awbModel: "HMX_Neutral",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "Five-lens camera array with 92mm eq. telephoto; benefits from restrained sharpening and AGC 9.2 RC14 libs."
  },
  // ─── 17. Recent Flagship & Midrange Additions (pooling into verified sensor families) ───
  {
    id: "xiaomi-15-ultra",
    name: "Xiaomi 15 Ultra",
    brand: "Xiaomi",
    codename: "xuanyuan",
    releaseYear: 2025,
    sensor: "Sony LYT-900 (1-type)",
    sensorFamily: "1-Inch Sony",
    sensorSize: '1.0"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Elite",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3", periscope: "4" },
    auxTopology: "quad-periscope",
    noiseModelKey: "LYT900_X15U_v1",
    awbModel: "LeicaAuthentic_1in",
    interfaceDevice: "Pixel 9 Pro",
    blackLevel: "64",
    notes: "Shares 1-inch LYT-900 primary optics with Xiaomi 14 Ultra; strong JavaSaBr & M24 AGC 9.2 community."
  },
  {
    id: "oppo-find-x8-pro",
    name: "Oppo Find X8 Pro",
    brand: "Oppo",
    codename: "PKC110",
    releaseYear: 2024,
    sensor: "Sony LYT-808",
    sensorFamily: "LYT-808 / 818",
    sensorSize: '1/1.43"',
    ispFamily: "Dimensity",
    soc: "Dimensity 9400",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "bsg-9.2", "agc-9.1"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3", periscope: "4" },
    auxTopology: "quad-periscope",
    noiseModelKey: "LYT808_FX8P_v1",
    awbModel: "Hasselblad_LYT808",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Pools directly with OnePlus 12/13 primary LYT-808 curves; keep sharpening moderate on Dimensity 9400."
  },
  {
    id: "vivo-x200-ultra",
    name: "Vivo X200 Ultra",
    brand: "Vivo",
    codename: "PD2454",
    releaseYear: 2025,
    sensor: "Sony LYT-818",
    sensorFamily: "LYT-808 / 818",
    sensorSize: '1/1.28"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Elite",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3", periscope: "4" },
    auxTopology: "quad-periscope",
    noiseModelKey: "LYT818_X200U_v1",
    awbModel: "Zeiss_LYT818",
    interfaceDevice: "Pixel 9 Pro",
    blackLevel: "64",
    notes: "35mm main LYT-818 optic with clean RAW dynamic range; pools with Vivo X200 Pro & OnePlus 12/13."
  },
  {
    id: "galaxy-s25",
    name: "Galaxy S25",
    brand: "Samsung",
    codename: "pa1q",
    releaseYear: 2025,
    sensor: "ISOCELL GN3 (50MP)",
    sensorFamily: "GN3 / GN5 / GN9",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Elite",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-8.4", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "GN3_S25_v1",
    awbModel: "Samsung_GN3",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Exact GN3 sensor lineage from S23/S24; use ruler/scan3d package variant for full aux lens access."
  },
  {
    id: "pixel-9",
    name: "Pixel 9",
    brand: "Google",
    codename: "tokay",
    releaseYear: 2024,
    sensor: "ISOCELL GNV (50MP)",
    sensorFamily: "GN1 / GNV / GNK",
    sensorSize: '1/1.31"',
    ispFamily: "Tensor",
    soc: "Google Tensor G4",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.2"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "GNV_Pixel9_Stock",
    awbModel: "TensorG4_Natural",
    interfaceDevice: "Pixel 9",
    blackLevel: "64",
    notes: 'Pools directly with Pixel 8 Pro / 9 Pro on main 1/1.31" GNV silicon; pairs well with BSG 9.2.'
  },
  {
    id: "pixel-9a",
    name: "Pixel 9a",
    brand: "Google",
    codename: "tegu",
    releaseYear: 2025,
    sensor: "Sony GN8 / 48MP",
    sensorFamily: "IMX787",
    sensorSize: '1/2.0"',
    ispFamily: "Tensor",
    soc: "Google Tensor G4",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.2"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "Pixel9a_Stock",
    awbModel: "TensorG4_Natural",
    interfaceDevice: "Pixel 9a",
    blackLevel: "64",
    notes: "Pools with Pixel A-series (7a/8a) for natural skin tone and Tensor G4 HDR+ tuning."
  },
  {
    id: "nothing-phone-3a",
    name: "Nothing Phone (3a)",
    brand: "Nothing",
    codename: "asteroids",
    releaseYear: 2025,
    sensor: "ISOCELL GN9 / 50MP",
    sensorFamily: "GN3 / GN5 / GN9",
    sensorSize: '1/1.57"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 7s Gen 3",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "GN9_NP3a_v1",
    awbModel: "Nothing_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Pools directly with Nothing Phone (2a) and Galaxy S23/S24 GN-series configs."
  },
  {
    id: "poco-f7",
    name: "POCO F7",
    brand: "POCO",
    codename: "onyx",
    releaseYear: 2025,
    sensor: "Sony LYT-600 / IMX882",
    sensorFamily: "LYT-600 / IMX882",
    sensorSize: '1/1.95"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8s Gen 4",
    recommendedPort: "agc-8.8",
    supportedPorts: ["agc-8.8", "agc-9.2", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "LYT600_PocoF7_v1",
    awbModel: "LYT600_Neutral",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Global POCO F7 / Redmi Turbo 4 Pro (25053PC47G / 25053RT47C) on f/1.5 LYT-600 optics."
  },
  {
    id: "poco-f7-pro",
    name: "POCO F7 Pro",
    brand: "POCO",
    codename: "zorn",
    releaseYear: 2025,
    sensor: "Light Fusion 800 (OV50E)",
    sensorFamily: "OV50H / OVX9000",
    sensorSize: '1/1.55"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 3",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "agc-9.1", "bsg-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "OV50E_F7Pro_v1",
    awbModel: "OV50H_Balanced",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "OmniVision dual-gain architecture pools cleanly with Xiaomi 14/15 and Honor OV50H looks."
  },
  {
    id: "xiaomi-14t-pro",
    name: "Xiaomi 14T Pro",
    brand: "Xiaomi",
    codename: "rothko",
    releaseYear: 2024,
    sensor: "Light Fusion 900 (OVX9000)",
    sensorFamily: "OV50H / OVX9000",
    sensorSize: '1/1.31"',
    ispFamily: "Dimensity",
    soc: "Dimensity 9300+",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.2", "agc-9.1"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "OVX9000_14TP_v1",
    awbModel: "Leica_OV50H",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Exact Light Fusion 900 sensor shared with Xiaomi 14/15; prefer BSG 9.2 or AGC 9.2 on Dimensity 9300+."
  },
  {
    id: "poco-x7-pro",
    name: "POCO X7 Pro",
    brand: "POCO",
    codename: "rodin",
    releaseYear: 2025,
    sensor: "Sony LYT-600 / IMX882",
    sensorFamily: "LYT-600 / IMX882",
    sensorSize: '1/1.95"',
    ispFamily: "Dimensity",
    soc: "Dimensity 8400 Ultra",
    recommendedPort: "agc-9.2",
    supportedPorts: ["agc-9.2", "bsg-9.2", "agc-8.8"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "LYT600_X7Pro_v1",
    awbModel: "LYT600_Dimensity",
    interfaceDevice: "Pixel 8 Pro",
    blackLevel: "64",
    notes: "Global POCO X7 Pro (2412DPC0AG) on f/1.5 LYT-600 optics; pools cleanly with POCO F7 and F6."
  },
  {
    id: "xiaomi-12",
    name: "Xiaomi 12",
    brand: "Xiaomi",
    codename: "cupid",
    releaseYear: 2022,
    sensor: "Sony IMX766",
    sensorFamily: "IMX766 / 789",
    sensorSize: '1/1.56"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 8 Gen 1",
    recommendedPort: "agc-8.8",
    supportedPorts: ["agc-8.8", "agc-8.4", "agc-9.2", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "3" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX766_Cupid_v2",
    awbModel: "IMX766_Neutral",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Compact Xiaomi 12 (2201123G) on classic Sony IMX766 optics; broad AGC 8.4/8.8 and LMC 8.4 library."
  },
  {
    id: "galaxy-s20-fe",
    name: "Galaxy S20 FE 5G",
    brand: "Samsung",
    codename: "r8q",
    releaseYear: 2020,
    sensor: "Samsung S5K2LD / IMX555",
    sensorFamily: "GN3 / GN5 / GN9",
    sensorSize: '1/1.76"',
    ispFamily: "Snapdragon",
    soc: "Snapdragon 865",
    recommendedPort: "agc-8.4",
    supportedPorts: ["agc-8.4", "agc-8.8", "lmc-8.4", "bsg-8.9"],
    auxIds: { main: "0", ultrawide: "2", telephoto: "52" },
    auxTopology: "triple-tele",
    noiseModelKey: "IMX555_S20FE_v3",
    awbModel: "Samsung_Neutral",
    interfaceDevice: "Pixel 6 Pro",
    blackLevel: "64",
    notes: "Community favorite Snapdragon 865 (SM-G781B); strong Kodak & EGOIST AGC 8.4 support."
  },
  {
    id: "redmi-note-13-pro-plus",
    name: "Redmi Note 13 Pro+",
    brand: "Xiaomi",
    codename: "zircon",
    releaseYear: 2024,
    sensor: "ISOCELL HP3 (200MP)",
    sensorFamily: "ISOCELL HP3",
    sensorSize: '1/1.4"',
    ispFamily: "Dimensity",
    soc: "Dimensity 7200 Ultra",
    recommendedPort: "bsg-9.2",
    supportedPorts: ["bsg-9.2", "agc-9.1", "lmc-8.4"],
    auxIds: { main: "0", ultrawide: "2" },
    auxTopology: "dual",
    noiseModelKey: "HP3_RN13PP_v1",
    awbModel: "HP3_Natural",
    interfaceDevice: "Pixel 7 Pro",
    blackLevel: "64",
    notes: "Exact 200MP ISOCELL HP3 silicon shared with Redmi Note 13 Pro; keep sharpening restrained."
  }
];
var DEVICE_MAP = new Map(
  DEVICE_CATALOG.map((d) => [d.id, d])
);

// server/domain/gcamParser.ts
import { XMLParser, XMLValidator } from "fast-xml-parser";
var HARDWARE_PATTERNS = [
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
  /pref_hdr_model/i
];
var UNSAFE_PATTERNS = [
  /force_?crash/i,
  /vendor_?tag_?override/i,
  /deprecated/i,
  /sdk_?unsafe/i,
  /debug_?abort/i
];
var LOOK_CANONICAL_RULES = [
  {
    canonical: "sharpness",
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
      /lib_sharp/i
    ]
  },
  {
    canonical: "saturation",
    patterns: [
      /^pref_satCCT_key$/i,
      /^pref_satCCT_G_key$/i,
      /^pref_satCCT_G_1$/i,
      /lib_pref_satcct_g_key/i,
      /lib_pref_satcct_c_key/i,
      /lib_saturation_key/i,
      /saturation/i,
      /tun_col_sat_par_1/i,
      /global_sat/i
    ]
  },
  {
    canonical: "contrast",
    patterns: [
      /lib_contrast_black_key/i,
      /lib_contrast_2_key/i,
      /contrast/i,
      /lib_contrast_black/i,
      /libpatch_contrast/i,
      /tun_col_sat_par_2/i
    ]
  },
  {
    canonical: "lumaDenoise",
    patterns: [/lib_luma_a_key/i, /lib_luma_b_key/i, /lib_luma_dm_sabre_l3/i, /lib_luma_denoise_new_a/i, /lib_luma/i, /luma_?denoise/i, /spatial_?denoise/i]
  },
  {
    canonical: "chromaDenoise",
    patterns: [/lib_chroma_a_key/i, /lib_chroma_b_key/i, /lib_chroma/i, /chroma_?denoise/i]
  },
  {
    canonical: "shadows",
    patterns: [/shadow/i, /black_lift/i, /lib_lighting/i]
  },
  {
    canonical: "highlights",
    patterns: [/highlight/i, /hl_comp/i]
  },
  {
    canonical: "warmth",
    patterns: [/lib_pref_cct_wb_offset/i, /awb_?warmth/i, /warm_?bias/i, /cct_?warm/i, /gawb_user_/i, /^cg3$/i, /^cf2$/i]
  },
  {
    canonical: "greenGain",
    patterns: [/green_?sat/i, /^cf1$/i]
  },
  {
    canonical: "clarity",
    patterns: [/clarity/i, /micro_?contrast/i, /sharp_distrib_rad/i]
  },
  {
    canonical: "grain",
    patterns: [/grain/i, /analog_?noise/i]
  },
  {
    canonical: "hdrFrames",
    patterns: [/hdr_?frames/i, /pref_hdr_plus_frames/i, /frame_?count/i]
  },
  {
    canonical: "lutFilename",
    patterns: [/lut_?filename/i, /lut_?path/i]
  },
  {
    canonical: "lutEnable",
    patterns: [/lut_?enable/i, /pref_lut_enable/i]
  },
  {
    canonical: "sabre",
    patterns: [/sabre_?[12]/i]
  },
  {
    canonical: "curve",
    patterns: [/tone_?curve/i, /gamma_?curve/i]
  }
];
function classifyKey(key) {
  if (UNSAFE_PATTERNS.some((p) => p.test(key))) {
    return { bucket: "unsafe" };
  }
  if (HARDWARE_PATTERNS.some((p) => p.test(key))) {
    return { bucket: "hardware" };
  }
  for (const rule of LOOK_CANONICAL_RULES) {
    if (rule.patterns.some((p) => p.test(key))) {
      return { bucket: "look", canonical: rule.canonical };
    }
  }
  if (/^(lib_|libpatch|tun_|sabre|gawb_|pref_satCCT|cf[1-6]|cg3|pref_lut|lut_)/i.test(key)) {
    return { bucket: "look" };
  }
  if (/^pref_/i.test(key)) {
    return { bucket: "hardware" };
  }
  return { bucket: "look" };
}
function normalizeGcamNumber(raw) {
  const trimmed = raw.replace(/\s*\([^)]*\)\s*$/g, "").trim();
  if (!trimmed || trimmed === "-1" || trimmed === "0" || // In LMC/SGCam XMLs, integer "0" usually means default/disabled
  /^off$/i.test(trimmed) || /^off\s*\(as in library\)$/i.test(raw.trim()) || /^default$/i.test(trimmed) || /^[0-9A-Fa-f]{8}$/.test(trimmed)) {
    return null;
  }
  if (/^(true|false)$/i.test(trimmed)) {
    return /^true$/i.test(trimmed) ? 1 : 0;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  if (Number.isInteger(num) && num >= 200 && num <= 4e3) {
    return num / 1e3;
  }
  return num;
}
function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v.toFixed(3))));
}
function parseExplicitToneCurve(raw) {
  if (!raw) return null;
  const pairs = raw.split(/[,;\s]+/).map((token) => token.trim()).filter(Boolean).map((token) => {
    const [xs, ys] = token.split(":");
    if (xs === void 0 || ys === void 0 || xs === "" || ys === "") return null;
    const x = Number(xs);
    const y = Number(ys);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x: clamp01(x), y: clamp01(y) };
  }).filter((p) => p !== null).sort((a, b) => a.x - b.x);
  return pairs.length >= 2 ? pairs : null;
}
function deriveCurveFromParams(params) {
  const shadows = params.get("shadows") ?? 1;
  const contrast = params.get("contrast") ?? 1;
  const highlights = params.get("highlights") ?? 1;
  const lift = (shadows - 1) * 0.14;
  const punch = (contrast - 1) * 0.12;
  const roll = (1 - highlights) * 0.35;
  return [
    { x: 0, y: clamp01(0.012 + Math.max(-0.01, lift * 0.45)) },
    { x: 0.18, y: clamp01(0.165 + lift - punch * 0.45) },
    { x: 0.5, y: clamp01(0.5 + lift * 0.25) },
    { x: 0.8, y: clamp01(0.81 + punch * 0.35 - roll * 0.45) },
    { x: 1, y: clamp01(0.975 - roll * 0.35) }
  ];
}
function classifyStyleCluster(v) {
  if (v.isMonochrome >= 0.8 || v.saturation <= 0.12) return "Monochrome Silver";
  if (v.lumaDenoise >= 0.56 && v.chromaDenoise >= 0.66 && v.highlightRolloff >= 0.58) {
    return "Clean Night";
  }
  if (v.shadowLift >= 0.58 && v.sharpness <= 0.38 && v.warmth >= 0.56) {
    return "Soft Portrait";
  }
  if (v.warmth >= 0.58 && v.highlightRolloff >= 0.58 && v.saturation <= 0.62) {
    return "Film Warm";
  }
  if (v.saturation <= 0.54 && v.sharpness <= 0.46 && v.contrast <= 0.56) {
    return "Earth Muted";
  }
  if (v.contrast >= 0.6 && v.shadowLift <= 0.44) {
    return "High-Contrast Street";
  }
  return "Natural Minimal";
}
function extractEntries(node, out, depth = 0) {
  if (!node || typeof node !== "object" || depth > 5) return;
  const obj = node;
  for (const tag of ["string", "int", "float", "long", "boolean"]) {
    const raw = obj[tag];
    if (!raw) continue;
    const list = Array.isArray(raw) ? raw : [raw];
    for (const item of list) {
      if (item && typeof item === "object") {
        const entry = item;
        const key = String(entry["@_name"] ?? "").trim();
        if (!key) continue;
        const attrVal = entry["@_value"];
        const textVal = entry["#text"];
        const value = attrVal !== void 0 ? String(attrVal) : textVal !== void 0 ? String(textVal) : "";
        out.push({ key, value });
      }
    }
  }
  if (obj["map"]) {
    const maps = Array.isArray(obj["map"]) ? obj["map"] : [obj["map"]];
    for (const m of maps) {
      extractEntries(m, out, depth + 1);
    }
  }
}
function decodeXmlEntities(value) {
  return value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
}
function detectPort(filename, rootTag, entries) {
  const fn = filename.toLowerCase();
  const kv = /* @__PURE__ */ new Map();
  for (const e of entries) {
    if (/^(info_version_key|pref_gcam_version_key|info_gcam_version_key|pref_upgrade_version|pref_last_installed_version_code)$/i.test(e.key)) {
      kv.set(e.key.toLowerCase(), e.value.trim());
    }
  }
  const infoVer = (kv.get("info_version_key") ?? "").toLowerCase();
  const gcamVer = (kv.get("pref_gcam_version_key") || kv.get("info_gcam_version_key") || "").toLowerCase();
  const upgradeVer = kv.get("pref_upgrade_version") ?? "";
  const versionCode = kv.get("pref_last_installed_version_code") ?? "";
  const keyJoined = entries.map((e) => e.key).join(" ").toLowerCase();
  const isAgc = fn.endsWith(".agc") || rootTag === "set" || /lut_filename|tun_col_sat_par|sabre_1|sharp_gain_micro|lib_profile_title_key/.test(keyJoined);
  if (isAgc) {
    if (infoVer.includes("agc9.2") || infoVer.includes("agc9.6") || gcamVer.startsWith("9.2") || gcamVer.startsWith("9.6") || versionCode === "67152686" || versionCode === "68013614" || fn.includes("agc9.2") || fn.includes("agcv9.2") || fn.includes("agc92")) {
      return "agc-9.2";
    }
    if (upgradeVer === "23" || versionCode === "64764891" || gcamVer.startsWith("8.4") || fn.includes("agc8.4") || fn.includes("agc84")) {
      return "agc-8.4";
    }
    if (upgradeVer === "24" || gcamVer.startsWith("8.8") || fn.includes("agc8.8") || fn.includes("agc88")) {
      return "agc-8.8";
    }
    return "agc-9.1";
  }
  if (fn.includes("sgcam") || fn.includes("shamim") || /raisrzftuning|sharpshastamotion/.test(keyJoined)) {
    return "sgcam-8.5";
  }
  if (fn.includes("bsg") || fn.includes("mgc") || /pref_lib_saturation_key|pref_blacklevel_key/.test(keyJoined)) {
    return "bsg-9.2";
  }
  return "lmc-8.4";
}
function parseGcamConfig(content, filename = "config.xml") {
  if (!content || !content.trim()) {
    throw new Error("Config file is empty.");
  }
  if (content.length > 5 * 1024 * 1024) {
    throw new Error("Config file exceeds 5 MB limit.");
  }
  if (/<!\s*(ENTITY|DOCTYPE)/i.test(content)) {
    throw new Error("XML entity or DOCTYPE declarations are rejected for security.");
  }
  if (/<(?:\w+:)?script\b|xmlns(?::\w+)?=["']http:\/\/www\.w3\.org\/1999\/xhtml["']/i.test(content)) {
    throw new Error("Embedded HTML/XHTML script content is rejected for security.");
  }
  const validation = XMLValidator.validate(content);
  if (validation !== true) {
    throw new Error(`Malformed XML/AGC config: ${validation.err.msg}`);
  }
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    parseTagValue: false,
    processEntities: false,
    allowBooleanAttributes: true,
    trimValues: true
  });
  const parsed = parser.parse(content);
  const rootTag = parsed["map"] ? "map" : parsed["set"] ? "set" : "unknown";
  if (rootTag === "unknown") {
    throw new Error("Unsupported config root element. Expected <map> (LMC/BSG/SGCam) or <set> (AGC).");
  }
  const entries = [];
  extractEntries(parsed[rootTag], entries);
  const lookKeys = {};
  const hardwareKeys = {};
  const unsafeKeys = [];
  const classified = [];
  const canonicalNumbers = /* @__PURE__ */ new Map();
  const deviceHints = [];
  const warnings = [];
  const profileSet = /* @__PURE__ */ new Set();
  let rawCurve;
  let lutReference = null;
  const isPrimaryKey = (k, canonical) => {
    if (canonical === "saturation") {
      return /^(pref_satCCT_key|lib_saturation_key(_p[0-9]+_0)?|pref_lib_saturation_key|lib_tun_col_sat_par_1_key(_p[0-9]+_0)?|lib_pref_satcct_g_key(_p[0-9]+_0)?|pref_satCCT_G_1)$/i.test(k);
    }
    if (canonical === "sharpness") {
      return /^(lib_sharpness_key|lib_sharpness_a_key(_p[0-9]+_0)?|sharp_gain_micro|lib_sharp_gain_key|lib_sabre_sharp_2_key|lib_sabre_sharp_tuning_l1_key(_p[0-9]+_0)?)$/i.test(k);
    }
    if (canonical === "contrast") {
      return /^(lib_contrast_key|lib_contrast_black_key(_p[0-9]+_0)?|lib_contrast_2_key(_p[0-9]+_0)?|tun_col_sat_par_2|lib_tun_col_sat_par_2_key(_p[0-9]+_0)?)$/i.test(k);
    }
    if (canonical === "lumaDenoise") {
      return /^(lib_luma_a_key(_p[0-9]+_0)?|lib_luma_b_key(_p[0-9]+_0)?|lib_luma_denoise_new_a_key(_p[0-9]+_0)?)$/i.test(k);
    }
    if (canonical === "chromaDenoise") {
      return /^(lib_chroma_a_key(_p[0-9]+_0)?|lib_chroma_b_key(_p[0-9]+_0)?)$/i.test(k);
    }
    if (canonical === "warmth") {
      return /^(lib_pref_cct_wb_offset_key(_p[0-9]+_0)?|awb_warmth_key)$/i.test(k);
    }
    return false;
  };
  const primarySet = /* @__PURE__ */ new Set();
  const sharpMicroValues = [];
  for (const { key, value } of entries) {
    if (/^lib_profile_title_key/i.test(key) && value.trim()) {
      const cleaned = decodeXmlEntities(value);
      if (cleaned && cleaned !== "Off" && profileSet.size < 12) profileSet.add(cleaned);
    }
    if (/lib_sharp_gain_micro_key/i.test(key)) {
      const micro = normalizeGcamNumber(value);
      if (micro !== null && micro > 0 && micro <= 40) sharpMicroValues.push(micro);
    }
    const { bucket, canonical } = classifyKey(key);
    const normalizedNumeric = normalizeGcamNumber(value);
    classified.push({ key, rawValue: value, normalizedNumeric, bucket, canonical });
    if (bucket === "unsafe") {
      unsafeKeys.push(key);
      continue;
    }
    if (bucket === "hardware") {
      hardwareKeys[key] = value;
      if (/device_model|sensor_key/i.test(key) && value.trim()) {
        deviceHints.push(value.trim());
      }
      continue;
    }
    lookKeys[key] = value;
    if (canonical === "curve") rawCurve = value;
    if (canonical === "lutFilename" && value.trim()) lutReference = value.trim();
    if (canonical && normalizedNumeric !== null) {
      const isPrimary = isPrimaryKey(key, canonical);
      if (canonical === "sharpness" && /sharp_gain_micro/i.test(key) && normalizedNumeric > 4) continue;
      const validRange = canonical === "saturation" || canonical === "sharpness" || canonical === "contrast" ? normalizedNumeric >= 0 && normalizedNumeric <= 4 : canonical === "lumaDenoise" || canonical === "chromaDenoise" ? normalizedNumeric >= 0 && normalizedNumeric <= 4 : true;
      if (validRange && (isPrimary || !canonicalNumbers.has(canonical) && !primarySet.has(canonical))) {
        canonicalNumbers.set(canonical, normalizedNumeric);
        if (isPrimary) primarySet.add(canonical);
      }
    }
  }
  if (!canonicalNumbers.has("sharpness") && sharpMicroValues.length > 0) {
    const avgMicro = sharpMicroValues.reduce((a, b) => a + b, 0) / sharpMicroValues.length;
    canonicalNumbers.set("sharpness", Number((avgMicro / 10).toFixed(3)));
  }
  if (unsafeKeys.length > 0) {
    warnings.push(
      `Quarantined ${unsafeKeys.length} unsafe/deprecated key(s) that could force-close GCam.`
    );
  }
  if (Object.keys(hardwareKeys).length > 0) {
    warnings.push(
      `Detected ${Object.keys(hardwareKeys).length} hardware/Camera2 keys \u2014 isolated during look transplant.`
    );
  }
  if (lutReference) {
    warnings.push(`References external .cube LUT "${lutReference}" (place in AGC /luts/ folder).`);
  }
  const rawSat = canonicalNumbers.get("saturation") ?? 1;
  const rawSharp = canonicalNumbers.get("sharpness") ?? 1;
  const rawContrast = canonicalNumbers.get("contrast") ?? 1;
  const rawShadows = canonicalNumbers.get("shadows") ?? 1;
  const rawHighlights = canonicalNumbers.get("highlights") ?? 1;
  const rawWarmth = canonicalNumbers.get("warmth") ?? 1;
  const rawLuma = canonicalNumbers.get("lumaDenoise") ?? 1;
  const rawChroma = canonicalNumbers.get("chromaDenoise") ?? 1;
  const rawGrain = canonicalNumbers.get("grain") ?? 0;
  const hdrFramesRaw = canonicalNumbers.get("hdrFrames") ?? 9;
  const explicitCurve = parseExplicitToneCurve(rawCurve);
  const hasExplicitCurve = explicitCurve !== null;
  const curve = explicitCurve ?? deriveCurveFromParams(canonicalNumbers);
  if (!hasExplicitCurve) {
    warnings.push(
      "No explicit tone_curve key found \u2014 preview curve is estimated from libpatcher contrast/shadow keys."
    );
  }
  const isMono = rawSat <= 0.05 && primarySet.has("saturation") ? 1 : 0;
  const lookVector = {
    sharpness: clamp01(rawSharp / 1.6),
    saturation: clamp01(rawSat / 1.6),
    contrast: clamp01(0.5 + (rawContrast - 1) * 0.9),
    shadowLift: clamp01(0.5 + (rawShadows - 1) * 1.4),
    highlightRolloff: clamp01(0.5 + (1 - rawHighlights) * 3),
    warmth: clamp01(0.5 + (rawWarmth - 1) * 2.8),
    lumaDenoise: clamp01(rawLuma / 1.8),
    chromaDenoise: clamp01(rawChroma / 1.8),
    grain: clamp01(rawGrain / 0.5),
    isMonochrome: isMono
  };
  const detectedPort = detectPort(filename, rootTag, entries);
  return {
    detectedPort,
    extension: detectedPort.startsWith("agc") ? ".agc" : ".xml",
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
    hdrFrames: Math.round(Math.max(1, Math.min(45, hdrFramesRaw > 100 ? hdrFramesRaw / 1e3 : hdrFramesRaw))),
    deviceHints: Array.from(new Set(deviceHints)),
    warnings
  };
}

// server/domain/pooling.ts
var VECTOR_KEYS = [
  "sharpness",
  "saturation",
  "contrast",
  "shadowLift",
  "highlightRolloff",
  "warmth",
  "lumaDenoise",
  "chromaDenoise",
  "grain",
  "isMonochrome"
];
var VECTOR_WEIGHTS = {
  sharpness: 1,
  saturation: 1.6,
  contrast: 1.2,
  shadowLift: 1.3,
  highlightRolloff: 1,
  warmth: 1.4,
  lumaDenoise: 0.9,
  chromaDenoise: 0.9,
  grain: 0.8,
  isMonochrome: 2.2
};
function computeLookSimilarity(a, b) {
  let weightedSq = 0;
  let totalWeight = 0;
  for (const k of VECTOR_KEYS) {
    const w = VECTOR_WEIGHTS[k];
    const diff = (a[k] ?? 0.5) - (b[k] ?? 0.5);
    weightedSq += w * diff * diff;
    totalWeight += w;
  }
  const dist = Math.sqrt(weightedSq / totalWeight);
  return Number(Math.max(0, Math.min(1, 1 - dist * 1.45)).toFixed(3));
}
function poolCompatibleDevices(target, allDevices) {
  const matches = [];
  for (const candidate of allDevices) {
    if (candidate.id === target.id) continue;
    let score = 35;
    const reasons = [];
    const sameSensor = candidate.sensorFamily === target.sensorFamily;
    const sameIsp = candidate.ispFamily === target.ispFamily;
    const sameAux = candidate.auxTopology === target.auxTopology;
    const sharedPorts = candidate.supportedPorts.filter(
      (p) => target.supportedPorts.includes(p)
    );
    if (sameSensor) {
      score += 42;
      reasons.push(`Shares ${target.sensorFamily} sensor family`);
    }
    if (sameIsp) {
      score += 12;
      reasons.push(`Same ${target.ispFamily} ISP pipeline`);
    }
    if (sameAux) {
      score += 8;
      reasons.push(`Identical ${target.auxTopology} rear lens layout`);
    }
    if (sharedPorts.length > 0) {
      score += Math.min(8, sharedPorts.length * 2);
      reasons.push(`${sharedPorts.length} shared GCam port(s)`);
    }
    const matchTier = sameSensor ? "exact-sensor" : sameIsp ? "isp-sibling" : "safe-transplant";
    matches.push({
      device: candidate,
      compatibilityScore: Math.min(99, score),
      reasons,
      matchTier
    });
  }
  return matches.sort((a, b) => b.compatibilityScore - a.compatibilityScore);
}

// server/domain/ports.ts
var GCAM_PORTS = [
  {
    id: "lmc-8.4",
    name: "LMC 8.4 R18",
    developer: "Hasli",
    version: "8.4.300 R18",
    extension: ".xml",
    rootTag: "map",
    valueFormat: "text",
    supportsLut: false,
    xmlFolderTemplate: "/Internal Storage/LMC8.4/",
    importHint: "Double-tap the dark space beside the shutter button, choose the XML, and tap Import.",
    minAndroid: "Android 11+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-hasli/f/dl14/"
  },
  {
    id: "lmc-8.4-r17",
    name: "LMC 8.4 R17",
    developer: "Hasli",
    version: "8.4.300 R17",
    extension: ".xml",
    rootTag: "map",
    valueFormat: "text",
    supportsLut: false,
    xmlFolderTemplate: "/Internal Storage/LMC8.4/",
    importHint: "Place XML in /LMC8.4/, double-tap beside the shutter, and restore.",
    minAndroid: "Android 11+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-hasli/f/dl13/"
  },
  {
    id: "lmc-8.3",
    name: "LMC 8.3 R4FE",
    developer: "Hasli",
    version: "8.3.252 R4FE",
    extension: ".xml",
    rootTag: "map",
    valueFormat: "text",
    supportsLut: false,
    xmlFolderTemplate: "/Internal Storage/LMC8.3/",
    importHint: "Place XML in /LMC8.3/ (widely used for older Snapdragon 7xx/8xx devices).",
    minAndroid: "Android 10+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-hasli/f/dl21/"
  },
  {
    id: "agc-9.2",
    name: "AGC 9.2 V14",
    developer: "BigKaka",
    version: "9.2.14 V14.0",
    extension: ".agc",
    rootTag: "set",
    valueFormat: "attr",
    supportsLut: true,
    xmlFolderTemplate: "/Internal Storage/Download/AGC.9.2/configs/",
    importHint: "Place optional .cube LUTs in /Download/AGC.9.2/luts/ then load the .agc config.",
    minAndroid: "Android 13+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-BigKaka/f/dl80/"
  },
  {
    id: "agc-9.1",
    name: "AGC 9.1 V15",
    developer: "BigKaka",
    version: "9.1.24 V15",
    extension: ".agc",
    rootTag: "set",
    valueFormat: "attr",
    supportsLut: true,
    xmlFolderTemplate: "/Internal Storage/Download/AGC.9.1/configs/",
    importHint: "Open AGC Settings \u2192 Configs \u2192 Load Configs and select the .agc file.",
    minAndroid: "Android 12+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-BigKaka/f/dl62/"
  },
  {
    id: "agc-8.8",
    name: "AGC 8.8 V12",
    developer: "BigKaka",
    version: "8.8.224 V12.0",
    extension: ".agc",
    rootTag: "set",
    valueFormat: "attr",
    supportsLut: true,
    xmlFolderTemplate: "/Internal Storage/Download/AGC.8.8/configs/",
    importHint: "Load from AGC 8.8 Configs menu; LUT profiles stored in /Download/AGC.8.8/luts/.",
    minAndroid: "Android 11+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-BigKaka/f/dl96/"
  },
  {
    id: "agc-8.4",
    name: "AGC 8.4 V15.1",
    developer: "BigKaka",
    version: "8.4.300 V15.1",
    extension: ".agc",
    rootTag: "set",
    valueFormat: "attr",
    supportsLut: true,
    xmlFolderTemplate: "/Internal Storage/Download/AGC.8.4/configs/",
    importHint: "Classic AGC 8.4 build with mature libpatcher & LUT toolkit support.",
    minAndroid: "Android 11+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-BigKaka/f/dl89/"
  },
  {
    id: "bsg-9.2",
    name: "BSG MGC 9.2",
    developer: "BSG",
    version: "9.2.113 V29",
    extension: ".xml",
    rootTag: "map",
    valueFormat: "text",
    supportsLut: false,
    xmlFolderTemplate: "/Internal Storage/Download/MGC_9.2/",
    importHint: "Open BSG Settings \u2192 Configs \u2192 Load and pick the XML file.",
    minAndroid: "Android 12+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-bsg/f/dl229/"
  },
  {
    id: "bsg-8.9",
    name: "BSG MGC 8.9",
    developer: "BSG",
    version: "8.9.097 V25",
    extension: ".xml",
    rootTag: "map",
    valueFormat: "text",
    supportsLut: false,
    xmlFolderTemplate: "/Internal Storage/Download/MGC_8.9/",
    importHint: "Stable broad-compatibility build for Exynos, Dimensity, and Snapdragon.",
    minAndroid: "Android 11+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-bsg/f/dl197/"
  },
  {
    id: "sgcam-8.5",
    name: "SGCam 8.5 V24",
    developer: "Shamim",
    version: "8.5.300 V24",
    extension: ".xml",
    rootTag: "map",
    valueFormat: "text",
    supportsLut: false,
    xmlFolderTemplate: "/Internal Storage/SGCAM/8.5.300/XML/",
    importHint: "Double-tap around the shutter button, select the XML, and tap Import twice if needed.",
    minAndroid: "Android 11+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-shamim/f/dl79/"
  },
  {
    id: "sgcam-8.4",
    name: "SGCam 8.4 V43",
    developer: "Shamim",
    version: "8.4.400 V43",
    extension: ".xml",
    rootTag: "map",
    valueFormat: "text",
    supportsLut: false,
    xmlFolderTemplate: "/Internal Storage/SGCAM/8.4.400/XML/",
    importHint: "Place XML under /SGCAM/8.4.400/XML/ and import from the shutter area.",
    minAndroid: "Android 10+",
    downloadUrl: "https://www.celsoazevedo.com/files/android/google-camera/dev-shamim/f/dl28/"
  }
];
var PORT_MAP = new Map(
  GCAM_PORTS.map((port) => [port.id, port])
);
function getPortByIdOrName(input) {
  const norm = input.trim().toLowerCase();
  const exact = PORT_MAP.get(norm);
  if (exact) return exact;
  if (norm.includes("agc") && norm.includes("9.2")) return PORT_MAP.get("agc-9.2");
  if (norm.includes("agc") && norm.includes("8.8")) return PORT_MAP.get("agc-8.8");
  if (norm.includes("agc") && norm.includes("8.4")) return PORT_MAP.get("agc-8.4");
  if (norm.includes("agc")) return PORT_MAP.get("agc-9.1");
  if (norm.includes("lmc") && norm.includes("8.3")) return PORT_MAP.get("lmc-8.3");
  if (norm.includes("lmc") && norm.includes("r17")) return PORT_MAP.get("lmc-8.4-r17");
  if (norm.includes("bsg") && norm.includes("8.9")) return PORT_MAP.get("bsg-8.9");
  if (norm.includes("bsg") || norm.includes("mgc")) return PORT_MAP.get("bsg-9.2");
  if (norm.includes("sgcam") && norm.includes("8.4")) return PORT_MAP.get("sgcam-8.4");
  if (norm.includes("sgcam") || norm.includes("shamim")) return PORT_MAP.get("sgcam-8.5");
  return PORT_MAP.get("lmc-8.4");
}

// server/db/index.ts
import fs2 from "node:fs";
import path2 from "node:path";
import { DatabaseSync as DatabaseSync2 } from "node:sqlite";
var singletonDb = null;
var singletonClient = null;
function openDatabase(dbPath) {
  const target = dbPath ?? process.env.DATABASE_PATH ?? path2.resolve(process.cwd(), "data", "tonal.db");
  if (target !== ":memory:") {
    fs2.mkdirSync(path2.dirname(target), { recursive: true });
  }
  const db = new DatabaseSync2(target);
  runMigrations(db);
  return db;
}
function getDb() {
  if (!singletonDb) {
    singletonDb = openDatabase();
  }
  return singletonDb;
}
async function getDbClient() {
  if (singletonClient) return singletonClient;
  const url = process.env.DATABASE_URL?.trim();
  if (url && /^postgres(ql)?:\/\//i.test(url)) {
    singletonClient = await createPostgresClient(url);
  } else {
    singletonClient = createSqliteClient(getDb());
  }
  return singletonClient;
}

// server/db/seed.ts
var REAL_CONFIGS = [
  // ── 16 REAL FLAGSHIP Telegram (photo + .agc) pairs (Ultra / 1-Inch / LYT-808) ──
  {
    file: "JavaSaBr_S23U_AGC92v13_v53_Medium.agc",
    title: "JavaSaBr v53 Medium \u2014 Willows",
    subtitle: "Real S23U\u2013S26U AGC 9.2 V13 config paired with 113mm ISO 25 golden willow shot",
    category: "Natural",
    author: "JavaSaBr / Ziyan",
    sourceDeviceId: "galaxy-s23-ultra",
    sourceRepo: "t.me \xB7 @gcam_javasabr",
    photo: "/real-photos/flag_s23u_java53m_willows.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real 2,446-key JavaSaBr AGC 9.2 V13 config (6 profiles) paired with an unedited 113mm telephoto Samsung flagship shot (SM-S948B, f/2.9, 1/172s, ISO 25)."
  },
  {
    file: "full_over_noise_.agc",
    title: "over_noise \u2014 Night JDM Mark II",
    subtitle: "Real Galaxy S24 Ultra AGC 9.2 config paired with ISO 2056 courtyard night shot",
    category: "Night",
    author: "\u0415\u0432\u0433\u0435\u043D\u0438\u0439 \u0418\u0432\u0430\u043D\u043E\u0432\u0438\u0447",
    sourceDeviceId: "galaxy-s24-ultra",
    sourceRepo: "t.me \xB7 @gcam_javasabr",
    photo: "/real-photos/flag_s24u_overnoise_night_jdm.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1302,
    description: "Real 2,397-key AGC 9.2 config (6 profiles) paired with an unedited Galaxy S24 Ultra (SM-S928B) low-light frame at 1/24s, ISO 2056."
  },
  {
    file: "Balanced_OP12.agc",
    title: "Balanced OP12 \u2014 Ultrawide Swing",
    subtitle: "Real OnePlus 12 AGC 9.1 V13 config paired with 14mm f/2.2 lake deck frame",
    category: "Natural",
    author: "Chriz",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "t.me \xB7 @OP12Gcam",
    photo: "/real-photos/flag_op12_balanced_swing_lake.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real OnePlus 12 (LYT-808) AGC 9.1 V13 config (703 keys) paired with an unedited 14mm eq. ultrawide shot (f/2.2, 1/714s, ISO 95)."
  },
  {
    file: "Carlos_V5_AGC_9.2_OP12.agc",
    title: "Carlos V5 \u2014 Window Tabby",
    subtitle: "Real OnePlus 12 AGC 9.2 config (2,107 keys) paired with unedited indoor portrait",
    category: "Portrait",
    author: "Carlos / Mikhail Bako",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "t.me \xB7 @OP12Gcam",
    photo: "/real-photos/flag_op12_carlos5_tabby.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1201,
    description: 'Real 2,107-key AGC 9.2 OnePlus 12 config (5 profiles) posted with an unedited indoor cat sample ("AGC with Carlos v5 not edited").'
  },
  {
    file: "M24v12.agc",
    title: "M24 v12 \u2014 Alpine Cabin (1-Inch)",
    subtitle: "Real Xiaomi 13 Ultra IMX989 AGC 9.2 V7 config (Lightroom-finished sample)",
    category: "Film",
    author: "M_LIBS / Matteo",
    sourceDeviceId: "xiaomi-13-ultra",
    sourceRepo: "t.me \xB7 @M_LIBS",
    photo: "/real-photos/flag_x13u_m24v12_alpine_cabin.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 2,308-key Xiaomi 13 Ultra AGC 9.2 V7 config paired with a 117mm telephoto alpine mountain shot. EXIF honestly notes Adobe Lightroom 9.2.2 (Android)."
  },
  {
    file: "EGOISTv44betaAGC8.4v9.6.agc",
    title: "EGOIST v44 \u2014 S25 Ultra Night",
    subtitle: "Real flagship AGC 8.4 V9.6 config (12 profiles) paired with night tree capture",
    category: "Night",
    author: "EGOIST / Lu\xEDs Fernando",
    sourceDeviceId: "galaxy-s25-ultra",
    sourceRepo: "t.me \xB7 @Gcam_EGOIST",
    photo: "/real-photos/flag_s25u_egoist_tree_night.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 2,325-key EGOIST v44 beta config (12 profiles) pinned for Snapdragon Ultra flagships, paired with an unedited Galaxy S25 Ultra (SM-S938B) 1/11s ISO 64 frame."
  },
  {
    file: "EGOISTv44betaAGC8.4v9.6.agc",
    title: "EGOIST v44 \u2014 Iridescent Sunset",
    subtitle: "Real flagship AGC 8.4 V9.6 config paired with 113mm cloud iridescence shot",
    category: "Film",
    author: "EGOIST / Zaikura",
    sourceDeviceId: "galaxy-s25-ultra",
    sourceRepo: "t.me \xB7 @Gcam_EGOIST",
    photo: "/real-photos/flag_egoist_iridescent_sunset.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 2,325-key EGOIST v44 beta config paired with an unedited Galaxy S25 Ultra 113mm eq. frame (f/3.4, 1/16949s, ISO 28)."
  },
  {
    file: "M24V13F-OP12_new.agc",
    title: "M24 v13F \u2014 Dusk Silhouette",
    subtitle: "Real OnePlus 12 AGC 9.2 port (3,215 keys) paired with 71mm ISO 3439 dusk frame",
    category: "Film",
    author: "Matteo / Levi",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "t.me \xB7 @OP12Gcam",
    photo: "/real-photos/flag_op12_m24v13f_dusk_tower.jpg",
    aspectRatio: "3 / 4",
    width: 1201,
    height: 1600,
    description: "Real 3,215-key OnePlus 12 port of Matteo\u2019s M24v13F (4 profiles) paired with an unedited 71mm telephoto twilight shot (f/2.6, 1/33s, ISO 3439)."
  },
  {
    file: "261224_Bnnn_8.8_2_.agc",
    title: "Bnnn 8.8 \u2014 Maine Coon Portrait",
    subtitle: "435 KB real OnePlus 12 AGC 8.8 config (6,538 keys, 8 profiles) with cat sample",
    category: "Portrait",
    author: "Bananana / approximation",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "t.me \xB7 @OP12Gcam",
    photo: "/real-photos/flag_op12_bnnn88_mainecoon.jpg",
    aspectRatio: "3 / 4",
    width: 911,
    height: 1280,
    description: "Real 6,538-key BigKaka AGC 8.8.224 V10 config for OnePlus 12 paired with an unwatermarked Maine Coon portrait."
  },
  {
    file: "JavaSaBr_S23U_AGC92v13_v53_Sharp.agc",
    title: "JavaSaBr v53 Sharp \u2014 Red Postbox",
    subtitle: "Real Galaxy S23 Ultra AGC 9.2 V13 config paired with 22mm f/1.7 daylight shot",
    category: "Natural",
    author: "JavaSaBr",
    sourceDeviceId: "galaxy-s23-ultra",
    sourceRepo: "t.me \xB7 @gcam_javasabr",
    photo: "/real-photos/flag_s23u_java53s_postbox.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 2,446-key JavaSaBr v53 Sharp config (6 profiles) paired with an unedited Galaxy S23 Ultra (SM-S918B) Night-mode daylight capture (1/1667s, ISO 47)."
  },
  {
    file: "over_noise_2026_v1.1.agc",
    title: "over_noise 2026 \u2014 Snow Blocks",
    subtitle: "Real Galaxy S24 Ultra AGC 8.8 config paired with 61mm winter architecture shot",
    category: "Natural",
    author: "\u0415\u0432\u0433\u0435\u043D\u0438\u0439 \u0418\u0432\u0430\u043D\u043E\u0432\u0438\u0447",
    sourceDeviceId: "galaxy-s24-ultra",
    sourceRepo: "t.me \xB7 @gcam_javasabr",
    photo: "/real-photos/flag_s24u_overnoise11_snow5x.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real AGC config from @gcam_javasabr paired with an unedited Galaxy S24 Ultra (SM-S928B) 61mm winter shot (f/2.4, 1/5000s, ISO 72)."
  },
  {
    file: "JavaSaBr_S23U_AGC92v13_v53_Natural.agc",
    title: "JavaSaBr v53 Natural \u2014 Courtyard",
    subtitle: "Real flagship AGC 9.2 V13 config paired with 113mm daylight brick/car sample",
    category: "Natural",
    author: "JavaSaBr / Ziyan",
    sourceDeviceId: "galaxy-s23-ultra",
    sourceRepo: "t.me \xB7 @gcam_javasabr",
    photo: "/real-photos/flag_s23u_java53n_courtyard.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 2,445-key JavaSaBr v53 Natural config paired with an unedited 113mm SM-S948B shot (f/2.9, 1/101s, ISO 43). Matches the same scene as over_noise v1.2."
  },
  {
    file: "over_noise_2026_v1.2.agc",
    title: "over_noise v1.2 \u2014 Courtyard",
    subtitle: "Real flagship AGC config compared on the same 113mm brick/car scene",
    category: "Natural",
    author: "\u0415\u0432\u0433\u0435\u043D\u0438\u0439 \u0418\u0432\u0430\u043D\u043E\u0432\u0438\u0447 / Ziyan",
    sourceDeviceId: "galaxy-s24-ultra",
    sourceRepo: "t.me \xB7 @gcam_javasabr",
    photo: "/real-photos/flag_s23u_overnoise12_courtyard.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 670-key over_noise v1.2 config shot on the exact same SM-S948B 113mm courtyard scene (1/100s, ISO 37) 17 minutes before JavaSaBr v53 Natural."
  },
  {
    file: "M24v12-14U.agc",
    title: "M24 v12 (14 Ultra) \u2014 Lichen Macro",
    subtitle: "3,214-key real Xiaomi 14 Ultra LYT-900 AGC 9.2 config with macro texture shot",
    category: "Natural",
    author: "mgno\u20B8",
    sourceDeviceId: "xiaomi-14-ultra",
    sourceRepo: "t.me \xB7 @Xiaomi14UltraPhotography",
    photo: "/real-photos/flag_x14u_m24_lichen_macro.jpg",
    aspectRatio: "3 / 4",
    width: 960,
    height: 1280,
    description: "Real 3,214-key Xiaomi 14 Ultra (1-inch Sony LYT-900) port of M24v12 (4 profiles) paired with an unwatermarked macro lichen frame."
  },
  {
    file: "M24v12-14U.agc",
    title: "M24 v12 (14 Ultra) \u2014 Wildflower Bokeh",
    subtitle: "Real Xiaomi 14 Ultra LYT-900 AGC 9.2 config with shallow-DOF flower macro",
    category: "Portrait",
    author: "mgno\u20B8",
    sourceDeviceId: "xiaomi-14-ultra",
    sourceRepo: "t.me \xB7 @Xiaomi14UltraPhotography",
    photo: "/real-photos/flag_x14u_m24_flower_macro.jpg",
    aspectRatio: "3 / 4",
    width: 960,
    height: 1280,
    description: "Companion unwatermarked sample from the Xiaomi 14 Ultra M24v12 release showcasing 1-inch optical falloff and pastel highlight rolloff."
  },
  {
    file: "M24v12-14U.agc",
    title: "M24 v12 (14 Ultra) \u2014 Moss & Web",
    subtitle: "Real Xiaomi 14 Ultra LYT-900 AGC 9.2 config with bark & spiderweb macro",
    category: "Natural",
    author: "mgno\u20B8",
    sourceDeviceId: "xiaomi-14-ultra",
    sourceRepo: "t.me \xB7 @Xiaomi14UltraPhotography",
    photo: "/real-photos/flag_x14u_m24_moss_web.jpg",
    aspectRatio: "3 / 4",
    width: 960,
    height: 1280,
    description: "Third unwatermarked macro sample from the Xiaomi 14 Ultra M24v12 release highlighting fine web detail and moss saturation."
  },
  // ── 16 REAL Telegram batch-2 (photo + .agc) pairs (NP2 / Pixel 9 / OP13 / F7 / NP2a / NP3a) ──
  {
    file: "NFS_NP2_v3.1_fixed_.agc",
    title: "NFS v3.1 \u2014 Wet Myna (ZEISS)",
    subtitle: "11,383-key real Nothing Phone (2) AGC 9.2 config paired with sunny pond shot",
    category: "Natural",
    author: "NFS / Nothing Community",
    sourceDeviceId: "nothing-phone-2",
    sourceRepo: "t.me \xB7 @NothingPhone2Photography",
    photo: "/real-photos/tg2_np2_nfs_bird.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Massive 11,383-key real Nothing Phone (2) (AIN065, IMX890) AGC 9.2 config clustered as Earth Muted, paired with an unedited 24mm eq. daylight sample (f/1.88, 1/2500s, ISO 44)."
  },
  {
    file: "12mp3v1.3.agc",
    title: "12mp3 v1.3 \u2014 Still Pond (Leica)",
    subtitle: "Real Google Pixel 9 AGC 9.2 config paired with 25mm landscape reflection",
    category: "Natural",
    author: "Pixel 9 GCam Community",
    sourceDeviceId: "pixel-9",
    sourceRepo: "t.me \xB7 @Pixel9SeriesGCam",
    photo: "/real-photos/tg2_p9_12mp3_pond.jpg",
    aspectRatio: "16 / 9",
    width: 1600,
    height: 900,
    description: "Real 550-key Google Pixel 9 (GNV) AGC 9.2 config paired with an unedited daylight Leica Vivid landscape shot (f/1.68, 1/833s, ISO 21)."
  },
  {
    file: "12mp3v1.3.agc",
    title: "12mp3 v1.3 \u2014 Wildflower Stalks",
    subtitle: "Real Google Pixel 9 AGC 9.2 config paired with sunlit botanical close-up",
    category: "Natural",
    author: "Pixel 9 GCam Community",
    sourceDeviceId: "pixel-9",
    sourceRepo: "t.me \xB7 @Pixel9SeriesGCam",
    photo: "/real-photos/tg2_p9_12mp3_wildflower.jpg",
    aspectRatio: "9 / 16",
    width: 900,
    height: 1600,
    description: "Real Pixel 9 AGC 9.2 Leica Vivid sample captured at 1/3333s, ISO 20 showing restrained green saturation and crisp backlit seed texture."
  },
  {
    file: "12mp3v1.3.agc",
    title: "12mp3 v1.3 \u2014 Lawn Portrait",
    subtitle: "Real Google Pixel 9 AGC 9.2 config paired with outdoor animal portrait",
    category: "Portrait",
    author: "Pixel 9 GCam Community",
    sourceDeviceId: "pixel-9",
    sourceRepo: "t.me \xB7 @Pixel9SeriesGCam",
    photo: "/real-photos/tg2_p9_12mp3_dog.jpg",
    aspectRatio: "16 / 9",
    width: 1600,
    height: 900,
    description: "Third unedited Pixel 9 sample shot with 12mp3 v1.3 (f/1.68, 1/667s, ISO 23) highlighting natural coat tones against grass."
  },
  {
    file: "12_mp3_P9.agc",
    title: "petr 12mp3 \u2014 Dusk Ridge",
    subtitle: "Real Google Pixel 9 AGC 9.2 config (25f HDR+) paired with pastel twilight sky",
    category: "Film",
    author: "petr / Pixel 9 Group",
    sourceDeviceId: "pixel-9",
    sourceRepo: "t.me \xB7 @Pixel9SeriesGCam",
    photo: "/real-photos/tg2_p9_petr_sunset.jpg",
    aspectRatio: "16 / 9",
    width: 1600,
    height: 900,
    description: "Real 768-key Pixel 9 AGC 9.2 config (25 HDR+ frames) paired with an unedited sunset mountain silhouette (f/1.68, 1/143s, ISO 69)."
  },
  {
    file: "AllinOne_1.2auto_1_.agc",
    title: "AllinOne 1.2 \u2014 Patio Beagle",
    subtitle: "Real Google Pixel 9 AGC 9.2 config (17f HDR+) paired with natural daylight shot",
    category: "Portrait",
    author: "bySky / LucasXDR",
    sourceDeviceId: "pixel-9",
    sourceRepo: "t.me \xB7 @Pixel9SeriesGCam",
    photo: "/real-photos/tg2_p9_allinone_beagle.jpg",
    aspectRatio: "9 / 16",
    width: 900,
    height: 1600,
    description: "Real 639-key Pixel 9 AllinOne 1.2 auto config paired with an unedited portrait frame (f/1.68, 1/152s, ISO 21)."
  },
  {
    file: "Volcarona_AGC9_3_0.agc",
    title: "Volcarona 3.0 \u2014 3x Periscope Macro",
    subtitle: "9,696-key real OnePlus 13 AGC 9.2 config paired with 73mm ISO 4639 shot",
    category: "Portrait",
    author: "Volcarona / OP13 Group",
    sourceDeviceId: "oneplus-13",
    sourceRepo: "t.me \xB7 @Oneplus13Photography",
    photo: "/real-photos/tg2_op13_volcarona_lego1.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Massive 9,696-key real OnePlus 13 (CPH2653) AGC 9.2 config (28f HDR+) paired with an unedited 73mm eq. 3x periscope shot at ISO 4639, f/2.6."
  },
  {
    file: "Volcarona_AGC9_3_0.agc",
    title: "Volcarona 3.0 \u2014 Periscope Profile B",
    subtitle: "Real OnePlus 13 AGC 9.2 config alternate angle at 73mm eq. ISO 4641",
    category: "Natural",
    author: "Volcarona / OP13 Group",
    sourceDeviceId: "oneplus-13",
    sourceRepo: "t.me \xB7 @Oneplus13Photography",
    photo: "/real-photos/tg2_op13_volcarona_lego2.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Companion unedited OnePlus 13 (CPH2653) 3x periscope capture (73mm eq., f/2.6, 1/65s, ISO 4641) illustrating Volcarona 3.0 alternate shadow rendering."
  },
  {
    file: "CRFv14_Oneplus__bychen_GPUsampleOFF.agc",
    title: "CRF v14 \u2014 Golden Hour Traffic",
    subtitle: "3,936-key real OnePlus 13 AGC 8.4 config paired with 23mm evening road frame",
    category: "Film",
    author: "bychen / OP13 Group",
    sourceDeviceId: "oneplus-13",
    sourceRepo: "t.me \xB7 @Oneplus13Photography",
    photo: "/real-photos/tg2_op13_crf14_traffic.jpg",
    aspectRatio: "3 / 2",
    width: 1600,
    height: 1102,
    description: "Real 3,936-key OnePlus 13 AGC 8.4 config (733 HW keys isolated) paired with a sunset street capture (f/1.6, 1/33s, ISO 170)."
  },
  {
    file: "kazzbich_sRGB_27.05.26.agc",
    title: "kazzbich sRGB \u2014 Night Balustrade",
    subtitle: "Real POCO F7 AGC 8.8 config paired with 0.5s night shot (Lightroom-finished)",
    category: "Night",
    author: "kazzbich / POCO F7 Group",
    sourceDeviceId: "poco-f7",
    sourceRepo: "t.me \xB7 @pocof7photographyofficialchat",
    photo: "/real-photos/tg2_f7_kazzbich_night1.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 842-key POCO F7 / Redmi Turbo 4 Pro (25053RT47C, LYT-600) AGC 8.8 config (28f HDR+). EXIF honestly flags Adobe Lightroom 11.2.3 (Android)."
  },
  {
    file: "kazzbich_sRGB_27.05.26.agc",
    title: "kazzbich sRGB \u2014 Moody Stone Rail",
    subtitle: "Real POCO F7 AGC 8.8 alternate contrast night frame (Lightroom-finished)",
    category: "Night",
    author: "kazzbich / POCO F7 Group",
    sourceDeviceId: "poco-f7",
    sourceRepo: "t.me \xB7 @pocof7photographyofficialchat",
    photo: "/real-photos/tg2_f7_kazzbich_night2.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Alternate higher-contrast 0.5s low-light shot (ISO 729, f/1.5) from the same kazzbich sRGB config. EXIF honestly notes Adobe Lightroom 11.2.3 (Android)."
  },
  {
    file: "X_Mage.agc",
    title: "X_Mage \u2014 Overcast Glass Tower",
    subtitle: "Real POCO F7 AGC 8.8 config paired with unedited 1/10000s daylight frame",
    category: "Natural",
    author: "POCO F7 Community",
    sourceDeviceId: "poco-f7",
    sourceRepo: "t.me \xB7 @pocof7photographyofficialchat",
    photo: "/real-photos/tg2_f7_xmage_street.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real 545-key POCO F7 (25053PC47G, f/1.5 LYT-600) AGC 8.8 config paired with an unedited urban architecture daylight frame (1/10000s, ISO 50)."
  },
  {
    file: "X_Mage.agc",
    title: "X_Mage \u2014 Ceramic Basin",
    subtitle: "Real POCO F7 AGC 8.8 config paired with neutral indoor daylight capture",
    category: "Natural",
    author: "POCO F7 Community",
    sourceDeviceId: "poco-f7",
    sourceRepo: "t.me \xB7 @pocof7photographyofficialchat",
    photo: "/real-photos/tg2_f7_xmage_sink.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Unedited indoor neutral-white-balance test on POCO F7 (25053PC47G, f/1.5, 1/60s, ISO 216) using X_Mage.agc."
  },
  {
    file: "NaturalC.agc",
    title: "NaturalC \u2014 Potted Basil",
    subtitle: "Real Nothing Phone (2a) AGC 8.8 config paired with natural daylight macro",
    category: "Natural",
    author: "Nothing 2a Community",
    sourceDeviceId: "nothing-phone-2a",
    sourceRepo: "t.me \xB7 @NothingPhone2aPhotography",
    photo: "/real-photos/tg2_np2a_naturalc_basil.jpg",
    aspectRatio: "3 / 4",
    width: 1205,
    height: 1600,
    description: "Real 561-key Nothing Phone (2a) (ISOCELL GN9) AGC 8.8 config (12f HDR+) paired with a clean unwatermarked outdoor daylight macro sample."
  },
  {
    file: "chrome6boy_asteroids_jagrat_v1.3.agc",
    title: "Asteroids v1.3 \u2014 Dewdrop Macro",
    subtitle: "5,959-key real Nothing Phone (3a) AGC 9.2 config (Hasselblad profile)",
    category: "Natural",
    author: "chrome6boy / jagrat",
    sourceDeviceId: "nothing-phone-3a",
    sourceRepo: "t.me \xB7 @NothingPhone3aPhotography",
    photo: "/real-photos/tg2_np3a_c6b_droplets.jpg",
    aspectRatio: "3 / 4",
    width: 1205,
    height: 1600,
    description: "Real 5,959-key Nothing Phone (3a) (A059, codename asteroids) AGC 9.2 config paired with an unedited 24mm eq. macro dewdrop shot (f/1.88, 1/294s, ISO 50)."
  },
  {
    file: "chrome6boy_asteroids_jagrat_v1.3.agc",
    title: "Asteroids v1.3 \u2014 Overcast Canal",
    subtitle: "Real Nothing Phone (3a) AGC 9.2 config paired with warm Retro Film urban frame",
    category: "Film",
    author: "chrome6boy / jagrat",
    sourceDeviceId: "nothing-phone-3a",
    sourceRepo: "t.me \xB7 @NothingPhone3aPhotography",
    photo: "/real-photos/tg2_np3a_c6b_canal.jpg",
    aspectRatio: "3 / 4",
    width: 1205,
    height: 1600,
    description: "Second unwatermarked Nothing Phone (3a) sample from the Asteroids v1.3 release demonstrating warm overcast highlight rolloff."
  },
  // ── 17 REAL Telegram batch-3 (photo + .agc) pairs (RN13P / P7a / X14 / X6P / X7P / X13 / OP11 / OP13R / X12 / S25 / S20FE) ──
  {
    file: "Redmi-Note-13-pro-5G.agc",
    title: "Garnet \u2014 Fiery Dusk Horizon",
    subtitle: "Real Redmi Note 13 Pro 5G AGC 8.8 config paired with warm sunset silhouette",
    category: "Film",
    author: "Garnet GCam Community",
    sourceDeviceId: "redmi-note-13-pro",
    sourceRepo: "t.me \xB7 @garnet_gcam",
    photo: "/real-photos/tg3_rn13p_sunset.jpg",
    aspectRatio: "3 / 4",
    width: 600,
    height: 800,
    description: "Real 714-key Redmi Note 13 Pro 5G (ISOCELL HP3) AGC 8.8 config paired with an unwatermarked warm dusk horizon shot."
  },
  {
    file: "Redmi-Note-13-pro-5G.agc",
    title: "Garnet \u2014 Leaf Droplets Macro",
    subtitle: "Real Redmi Note 13 Pro 5G AGC 8.8 config paired with daylight bokeh macro",
    category: "Natural",
    author: "Garnet GCam Community",
    sourceDeviceId: "redmi-note-13-pro",
    sourceRepo: "t.me \xB7 @garnet_gcam",
    photo: "/real-photos/tg3_rn13p_droplets.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 714-key Redmi Note 13 Pro 5G (ISOCELL HP3) AGC 8.8 config paired with an unwatermarked leaf water-droplet close-up."
  },
  {
    file: "MaxDetail_V2.4_AGC9.1V13.agc",
    title: "MaxDetail v2.4 \u2014 Wall Print",
    subtitle: "Real Pixel 7a AGC 9.1 V13 config (30f HDR+) paired with ISO 1049 indoor frame",
    category: "Natural",
    author: "MaxDetail / Pixel 7a Group",
    sourceDeviceId: "pixel-7a",
    sourceRepo: "t.me \xB7 @Pixel7APhotography",
    photo: "/real-photos/tg3_p7a_maxdetail_cat.jpg",
    aspectRatio: "3 / 4",
    width: 1201,
    height: 1600,
    description: "Real 2,070-key Google Pixel 7a (IMX787) AGC 9.1 V13 config (30 HDR+ frames) paired with an unedited indoor low-light sample (f/1.89, 1/13s, ISO 1049)."
  },
  {
    file: "AGC.8.8_CHITO_test__v3.agc",
    title: "CHITO v3 \u2014 Indoor Lab",
    subtitle: "Real Xiaomi 14 AGC 8.8 config (28f HDR+) paired with mixed indoor lighting shot",
    category: "Natural",
    author: "CHITO / X14 Group",
    sourceDeviceId: "xiaomi-14",
    sourceRepo: "t.me \xB7 @Xiaomi14Global_Photography",
    photo: "/real-photos/tg3_x14_chito_lab.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 517-key Xiaomi 14 (23127PN0CG, Light Fusion 900) AGC 8.8 config paired with an unedited f/1.6 indoor sample (1/58s, ISO 129)."
  },
  {
    file: "AGC8.8_Antykat-Dodro_v6.agc",
    title: "Antykat-Dodro v6 \u2014 Wetland Reeds",
    subtitle: "Real Xiaomi 14 AGC 8.8 config paired with unedited 50MP overcast landscape",
    category: "Natural",
    author: "Antykat / Dodro",
    sourceDeviceId: "xiaomi-14",
    sourceRepo: "t.me \xB7 @Xiaomi14Global_Photography",
    photo: "/real-photos/tg3_x14_antykat_wetland.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real 1,126-key Xiaomi 14 (23127PN0CG) AGC 8.8 config (27f HDR+) paired with a full 38 MB original overcast wetland frame (f/1.6, 1/476s, ISO 50)."
  },
  {
    file: "AGC_9.2_POCO_X6_PRO_PURE_1_.agc",
    title: "PURE \u2014 Sunlit Scooter Cluster",
    subtitle: "4,010-key real POCO X6 Pro AGC 9.2 config paired with crisp outdoor detail shot",
    category: "Natural",
    author: "PURE / POCO X6 Pro Group",
    sourceDeviceId: "poco-x6-pro",
    sourceRepo: "t.me \xB7 @pocox6prophotograhy",
    photo: "/real-photos/tg3_x6p_pure_scooter.jpg",
    aspectRatio: "3 / 4",
    width: 1201,
    height: 1600,
    description: "Real 4,010-key POCO X6 Pro (2311DRK48G, OV64B) AGC 9.2 config paired with an unedited 25mm eq. daylight close-up (f/1.7, 1/714s, ISO 33)."
  },
  {
    file: "AGC_9.2_POCO_X6_PRO_PURE_1_.agc",
    title: "PURE \u2014 Coffee Post Sign",
    subtitle: "Real POCO X6 Pro AGC 9.2 config paired with warm backlit dusk signage",
    category: "Film",
    author: "PURE / POCO X6 Pro Group",
    sourceDeviceId: "poco-x6-pro",
    sourceRepo: "t.me \xB7 @pocox6prophotograhy",
    photo: "/real-photos/tg3_x6p_pure_coffee.jpg",
    aspectRatio: "3 / 4",
    width: 1201,
    height: 1600,
    description: "Real POCO X6 Pro (2311DRK48I, OV64B) AGC 9.2 sample captured at 1/100s, ISO 40 showing warm backlit contrast."
  },
  {
    file: "MaxDetail_AGC9.2V14_R50.agc",
    title: "MaxDetail R50 \u2014 Starry Sky",
    subtitle: "3,535-key real POCO X7 Pro AGC 9.2 V14 config paired with 1s night sky frame",
    category: "Night",
    author: "MaxDetail / HugoN",
    sourceDeviceId: "poco-x7-pro",
    sourceRepo: "t.me \xB7 @PocoX7ProPhotography",
    photo: "/real-photos/tg3_x7p_maxd_stars.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 3,535-key POCO X7 Pro (2412DPC0AG, LYT-600) AGC 9.2 V14 config (28f HDR+) paired with an unedited 1s night sky exposure (f/1.5, ISO 812)."
  },
  {
    file: "MaxDetail_AGC9.2V14_R50.agc",
    title: "MaxDetail R50 \u2014 Desk Fan",
    subtitle: "Real POCO X7 Pro AGC 9.2 V14 config paired with warm indoor ISO 64 capture",
    category: "Natural",
    author: "MaxDetail / HugoN",
    sourceDeviceId: "poco-x7-pro",
    sourceRepo: "t.me \xB7 @PocoX7ProPhotography",
    photo: "/real-photos/tg3_x7p_maxd_fan.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Companion unedited POCO X7 Pro (2412DPC0AG, f/1.5) frame at 1/3s, ISO 64 showcasing clean low-ISO shadow texture."
  },
  {
    file: "antykat_initial_X13_AGC_8.8_.agc",
    title: "Antykat Initial \u2014 Night Horizon",
    subtitle: "8,868-key real Xiaomi 13 AGC 8.8 config paired with 4s ISO 3610 night sky",
    category: "Night",
    author: "Antykat / Xiaomi 13 Group",
    sourceDeviceId: "xiaomi-13",
    sourceRepo: "t.me \xB7 @Xiaomi13_Photography_Group",
    photo: "/real-photos/tg3_x13_antykat_night.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Massive 8,868-key real Xiaomi 13 (2211133G, IMX800) AGC 8.8 config paired with an unedited 4s night sky exposure (f/1.8, ISO 3610)."
  },
  {
    file: "LHColor-AGC-Mi13.agc",
    title: "LHColor \u2014 16s Starfield",
    subtitle: "3,683-key real Xiaomi 13 AGC 8.8 config paired with 16s astrophotography shot",
    category: "Night",
    author: "LHColor / Xiaomi 13 Group",
    sourceDeviceId: "xiaomi-13",
    sourceRepo: "t.me \xB7 @Xiaomi13_Photography_Group",
    photo: "/real-photos/tg3_x13_lhcolor_stars.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real 3,683-key Xiaomi 13 (2211133G) AGC 8.8 config paired with an unedited 16s starry night frame (f/1.8, ISO 885)."
  },
  {
    file: "Carlos_V1_AGC_9.2_OP11.agc",
    title: "Carlos V1 \u2014 Cactus Blossom",
    subtitle: "2,750-key real OnePlus 11 AGC 9.2 config paired with 14mm ultrawide flower shot",
    category: "Natural",
    author: "Carlos / OP11 Group",
    sourceDeviceId: "oneplus-11",
    sourceRepo: "t.me \xB7 @gcamOnePlus11",
    photo: "/real-photos/tg3_op11_carlos_cactus1.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 2,750-key OnePlus 11 (CPH2449, IMX890) AGC 9.2 config (36f HDR+) paired with an unedited 14mm eq. ultrawide shot (f/2.2, 1/1429s, ISO 111)."
  },
  {
    file: "Carlos_V1_AGC_9.2_OP11.agc",
    title: "Carlos V1 \u2014 Desert Spines",
    subtitle: "Real OnePlus 11 AGC 9.2 config alternate 14mm daylight garden macro",
    category: "Natural",
    author: "Carlos / OP11 Group",
    sourceDeviceId: "oneplus-11",
    sourceRepo: "t.me \xB7 @gcamOnePlus11",
    photo: "/real-photos/tg3_op11_carlos_cactus2.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Companion unedited OnePlus 11 (CPH2449) 14mm ultrawide sample (f/2.2, 1/1429s, ISO 76) using Carlos V1 AGC 9.2."
  },
  {
    file: "Volcarona_AGC9_3_1_lite.agc",
    title: "Volcarona Lite \u2014 Night Cafe",
    subtitle: "5,436-key real OnePlus 13R AGC 9.2 config paired with ISO 1043 outdoor cafe shot",
    category: "Night",
    author: "Volcarona / OP13R Group",
    sourceDeviceId: "oneplus-13r",
    sourceRepo: "t.me \xB7 @Oneplus13R_Photography",
    photo: "/real-photos/tg3_op13r_volcarona_cafe.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real 5,436-key OnePlus 13R (LYT-700) AGC 9.2 config (28f HDR+) paired with an unedited warm low-light coffee cup shot (f/1.88, 1/20s, ISO 1043)."
  },
  {
    file: "AGC8.8_cupid_final__Mahdiyar1951.agc",
    title: "Cupid Final \u2014 Bougainvillea",
    subtitle: "Real Xiaomi 12 AGC 8.8 config (Lightroom-finished floral sample)",
    category: "Film",
    author: "Mahdiyar1951",
    sourceDeviceId: "xiaomi-12",
    sourceRepo: "t.me \xB7 @Xiaomi12GlobalPhotography",
    photo: "/real-photos/tg3_x12_cupid_bougainvillea.jpg",
    aspectRatio: "3 / 4",
    width: 1198,
    height: 1600,
    description: "Real 986-key Xiaomi 12 (2201123G, IMX766) AGC 8.8 config (25f HDR+). EXIF honestly notes Adobe Lightroom 11.4.5 (Android)."
  },
  {
    file: "KfG_Original_V8_-_S25.agc",
    title: "Kodak for Galaxy v8 \u2014 Sleeping Cat",
    subtitle: "6,560-key real Galaxy S25 AGC 8.4 config paired with warm indoor Kodak tones",
    category: "Portrait",
    author: "Kodak for Galaxy",
    sourceDeviceId: "galaxy-s25",
    sourceRepo: "t.me \xB7 @KodakforGalaxy",
    photo: "/real-photos/tg3_s25_kfg_cat.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 6,560-key Galaxy S25 (GN3) AGC 8.4 config from @KodakforGalaxy paired with a clean 3x tele indoor cat portrait."
  },
  {
    file: "KfG_Original_V8_-_S20FE_Optimized.agc",
    title: "Kodak for Galaxy v8 \u2014 Boardwalk",
    subtitle: "6,559-key real Galaxy S20 FE 5G AGC 8.4 config paired with golden ocean sunset",
    category: "Film",
    author: "Kodak for Galaxy",
    sourceDeviceId: "galaxy-s20-fe",
    sourceRepo: "t.me \xB7 @KodakforGalaxy",
    photo: "/real-photos/tg3_s20fe_kfg_sunset.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real 6,559-key Galaxy S20 FE 5G (SM-G781B) AGC 8.4 config paired with an unedited golden-hour beach boardwalk HDR+ shot (f/1.8, ISO 41)."
  },
  // ── 16 REAL Telegram community (photo + .agc) pairs (Poco F3/F6/MIATOLL/13U) ──
  {
    file: "LI_T_MAX.agc",
    title: "LI\xD8T MAX \u2014 Cyan Facade",
    subtitle: "Real AGC 9.2 V13 config paired with 48 MP architectural shadow sample",
    category: "Natural",
    author: "Poco F3 Global Group",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_litmax_cyan_wall.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real BigKaka AGC 9.2 V13 config (1,740 keys, 3 embedded profiles including FOTO RAPIDA & ALTA CALIDAD) paired with its original unedited 8000x6000 HDR+ sample."
  },
  {
    file: "SwankyAgcTest.agc",
    title: "Swanky Sky Blue V1",
    subtitle: "Real MIATOLL AGC 8.4 V9.2 config paired with 48 MP mackerel sky capture",
    category: "Natural",
    author: "|| s\u1D21\u1D00\u0274\u1D0B\u028F ||",
    sourceDeviceId: "redmi-note-9-pro-max",
    sourceRepo: "t.me \xB7 MIATOLL Official Photography",
    photo: "/real-photos/tg_swanky1_clouds.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1197,
    description: "Real AGC 8.4 config with 11 embedded profiles (Aqua Sky, Sky Blue, Portrait, Macro, Dark Tone) paired with its original unedited Redmi Note 9 Pro Max sample."
  },
  {
    file: "JoqZ-AGC9.2v1-rc14lib_Alioth.agc",
    title: "JoqZ RC14 Snow Telephoto",
    subtitle: "Real AGC 9.2 V1 config paired with 92mm eq. red sedan in snow",
    category: "Film",
    author: "J0qZ / .nb",
    sourceDeviceId: "mi-note-10-pro",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_joqz1_red_snow_car.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real AGC 9.2 V1 RC14 lib config paired with an unedited 92mm telephoto Mi Note 10 Pro shot (f/2, 1/192s, ISO 88) forwarded from the Poco F3 Telegram group."
  },
  {
    file: "hac.agc",
    title: "hac \u2014 Snow Courtyard Night",
    subtitle: "575 KB real AGC 9.2 config (9,552 keys) paired with tungsten-on-snow shot",
    category: "Night",
    author: "\u0414\u043C\u0438\u0442\u0440\u0438\u0439",
    sourceDeviceId: "poco-f6",
    sourceRepo: "t.me \xB7 Poco F6 | Photography",
    photo: "/real-photos/tg_hac_snow_night.jpg",
    aspectRatio: "4 / 3",
    width: 1280,
    height: 960,
    description: "Massive 9,552-key real BigKaka AGC 9.2 config with 12 profiles (B/W Film, ZEISS, Leica, Ink Painting) posted directly in reply to this snowy night sample."
  },
  {
    file: "M24v12.agc",
    title: "M24 v12 \u2014 Mountain Lake Pier",
    subtitle: "Real Xiaomi 13 Ultra AGC 9.2 V7 config (Lightroom-finished sample)",
    category: "Film",
    author: "M_LIBS GCAM",
    sourceDeviceId: "xiaomi-13-ultra",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_m24v12_lake_pier.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 2,308-key AGC 9.2 V7 config paired with its 117mm telephoto Xiaomi 13 Ultra sample. EXIF honestly notes post-processing in Adobe Lightroom 9.2.2 (Android)."
  },
  {
    file: "Dr._Sombit_config_11.4.agc",
    title: "Dr. Sombit 11.4 \u2014 Milky Way",
    subtitle: "Real Poco F6 AGC 9.2 V13 config paired with 16s ISO 1742 night sky",
    category: "Night",
    author: "Dr. Sombit / MH Mynul",
    sourceDeviceId: "poco-f6",
    sourceRepo: "t.me \xB7 Poco F6 | Photography",
    photo: "/real-photos/tg_drsb114_milkyway.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real AGC 9.2 V13 config (11 profiles including Extremely low light, SB pixel, cinematic) paired with an unedited 16s exposure Poco F6 astrophotography frame."
  },
  {
    file: "SwankyAgcTestV2.agc",
    title: "Swanky Blue Hai Sky V2",
    subtitle: "Real MIATOLL AGC 8.4 config paired with sandstone colonnade sample",
    category: "Natural",
    author: "|| s\u1D21\u1D00\u0274\u1D0B\u028F ||",
    sourceDeviceId: "redmi-note-9-pro-max",
    sourceRepo: "t.me \xB7 MIATOLL Official Photography",
    photo: "/real-photos/tg_swanky2_colonnade.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Updated V2 of Swanky\u2019s MIATOLL AGC 8.4 config (11 profiles including Blue Hai Sky & Fire) paired with an unedited 6000x4500 HDR+ architectural shot."
  },
  {
    file: "Infinity_1.3_AGC_9.1.24_V13_1_.agc",
    title: "Ironhrt Infinity 1.3 (AGC 9.1)",
    subtitle: "Real Poco F3 AGC 9.1 V13 config paired with brick rooftop & palm sample",
    category: "Natural",
    author: "Ironhrt / Poco F3 Group",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_infinity13_rooftop.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real 2,151-key AGC 9.1 V13 config (12 profiles: Vibrant, Authentic, Authentic+, B&W) paired with an unedited 4000x3000 Poco F3 HDR+ frame."
  },
  {
    file: "Alioth_V1.5.agc",
    title: "Alioth V1.5 \u2014 Moonlit Palms",
    subtitle: "Real Poco F3 AGC 9.1 V13 config paired with unedited night sky sample",
    category: "Night",
    author: "Sakib",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_alioth15_moon_palms.jpg",
    aspectRatio: "3 / 4",
    width: 960,
    height: 1280,
    description: 'Real 2,185-key AGC 9.1 V13 config (10 profiles including Authentic | UW, B&W, Tender) posted with HDR+ Enhanced night sample ("Without Edit").'
  },
  {
    file: "ACE.agc",
    title: "ACE \u2014 Golden Hour Cats",
    subtitle: "Real Poco F3 AGC 9.1 V9 config paired with warm sunlit sample",
    category: "Portrait",
    author: "Md Saumik",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_ace_golden_cats.jpg",
    aspectRatio: "9 / 16",
    width: 720,
    height: 1280,
    description: "Real 1,779-key BigKaka AGC 9.1 V9 config (6 profiles: BW, Night, Colors, People, Neutral, MaxDetail) paired with its outdoor golden-hour album shot."
  },
  {
    file: "ACE.agc",
    title: "ACE \u2014 Macro Fly Detail",
    subtitle: "Real Poco F3 AGC 9.1 V9 config paired with outdoor macro sample",
    category: "Natural",
    author: "Md Saumik",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_ace_macro_fly.jpg",
    aspectRatio: "16 / 9",
    width: 1280,
    height: 720,
    description: "Second clean sample from the ACE.agc album posted in the Poco F3/K40/Mi 11X Telegram group showing fine wing iridescence and clean background rolloff."
  },
  {
    file: "ACE.agc",
    title: "ACE \u2014 Sunlit Kitten",
    subtitle: "Real Poco F3 AGC 9.1 V9 config paired with high-contrast sunlight sample",
    category: "Portrait",
    author: "Md Saumik",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_ace_kitten.jpg",
    aspectRatio: "9 / 16",
    width: 720,
    height: 1280,
    description: "Third clean frame from the ACE.agc Telegram album testing bright sunlight highlights and warm fur tones on Poco F3."
  },
  {
    file: "Dr._Sombit_config_11.9.agc",
    title: "Dr. Sombit 11.9 \u2014 2x Interior",
    subtitle: "Real Poco F6 AGC 9.2 V13 config paired with 2x zoom cockpit sample",
    category: "Natural",
    author: "Dr. Sombit / Tiago",
    sourceDeviceId: "poco-f6",
    sourceRepo: "t.me \xB7 Poco F6 | Photography",
    photo: "/real-photos/tg_drsb119_cockpit.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real AGC 9.2 V13 config (11 profiles including SB balanced, iphone cool, Low light & Indian skin tone) paired with an unedited Poco F6 2x interior frame."
  },
  {
    file: "JoqZ-AGCv9.2-V4-RC14_alioth.agc",
    title: "JoqZ RC14 V4 \u2014 Night Alley",
    subtitle: "Real Poco F3 AGC 9.2 V4 config paired with ISO 2406 low-light sample",
    category: "Night",
    author: "J0qZ / Mojj",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_joqz4_night_alley.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 856-key AGC 9.2 V4 RC14 lib config paired with an unedited ISO 2406 / 1/50s Poco F3 low-light frame posted in direct reply."
  },
  {
    file: "Agc8.8RC5Mod12mp.agc",
    title: "RC5 Mod 12MP \u2014 Park Color",
    subtitle: "258 KB real Poco F3 AGC 8.8 V4 config paired with daylight color sample",
    category: "Natural",
    author: "Mojj",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_rc5_park_bins.jpg",
    aspectRatio: "4 / 3",
    width: 1600,
    height: 1200,
    description: "Real 3,973-key AGC 8.8 RC5 Mod config (10 profiles: Daylight, Details, Fujichrome Velvia, Technicolor Cine) paired with an unedited Poco F3 daylight sample."
  },
  {
    file: "Ironhrt_Infinity_V1.1_AGC8.8V5.1.agc",
    title: "Ironhrt Infinity 1.1 \u2014 Tungsten",
    subtitle: "Real Poco F3 AGC 8.8 V5.1 config paired with ISO 2400 indoor sample",
    category: "Night",
    author: "\u0414\u0430\u043D\u044F",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    photo: "/real-photos/tg_ironhrt11_mug_plant.jpg",
    aspectRatio: "3 / 4",
    width: 1200,
    height: 1600,
    description: "Real 814-key AGC 8.8 V5.1 config paired with an EXIF-transposed ISO 2400 indoor warm tungsten capture from Poco F3."
  },
  // ── Paired with REAL clean unwatermarked GitHub GCam photos (1532x2048) ──
  {
    file: "cajamarca_noche_lmc88.xml",
    title: "Cajamarca Noche V9 (Sunset)",
    subtitle: "Real LMC 8.8 Beta YUV config paired with unedited sunset courtyard sample",
    category: "Night",
    author: "josuevargasvargas79-lab",
    sourceDeviceId: "redmi-note-13-pro",
    sourceRepo: "github.com/josuevargasvargas79-lab/lmc-cajamarca-noche",
    portOverride: "lmc-8.4",
    photo: "/real-photos/cajamarca_atardecer.jpg",
    aspectRatio: "3 / 4",
    width: 1532,
    height: 2048,
    description: "Real community LMC 8.8 YUV XML (1,972 keys) paired with its original unwatermarked sunset sample photo from the repository."
  },
  {
    file: "cajamarca_noche_lmc88.xml",
    title: "Cajamarca Noche V9 (Overcast)",
    subtitle: "Real LMC 8.8 Beta YUV config paired with cloudy-sky daylight sample",
    category: "Natural",
    author: "josuevargasvargas79-lab",
    sourceDeviceId: "redmi-note-13-pro",
    sourceRepo: "github.com/josuevargasvargas79-lab/lmc-cajamarca-noche",
    portOverride: "lmc-8.4",
    photo: "/real-photos/cajamarca_nublado.jpg",
    aspectRatio: "3 / 4",
    width: 1532,
    height: 2048,
    description: "Real community LMC 8.8 YUV XML tested under flat overcast clouds and green foliage (original unwatermarked capture)."
  },
  {
    file: "cajamarca_noche_lmc88.xml",
    title: "Cajamarca Noche V9 (Tree Walkway)",
    subtitle: "Real LMC 8.8 Beta YUV config paired with wet-brick afternoon sample",
    category: "Natural",
    author: "josuevargasvargas79-lab",
    sourceDeviceId: "redmi-note-13-pro",
    sourceRepo: "github.com/josuevargasvargas79-lab/lmc-cajamarca-noche",
    portOverride: "lmc-8.4",
    photo: "/real-photos/cajamarca_arbolado.jpg",
    aspectRatio: "3 / 4",
    width: 1532,
    height: 2048,
    description: "Real community LMC 8.8 YUV XML tested on wet brick pavement and canopy shadows (original unwatermarked capture)."
  },
  // ── Real Telegram/GitHub .agc & .xml configs (config-only spec sheets) ──
  {
    file: "AGC9.6V3_Jason__.agc",
    title: "Jason AGC 9.6 V3 (14 Ultra)",
    subtitle: "383 KB real Xiaomi 14 Ultra AGC 9.6 config (6,808 keys, 12 profiles)",
    category: "Film",
    author: "Jason",
    sourceDeviceId: "xiaomi-14-ultra",
    sourceRepo: "t.me \xB7 @Xiaomi14UltraPhotography",
    description: "Real 6,808-key Xiaomi 14 Ultra AGC 9.6 config (12 profiles). Sample omitted because nearby posts had Xiaomi/Leica watermark bars."
  },
  {
    file: "Carlos_V9_AGC_9.2_OP12.agc",
    title: "Carlos V9 (OnePlus 12)",
    subtitle: "166 KB real OnePlus 12 AGC 9.2 config (2,678 keys, 6 profiles)",
    category: "Natural",
    author: "Carlos",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "t.me \xB7 @OP12Gcam"
  },
  {
    file: "New_for_OPPO_and_OnePlus_.agc",
    title: "Bnnn92 (OPPO / OnePlus 12)",
    subtitle: "91 KB real AGC 9.2 V13 config (1,537 keys, 8 profiles)",
    category: "Night",
    author: "\u{1F48E} SF\u{1F48E}",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "t.me \xB7 @OP12Gcam",
    description: "Real 1,537-key AGC 9.2 config for OPPO & OnePlus flagships. Sample omitted because the original neon photo carried a Leica/OnePlus watermark bar."
  },
  {
    file: "over_noise_2026_v_2.4.agc",
    title: "over_noise 2026 v2.4 (S24U)",
    subtitle: "81 KB real Galaxy S24 Ultra AGC config (1,216 keys)",
    category: "Natural",
    author: "\u0415\u0432\u0433\u0435\u043D\u0438\u0439 \u0418\u0432\u0430\u043D\u043E\u0432\u0438\u0447",
    sourceDeviceId: "galaxy-s24-ultra",
    sourceRepo: "t.me \xB7 @gcam_javasabr"
  },
  {
    file: "POCO_F3_AGC_24_Megapixels_.agc",
    title: "POCO F3 AGC 24MP (LUT Config)",
    subtitle: "137 KB real Telegram AGC 9.1 V14 config (2,199 keys, 6 LUT profiles)",
    category: "Portrait",
    author: "Zeeshan Anjum",
    sourceDeviceId: "poco-f3",
    sourceRepo: "t.me \xB7 Poco F3/K40/Mi 11x Global Photography",
    description: "Real 2,199-key AGC 9.1 V14 config (LUT+HighDynamics, LUT+LowDynamics, LUT+UltraDetails). Sample image omitted because the original post had a Leica watermark banner."
  },
  {
    file: "oneplus_valcarona_agc92.agc",
    title: "Valcarona AGC 9.2 V1.1.2",
    subtitle: "535 KB real OnePlus AGC 9.2 config (8,970 keys)",
    category: "Film",
    author: "abdul-hubbali",
    sourceDeviceId: "oneplus-13r",
    sourceRepo: "github.com/abdul-hubbali/Gcam-Config",
    portOverride: "agc-9.2"
  },
  {
    file: "oneplus13r_volcarona.xml",
    title: "Volcarona OnePlus 13R 3.3",
    subtitle: "277 KB real OnePlus 13R XML config (4,490 keys)",
    category: "Natural",
    author: "abdul-hubbali",
    sourceDeviceId: "oneplus-13r",
    sourceRepo: "github.com/abdul-hubbali/Gcam-Config",
    portOverride: "agc-9.1"
  },
  {
    file: "xiaomi12x_hasselblad_agc84.agc",
    title: "Hasselblad AGC 8.4 (12X)",
    subtitle: "197 KB real BigKaka AGC 8.4 Hasselblad-tuned config (3,278 keys)",
    category: "Film",
    author: "XCroatoanX",
    sourceDeviceId: "xiaomi-13",
    sourceRepo: "github.com/XCroatoanX/psyche_gcam_configs_library",
    portOverride: "agc-8.4"
  },
  {
    file: "xiaomi12x_art_agc84.agc",
    title: "ART AGC 8.4 (High-Contrast)",
    subtitle: "Real BigKaka AGC 8.4 artistic high-contrast config (442 keys)",
    category: "Film",
    author: "XCroatoanX",
    sourceDeviceId: "xiaomi-13",
    sourceRepo: "github.com/XCroatoanX/psyche_gcam_configs_library",
    portOverride: "agc-8.4"
  },
  {
    file: "xiaomi12x_argo_lmc84.xml",
    title: "ARGO PRO LMC 8.4 v2.0",
    subtitle: "167 KB real LMC 8.4 R17 config (3,079 keys)",
    category: "Natural",
    author: "XCroatoanX",
    sourceDeviceId: "xiaomi-13",
    sourceRepo: "github.com/XCroatoanX/psyche_gcam_configs_library",
    portOverride: "lmc-8.4-r17"
  },
  {
    file: "xiaomi12x_hasselblad_lmc84.xml",
    title: "Hasselblad PRO LMC 8.4 v2.0",
    subtitle: "170 KB real LMC 8.4 R17 Hasselblad profile (3,080 keys)",
    category: "Film",
    author: "XCroatoanX",
    sourceDeviceId: "xiaomi-13",
    sourceRepo: "github.com/XCroatoanX/psyche_gcam_configs_library",
    portOverride: "lmc-8.4-r17"
  },
  {
    file: "xiaomi12x_bsg89.xml",
    title: "BSG 8.9 Xiaomi 12X",
    subtitle: "Real BSG MGC 8.9 XML config (576 keys)",
    category: "Natural",
    author: "XCroatoanX",
    sourceDeviceId: "xiaomi-13",
    sourceRepo: "github.com/XCroatoanX/psyche_gcam_configs_library",
    portOverride: "bsg-8.9"
  },
  {
    file: "xiaomi12x_sgcam84.xml",
    title: "SGCam 8.4 Xiaomi 12X",
    subtitle: "140 KB real Shamim SGCam 8.4 XML (2,332 keys)",
    category: "Natural",
    author: "XCroatoanX",
    sourceDeviceId: "xiaomi-13",
    sourceRepo: "github.com/XCroatoanX/psyche_gcam_configs_library",
    portOverride: "sgcam-8.4"
  },
  {
    file: "xiaomi13t_agc91.agc",
    title: "Xiaomi 13T AGC 9.1",
    subtitle: "Real BigKaka AGC 9.1 config by mriscoc (563 keys)",
    category: "Natural",
    author: "mriscoc",
    sourceDeviceId: "xiaomi-14",
    sourceRepo: "github.com/mriscoc/GCAM-XML-AGC",
    portOverride: "agc-9.1"
  },
  {
    file: "xiaomi13t_mgc91.xml",
    title: "Xiaomi 13T BSG MGC 9.1",
    subtitle: "Real BSG MGC 9.1 config by mriscoc (343 keys)",
    category: "Natural",
    author: "mriscoc",
    sourceDeviceId: "xiaomi-14",
    sourceRepo: "github.com/mriscoc/GCAM-XML-AGC",
    portOverride: "bsg-9.2"
  },
  {
    file: "nubia_z80u_agc.agc",
    title: "Nubia Z80U AGC (VT)",
    subtitle: "Real 4PDA community AGC config (547 keys)",
    category: "Natural",
    author: "xvt123ai",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "github.com/xvt123ai/nubia_z80ultra_gcam",
    portOverride: "agc-9.1"
  },
  {
    file: "nubia_z80u_lmc.xml",
    title: "Nubia Z80U DCG/ISZ LMC",
    subtitle: "Real LMC XML tuned for DCG & in-sensor zoom (620 keys)",
    category: "Natural",
    author: "xvt123ai",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "github.com/xvt123ai/nubia_z80ultra_gcam",
    portOverride: "lmc-8.4"
  },
  {
    file: "nubia_z80u_mgc.xml",
    title: "Nubia Z80U BSG MGC (VT)",
    subtitle: "92 KB real BSG MGC XML config (1,394 keys)",
    category: "Natural",
    author: "xvt123ai",
    sourceDeviceId: "oneplus-12",
    sourceRepo: "github.com/xvt123ai/nubia_z80ultra_gcam",
    portOverride: "bsg-9.2"
  },
  {
    file: "redmi_k60pro_agc92.agc",
    title: "Redmi K60 Pro AGC 9.2 MaxQ",
    subtitle: "Real minimal BigKaka AGC 9.2 config (socrates)",
    category: "Natural",
    author: "yasin-yildirim-statistics",
    sourceDeviceId: "poco-f5",
    sourceRepo: "github.com/yasin-yildirim-statistics/Redmi-K60-Pro-GCam-Config",
    portOverride: "agc-9.2"
  },
  {
    file: "redmi_k60pro_mgc96.xml",
    title: "Redmi K60 Pro BSG MGC 9.6",
    subtitle: "Real BSG MGC Max Quality XML (socrates, 141 keys)",
    category: "Natural",
    author: "yasin-yildirim-statistics",
    sourceDeviceId: "poco-f5",
    sourceRepo: "github.com/yasin-yildirim-statistics/Redmi-K60-Pro-GCam-Config",
    portOverride: "bsg-9.2"
  },
  {
    file: "nothing3_mgc.xml",
    title: "theCudgel Nothing (3) MGC",
    subtitle: "Real BSG MGC config for Nothing flagship (421 keys)",
    category: "Natural",
    author: "dieKeuleCT",
    sourceDeviceId: "nothing-phone-2",
    sourceRepo: "github.com/dieKeuleCT/gcam-configs",
    portOverride: "bsg-9.2"
  },
  {
    file: "arcam_aqua_moody.xml",
    title: "Aqua Moody Blue (ARCam)",
    subtitle: "150 KB real universal LMC/ARCam XML (2,783 keys)",
    category: "Film",
    author: "ardevcraft",
    sourceDeviceId: "poco-f6",
    sourceRepo: "github.com/ardevcraft/ARCam-Universal",
    portOverride: "lmc-8.4"
  },
  {
    file: "arcam_cinematic_nature.xml",
    title: "Cinematic Nature Plus",
    subtitle: "145 KB real universal LMC/ARCam XML (2,698 keys)",
    category: "Film",
    author: "ardevcraft",
    sourceDeviceId: "poco-f6",
    sourceRepo: "github.com/ardevcraft/ARCam-Universal",
    portOverride: "lmc-8.4"
  },
  {
    file: "arcam_dslr_plus.xml",
    title: "DSLR Plus (ARCam)",
    subtitle: "150 KB real universal LMC/ARCam XML (2,777 keys)",
    category: "Portrait",
    author: "ardevcraft",
    sourceDeviceId: "poco-f6",
    sourceRepo: "github.com/ardevcraft/ARCam-Universal",
    portOverride: "lmc-8.4"
  },
  {
    file: "arcam_night_station.xml",
    title: "Night Station (ARCam)",
    subtitle: "150 KB real universal LMC/ARCam night XML (2,780 keys)",
    category: "Night",
    author: "ardevcraft",
    sourceDeviceId: "poco-f6",
    sourceRepo: "github.com/ardevcraft/ARCam-Universal",
    portOverride: "lmc-8.4"
  },
  {
    file: "swaybg_binku.xml",
    title: "Binku Universal Config",
    subtitle: "326 KB real community XML (2,466 keys)",
    category: "Natural",
    author: "swaybg",
    sourceDeviceId: "oneplus-12r",
    sourceRepo: "github.com/swaybg/gcam-configs",
    portOverride: "sgcam-8.5"
  }
];
async function seedDatabase(db) {
  if (process.env.FORCE_SEED !== "1") {
    const [portCnt, devCnt, presetCnt] = await Promise.all([
      db.get("SELECT COUNT(*) as c FROM ports"),
      db.get("SELECT COUNT(*) as c FROM devices"),
      db.get("SELECT COUNT(*) as c FROM presets")
    ]);
    if (Number(portCnt?.c ?? 0) >= GCAM_PORTS.length && Number(devCnt?.c ?? 0) >= DEVICE_CATALOG.length && Number(presetCnt?.c ?? 0) >= REAL_CONFIGS.length) {
      return;
    }
  }
  const insertPortSql = `
    INSERT INTO ports (
      id, name, developer, version, extension, root_tag, value_format,
      supports_lut, xml_folder_template, import_hint, min_android, download_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `;
  for (const p of GCAM_PORTS) {
    await db.run(insertPortSql, [
      p.id,
      p.name,
      p.developer,
      p.version,
      p.extension,
      p.rootTag,
      p.valueFormat,
      p.supportsLut ? 1 : 0,
      p.xmlFolderTemplate,
      p.importHint,
      p.minAndroid,
      p.downloadUrl
    ]);
  }
  const insertDeviceSql = `
    INSERT INTO devices (
      id, name, brand, codename, release_year, sensor, sensor_family,
      sensor_size, isp_family, soc, recommended_port, supported_ports_json,
      aux_ids_json, aux_topology, noise_model_key, awb_model,
      interface_device, black_level, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `;
  for (const d of DEVICE_CATALOG) {
    await db.run(insertDeviceSql, [
      d.id,
      d.name,
      d.brand,
      d.codename,
      d.releaseYear,
      d.sensor,
      d.sensorFamily,
      d.sensorSize,
      d.ispFamily,
      d.soc,
      d.recommendedPort,
      JSON.stringify(d.supportedPorts),
      JSON.stringify(d.auxIds),
      d.auxTopology,
      d.noiseModelKey,
      d.awbModel,
      d.interfaceDevice,
      d.blackLevel,
      d.notes
    ]);
  }
  const publicDir = path3.resolve(process.cwd(), "public");
  const distDir = path3.resolve(process.cwd(), "dist");
  const assetRoot = fs3.existsSync(path3.join(publicDir, "real-configs")) ? publicDir : distDir;
  const configDir = path3.join(assetRoot, "real-configs");
  const deviceMap = new Map(DEVICE_CATALOG.map((d) => [d.id, d]));
  const exifManifestPath = path3.join(assetRoot, "real-photos", "telegram-exif.json");
  const exifManifest = fs3.existsSync(exifManifestPath) ? JSON.parse(fs3.readFileSync(exifManifestPath, "utf8")) : {};
  const insertPresetSql = `
    INSERT INTO presets (
      id, slug, title, subtitle, category, style_cluster, author, user_id,
      version, port_id, port_name, source_device_id, compatibility_json,
      downloads, updated_at, aspect_ratio, width, height, before_src,
      after_src, description, tags_json, exif_json, curve_json,
      params_json, look_keys_json, look_vector_json, lut_reference, raw_config_filename
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'real', ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `;
  for (let idx = 0; idx < REAL_CONFIGS.length; idx++) {
    const meta = REAL_CONFIGS[idx];
    const filePath = path3.join(configDir, meta.file);
    if (!fs3.existsSync(filePath)) continue;
    const xmlText = fs3.readFileSync(filePath, "utf8");
    const parsed = parseGcamConfig(xmlText, meta.file);
    const portSpec = getPortByIdOrName(meta.portOverride || parsed.detectedPort);
    const device = deviceMap.get(meta.sourceDeviceId) ?? DEVICE_CATALOG[0];
    const siblings = poolCompatibleDevices(device, DEVICE_CATALOG).filter((m) => m.matchTier === "exact-sensor").map((m) => m.device.name);
    const compatibility = Array.from(/* @__PURE__ */ new Set([device.name, ...siblings]));
    const id = `${meta.file.replace(/\.(xml|agc)$/i, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${idx}`;
    const lookCount = Object.keys(parsed.lookKeys).length;
    const hwCount = Object.keys(parsed.hardwareKeys).length;
    const sampleLookKeys = {};
    const paramList = [];
    for (const [k, v] of Object.entries(parsed.lookKeys)) {
      if (Object.keys(sampleLookKeys).length < 40 && v && v !== "Off (as in library)") {
        sampleLookKeys[k] = v;
      }
      if (paramList.length < 8 && v && v !== "Off (as in library)" && v !== "0") {
        paramList.push({
          key: k,
          xmlTag: k,
          label: k.replace(/^(lib_|pref_|tun_)/i, "").replace(/_key$/i, "").replace(/_/g, " "),
          stock: "lib",
          preset: v.length > 16 ? `${v.slice(0, 14)}\u2026` : v
        });
      }
    }
    const description = meta.description || `Real community ${portSpec.extension.toUpperCase()} config from ${meta.sourceRepo}. Parsed ${parsed.totalKeys.toLocaleString()} total keys (${lookCount.toLocaleString()} look, ${hwCount.toLocaleString()} hardware isolated, ${parsed.unsafeKeys.length} quarantined). Original file downloadable at /real-configs/${meta.file}.`;
    const isTelegram = meta.sourceRepo.startsWith("t.me");
    const photoBase = meta.photo ? path3.basename(meta.photo) : null;
    const realExif = photoBase ? exifManifest[photoBase] ?? null : null;
    const exifFlags = [`Source: ${meta.sourceRepo}`, `${parsed.totalKeys} parsed keys`];
    if (parsed.profiles.length > 0) {
      exifFlags.push(`Profiles: ${parsed.profiles.slice(0, 4).join(", ")}${parsed.profiles.length > 4 ? ` (+${parsed.profiles.length - 4})` : ""}`);
    }
    if (realExif?.editedExternally && realExif.software) {
      exifFlags.push(`Post-processed: ${realExif.software}`);
    }
    if (meta.photo && !realExif) {
      exifFlags.push("No EXIF metadata embedded in sample photo.");
    }
    if (!parsed.hasExplicitCurve) {
      exifFlags.push("Tone curve preview estimated from libpatcher keys.");
    }
    const tags = [
      isTelegram ? "telegram" : "github",
      portSpec.extension.slice(1),
      `${parsed.totalKeys} keys`,
      ...parsed.profiles.length > 0 ? [`${parsed.profiles.length} profiles`] : [],
      ...realExif?.editedExternally ? ["lightroom-edited"] : meta.photo ? ["sooc"] : []
    ];
    await db.run(insertPresetSql, [
      id,
      id,
      meta.title,
      meta.subtitle,
      meta.category,
      parsed.styleCluster,
      meta.author,
      portSpec.id,
      portSpec.name,
      device.id,
      JSON.stringify(compatibility),
      isTelegram ? "Telegram import" : "GitHub import",
      meta.aspectRatio || "4 / 3",
      meta.width || 1200,
      meta.height || 900,
      meta.photo || "",
      meta.photo || "",
      description,
      JSON.stringify(tags),
      JSON.stringify({
        device: realExif?.device || device.name,
        sensor: device.sensor,
        focalLength: realExif?.focalLength || "\u2014",
        aperture: realExif?.aperture || "\u2014",
        shutter: realExif?.shutter || "\u2014",
        iso: realExif?.iso || "\u2014",
        port: portSpec.name,
        verified: Boolean(realExif && !realExif.editedExternally),
        flags: exifFlags
      }),
      JSON.stringify(parsed.curve),
      JSON.stringify(paramList),
      JSON.stringify(sampleLookKeys),
      JSON.stringify(parsed.lookVector),
      parsed.lutReference,
      `/real-configs/${meta.file}`
    ]);
  }
}
if (process.argv[1]?.includes("seed")) {
  ;
  (async () => {
    const db = await getDbClient();
    await seedDatabase(db);
    const [portCnt, devCnt, presetCnt, photoCnt] = await Promise.all([
      db.get("SELECT COUNT(*) as c FROM ports"),
      db.get("SELECT COUNT(*) as c FROM devices"),
      db.get("SELECT COUNT(*) as c FROM presets"),
      db.get("SELECT COUNT(*) as c FROM presets WHERE after_src != ''")
    ]);
    console.log(`Seeded real database (${db.dialect}):`, {
      ports: Number(portCnt?.c ?? 0),
      devices: Number(devCnt?.c ?? 0),
      presets: Number(presetCnt?.c ?? 0),
      withRealPhoto: Number(photoCnt?.c ?? 0)
    });
    await db.close();
  })().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
}

// server/domain/exif.ts
import exifr from "exifr";
var EDIT_SOFTWARE_PATTERNS = [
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
  /polarr/i
];
function formatShutter(exposureTime) {
  const t = Number(exposureTime);
  if (!Number.isFinite(t) || t <= 0) return null;
  if (t >= 1) return `${t.toFixed(1)}s`;
  return `1/${Math.round(1 / t)}s`;
}
async function extractSampleExif(buffer, expectedDeviceName) {
  try {
    const data = await exifr.parse(buffer, {
      pick: [
        "Make",
        "Model",
        "FocalLengthIn35mmFormat",
        "FocalLength",
        "FNumber",
        "ExposureTime",
        "ISO",
        "Software"
      ]
    });
    if (!data || typeof data !== "object") {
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
        flags: ["No EXIF metadata embedded (likely stripped by messaging app or screenshot)."]
      };
    }
    const make = typeof data.Make === "string" ? data.Make.trim() : "";
    const model = typeof data.Model === "string" ? data.Model.trim() : "";
    const device = [make, model].filter(Boolean).join(" ").trim() || null;
    const software = typeof data.Software === "string" ? data.Software.trim() : null;
    const focalRaw = Number(data.FocalLengthIn35mmFormat ?? data.FocalLength);
    const focalLength = Number.isFinite(focalRaw) && focalRaw > 0 ? `${Math.round(focalRaw)}mm eq.` : null;
    const fnum = Number(data.FNumber);
    const aperture = Number.isFinite(fnum) && fnum > 0 ? `f/${fnum}` : null;
    const shutter = formatShutter(data.ExposureTime);
    const isoRaw = Number(data.ISO);
    const iso = Number.isFinite(isoRaw) && isoRaw > 0 ? String(Math.round(isoRaw)) : null;
    const flags = [];
    const editedExternally = Boolean(
      software && EDIT_SOFTWARE_PATTERNS.some((p) => p.test(software))
    );
    if (editedExternally) {
      flags.push(`Post-processing software detected: "${software}"`);
    }
    if (expectedDeviceName && device) {
      const exp = expectedDeviceName.toLowerCase();
      const got = device.toLowerCase();
      const firstWordMatch = exp.split(/\s+/).some((tok) => tok.length > 2 && got.includes(tok));
      if (!firstWordMatch) {
        flags.push(`Device mismatch: photo EXIF says "${device}", preset expects "${expectedDeviceName}".`);
      }
    }
    const verified = Boolean(device) && !editedExternally && flags.length === 0;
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
      flags
    };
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
      flags: ["Could not decode EXIF header from uploaded image."]
    };
  }
}

// server/domain/gcamMerger.ts
function escapeXml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}
var KEY_TO_AGC_MAP = {
  lib_sharpness_key: "sharp_gain_micro",
  lib_saturation_key: "tun_col_sat_par_1",
  lib_contrast_key: "tun_col_sat_par_2",
  lib_awb_warmth_key: "cg3",
  lib_green_sat_key: "cf1"
};
var KEY_TO_BSG_MAP = {
  sharp_gain_micro: "lib_sharpness_key",
  tun_col_sat_par_1: "pref_lib_saturation_key",
  lib_saturation_key: "pref_lib_saturation_key",
  tun_col_sat_par_2: "lib_contrast_key"
};
function isHardwareLeakKey(key) {
  return /aux|camera_?id|lens_?id|stream_?config|opmode|noise_?model|black_?level|raw_?format|interface_?device|pref_interface_key|pref_device_model|pref_sensor|hardware_?level|pref_awb_model|pref_hdr_model/i.test(
    key
  );
}
function translateLookKey(key, targetPort) {
  if (targetPort.startsWith("agc")) {
    return KEY_TO_AGC_MAP[key] ?? key;
  }
  if (targetPort === "bsg-9.2") {
    return KEY_TO_BSG_MAP[key] ?? key;
  }
  if (key === "sharp_gain_micro") return "lib_sharpness_key";
  if (key === "tun_col_sat_par_1" || key === "pref_lib_saturation_key") return "lib_saturation_key";
  if (key === "tun_col_sat_par_2") return "lib_contrast_key";
  return key;
}
function formatAttrEntry(key, value) {
  const safeKey = escapeXml(key);
  const trimmed = value.trim();
  if (/^(true|false)$/i.test(trimmed)) {
    return `    <boolean name="${safeKey}" value="${trimmed.toLowerCase()}" />`;
  }
  if (/^-?\d+$/.test(trimmed)) {
    return `    <int name="${safeKey}" value="${trimmed}" />`;
  }
  if (/^-?\d+\.\d+$/.test(trimmed)) {
    return `    <float name="${safeKey}" value="${trimmed}" />`;
  }
  return `    <string name="${safeKey}">${escapeXml(trimmed)}</string>`;
}
function mergePresetForDevice(preset, device, requestedPortId) {
  const targetPort = getPortByIdOrName(requestedPortId || device.recommendedPort);
  const sourcePortSpec = preset.sourcePortId ? getPortByIdOrName(preset.sourcePortId) : getPortByIdOrName(preset.sourcePort);
  const samePortFamily = targetPort.id === sourcePortSpec.id || targetPort.id.startsWith("agc") && sourcePortSpec.id.startsWith("agc");
  const curveString = preset.curve.map((p) => `${p.x.toFixed(3)}:${p.y.toFixed(3)}`).join(",");
  const strippedHardwareKeys = [];
  const safeLookEntries = {};
  for (const [rawKey, rawValue] of Object.entries(preset.lookKeys)) {
    if (isHardwareLeakKey(rawKey)) {
      strippedHardwareKeys.push(rawKey);
      continue;
    }
    const mappedKey = samePortFamily ? rawKey : translateLookKey(rawKey, targetPort.id);
    safeLookEntries[mappedKey] = rawValue;
  }
  const preservedLookKeyCount = Object.keys(safeLookEntries).length;
  const filename = `${preset.slug}_${device.id}${targetPort.extension}`;
  const installPath = `${targetPort.xmlFolderTemplate}${filename}`;
  if (targetPort.valueFormat === "attr") {
    const lookXml2 = Object.entries(safeLookEntries).map(([k, v]) => formatAttrEntry(k, v)).join("\n");
    const curveLine2 = preset.hasExplicitCurve && !("lib_tone_curve_points" in safeLookEntries) ? `
    <string name="lib_tone_curve_points">${escapeXml(curveString)}</string>` : "";
    const lutLines = preset.lutReference && !("lut_filename" in safeLookEntries) ? `
    <boolean name="pref_lut_enable" value="true" />
    <string name="lut_filename">${escapeXml(preset.lutReference)}</string>` : "";
    const content2 = `<?xml version="1.0" encoding="utf-8"?>
<!--
  Generated by Tonal Deterministic Config Merger
  Look Preset : ${escapeXml(preset.title)} (${escapeXml(preset.version)}) by @${escapeXml(preset.author)}
  Source Port : ${escapeXml(preset.sourcePort)}
  Target Phone: ${escapeXml(device.name)} (${escapeXml(device.sensor)})
  Target Port : ${escapeXml(targetPort.name)}
  Look Keys   : ${preservedLookKeyCount} preserved (${strippedHardwareKeys.length} hardware keys stripped)
  Install To  : ${escapeXml(installPath)}
-->
<set>
    <!-- Target Hardware Reference (never transplanted from source device) -->
    <string name="pref_device_model_key">${escapeXml(device.name)}</string>
    <string name="pref_sensor_key">${escapeXml(device.sensor)}</string>
    <string name="pref_interface_key">${escapeXml(device.interfaceDevice)}</string>
    <string name="pref_noise_model_key">${escapeXml(device.noiseModelKey)}</string>
    <string name="pref_awb_model_key">${escapeXml(device.awbModel)}</string>${curveLine2}${lutLines}
${lookXml2}
</set>
`;
    return {
      filename,
      contentType: "application/xml; charset=utf-8",
      targetPort,
      content: content2,
      strippedHardwareKeys,
      preservedLookKeyCount,
      installPath
    };
  }
  const lookXml = Object.entries(safeLookEntries).map(([k, v]) => `    <string name="${escapeXml(k)}">${escapeXml(v)}</string>`).join("\n");
  const teleLine = device.auxIds.telephoto ? `    <string name="pref_aux_tele_id_key">${escapeXml(device.auxIds.telephoto)}</string>
` : "";
  const periLine = device.auxIds.periscope ? `    <string name="pref_aux_periscope_id_key">${escapeXml(device.auxIds.periscope)}</string>
` : "";
  const curveLine = preset.hasExplicitCurve && !("lib_tone_curve_points" in safeLookEntries) ? `    <string name="lib_tone_curve_points">${escapeXml(curveString)}</string>
` : "";
  const content = `<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<!--
  Generated by Tonal Deterministic Config Merger
  Look Preset : ${escapeXml(preset.title)} (${escapeXml(preset.version)}) by @${escapeXml(preset.author)}
  Source Port : ${escapeXml(preset.sourcePort)}
  Target Phone: ${escapeXml(device.name)} (${escapeXml(device.sensor)})
  Target Port : ${escapeXml(targetPort.name)}
  Look Keys   : ${preservedLookKeyCount} preserved (${strippedHardwareKeys.length} hardware keys stripped)
  Install To  : ${escapeXml(installPath)}
-->
<map>
    <!-- Verified Target Hardware Template (Never Transplanted) -->
    <string name="pref_device_model_key">${escapeXml(device.name)}</string>
    <string name="pref_sensor_key">${escapeXml(device.sensor)}</string>
    <string name="pref_interface_key">${escapeXml(device.interfaceDevice)}</string>
    <string name="pref_aux_main_id_key">${escapeXml(device.auxIds.main)}</string>
    <string name="pref_aux_uw_id_key">${escapeXml(device.auxIds.ultrawide)}</string>
${teleLine}${periLine}    <string name="pref_noise_model_key">${escapeXml(device.noiseModelKey)}</string>
    <string name="pref_awb_model_key">${escapeXml(device.awbModel)}</string>
    <string name="pref_blacklevel_key">${escapeXml(device.blackLevel)}</string>

    <!-- Transplanted Look Vector -->
${curveLine}${lookXml}
</map>
`;
  return {
    filename,
    contentType: "application/xml; charset=utf-8",
    targetPort,
    content,
    strippedHardwareKeys,
    preservedLookKeyCount,
    installPath
  };
}

// server/storage/adapter.ts
import crypto2 from "node:crypto";
import fs4 from "node:fs/promises";
import path4 from "node:path";
function getStorageRoot() {
  const envDir = process.env.UPLOAD_DIR?.trim();
  if (envDir) return path4.resolve(envDir);
  if (process.env.VERCEL) return path4.resolve("/tmp", "tonal-uploads");
  return path4.resolve(process.cwd(), "server", "storage");
}
var ALLOWED_EXTENSIONS = /* @__PURE__ */ new Set([
  ".xml",
  ".agc",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp"
]);
function sanitizeUploadFilename(original) {
  const base = path4.basename(original).replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = path4.extname(base).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file extension "${ext || "(none)"}". Allowed: .xml, .agc, .jpg, .png, .webp`);
  }
  const id = crypto2.randomBytes(8).toString("hex");
  const stem = base.slice(0, Math.max(1, base.length - ext.length)).slice(0, 48);
  return `${Date.now()}-${id}-${stem}${ext}`;
}
function resolveSafeStoragePath(filename) {
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    throw new Error("Invalid storage filename.");
  }
  const root = getStorageRoot();
  const full = path4.resolve(root, filename);
  if (!full.startsWith(root + path4.sep)) {
    throw new Error("Path traversal rejected.");
  }
  return full;
}
async function ensureStorageDir() {
  await fs4.mkdir(getStorageRoot(), { recursive: true });
}
async function saveUploadedFile(originalName, bytes, maxBytes = 12 * 1024 * 1024) {
  if (bytes.byteLength === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (bytes.byteLength > maxBytes) {
    throw new Error(`File exceeds maximum size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
  }
  await ensureStorageDir();
  const key = sanitizeUploadFilename(originalName);
  const full = resolveSafeStoragePath(key);
  await fs4.writeFile(full, bytes);
  return {
    key,
    publicUrl: `/api/uploads/${key}`,
    size: bytes.byteLength
  };
}
async function readStoredFile(filename) {
  const full = resolveSafeStoragePath(filename);
  const bytes = await fs4.readFile(full);
  const ext = path4.extname(filename).toLowerCase();
  const contentType = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "application/xml; charset=utf-8";
  return { bytes, contentType };
}
function createPresignPlan(filename, contentType) {
  const key = sanitizeUploadFilename(filename);
  const r2Bucket = process.env.R2_BUCKET;
  const r2Endpoint = process.env.R2_PUBLIC_URL;
  if (r2Bucket && r2Endpoint) {
    return {
      mode: "r2",
      key,
      uploadUrl: `${r2Endpoint.replace(/\/$/, "")}/${key}`,
      publicUrl: `${r2Endpoint.replace(/\/$/, "")}/${key}`,
      method: "PUT",
      headers: { "Content-Type": contentType },
      expiresInSeconds: 300,
      note: "Configure AWS Signature V4 signing using R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY in production."
    };
  }
  return {
    mode: "local",
    key,
    uploadUrl: "/api/presets",
    publicUrl: `/api/uploads/${key}`,
    method: "POST",
    headers: {},
    expiresInSeconds: 300,
    note: "Local persistent disk storage active (set R2_BUCKET + R2_PUBLIC_URL for Cloudflare R2)."
  };
}

// server/app.ts
function rowToDevice(r) {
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
    notes: r.notes
  };
}
function formatDownloads(n) {
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(n);
}
function rowToPreset(r, includeRawKeys = true) {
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
    compatibility: JSON.parse(r.compatibility_json),
    downloadsCount: Number(r.downloads),
    downloads: formatDownloads(Number(r.downloads)),
    updatedAt: r.updated_at,
    aspectRatio: r.aspect_ratio,
    width: Number(r.width),
    height: Number(r.height),
    beforeSrc: r.before_src,
    afterSrc: r.after_src,
    description: r.description,
    tags: JSON.parse(r.tags_json),
    exif: JSON.parse(r.exif_json),
    curve: JSON.parse(r.curve_json),
    params: JSON.parse(r.params_json),
    rawLibpatcher: includeRawKeys && r.look_keys_json ? JSON.parse(r.look_keys_json) : {},
    lookVector: JSON.parse(r.look_vector_json),
    lutReference: r.lut_reference,
    rawConfigUrl: r.raw_config_filename?.startsWith("/real-configs/") ? r.raw_config_filename : null
  };
}
var PRESET_LIST_COLUMNS = `
  id, slug, title, subtitle, category, style_cluster, author, version,
  port_id, port_name, source_device_id, compatibility_json, downloads,
  updated_at, aspect_ratio, width, height, before_src, after_src,
  description, tags_json, exif_json, curve_json, params_json,
  '' as look_keys_json, look_vector_json, lut_reference, raw_config_filename
`;
function slugify(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "preset";
}
async function readJsonBody(c) {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}
async function loadFullMergeablePreset(row) {
  const preset = rowToPreset(row);
  const rawName = row.raw_config_filename;
  if (rawName) {
    try {
      let xmlText = null;
      if (rawName.startsWith("/real-configs/")) {
        const base = path5.basename(rawName);
        const candidates = [
          path5.resolve(process.cwd(), "public", "real-configs", base),
          path5.resolve(process.cwd(), "dist", "real-configs", base)
        ];
        for (const candidate of candidates) {
          try {
            xmlText = await fs5.readFile(candidate, "utf8");
            break;
          } catch {
          }
        }
      } else {
        const stored = await readStoredFile(rawName);
        xmlText = stored.bytes.toString("utf8");
      }
      if (xmlText) {
        const parsed = parseGcamConfig(xmlText, path5.basename(rawName));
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
          lutReference: parsed.lutReference ?? preset.lutReference
        };
      }
    } catch {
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
    lutReference: preset.lutReference
  };
}
var MAX_CONFIG_BYTES = 5 * 1024 * 1024;
var MAX_IMAGE_BYTES = 12 * 1024 * 1024;
function resolveAllowedOrigin(origin) {
  if (!origin) return "";
  const envAllowed = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (envAllowed.includes(origin)) return origin;
  if (process.env.NODE_ENV !== "production") {
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return origin;
    }
  }
  return "";
}
function createRateLimiter(maxRequests, windowMs) {
  const buckets = /* @__PURE__ */ new Map();
  return async (c, next) => {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || c.req.header("x-real-ip")?.trim() || "local";
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(ip) || []).filter((t) => t > cutoff);
    if (recent.length >= maxRequests) {
      return c.json({ error: "Too many requests. Please slow down and try again shortly." }, 429);
    }
    recent.push(now);
    buckets.set(ip, recent);
    if (buckets.size > 5e3) {
      for (const [k, v] of buckets) {
        if (!v.some((t) => t > cutoff)) buckets.delete(k);
      }
    }
    await next();
  };
}
async function createApiApp(dbInput) {
  const db = "dialect" in dbInput ? dbInput : createSqliteClient(dbInput);
  await seedDatabase(db);
  const app = new Hono();
  app.use("/api/*", cors({
    origin: (origin) => resolveAllowedOrigin(origin),
    credentials: true
  }));
  const parseLimiter = createRateLimiter(60, 6e4);
  const downloadLimiter = createRateLimiter(30, 6e4);
  const uploadLimiter = createRateLimiter(20, 6e4);
  const authLimiter = createRateLimiter(20, 6e4);
  const responseCache = /* @__PURE__ */ new Map();
  function getCached(key) {
    const entry = responseCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      responseCache.delete(key);
      return null;
    }
    return entry.payload;
  }
  function setCached(key, payload, ttlMs = 6e4) {
    if (responseCache.size > 200) responseCache.clear();
    responseCache.set(key, { expiresAt: Date.now() + ttlMs, payload });
  }
  function invalidatePresetCache() {
    for (const k of responseCache.keys()) {
      if (k.startsWith("presets:")) responseCache.delete(k);
    }
  }
  app.get("/api/health", async (c) => {
    const [devices, presets, ports] = await Promise.all([
      db.get("SELECT COUNT(*) as c FROM devices"),
      db.get("SELECT COUNT(*) as c FROM presets"),
      db.get("SELECT COUNT(*) as c FROM ports")
    ]);
    return c.json({
      ok: true,
      engine: db.dialect,
      counts: {
        ports: Number(ports?.c ?? 0),
        devices: Number(devices?.c ?? 0),
        presets: Number(presets?.c ?? 0)
      }
    });
  });
  app.get("/api/ports", async (c) => {
    c.header("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    const cached = getCached("ports:all");
    if (cached) return c.json(cached);
    const rows = await db.query("SELECT * FROM ports ORDER BY name ASC");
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
        downloadUrl: r.download_url
      }))
    };
    setCached("ports:all", payload, 3e5);
    return c.json(payload);
  });
  app.get("/api/devices", async (c) => {
    c.header("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    const sensorFamily = c.req.query("sensorFamily");
    const cacheKey = `devices:${sensorFamily || "all"}`;
    const cached = getCached(cacheKey);
    if (cached) return c.json(cached);
    const rows = sensorFamily ? await db.query("SELECT * FROM devices WHERE sensor_family = ? ORDER BY release_year DESC, name ASC", [sensorFamily]) : await db.query("SELECT * FROM devices ORDER BY sensor_family ASC, release_year DESC, name ASC");
    const devices = rows.map(rowToDevice);
    const familyMap = /* @__PURE__ */ new Map();
    for (const d of devices) {
      const existing = familyMap.get(d.sensorFamily);
      if (existing) {
        existing.deviceCount += 1;
        existing.devices.push(d.name);
      } else {
        familyMap.set(d.sensorFamily, {
          sensorFamily: d.sensorFamily,
          sensorSize: d.sensorSize,
          deviceCount: 1,
          devices: [d.name]
        });
      }
    }
    const payload = {
      devices,
      sensorPools: Array.from(familyMap.values())
    };
    setCached(cacheKey, payload, 3e5);
    return c.json(payload);
  });
  app.get("/api/devices/:id/pool", async (c) => {
    const deviceId = c.req.param("id");
    const targetRow = await db.get("SELECT * FROM devices WHERE id = ?", [deviceId]);
    if (!targetRow) return c.json({ error: "Device not found" }, 404);
    const target = rowToDevice(targetRow);
    const allRows = await db.query("SELECT * FROM devices");
    const allDevices = allRows.map(rowToDevice);
    const pool = poolCompatibleDevices(target, allDevices);
    const siblingNames = /* @__PURE__ */ new Set([
      target.name,
      ...pool.filter((m) => m.matchTier === "exact-sensor").map((m) => m.device.name)
    ]);
    const presetRows = await db.query("SELECT * FROM presets ORDER BY downloads DESC, id ASC");
    const compatiblePresets = presetRows.map((r) => rowToPreset(r)).filter(
      (p) => p.sourceDeviceId === target.id || p.compatibility.some((name) => siblingNames.has(name))
    );
    return c.json({ target, pool, compatiblePresets });
  });
  app.get("/api/clusters", async (c) => {
    const rows = await db.query("SELECT * FROM presets ORDER BY downloads DESC, id ASC");
    const presets = rows.map((r) => rowToPreset(r));
    const clusterMap = /* @__PURE__ */ new Map();
    for (const p of presets) {
      const list = clusterMap.get(p.styleCluster) ?? [];
      list.push(p);
      clusterMap.set(p.styleCluster, list);
    }
    const clusters = Array.from(clusterMap.entries()).map(([name, items]) => ({
      name,
      count: items.length,
      presetIds: items.map((i) => i.id),
      coverSrc: items[0]?.afterSrc ?? null
    }));
    return c.json({ clusters });
  });
  app.get("/api/presets", async (c) => {
    c.header("Cache-Control", "public, max-age=15, stale-while-revalidate=60");
    const category = c.req.query("category");
    const port = c.req.query("port");
    const device = c.req.query("device");
    const sensorFamily = c.req.query("sensorFamily");
    const styleCluster = c.req.query("styleCluster");
    const q = c.req.query("q")?.trim().toLowerCase();
    const sort = c.req.query("sort") || "popular";
    const cacheKey = `presets:${category || ""}|${port || ""}|${device || ""}|${sensorFamily || ""}|${styleCluster || ""}|${q || ""}|${sort}`;
    const cached = getCached(cacheKey);
    if (cached) return c.json(cached);
    const where = [];
    const args = [];
    if (category && category !== "All") {
      where.push("category = ?");
      args.push(category);
    }
    if (port && port !== "All") {
      where.push("port_id = ?");
      args.push(port);
    }
    if (styleCluster && styleCluster !== "All") {
      where.push("style_cluster = ?");
      args.push(styleCluster);
    }
    const orderBy = sort === "recent" ? "created_at DESC, id ASC" : sort === "title" ? "title ASC" : "downloads DESC, id ASC";
    const sql = `SELECT ${PRESET_LIST_COLUMNS} FROM presets ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ${orderBy}`;
    const rows = await db.query(sql, args);
    let presets = rows.map((r) => rowToPreset(r, false));
    if (device && device !== "All") {
      presets = presets.filter(
        (p) => p.sourceDeviceId === device || p.exif?.device === device || p.compatibility.includes(device)
      );
    }
    if (sensorFamily && sensorFamily !== "All") {
      const famRows = await db.query(
        "SELECT id, name FROM devices WHERE sensor_family = ?",
        [sensorFamily]
      );
      const ids = new Set(famRows.map((f) => f.id));
      const names = new Set(famRows.map((f) => f.name));
      presets = presets.filter(
        (p) => ids.has(p.sourceDeviceId) || p.compatibility.some((n) => names.has(n))
      );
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
          ...p.tags
        ].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(q);
      });
    }
    const payload = { presets, total: presets.length };
    setCached(cacheKey, payload, 6e4);
    return c.json(payload);
  });
  app.get("/api/presets/:id", async (c) => {
    const id = c.req.param("id");
    const row = await db.get("SELECT * FROM presets WHERE id = ? OR slug = ?", [id, id]);
    if (!row) return c.json({ error: "Preset not found" }, 404);
    const preset = rowToPreset(row);
    const allRows = await db.query("SELECT * FROM presets WHERE id != ?", [row.id]);
    const similarPresets = allRows.map((r) => rowToPreset(r)).map((other) => ({
      ...other,
      similarityScore: Math.round(computeLookSimilarity(preset.lookVector, other.lookVector) * 100)
    })).sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 4);
    const deviceRow = await db.get("SELECT * FROM devices WHERE id = ?", [preset.sourceDeviceId]);
    const allDeviceRows = await db.query("SELECT * FROM devices");
    const pooledDevices = deviceRow ? poolCompatibleDevices(rowToDevice(deviceRow), allDeviceRows.map(rowToDevice)).slice(0, 6) : [];
    return c.json({ preset, similarPresets, pooledDevices });
  });
  app.post("/api/presets/:id/compare", async (c) => {
    const aId = c.req.param("id");
    const rawBody = await readJsonBody(c);
    if (rawBody === null) return c.json({ error: "Invalid JSON body." }, 400);
    const body = z.object({ otherId: z.string().min(1) }).safeParse(rawBody);
    if (!body.success) return c.json({ error: "Provide { otherId }" }, 400);
    const rowA = await db.get("SELECT * FROM presets WHERE id = ?", [aId]);
    const rowB = await db.get("SELECT * FROM presets WHERE id = ?", [body.data.otherId]);
    if (!rowA || !rowB) return c.json({ error: "Preset not found" }, 404);
    const a = rowToPreset(rowA);
    const b = rowToPreset(rowB);
    const keys = Array.from(/* @__PURE__ */ new Set([...Object.keys(a.rawLibpatcher), ...Object.keys(b.rawLibpatcher)]));
    const diffs = keys.map((key) => ({
      key,
      valueA: a.rawLibpatcher[key] ?? "\u2014",
      valueB: b.rawLibpatcher[key] ?? "\u2014",
      changed: (a.rawLibpatcher[key] ?? "\u2014") !== (b.rawLibpatcher[key] ?? "\u2014")
    }));
    return c.json({
      similarityScore: Math.round(computeLookSimilarity(a.lookVector, b.lookVector) * 100),
      a: { id: a.id, title: a.title, curve: a.curve, styleCluster: a.styleCluster, port: a.port },
      b: { id: b.id, title: b.title, curve: b.curve, styleCluster: b.styleCluster, port: b.port },
      diffs
    });
  });
  app.post("/api/presets/parse", parseLimiter, async (c) => {
    try {
      const contentType = c.req.header("content-type") || "";
      let xmlText = "";
      let filename = "config.xml";
      if (contentType.includes("multipart/form-data")) {
        const form = await c.req.formData();
        const file = form.get("file");
        if (!(file instanceof File)) return c.json({ error: 'Missing config file field "file"' }, 400);
        if (file.size > MAX_CONFIG_BYTES) {
          return c.json({ error: "Config file exceeds maximum size (5 MB)." }, 413);
        }
        filename = file.name;
        xmlText = await file.text();
      } else {
        const rawBody = await c.req.text();
        if (Buffer.byteLength(rawBody, "utf8") > MAX_CONFIG_BYTES + 1024 * 64) {
          return c.json({ error: "Request payload exceeds maximum size (5 MB)." }, 413);
        }
        const body = z.object({ content: z.string().min(1), filename: z.string().default("config.xml") }).parse(JSON.parse(rawBody));
        if (Buffer.byteLength(body.content, "utf8") > MAX_CONFIG_BYTES) {
          return c.json({ error: "Config content exceeds maximum size (5 MB)." }, 413);
        }
        xmlText = body.content;
        filename = body.filename;
      }
      const parsed = parseGcamConfig(xmlText, filename);
      const allDevices = (await db.query("SELECT * FROM devices")).map(rowToDevice);
      const hintText = parsed.deviceHints.join(" ").toLowerCase();
      const suggestedDevices = hintText ? allDevices.filter(
        (d) => hintText.includes(d.name.toLowerCase()) || hintText.includes(d.codename.toLowerCase()) || hintText.includes(d.sensorFamily.toLowerCase())
      ) : [];
      const existingPresets = (await db.query("SELECT * FROM presets")).map((r) => rowToPreset(r));
      const similar = existingPresets.map((p) => ({
        id: p.id,
        title: p.title,
        styleCluster: p.styleCluster,
        similarityScore: Math.round(computeLookSimilarity(parsed.lookVector, p.lookVector) * 100)
      })).sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 3);
      return c.json({ parsed, suggestedDevices, similar });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Failed to parse config" }, 400);
    }
  });
  app.post("/api/presets/merge", async (c) => {
    const schema = z.object({
      presetId: z.string().min(1),
      deviceId: z.string().min(1),
      portId: z.string().optional()
    });
    const rawBody = await readJsonBody(c);
    if (rawBody === null) return c.json({ error: "Invalid JSON body." }, 400);
    const parsed = schema.safeParse(rawBody);
    if (!parsed.success) return c.json({ error: "Invalid merge payload" }, 400);
    const pRow = await db.get("SELECT * FROM presets WHERE id = ?", [parsed.data.presetId]);
    const dRow = await db.get("SELECT * FROM devices WHERE id = ?", [parsed.data.deviceId]);
    if (!pRow || !dRow) return c.json({ error: "Preset or device not found" }, 404);
    const mergeable = await loadFullMergeablePreset(pRow);
    const device = rowToDevice(dRow);
    const merged = mergePresetForDevice(mergeable, device, parsed.data.portId);
    return c.json(merged);
  });
  app.post("/api/presets/:id/download", downloadLimiter, async (c) => {
    const id = c.req.param("id");
    const rawBody = await readJsonBody(c);
    if (rawBody === null) return c.json({ error: "Invalid JSON body." }, 400);
    const body = z.object({
      deviceId: z.string().min(1),
      portId: z.string().optional()
    }).safeParse(rawBody);
    if (!body.success) return c.json({ error: "Provide { deviceId, portId? }" }, 400);
    const pRow = await db.get("SELECT * FROM presets WHERE id = ?", [id]);
    const dRow = await db.get("SELECT * FROM devices WHERE id = ?", [body.data.deviceId]);
    if (!pRow || !dRow) return c.json({ error: "Preset or device not found" }, 404);
    const mergeable = await loadFullMergeablePreset(pRow);
    const device = rowToDevice(dRow);
    const merged = mergePresetForDevice(mergeable, device, body.data.portId);
    await db.run("UPDATE presets SET downloads = downloads + 1 WHERE id = ?", [pRow.id]);
    await db.run(
      "INSERT INTO download_events (preset_id, device_id, port_id, filename) VALUES (?, ?, ?, ?)",
      [pRow.id, device.id, merged.targetPort.id, merged.filename]
    );
    invalidatePresetCache();
    const updated = await db.get(
      "SELECT downloads FROM presets WHERE id = ?",
      [pRow.id]
    );
    const count = Number(updated?.downloads ?? 0);
    return c.json({
      ...merged,
      downloadsCount: count,
      downloads: formatDownloads(count)
    });
  });
  app.post("/api/presets", uploadLimiter, async (c) => {
    try {
      const contentLength = Number(c.req.header("content-length") || "0");
      if (contentLength > MAX_CONFIG_BYTES + MAX_IMAGE_BYTES * 2 + 1024 * 1024) {
        return c.json({ error: "Upload request exceeds maximum allowed size." }, 413);
      }
      const form = await c.req.formData();
      const title = String(form.get("title") ?? "").trim();
      const subtitle = String(form.get("subtitle") ?? "").trim() || "Community-uploaded GCam look preset";
      const category = String(form.get("category") ?? "Natural").trim();
      const author = String(form.get("author") ?? "community").trim() || "community";
      const deviceId = String(form.get("deviceId") ?? "oneplus-12").trim();
      const description = String(form.get("description") ?? "").trim() || subtitle;
      const configFile = form.get("configFile");
      const beforeFile = form.get("beforePhoto");
      const afterFile = form.get("afterPhoto");
      if (!title) return c.json({ error: "Title is required." }, 400);
      if (!(configFile instanceof File)) {
        return c.json({ error: "Config file (.xml or .agc) is required." }, 400);
      }
      if (configFile.size > MAX_CONFIG_BYTES) {
        return c.json({ error: "Config file exceeds maximum size (5 MB)." }, 413);
      }
      const dRow = await db.get("SELECT * FROM devices WHERE id = ?", [deviceId]);
      if (!dRow) return c.json({ error: "Selected device not found." }, 400);
      const device = rowToDevice(dRow);
      const configBytes = new Uint8Array(await configFile.arrayBuffer());
      const configText = new TextDecoder("utf-8").decode(configBytes);
      const parsed = parseGcamConfig(configText, configFile.name);
      const storedConfig = await saveUploadedFile(configFile.name, configBytes, MAX_CONFIG_BYTES);
      let beforeSrc = "";
      let afterSrc = "";
      let exifResult = {
        device: device.name,
        sensor: device.sensor,
        focalLength: "\u2014",
        aperture: "\u2014",
        shutter: "\u2014",
        iso: "\u2014",
        port: getPortByIdOrName(parsed.detectedPort).name,
        verified: false,
        flags: ["Config file only \u2014 no sample photo uploaded yet."]
      };
      if (beforeFile instanceof File && beforeFile.size > 0) {
        if (beforeFile.size > MAX_IMAGE_BYTES) {
          return c.json({ error: "Before photo exceeds maximum size (12 MB)." }, 413);
        }
        const bytes = new Uint8Array(await beforeFile.arrayBuffer());
        const stored = await saveUploadedFile(beforeFile.name, bytes, MAX_IMAGE_BYTES);
        beforeSrc = stored.publicUrl;
      }
      if (afterFile instanceof File && afterFile.size > 0) {
        if (afterFile.size > MAX_IMAGE_BYTES) {
          return c.json({ error: "After photo exceeds maximum size (12 MB)." }, 413);
        }
        const bytes = new Uint8Array(await afterFile.arrayBuffer());
        const stored = await saveUploadedFile(afterFile.name, bytes, MAX_IMAGE_BYTES);
        afterSrc = stored.publicUrl;
        if (!beforeSrc) beforeSrc = afterSrc;
        const extracted = await extractSampleExif(bytes, device.name);
        exifResult = {
          device: extracted.device || device.name,
          sensor: device.sensor,
          focalLength: extracted.focalLength || "\u2014",
          aperture: extracted.aperture || "\u2014",
          shutter: extracted.shutter || "\u2014",
          iso: extracted.iso || "\u2014",
          port: getPortByIdOrName(parsed.detectedPort).name,
          verified: extracted.verified,
          flags: extracted.flags
        };
      }
      const id = `${slugify(title)}-${crypto3.randomBytes(3).toString("hex")}`;
      const portSpec = getPortByIdOrName(parsed.detectedPort);
      const allDevices = (await db.query("SELECT * FROM devices")).map(rowToDevice);
      const siblings = poolCompatibleDevices(device, allDevices).filter((m) => m.matchTier === "exact-sensor").map((m) => m.device.name);
      const compatibility = Array.from(/* @__PURE__ */ new Set([device.name, ...siblings]));
      const paramList = Object.entries(parsed.lookKeys).slice(0, 8).map(([k, v]) => ({
        key: k,
        xmlTag: k,
        label: k.replace(/^(lib_|pref_|tun_)/i, "").replace(/_key$/i, "").replace(/_/g, " "),
        stock: "1.00",
        preset: v
      }));
      const session = verifySessionToken(getCookie(c, SESSION_COOKIE_NAME));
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
        storedConfig.key
      ]);
      invalidatePresetCache();
      const created = await db.get("SELECT * FROM presets WHERE id = ?", [id]);
      if (!created) return c.json({ error: "Failed to reload created preset" }, 500);
      return c.json({ preset: rowToPreset(created), parsed, exif: exifResult }, 201);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Upload failed" }, 400);
    }
  });
  app.get("/api/uploads/:filename", async (c) => {
    try {
      const filename = c.req.param("filename");
      const { bytes, contentType } = await readStoredFile(filename);
      const ext = path5.extname(filename).toLowerCase();
      const isConfig = ext === ".xml" || ext === ".agc";
      const safeName = path5.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
      return c.body(new Uint8Array(bytes), 200, {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'",
        "Content-Disposition": isConfig ? `attachment; filename="${safeName}"` : `inline; filename="${safeName}"`,
        "Cache-Control": "public, max-age=31536000, immutable"
      });
    } catch {
      return c.json({ error: "File not found" }, 404);
    }
  });
  app.post("/api/storage/presign", async (c) => {
    const rawBody = await readJsonBody(c);
    if (rawBody === null) return c.json({ error: "Invalid JSON body." }, 400);
    const body = z.object({
      filename: z.string().min(1),
      contentType: z.string().default("application/octet-stream")
    }).safeParse(rawBody);
    if (!body.success) return c.json({ error: "Invalid presign request" }, 400);
    try {
      return c.json(createPresignPlan(body.data.filename, body.data.contentType));
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Invalid filename" }, 400);
    }
  });
  app.get("/api/auth/me", (c) => {
    const session = verifySessionToken(getCookie(c, SESSION_COOKIE_NAME));
    return c.json({ user: session ? { id: session.userId, username: session.username } : null });
  });
  app.post("/api/auth/register", authLimiter, async (c) => {
    const rawBody = await readJsonBody(c);
    if (rawBody === null) return c.json({ error: "Invalid JSON body." }, 400);
    const body = z.object({
      username: z.string().min(2).max(24).regex(/^[a-zA-Z0-9._-]+$/),
      email: z.string().email(),
      password: z.string().min(8).max(128)
    }).safeParse(rawBody);
    if (!body.success) {
      return c.json({ error: "Username (2-24 chars), valid email, and password (8+ chars) required." }, 400);
    }
    const exists = await db.get(
      "SELECT id FROM users WHERE username = ? OR email = ?",
      [body.data.username, body.data.email.toLowerCase()]
    );
    if (exists) return c.json({ error: "Username or email already registered." }, 409);
    const userId = crypto3.randomUUID();
    const pwHash = hashPassword(body.data.password);
    await db.run("INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)", [
      userId,
      body.data.username,
      body.data.email.toLowerCase(),
      pwHash
    ]);
    const token = createSessionToken(userId, body.data.username);
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production"
    });
    return c.json({ user: { id: userId, username: body.data.username } }, 201);
  });
  app.post("/api/auth/login", authLimiter, async (c) => {
    const rawBody = await readJsonBody(c);
    if (rawBody === null) return c.json({ error: "Invalid JSON body." }, 400);
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(rawBody);
    if (!body.success) return c.json({ error: "Valid email and password required." }, 400);
    const user = await db.get(
      "SELECT id, username, password_hash FROM users WHERE email = ?",
      [body.data.email.toLowerCase()]
    );
    if (!user || !verifyPassword(body.data.password, user.password_hash)) {
      return c.json({ error: "Invalid email or password." }, 401);
    }
    const token = createSessionToken(user.id, user.username);
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production"
    });
    return c.json({ user: { id: user.id, username: user.username } });
  });
  app.post("/api/auth/logout", (c) => {
    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
    return c.json({ ok: true });
  });
  return app;
}

// server/vercel.ts
var appPromise = null;
function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      getSessionSecret();
      const db = await getDbClient();
      const api = await createApiApp(db);
      api.all("/api/*", (c) => c.json({ error: "API route not found" }, 404));
      return api;
    })().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}
var vercel_default = {
  async fetch(request) {
    const app = await getApp();
    return app.fetch(request);
  }
};
export {
  vercel_default as default
};
