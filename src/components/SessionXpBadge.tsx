import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  computeSessionXp,
  DAILY_FULL_XP_CORRECT,
  DAILY_MAX_BONUSES,
  DAILY_MAX_FLASHCARD_XP,
  DAILY_REDUCED_XP_CORRECT,
  fetchMyDailyXpStatus,
} from '../lib/leaderboard'
import { useAuth } from '../store/useAuth'

interface SessionXpBadgeProps {
  module: 'kana' | 'vocab' | 'kanji'
  totalCards: number
  correctCards: number
  isFlashcard?: boolean
  className?: string
}

/**
 * Menampilkan perolehan XP sesi pada layar selesai latihan/Quiz/Flashcard.
 * - Flashcard: kuota terpisah maks. 20 XP/hari (tidak memotong kuota Quiz 50/100).
 * - Quiz/Ketik Kana: kuota progresif 1–50 (100%), 51–100 (30%), 101+ (0 XP) + bonus per 10 soal.
 * Otomatis disembunyikan untuk Mode Tamu dan akun Admin.
 */
export function SessionXpBadge({
  module,
  totalCards,
  correctCards,
  isFlashcard = false,
  className = '',
}: SessionXpBadgeProps) {
  const { user, role } = useAuth()
  const [dailyStatus, setDailyStatus] = useState<{
    todayCorrect: number
    todayFlashcardXp: number
    todayBonuses: number
  } | null>(null)

  useEffect(() => {
    if (!user || role === 'admin' || totalCards <= 0) return
    let active = true
    void fetchMyDailyXpStatus().then((res) => {
      if (active) setDailyStatus(res)
    })
    return () => {
      active = false
    }
  }, [user, role, totalCards, correctCards])

  if (!user || role === 'admin' || totalCards <= 0) return null

  const xp = computeSessionXp(module, totalCards, correctCards, { isFlashcard })
  const isLowAccuracy = totalCards > 0 && correctCards * 2 < totalCards

  if (isLowAccuracy || xp <= 0) {
    return (
      <div
        className={`flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-pill/60 border border-line text-[11px] sm:text-xs text-muted ${className}`}
      >
        <span>⚡ 0 XP · Capai akurasi minimal 50% untuk mendapatkan XP Papan Peringkat.</span>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 24, delay: 0.08 }}
      className={`flex flex-col items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-warning/15 border border-warning/40 text-xs sm:text-sm text-ink ${className}`}
    >
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1 font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
          <span aria-hidden="true">⚡</span>
          <span>{isFlashcard ? `maks. +${xp} XP (Flashcard)` : `maks. +${xp} XP`}</span>
        </span>
        <span className="text-muted text-[11px] sm:text-xs">masuk ke Papan Peringkat</span>
        <Link
          to="/leaderboard"
          className="text-[11px] sm:text-xs font-bold text-accent hover:opacity-80 underline whitespace-nowrap"
        >
          Lihat Peringkat →
        </Link>
      </div>

      {dailyStatus && (() => {
        const quizLeftFull = Math.max(0, DAILY_FULL_XP_CORRECT - dailyStatus.todayCorrect)
        const quizLeftReduced = Math.max(0, DAILY_REDUCED_XP_CORRECT - dailyStatus.todayCorrect)
        const bonusLeft = Math.max(0, DAILY_MAX_BONUSES - dailyStatus.todayBonuses)
        const flashLeft = Math.max(0, DAILY_MAX_FLASHCARD_XP - dailyStatus.todayFlashcardXp)

        if (isFlashcard) {
          const pct = Math.min(100, (dailyStatus.todayFlashcardXp / DAILY_MAX_FLASHCARD_XP) * 100)
          return (
            <div className="w-full max-w-md pt-1 border-t border-warning/25 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10.5px] sm:text-[11px] tabular-nums">
                <span className="text-muted">
                  {flashLeft === 0 ? (
                    <span className="text-warning font-semibold">
                      Kuota Flashcard penuh — FSRS tetap tersimpan!
                    </span>
                  ) : (
                    <span>
                      Sisa <strong className="text-ink">{flashLeft} XP</strong> Flashcard hari ini
                    </span>
                  )}
                </span>
                <strong className="text-ink shrink-0">
                  {Math.min(dailyStatus.todayFlashcardXp, DAILY_MAX_FLASHCARD_XP)}/{DAILY_MAX_FLASHCARD_XP} XP
                </strong>
              </div>
              <div className="w-full h-1.5 rounded-full bg-panel/70 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${flashLeft === 0 ? 'bg-ok' : 'bg-info'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )
        }

        const isQuizFull = dailyStatus.todayCorrect >= DAILY_REDUCED_XP_CORRECT
        const isQuizIn30 = !isQuizFull && dailyStatus.todayCorrect >= DAILY_FULL_XP_CORRECT
        const quizPct = isQuizFull
          ? 100
          : isQuizIn30
            ? ((dailyStatus.todayCorrect - DAILY_FULL_XP_CORRECT) / (DAILY_REDUCED_XP_CORRECT - DAILY_FULL_XP_CORRECT)) * 100
            : (dailyStatus.todayCorrect / DAILY_FULL_XP_CORRECT) * 100
        const bonusPct = Math.min(100, (dailyStatus.todayBonuses / DAILY_MAX_BONUSES) * 100)

        return (
          <div className="w-full max-w-md pt-1.5 border-t border-warning/25 grid grid-cols-2 gap-2.5 text-[10.5px] sm:text-[11px] tabular-nums">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-muted truncate">
                  {isQuizFull
                    ? 'Kuota habis'
                    : isQuizIn30
                      ? `Sisa ${quizLeftReduced} (30%)`
                      : `Sisa ${quizLeftFull} (100%)`}
                </span>
                <strong className="text-ink shrink-0">
                  {isQuizFull
                    ? `${DAILY_REDUCED_XP_CORRECT}/${DAILY_REDUCED_XP_CORRECT}`
                    : isQuizIn30
                      ? `${dailyStatus.todayCorrect}/${DAILY_REDUCED_XP_CORRECT}`
                      : `${dailyStatus.todayCorrect}/${DAILY_FULL_XP_CORRECT}`}
                </strong>
              </div>
              <div className="w-full h-1.5 rounded-full bg-panel/70 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isQuizFull ? 'bg-ok' : isQuizIn30 ? 'bg-warning' : 'bg-accent'
                  }`}
                  style={{ width: `${quizPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-muted truncate">
                  {bonusLeft === 0 ? 'Bonus penuh' : `Sisa ${bonusLeft} bonus`}
                </span>
                <strong className="text-ink shrink-0">
                  {Math.min(dailyStatus.todayBonuses, DAILY_MAX_BONUSES)}/{DAILY_MAX_BONUSES}
                </strong>
              </div>
              <div className="w-full h-1.5 rounded-full bg-panel/70 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    bonusLeft === 0 ? 'bg-ok' : 'bg-amber-500'
                  }`}
                  style={{ width: `${bonusPct}%` }}
                />
              </div>
            </div>
          </div>
        )
      })()}
    </motion.div>
  )
}
