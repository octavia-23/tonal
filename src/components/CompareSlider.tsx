import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'

interface CompareSliderProps {
  beforeSrc: string
  afterSrc: string
  alt: string
  aspectRatio: string
  beforeLabel?: string
  afterLabel?: string
  compact?: boolean
  enableLoupeToggle?: boolean
}

export function CompareSlider({
  beforeSrc,
  afterSrc,
  alt,
  aspectRatio,
  beforeLabel = 'Stock',
  afterLabel = 'Preset',
  compact = false,
  enableLoupeToggle = false,
}: CompareSliderProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState(52)
  const [isDragging, setIsDragging] = useState(false)
  const [loupeEnabled, setLoupeEnabled] = useState(false)
  const [loupePos, setLoupePos] = useState<{ x: number; y: number } | null>(null)

  const updatePosition = useCallback((clientX: number) => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const pct = ((clientX - rect.left) / rect.width) * 100
    setPosition(Math.min(100, Math.max(0, pct)))
  }, [])

  const updateLoupe = useCallback((clientX: number, clientY: number) => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100))
    const y = Math.min(100, Math.max(0, ((clientY - rect.top) / rect.height) * 100))
    setLoupePos({ x, y })
  }, [])

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setIsDragging(true)
    updatePosition(e.clientX)
    if (loupeEnabled) updateLoupe(e.clientX, e.clientY)
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (loupeEnabled) updateLoupe(e.clientX, e.clientY)
    if (!isDragging) return
    updatePosition(e.clientX)
  }

  const handlePointerUp = () => {
    setIsDragging(false)
  }

  const handlePointerLeave = () => {
    setIsDragging(false)
    setLoupePos(null)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setPosition((p) => Math.max(0, p - (e.shiftKey ? 10 : 2)))
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      setPosition((p) => Math.min(100, p + (e.shiftKey ? 10 : 2)))
    }
  }

  const loupeSize = 156
  const loupeZoom = 2.6

  return (
    <div className="relative">
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label={`Compare ${beforeLabel} and ${afterLabel} for ${alt}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
        style={{ aspectRatio }}
        className={`relative w-full touch-pan-y select-none overflow-hidden rounded-[6px] bg-[#EDE8E0] outline-none focus-visible:ring-2 focus-visible:ring-[#181614] focus-visible:ring-offset-2 ${
          loupeEnabled ? 'cursor-crosshair' : 'cursor-ew-resize'
        }`}
      >
        {/* Base Layer: After (GCam Preset) */}
        <img
          src={afterSrc}
          alt={`${alt} — ${afterLabel}`}
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        {/* Top Clipped Layer: Before (Stock) */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={beforeSrc}
            alt={`${alt} — ${beforeLabel}`}
            draggable={false}
            className="h-full w-full object-cover"
          />
        </div>

        {/* Crisp Divider Line & Circular Handle */}
        <div
          className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] -translate-x-1/2 bg-white/90 shadow-[0_0_12px_rgba(24,22,20,0.45)]"
          style={{ left: `${position}%` }}
        >
          <div
            className={`absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#181614]/78 text-white shadow-[0_6px_18px_rgba(24,22,20,0.35)] backdrop-blur-md transition-transform duration-150 ${
              compact ? 'h-7 w-7' : 'h-9 w-9'
            } ${isDragging ? 'scale-110' : 'scale-100'}`}
          >
            <ChevronLeft className={compact ? 'h-3 w-3 -mr-0.5' : 'h-3.5 w-3.5 -mr-0.5'} />
            <ChevronRight className={compact ? 'h-3 w-3 -ml-0.5' : 'h-3.5 w-3.5 -ml-0.5'} />
          </div>
        </div>

        {/* Minimal Translucent Labels */}
        <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-[#181614]/65 px-2.5 py-1 text-[10px] font-medium tracking-[0.06em] text-[#F6F3EE] uppercase backdrop-blur-sm">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute top-3 right-3 z-10 rounded-full bg-[#181614]/65 px-2.5 py-1 text-[10px] font-medium tracking-[0.06em] text-[#F6F3EE] uppercase backdrop-blur-sm">
          {afterLabel}
        </span>

        {/* Split-View 100% Magnifier Loupe */}
        {loupeEnabled && loupePos && (
          <div
            className="pointer-events-none absolute z-20 overflow-hidden rounded-full border-2 border-white/95 shadow-[0_14px_38px_rgba(24,22,20,0.45)]"
            style={{
              width: loupeSize,
              height: loupeSize,
              left: `${loupePos.x}%`,
              top: `${loupePos.y}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            {/* Zoomed After */}
            <div
              className="absolute inset-0 bg-no-repeat"
              style={{
                backgroundImage: `url(${afterSrc})`,
                backgroundSize: `${loupeZoom * 100}% ${loupeZoom * 100}%`,
                backgroundPosition: `${loupePos.x}% ${loupePos.y}%`,
              }}
            />
            {/* Zoomed Before (Split down the center of the loupe) */}
            <div
              className="absolute inset-0 bg-no-repeat"
              style={{
                backgroundImage: `url(${beforeSrc})`,
                backgroundSize: `${loupeZoom * 100}% ${loupeZoom * 100}%`,
                backgroundPosition: `${loupePos.x}% ${loupePos.y}%`,
                clipPath: 'inset(0 50% 0 0)',
              }}
            />
            <div className="absolute inset-y-0 left-1/2 w-[1px] -translate-x-1/2 bg-white/90" />
            <span className="font-mono-num absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#181614]/75 px-1.5 py-0.5 text-[9px] text-white backdrop-blur-sm">
              {loupeZoom.toFixed(1)}×
            </span>
          </div>
        )}
      </div>

      {/* Bottom Helper Control Bar (when loupe enabled) */}
      {enableLoupeToggle && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-secondary)]">
          <p>Drag divider or use arrow keys to compare. Click anywhere to jump.</p>
          <button
            type="button"
            onClick={() => setLoupeEnabled((v) => !v)}
            className={`pressable inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium ${
              loupeEnabled
                ? 'border-[var(--pill-bg)] bg-[var(--pill-bg)] text-[var(--ink-on-pill)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>{loupeEnabled ? 'Loupe on (hover photo)' : '1:1 Loupe'}</span>
          </button>
        </div>
      )}
    </div>
  )
}
