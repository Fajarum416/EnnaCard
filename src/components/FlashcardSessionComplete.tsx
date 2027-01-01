import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { CheckCircle2, Clock } from 'lucide-react'
import type { NextDueInfo } from '../lib/fsrsReminder'
import { SessionXpBadge } from './SessionXpBadge'

interface FlashcardSessionCompleteProps {
  chapterTitle: string
  sessionCorrect: number
  sessionIncorrect: number
  nextDue: NextDueInfo | null
  xpModule?: 'vocab' | 'kanji'
  isMistakeDrill?: boolean
  backTo: string
  backLabel?: string
  onStartFreePractice: () => void
  onStartQuiz: () => void
}

export function FlashcardSessionComplete({
  chapterTitle,
  sessionCorrect,
  sessionIncorrect,
  nextDue,
  xpModule,
  isMistakeDrill = false,
  backTo,
  backLabel = 'Kembali ke Daftar Bab',
  onStartFreePractice,
  onStartQuiz,
}: FlashcardSessionCompleteProps) {
  const totalReviewed = sessionCorrect + sessionIncorrect
  const accuracy = totalReviewed > 0 ? Math.round((sessionCorrect / totalReviewed) * 100) : 0
  const hasReviewed = totalReviewed > 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 26 }}
      className="card bg-base-100 border border-base-300"
    >
      <div className="card-body p-5 sm:p-6 gap-4">
        <div className="text-center space-y-1.5">
          <CheckCircle2 className="w-10 h-10 text-success mx-auto" />
          <h2 className="text-lg sm:text-xl font-bold text-base-content m-0">
            {hasReviewed ? 'Sesi Flashcard Selesai!' : 'Semua Kartu Sudah Tuntas!'}
          </h2>
          <p className="text-xs sm:text-sm text-base-content/65 max-w-md mx-auto m-0">
            {hasReviewed
              ? `Anda telah menuntaskan seluruh kartu jatuh tempo pada ${chapterTitle}.`
              : `Tidak ada kartu jatuh tempo saat ini untuk ${chapterTitle}.`}
          </p>
        </div>

        {hasReviewed && (
          <div className="stats stats-horizontal bg-base-200 border border-base-300 w-full">
            <div className="stat py-2.5 px-2 text-center">
              <div className="stat-title text-[10px] sm:text-[11px]">Ingat</div>
              <div className="stat-value text-success text-lg sm:text-2xl font-mono tabular-nums">
                {sessionCorrect}
              </div>
            </div>
            <div className="stat py-2.5 px-2 text-center">
              <div className="stat-title text-[10px] sm:text-[11px]">Lupa</div>
              <div className="stat-value text-error text-lg sm:text-2xl font-mono tabular-nums">
                {sessionIncorrect}
              </div>
            </div>
            <div className="stat py-2.5 px-2 text-center">
              <div className="stat-title text-[10px] sm:text-[11px]">Akurasi</div>
              <div className="stat-value text-primary text-lg sm:text-2xl font-mono tabular-nums">
                {accuracy}%
              </div>
            </div>
          </div>
        )}

        {hasReviewed && isMistakeDrill ? (
          <div role="status" className="alert alert-warning alert-soft py-2 px-3 text-xs text-center flex justify-center">
            <span>Latihan perbaikan: tidak mengubah jadwal dan tidak mendapat XP.</span>
          </div>
        ) : (
          hasReviewed && xpModule && (
            <SessionXpBadge
              module={xpModule}
              totalCards={totalReviewed}
              correctCards={sessionCorrect}
              isFlashcard
            />
          )
        )}

        {nextDue && (
          <div className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-primary/10 border border-primary/25 text-xs text-base-content">
            <Clock className="w-4 h-4 text-primary shrink-0" />
            <span>
              Review berikutnya dijadwalkan dalam <strong className="text-primary font-mono">{nextDue.label}</strong>
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
          <button
            type="button"
            onClick={onStartFreePractice}
            className="btn btn-primary btn-sm"
          >
            Latihan Bebas (Ulangi Semua)
          </button>
          <button
            type="button"
            onClick={onStartQuiz}
            className="btn btn-outline border-base-300 btn-sm"
          >
            Kerjakan Quiz
          </button>
          <Link to={backTo} className="btn btn-ghost btn-sm no-underline">
            {backLabel}
          </Link>
        </div>
      </div>
    </motion.div>
  )
}
