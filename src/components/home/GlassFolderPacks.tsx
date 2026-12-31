import { useEffect, useState } from 'react'
import { motion, useMotionValue, useSpring } from 'framer-motion'
import { Folder } from 'lucide-react'
import type { GcamPreset } from '../../lib/api'
import { FocusText } from '../motion/FocusText'

interface GlassPack {
  id: string
  title: string
  subtitle: string
  tone: 'milk' | 'smoke'
  items: GcamPreset[]
}

function buildRealPacks(presets: GcamPreset[]): GlassPack[] {
  const withPhotos = presets.filter((p) => Boolean(p.afterSrc))
  const galaxyUltra = withPhotos
    .filter((p) => p.sourceDeviceId.startsWith('galaxy-s2'))
    .slice(0, 3)
  const xiaomi1Inch = withPhotos
    .filter((p) => p.sourceDeviceId === 'xiaomi-13-ultra' || p.sourceDeviceId === 'xiaomi-14-ultra')
    .slice(0, 3)
  const oneplus12 = withPhotos
    .filter((p) => p.sourceDeviceId === 'oneplus-12')
    .slice(0, 3)

  const packs: GlassPack[] = [
    {
      id: 'galaxy-ultra',
      title: 'Galaxy Ultra',
      subtitle: 'S23U–S26U · JavaSaBr, EGOIST & over_noise',
      tone: 'smoke',
      items: galaxyUltra,
    },
    {
      id: 'xiaomi-1inch',
      title: '1-Inch Xiaomi',
      subtitle: '13U / 14U · IMX989 & LYT-900',
      tone: 'milk',
      items: xiaomi1Inch,
    },
    {
      id: 'oneplus-12',
      title: 'OnePlus 12',
      subtitle: 'LYT-808 · M24, Bnnn & Balanced',
      tone: 'milk',
      items: oneplus12,
    },
  ]
  return packs.filter((pack) => pack.items.length >= 2)
}

function GlassFolderCard({
  pack,
  onSelectPreset,
}: {
  pack: GlassPack
  onSelectPreset: (preset: GcamPreset) => void
}) {
  const [open, setOpen] = useState(false)
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 460 : false,
  )
  const rawRx = useMotionValue(0)
  const rawRy = useMotionValue(0)
  const rx = useSpring(rawRx, { stiffness: 180, damping: 22, mass: 0.45 })
  const ry = useSpring(rawRy, { stiffness: 180, damping: 22, mass: 0.45 })
  const items = pack.items

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 460px)')
    const sync = () => setIsCompact(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (open) {
      rawRx.set(0)
      rawRy.set(0)
    }
  }, [open, rawRx, rawRy])

  const isSmoke = pack.tone === 'smoke'

  return (
    <div
      className="relative"
      onPointerMove={(e) => {
        if (open || e.pointerType !== 'mouse') return
        const rect = e.currentTarget.getBoundingClientRect()
        const px = (e.clientX - rect.left) / rect.width - 0.5
        const py = (e.clientY - rect.top) / rect.height - 0.5
        rawRx.set(-py * 8)
        rawRy.set(px * 10)
      }}
      onPointerLeave={() => {
        rawRx.set(0)
        rawRy.set(0)
      }}
      style={{ perspective: '1000px' }}
    >
      <motion.div
        style={{ rotateX: rx, rotateY: ry }}
        onClick={() => setOpen((v) => !v)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setOpen((v) => !v)
          }
        }}
        className="group relative h-[265px] w-full cursor-pointer select-none outline-none"
      >
        <div
          className="absolute inset-x-0 top-5 bottom-0 rounded-[18px] border shadow-[0_24px_50px_-24px_rgba(0,0,0,0.34)] transition-colors duration-200"
          style={{
            backgroundColor: isSmoke ? 'var(--folder-smoke-back)' : 'var(--folder-milk-back)',
            borderColor: isSmoke ? 'var(--folder-smoke-border)' : 'var(--folder-milk-border)',
          }}
        >
          <div
            className="absolute -top-5 left-0 h-6 w-28 rounded-t-[12px] border border-b-0 transition-colors duration-200"
            style={{
              backgroundColor: isSmoke ? 'var(--folder-smoke-back)' : 'var(--folder-milk-back)',
              borderColor: isSmoke ? 'var(--folder-smoke-border)' : 'var(--folder-milk-border)',
            }}
          />
        </div>

        {items.map((preset, i) => {
          const spread = i - (items.length - 1) / 2
          return (
            <motion.button
              key={preset.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                if (open) onSelectPreset(preset)
                else setOpen(true)
              }}
              animate={
                open
                  ? {
                      y: spread === 0 ? (isCompact ? -108 : -122) : (isCompact ? -96 : -110),
                      x: spread * (isCompact ? 86 : 112),
                      rotate: spread * (isCompact ? 5 : 6),
                      scale: 1,
                    }
                  : {
                      y: -6 + i * 3,
                      x: spread * (isCompact ? 16 : 20),
                      rotate: spread * 5,
                      scale: 0.94,
                    }
              }
              transition={{ type: 'spring', duration: 0.48, bounce: 0 }}
              className="absolute top-11 left-1/2 z-10 w-[108px] -translate-x-1/2 overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 text-left shadow-[0_14px_30px_-10px_rgba(0,0,0,0.38)] transition-shadow hover:z-30 hover:shadow-[0_20px_40px_-10px_rgba(0,0,0,0.52)] sm:w-[124px]"
            >
              <img
                src={preset.afterSrc}
                alt={preset.title}
                className="h-[112px] w-full rounded-[5px] object-cover"
              />
              <p className="mt-1.5 truncate px-0.5 text-[10px] font-medium text-[var(--ink-primary)]">
                {preset.title}
              </p>
            </motion.button>
          )
        })}

        <motion.div
          animate={{
            rotateX: open ? -16 : 0,
            y: open ? 8 : 0,
          }}
          style={{
            transformOrigin: 'bottom center',
            backgroundColor: isSmoke ? 'var(--folder-smoke-flap)' : 'var(--folder-milk-flap)',
            borderColor: isSmoke ? 'var(--folder-smoke-flap-border)' : 'var(--folder-milk-flap-border)',
            color: isSmoke ? 'var(--folder-smoke-ink)' : 'var(--folder-milk-ink)',
          }}
          transition={{ type: 'spring', duration: 0.42, bounce: 0 }}
          className="absolute inset-x-0 bottom-0 z-20 flex h-[126px] flex-col justify-between rounded-[18px] border p-5 backdrop-blur-xl transition-colors duration-200"
        >
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-serif-display text-[22px] leading-none">
                {pack.title}
              </h3>
              <p
                className="mt-1.5 text-[12px]"
                style={{
                  color: isSmoke ? 'var(--folder-smoke-muted)' : 'var(--folder-milk-muted)',
                }}
              >
                {pack.subtitle}
              </p>
            </div>
            <Folder className="h-4 w-4 text-[var(--accent)]" />
          </div>

          <div className="flex items-center justify-between gap-2 whitespace-nowrap text-[11px]">
            <span className="font-mono-num shrink-0 opacity-75">
              {items.length} XML presets
            </span>
            <span className="truncate font-medium opacity-90">
              {open ? 'Click print to inspect' : 'Click to fan out →'}
            </span>
          </div>
        </motion.div>
      </motion.div>
    </div>
  )
}

export function GlassFolderPacks({
  presets,
  onSelectPreset,
}: {
  presets: GcamPreset[]
  onSelectPreset: (preset: GcamPreset) => void
}) {
  return (
    <section className="border-b border-[var(--border-hairline)] bg-[var(--bg-section-alt)] px-5 py-20 transition-colors duration-200 sm:px-8 sm:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-14 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono-num text-[11px] tracking-[0.12em] text-[var(--ink-tertiary)] uppercase">
              Curated Packs
            </p>
            <FocusText
              as="h2"
              text="Open a folder to fan out looks."
              className="font-serif-display mt-1 text-[36px] leading-none text-[var(--ink-primary)] sm:text-[46px]"
            />
          </div>
          <p className="max-w-sm text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
            Frosted archival packs group verified Telegram and GitHub presets by scene or sensor.
            Tilt, click to expand, and jump directly into the inspector.
          </p>
        </div>

        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.08 } },
          }}
          className="grid grid-cols-1 gap-16 pt-10 md:grid-cols-3 md:gap-8"
        >
          {buildRealPacks(presets).map((pack) => (
            <motion.div
              key={pack.id}
              variants={{
                hidden: { opacity: 0, y: 24 },
                visible: {
                  opacity: 1,
                  y: 0,
                  transition: { duration: 0.55, ease: [0.23, 1, 0.32, 1] },
                },
              }}
            >
              <GlassFolderCard
                pack={pack}
                onSelectPreset={onSelectPreset}
              />
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
