# Tonal — Full-Stack GCam Preset Archive & XML/AGC Studio

**Live demo:** [https://tonal-mauve.vercel.app](https://tonal-mauve.vercel.app) *(Vercel Edge CDN + Serverless Hono API + Neon Postgres — auto-deploys on every push to `main`)*

Visual archive, live `.xml`/`.agc` config inspector, sensor-family device pooler, and deterministic cross-device look-transplant studio for modded Google Camera ports (**BigKaka AGC 8.4 / 8.8 / 9.1 / 9.2**, **Hasli LMC 8.3 / 8.4**, **BSG MGC 8.9 / 9.2**, **Shamim SGCam 8.4 / 8.5**).

Built with **100% real community configs and photographs** — **94 presets**, **68 real photos**, **76 parsed `.xml`/`.agc` files**, **66 Android devices**, and **11 verified Celso Azevedo APK port entries**.

## Architecture

```text
React 19 + Vite + Tailwind v4 + Framer Motion + Lenis
  ├── Showcase Home (#/) — Editorial hero, filmstrip, glass folder packs,
  │   same-scene optical loupe, sensor-pool explorer, archive gateway
  ├── Dark Archive (#/archive) — Grid | Flow views, sensor/device/port filters
  └── Config Inspector Modal — Drop any .xml/.agc (or try bundled real files)
      to inspect port, tone curve, HW-isolated keys & nearest matches
        │
        ▼  /api/*  (Vite dev proxy -> :3001, or single-server production build)
Hono REST API (server/app.ts + server/index.ts)
  ├── Dual-Engine DbClient (server/db/client.ts)
  │   ├── Neon Serverless Postgres (@neondatabase/serverless) when DATABASE_URL is set
  │   └── Node built-in SQLite (node:sqlite DatabaseSync, WAL + FK) locally & in tests
  │   └── DDL mirror -> server/db/postgres.sql
  ├── GCam Parser (server/domain/gcamParser.ts)
  │   ├── Parses <map> (LMC/BSG/SGCam .xml) & <set> + nested lens <map> (AGC .agc)
  │   ├── Blocks DTD/XXE attacks, enforces 5 MB byte cap
  │   ├── Isolates Camera2 hardware keys & quarantines unsafe keys
  │   └── Extracts 10-D LookVector, style cluster, profiles & tone curve
  ├── Deterministic Merger (server/domain/gcamMerger.ts)
  │   └── Cross-device / cross-port export (.xml <-> .agc) without leaking source aux IDs
  ├── Device Pooling & Similarity (server/domain/pooling.ts)
  │   └── Pools 66 Android devices by sensor family, ISP & aux lens topology
  ├── EXIF Verification (server/domain/exif.ts via exifr)
  │   └── Flags camera model metadata and external post-processing (e.g. Lightroom)
  ├── Storage Adapter (server/storage/adapter.ts)
  │   └── Path-traversal-safe disk storage (UPLOAD_DIR) + R2 presign metadata
  └── Session Auth (server/auth.ts)
      └── crypto.scrypt hashing, timing-safe HMAC cookies, fail-fast SESSION_SECRET in prod
```

## Run Locally

Requirements: **Node.js 22.5+** (built with **Node 24/26** for native `node:sqlite`).

```bash
npm install
npm run seed       # seeds ports (11), devices (66), presets (94) idempotently
npm run dev:api    # starts Hono API on http://localhost:3001
npm run dev        # starts Vite frontend on http://localhost:5173 (proxies /api)
```

## Verify

```bash
npm test                                    # Vitest: parser, XXE, merger invariant, pooling, API, security
npm run lint                                # oxlint check
npx tsc --noEmit                            # strict TypeScript check
npm run build                               # production bundle -> dist/
npx tsx server/scripts/verifyRealConfigs.ts # verifies all 76 real .xml/.agc files
```

## Deploy (Neon Postgres + Container)

Tonal uses a unified async `DbClient` ([server/db/client.ts](server/db/client.ts)):
- **Local dev / tests:** Zero-setup built-in `node:sqlite`.
- **Production (`DATABASE_URL` set):** **Neon Serverless Postgres** (`@neondatabase/serverless`) — persists download counts, registered users, and preset metadata permanently across redeploys on free-tier container hosts (like Render Free) without Supabase's 7-day hard pause.

1. Create a free Postgres database on [Neon](https://neon.tech) and copy its connection string.
2. Deploy this repo on **Render**, **Railway**, or **Fly.io** (auto-detects `Dockerfile`, `node:24-slim`, includes `/api/health` check).
3. Set environment variables (see `.env.example`):
   - `NODE_ENV=production`
   - `SESSION_SECRET=<64-char random hex>` *(required — server refuses to boot in production without it)*
   - `DATABASE_URL=postgresql://...?sslmode=require` *(triggers Neon Postgres; tables and 94 real presets auto-seed on first boot)*
   - `UPLOAD_DIR=/data/uploads` *(optional persistent volume if accepting user-uploaded images/configs)*
   - `PORT` *(injected automatically by Render/Railway/Fly)*

*Note: `public/real-photos/` (~24.7 MB) and `public/real-configs/` (~11.9 MB) are bundled directly into `dist/` and served with `Cache-Control` headers and `X-Content-Type-Options: nosniff`.*

## Key Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Engine status & DB row counts |
| `GET` | `/api/ports` | 11 GCam ports with exact Celso Azevedo APK release URLs |
| `GET` | `/api/devices` | 66 devices + sensor family pool summaries |
| `GET` | `/api/devices/:id/pool` | Pooled compatible siblings & compatible presets |
| `GET` | `/api/clusters` | Style clusters derived from Look Vectors |
| `GET` | `/api/presets` | Filter by `category`, `port`, `device`, `sensorFamily`, `styleCluster`, `q` |
| `GET` | `/api/presets/:id` | Preset detail + `similarPresets` + `pooledDevices` |
| `POST` | `/api/presets/parse` | Live `.xml`/`.agc` parser preview (5 MB cap, rate-limited) |
| `POST` | `/api/presets/merge` | Deterministic cross-device/cross-port merger |
| `POST` | `/api/presets/:id/download` | Exports merged `.xml`/`.agc` and increments DB download counter |
| `POST` | `/api/presets/:id/compare` | Preset A vs Preset B key diffs + similarity score |
| `POST` | `/api/presets` | Multipart upload (`.xml`/`.agc` + optional EXIF sample photos) |
| `GET` | `/api/uploads/:filename` | Safe static serving for user-uploaded assets |
| `POST` | `/api/storage/presign` | Presigned R2 / local upload metadata |
| `POST` | `/api/auth/register` / `login` / `logout` / `GET /me` | Cookie session auth |

## Licensing, Credits & Takedown

- **Source Code:** Licensed under the [MIT License](LICENSE).
- **Community Configs & Sample Photos:** Files under `public/real-configs/` (`.xml`/`.agc`) and `public/real-photos/` remain the property of their respective creators, modders, and photographers (sourced from public Telegram photography groups including `@gcam_javasabr`, `@M_LIBS`, `@OP12Gcam`, `@Gcam_EGOIST`, `@Xiaomi14UltraPhotography`, `@NothingPhone2Photography`, `@NothingPhone2aPhotography`, `@NothingPhone3aPhotography`, `@Pixel9SeriesGCam`, `@Pixel7APhotography`, `@Oneplus13Photography`, `@Oneplus13R_Photography`, `@gcamOnePlus11`, `@pocof7photographyofficialchat`, `@pocox6prophotograhy`, `@PocoX7ProPhotography`, `@garnet_gcam`, `@Xiaomi14Global_Photography`, `@Xiaomi13_Photography_Group`, `@Xiaomi12GlobalPhotography`, `@KodakforGalaxy`, and public GitHub config repos). External APK release links point directly to [celsoazevedo.com](https://www.celsoazevedo.com/files/android/google-camera/).
- **Removal Requests:** If you are the author of a photo or config file and would like it credited differently or removed, please open a GitHub issue on this repository and it will be taken down promptly.
