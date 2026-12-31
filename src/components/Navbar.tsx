import { FileCode2, Grid3x3, Search, Upload } from 'lucide-react'
import { Magnetic } from './motion/Magnetic'
import { ScrollExposureBar } from './motion/ScrollExposureBar'
import { SettingsPopover, type ProofTheme } from './SettingsPopover'

interface NavbarProps {
  onOpenSearch: () => void
  onOpenInspector: () => void
  onOpenSubmitHint: () => void
  onOpenArchive: () => void
  presetCount: number
  theme: ProofTheme
  onThemeChange: (theme: ProofTheme) => void
}

export function Navbar({
  onOpenSearch,
  onOpenInspector,
  onOpenSubmitHint,
  onOpenArchive,
  presetCount,
  theme,
  onThemeChange,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-header)] pt-[env(safe-area-inset-top)] backdrop-blur-md transition-colors duration-200">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-8">
        <a
          href="#top"
          className="flex shrink-0 items-baseline gap-2.5 text-[var(--ink-primary)] transition-opacity hover:opacity-75"
        >
          <span className="font-serif-display text-[22px] leading-none">
            Tonal
          </span>
          <span className="hidden text-[11px] font-medium tracking-[0.06em] text-[var(--ink-tertiary)] uppercase sm:inline">
            GCam Archive
          </span>
        </a>

        <button
          type="button"
          onClick={onOpenSearch}
          className="pressable flex h-9 min-w-0 flex-1 items-center justify-between rounded-full border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 text-[13px] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] sm:max-w-[340px] sm:flex-none sm:px-3.5"
          aria-label="Search presets, phones, or sensors"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-tertiary)]" />
            <span className="truncate">Search looks...</span>
          </span>
          <kbd className="font-mono-num ml-2 hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] sm:inline-block">
            ⌘K
          </kbd>
        </button>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenInspector}
            className="pressable inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-input)] text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] lg:w-auto lg:px-3.5"
            aria-label="Inspect a .xml or .agc config file"
          >
            <FileCode2 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span className="hidden lg:inline">Inspect</span>
          </button>

          <button
            type="button"
            onClick={onOpenArchive}
            className="pressable hidden h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3.5 text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] md:inline-flex"
          >
            <Grid3x3 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Archive</span>
            <span className="font-mono-num text-[10.5px] text-[var(--ink-tertiary)]">
              {presetCount}
            </span>
          </button>

          <SettingsPopover theme={theme} onThemeChange={onThemeChange} />

          <Magnetic strength={0.18}>
            <button
              type="button"
              onClick={onOpenSubmitHint}
              aria-label="Submit XML or AGC config"
              className="pressable inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-full bg-[var(--pill-bg)] text-[13px] font-medium text-[var(--ink-on-pill)] hover:bg-[var(--pill-bg-hover)] sm:w-auto sm:px-4"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Submit XML</span>
            </button>
          </Magnetic>
        </div>
      </div>

      {/* Hairline spring-damped exposure scroll progress */}
      <ScrollExposureBar />
    </header>
  )
}
