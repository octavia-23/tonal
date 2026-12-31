import { useRef, type PointerEvent, type ReactNode } from 'react'

interface SpotlightSurfaceProps {
  children: ReactNode
  className?: string
  size?: number
}

/**
 * Zero-overhead GPU cursor spotlight:
 * Uses direct `translate3d` on a single overlay node with zero React state
 * updates and zero idle Framer Motion springs across 60+ gallery cards.
 */
export function SpotlightSurface({
  children,
  className = '',
  size = 280,
}: SpotlightSurfaceProps) {
  const glowRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleEnter = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !glowRef.current) return
    glowRef.current.style.opacity = '1'
  }

  const handleLeave = () => {
    if (!glowRef.current) return
    glowRef.current.style.opacity = '0'
  }

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !containerRef.current || !glowRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left - size / 2
    const y = e.clientY - rect.top - size / 2
    glowRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`
  }

  return (
    <div
      ref={containerRef}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      onPointerMove={handleMove}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        ref={glowRef}
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          opacity: 0,
          background:
            'radial-gradient(circle, rgba(210, 164, 116, 0.13) 0%, transparent 70%)',
          transform: `translate3d(${-size}px, ${-size}px, 0)`,
          transition: 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="pointer-events-none absolute top-0 left-0 z-10 rounded-full will-change-transform"
      />
      {children}
    </div>
  )
}
