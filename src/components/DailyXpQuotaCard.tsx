import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react'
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

export function DailyXpQuotaBars({ status }: { status: DailyXpStatusData }) {
  const { todayCorrect, todayFlashcardXp, todayBonuses } = status
  const isQuizFull = todayCorrect >= DAILY_REDUCED_XP_CORRECT
  const isQuizIn30 = !isQuizFull && todayCorrect >= DAILY_FULL_XP_CORRECT
  const quizLeftFull = Math.max(0, DAILY_FULL_XP_CORRECT - todayCorrect)
  const reducedSpan = DAILY_REDUCED_XP_CORRECT - DAILY_FULL_XP_CORRECT
  const quizLeft30 = Math.max(0, DAILY_REDUCED_XP_CORRECT - todayCorrect)
  const quizValue = isQuizFull ? 0 : isQuizIn30 ? quizLeft30 : quizLeftFull
  const quizMax = isQuizIn30 ? reducedSpan : DAILY_FULL_XP_CORRECT

  const bonusLeft = Math.max(0, DAILY_MAX_BONUSES - todayBonuses)
  const isBonusFull = bonusLeft === 0

  const flashLeft = Math.max(0, DAILY_MAX_FLASHCARD_XP - todayFlashcardXp)
  const isFlashFull = flashLeft === 0

  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
      <div className="space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs">
          <span className="font-medium text-base-content/80 truncate">Quiz</span>
          {isQuizFull ? (
            <span className="text-error font-semibold whitespace-nowrap">Habis</span>
          ) : (
            <span className="font-mono tabular-nums text-base-content/60 whitespace-nowrap">
              {isQuizIn30 ? `${quizLeft30} (30%)` : `${quizLeftFull}/${DAILY_FULL_XP_CORRECT}`}
            </span>
          )}
        </div>
        <progress
          className={`progress w-full h-1.5 ${
            isQuizFull ? 'progress-error' : isQuizIn30 ? 'progress-warning' : 'progress-primary'
          }`}
          value={quizValue}
          max={quizMax}
        />
      </div>

      <div className="space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs">
          <span className="font-medium text-base-content/80 truncate">Bonus</span>
          {isBonusFull ? (
            <span className="text-error font-semibold whitespace-nowrap">Habis</span>
          ) : (
            <span className="font-mono tabular-nums text-base-content/60 whitespace-nowrap">
              {bonusLeft}/{DAILY_MAX_BONUSES}
            </span>
          )}
        </div>
        <progress
          className={`progress w-full h-1.5 ${isBonusFull ? 'progress-error' : 'progress-success'}`}
          value={bonusLeft}
          max={DAILY_MAX_BONUSES}
        />
      </div>

      <div className="space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs">
          <span className="font-medium text-base-content/80 truncate">Kartu</span>
          {isFlashFull ? (
            <span className="text-error font-semibold whitespace-nowrap">Habis</span>
          ) : (
            <span className="font-mono tabular-nums text-base-content/60 whitespace-nowrap">
              {flashLeft}/{DAILY_MAX_FLASHCARD_XP}
            </span>
          )}
        </div>
        <progress
          className={`progress w-full h-1.5 ${isFlashFull ? 'progress-error' : 'progress-accent'}`}
          value={flashLeft}
          max={DAILY_MAX_FLASHCARD_XP}
        />
      </div>
    </div>
  )
}

/**
 * Ringkasan progres kuota XP & Misi Harian di halaman Home (khusus siswa yang login).
 * Otomatis disembunyikan untuk Mode Tamu dan akun Admin.
 */
export function DailyXpQuotaCard({
  dueCount = 0,
  hasActivityToday = false,
}: {
  dueCount?: number
  hasActivityToday?: boolean
}) {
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
      <section className="card bg-base-100 border border-base-300">
        <div className="card-body p-3 sm:p-4 gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="skeleton h-3.5 w-36 rounded" />
            <div className="skeleton h-3 w-16 rounded" />
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
            <div className="skeleton h-7 w-full rounded-lg" />
            <div className="skeleton h-7 w-full rounded-lg" />
            <div className="skeleton h-7 w-full rounded-lg" />
          </div>
        </div>
      </section>
    )
  }

  const todayCorrect = status?.todayCorrect ?? 0
  const todayBonuses = status?.todayBonuses ?? 0
  const todayFlashcardXp = status?.todayFlashcardXp ?? 0

  const hasQuizToday = todayCorrect > 0
  const attendanceDone = hasQuizToday || todayFlashcardXp > 0 || hasActivityToday
  const missions = [
    {
      id: 'attendance',
      label: 'Hadir hari ini',
      detail: attendanceDone ? '+10 XP diklaim' : 'Buka 1 sesi belajar',
      done: attendanceDone,
    },
    {
      id: 'quiz',
      label: '1 Quiz selesai',
      detail: hasQuizToday ? `${todayCorrect} benar hari ini` : 'Kana, Kosakata, atau Kanji',
      done: hasQuizToday,
    },
    {
      id: 'due',
      label: 'Ulang jatuh tempo',
      detail: dueCount === 0 ? 'Semua beres' : `${dueCount} kartu tersisa`,
      done: dueCount === 0,
    },
  ]
  const missionsDone = missions.filter((m) => m.done).length

  return (
    <section className="card bg-base-100 border border-base-300">
      <div className="card-body p-3 sm:p-4 gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <h2 className="text-xs sm:text-sm font-semibold m-0 truncate text-base-content">
              Kuota XP Hari Ini
            </h2>
            <span className="text-[10px] text-base-content/55 whitespace-nowrap">
              Reset 00:00 WIB
            </span>
          </div>
          <Link
            to="/leaderboard/guide"
            className="btn btn-link btn-xs px-0 h-auto min-h-0 no-underline hover:underline text-primary gap-0.5 shrink-0"
          >
            Aturan <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <DailyXpQuotaBars status={{ todayCorrect, todayFlashcardXp, todayBonuses }} />

        {/* Compact 3-item Daily Missions checklist */}
        <div className="pt-2 border-t border-base-300 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-base-content/85">Misi Harian</span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                missionsDone === 3 ? 'text-success' : 'text-base-content/60'
              }`}
            >
              {missionsDone}/3 selesai
            </span>
          </div>
          {(() => {
            const pendingMissions = missions.filter((m) => !m.done)
            if (pendingMissions.length === 0) {
              return (
                <div className="flex items-center gap-2 rounded-lg px-2.5 py-2 border bg-success/10 border-success/25 text-base-content">
                  <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
                  <p className="text-[11px] font-medium m-0">Semua misi harian selesai!</p>
                </div>
              )
            }
            const colsClass =
              pendingMissions.length === 1
                ? 'grid-cols-1'
                : pendingMissions.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-3'
            return (
              <div className={`grid ${colsClass} gap-1.5`}>
                {pendingMissions.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 border bg-base-200/70 border-base-300 text-base-content/80"
                  >
                    <Circle className="w-3.5 h-3.5 text-base-content/35 shrink-0" />
                    <div className="min-w-0 leading-tight">
                      <p className="text-[11px] font-medium truncate m-0">{m.label}</p>
                      <p className="text-[10px] text-base-content/55 truncate m-0">{m.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )
          })()}
        </div>
      </div>
    </section>
  )
}
