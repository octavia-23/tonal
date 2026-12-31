import { useEffect, useRef, type ReactNode } from 'react'
import { cancelFrame, frame, useReducedMotion } from 'framer-motion'
import Lenis from 'lenis'

interface SmoothScrollProviderProps {
  children: ReactNode
  paused?: boolean
  /** Changing this key resets scroll to top immediately (e.g. Showcase <-> Archive view swap). */
  resetKey?: string
}

/**
 * Unified Lenis smooth-scroll provider driven directly by Framer Motion's
 * internal `frame.update` loop so wheel inertia and scroll-linked transforms
 * share a single display-synced clock with zero dual-rAF jitter.
 */
export function SmoothScrollProvider({
  children,
  paused = false,
  resetKey,
}: SmoothScrollProviderProps) {
  const prefersReduced = useReducedMotion()
  const lenisRef = useRef<Lenis | null>(null)

  useEffect(() => {
    if (prefersReduced) return

    const lenis = new Lenis({
      lerp: 0.095,
      smoothWheel: true,
      syncTouch: false, // Preserve authentic native touch momentum
      wheelMultiplier: 0.95,
      anchors: { offset: -64 }, // Clear sticky 64px navbar cleanly on anchor jumps
    })
    lenisRef.current = lenis

    const update = ({ timestamp }: { timestamp: number }) => {
      lenis.raf(timestamp)
    }
    frame.update(update, true)

    return () => {
      cancelFrame(update)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [prefersReduced])

  useEffect(() => {
    const lenis = lenisRef.current
    if (!lenis) return
    if (paused) lenis.stop()
    else lenis.start()
  }, [paused])

  useEffect(() => {
    if (resetKey === undefined) return
    const lenis = lenisRef.current
    if (lenis) {
      lenis.scrollTo(0, { immediate: true, force: true })
    } else {
      window.scrollTo({ top: 0 })
    }
  }, [resetKey])

  return <>{children}</>
}
