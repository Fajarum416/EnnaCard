import { useEffect } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import type { KanjiQuizStage } from '../../lib/kanjiQuiz'

interface KanjiStageTransitionProps {
  nextStage: KanjiQuizStage
  stageNumber: number
  totalStages: number
  onContinue: () => void
}

const TRANSITION_INFO: Record<
  KanjiQuizStage,
  { title: string; subtitle: string }
> = {
  match: {
    title: 'Cocokkan Visual Kanji',
    subtitle: 'Pasangkan setiap huruf Kanji dengan gambar atau artinya.',
  },
  choice: {
    title: 'Lanjut ke Pilihan Ganda',
    subtitle: 'Uji ingatan cepatmu dengan memilih arti & bacaan Kanji yang tepat.',
  },
  compound: {
    title: 'Lanjut ke Rangkai Kanji',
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
      initial={{ opacity: 0, scale: 0.95, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: -8 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className="card bg-base-100 border border-base-300"
    >
      <div className="card-body p-7 items-center text-center gap-3">
        <CheckCircle2 className="w-10 h-10 text-success" />
        <div className="space-y-1">
          <span className="badge badge-soft badge-primary badge-sm font-semibold">
            Tahap {stageNumber} dari {totalStages}
          </span>
          <h2 className="text-xl font-bold text-base-content m-0 mt-1">
            {info.title}
          </h2>
          <p className="text-xs sm:text-sm text-base-content/65 max-w-md mx-auto m-0">
            {info.subtitle}
          </p>
        </div>
        <button type="button" onClick={onContinue} className="btn btn-primary btn-sm sm:btn-md gap-1.5 mt-1">
          Lanjut Sekarang <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.div>
  )
}
