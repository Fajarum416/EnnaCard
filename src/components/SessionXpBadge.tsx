import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight } from 'lucide-react'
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
 * Menampilkan estimasi perolehan XP sesi pada layar selesai latihan/Quiz/Flashcard.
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

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 26, delay: 0.06 }}
      className={`card bg-base-200 border border-base-300 text-left ${className}`}
    >
      <div className="card-body p-3 gap-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-base-content/60 m-0">
              {isFlashcard ? 'XP Sesi Flashcard' : 'XP Sesi Latihan'}
            </p>
            <p
              className={`font-mono tabular-nums text-lg font-bold m-0 ${
                xp > 0 && !isLowAccuracy ? 'text-base-content' : 'text-base-content/50'
              }`}
            >
              {isLowAccuracy || xp <= 0 ? '0 XP' : `maks. +${xp.toLocaleString('id-ID')} XP`}
            </p>
          </div>
          <Link
            to="/leaderboard"
            className="btn btn-link btn-xs px-0 h-auto min-h-0 no-underline hover:underline text-primary gap-0.5 shrink-0"
          >
            Lihat Peringkat <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {isLowAccuracy && (
          <div role="alert" className="alert alert-error alert-soft py-2 px-3 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Akurasi di bawah 50% — sesi ini bernilai 0 XP. Ulangi materi agar lebih mantap.</span>
          </div>
        )}

        {dailyStatus && (() => {
          const quizLeftFull = Math.max(0, DAILY_FULL_XP_CORRECT - dailyStatus.todayCorrect)
          const quizLeftReduced = Math.max(0, DAILY_REDUCED_XP_CORRECT - dailyStatus.todayCorrect)
          const bonusLeft = Math.max(0, DAILY_MAX_BONUSES - dailyStatus.todayBonuses)
          const flashLeft = Math.max(0, DAILY_MAX_FLASHCARD_XP - dailyStatus.todayFlashcardXp)

          if (isFlashcard) {
            return (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-base-content/60">
                  <span>{flashLeft === 0 ? 'Kuota Flashcard penuh — FSRS tetap tersimpan' : 'Sisa kuota Flashcard'}</span>
                  <span className="font-mono tabular-nums">{flashLeft}/{DAILY_MAX_FLASHCARD_XP} XP</span>
                </div>
                <progress
                  className={`progress w-full h-1.5 ${flashLeft === 0 ? 'progress-error' : 'progress-accent'}`}
                  value={flashLeft}
                  max={DAILY_MAX_FLASHCARD_XP}
                />
              </div>
            )
          }

          const isQuizFull = dailyStatus.todayCorrect >= DAILY_REDUCED_XP_CORRECT
          const isQuizIn30 = !isQuizFull && dailyStatus.todayCorrect >= DAILY_FULL_XP_CORRECT
          const quizValue = isQuizFull ? 0 : isQuizIn30 ? quizLeftReduced : quizLeftFull
          const quizMax = isQuizIn30
            ? DAILY_REDUCED_XP_CORRECT - DAILY_FULL_XP_CORRECT
            : DAILY_FULL_XP_CORRECT

          return (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-base-content/60">
                  <span>{isQuizIn30 ? 'Sisa Quiz (30%)' : 'Sisa Quiz/Kana'}</span>
                  <span className="font-mono tabular-nums">
                    {isQuizFull ? 'Habis' : `${quizValue}/${quizMax}`}
                  </span>
                </div>
                <progress
                  className={`progress w-full h-1.5 ${
                    isQuizFull ? 'progress-error' : isQuizIn30 ? 'progress-warning' : 'progress-primary'
                  }`}
                  value={quizValue}
                  max={quizMax}
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-base-content/60">
                  <span>Sisa Bonus</span>
                  <span className="font-mono tabular-nums">
                    {bonusLeft === 0 ? 'Habis' : `${bonusLeft}/${DAILY_MAX_BONUSES}`}
                  </span>
                </div>
                <progress
                  className={`progress w-full h-1.5 ${bonusLeft === 0 ? 'progress-error' : 'progress-success'}`}
                  value={bonusLeft}
                  max={DAILY_MAX_BONUSES}
                />
              </div>
            </div>
          )
        })()}
      </div>
    </motion.div>
  )
}
