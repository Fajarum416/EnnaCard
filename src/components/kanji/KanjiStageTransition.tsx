import { useEffect } from 'react'
import { motion } from 'motion/react'
import type { KanjiQuizStage } from '../../lib/kanjiQuiz'

interface KanjiStageTransitionProps {
  nextStage: KanjiQuizStage
  stageNumber: number
  totalStages: number
  onContinue: () => void
}

const TRANSITION_INFO: Record<
  KanjiQuizStage,
  { emoji: string; title: string; subtitle: string }
> = {
  match: {
    emoji: '🧩',
    title: 'Cocokkan Visual Kanji',
    subtitle: 'Pasangkan setiap huruf Kanji dengan gambar atau artinya.',
  },
  choice: {
    emoji: '⚡',
    title: 'Tahap Berikutnya: Pilihan Ganda',
    subtitle: 'Uji ingatan cepatmu dengan memilih arti Kanji yang tepat!',
  },
  compound: {
    emoji: '🧱',
    title: 'Tahap Akhir: Rangkai Gabungan Kanji',
    subtitle: 'Susun kepingan Kanji sesuai urutan menjadi kata gabungan yang benar.',
  },
}

export function KanjiStageTransition({
  nextStage,
  stageNumber,
  totalStages,
  onContinue,
}: KanjiStageTransitionProps) {
  const info = TRANSITION_INFO[nextStage]

  useEffect(() => {
    const timer = window.setTimeout(onContinue, 1400)
    return () => window.clearTimeout(timer)
  }, [onContinue])

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -12 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className="bg-panel border-2 border-accent/40 rounded-3xl p-6 sm:p-10 text-center space-y-4 shadow-sm"
    >
      <motion.div
        initial={{ scale: 0.5, rotate: -10 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 18 }}
        className="text-4xl sm:text-5xl"
      >
        {info.emoji}
      </motion.div>

      <div className="space-y-1">
        <span className="badge badge-soft badge-primary badge-sm font-bold">
          Tahap {stageNumber} dari {totalStages}
        </span>
        <h2 className="text-lg sm:text-2xl font-extrabold text-ink">
          {info.title}
        </h2>
        <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
          {info.subtitle}
        </p>
      </div>

      <button
        type="button"
        onClick={onContinue}
        className="btn btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-xl px-5 font-bold cursor-pointer"
      >
        Lanjut Sekarang →
      </button>
    </motion.div>
  )
}
