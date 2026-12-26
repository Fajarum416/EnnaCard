import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import type { NextDueInfo } from '../lib/fsrsReminder'
import { SessionXpBadge } from './SessionXpBadge'

interface FlashcardSessionCompleteProps {
  chapterTitle: string
  sessionCorrect: number
  sessionIncorrect: number
  nextDue: NextDueInfo | null
  xpModule?: 'vocab' | 'kanji'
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
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 26 }}
      className="bg-panel border border-line rounded-2xl p-4 sm:p-6 space-y-5 shadow-sm"
    >
      <div className="text-center space-y-1.5">
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.05 }}
          className="text-3xl sm:text-4xl"
        >
          {hasReviewed ? '🎉' : '✅'}
        </motion.div>
        <h2 className="text-lg sm:text-xl font-bold text-ink">
          {hasReviewed ? 'Sesi Flashcard Selesai!' : 'Semua Kartu Sudah Tuntas!'}
        </h2>
        <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
          {hasReviewed
            ? `Anda telah menuntaskan seluruh kartu jatuh tempo pada ${chapterTitle}.`
            : `Tidak ada kartu jatuh tempo saat ini untuk ${chapterTitle}.`}
        </p>
      </div>

      {hasReviewed && (
        <div className="stats stats-horizontal shadow w-full grid grid-cols-3 bg-pill/40 border border-line rounded-xl overflow-hidden">
          <div className="stat py-2 px-2 sm:py-2.5 sm:px-4 text-center min-w-0">
            <div className="stat-title text-muted text-[10px] sm:text-[11px]">Ingat</div>
            <div className="stat-value text-success text-lg sm:text-2xl font-black tabular-nums">
              {sessionCorrect}
            </div>
          </div>
          <div className="stat py-2 px-2 sm:py-2.5 sm:px-4 text-center min-w-0">
            <div className="stat-title text-muted text-[10px] sm:text-[11px]">Lupa</div>
            <div className="stat-value text-error text-lg sm:text-2xl font-black tabular-nums">
              {sessionIncorrect}
            </div>
          </div>
          <div className="stat py-2 px-2 sm:py-2.5 sm:px-4 text-center min-w-0">
            <div className="stat-title text-muted text-[10px] sm:text-[11px]">Akurasi</div>
            <div className="stat-value text-accent text-lg sm:text-2xl font-black tabular-nums">
              {accuracy}%
            </div>
          </div>
        </div>
      )}

      {hasReviewed && xpModule && (
        <SessionXpBadge
          module={xpModule}
          totalCards={totalReviewed}
          correctCards={sessionCorrect}
          isFlashcard
        />
      )}

      {nextDue && (
        <div className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-accent/10 border border-accent/25 text-xs sm:text-sm text-ink">
          <svg
            className="w-4 h-4 text-accent shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          <span>
            Review berikutnya dijadwalkan dalam <strong className="text-accent">{nextDue.label}</strong>
          </span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
        <button
          type="button"
          onClick={onStartFreePractice}
          className="px-4 py-2.5 rounded-xl bg-accent hover:bg-accent/90 text-white font-semibold text-xs sm:text-sm cursor-pointer transition-colors"
        >
          Latihan Bebas (Ulangi Semua)
        </button>

        <button
          type="button"
          onClick={onStartQuiz}
          className="px-4 py-2.5 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-semibold text-xs sm:text-sm cursor-pointer transition-colors"
        >
          Kerjakan Quiz
        </button>

        <Link
          to={backTo}
          className="px-4 py-2.5 rounded-xl bg-panel hover:bg-pill border border-line text-muted hover:text-ink font-semibold text-xs sm:text-sm text-center no-underline transition-colors"
        >
          {backLabel}
        </Link>
      </div>
    </motion.div>
  )
}
