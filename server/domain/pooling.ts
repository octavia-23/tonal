import type { DeviceRecord } from './devices'
import type { LookVector } from './gcamParser'

const VECTOR_KEYS: (keyof LookVector)[] = [
  'sharpness',
  'saturation',
  'contrast',
  'shadowLift',
  'highlightRolloff',
  'warmth',
  'lumaDenoise',
  'chromaDenoise',
  'grain',
  'isMonochrome',
]

// Domain weights: monochrome & saturation/warmth dominate visual perception
const VECTOR_WEIGHTS: Record<keyof LookVector, number> = {
  sharpness: 1.0,
  saturation: 1.6,
  contrast: 1.2,
  shadowLift: 1.3,
  highlightRolloff: 1.0,
  warmth: 1.4,
  lumaDenoise: 0.9,
  chromaDenoise: 0.9,
  grain: 0.8,
  isMonochrome: 2.2,
}

/**
 * Computes perceptual look similarity in [0, 1] using weighted normalized
 * Euclidean similarity (handles both color and monochrome accurately).
 */
export function computeLookSimilarity(a: LookVector, b: LookVector): number {
  let weightedSq = 0
  let totalWeight = 0
  for (const k of VECTOR_KEYS) {
    const w = VECTOR_WEIGHTS[k]
    const diff = (a[k] ?? 0.5) - (b[k] ?? 0.5)
    weightedSq += w * diff * diff
    totalWeight += w
  }
  const dist = Math.sqrt(weightedSq / totalWeight)
  return Number(Math.max(0, Math.min(1, 1 - dist * 1.45)).toFixed(3))
}

export interface PooledDeviceMatch {
  device: DeviceRecord
  compatibilityScore: number // 0..100
  reasons: string[]
  matchTier: 'exact-sensor' | 'isp-sibling' | 'safe-transplant'
}

/**
 * Pools compatible sibling devices around a target device based on shared
 * primary sensor family, ISP vendor, aux camera topology, and port overlap.
 */
export function poolCompatibleDevices(
  target: DeviceRecord,
  allDevices: DeviceRecord[],
): PooledDeviceMatch[] {
  const matches: PooledDeviceMatch[] = []

  for (const candidate of allDevices) {
    if (candidate.id === target.id) continue
    let score = 35
    const reasons: string[] = []

    const sameSensor = candidate.sensorFamily === target.sensorFamily
    const sameIsp = candidate.ispFamily === target.ispFamily
    const sameAux = candidate.auxTopology === target.auxTopology
    const sharedPorts = candidate.supportedPorts.filter((p) =>
      target.supportedPorts.includes(p),
    )

    if (sameSensor) {
      score += 42
      reasons.push(`Shares ${target.sensorFamily} sensor family`)
    }
    if (sameIsp) {
      score += 12
      reasons.push(`Same ${target.ispFamily} ISP pipeline`)
    }
    if (sameAux) {
      score += 8
      reasons.push(`Identical ${target.auxTopology} rear lens layout`)
    }
    if (sharedPorts.length > 0) {
      score += Math.min(8, sharedPorts.length * 2)
      reasons.push(`${sharedPorts.length} shared GCam port(s)`)
    }

    const matchTier: PooledDeviceMatch['matchTier'] = sameSensor
      ? 'exact-sensor'
      : sameIsp
        ? 'isp-sibling'
        : 'safe-transplant'

    matches.push({
      device: candidate,
      compatibilityScore: Math.min(99, score),
      reasons,
      matchTier,
    })
  }

  return matches.sort((a, b) => b.compatibilityScore - a.compatibilityScore)
}
