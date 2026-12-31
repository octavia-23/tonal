import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { ArchivePreviewBand } from './components/home/ArchivePreviewBand'
import { ContactFilmstrip } from './components/home/ContactFilmstrip'
import { DevicePoolBand } from './components/home/DevicePoolBand'
import { GlassFolderPacks } from './components/home/GlassFolderPacks'
import { OpticalLoupeBand } from './components/home/OpticalLoupeBand'
import { ScrollExpansionHero } from './components/home/ScrollExpansionHero'
import { SmoothScrollProvider } from './components/motion/SmoothScrollProvider'
import { ConfigInspectorModal } from './components/ConfigInspectorModal'
import { Navbar } from './components/Navbar'
import { PresetDetailModal } from './components/PresetDetailModal'
import { type ProofTheme } from './components/SettingsPopover'
import { SpotlightModal } from './components/SpotlightModal'
import { SubmitPresetModal } from './components/SubmitPresetModal'
import {
  DarkArchiveDirection,
  type ArchiveFilters,
} from './directions/DarkArchiveDirection'
import {
  api,
  type DeviceRecord,
  type GcamPortSpec,
  type GcamPreset,
  type SensorPoolSummary,
} from './lib/api'

const VALID_THEMES: ProofTheme[] = ['graphite', 'paper', 'obsidian', 'studio']
const THEME_COLORS: Record<ProofTheme, string> = {
  graphite: '#181614',
  paper: '#F6F3EE',
  obsidian: '#0B0A09',
  studio: '#2B2926',
}
const VIEW_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

type RouteView = 'home' | 'archive'

const DEFAULT_ARCHIVE_FILTERS: ArchiveFilters = {
  category: 'All',
  sensor: 'All',
  device: 'All',
  port: 'All',
  mode: 'grid',
}

function getInitialTheme(): ProofTheme {
  try {
    const saved = localStorage.getItem('tonal-theme') as ProofTheme | null
    if (saved && VALID_THEMES.includes(saved)) return saved
  } catch {
    // Ignore storage access errors
  }
  return 'graphite'
}

function getSavedArchiveMode(): 'grid' | 'flow' {
  try {
    const saved = localStorage.getItem('tonal-archive-mode')
    if (saved === 'flow' || saved === 'grid') return saved
  } catch {
    // Ignore storage access errors
  }
  return 'grid'
}

function parseHashRoute(): { view: RouteView; filters: ArchiveFilters } {
  const hash = window.location.hash || ''
  if (!hash.startsWith('#/archive')) {
    return { view: 'home', filters: DEFAULT_ARCHIVE_FILTERS }
  }
  const qIdx = hash.indexOf('?')
  const params = new URLSearchParams(qIdx >= 0 ? hash.slice(qIdx + 1) : '')
  const rawMode = params.get('mode')
  return {
    view: 'archive',
    filters: {
      category: params.get('category') || 'All',
      sensor: params.get('sensor') || 'All',
      device: params.get('device') || 'All',
      port: params.get('port') || 'All',
      mode: rawMode === 'flow' ? 'flow' : rawMode === 'grid' ? 'grid' : getSavedArchiveMode(),
    },
  }
}

function buildArchiveHash(filters: ArchiveFilters): string {
  const params = new URLSearchParams()
  if (filters.category !== 'All') params.set('category', filters.category)
  if (filters.sensor !== 'All') params.set('sensor', filters.sensor)
  if (filters.device !== 'All') params.set('device', filters.device)
  if (filters.port !== 'All') params.set('port', filters.port)
  if (filters.mode !== 'grid') params.set('mode', filters.mode)
  const qs = params.toString()
  return qs ? `#/archive?${qs}` : '#/archive'
}

export function App() {
  const [allPresets, setAllPresets] = useState<GcamPreset[]>([])
  const [devices, setDevices] = useState<DeviceRecord[]>([])
  const [sensorPools, setSensorPools] = useState<SensorPoolSummary[]>([])
  const [ports, setPorts] = useState<GcamPortSpec[]>([])

  const [initialRoute] = useState(() => parseHashRoute())
  const [view, setView] = useState<RouteView>(initialRoute.view)
  const [archiveFilters, setArchiveFilters] = useState<ArchiveFilters>(
    initialRoute.filters,
  )

  const [selectedPreset, setSelectedPreset] = useState<GcamPreset | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [submitOpen, setSubmitOpen] = useState(false)
  const [pendingPublishFile, setPendingPublishFile] = useState<File | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [theme, setTheme] = useState<ProofTheme>(getInitialTheme)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    const color = THEME_COLORS[theme]
    // Sync browser chrome / mobile status bar color with active proofing surround
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', color)
    })
    try {
      localStorage.setItem('tonal-theme', theme)
    } catch {
      // Ignore storage access errors
    }
  }, [theme])

  // Sync browser Back / Forward with Showcase <-> Archive view
  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashRoute()
      setView(next.view)
      setArchiveFilters(next.filters)
      setSelectedPreset(null)
      setInspectorOpen(false)
      setSearchOpen(false)
      setSubmitOpen(false)
      setPendingPublishFile(null)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // Initial load from real SQLite-backed Hono API
  const loadBootstrap = useCallback(async () => {
    const [presetRes, deviceRes, portRes] = await Promise.all([
      api.getPresets(),
      api.getDevices(),
      api.getPorts(),
    ])
    setAllPresets(presetRes.presets)
    setDevices(deviceRes.devices)
    setSensorPools(deviceRes.sensorPools)
    setPorts(portRes.ports)
  }, [])

  useEffect(() => {
    loadBootstrap().catch(() => {})
  }, [loadBootstrap])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const openArchive = useCallback((patch?: Partial<ArchiveFilters>) => {
    const mode = patch?.mode ?? getSavedArchiveMode()
    const next: ArchiveFilters = {
      ...DEFAULT_ARCHIVE_FILTERS,
      ...patch,
      mode,
    }
    setArchiveFilters(next)
    setView('archive')
    window.location.hash = buildArchiveHash(next)
  }, [])

  const updateArchiveFilters = useCallback((patch: Partial<ArchiveFilters>) => {
    if (patch.mode === 'grid' || patch.mode === 'flow') {
      try {
        localStorage.setItem('tonal-archive-mode', patch.mode)
      } catch {
        // Ignore storage access errors
      }
    }
    setArchiveFilters((prev) => {
      const next = { ...prev, ...patch }
      window.history.replaceState(null, '', buildArchiveHash(next))
      return next
    })
  }, [])

  const resetArchiveFilters = useCallback(() => {
    setArchiveFilters((prev) => {
      const next: ArchiveFilters = { ...DEFAULT_ARCHIVE_FILTERS, mode: prev.mode }
      window.history.replaceState(null, '', buildArchiveHash(next))
      return next
    })
  }, [])

  const backToHome = useCallback(() => {
    setView('home')
    if (window.location.hash.startsWith('#/archive')) {
      window.location.hash = '#/'
    }
  }, [])

  const handlePresetCreated = (preset: GcamPreset) => {
    setAllPresets((prev) => [preset, ...prev])
    setSelectedPreset(preset)
    setNotice(`Published "${preset.title}" (${preset.port}) and auto-pooled compatible phones.`)
    setTimeout(() => setNotice(null), 3600)
  }

  const handleDownloadsUpdated = (
    presetId: string,
    downloadsCount: number,
    downloadsLabel: string,
  ) => {
    setAllPresets((prev) =>
      prev.map((p) =>
        p.id === presetId ? { ...p, downloadsCount, downloads: downloadsLabel } : p,
      ),
    )
    setSelectedPreset((prev) =>
      prev && prev.id === presetId ? { ...prev, downloadsCount, downloads: downloadsLabel } : prev,
    )
  }

  const photoPresets = allPresets.filter((p) => Boolean(p.afterSrc))

  // Build real comparison list: genuine separate before/after frames, plus the
  // verified same-scene courtyard pair (JavaSaBr v53 Natural vs over_noise v1.2)
  const nativePairs = allPresets.filter((p) =>
    Boolean(p.beforeSrc && p.afterSrc && p.beforeSrc !== p.afterSrc),
  )
  const courtyardJava = allPresets.find((p) =>
    p.afterSrc.includes('flag_s23u_java53n_courtyard'),
  )
  const courtyardOvernoise = allPresets.find((p) =>
    p.afterSrc.includes('flag_s23u_overnoise12_courtyard'),
  )
  const comparisonPairs: GcamPreset[] = [
    ...nativePairs,
    ...(courtyardJava && courtyardOvernoise
      ? [
          {
            ...courtyardJava,
            beforeSrc: courtyardOvernoise.afterSrc,
            afterSrc: courtyardJava.afterSrc,
          },
        ]
      : []),
  ]

  return (
    <MotionConfig reducedMotion="user">
      <SmoothScrollProvider
        paused={Boolean(selectedPreset || searchOpen || inspectorOpen || submitOpen)}
        resetKey={view}
      >
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-200">
          <AnimatePresence mode="wait">
            {view === 'archive' ? (
              <motion.div
                key="archive-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: VIEW_EASE }}
              >
                <DarkArchiveDirection
                  presets={allPresets}
                  devices={devices}
                  sensorPools={sensorPools}
                  ports={ports}
                  filters={archiveFilters}
                  theme={theme}
                  onThemeChange={setTheme}
                  onFiltersChange={updateArchiveFilters}
                  onResetFilters={resetArchiveFilters}
                  onBackHome={backToHome}
                  onSelectPreset={setSelectedPreset}
                  onOpenSearch={() => setSearchOpen(true)}
                  onOpenInspector={() => setInspectorOpen(true)}
                  onOpenSubmit={() => setSubmitOpen(true)}
                />
              </motion.div>
            ) : (
              <motion.div
                key="home-view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: VIEW_EASE }}
              >
                <Navbar
                  onOpenSearch={() => setSearchOpen(true)}
                  onOpenInspector={() => setInspectorOpen(true)}
                  onOpenSubmitHint={() => setSubmitOpen(true)}
                  onOpenArchive={() => openArchive({ mode: 'grid' })}
                  presetCount={allPresets.length}
                  theme={theme}
                  onThemeChange={setTheme}
                />

                <main>
                  {allPresets.length > 0 ? (
                    <>
                      {photoPresets.length > 0 && (
                        <ScrollExpansionHero
                          preset={photoPresets[0]}
                          onInspect={setSelectedPreset}
                        />
                      )}

                      {photoPresets.length > 1 && (
                        <ContactFilmstrip
                          presets={photoPresets.slice(0, 6)}
                          onInspect={setSelectedPreset}
                        />
                      )}

                      {photoPresets.length >= 6 && (
                        <GlassFolderPacks
                          presets={photoPresets}
                          onSelectPreset={setSelectedPreset}
                        />
                      )}

                      {comparisonPairs.length > 0 && (
                        <OpticalLoupeBand
                          presets={comparisonPairs.slice(0, 6)}
                          onInspect={setSelectedPreset}
                          eyebrow="Same-Scene Comparison · Real Community Pair"
                          heading="Compare two real configs through glass."
                          outsideLabel={
                            courtyardOvernoise
                              ? `Outside Lens: ${courtyardOvernoise.title}`
                              : 'Outside Lens: Config A'
                          }
                        />
                      )}

                      <DevicePoolBand
                        devices={devices}
                        sensorPools={sensorPools}
                        activeSensorFamily="All"
                        selectedDevice="All"
                        onFilterBySensor={(sensor) => openArchive({ sensor, mode: 'grid' })}
                        onFilterByDevice={(device) => openArchive({ device, mode: 'grid' })}
                        onJumpToGallery={(sensor) => openArchive({ sensor, mode: 'grid' })}
                      />

                      <ArchivePreviewBand
                        presets={allPresets}
                        totalCount={allPresets.length}
                        onOpenArchive={(opts) => openArchive(opts)}
                        onSelectPreset={setSelectedPreset}
                        onOpenInspector={() => setInspectorOpen(true)}
                      />
                    </>
                  ) : (
                    <div className="flex min-h-[70vh] items-center justify-center text-[13px] text-[var(--ink-tertiary)]">
                      Loading archive...
                    </div>
                  )}
                </main>

                <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-footer)] transition-colors duration-200">
                  <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-5 py-10 text-[12.5px] text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:px-8">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-serif-display text-[20px] text-[var(--ink-primary)]">
                        Tonal
                      </span>
                      <span>
                        Visual GCam preset archive · `.xml` &amp; `.agc` parser · sensor pooling engine.
                      </span>
                    </div>
                    <p className="font-mono-num text-[11.5px] text-[var(--ink-tertiary)]">
                      {devices.length} devices · {ports.length} ports · {allPresets.length} configs
                    </p>
                  </div>
                </footer>
              </motion.div>
            )}
          </AnimatePresence>

          <PresetDetailModal
            preset={selectedPreset}
            allPresets={allPresets}
            devices={devices}
            ports={ports}
            onClose={() => setSelectedPreset(null)}
            onSwitchPreset={setSelectedPreset}
            onDownloadsUpdated={handleDownloadsUpdated}
          />

          <SpotlightModal
            open={searchOpen}
            presets={allPresets}
            devices={devices}
            onClose={() => setSearchOpen(false)}
            onSelectPreset={setSelectedPreset}
            onSelectSensorPool={(sensor) => openArchive({ sensor, mode: 'grid' })}
          />

          <ConfigInspectorModal
            open={inspectorOpen}
            presets={allPresets}
            onClose={() => setInspectorOpen(false)}
            onSelectPreset={(preset) => {
              setInspectorOpen(false)
              setSelectedPreset(preset)
            }}
            onOpenArchiveForDevice={(deviceName) => {
              setInspectorOpen(false)
              openArchive({ device: deviceName, mode: 'grid' })
            }}
            onPublishFile={(file) => {
              setInspectorOpen(false)
              setPendingPublishFile(file)
              setSubmitOpen(true)
            }}
          />

          <SubmitPresetModal
            open={submitOpen}
            devices={devices}
            initialConfigFile={pendingPublishFile}
            onClose={() => {
              setSubmitOpen(false)
              setPendingPublishFile(null)
            }}
            onCreated={handlePresetCreated}
          />

          <AnimatePresence>
            {notice && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="fixed right-5 bottom-5 z-50 rounded-full border border-[var(--border-strong)] bg-[var(--pill-bg)] px-4 py-2.5 text-[12.5px] text-[var(--ink-on-pill)] shadow-lg"
              >
                {notice}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </SmoothScrollProvider>
    </MotionConfig>
  )
}

export default App
