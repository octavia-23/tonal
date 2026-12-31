import { useRef } from 'react'
import { motion, useMotionTemplate, useScroll, useSpring, useTransform } from 'framer-motion'
import { ArrowDown } from 'lucide-react'
import type { GcamPreset } from '../../lib/api'
import { FocusText } from '../motion/FocusText'

interface ScrollExpansionHeroProps {
  preset: GcamPreset
  onInspect: (preset: GcamPreset) => void
}

/**
 * Pure GPU-composited scroll expansion hero:
 * - Drives all transforms through a single `useSpring`-damped `scrollYProgress`
 *   so stepped mouse wheels flow seamlessly with Lenis inertia.
 * - Uses `clip-path: inset(... round ...)` + inner `scale` instead of animating
 *   `width`/`height`/`borderRadius`, eliminating layout reflow on every scroll tick.
 */
export function ScrollExpansionHero({ preset, onInspect }: ScrollExpansionHeroProps) {
  const heroScrollRef = useRef<HTMLDivElement>(null)

  const { scrollYProgress } = useScroll({
    target: heroScrollRef,
    offset: ['start start', 'end end'],
  })

  const smooth = useSpring(scrollYProgress, {
    stiffness: 115,
    damping: 26,
    mass: 0.32,
    restDelta: 0.0005,
  })

  const insetY = useTransform(smooth, [0, 0.72], [18, 0])
  const insetX = useTransform(smooth, [0, 0.72], [27, 0])
  const radius = useTransform(smooth, [0, 0.72], [22, 10])
  const frameClip = useMotionTemplate`inset(${insetY}% ${insetX}% ${insetY}% ${insetX}% round ${radius}px)`

  // Subtle optical zoom-out inside the opening viewfinder frame
  const mediaScale = useTransform(smooth, [0, 0.78], [1.12, 1.0])
  const leftTextX = useTransform(smooth, [0, 0.56], ['0%', '-118%'])
  const rightTextX = useTransform(smooth, [0, 0.56], ['0%', '118%'])
  const titleOpacity = useTransform(smooth, [0, 0.42], [1, 0])
  const hintOpacity = useTransform(smooth, [0, 0.16], [1, 0])
  const revealOpacity = useTransform(smooth, [0.56, 0.84], [0, 1])
  const revealY = useTransform(smooth, [0.56, 0.84], [18, 0])

  return (
    <section
      id="top"
      ref={heroScrollRef}
      className="relative h-[148svh] bg-[var(--bg-canvas)] transition-colors duration-200 sm:h-[165vh]"
    >
      <div className="sticky top-16 flex h-[calc(100svh-4rem)] w-full flex-col items-center justify-center overflow-hidden px-4 sm:h-[calc(100vh-4rem)] sm:px-8">
        <motion.div
          style={{ opacity: hintOpacity }}
          className="pointer-events-none absolute top-9"
        >
          <FocusText
            as="p"
            text="LMC 8.4 · AGC 9.2 · BSG 9.2"
            mode="static"
            className="font-mono-num text-[11px] tracking-[0.14em] text-[var(--ink-tertiary)] uppercase"
          />
        </motion.div>

        <motion.div
          style={{
            clipPath: frameClip,
            boxShadow: 'var(--shadow-hero)',
          }}
          onClick={() => onInspect(preset)}
          className="group relative h-[68svh] w-full max-w-[1360px] cursor-pointer overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-darkroom)] sm:h-[78vh]"
        >
          <motion.img
            src={preset.afterSrc}
            alt={preset.title}
            fetchPriority="high"
            decoding="sync"
            style={{ scale: mediaScale }}
            className="h-full w-full object-cover will-change-transform"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/62 via-transparent to-black/10 transition-opacity duration-500 group-hover:from-black/52" />

          <motion.div
            style={{ opacity: revealOpacity, y: revealY }}
            className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-6 text-[#F6F3EE] sm:p-10"
          >
            <div>
              <p className="font-mono-num text-[11px] tracking-[0.1em] text-[#E6C59E] uppercase">
                Flagship Look · {preset.exif.device} · {preset.port}
              </p>
              <h2 className="font-serif-display mt-1 text-[34px] leading-none sm:text-[50px]">
                {preset.title}
              </h2>
            </div>
            <span className="pressable rounded-full bg-[#F6F3EE] px-4 py-2 text-[12.5px] font-medium text-[#181614]">
              Inspect &amp; export XML
            </span>
          </motion.div>
        </motion.div>

        <motion.div
          style={{ opacity: titleOpacity }}
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 sm:px-6"
        >
          <div className="flex w-full max-w-6xl items-center justify-between gap-3 sm:gap-6">
            <motion.span
              style={{ x: leftTextX }}
              className="font-serif-display text-[24px] leading-none text-[var(--ink-primary)] drop-shadow-[0_2px_14px_rgba(0,0,0,0.45)] sm:text-[50px] sm:drop-shadow-none lg:text-[78px]"
            >
              Camera
            </motion.span>
            <motion.span
              style={{ x: rightTextX }}
              className="font-serif-display text-[24px] leading-none text-[var(--ink-primary)] drop-shadow-[0_2px_14px_rgba(0,0,0,0.45)] sm:text-[50px] sm:text-[var(--ink-secondary)] sm:drop-shadow-none lg:text-[78px]"
            >
              Looks
            </motion.span>
          </div>
        </motion.div>

        <motion.a
          href="#filmstrip"
          style={{ opacity: hintOpacity }}
          className="absolute bottom-6 flex flex-col items-center gap-1.5 text-[11px] tracking-[0.1em] text-[var(--ink-secondary)] uppercase transition-colors hover:text-[var(--ink-primary)] sm:bottom-9"
        >
          <span>Scroll to inspect</span>
          <motion.span
            animate={{ y: [0, 4, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </motion.span>
        </motion.a>
      </div>
    </section>
  )
}
