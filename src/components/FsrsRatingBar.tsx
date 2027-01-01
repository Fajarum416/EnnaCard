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
  { rating: 'again', label: 'Lupa', style: 'btn-error' },
  { rating: 'hard', label: 'Sulit', style: 'btn-warning' },
  { rating: 'good', label: 'Ingat', style: 'btn-primary' },
  { rating: 'easy', label: 'Mudah', style: 'btn-success' },
]

export function FsrsRatingBar({ stat, cardKey, onRate, disabled = false }: FsrsRatingBarProps) {
  const previews = useMemo(
    () => previewCardIntervals(stat),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stat, cardKey],
  )

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className="grid grid-cols-2 gap-2.5"
      role="group"
      aria-label="Penilaian FSRS"
    >
      {BUTTONS.map((btn) => (
        <button
          key={btn.rating}
          type="button"
          disabled={disabled}
          onClick={() => onRate(btn.rating)}
          className={`btn btn-soft ${btn.style} h-auto min-h-[56px] sm:min-h-[60px] py-2.5 px-3 flex-col gap-0.5`}
        >
          <span className="text-sm font-semibold leading-none">{btn.label}</span>
          <span className="text-xs font-mono tabular-nums opacity-80 leading-none">
            {previews[btn.rating]?.label ?? '-'}
          </span>
        </button>
      ))}
    </motion.div>
  )
}
