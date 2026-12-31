import { AnimatePresence, motion } from 'framer-motion'

interface SlidingCountProps {
  value: string | number
  className?: string
}

export function SlidingCount({ value, className = '' }: SlidingCountProps) {
  const str = String(value)
  return (
    <span className={`inline-flex overflow-hidden leading-none ${className}`}>
      {str.split('').map((char, idx) => (
        <span key={`${idx}-${str.length}`} className="relative inline-block overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={char}
              initial={{ y: '75%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              exit={{ y: '-75%', opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="inline-block"
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  )
}
