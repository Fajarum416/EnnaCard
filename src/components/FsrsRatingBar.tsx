import { useMemo } from 'react'
import { motion } from 'motion/react'
import { previewCardIntervals, type ReviewRating } from '../lib/fsrs'
import type { CardStat } from '../lib/srs'

interface FsrsRatingBarProps {
  stat?: CardStat
  cardKey?: string
  onRate: (rating: ReviewRating) => void
  disabled?: boolean
}

const BUTTONS: {
  rating: ReviewRating
  label: string
  style: string
}[] = [
  {
    rating: 'again',
    label: 'Lupa',
    style: 'border-error/40 bg-error/10 hover:bg-error/20 hover:border-error text-error',
  },
  {
    rating: 'hard',
    label: 'Sulit',
    style: 'border-warning/40 bg-warning/10 hover:bg-warning/20 hover:border-warning text-warning',
  },
  {
    rating: 'good',
    label: 'Ingat',
    style: 'border-success/40 bg-success/10 hover:bg-success/20 hover:border-success text-success',
  },
  {
    rating: 'easy',
    label: 'Mudah',
    style: 'border-accent/40 bg-accent/10 hover:bg-accent/20 hover:border-accent text-accent',
  },
]

export function FsrsRatingBar({ stat, cardKey, onRate, disabled = false }: FsrsRatingBarProps) {
  const previews = useMemo(
    () => previewCardIntervals(stat),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stat, cardKey],
  )

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className="grid grid-cols-4 gap-2 sm:gap-3"
      role="group"
      aria-label="Penilaian FSRS"
    >
      {BUTTONS.map((btn) => (
        <motion.button
          key={btn.rating}
          type="button"
          disabled={disabled}
          whileTap={!disabled ? { scale: 0.96 } : undefined}
          onClick={() => onRate(btn.rating)}
          className={`flex flex-col items-center justify-center py-2 sm:py-2.5 px-1.5 sm:px-3 rounded-xl border font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${btn.style}`}
        >
          <span className="text-xs sm:text-sm font-bold leading-tight">{btn.label}</span>
          <span className="text-[10px] sm:text-xs opacity-80 font-medium tabular-nums mt-0.5 leading-tight">
            {previews[btn.rating]?.label ?? '-'}
          </span>
        </motion.button>
      ))}
    </motion.div>
  )
}

