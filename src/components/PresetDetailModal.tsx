import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  GitCompare,
  Sparkles,
  X,
} from 'lucide-react'
import {
  api,
  triggerTextDownload,
  type CompareResponse,
  type DeviceRecord,
  type GcamPortSpec,
  type GcamPreset,
  type MergeOutput,
  type PooledDeviceMatch,
} from '../lib/api'
import { CompareSlider } from './CompareSlider'
import { ToneCurveChart } from './ToneCurveChart'

interface PresetDetailModalProps {
  preset: GcamPreset | null
  allPresets: GcamPreset[]
  devices: DeviceRecord[]
  ports: GcamPortSpec[]
  onClose: () => void
  onSwitchPreset: (preset: GcamPreset) => void
  onDownloadsUpdated: (presetId: string, downloadsCount: number, downloadsLabel: string) => void
}

const FLUID_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]

export function PresetDetailModal({
  preset,
  allPresets,
  devices,
  ports,
  onClose,
  onSwitchPreset,
  onDownloadsUpdated,
}: PresetDetailModalProps) {
  const [selectedDeviceId, setSelectedDeviceId] = useState('')
  const [selectedPortId, setSelectedPortId] = useState('')
  const [activeTab, setActiveTab] = useState<'diff' | 'compare' | 'export'>('diff')
  const [downloaded, setDownloaded] = useState(false)
  const [copied, setCopied] = useState(false)

  const [similarPresets, setSimilarPresets] = useState<GcamPreset[]>([])
  const [pooledDevices, setPooledDevices] = useState<PooledDeviceMatch[]>([])
  const [merged, setMerged] = useState<MergeOutput | null>(null)
  const [compareOtherId, setCompareOtherId] = useState('')
  const [compareResult, setCompareResult] = useState<CompareResponse | null>(null)

  // Initialize selections & load live similar/pooled metadata
  useEffect(() => {
    if (!preset) return
    const defaultDevice =
      devices.find((d) => d.id === preset.sourceDeviceId) ?? devices[0]
    if (defaultDevice) setSelectedDeviceId(defaultDevice.id)
    setSelectedPortId(preset.portId)
    setActiveTab('diff')
    setDownloaded(false)
    setCopied(false)

    const firstOther = allPresets.find((p) => p.id !== preset.id)
    if (firstOther) setCompareOtherId(firstOther.id)

    let cancelled = false
    api
      .getPresetDetail(preset.id)
      .then((res) => {
        if (cancelled) return
        setSimilarPresets(res.similarPresets)
        setPooledDevices(res.pooledDevices)
      })
      .catch(() => {})

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const inField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)

      if (e.key === 'Escape') {
        onClose()
        return
      }
      if (inField || allPresets.length < 2) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const idx = allPresets.findIndex((p) => p.id === preset.id)
        if (idx < 0) return
        e.preventDefault()
        const nextIdx =
          e.key === 'ArrowRight'
            ? (idx + 1) % allPresets.length
            : (idx - 1 + allPresets.length) % allPresets.length
        onSwitchPreset(allPresets[nextIdx])
      }
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    return () => {
      cancelled = true
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [preset?.id, devices, allPresets, onClose, onSwitchPreset])

  // Live deterministic cross-device / cross-port merge preview
  useEffect(() => {
    if (!preset || !selectedDeviceId) return
    let cancelled = false
    api
      .mergePreset(preset.id, selectedDeviceId, selectedPortId || undefined)
      .then((res) => {
        if (!cancelled) setMerged(res)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [preset?.id, selectedDeviceId, selectedPortId])

  // Live Preset A vs Preset B comparison
  useEffect(() => {
    if (!preset || !compareOtherId || compareOtherId === preset.id) return
    let cancelled = false
    api
      .comparePresets(preset.id, compareOtherId)
      .then((res) => {
        if (!cancelled) setCompareResult(res)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [preset?.id, compareOtherId])

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) ?? devices[0]
  const selectedPort = ports.find((p) => p.id === selectedPortId) ?? ports[0]

  const handleDownload = async () => {
    if (!preset || !selectedDevice) return
    try {
      const res = await api.downloadPreset(preset.id, selectedDevice.id, selectedPort?.id)
      triggerTextDownload(res.filename, res.content, res.contentType)
      setMerged(res)
      if (typeof res.downloadsCount === 'number' && res.downloads) {
        onDownloadsUpdated(preset.id, res.downloadsCount, res.downloads)
      }
      setDownloaded(true)
      setTimeout(() => setDownloaded(false), 2200)
    } catch {
      // ignore transient error
    }
  }

  const handleCopyExport = async () => {
    if (!merged?.content) return
    try {
      await navigator.clipboard.writeText(merged.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <AnimatePresence>
      {preset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preset-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: FLUID_EASE }}
            onClick={onClose}
            className="absolute inset-0"
            style={{
              backgroundColor: 'var(--bg-modal-overlay)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
            }}
          />

          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, scale: 0.975, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{
              opacity: 0,
              scale: 0.985,
              y: 10,
              transition: { duration: 0.18, ease: FLUID_EASE },
            }}
            transition={{ duration: 0.3, ease: FLUID_EASE }}
            className="thin-scroll relative z-10 max-h-[92dvh] w-full max-w-6xl overflow-y-auto rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] pb-[env(safe-area-inset-bottom)] text-[var(--ink-primary)] shadow-[0_36px_96px_-20px_rgba(0,0,0,0.68)]"
          >
            {/* Header */}
            <div className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-header)] px-5 py-4 backdrop-blur-md sm:px-7">
              <div className="flex min-w-0 items-baseline gap-3">
                <h2
                  id="preset-modal-title"
                  className="font-serif-display truncate text-[24px] leading-none text-[var(--ink-primary)] sm:text-[28px]"
                >
                  {preset.title}
                </h2>
                <span className="font-mono-num hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)] sm:inline-block">
                  {preset.styleCluster} · {preset.port}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {allPresets.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const idx = allPresets.findIndex((p) => p.id === preset.id)
                        if (idx < 0) return
                        onSwitchPreset(allPresets[(idx - 1 + allPresets.length) % allPresets.length])
                      }}
                      className="pressable inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                      aria-label="Previous preset (Left arrow)"
                      title="Previous (←)"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const idx = allPresets.findIndex((p) => p.id === preset.id)
                        if (idx < 0) return
                        onSwitchPreset(allPresets[(idx + 1) % allPresets.length])
                      }}
                      className="pressable inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                      aria-label="Next preset (Right arrow)"
                      title="Next (→)"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                  aria-label="Close inspection view"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-7 p-5 sm:p-7 lg:grid-cols-12">
              {/* Left Column */}
              <div className="lg:col-span-7">
                {preset.afterSrc ? (
                  preset.beforeSrc && preset.beforeSrc !== preset.afterSrc ? (
                    <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 sm:p-4">
                      <CompareSlider
                        beforeSrc={preset.beforeSrc}
                        afterSrc={preset.afterSrc}
                        alt={preset.title}
                        aspectRatio={preset.aspectRatio}
                        beforeLabel="Stock Camera"
                        afterLabel={preset.title}
                        enableLoupeToggle
                      />
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 sm:p-4">
                      <div
                        style={{ aspectRatio: preset.aspectRatio }}
                        className="relative max-h-[540px] w-full overflow-hidden rounded-[6px] bg-black"
                      >
                        <img
                          src={preset.afterSrc}
                          alt={preset.title}
                          className="h-full w-full object-contain"
                        />
                        <span className="font-mono-num absolute top-3 left-3 rounded-full bg-black/70 px-2.5 py-1 text-[10px] tracking-[0.06em] text-[#F6F3EE] uppercase backdrop-blur-sm">
                          Real community output
                        </span>
                      </div>
                      {(() => {
                        const postProcessedFlag = preset.exif.flags?.find((f) =>
                          /^post-processed:/i.test(f),
                        )
                        if (postProcessedFlag) {
                          return (
                            <p className="mt-2.5 text-[11.5px] text-[var(--ink-tertiary)]">
                              Real community capture with post-processing noted in EXIF ({postProcessedFlag.replace(/^post-processed:\s*/i, '')}).
                            </p>
                          )
                        }
                        return (
                          <p className="mt-2.5 text-[11.5px] text-[var(--ink-tertiary)]">
                            Original real community capture from source release. Use <strong className="font-medium text-[var(--ink-secondary)]">← / →</strong> to step through presets.
                          </p>
                        )
                      })()}
                    </div>
                  )
                ) : (
                  <div className="flex min-h-[260px] flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-8 text-center">
                    <p className="font-mono-num text-[11px] tracking-[0.1em] text-[var(--accent)] uppercase">
                      Real Config File · No Sample Photo Yet
                    </p>
                    <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
                      This real `.xml`/`.agc` file was imported directly from its public repository
                      without an unwatermarked sample photo. Export a Telegram Desktop chat backup
                      and run <code className="font-mono-num">importTelegram.ts</code> to attach real captures.
                    </p>
                  </div>
                )}

                {/* EXIF Verification Bar */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-3 text-[12px]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                      <BadgeCheck
                        className={`h-4 w-4 ${preset.exif.verified ? 'text-[var(--accent)]' : 'text-[var(--ink-tertiary)]'}`}
                      />
                      {preset.exif.verified ? 'EXIF Verified' : 'Reference Metadata'}
                    </span>
                    <span className="text-[var(--ink-secondary)]">{preset.exif.device}</span>
                    <span className="font-mono-num text-[var(--ink-secondary)]">
                      {preset.exif.sensor}
                    </span>
                  </div>
                  <div className="font-mono-num flex items-center gap-3 text-[11px] text-[var(--ink-tertiary)]">
                    <span>{preset.exif.focalLength}</span>
                    <span>{preset.exif.aperture}</span>
                    <span>{preset.exif.shutter}</span>
                    <span>ISO {preset.exif.iso}</span>
                  </div>
                </div>

                <p className="mt-4 text-[14px] leading-[1.65] text-[var(--ink-secondary)]">
                  {preset.description}
                </p>

                {/* Same Style Across Devices */}
                {similarPresets.length > 0 && (
                  <div className="mt-6 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                    <div className="mb-3 flex items-center gap-1.5 text-[11px] font-medium tracking-[0.06em] text-[var(--ink-tertiary)] uppercase">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                      <span>Same Style Across Devices</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {similarPresets.map((sim) => (
                        <button
                          key={sim.id}
                          type="button"
                          onClick={() => onSwitchPreset(sim)}
                          className="pressable group overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1.5 text-left hover:border-[var(--border-strong)]"
                        >
                          {sim.afterSrc ? (
                            <img
                              src={sim.afterSrc}
                              alt={sim.title}
                              className="h-16 w-full rounded-[5px] object-cover"
                            />
                          ) : (
                            <div className="flex h-16 w-full items-center justify-center rounded-[5px] bg-[var(--bg-card)] font-mono-num text-[10px] text-[var(--ink-tertiary)] uppercase">
                              {sim.port.toLowerCase().includes('agc') ? '.AGC' : '.XML'}
                            </div>
                          )}
                          <p className="mt-1.5 truncate text-[11px] font-medium text-[var(--ink-primary)]">
                            {sim.title}
                          </p>
                          <div className="flex items-center justify-between text-[9.5px] text-[var(--ink-tertiary)]">
                            <span className="truncate">{sim.exif.device}</span>
                            <span className="font-mono-num shrink-0 text-[var(--accent)]">
                              {sim.similarityScore}%
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Pooled Compatible Phones */}
                {pooledDevices.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="mr-1 font-mono-num text-[10px] tracking-[0.06em] text-[var(--ink-tertiary)] uppercase">
                      Pooled siblings:
                    </span>
                    {pooledDevices.map((m) => (
                      <button
                        key={m.device.id}
                        type="button"
                        onClick={() => setSelectedDeviceId(m.device.id)}
                        className={`pressable rounded-full border px-2.5 py-0.5 transition-colors ${
                          selectedDeviceId === m.device.id
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--ink-primary)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {m.device.name}{' '}
                        <span className="font-mono-num opacity-65">{m.compatibilityScore}%</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Export + Tabs */}
              <div className="flex flex-col gap-5 lg:col-span-5">
                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-5">
                  <p className="font-mono-num text-[11px] font-medium tracking-[0.08em] text-[var(--ink-tertiary)] uppercase">
                    Cross-Device &amp; Cross-Port Export
                  </p>
                  <p className="mt-1 text-[12.5px] leading-[1.45] text-[var(--ink-secondary)]">
                    Deterministically merges this look onto your target phone&rsquo;s verified
                    Camera2 IDs and exports native `.xml` or BigKaka `.agc`.
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-[11px] font-medium text-[var(--ink-secondary)]">
                      Target Phone
                      <select
                        value={selectedDeviceId}
                        onChange={(e) => setSelectedDeviceId(e.target.value)}
                        className="mt-1 h-10 w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[12.5px] font-medium text-[var(--ink-primary)] outline-none hover:border-[var(--border-strong)] focus:border-[var(--ink-primary)]"
                      >
                        {devices.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.sensorFamily})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-[11px] font-medium text-[var(--ink-secondary)]">
                      Output Format / Port
                      <select
                        value={selectedPortId}
                        onChange={(e) => setSelectedPortId(e.target.value)}
                        className="mt-1 h-10 w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[12.5px] font-medium text-[var(--ink-primary)] outline-none hover:border-[var(--border-strong)] focus:border-[var(--ink-primary)]"
                      >
                        {ports.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.extension})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownload}
                    className="pressable mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--pill-bg)] px-5 text-[13.5px] font-medium text-[var(--ink-on-pill)] hover:bg-[var(--pill-bg-hover)]"
                  >
                    {downloaded ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Downloaded {selectedPort?.extension ?? '.xml'}</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" />
                        <span>
                          Download {selectedPort?.extension ?? '.xml'} for{' '}
                          {selectedDevice?.name ?? 'device'}
                        </span>
                      </>
                    )}
                  </button>

                  {preset.rawConfigUrl && (
                    <a
                      href={preset.rawConfigUrl}
                      download
                      className="pressable mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-[12px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download original unmodified file</span>
                    </a>
                  )}

                  {merged && (
                    <div className="mt-3 flex items-start gap-2 rounded-[6px] bg-[var(--bg-subtle)] px-3 py-2 text-[11px] text-[var(--ink-secondary)]">
                      <FolderOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-tertiary)]" />
                      <span className="font-mono-num break-all">{merged.installPath}</span>
                    </div>
                  )}

                  {selectedPort?.downloadUrl && (
                    <a
                      href={selectedPort.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pressable mt-2.5 flex items-center justify-between gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-3 py-2 text-[11.5px] text-[var(--ink-primary)] hover:border-[var(--accent)]/60"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          Get {selectedPort.name} APK ({selectedPort.version})
                        </span>
                        <span className="block font-mono-num text-[10px] text-[var(--ink-tertiary)]">
                          celsoazevedo.com · {selectedPort.developer} · {selectedPort.minAndroid}
                        </span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    </a>
                  )}
                </div>

                {/* Animated Tab Switcher */}
                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
                    <div className="flex items-center gap-4">
                      {(
                        [
                          { id: 'diff', label: 'Curve & Diff' },
                          { id: 'compare', label: 'Compare A vs B' },
                          { id: 'export', label: `Merged ${selectedPort?.extension ?? '.xml'}` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`relative -mb-[11px] pb-2.5 text-[12px] font-medium transition-colors ${
                            activeTab === tab.id
                              ? 'text-[var(--ink-primary)]'
                              : 'text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {tab.label}
                          {activeTab === tab.id && (
                            <motion.span
                              layoutId="detail-modal-tab-underline"
                              transition={{ duration: 0.25, ease: FLUID_EASE }}
                              className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[var(--ink-primary)]"
                            />
                          )}
                        </button>
                      ))}
                    </div>

                    {activeTab === 'export' && (
                      <button
                        type="button"
                        onClick={handleCopyExport}
                        className="pressable inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                      >
                        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>

                  <AnimatePresence mode="wait">
                    {activeTab === 'diff' && (
                      <motion.div
                        key="tab-diff"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22, ease: FLUID_EASE }}
                        className="space-y-4"
                      >
                        <ToneCurveChart curve={preset.curve} />

                        <div className="divide-y divide-[var(--border-hairline)] text-[12px]">
                          <div className="grid grid-cols-12 pb-2 text-[10px] font-medium tracking-[0.06em] text-[var(--ink-tertiary)] uppercase">
                            <span className="col-span-6">Parameter</span>
                            <span className="col-span-3 text-right">Stock</span>
                            <span className="col-span-3 text-right">Preset</span>
                          </div>
                          {preset.params.map((p) => (
                            <div key={p.key} className="grid grid-cols-12 items-center py-2">
                              <span className="col-span-6 pr-2 font-medium text-[var(--ink-primary)]">
                                {p.label}
                              </span>
                              <span className="font-mono-num col-span-3 text-right text-[var(--ink-tertiary)]">
                                {p.stock}
                              </span>
                              <span className="font-mono-num col-span-3 text-right font-medium text-[var(--accent)]">
                                {p.preset}
                              </span>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}

                    {activeTab === 'compare' && (
                      <motion.div
                        key="tab-compare"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22, ease: FLUID_EASE }}
                        className="space-y-4"
                      >
                        <label className="block text-[11px] font-medium text-[var(--ink-secondary)]">
                          Compare {preset.title} against:
                          <select
                            value={compareOtherId}
                            onChange={(e) => setCompareOtherId(e.target.value)}
                            className="mt-1 h-9 w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[12.5px] font-medium text-[var(--ink-primary)] outline-none"
                          >
                            {allPresets
                              .filter((p) => p.id !== preset.id)
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.title} ({p.exif.device} · {p.port})
                                </option>
                              ))}
                          </select>
                        </label>

                        {compareResult && (
                          <>
                            <div className="flex items-center justify-between rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[12px]">
                              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                                <GitCompare className="h-3.5 w-3.5 text-[var(--accent)]" />
                                Look Similarity
                              </span>
                              <span className="font-mono-num text-[14px] font-medium text-[var(--accent)]">
                                {compareResult.similarityScore}%
                              </span>
                            </div>

                            <div className="divide-y divide-[var(--border-hairline)] text-[11.5px]">
                              <div className="grid grid-cols-12 pb-1.5 text-[9.5px] font-medium tracking-[0.06em] text-[var(--ink-tertiary)] uppercase">
                                <span className="col-span-6">Key</span>
                                <span className="col-span-3 truncate text-right">A</span>
                                <span className="col-span-3 truncate text-right">B</span>
                              </div>
                              {compareResult.diffs.slice(0, 10).map((d) => (
                                <div key={d.key} className="grid grid-cols-12 items-center py-1.5">
                                  <span className="font-mono-num col-span-6 truncate pr-2 text-[var(--ink-secondary)]">
                                    {d.key}
                                  </span>
                                  <span className="font-mono-num col-span-3 text-right text-[var(--ink-primary)]">
                                    {d.valueA}
                                  </span>
                                  <span
                                    className={`font-mono-num col-span-3 text-right ${
                                      d.changed
                                        ? 'font-medium text-[var(--accent)]'
                                        : 'text-[var(--ink-tertiary)]'
                                    }`}
                                  >
                                    {d.valueB}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                      </motion.div>
                    )}

                    {activeTab === 'export' && (
                      <motion.div
                        key="tab-export"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22, ease: FLUID_EASE }}
                      >
                        <pre className="thin-scroll font-mono-num max-h-[380px] overflow-auto rounded-[6px] border border-white/10 bg-[#0D0C0B] p-3.5 text-[11px] leading-[1.55] text-[#E9E4DC]">
                          <code>{merged?.content ?? 'Generating config...'}</code>
                        </pre>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <p className="px-1 text-[11.5px] text-[var(--ink-tertiary)]">
                  Created by{' '}
                  <span className="font-medium text-[var(--ink-secondary)]">
                    @{preset.author}
                  </span>{' '}
                  · {preset.updatedAt} · {preset.downloads} downloads
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
