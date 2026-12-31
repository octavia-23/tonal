import { ArrowRight, FileCode2, Layers } from 'lucide-react'
import type { GcamPreset } from '../../lib/api'
import { FocusText } from '../motion/FocusText'

interface ArchivePreviewBandProps {
  presets: GcamPreset[]
  totalCount: number
  onOpenArchive: (opts?: { category?: string; mode?: 'grid' | 'flow' }) => void
  onSelectPreset: (preset: GcamPreset) => void
  onOpenInspector: () => void
}

const QUICK_CATEGORIES = ['Film', 'Natural', 'Portrait', 'Night']

/**
 * Restrained gateway section replacing the long 61-card home dump.
 * Keeps the base page paced and editorial; clicking "See all", any category,
 * or "Flow view" seamlessly enters the full Dark Archive view.
 */
export function ArchivePreviewBand({
  presets,
  totalCount,
  onOpenArchive,
  onSelectPreset,
  onOpenInspector,
}: ArchivePreviewBandProps) {
  const previewItems = presets.filter((p) => Boolean(p.afterSrc)).slice(0, 4)

  return (
    <section
      id="archive-gateway"
      className="border-t border-[var(--border-hairline)] bg-[var(--bg-darkroom)] px-5 py-20 text-[#F2EDE6] transition-colors duration-200 sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono-num text-[11px] tracking-[0.14em] text-[#D2A474] uppercase">
              Full Dark Archive · {totalCount} Real Configs
            </p>
            <FocusText
              as="h2"
              text="Browse every look without the scroll fatigue."
              className="font-serif-display mt-1.5 text-[34px] leading-[1.04] text-[#F4F1EC] sm:text-[46px]"
            />
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5 lg:flex-nowrap">
            <button
              type="button"
              onClick={onOpenInspector}
              className="pressable inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[#D2A474]/35 bg-[#D2A474]/[0.08] px-4 text-[12.5px] font-medium text-[#F4E6D3] hover:border-[#D2A474]/60 hover:bg-[#D2A474]/[0.14]"
            >
              <FileCode2 className="h-3.5 w-3.5 text-[#D2A474]" />
              <span>Inspect .xml / .agc</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenArchive({ mode: 'flow' })}
              className="pressable inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.04] px-4 text-[12.5px] font-medium text-[#EAE6DF] hover:border-white/30 hover:bg-white/[0.08]"
            >
              <Layers className="h-3.5 w-3.5 text-[#D2A474]" />
              <span>Flow View</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenArchive({ category: 'All', mode: 'grid' })}
              className="pressable inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#F2EEE7] px-5 text-[12.5px] font-medium text-[#141210] hover:bg-white"
            >
              <span>See all {totalCount} looks</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 4 sharp 0px real-photo plates hinting at the Dark Archive grammar */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {previewItems.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className="group block text-left"
            >
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#141312]">
                <img
                  src={preset.afterSrc}
                  alt={preset.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                />
              </div>
              <p className="mt-2 truncate text-[12.5px] font-medium text-[#EAE6DF]">
                {preset.title}
              </p>
              <p className="truncate font-mono-num text-[10.5px] text-[#847D74]">
                {preset.exif.device} · {preset.port}
              </p>
            </button>
          ))}
        </div>

        {/* Direct category jump links into filtered Dark Archive */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 font-mono-num text-[10.5px] tracking-[0.1em] text-[#7D766D] uppercase">
              Jump straight to:
            </span>
            {QUICK_CATEGORIES.map((cat) => {
              const count = presets.filter((p) => p.category === cat).length
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onOpenArchive({ category: cat, mode: 'grid' })}
                  className="pressable inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-transparent px-3.5 py-1.5 text-[12px] text-[#C9C2B8] hover:border-white/30 hover:text-white"
                >
                  <span>{cat}</span>
                  <span className="font-mono-num text-[10px] text-[#7D766D]">{count}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => onOpenArchive({ category: 'All', mode: 'grid' })}
            className="pressable inline-flex items-center gap-1.5 font-mono-num text-[11px] tracking-[0.08em] text-[#D2A474] uppercase hover:text-[#E8C89E]"
          >
            <span>Open full archive</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  )
}
