import { useRef, useState, type PointerEvent } from 'react'
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion'
import { Crosshair } from 'lucide-react'
import type { GcamPreset } from '../../lib/api'
import { FocusText } from '../motion/FocusText'
import { Magnetic } from '../motion/Magnetic'

interface OpticalLoupeBandProps {
  presets: GcamPreset[]
  onInspect: (preset: GcamPreset) => void
  eyebrow?: string
  heading?: string
  outsideLabel?: string
}

export function OpticalLoupeBand({
  presets,
  onInspect,
  eyebrow = 'Optical Loupe · Same-Scene A / B',
  heading = 'Compare two real configs through glass.',
  outsideLabel = 'Outside Lens: Config A',
}: OpticalLoupeBandProps) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [pinned, setPinned] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Weighted spring-damped pixel coordinates so the glass lens runs on GPU transform (zero left/top layout reflow)
  const rawX = useMotionValue(54)
  const rawY = useMotionValue(48)
  const rawPxX = useMotionValue(280)
  const rawPxY = useMotionValue(180)
  const smoothX = useSpring(rawX, { stiffness: 220, damping: 26, mass: 0.45 })
  const smoothY = useSpring(rawY, { stiffness: 220, damping: 26, mass: 0.45 })
  const smoothPxX = useSpring(rawPxX, { stiffness: 220, damping: 26, mass: 0.45 })
  const smoothPxY = useSpring(rawPxY, { stiffness: 220, damping: 26, mass: 0.45 })

  const lensTransform = useMotionTemplate`translate3d(${smoothPxX}px, ${smoothPxY}px, 0) translate(-50%, -50%)`
  const lensBgPos = useMotionTemplate`${smoothX}% ${smoothY}%`

  const preset = presets[selectedIndex] ?? presets[0]
  const zoom = 2.15

  const updateLensFromClient = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const relX = Math.min(0.92, Math.max(0.08, (clientX - rect.left) / rect.width))
    const relY = Math.min(0.9, Math.max(0.1, (clientY - rect.top) / rect.height))
    rawX.set(relX * 100)
    rawY.set(relY * 100)
    rawPxX.set(relX * rect.width)
    rawPxY.set(relY * rect.height)
  }

  const moveLens = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && pinned) return
    updateLensFromClient(e.clientX, e.clientY)
  }

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') {
      e.currentTarget.setPointerCapture(e.pointerId)
      updateLensFromClient(e.clientX, e.clientY)
    } else {
      setPinned((p) => !p)
    }
  }

  return (
    <section className="border-b border-white/[0.06] bg-[var(--bg-darkroom)] px-5 py-20 text-[#F2EDE6] transition-colors duration-200 sm:px-8 sm:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono-num text-[11px] tracking-[0.14em] text-[#D2A474] uppercase">
              {eyebrow}
            </p>
            <FocusText
              as="h2"
              text={heading}
              className="font-serif-display mt-1.5 text-[36px] leading-none text-[#F2EDE6] sm:text-[46px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#A8A095]">
            <span className="inline-flex items-center gap-1.5">
              <Crosshair className="h-3.5 w-3.5 text-[#D2A474]" />
              <span className="hidden sm:inline">Move to scan · Click to {pinned ? 'unpin' : 'pin'}</span>
              <span className="sm:hidden">Drag across photo to inspect</span>
            </span>
            <Magnetic strength={0.18}>
              <button
                type="button"
                onClick={() => onInspect(preset)}
                className="pressable shrink-0 whitespace-nowrap rounded-full border border-white/20 bg-white/8 px-4 py-2 text-[12px] font-medium text-[#F2EDE6] hover:bg-white/15"
              >
                Full Diff &amp; XML
              </button>
            </Magnetic>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, clipPath: 'inset(6% 0 0 0)' }}
          whileInView={{ opacity: 1, clipPath: 'inset(0% 0 0 0)' }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.65, ease: [0.23, 1, 0.32, 1] }}
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={moveLens}
          className="relative aspect-[4/3] w-full touch-pan-y overflow-hidden rounded-[12px] border border-white/12 bg-[#161412] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.75)] select-none sm:aspect-[21/10] sm:cursor-none"
        >
          <img
            src={preset.beforeSrc}
            alt={`${preset.title} stock baseline`}
            draggable={false}
            className="h-full w-full object-cover opacity-90"
          />

          <span className="pointer-events-none absolute top-4 left-4 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[10px] font-medium tracking-[0.08em] text-[#DDD5CA] uppercase backdrop-blur-md">
            {outsideLabel}
          </span>
          <span className="pointer-events-none absolute top-4 right-4 rounded-full border border-[#D2A474]/35 bg-black/55 px-3 py-1 text-[10px] font-medium tracking-[0.08em] text-[#E6C59E] uppercase backdrop-blur-md">
            Inside Glass: {preset.title}
          </span>

          {/* Weighted Spring-Gliding Chromatic Glass Lens */}
          <motion.div
            className="pointer-events-none absolute top-0 left-0 z-20 h-[148px] w-[148px] rounded-full will-change-transform sm:h-[216px] sm:w-[216px]"
            style={{
              transform: lensTransform,
              boxShadow:
                '0 22px 60px rgba(0,0,0,0.72), inset 0 0 0 1.5px rgba(255,255,255,0.45), inset 0 0 28px rgba(210,164,116,0.22)',
            }}
          >
            <div
              className="absolute -inset-[2px] rounded-full opacity-55"
              style={{
                background:
                  'conic-gradient(from 40deg, rgba(255,140,120,0.55), transparent 22%, rgba(120,190,255,0.55) 55%, transparent 78%, rgba(255,190,120,0.45))',
                WebkitMask:
                  'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
                mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              }}
            />

            <motion.div
              className="absolute inset-0 overflow-hidden rounded-full bg-no-repeat"
              style={{
                backgroundImage: `url(${preset.afterSrc})`,
                backgroundSize: `${zoom * 100}% ${zoom * 100}%`,
                backgroundPosition: lensBgPos,
              }}
            />

            <div
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  'radial-gradient(circle at 28% 22%, rgba(255,255,255,0.24) 0%, transparent 42%)',
              }}
            />

            <span className="font-mono-num absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/72 px-2 py-0.5 text-[9.5px] text-[#F2EDE6] backdrop-blur-sm">
              {zoom.toFixed(1)}× · {pinned ? 'PINNED' : 'LIVE'}
            </span>
          </motion.div>
        </motion.div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11.5px] text-[#7D756A]">Sample frame:</span>
          {presets.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedIndex(i)}
              className={`pressable rounded-full border px-3 py-1.5 text-[12px] ${
                selectedIndex === i
                  ? 'border-[#D2A474] bg-[#D2A474]/18 text-[#F2EDE6]'
                  : 'border-white/12 bg-transparent text-[#9A9287] hover:border-white/30 hover:text-white'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
