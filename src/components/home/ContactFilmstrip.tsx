import { useEffect, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import type { GcamPreset } from '../../lib/api'
import { FocusText } from '../motion/FocusText'
import { SlidingCount } from '../motion/SlidingCount'

interface ContactFilmstripProps {
  presets: GcamPreset[]
  onInspect: (preset: GcamPreset) => void
}

const AUTO_ADVANCE_MS = 3200
const MANUAL_PAUSE_MS = 6500

export function ContactFilmstrip({ presets, onInspect }: ContactFilmstripProps) {
  const [activeStrip, setActiveStrip] = useState(2)
  const [isPointerPaused, setIsPointerPaused] = useState(false)
  const [cooldownPaused, setCooldownPaused] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isInView = useInView(sectionRef, { amount: 0.25 })
  const prefersReduced = useReducedMotion()

  const autoPlaying = Boolean(
    isInView && !prefersReduced && !isPointerPaused && !cooldownPaused && presets.length > 1,
  )

  const pauseTemporarily = () => {
    setCooldownPaused(true)
    if (cooldownRef.current) clearTimeout(cooldownRef.current)
    cooldownRef.current = setTimeout(() => {
      setCooldownPaused(false)
    }, MANUAL_PAUSE_MS)
  }

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearTimeout(cooldownRef.current)
    }
  }, [])

  useEffect(() => {
    if (!autoPlaying) return
    const timer = setInterval(() => {
      if (document.hidden) return
      setActiveStrip((prev) => (prev + 1) % presets.length)
    }, AUTO_ADVANCE_MS)
    return () => clearInterval(timer)
  }, [autoPlaying, presets.length])

  return (
    <section
      id="filmstrip"
      ref={sectionRef}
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
              Cycles automatically in view — tap any slice to pause and open its config and EXIF.
            </span>
          </p>
        </div>

        {/* Mobile: vertical 6-slice spring accordion with viewport-aware auto-cycle */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.05 } },
          }}
          className="flex h-[560px] w-full flex-col gap-2 md:hidden"
        >
          {presets.map((preset, idx) => {
            const isActive = idx === activeStrip
            return (
              <motion.button
                key={preset.id}
                type="button"
                onClick={() => {
                  pauseTemporarily()
                  if (isActive) onInspect(preset)
                  else setActiveStrip(idx)
                }}
                variants={{
                  hidden: { opacity: 0, y: 14 },
                  visible: {
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.45, ease: [0.23, 1, 0.32, 1] },
                  },
                }}
                animate={{ flexGrow: isActive ? 5.2 : 0.85 }}
                transition={{ type: 'spring', duration: 0.5, bounce: 0 }}
                className="group relative min-h-[48px] w-full basis-0 shrink cursor-pointer overflow-hidden rounded-[12px] border border-white/12 bg-[#161412] text-left outline-none"
                aria-expanded={isActive}
                aria-label={isActive ? `Inspect ${preset.title}` : `Expand ${preset.title}`}
              >
                <img
                  src={preset.afterSrc}
                  alt={preset.title}
                  loading="lazy"
                  className={`absolute inset-0 h-full w-full object-cover transition-[transform,filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive
                      ? 'scale-100 brightness-100 saturate-100'
                      : 'scale-[1.06] brightness-50 saturate-50'
                  }`}
                />
                <div
                  className={`absolute inset-0 bg-gradient-to-t from-black/82 via-black/15 to-black/28 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive ? 'opacity-100' : 'opacity-80'
                  }`}
                />

                {/* Collapsed slice row label */}
                <div
                  className={`absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-between gap-3 px-4 transition-opacity duration-200 ${
                    isActive ? 'pointer-events-none opacity-0' : 'opacity-100'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono-num text-[10px] tracking-[0.1em] text-[#E6C59E]">
                      0{idx + 1}
                    </span>
                    <span className="truncate text-[13px] font-medium text-white/90">
                      {preset.title}
                    </span>
                  </span>
                  <span className="font-mono-num shrink-0 text-[10px] tracking-[0.08em] text-white/55 uppercase">
                    {preset.category}
                  </span>
                </div>

                {/* Expanded slice corner index + delayed caption reveal */}
                <span
                  className={`font-mono-num absolute top-3.5 left-3.5 text-[10px] tracking-[0.1em] text-white/85 transition-opacity duration-200 ${
                    isActive ? 'opacity-100 delay-75' : 'opacity-0'
                  }`}
                >
                  0{idx + 1}
                </span>

                <div
                  className={`absolute inset-x-0 bottom-0 p-4 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive
                      ? 'translate-y-0 opacity-100 delay-100'
                      : 'pointer-events-none translate-y-3 opacity-0 delay-0'
                  }`}
                >
                  <p className="font-mono-num text-[10px] tracking-[0.1em] text-[#E6C59E] uppercase">
                    {preset.category} · {preset.exif.device}
                  </p>
                  <div className="mt-1 flex items-end justify-between gap-3">
                    <span className="font-serif-display text-[24px] leading-tight text-white">
                      {preset.title}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#141210]">
                      Inspect <ArrowUpRight className="h-3 w-3" />
                    </span>
                  </div>
                </div>

                {/* Subtle hairline auto-cycle progress */}
                {isActive && autoPlaying && (
                  <motion.span
                    key={`m-prog-${activeStrip}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#E6C59E]/80"
                  />
                )}
              </motion.button>
            )
          })}
        </motion.div>

        {/* Desktop: expanding 6-slice horizontal spring accordion with viewport-aware auto-cycle */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          onMouseEnter={() => setIsPointerPaused(true)}
          onMouseLeave={() => setIsPointerPaused(false)}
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
                onFocus={() => {
                  setIsPointerPaused(true)
                  setActiveStrip(idx)
                }}
                onBlur={() => setIsPointerPaused(false)}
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

                {/* Subtle hairline auto-cycle progress */}
                {isActive && autoPlaying && (
                  <motion.span
                    key={`d-prog-${activeStrip}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#E6C59E]/80"
                  />
                )}
              </motion.button>
            )
          })}
        </motion.div>
      </div>
    </section>
  )
}
