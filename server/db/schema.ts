import type { DatabaseSync } from 'node:sqlite'

export function runMigrations(db: DatabaseSync): void {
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
  `)
}
