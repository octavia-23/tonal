import { useEffect, useMemo, useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowLeft, ArrowUpRight, FileCode2, Grid3x3, Layers, Search, Upload, X } from 'lucide-react'
import type { DeviceRecord, GcamPortSpec, GcamPreset, SensorPoolSummary } from '../lib/api'
import { SettingsPopover, type ProofTheme } from '../components/SettingsPopover'

export interface ArchiveFilters {
  category: string
  sensor: string
  device: string
  port: string
  mode: 'grid' | 'flow'
}

interface DarkArchiveDirectionProps {
  presets: GcamPreset[]
  devices: DeviceRecord[]
  sensorPools: SensorPoolSummary[]
  ports: GcamPortSpec[]
  filters: ArchiveFilters
  theme: ProofTheme
  onThemeChange: (theme: ProofTheme) => void
  onFiltersChange: (patch: Partial<ArchiveFilters>) => void
  onResetFilters: () => void
  onBackHome: () => void
  onSelectPreset: (preset: GcamPreset) => void
  onOpenSearch: () => void
  onOpenInspector: () => void
  onOpenSubmit: () => void
}

const CATEGORIES = ['All', 'Film', 'Natural', 'Portrait', 'Night']

/**
 * Sticky scaled plate inspired by Skiper UI `StickyCard_001` (skiper16)
 * combined with Nero's overlapping rounded EXIF card over sharp 0px prints.
 */
function StickyArchivePlate({
  preset,
  index,
  total,
  onSelect,
}: {
  preset: GcamPreset
  index: number
  total: number
  onSelect: () => void
}) {
  const plateRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({
    target: plateRef,
    offset: ['start start', 'end start'],
  })

  const scale = useTransform(scrollYProgress, [0, 1], [1, 0.92])
  const opacity = useTransform(scrollYProgress, [0, 0.85, 1], [1, 0.9, 0.55])

  return (
    <div ref={plateRef} className="relative h-[86svh] min-h-[520px] sm:h-[88vh] sm:min-h-[560px]">
      <motion.div
        style={{ scale, opacity }}
        className="sticky top-[calc(4.5rem+env(safe-area-inset-top))] mx-auto flex h-[calc(100svh-7.5rem-env(safe-area-inset-bottom))] max-w-[1380px] origin-top items-center justify-center px-3 sm:top-20 sm:h-[calc(100vh-7.5rem)] sm:px-8"
      >
        <button
          type="button"
          onClick={onSelect}
          className="group relative flex h-full w-full flex-col overflow-hidden bg-[#0F0F10] text-left md:flex-row"
        >
          {/* Sharp 0px unrounded real photograph */}
          <div className="relative h-[62%] w-full overflow-hidden bg-black md:h-full md:w-[68%]">
            <img
              src={preset.afterSrc}
              alt={preset.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.015]"
            />
            <span className="font-mono-num absolute top-4 left-4 bg-black/55 px-2 py-0.5 text-[10px] tracking-[0.1em] text-[#EAE6DF] backdrop-blur-sm">
              {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
            </span>
          </div>

          {/* Overlapping Nero-style rounded EXIF + config spec sheet */}
          <div className="relative z-10 flex h-[38%] w-full flex-col justify-between bg-[#111113] p-6 text-[#EFEAE2] md:my-8 md:-ml-12 md:h-auto md:w-[36%] md:rounded-[14px] md:border md:border-white/10 md:bg-[#131315]/96 md:p-8 md:backdrop-blur-md">
            <div>
              <p className="font-mono-num text-[10px] tracking-[0.12em] text-[#9A948C] uppercase">
                {preset.category} · {preset.port}
              </p>
              <h2 className="mt-2 text-[26px] font-medium leading-[1.08] tracking-[-0.03em] text-[#F4F1EC] sm:text-[32px]">
                {preset.title}
              </h2>
              <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-[#A19B93]">
                {preset.subtitle}
              </p>
            </div>

            <div className="mt-5">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-white/10 pt-4 text-[11px]">
                <div>
                  <dt className="text-[#78726B]">Camera</dt>
                  <dd className="mt-0.5 truncate text-[#EAE6DF]">{preset.exif.device}</dd>
                </div>
                <div>
                  <dt className="text-[#78726B]">Sensor</dt>
                  <dd className="mt-0.5 truncate font-mono-num text-[#EAE6DF]">{preset.exif.sensor}</dd>
                </div>
                <div>
                  <dt className="text-[#78726B]">Optics</dt>
                  <dd className="mt-0.5 font-mono-num text-[#EAE6DF]">
                    {preset.exif.focalLength} · {preset.exif.aperture}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#78726B]">Exposure</dt>
                  <dd className="mt-0.5 font-mono-num text-[#EAE6DF]">
                    {preset.exif.shutter} · ISO {preset.exif.iso}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-[12px]">
                <span className="font-mono-num text-[#8F8980]">
                  {preset.tags.find((t) => t.includes('keys')) ?? preset.styleCluster}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-[#F4F1EC] transition-transform duration-200 group-hover:translate-x-0.5">
                  Inspect <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </div>
        </button>
      </motion.div>
    </div>
  )
}

/**
 * Full-screen Dark Archive view (`#archive`)
 * References: Nero (minimal.gallery), Memorables (refs.gallery),
 * Motion Primitives (Animated Background, Progressive Blur),
 * Skiper UI (StickyCard_001 / skiper16).
 */
export function DarkArchiveDirection({
  presets,
  devices,
  sensorPools,
  ports,
  filters,
  theme,
  onThemeChange,
  onFiltersChange,
  onResetFilters,
  onBackHome,
  onSelectPreset,
  onOpenSearch,
  onOpenInspector,
  onOpenSubmit,
}: DarkArchiveDirectionProps) {
  const { category, sensor, device, port, mode } = filters

  // Keyboard shortcuts: G for Grid, F for Flow (skipped inside fields/dialogs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }
      if (document.querySelector('[role="dialog"]')) return
      const k = e.key.toLowerCase()
      if (k === 'g' && mode !== 'grid') {
        e.preventDefault()
        onFiltersChange({ mode: 'grid' })
      } else if (k === 'f' && mode !== 'flow') {
        e.preventDefault()
        onFiltersChange({ mode: 'flow' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, onFiltersChange])

  const hasActiveFilter =
    category !== 'All' || sensor !== 'All' || device !== 'All' || port !== 'All'

  const filtered = useMemo(() => {
    const sensorIds =
      sensor !== 'All'
        ? new Set(devices.filter((d) => d.sensorFamily === sensor).map((d) => d.id))
        : null
    const sensorNames =
      sensor !== 'All'
        ? new Set(devices.filter((d) => d.sensorFamily === sensor).map((d) => d.name))
        : null

    return presets.filter((p) => {
      if (category !== 'All' && p.category !== category) return false
      if (port !== 'All' && p.portId !== port) return false
      if (device !== 'All') {
        const hitDevice =
          p.sourceDeviceId === device ||
          p.exif.device === device ||
          p.compatibility.includes(device)
        if (!hitDevice) return false
      }
      if (sensorIds && sensorNames) {
        const hitSensor =
          sensorIds.has(p.sourceDeviceId) ||
          sensorNames.has(p.exif.device) ||
          p.compatibility.some((n) => sensorNames.has(n))
        if (!hitSensor) return false
      }
      return true
    })
  }, [presets, devices, category, sensor, device, port])

  const photoFlow = useMemo(
    () => filtered.filter((p) => Boolean(p.afterSrc)),
    [filtered],
  )

  const activeContextLabel = [
    category !== 'All' ? category : null,
    sensor !== 'All' ? sensor : null,
    device !== 'All' ? device : null,
    port !== 'All' ? ports.find((pt) => pt.id === port)?.name ?? port : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="min-h-screen bg-[#080809] pb-[calc(7rem+env(safe-area-inset-bottom))] text-[#F1EEE9]">
      {/* Minimal Nero-style sticky header */}
      <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between border-b border-white/[0.06] bg-[#080809]/88 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:px-8">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="pressable inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 text-[12px] font-medium text-[#D6D0C8] hover:border-white/25 hover:text-white"
            aria-label="Back to showcase"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Showcase</span>
          </button>
          <span className="hidden font-serif-display text-[19px] leading-none text-[#F4F1EC] sm:inline">
            Tonal
          </span>
          <span className="hidden font-mono-num text-[10px] tracking-[0.08em] text-[#7D766D] uppercase lg:inline">
            / Archive{activeContextLabel ? ` · ${activeContextLabel}` : ''}
          </span>
        </div>

        {/* Animated Background segmented Grid | Flow toggle */}
        <div className="relative inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] p-0.5">
          {(['grid', 'flow'] as const).map((m) => {
            const active = mode === m
            return (
              <button
                key={m}
                type="button"
                onClick={() => onFiltersChange({ mode: m })}
                className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[12px] font-medium capitalize transition-colors ${
                  active ? 'text-[#0B0A09]' : 'text-[#A09A92] hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nero-mode-pill"
                    transition={{ type: 'spring', duration: 0.32, bounce: 0 }}
                    className="absolute inset-0 -z-10 rounded-full bg-[#F2EEE7]"
                  />
                )}
                {m === 'grid' ? <Grid3x3 className="h-3 w-3" /> : <Layers className="h-3 w-3" />}
                {m}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenInspector}
            className="pressable inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#D2A474] hover:border-white/25 hover:text-[#F4E6D3]"
            aria-label="Inspect a .xml or .agc config"
            title="Inspect .xml / .agc"
          >
            <FileCode2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            className="pressable inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#C9C3BA] hover:border-white/25 hover:text-white"
            aria-label="Search archive"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <SettingsPopover theme={theme} onThemeChange={onThemeChange} />
          <button
            type="button"
            onClick={onOpenSubmit}
            className="pressable inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F2EEE7] px-3 text-[12px] font-medium text-[#0B0A09] hover:bg-white"
          >
            <Upload className="h-3 w-3" />
            <span className="hidden sm:inline">Upload</span>
          </button>
        </div>
      </header>

      {filtered.length === 0 ? (
        <main className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-6 text-center">
          <p className="font-serif-display text-[30px] text-[#F4F1EC]">
            No matching looks.
          </p>
          <p className="mt-2 text-[13.5px] text-[#8E8880]">
            No configs match {activeContextLabel || 'the current filters'}.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="pressable mt-6 rounded-full bg-[#F2EEE7] px-5 py-2 text-[12.5px] font-medium text-[#0B0A09] hover:bg-white"
          >
            Reset filters
          </button>
        </main>
      ) : mode === 'grid' ? (
        <main className="mx-auto max-w-[1600px] px-4 pt-6 sm:px-6">
          {/* Active filter summary line above grid */}
          {hasActiveFilter && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5 text-[12px]">
              <p className="font-mono-num text-[#9A948C]">
                Showing <span className="text-[#F4F1EC]">{filtered.length}</span> of {presets.length} looks
                {activeContextLabel ? ` · ${activeContextLabel}` : ''}
              </p>
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-[#D2A474] hover:text-[#E8C89E]"
              >
                <X className="h-3 w-3" /> Clear all filters
              </button>
            </div>
          )}

          {/* Tight zero-radius archive grid — 2 columns on phones, 4 on desktop */}
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-5 sm:gap-x-3 sm:gap-y-6 lg:grid-cols-4">
            {filtered.map((preset) => {
              const hasPhoto = Boolean(preset.afterSrc)
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className="group block text-left"
                >
                  {hasPhoto ? (
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#131315]">
                      <img
                        src={preset.afterSrc}
                        alt={preset.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                      />
                      {/* Hover-only subtle progressive blur scrim */}
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                        style={{
                          backdropFilter: 'blur(6px)',
                          WebkitBackdropFilter: 'blur(6px)',
                          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.95), transparent)',
                          WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.95), transparent)',
                        }}
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-3 opacity-0 transition-opacity duration-250 group-hover:opacity-100">
                        <span className="font-mono-num text-[10px] tracking-[0.06em] text-[#F4F1EC]">
                          {preset.exif.focalLength} · ISO {preset.exif.iso}
                        </span>
                        <span className="font-mono-num text-[10px] uppercase text-[#D2A474]">
                          {preset.port.toLowerCase().includes('agc') ? '.agc' : '.xml'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex aspect-[4/5] w-full flex-col justify-between border border-white/[0.08] bg-[#101012] p-5 transition-colors group-hover:border-white/22">
                      <div className="flex items-center justify-between text-[#8F8980]">
                        <FileCode2 className="h-4 w-4" />
                        <span className="font-mono-num text-[10px] uppercase">
                          {preset.port.toLowerCase().includes('agc') ? '.AGC' : '.XML'}
                        </span>
                      </div>
                      <div>
                        <p className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#726C65]">
                          Config file only
                        </p>
                        <p className="mt-1.5 text-[18px] font-medium leading-tight tracking-[-0.02em] text-[#EAE6DF]">
                          {preset.title}
                        </p>
                      </div>
                      <p className="font-mono-num text-[10.5px] text-[#7E7870]">
                        {preset.tags.find((t) => t.includes('keys')) ?? preset.styleCluster}
                      </p>
                    </div>
                  )}

                  {/* Whisper-quiet 2-line Nero caption */}
                  <div className="mt-2 flex items-baseline justify-between gap-2 px-0.5">
                    <span className="truncate text-[12.5px] font-medium text-[#EAE6DF]">
                      {preset.title}
                    </span>
                    <span className="shrink-0 font-mono-num text-[10.5px] text-[#78726B]">
                      {preset.port}
                    </span>
                  </div>
                  <p className="truncate px-0.5 text-[11px] text-[#6F6A64]">
                    {preset.exif.device}
                  </p>
                </button>
              )
            })}
          </div>
        </main>
      ) : photoFlow.length === 0 ? (
        <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
          <p className="font-serif-display text-[26px] text-[#F4F1EC]">
            Config-only matches
          </p>
          <p className="mt-2 text-[13px] text-[#8E8880]">
            These {filtered.length} matching configs don&apos;t have sample photos yet — switch to Grid view to inspect them.
          </p>
          <button
            type="button"
            onClick={() => onFiltersChange({ mode: 'grid' })}
            className="pressable mt-5 rounded-full bg-[#F2EEE7] px-5 py-2 text-[12.5px] font-medium text-[#0B0A09] hover:bg-white"
          >
            Open Grid view
          </button>
        </main>
      ) : (
        <main className="pt-4">
          {photoFlow.map((preset, idx) => (
            <StickyArchivePlate
              key={preset.id}
              preset={preset}
              index={idx}
              total={photoFlow.length}
              onSelect={() => onSelectPreset(preset)}
            />
          ))}
        </main>
      )}

      {/* Nero-style floating dark bottom filter pill with safe-area bottom inset */}
      <div className="no-scrollbar fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto touch-pan-x rounded-full border border-white/12 bg-[#141416]/92 px-2.5 py-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.72)] backdrop-blur-xl sm:bottom-6 sm:max-w-[calc(100vw-2rem)]">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onFiltersChange({ category: cat })}
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
              category === cat
                ? 'bg-[#F2EEE7] text-[#0B0A09]'
                : 'text-[#A09A92] hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
        <span className="mx-1 h-3.5 w-px shrink-0 bg-white/12" />
        <select
          value={sensor}
          onChange={(e) => onFiltersChange({ sensor: e.target.value, device: 'All' })}
          aria-label="Filter by sensor"
          className="h-7 max-w-[126px] shrink-0 truncate rounded-full bg-transparent px-2 text-[11.5px] text-[#D8D3CC] outline-none hover:text-white"
        >
          <option value="All" className="bg-[#141416]">Sensor</option>
          {sensorPools.map((sp) => (
            <option key={sp.sensorFamily} value={sp.sensorFamily} className="bg-[#141416]">
              {sp.sensorFamily}
            </option>
          ))}
        </select>
        <select
          value={port}
          onChange={(e) => onFiltersChange({ port: e.target.value })}
          aria-label="Filter by port"
          className="h-7 max-w-[116px] shrink-0 truncate rounded-full bg-transparent px-2 text-[11.5px] text-[#D8D3CC] outline-none hover:text-white"
        >
          <option value="All" className="bg-[#141416]">Mod</option>
          {ports.map((p) => (
            <option key={p.id} value={p.id} className="bg-[#141416]">
              {p.name}
            </option>
          ))}
        </select>

        {device !== 'All' && (
          <button
            type="button"
            onClick={() => onFiltersChange({ device: 'All' })}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-[#D2A474]/45 bg-[#D2A474]/18 px-2 text-[11px] font-medium text-[#F4F1EC]"
          >
            <span className="max-w-[110px] truncate">{device}</span>
            <X className="h-2.5 w-2.5" />
          </button>
        )}

        <span className="font-mono-num shrink-0 px-2 text-[11px] text-[#8E8880]">
          {filtered.length}
        </span>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onResetFilters}
            aria-label="Clear all archive filters"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#E6E0D7] hover:bg-white/20"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  )
}
