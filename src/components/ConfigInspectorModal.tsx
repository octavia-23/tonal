import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileCode2,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react'
import {
  api,
  type GcamPreset,
  type ParsedPreviewResponse,
} from '../lib/api'
import { ToneCurveChart } from './ToneCurveChart'

interface ConfigInspectorModalProps {
  open: boolean
  presets: GcamPreset[]
  onClose: () => void
  onSelectPreset: (preset: GcamPreset) => void
  onOpenArchiveForDevice: (deviceName: string) => void
  onPublishFile: (file: File) => void
}

type KeyTab = 'hardware' | 'look' | 'unsafe'

const FLUID_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]
const MAX_PREVIEW_ROWS = 60
const MAX_FILE_BYTES = 5 * 1024 * 1024

interface SampleConfig {
  label: string
  meta: string
  filename: string
  url: string
}

const SAMPLE_CONFIGS: SampleConfig[] = [
  {
    label: 'JavaSaBr v53 Natural',
    meta: '.agc · AGC 9.2',
    filename: 'JavaSaBr_S23U_AGC92v13_v53_Natural.agc',
    url: '/real-configs/JavaSaBr_S23U_AGC92v13_v53_Natural.agc',
  },
  {
    label: 'Cajamarca Noche',
    meta: '.xml · LMC 8.4',
    filename: 'cajamarca_noche_lmc88.xml',
    url: '/real-configs/cajamarca_noche_lmc88.xml',
  },
  {
    label: 'HAC Earth Muted',
    meta: '.agc · 9,552 keys',
    filename: 'hac.agc',
    url: '/real-configs/hac.agc',
  },
]

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function ConfigInspectorModal({
  open,
  presets,
  onClose,
  onSelectPreset,
  onOpenArchiveForDevice,
  onPublishFile,
}: ConfigInspectorModalProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const dragDepthRef = useRef(0)

  const [isDragging, setIsDragging] = useState(false)
  const [activeFile, setActiveFile] = useState<File | null>(null)
  const [result, setResult] = useState<ParsedPreviewResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingSample, setLoadingSample] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [keyTab, setKeyTab] = useState<KeyTab>('hardware')
  const [keyQuery, setKeyQuery] = useState('')

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const inspectFile = useCallback(async (file: File, sampleTag?: string) => {
    setError(null)

    const lower = file.name.toLowerCase()
    if (!lower.endsWith('.xml') && !lower.endsWith('.agc')) {
      setError('Only .xml and .agc GCam configuration files are supported.')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`File is ${formatBytes(file.size)} — max supported size is 5 MB.`)
      return
    }

    setLoading(true)
    setLoadingSample(sampleTag ?? null)
    setActiveFile(file)
    setKeyQuery('')

    try {
      const parsed = await api.parseConfigFile(file)
      setResult(parsed)
      // Lead with quarantined or isolated hardware keys so the transplant boundary is immediately visible
      if (parsed.parsed.unsafeKeys.length > 0) {
        setKeyTab('unsafe')
      } else if (Object.keys(parsed.parsed.hardwareKeys).length > 0) {
        setKeyTab('hardware')
      } else {
        setKeyTab('look')
      }
    } catch (err) {
      setResult(null)
      setError(err instanceof Error ? err.message : 'Failed to parse config file.')
    } finally {
      setLoading(false)
      setLoadingSample(null)
    }
  }, [])

  const handleLoadSample = useCallback(
    async (sample: SampleConfig) => {
      setError(null)
      setLoading(true)
      setLoadingSample(sample.filename)
      try {
        const res = await fetch(sample.url)
        if (!res.ok) throw new Error(`Could not load sample (${res.status})`)
        const text = await res.text()
        const file = new File([text], sample.filename, { type: 'application/xml' })
        await inspectFile(file, sample.filename)
      } catch (err) {
        setResult(null)
        setLoading(false)
        setLoadingSample(null)
        setError(err instanceof Error ? err.message : 'Failed to load sample config.')
      }
    },
    [inspectFile],
  )

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current += 1
    setIsDragging(true)
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current -= 1
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0
      setIsDragging(false)
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current = 0
    setIsDragging(false)
    const dropped = e.dataTransfer.files?.[0]
    if (dropped) {
      void inspectFile(dropped)
    }
  }

  const resetInspector = () => {
    setActiveFile(null)
    setResult(null)
    setError(null)
    setKeyQuery('')
    if (inputRef.current) inputRef.current.value = ''
  }

  const presetById = useMemo(() => {
    const map = new Map<string, GcamPreset>()
    for (const p of presets) map.set(p.id, p)
    return map
  }, [presets])

  const keyEntries = useMemo(() => {
    if (!result) return { rows: [] as [string, string][], total: 0 }
    const q = keyQuery.trim().toLowerCase()

    let source: [string, string][]
    if (keyTab === 'hardware') {
      source = Object.entries(result.parsed.hardwareKeys)
    } else if (keyTab === 'look') {
      source = Object.entries(result.parsed.lookKeys)
    } else {
      source = result.parsed.unsafeKeys.map((k) => [k, 'quarantined'])
    }

    const filtered = q
      ? source.filter(([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q))
      : source

    return {
      rows: filtered.slice(0, MAX_PREVIEW_ROWS),
      total: filtered.length,
    }
  }, [result, keyTab, keyQuery])

  const lookCount = result ? Object.keys(result.parsed.lookKeys).length : 0
  const hwCount = result ? Object.keys(result.parsed.hardwareKeys).length : 0
  const unsafeCount = result ? result.parsed.unsafeKeys.length : 0

  const tabMeta: { id: KeyTab; label: string; count: number }[] = [
    { id: 'hardware', label: 'HW Isolated', count: hwCount },
    { id: 'look', label: 'Look Keys', count: lookCount },
    { id: 'unsafe', label: 'Quarantined', count: unsafeCount },
  ]

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="config-inspector-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: FLUID_EASE }}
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
            initial={{ opacity: 0, y: 14, scale: 0.978 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: 10,
              scale: 0.986,
              transition: { duration: 0.18, ease: FLUID_EASE },
            }}
            transition={{ duration: 0.28, ease: FLUID_EASE }}
            className="thin-scroll relative z-10 max-h-[92dvh] w-full max-w-5xl overflow-y-auto rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] pb-[env(safe-area-inset-bottom)] text-[var(--ink-primary)] shadow-[0_36px_96px_-20px_rgba(0,0,0,0.68)]"
          >
            {/* Sticky Header */}
            <div className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-header)] px-5 py-4 backdrop-blur-md sm:px-7">
              <div className="min-w-0">
                <p className="font-mono-num text-[10.5px] tracking-[0.12em] text-[var(--accent)] uppercase">
                  Config Inspector · POST /api/presets/parse
                </p>
                <h2
                  id="config-inspector-title"
                  className="font-serif-display mt-0.5 text-[24px] leading-tight text-[var(--ink-primary)] sm:text-[28px]"
                >
                  Inspect any .xml or .agc
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {result && (
                  <button
                    type="button"
                    onClick={resetInspector}
                    className="pressable hidden h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 text-[12px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] sm:inline-flex"
                  >
                    Inspect another
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="pressable inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                  aria-label="Close config inspector"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-7">
              {/* Kibo-inspired Dropzone + Real One-Click Samples */}
              <div
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    inputRef.current?.click()
                  }
                }}
                aria-label="Drop a .xml or .agc file to inspect, or click to browse"
                className={`group relative cursor-pointer rounded-[12px] border border-dashed transition-colors duration-200 ${
                  isDragging
                    ? 'border-[var(--accent)] bg-[var(--accent)]/[0.08]'
                    : result
                      ? 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3.5 hover:border-[var(--border-strong)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-card)] px-6 py-10 hover:border-[var(--accent)]'
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".xml,.agc"
                  className="sr-only"
                  onChange={(e) => {
                    const picked = e.target.files?.[0]
                    if (picked) void inspectFile(picked)
                  }}
                />

                {result ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-[var(--ink-primary)]">
                          {activeFile?.name}
                        </p>
                        <p className="font-mono-num text-[11px] text-[var(--ink-tertiary)]">
                          {activeFile ? formatBytes(activeFile.size) : ''} · root &lt;{result.parsed.rootTag}&gt; ·{' '}
                          {result.parsed.totalKeys.toLocaleString()} keys parsed live
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-num inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                      {loading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                          Parsing...
                        </>
                      ) : (
                        'Drop or click to replace'
                      )}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--accent)]">
                      {loading && !loadingSample ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <FileCode2 className="h-5 w-5" />
                      )}
                    </div>
                    <p className="mt-3.5 text-[15px] font-medium text-[var(--ink-primary)]">
                      {isDragging
                        ? 'Release to parse with backend engine'
                        : 'Drop your .xml or .agc file here'}
                    </p>
                    <p className="mt-1 max-w-md text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
                      Parsed deterministically on the server with zero sign-up. XXE and DOCTYPE
                      payloads are rejected, Camera2 hardware keys are isolated, and tone curves are
                      matched against the live archive.
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] transition-colors group-hover:border-[var(--border-strong)]">
                      <Upload className="h-3.5 w-3.5" />
                      Choose local file
                    </span>
                  </div>
                )}
              </div>

              {/* One-click real bundled sample configs */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="mr-1 font-mono-num text-[10.5px] tracking-[0.08em] text-[var(--ink-tertiary)] uppercase">
                  Try real config:
                </span>
                {SAMPLE_CONFIGS.map((sample) => {
                  const isBusy = loadingSample === sample.filename
                  const isCurrent = activeFile?.name === sample.filename && Boolean(result)
                  return (
                    <button
                      key={sample.filename}
                      type="button"
                      disabled={loading}
                      onClick={() => void handleLoadSample(sample)}
                      className={`pressable inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] transition-colors disabled:opacity-55 ${
                        isCurrent
                          ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--ink-primary)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {isBusy && <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" />}
                      <span className="font-medium">{sample.label}</span>
                      <span className="font-mono-num text-[10.5px] text-[var(--ink-tertiary)]">
                        {sample.meta}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Backend Validation / Parse Error */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: FLUID_EASE }}
                  className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-red-400/35 bg-red-500/10 px-4 py-3 text-[12.5px] text-red-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                  <span>{error}</span>
                </motion.div>
              )}

              {/* Parsed Results Grid */}
              <AnimatePresence mode="wait">
                {result && (
                  <motion.div
                    key={activeFile?.name ?? 'parsed'}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: FLUID_EASE }}
                    className="mt-6 space-y-6"
                  >
                    {/* Summary KPI Row */}
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                        <p className="font-mono-num text-[10px] text-[var(--ink-tertiary)] uppercase">
                          Detected Port
                        </p>
                        <p className="font-mono-num mt-1 text-[14px] font-medium text-[var(--ink-primary)]">
                          {result.parsed.detectedPort}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                        <p className="font-mono-num text-[10px] text-[var(--ink-tertiary)] uppercase">
                          Style Cluster
                        </p>
                        <p className="mt-1 truncate text-[13.5px] font-medium text-[var(--ink-primary)]">
                          {result.parsed.styleCluster}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                        <p className="font-mono-num text-[10px] text-[var(--ink-tertiary)] uppercase">
                          Total Keys
                        </p>
                        <p className="font-mono-num mt-1 text-[16px] font-medium text-[var(--ink-primary)]">
                          {result.parsed.totalKeys.toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                        <p className="font-mono-num text-[10px] text-[var(--ink-tertiary)] uppercase">
                          Portable Look
                        </p>
                        <p className="font-mono-num mt-1 text-[16px] font-medium text-[var(--ink-primary)]">
                          {lookCount.toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                        <p className="font-mono-num text-[10px] text-[var(--ink-tertiary)] uppercase">
                          HW Isolated
                        </p>
                        <p className="font-mono-num mt-1 text-[16px] font-medium text-[var(--accent)]">
                          {hwCount.toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                        <p className="font-mono-num text-[10px] text-[var(--ink-tertiary)] uppercase">
                          Quarantined
                        </p>
                        <p
                          className={`font-mono-num mt-1 text-[16px] font-medium ${
                            unsafeCount > 0 ? 'text-amber-300' : 'text-[var(--ink-primary)]'
                          }`}
                        >
                          {unsafeCount.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* Main Split: Curve + Matches | Key Isolation Inspector */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      {/* Left Column: Curve + Warnings + Nearest Matches + Devices */}
                      <div className="space-y-4 lg:col-span-5">
                        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
                          <ToneCurveChart curve={result.parsed.curve} />

                          <div className="flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono-num tracking-[0.08em] text-[var(--ink-tertiary)] uppercase">
                                Structural Audit
                              </span>
                              <span className="font-mono-num text-[var(--ink-secondary)]">
                                HDR+ {result.parsed.hdrFrames}f
                              </span>
                            </div>

                            <div className="mt-2.5 space-y-1.5 text-[12px] text-[var(--ink-secondary)]">
                              <div className="flex items-center justify-between">
                                <span>Root XML tag</span>
                                <span className="font-mono-num text-[var(--ink-primary)]">
                                  &lt;{result.parsed.rootTag}&gt;
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span>External .cube LUT</span>
                                <span className="font-mono-num text-[var(--ink-primary)]">
                                  {result.parsed.lutReference ?? 'None'}
                                </span>
                              </div>
                            </div>

                            {result.parsed.warnings.length > 0 && (
                              <ul className="mt-3 space-y-1 border-t border-[var(--border-hairline)] pt-2.5 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                                {result.parsed.warnings.map((w, i) => (
                                  <li key={i} className="flex items-start gap-1.5">
                                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                                    <span>{w}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>

                        {/* Nearest Matching Presets in Live Archive */}
                        {result.similar.length > 0 && (
                          <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                            <p className="font-mono-num mb-3 text-[10.5px] tracking-[0.1em] text-[var(--ink-tertiary)] uppercase">
                              Nearest Matching Looks in Archive
                            </p>
                            <div className="space-y-2">
                              {result.similar.map((s) => {
                                const full = presetById.get(s.id)
                                return (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => {
                                      if (full) onSelectPreset(full)
                                    }}
                                    className="group flex w-full items-center gap-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2 text-left transition-colors hover:border-[var(--border-strong)]"
                                  >
                                    {full?.afterSrc ? (
                                      <img
                                        src={full.afterSrc}
                                        alt={s.title}
                                        className="h-11 w-11 shrink-0 rounded-[4px] object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-tertiary)]">
                                        <FileCode2 className="h-4 w-4" />
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-[13px] font-medium text-[var(--ink-primary)]">
                                        {s.title}
                                      </p>
                                      <p className="truncate font-mono-num text-[10.5px] text-[var(--ink-tertiary)]">
                                        {s.styleCluster}
                                        {full ? ` · ${full.port}` : ''}
                                      </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5 pr-1">
                                      <span className="font-mono-num text-[11.5px] font-medium text-[var(--accent)]">
                                        {s.similarityScore}%
                                      </span>
                                      <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-tertiary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--ink-primary)]" />
                                    </div>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )}

                        {/* Suggested Devices */}
                        <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                          <div className="mb-2 flex items-center gap-1.5 font-mono-num text-[10.5px] tracking-[0.1em] text-[var(--ink-tertiary)] uppercase">
                            <Smartphone className="h-3.5 w-3.5" />
                            Suggested Devices
                          </div>
                          {result.suggestedDevices.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {result.suggestedDevices.slice(0, 6).map((d) => (
                                <button
                                  key={d.id}
                                  type="button"
                                  onClick={() => onOpenArchiveForDevice(d.name)}
                                  className="pressable inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 text-[11.5px] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                                >
                                  <span>{d.name}</span>
                                  <span className="font-mono-num text-[10px] text-[var(--ink-tertiary)]">
                                    {d.sensorFamily}
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[12px] leading-relaxed text-[var(--ink-secondary)]">
                              No hardcoded device hint inside XML keys — safe to transplant across
                              any pooled device once hardware keys are stripped.
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right Column: Live Key Bucket Inspector (Motion Primitives layoutId tabs) */}
                      <div className="flex min-h-[380px] flex-col rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] lg:col-span-7">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
                          <div className="relative inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
                            {tabMeta.map((t) => {
                              const active = keyTab === t.id
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setKeyTab(t.id)}
                                  className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                                    active
                                      ? 'text-[var(--ink-on-pill)]'
                                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                                  }`}
                                >
                                  {active && (
                                    <motion.span
                                      layoutId="inspector-key-tab"
                                      transition={{ type: 'spring', duration: 0.3, bounce: 0 }}
                                      className="absolute inset-0 -z-10 rounded-full bg-[var(--pill-bg)]"
                                    />
                                  )}
                                  <span>{t.label}</span>
                                  <span
                                    className={`font-mono-num text-[10px] ${
                                      active ? 'opacity-75' : 'text-[var(--ink-tertiary)]'
                                    }`}
                                  >
                                    {t.count.toLocaleString()}
                                  </span>
                                </button>
                              )
                            })}
                          </div>

                          <div className="relative flex-1 sm:max-w-[200px]">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-tertiary)]" />
                            <input
                              type="text"
                              value={keyQuery}
                              onChange={(e) => setKeyQuery(e.target.value)}
                              placeholder="Filter keys..."
                              aria-label="Filter parsed XML keys"
                              className="h-8 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] pr-3 pl-8 text-[12px] text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-tertiary)] focus:border-[var(--accent)]"
                            />
                          </div>
                        </div>

                        {/* Bucket Explanation Line */}
                        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 px-4 py-2 text-[11.5px] text-[var(--ink-secondary)]">
                          {keyTab === 'hardware' && (
                            <span>
                              Camera2 lens IDs, noise/AWB models, and black levels isolated so
                              transplanting onto another sensor won&apos;t crash GCam.
                            </span>
                          )}
                          {keyTab === 'look' && (
                            <span>
                              Portable tone, contrast, gamma, sharpening, and color grading keys
                              kept during cross-device look export.
                            </span>
                          )}
                          {keyTab === 'unsafe' && (
                            <span className="inline-flex items-center gap-1.5">
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                              Keys flagged and quarantined for safety before merging or storage.
                            </span>
                          )}
                        </div>

                        {/* Scrollable Key Table */}
                        <div className="thin-scroll max-h-[380px] flex-1 overflow-y-auto px-4 py-2">
                          {keyEntries.rows.length === 0 ? (
                            <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center">
                              <ShieldCheck className="h-5 w-5 text-[var(--ink-tertiary)]" />
                              <p className="mt-2 text-[12.5px] text-[var(--ink-secondary)]">
                                {keyQuery
                                  ? `No keys match "${keyQuery}".`
                                  : keyTab === 'unsafe'
                                    ? 'No unsafe keys detected in this config.'
                                    : 'No keys found in this bucket.'}
                              </p>
                            </div>
                          ) : (
                            <div className="divide-y divide-[var(--border-hairline)] font-mono-num text-[11.5px]">
                              {keyEntries.rows.map(([k, v]) => (
                                <div
                                  key={k}
                                  className="flex items-baseline justify-between gap-4 py-2"
                                >
                                  <span className="min-w-0 truncate text-[var(--ink-primary)]" title={k}>
                                    {k}
                                  </span>
                                  <span
                                    className="max-w-[140px] shrink-0 truncate text-[var(--ink-secondary)]"
                                    title={v}
                                  >
                                    {v || '""'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Key Count Footer + Publish Handoff */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] px-4 py-3 text-[11.5px]">
                          <span className="font-mono-num text-[var(--ink-tertiary)]">
                            Showing {keyEntries.rows.length} of {keyEntries.total.toLocaleString()}{' '}
                            {keyTab} keys
                          </span>

                          {activeFile && (
                            <button
                              type="button"
                              onClick={() => onPublishFile(activeFile)}
                              className="pressable inline-flex items-center gap-1.5 rounded-full bg-[var(--pill-bg)] px-4 py-1.5 text-[12px] font-medium text-[var(--ink-on-pill)] hover:bg-[var(--pill-bg-hover)]"
                            >
                              <span>Publish this config</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
