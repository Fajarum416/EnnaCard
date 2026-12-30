import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  DAILY_FULL_XP_CORRECT,
  DAILY_MAX_BONUSES,
  DAILY_MAX_FLASHCARD_XP,
  DAILY_REDUCED_XP_CORRECT,
  fetchMyDailyXpStatus,
} from '../lib/leaderboard'
import { useAuth } from '../store/useAuth'

export interface DailyXpStatusData {
  todayCorrect: number
  todayFlashcardXp: number
  todayBonuses: number
}

function QuotaBar({
  label,
  valueLabel,
  percent,
  barClass,
  done,
}: {
  label: string
  valueLabel: string
  percent: number
  barClass: string
  done?: boolean
}) {
  const safePct = Math.max(0, Math.min(100, percent))
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10.5px] sm:text-xs font-bold text-ink truncate">{label}</span>
        {done ? (
          <span className="text-[9.5px] sm:text-[10px] font-bold text-error bg-error/10 border border-error/30 px-1.5 py-0.5 rounded-md leading-none whitespace-nowrap shrink-0">
            Kuota habis
          </span>
        ) : (
          <span className="text-[10.5px] sm:text-[11px] font-extrabold tabular-nums text-ink shrink-0">
            {valueLabel}
          </span>
        )}
      </div>
      <div className="w-full h-1.5 rounded-full bg-pill overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${safePct}%` }}
        />
      </div>
    </div>
  )
}

export function DailyXpQuotaBars({ status }: { status: DailyXpStatusData }) {
  const { todayCorrect, todayFlashcardXp, todayBonuses } = status
  const isQuizFull = todayCorrect >= DAILY_REDUCED_XP_CORRECT
  const isQuizIn30 = !isQuizFull && todayCorrect >= DAILY_FULL_XP_CORRECT
  const quizLeftFull = Math.max(0, DAILY_FULL_XP_CORRECT - todayCorrect)
  const quizLeft30 = Math.max(0, DAILY_REDUCED_XP_CORRECT - todayCorrect)
  const quizValueLabel = isQuizFull
    ? 'Habis'
    : isQuizIn30
      ? `${quizLeft30}/${DAILY_REDUCED_XP_CORRECT - DAILY_FULL_XP_CORRECT}`
      : `${quizLeftFull}/${DAILY_FULL_XP_CORRECT}`
  const quizPct = isQuizFull
    ? 0
    : isQuizIn30
      ? (quizLeft30 / (DAILY_REDUCED_XP_CORRECT - DAILY_FULL_XP_CORRECT)) * 100
      : (quizLeftFull / DAILY_FULL_XP_CORRECT) * 100
  const quizBarClass = isQuizFull
    ? 'bg-muted'
    : isQuizIn30
      ? 'bg-warning'
      : 'bg-accent'

  const bonusLeft = Math.max(0, DAILY_MAX_BONUSES - todayBonuses)
  const isBonusFull = bonusLeft === 0
  const bonusPct = (bonusLeft / DAILY_MAX_BONUSES) * 100

  const flashLeft = Math.max(0, DAILY_MAX_FLASHCARD_XP - todayFlashcardXp)
  const isFlashFull = flashLeft === 0
  const flashPct = (flashLeft / DAILY_MAX_FLASHCARD_XP) * 100

  return (
    <div className="grid grid-cols-3 gap-2.5 sm:gap-5">
      <QuotaBar
        label={isQuizIn30 ? 'Quiz (30%)' : 'Quiz/Kana'}
        valueLabel={quizValueLabel}
        percent={quizPct}
        barClass={quizBarClass}
        done={isQuizFull}
      />
      <QuotaBar
        label="Bonus"
        valueLabel={`${bonusLeft}/${DAILY_MAX_BONUSES}`}
        percent={bonusPct}
        barClass={isBonusFull ? 'bg-muted' : 'bg-amber-500'}
        done={isBonusFull}
      />
      <QuotaBar
        label="Flashcard"
        valueLabel={`${flashLeft}/${DAILY_MAX_FLASHCARD_XP}`}
        percent={flashPct}
        barClass={isFlashFull ? 'bg-muted' : 'bg-info'}
        done={isFlashFull}
      />
    </div>
  )
}

/**
 * Ringkasan progres kuota XP & bonus harian di halaman Home (khusus siswa yang login).
 * Menghitung secara dinamis sisa target XP & tindakan berikutnya.
 * Otomatis disembunyikan untuk Mode Tamu dan akun Admin.
 */
export function DailyXpQuotaCard({ dueCount = 0 }: { dueCount?: number }) {
  const { user, role } = useAuth()
  const [status, setStatus] = useState<DailyXpStatusData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user || role === 'admin') {
      setStatus(null)
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    void fetchMyDailyXpStatus()
      .then((res) => {
        if (active) setStatus(res)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user?.id, role])

  if (!user || role === 'admin') return null

  if (loading && !status) {
    return (
      <section className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3 sm:p-3.5 shadow-xs flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="skeleton h-3.5 w-36" />
          <div className="skeleton h-3 w-16" />
        </div>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="skeleton h-6 w-full rounded-lg" />
          <div className="skeleton h-6 w-full rounded-lg" />
          <div className="skeleton h-6 w-full rounded-lg" />
        </div>
      </section>
    )
  }

  const todayCorrect = status?.todayCorrect ?? 0
  const todayBonuses = status?.todayBonuses ?? 0
  const todayFlashcardXp = status?.todayFlashcardXp ?? 0

  const isQuizFull = todayCorrect >= DAILY_REDUCED_XP_CORRECT
  const bonusLeft = Math.max(0, DAILY_MAX_BONUSES - todayBonuses)
  const isBonusFull = bonusLeft === 0
  const flashLeft = Math.max(0, DAILY_MAX_FLASHCARD_XP - todayFlashcardXp)
  const isFlashFull = flashLeft === 0

  // Hitung daftar target XP & langkah konkret yang masih bisa dikerjakan hari ini
  const actions: string[] = []
  if (isQuizFull && isBonusFull && isFlashFull) {
    actions.push('Semua kuota XP hari ini sudah penuh! Reset pukul 00:00 WIB.')
  } else {
    if (todayCorrect === 0 && !isQuizFull) {
      actions.push('Kerjakan 1 sesi ≥10 soal (≥50% benar) untuk klaim +10 XP hadir hari ini.')
    }
    if (bonusLeft > 0 && !isQuizFull) {
      const needCards = bonusLeft * 10
      const minBonusXp = bonusLeft * 5
      const maxBonusXp = bonusLeft * 15
      actions.push(
        `Sisa ${bonusLeft}× bonus: kerjakan ${needCards} soal akurasi ≥90% (potensi +${minBonusXp}–${maxBonusXp} XP).`,
      )
    }
    if (flashLeft > 0) {
      actions.push(`Sisa ${flashLeft} XP Flashcard: ingat ${flashLeft} kartu lagi (terpisah dari Quiz).`)
    }
    if (dueCount > 0) {
      actions.push(`Tuntaskan ${dueCount} kartu jatuh tempo untuk +15 XP/minggu (0 tunggakan).`)
    }
  }

  return (
    <section className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3 sm:p-3.5 shadow-xs flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span aria-hidden="true" className="text-xs leading-none">⚡</span>
          <h2 className="text-xs sm:text-sm font-bold text-ink m-0 truncate">
            Sisa Kuota XP Hari Ini
          </h2>
          <span className="text-[10.5px] text-muted hidden sm:inline">
            · Reset 00:00 WIB
          </span>
        </div>
        <Link
          to="/leaderboard/guide"
          className="text-[10.5px] sm:text-[11px] font-semibold text-accent hover:opacity-80 no-underline whitespace-nowrap shrink-0 py-1 px-1.5 -my-1 -mr-1.5 rounded-lg"
        >
          Aturan XP →
        </Link>
      </div>

      <DailyXpQuotaBars status={{ todayCorrect, todayFlashcardXp, todayBonuses }} />

      {actions.length > 0 && (
        <ul className="m-0 pt-1.5 border-t border-line/60 pl-4 space-y-0.5 text-[10.5px] sm:text-[11px] text-muted leading-snug">
          {actions.slice(0, 2).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
