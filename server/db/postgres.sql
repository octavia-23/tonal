-- Production PostgreSQL Schema for Tonal (Neon / Supabase / Vercel Postgres)
-- Mirrors server/db/schema.ts 1:1 with JSONB columns and proper GIN/btree indexes.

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
  supports_lut BOOLEAN NOT NULL DEFAULT FALSE,
  xml_folder_template TEXT NOT NULL,
  import_hint TEXT NOT NULL,
  min_android TEXT NOT NULL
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
  supported_ports JSONB NOT NULL,
  aux_ids JSONB NOT NULL,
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
  compatibility JSONB NOT NULL,
  downloads INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  aspect_ratio TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  before_src TEXT NOT NULL,
  after_src TEXT NOT NULL,
  description TEXT NOT NULL,
  tags JSONB NOT NULL,
  exif JSONB NOT NULL,
  curve JSONB NOT NULL,
  params JSONB NOT NULL,
  look_keys JSONB NOT NULL,
  look_vector JSONB NOT NULL,
  lut_reference TEXT,
  raw_config_filename TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_presets_category ON presets(category);
CREATE INDEX IF NOT EXISTS idx_presets_style_cluster ON presets(style_cluster);
CREATE INDEX IF NOT EXISTS idx_presets_port_id ON presets(port_id);
CREATE INDEX IF NOT EXISTS idx_presets_downloads ON presets(downloads DESC);
CREATE INDEX IF NOT EXISTS idx_presets_tags_gin ON presets USING GIN(tags);

CREATE TABLE IF NOT EXISTS download_events (
  id BIGSERIAL PRIMARY KEY,
  preset_id TEXT NOT NULL REFERENCES presets(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES devices(id),
  port_id TEXT NOT NULL REFERENCES ports(id),
  filename TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
