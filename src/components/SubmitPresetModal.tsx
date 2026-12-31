import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  ImagePlus,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react'
import { api, type DeviceRecord, type GcamPreset, type ParsedPreviewResponse } from '../lib/api'
import { ToneCurveChart } from './ToneCurveChart'

interface SubmitPresetModalProps {
  open: boolean
  devices: DeviceRecord[]
  initialConfigFile?: File | null
  onClose: () => void
  onCreated: (preset: GcamPreset) => void
}

const FLUID_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]

export function SubmitPresetModal({
  open,
  devices,
  initialConfigFile,
  onClose,
  onCreated,
}: SubmitPresetModalProps) {
  const [title, setTitle] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [category, setCategory] = useState('Film')
  const [author, setAuthor] = useState('')
  const [deviceId, setDeviceId] = useState('oneplus-12')
  const [configFile, setConfigFile] = useState<File | null>(null)
  const [beforeFile, setBeforeFile] = useState<File | null>(null)
  const [afterFile, setAfterFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<ParsedPreviewResponse | null>(null)
  const [parsing, setParsing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  const handleConfigChange = useCallback(async (file: File | null) => {
    setConfigFile(file)
    setError(null)
    setPreview(null)
    if (!file) return

    setParsing(true)
    try {
      const res = await api.parseConfigFile(file)
      setPreview(res)
      setTitle((prev) =>
        prev
          ? prev
          : file.name
              .replace(/\.(xml|agc)$/i, '')
              .replace(/[_-]+/g, ' ')
              .replace(/\b\w/g, (c) => c.toUpperCase())
              .slice(0, 40),
      )
      if (res.suggestedDevices[0]) {
        setDeviceId(res.suggestedDevices[0].id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse config.')
    } finally {
      setParsing(false)
    }
  }, [])

  useEffect(() => {
    if (!open || !initialConfigFile) return
    void handleConfigChange(initialConfigFile)
  }, [open, initialConfigFile, handleConfigChange])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!configFile) {
      setError('Attach a valid .xml or .agc config file first.')
      return
    }
    if (!title.trim()) {
      setError('Give your preset a title.')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const form = new FormData()
      form.append('title', title.trim())
      form.append('subtitle', subtitle.trim() || `${preview?.parsed.styleCluster ?? 'Custom'} GCam preset`)
      form.append('category', category)
      form.append('author', author.trim() || 'community')
      form.append('deviceId', deviceId)
      form.append('configFile', configFile)
      if (beforeFile) form.append('beforePhoto', beforeFile)
      if (afterFile) form.append('afterPhoto', afterFile)

      const res = await api.uploadPreset(form)
      onCreated(res.preset)
      // Reset fields
      setTitle('')
      setSubtitle('')
      setAuthor('')
      setConfigFile(null)
      setBeforeFile(null)
      setAfterFile(null)
      setPreview(null)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-preset-title"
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
            initial={{ opacity: 0, y: 14, scale: 0.975 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: 10,
              scale: 0.985,
              transition: { duration: 0.18, ease: FLUID_EASE },
            }}
            transition={{ duration: 0.3, ease: FLUID_EASE }}
            className="thin-scroll relative z-10 max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] pb-[env(safe-area-inset-bottom)] text-[var(--ink-primary)] shadow-[0_36px_96px_-20px_rgba(0,0,0,0.68)]"
          >
            <div className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-header)] px-5 py-4 backdrop-blur-md sm:px-7">
              <div>
                <h2
                  id="submit-preset-title"
                  className="font-serif-display text-[24px] leading-none text-[var(--ink-primary)]"
                >
                  Submit XML / AGC Config
                </h2>
                <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                  Parsed live on the server — hardware keys are isolated, unsafe keys quarantined,
                  and sibling phones auto-pooled.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                aria-label="Close upload modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-12">
              {/* Left: File drop + Metadata */}
              <div className="space-y-4 lg:col-span-7">
                <label className="group block cursor-pointer rounded-[12px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] p-5 text-center transition-colors hover:border-[var(--accent)]">
                  <input
                    type="file"
                    accept=".xml,.agc"
                    className="sr-only"
                    onChange={(e) => handleConfigChange(e.target.files?.[0] ?? null)}
                  />
                  <FileCode2 className="mx-auto h-6 w-6 text-[var(--accent)]" />
                  <p className="mt-2 text-[13.5px] font-medium text-[var(--ink-primary)]">
                    {configFile ? configFile.name : 'Choose a .xml or .agc config file'}
                  </p>
                  <p className="mt-1 text-[11.5px] text-[var(--ink-tertiary)]">
                    Supports LMC 8.4, BigKaka AGC 9.1/9.2, BSG MGC 9.2, and Shamim SGCam 8.5
                  </p>
                  {parsing && (
                    <span className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] text-[var(--accent)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Parsing config structure...
                    </span>
                  )}
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-[11px] font-medium text-[var(--ink-secondary)]">
                    Preset Title
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Monsoon Leica Warm"
                      className="mt-1 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  </label>
                  <label className="block text-[11px] font-medium text-[var(--ink-secondary)]">
                    Creator Handle
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="your.handle"
                      className="mt-1 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  </label>
                </div>

                <label className="block text-[11px] font-medium text-[var(--ink-secondary)]">
                  Short Summary
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Deep blacks, rolled highlights, low sharpening..."
                    className="mt-1 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-[11px] font-medium text-[var(--ink-secondary)]">
                    Category
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                    >
                      {['Film', 'Natural', 'Portrait', 'Night', 'Monochrome'].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-[11px] font-medium text-[var(--ink-secondary)]">
                    Source Device
                    <select
                      value={deviceId}
                      onChange={(e) => setDeviceId(e.target.value)}
                      className="mt-1 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
                    >
                      {devices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.sensorFamily})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Optional sample photos for EXIF verification */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 text-[12px] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]">
                    <ImagePlus className="h-4 w-4 shrink-0 text-[var(--ink-tertiary)]" />
                    <span className="truncate">
                      {beforeFile ? beforeFile.name : 'Stock photo (optional)'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => setBeforeFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 text-[12px] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]">
                    <ImagePlus className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                    <span className="truncate">
                      {afterFile ? afterFile.name : 'Preset photo for EXIF (opt.)'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => setAfterFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-[8px] border border-red-400/30 bg-red-500/10 px-3 py-2.5 text-[12px] text-red-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || parsing}
                  className="pressable inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--pill-bg)] px-5 text-[13.5px] font-medium text-[var(--ink-on-pill)] hover:bg-[var(--pill-bg-hover)] disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving &amp; pooling preset...</span>
                    </>
                  ) : (
                    <span>Publish to Archive</span>
                  )}
                </button>
              </div>

              {/* Right: Live Server Parse Inspection */}
              <div className="space-y-4 lg:col-span-5">
                {!preview ? (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-6 text-center">
                    <ShieldCheck className="h-7 w-7 text-[var(--ink-tertiary)]" />
                    <p className="mt-3 text-[13px] font-medium text-[var(--ink-primary)]">
                      Live Config Inspector
                    </p>
                    <p className="mt-1 max-w-[240px] text-[12px] leading-relaxed text-[var(--ink-tertiary)]">
                      Drop any `.xml` or `.agc` file on the left to inspect its detected port,
                      style cluster, isolated hardware keys, and tone curve before publishing.
                    </p>
                  </div>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, ease: FLUID_EASE }}
                    className="space-y-4"
                  >
                    <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                          <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                          Parsed {preview.parsed.extension.toUpperCase()}
                        </span>
                        <span className="font-mono-num rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                          {preview.parsed.detectedPort}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
                        <div className="rounded-[6px] bg-[var(--bg-subtle)] p-2">
                          <p className="font-mono-num text-[15px] font-medium text-[var(--ink-primary)]">
                            {Object.keys(preview.parsed.lookKeys).length}
                          </p>
                          <p className="text-[10px] text-[var(--ink-tertiary)]">Look keys</p>
                        </div>
                        <div className="rounded-[6px] bg-[var(--bg-subtle)] p-2">
                          <p className="font-mono-num text-[15px] font-medium text-[var(--accent)]">
                            {Object.keys(preview.parsed.hardwareKeys).length}
                          </p>
                          <p className="text-[10px] text-[var(--ink-tertiary)]">HW isolated</p>
                        </div>
                        <div className="rounded-[6px] bg-[var(--bg-subtle)] p-2">
                          <p className="font-mono-num text-[15px] font-medium text-[var(--ink-primary)]">
                            {preview.parsed.unsafeKeys.length}
                          </p>
                          <p className="text-[10px] text-[var(--ink-tertiary)]">Quarantined</p>
                        </div>
                      </div>

                      <p className="mt-3 text-[11.5px] text-[var(--ink-secondary)]">
                        Auto-clustered as{' '}
                        <span className="font-medium text-[var(--ink-primary)]">
                          {preview.parsed.styleCluster}
                        </span>{' '}
                        · HDR+ {preview.parsed.hdrFrames} frames
                      </p>

                      {preview.parsed.warnings.length > 0 && (
                        <ul className="mt-2.5 space-y-1 text-[11px] text-[var(--ink-tertiary)]">
                          {preview.parsed.warnings.map((w, i) => (
                            <li key={i}>· {w}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <ToneCurveChart curve={preview.parsed.curve} />

                    {preview.similar.length > 0 && (
                      <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5">
                        <p className="font-mono-num mb-2 text-[10px] tracking-[0.08em] text-[var(--ink-tertiary)] uppercase">
                          Nearest Styles in Archive
                        </p>
                        <div className="space-y-1.5 text-[12px]">
                          {preview.similar.map((s) => (
                            <div key={s.id} className="flex items-center justify-between">
                              <span className="truncate text-[var(--ink-primary)]">{s.title}</span>
                              <span className="font-mono-num text-[11px] text-[var(--accent)]">
                                {s.similarityScore}% match
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
