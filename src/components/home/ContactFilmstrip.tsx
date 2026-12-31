import { useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import type { GcamPreset } from '../../lib/api'
import { FocusText } from '../motion/FocusText'
import { SlidingCount } from '../motion/SlidingCount'

interface ContactFilmstripProps {
  presets: GcamPreset[]
  onInspect: (preset: GcamPreset) => void
}

export function ContactFilmstrip({ presets, onInspect }: ContactFilmstripProps) {
  const [activeStrip, setActiveStrip] = useState(2)

  return (
    <section
      id="filmstrip"
      className="border-y border-white/[0.06] bg-[var(--bg-darkroom)] px-5 py-20 text-[#F2EDE6] transition-colors duration-200 sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono-num flex items-center gap-2 text-[11px] tracking-[0.14em] text-[#D2A474] uppercase">
              <span>Contact Strip</span>
              <span className="text-white/25">·</span>
              <span className="inline-flex items-center gap-0.5 text-[#E6C59E]">
                <SlidingCount value={`0${activeStrip + 1}`} />
                <span className="text-white/35">/0{presets.length}</span>
              </span>
            </p>
            <FocusText
              as="h2"
              text="Six looks, side by side."
              className="font-serif-display mt-1.5 text-[36px] leading-[1.02] text-[#F2EDE6] sm:text-[48px]"
            />
          </div>
          <p className="max-w-xs text-[13px] leading-relaxed text-[#9A9287]">
            <span className="hidden md:inline">
              Hover any slice to pull it into view. Click to open full Stock vs Preset sliders and
              device XML templates.
            </span>
            <span className="md:hidden">
              Swipe across the contact strip and tap any frame to inspect its config and EXIF.
            </span>
          </p>
        </div>

        {/* Native scroll-snap swipe carousel on phones (physics feel native, zero hover trap) */}
        <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 touch-pan-x md:hidden">
          {presets.map((preset, idx) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onInspect(preset)}
              className="pressable relative aspect-[3/4] w-[74vw] max-w-[320px] shrink-0 snap-center overflow-hidden rounded-[12px] border border-white/12 bg-[#161412] text-left"
            >
              <img
                src={preset.afterSrc}
                alt={preset.title}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/20" />
              <span className="font-mono-num absolute top-3.5 left-3.5 text-[10px] tracking-[0.1em] text-white/85">
                0{idx + 1}
              </span>
              <div className="absolute inset-x-0 bottom-0 p-4">
                <p className="font-mono-num text-[10px] tracking-[0.1em] text-[#E6C59E] uppercase">
                  {preset.category} · {preset.exif.device}
                </p>
                <div className="mt-1 flex items-end justify-between gap-2">
                  <span className="font-serif-display text-[24px] leading-tight text-white">
                    {preset.title}
                  </span>
                  <ArrowUpRight className="mb-0.5 h-4 w-4 shrink-0 text-[#E6C59E]" />
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Expanding 6-slice spring accordion on desktop */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.055 } },
          }}
          className="hidden h-[54vh] min-h-[380px] max-h-[540px] w-full gap-2 md:flex"
        >
          {presets.map((preset, idx) => {
            const isActive = idx === activeStrip
            return (
              <motion.button
                key={preset.id}
                type="button"
                onMouseEnter={() => setActiveStrip(idx)}
                onFocus={() => setActiveStrip(idx)}
                onClick={() => onInspect(preset)}
                variants={{
                  hidden: { opacity: 0, y: 20 },
                  visible: {
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.5, ease: [0.23, 1, 0.32, 1] },
                  },
                }}
                animate={{ flexGrow: isActive ? 5.2 : 0.72 }}
                transition={{ type: 'spring', duration: 0.52, bounce: 0 }}
                className="group relative h-full min-w-[44px] basis-0 shrink cursor-pointer overflow-hidden rounded-[12px] border border-white/12 bg-[#161412] text-left outline-none"
                aria-label={`Inspect ${preset.title}`}
              >
                <img
                  src={preset.afterSrc}
                  alt={preset.title}
                  className={`absolute inset-0 h-full w-full object-cover transition-[transform,filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive
                      ? 'scale-100 brightness-100 saturate-100'
                      : 'scale-[1.06] brightness-55 saturate-50'
                  }`}
                />
                <div
                  className={`absolute inset-0 bg-gradient-to-t from-black/82 via-transparent to-black/25 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive ? 'opacity-100' : 'opacity-65'
                  }`}
                />

                <span className="font-mono-num absolute top-3.5 left-3.5 text-[10px] tracking-[0.1em] text-white/80">
                  0{idx + 1}
                </span>

                <div
                  className={`absolute inset-x-0 bottom-0 p-4 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-6 ${
                    isActive ? 'translate-y-0 opacity-100 delay-100' : 'translate-y-3 opacity-0 delay-0'
                  }`}
                >
                  <p className="font-mono-num text-[10.5px] tracking-[0.1em] text-[#E6C59E] uppercase">
                    {preset.category} · {preset.exif.device}
                  </p>
                  <div className="mt-1 flex items-end justify-between gap-3">
                    <span className="font-serif-display text-[26px] leading-none text-white sm:text-[36px]">
                      {preset.title}
                    </span>
                    <span className="hidden shrink-0 items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#141210] sm:inline-flex">
                      Inspect <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </motion.button>
            )
          })}
        </motion.div>
      </div>
    </section>
  )
}
