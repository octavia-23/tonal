import { motion, useScroll, useSpring } from 'framer-motion'

export function ScrollExposureBar() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 32,
    mass: 0.25,
    restDelta: 0.0005,
  })

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: '0% 50%' }}
      className="pointer-events-none absolute right-0 -bottom-px left-0 h-[1.5px] bg-[var(--accent)] opacity-85"
    />
  )
}
