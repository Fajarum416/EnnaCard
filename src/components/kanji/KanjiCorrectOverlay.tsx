import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'

interface KanjiCorrectOverlayProps {
  /** Increment each time a correct answer occurs across any quiz stage. */
  triggerKey: number
}

export function KanjiCorrectOverlay({ triggerKey }: KanjiCorrectOverlayProps) {
  const [visibleKey, setVisibleKey] = useState(0)

  useEffect(() => {
    if (triggerKey <= 0) return
    setVisibleKey(triggerKey)
    const timer = window.setTimeout(() => {
      setVisibleKey(0)
    }, 950)
    return () => window.clearTimeout(timer)
  }, [triggerKey])

  const overlay = (
    <AnimatePresence>
      {visibleKey > 0 && (
        <motion.div
          key={visibleKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          aria-hidden="true"
          className="fixed inset-0 z-[200] pointer-events-none flex items-center justify-center bg-success/10 backdrop-blur-[1px]"
        >
          <motion.div
            initial={{ scale: 0.45, opacity: 0 }}
            animate={{ scale: [0.45, 1.08, 1], opacity: 1 }}
            exit={{ scale: 0.85, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
            className="flex flex-col items-center gap-2"
          >
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-success text-white shadow-xl ring-8 ring-success/25 flex items-center justify-center">
              <svg
                className="w-11 h-11 sm:w-13 sm:h-13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <motion.path
                  d="M5 13l4 4L19 7"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.42, delay: 0.08, ease: 'easeOut' }}
                />
              </svg>
            </div>
            <motion.span
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.12 }}
              className="px-3 py-0.5 rounded-full bg-success text-white text-xs sm:text-sm font-extrabold shadow-md"
            >
              Benar!
            </motion.span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  if (typeof document === 'undefined') return null
  return createPortal(overlay, document.body)
}
