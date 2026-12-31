import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Cpu, FileCode2, Search, X } from 'lucide-react'
import type { DeviceRecord, GcamPreset } from '../lib/api'

interface SpotlightModalProps {
  open: boolean
  presets: GcamPreset[]
  devices: DeviceRecord[]
  onClose: () => void
  onSelectPreset: (preset: GcamPreset) => void
  onSelectSensorPool: (sensorFamily: string) => void
}

type SearchHit =
  | { kind: 'preset'; id: string; preset: GcamPreset }
  | { kind: 'sensor'; id: string; sensorFamily: string; devices: DeviceRecord[] }

const FLUID_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]

export function SpotlightModal({
  open,
  presets,
  devices,
  onClose,
  onSelectPreset,
  onSelectSensorPool,
}: SpotlightModalProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIndex(0)
    const raf = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(raf)
  }, [open])

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase()

    const presetHits: SearchHit[] = presets
      .filter((p) => {
        if (!q) return true
        const haystack = [
          p.title,
          p.subtitle,
          p.category,
          p.styleCluster,
          p.port,
          p.author,
          p.exif.device,
          p.exif.sensor,
          ...p.compatibility,
          ...p.tags,
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(q)
      })
      .map((preset) => ({ kind: 'preset', id: `p-${preset.id}`, preset }))

    // Also surface matching sensor device pools when searching phones/sensors
    const sensorHits: SearchHit[] = []
    if (q.length >= 2) {
      const grouped = new Map<string, DeviceRecord[]>()
      for (const d of devices) {
        if (
          d.name.toLowerCase().includes(q) ||
          d.sensor.toLowerCase().includes(q) ||
          d.sensorFamily.toLowerCase().includes(q) ||
          d.codename.toLowerCase().includes(q) ||
          d.soc.toLowerCase().includes(q)
        ) {
          const list = grouped.get(d.sensorFamily) ?? []
          list.push(d)
          grouped.set(d.sensorFamily, list)
        }
      }
      for (const [sensorFamily, list] of grouped.entries()) {
        sensorHits.push({
          kind: 'sensor',
          id: `s-${sensorFamily}`,
          sensorFamily,
          devices: list,
        })
      }
    }

    return [...sensorHits.slice(0, 3), ...presetHits]
  }, [query, presets, devices])

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((i) => Math.min(Math.max(0, hits.length - 1), i + 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((i) => Math.max(0, i - 1))
      } else if (e.key === 'Enter' && hits[activeIndex]) {
        e.preventDefault()
        const hit = hits[activeIndex]
        if (hit.kind === 'preset') {
          onSelectPreset(hit.preset)
        } else {
          onSelectSensorPool(hit.sensorFamily)
        }
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, hits, activeIndex, onClose, onSelectPreset, onSelectSensorPool])

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[11vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Search GCam presets and device pools"
        >
          {/* Pure opacity-only backdrop fade (zero backdrop-blur jank on mount!) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.34, ease: FLUID_EASE }}
            onClick={onClose}
            className="absolute inset-0"
            style={{
              backgroundColor: 'var(--bg-modal-overlay)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
            }}
          />

          {/* Pure GPU-composited modal with zero layout thrash */}
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.975 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: -8,
              scale: 0.985,
              transition: { duration: 0.16, ease: FLUID_EASE },
            }}
            transition={{ duration: 0.22, ease: FLUID_EASE }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-[16px] border border-[var(--border-strong)] bg-[var(--bg-card-elevated)] text-[var(--ink-primary)] shadow-[0_32px_90px_-18px_rgba(0,0,0,0.62)]"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-tertiary)]" />
              <input
                ref={inputRef}
                type="search"
                enterKeyHint="search"
                autoCapitalize="none"
                autoCorrect="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIndex(0)
                }}
                placeholder="Search looks, .agc/.xml ports, phones, or sensors (LYT-808, HP2)..."
                className="w-full bg-transparent text-[14px] text-[var(--ink-primary)] placeholder-[var(--ink-tertiary)] outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="pressable rounded-md p-1 text-[var(--ink-tertiary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul data-lenis-prevent className="thin-scroll max-h-[60dvh] overflow-y-auto p-2 sm:max-h-[410px]">
              {hits.length === 0 ? (
                <li className="px-4 py-10 text-center text-[13px] text-[var(--ink-tertiary)]">
                  No presets or device pools matching &ldquo;{query}&rdquo;
                </li>
              ) : (
                hits.map((hit, idx) => {
                  const isSelected = idx === activeIndex
                  if (hit.kind === 'sensor') {
                    return (
                      <li key={hit.id}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => {
                            onSelectSensorPool(hit.sensorFamily)
                            onClose()
                          }}
                          className={`flex w-full items-center gap-3.5 rounded-[10px] px-2.5 py-2.5 text-left transition-colors ${
                            isSelected ? 'bg-[var(--bg-subtle)]' : 'hover:bg-[var(--bg-subtle)]/60'
                          }`}
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--accent)]">
                            <Cpu className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-[var(--ink-primary)]">
                              Pool: {hit.sensorFamily}
                            </p>
                            <p className="truncate text-[11.5px] text-[var(--ink-secondary)]">
                              {hit.devices.map((d) => d.name).join(' · ')}
                            </p>
                          </div>
                          <ArrowRight
                            className={`h-3.5 w-3.5 shrink-0 text-[var(--accent)] transition-[transform,opacity] duration-180 ${
                              isSelected ? 'translate-x-0 opacity-100' : '-translate-x-1 opacity-0'
                            }`}
                          />
                        </button>
                      </li>
                    )
                  }

                  const preset = hit.preset
                  return (
                    <li key={hit.id}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          onSelectPreset(preset)
                          onClose()
                        }}
                        className={`flex w-full items-center gap-3.5 rounded-[10px] px-2.5 py-2 text-left transition-colors ${
                          isSelected ? 'bg-[var(--bg-subtle)]' : 'hover:bg-[var(--bg-subtle)]/60'
                        }`}
                      >
                        {preset.afterSrc ? (
                          <img
                            src={preset.afterSrc}
                            alt=""
                            className="h-11 w-11 shrink-0 rounded-[6px] object-cover"
                          />
                        ) : (
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-tertiary)]">
                            <FileCode2 className="h-4 w-4" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-medium text-[var(--ink-primary)]">
                            {preset.title}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--ink-secondary)]">
                            {preset.styleCluster} · {preset.exif.device} · {preset.port}
                          </p>
                        </div>
                        <ArrowRight
                          className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-tertiary)] transition-[transform,opacity] duration-180 ${
                            isSelected ? 'translate-x-0 opacity-100' : '-translate-x-1 opacity-0'
                          }`}
                        />
                      </button>
                    </li>
                  )
                })
              )}
            </ul>

            <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2 text-[11px] text-[var(--ink-tertiary)]">
              <span>↑↓ navigate · ↵ inspect preset or sensor pool</span>
              <span className="font-mono-num">ESC to close</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
