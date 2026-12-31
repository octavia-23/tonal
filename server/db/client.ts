import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Pool } from '@neondatabase/serverless'
import { runMigrations as runSqliteMigrations } from './schema'

export type DbDialect = 'sqlite' | 'postgres'
export type SqlParam = string | number | null

export interface DbClient {
  readonly dialect: DbDialect
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>
  run(sql: string, params?: SqlParam[]): Promise<void>
  exec(sql: string): Promise<void>
  close(): Promise<void>
}

/**
 * Converts SQLite-style `?` positional placeholders to Postgres `$1, $2, ...`
 * while safely ignoring `?` characters inside single-quoted SQL string literals.
 */
export function toPostgresPlaceholders(sql: string): string {
  let out = ''
  let idx = 1
  let inSingleQuote = false

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]
    if (ch === "'") {
      // Handle escaped single quote ''
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''"
        i += 1
        continue
      }
      inSingleQuote = !inSingleQuote
      out += ch
      continue
    }
    if (ch === '?' && !inSingleQuote) {
      out += `$${idx++}`
    } else {
      out += ch
    }
  }
  return out
}

export const POSTGRES_DDL = `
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
`

export function createSqliteClient(dbOrPath?: DatabaseSync | string): DbClient {
  let db: DatabaseSync
  if (dbOrPath instanceof DatabaseSync) {
    db = dbOrPath
    runSqliteMigrations(db)
  } else {
    const target = dbOrPath ?? process.env.DATABASE_PATH ?? path.resolve(process.cwd(), 'data', 'tonal.db')
    if (target !== ':memory:') {
      fs.mkdirSync(path.dirname(target), { recursive: true })
    }
    db = new DatabaseSync(target)
    runSqliteMigrations(db)
  }

  return {
    dialect: 'sqlite',
    async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      return db.prepare(sql).all(...params) as unknown as T[]
    },
    async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
      return db.prepare(sql).get(...params) as unknown as T | undefined
    },
    async run(sql: string, params: SqlParam[] = []): Promise<void> {
      db.prepare(sql).run(...params)
    },
    async exec(sql: string): Promise<void> {
      db.exec(sql)
    },
    async close(): Promise<void> {
      db.close()
    },
  }
}

export async function createPostgresClient(databaseUrl: string): Promise<DbClient> {
  const pool = new Pool({ connectionString: databaseUrl })
  await pool.query(POSTGRES_DDL)

  return {
    dialect: 'postgres',
    async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const res = await pool.query(toPostgresPlaceholders(sql), params)
      return res.rows as T[]
    },
    async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
      const res = await pool.query(toPostgresPlaceholders(sql), params)
      return res.rows[0] as T | undefined
    },
    async run(sql: string, params: SqlParam[] = []): Promise<void> {
      await pool.query(toPostgresPlaceholders(sql), params)
    },
    async exec(sql: string): Promise<void> {
      await pool.query(sql)
    },
    async close(): Promise<void> {
      await pool.end()
    },
  }
}
