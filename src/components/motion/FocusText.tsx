import { useRef } from 'react'
import { motion, useInView } from 'framer-motion'

export type TextRevealMode = 'line' | 'clip' | 'static'

interface FocusTextProps {
  text: string
  className?: string
  as?: 'h1' | 'h2' | 'h3' | 'p'
  delay?: number
  inView?: boolean
  /**
   * Non-slop editorial text modes sourced via `frontend-inspiration-research`:
   * - `line` (default): single-block/line masked baseline cut (Fancy Components
   *   `Vertical Cut Reveal`, Motion Primitives `TextEffectPerLine`, Codrops
   *   Joffrey Spitzer `mask: "lines"` — zero blur, zero word-by-word drift)
   * - `clip`: GPU `clip-path: inset(0 0 100% 0) -> 0` darkroom-mask wipe
   *   (emilkowal.ski `the-magic-of-clip-path`)
   * - `static`: rock-steady 0ms archive typography (rauno.me/craft, emilkowal.ski)
   */
  mode?: TextRevealMode
}

const EXPO_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1]
const MASK_EASE: [number, number, number, number] = [0.77, 0, 0.175, 1]

export function FocusText({
  text,
  className = '',
  as = 'h2',
  delay = 0,
  inView = true,
  mode = 'line',
}: FocusTextProps) {
  const Tag = as
  const MotionTag = motion[as]
  // Observe the untransformed outer container so `y: '105%'` on the inner span
  // never hides the intersection box from IntersectionObserver on fast/anchor jumps.
  const containerRef = useRef<HTMLDivElement>(null)
  const isVisible = useInView(containerRef, { once: true, amount: 0.15 })
  const shouldReveal = !inView || isVisible

  if (mode === 'static') {
    return <Tag className={className}>{text}</Tag>
  }

  if (mode === 'clip') {
    return (
      <div ref={containerRef}>
        <MotionTag
          className={className}
          initial={{ clipPath: 'inset(0 0 100% 0)' }}
          animate={shouldReveal ? { clipPath: 'inset(0 0 0% 0)' } : { clipPath: 'inset(0 0 100% 0)' }}
          transition={{ duration: 0.65, delay, ease: MASK_EASE }}
        >
          {text}
        </MotionTag>
      </div>
    )
  }

  // `line`: crisp masked baseline cut on the whole heading line (zero blur, zero per-word stagger)
  // Extra bottom mask room prevents serif descenders (g, y, p) from clipping under tight leading.
  return (
    <div ref={containerRef}>
      <Tag className={`${className} overflow-hidden pb-[0.18em] -mb-[0.12em]`}>
        <motion.span
          className="block"
          initial={{ y: '105%' }}
          animate={shouldReveal ? { y: '0%' } : { y: '105%' }}
          transition={{ duration: 0.62, delay, ease: EXPO_OUT }}
        >
          {text}
        </motion.span>
      </Tag>
    </div>
  )
}
