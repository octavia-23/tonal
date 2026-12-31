import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Settings2 } from 'lucide-react'

export type ProofTheme = 'graphite' | 'paper' | 'obsidian' | 'studio'

const THEMES: { id: ProofTheme; label: string; note: string; swatch: string }[] = [
  { id: 'graphite', label: 'Graphite', note: 'Default warm matte', swatch: '#181614' },
  { id: 'paper', label: 'Paper', note: 'Archival light proofing', swatch: '#F6F3EE' },
  { id: 'obsidian', label: 'Obsidian', note: 'OLED darkroom black', swatch: '#0B0A09' },
  { id: 'studio', label: 'Studio 18%', note: 'Neutral reference gray', swatch: '#2B2926' },
]

interface SettingsPopoverProps {
  theme: ProofTheme
  onThemeChange: (theme: ProofTheme) => void
}

export function SettingsPopover({ theme, onThemeChange }: SettingsPopoverProps) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Open proofing surround settings"
        className={`pressable inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
          open
            ? 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
        }`}
      >
        <Settings2 className="h-4 w-4" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ type: 'spring', duration: 0.28, bounce: 0.08 }}
            style={{ transformOrigin: 'top right' }}
            className="absolute top-12 right-0 z-50 w-64 overflow-hidden rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-card-elevated)] p-2 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.55)] backdrop-blur-xl"
          >
            <div className="px-2.5 pt-2 pb-1.5">
              <p className="font-mono-num text-[10px] tracking-[0.1em] text-[var(--ink-tertiary)] uppercase">
                Proofing Surround
              </p>
            </div>

            <div className="space-y-0.5">
              {THEMES.map((item) => {
                const isActive = item.id === theme
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onThemeChange(item.id)}
                    className={`pressable flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-[var(--border-strong)]"
                        style={{ backgroundColor: item.swatch }}
                      />
                      <span>
                        <span className="block text-[12.5px] font-medium leading-tight">
                          {item.label}
                        </span>
                        <span className="block text-[10.5px] text-[var(--ink-tertiary)]">
                          {item.note}
                        </span>
                      </span>
                    </span>
                    {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />}
                  </button>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
