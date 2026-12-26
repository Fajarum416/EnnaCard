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

      {dailyStatus && (
        <div className="text-[10px] sm:text-[11px] text-muted tabular-nums text-center">
          {isFlashcard ? (
            dailyStatus.todayFlashcardXp >= DAILY_MAX_FLASHCARD_XP ? (
              <span className="text-warning font-semibold">
                Kuota Flashcard {DAILY_MAX_FLASHCARD_XP}/{DAILY_MAX_FLASHCARD_XP} XP penuh — FSRS tetap tersimpan &amp; kuota Quiz tetap utuh!
              </span>
            ) : (
              <span>
                Kuota Flashcard hari ini:{' '}
                <strong>
                  {dailyStatus.todayFlashcardXp}/{DAILY_MAX_FLASHCARD_XP} XP
                </strong>{' '}
                (terpisah dari kuota Quiz 50/100)
              </span>
            )
          ) : dailyStatus.todayCorrect >= DAILY_REDUCED_XP_CORRECT ? (
            <span className="text-warning font-semibold">
              Batas XP harian {DAILY_REDUCED_XP_CORRECT}/{DAILY_REDUCED_XP_CORRECT} tercapai — progres FSRS tetap tersimpan!
            </span>
          ) : dailyStatus.todayCorrect >= DAILY_FULL_XP_CORRECT ? (
            <span>
              Kuota Quiz/Kana: <strong>{dailyStatus.todayCorrect}/{DAILY_REDUCED_XP_CORRECT}</strong> benar (mode 30% XP) · Bonus{' '}
              {dailyStatus.todayBonuses}/{DAILY_MAX_BONUSES}
            </span>
          ) : (
            <span>
              Kuota Quiz/Kana: <strong>{dailyStatus.todayCorrect}/{DAILY_FULL_XP_CORRECT}</strong> benar (100% XP) · Bonus{' '}
              {dailyStatus.todayBonuses}/{DAILY_MAX_BONUSES}
            </span>
          )}
        </div>
      )}
    </motion.div>
  )
}
