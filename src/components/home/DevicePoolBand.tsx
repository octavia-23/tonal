import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownRight, Cpu, Smartphone } from 'lucide-react'
import type { DeviceRecord, SensorPoolSummary } from '../../lib/api'
import { FocusText } from '../motion/FocusText'
import { SlidingCount } from '../motion/SlidingCount'

interface DevicePoolBandProps {
  devices: DeviceRecord[]
  sensorPools: SensorPoolSummary[]
  activeSensorFamily: string
  selectedDevice: string
  onFilterBySensor: (sensorFamily: string) => void
  onFilterByDevice: (deviceName: string) => void
  onJumpToGallery: (sensorFamily: string) => void
}

const FLUID_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]

export function DevicePoolBand({
  devices,
  sensorPools,
  activeSensorFamily,
  selectedDevice,
  onFilterBySensor,
  onFilterByDevice,
  onJumpToGallery,
}: DevicePoolBandProps) {
  const [selectedFamily, setSelectedFamily] = useState<string>(
    activeSensorFamily !== 'All'
      ? activeSensorFamily
      : (sensorPools[0]?.sensorFamily ?? '1-Inch Sony'),
  )

  // Keep local tab synced when a pool is selected externally (e.g. from ⌘K search)
  useEffect(() => {
    if (activeSensorFamily !== 'All') {
      setSelectedFamily(activeSensorFamily)
    }
  }, [activeSensorFamily])

  const pooledDevices = useMemo(
    () => devices.filter((d) => d.sensorFamily === selectedFamily),
    [devices, selectedFamily],
  )

  if (sensorPools.length === 0) return null

  const isPoolApplied = activeSensorFamily === selectedFamily

  return (
    <section
      id="device-pools"
      className="scroll-mt-16 border-b border-[var(--border-hairline)] bg-[var(--bg-section-alt)] px-5 py-20 transition-colors duration-200 sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono-num flex items-center gap-2 text-[11px] tracking-[0.12em] text-[var(--accent)] uppercase">
              <Cpu className="h-3.5 w-3.5" />
              <span>Sensor Pooling Engine</span>
              <span className="opacity-35">·</span>
              <SlidingCount value={devices.length} />
              <span>devices</span>
            </p>
            <FocusText
              as="h2"
              text="Pool compatible phones by silicon."
              className="font-serif-display mt-1.5 text-[34px] leading-none text-[var(--ink-primary)] sm:text-[44px]"
            />
          </div>
          <p className="max-w-sm text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
            Phones sharing the same image sensor family respond nearly identically to color curves
            and sharpening. Pick a pool or phone below to filter compatible configs.
          </p>
        </div>

        {/* Sensor Family Switcher Pills — swipeable single row on phones, wrapped on desktop */}
        <div
          className="no-scrollbar -mx-5 mb-7 flex flex-nowrap gap-2 overflow-x-auto px-5 pb-1 touch-pan-x sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          role="tablist"
          aria-label="Sensor families"
        >
          {sensorPools.map((pool) => {
            const isActive = pool.sensorFamily === selectedFamily
            return (
              <button
                key={pool.sensorFamily}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setSelectedFamily(pool.sensorFamily)
                  // Never silently wipe an active pool filter back to All; keep it in lockstep
                  if (activeSensorFamily !== 'All') {
                    onFilterBySensor(pool.sensorFamily)
                  }
                }}
                className={`pressable relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-2 text-[12px] font-medium transition-colors ${
                  isActive
                    ? 'border-[var(--pill-bg)] bg-[var(--pill-bg)] text-[var(--ink-on-pill)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>{pool.sensorFamily}</span>
                <span className="font-mono-num text-[10px] opacity-65">
                  {pool.sensorSize} · {pool.deviceCount}
                </span>
              </button>
            )
          })}
        </div>

        {/* Pooled Devices Grid — instant swap with crisp enter motion (no blank mode="wait" flash) */}
        <motion.div
          key={selectedFamily}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: FLUID_EASE }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {pooledDevices.map((d) => {
            const isDeviceSelected = selectedDevice === d.name
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onFilterByDevice(d.name)}
                className={`pressable flex h-full flex-col justify-between rounded-[12px] border bg-[var(--bg-card)] p-4 text-left transition-colors ${
                  isDeviceSelected
                    ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/40'
                    : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-[14.5px] text-[var(--ink-primary)]">
                        {d.name}
                      </p>
                      <p className="font-mono-num mt-0.5 text-[10.5px] text-[var(--ink-tertiary)]">
                        {d.codename} · {d.soc}
                      </p>
                    </div>
                    <Smartphone className="h-4 w-4 shrink-0 text-[var(--accent)] opacity-80" />
                  </div>

                  <p className="mt-3 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
                    {d.notes}
                  </p>
                </div>

                <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-[10.5px]">
                  <span className="font-mono-num text-[var(--ink-tertiary)]">
                    {d.ispFamily} · {d.auxTopology}
                  </span>
                  <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono-num text-[10px] text-[var(--ink-primary)]">
                    {d.supportedPorts.length} ports
                  </span>
                </div>
              </button>
            )
          })}
        </motion.div>

        <div className="mt-6 flex items-center justify-end gap-3">
          {isPoolApplied && (
            <button
              type="button"
              onClick={() => onFilterBySensor('All')}
              className="pressable text-[12px] text-[var(--ink-secondary)] underline-offset-4 hover:text-[var(--ink-primary)] hover:underline"
            >
              Clear pool filter
            </button>
          )}
          <button
            type="button"
            onClick={() => onJumpToGallery(selectedFamily)}
            className="pressable inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 py-2 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <span>Open {selectedFamily} pool in archive</span>
            <ArrowDownRight className="h-3.5 w-3.5 text-[var(--accent)]" />
          </button>
        </div>
      </div>
    </section>
  )
}
