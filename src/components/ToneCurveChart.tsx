import { motion } from 'framer-motion'
import type { ToneCurvePoint } from '../lib/api'

interface ToneCurveChartProps {
  curve: ToneCurvePoint[]
}

function buildSmoothPath(points: ToneCurvePoint[], size: number, pad: number): string {
  const inner = size - pad * 2
  const pts = points.map((p) => ({
    x: pad + p.x * inner,
    y: pad + (1 - p.y) * inner,
  }))
  if (pts.length < 2) return ''
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

export function ToneCurveChart({ curve }: ToneCurveChartProps) {
  const size = 220
  const pad = 16
  const inner = size - pad * 2
  const curvePath = buildSmoothPath(curve, size, pad)
  const curveKey = curve.map((p) => `${p.x}-${p.y}`).join('|')

  return (
    <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-medium tracking-[0.06em] text-[var(--ink-secondary)] uppercase">
          Tone / Gamma Curve
        </span>
        <div className="flex items-center gap-3 text-[10px] text-[var(--ink-tertiary)]">
          <span className="flex items-center gap-1">
            <span
              className="inline-block h-[1px] w-3 border-t border-dashed"
              style={{ borderColor: 'var(--curve-stock)' }}
            />
            Stock
          </span>
          <span className="flex items-center gap-1">
            <span
              className="inline-block h-[1.5px] w-3"
              style={{ backgroundColor: 'var(--accent-curve)' }}
            />
            Preset
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="aspect-square w-full max-w-[220px] rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-card)]"
        role="img"
        aria-label="Tone curve comparing stock linear response against preset curve"
      >
        {[0.25, 0.5, 0.75].map((tick) => {
          const pos = pad + tick * inner
          return (
            <g key={tick}>
              <line
                x1={pos}
                y1={pad}
                x2={pos}
                y2={size - pad}
                stroke="var(--curve-grid)"
                strokeWidth="1"
              />
              <line
                x1={pad}
                y1={pos}
                x2={size - pad}
                y2={pos}
                stroke="var(--curve-grid)"
                strokeWidth="1"
              />
            </g>
          )
        })}

        <line
          x1={pad}
          y1={size - pad}
          x2={size - pad}
          y2={pad}
          stroke="var(--curve-stock)"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />

        <motion.path
          key={curveKey}
          d={curvePath}
          fill="none"
          stroke="var(--accent-curve)"
          strokeWidth="2.2"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.65, ease: [0.23, 1, 0.32, 1] }}
        />

        {curve.map((p, i) => (
          <motion.circle
            key={`${curveKey}-${i}`}
            cx={pad + p.x * inner}
            cy={pad + (1 - p.y) * inner}
            r="3"
            fill="var(--bg-card)"
            stroke="var(--accent-curve)"
            strokeWidth="1.6"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              duration: 0.3,
              delay: 0.14 + i * 0.06,
              ease: [0.23, 1, 0.32, 1],
            }}
          />
        ))}
      </svg>
      <p className="mt-2.5 text-[10.5px] leading-snug text-[var(--ink-tertiary)]">
        Estimated from libpatcher contrast, shadow, and highlight keys when no explicit tone-curve tag exists.
      </p>
    </div>
  )
}
