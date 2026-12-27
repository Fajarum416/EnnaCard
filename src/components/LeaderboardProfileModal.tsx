import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { formatLearningLevel } from '../lib/learningPreferences'
import { TOTAL_CARDS } from '../lib/mastery'
import {
  DAILY_FULL_XP_CORRECT,
  DAILY_MAX_BONUSES,
  DAILY_MAX_FLASHCARD_XP,
  DAILY_REDUCED_XP_CORRECT,
  fetchLeaderboardProfile,
  getLeaderboardInitials,
  getLeagueMeta,
  type LeaderboardEntry,
  type LeaderboardStudentProfile,
} from '../lib/leaderboard'

const WEEKDAY_LABELS = [
  { dow: 1, short: 'Sen' },
  { dow: 2, short: 'Sel' },
  { dow: 3, short: 'Rab' },
  { dow: 4, short: 'Kam' },
  { dow: 5, short: 'Jum' },
  { dow: 6, short: 'Sab' },
  { dow: 7, short: 'Min' },
]

function getRankRingClass(rank: number, isMe: boolean): string {
  if (rank === 1) return 'ring-amber-400'
  if (rank === 2) return 'ring-slate-300 dark:ring-slate-500'
  if (rank === 3) return 'ring-amber-700/70'
  return isMe ? 'ring-accent' : 'ring-line'
}

function getRankBadgeClass(rank: number, isMe: boolean): string {
  if (rank === 1) return 'bg-amber-500 text-white'
  if (rank === 2) return 'bg-slate-400 text-white'
  if (rank === 3) return 'bg-amber-700 text-white'
  return isMe ? 'bg-accent text-white' : 'bg-pill text-ink border border-line'
}

function ProfileAvatar({
  name,
  avatarUrl,
  rank,
  isMe,
  ringClass,
}: {
  name: string
  avatarUrl: string | null
  rank: number
  isMe: boolean
  ringClass: string
}) {
  const [failed, setFailed] = useState(false)
  const badgeClass = getRankBadgeClass(rank, isMe)
  return (
    <div className="relative shrink-0">
      {rank === 1 && (
        <span
          aria-hidden="true"
          className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-base leading-none select-none"
        >
          👑
        </span>
      )}
      {avatarUrl && !failed ? (
        <img
          src={avatarUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-14 h-14 rounded-full object-cover ring-2 ${ringClass} shrink-0 bg-pill`}
        />
      ) : (
        <span
          className={`w-14 h-14 rounded-full bg-pill ring-2 ${ringClass} text-base font-extrabold text-ink flex items-center justify-center shrink-0`}
        >
          {getLeaderboardInitials(name)}
        </span>
      )}
      <span
        className={`absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full text-[10px] font-black tabular-nums shadow-xs ${badgeClass}`}
      >
        #{rank}
      </span>
    </div>
  )
}

function MasteryRow({
  label,
  mastered,
  totalLabel,
  pct,
  colorClass,
}: {
  label: string
  mastered: number
  totalLabel: string
  pct: number | null
  colorClass: string
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-ink">{label}</span>
        <span className="text-muted tabular-nums">
          <strong className="text-ink">{mastered}</strong> {totalLabel}
          {pct !== null ? ` (${pct}%)` : ''}
        </span>
      </div>
      {pct !== null && (
        <div className="h-1.5 w-full rounded-full bg-pill overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
          />
        </div>
      )}
    </div>
  )
}

export default function LeaderboardProfileModal({
  entry,
  onClose,
}: {
  entry: LeaderboardEntry
  onClose: () => void
}) {
  const [profile, setProfile] = useState<LeaderboardStudentProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    setProfile(null)

    void fetchLeaderboardProfile(entry.entryKey)
      .then((res) => {
        if (active) setProfile(res)
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memuat performa siswa.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [entry.entryKey])

  const hiraganaPct = profile
    ? Math.min(100, Math.round((profile.mastery.hiraganaMastered / TOTAL_CARDS) * 100))
    : 0
  const katakanaPct = profile
    ? Math.min(100, Math.round((profile.mastery.katakanaMastered / TOTAL_CARDS) * 100))
    : 0
  const vocabPct = profile && profile.mastery.vocabLearned > 0
    ? Math.min(100, Math.round((profile.mastery.vocabMastered / profile.mastery.vocabLearned) * 100))
    : null
  const kanjiPct = profile && profile.mastery.kanjiLearned > 0
    ? Math.min(100, Math.round((profile.mastery.kanjiMastered / profile.mastery.kanjiLearned) * 100))
    : null

  const activeDowSet = new Set(profile?.activeDaysThisWeek ?? [])

  const ringClass = getRankRingClass(entry.rank, profile?.isMe ?? entry.isMe)
  const leagueMeta = getLeagueMeta(profile?.leagueTier ?? entry.leagueTier)
  const todayCorrect = profile?.todayCorrect ?? 0
  const todayFlashcardXp = profile?.todayFlashcardXp ?? 0
  const todayBonuses = profile?.todayBonuses ?? 0

  return (
    <motion.dialog
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="modal modal-open"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 12 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="modal-box leaderboard-profile-modal bg-panel border border-line rounded-2xl w-11/12 max-w-3xl p-5 sm:p-6 space-y-4"
      >
        {/* Header Identitas */}
        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="flex items-center gap-3 min-w-0">
            <ProfileAvatar
              name={profile?.displayName ?? entry.displayName}
              avatarUrl={profile?.avatarUrl ?? entry.avatarUrl}
              rank={entry.rank}
              isMe={profile?.isMe ?? entry.isMe}
              ringClass={ringClass}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-base sm:text-lg font-extrabold text-ink m-0 truncate">
                  {profile?.displayName ?? entry.displayName}
                </h3>
                {(profile?.isMe ?? entry.isMe) && (
                  <span className="badge badge-soft badge-accent badge-xs font-bold">Kamu</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                <span className={`badge badge-soft ${leagueMeta.badgeClass} badge-xs font-bold gap-1`}>
                  <img
                    src={leagueMeta.iconUrl}
                    alt={leagueMeta.label}
                    className="w-3.5 h-3.5 object-contain shrink-0"
                  />
                  <span>{leagueMeta.label}</span>
                </span>
                <span className="text-[11px] font-semibold text-muted">
                  {formatLearningLevel(profile?.learningLevel ?? entry.learningLevel)}
                </span>
                {profile && profile.streakDays > 0 && (
                  <span className="badge badge-soft badge-warning badge-xs font-bold tabular-nums">
                    🔥 {profile.streakDays} hari
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal performa siswa"
            className="btn btn-xs btn-circle btn-ghost text-muted hover:text-ink shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="space-y-3.5" aria-busy="true" aria-label="Memuat performa belajar">
            {/* 1. Skeleton Ringkasan XP & Akurasi */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="bg-bg/70 border border-line rounded-xl p-2.5 space-y-2">
                <div className="skeleton h-2.5 w-20" />
                <div className="skeleton h-5 w-24" />
                <div className="skeleton h-2.5 w-16" />
              </div>
              <div className="bg-bg/70 border border-line rounded-xl p-2.5 space-y-2">
                <div className="skeleton h-2.5 w-16" />
                <div className="skeleton h-5 w-24" />
                <div className="skeleton h-2.5 w-14" />
              </div>
              <div className="bg-bg/70 border border-line rounded-xl p-2.5 col-span-2 sm:col-span-1 flex sm:flex-col items-center sm:items-start justify-between gap-2">
                <div className="skeleton h-2.5 w-24" />
                <div className="skeleton h-5 w-12" />
              </div>
            </div>

            {/* 2. Skeleton Konsistensi & Kalender 7 Hari */}
            <div className="bg-bg/70 border border-line rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="skeleton h-3.5 w-36" />
                <div className="skeleton h-4 w-24 rounded-full" />
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="skeleton h-10 w-full rounded-lg" />
                ))}
              </div>
              <div className="pt-1 border-t border-line/60 space-y-1.5">
                <div className="skeleton h-3 w-full" />
                <div className="skeleton h-3 w-3/4" />
              </div>
            </div>

            {/* 3. Skeleton Hafalan Kuat per Modul */}
            <div className="bg-bg/70 border border-line rounded-xl p-3 space-y-2.5">
              <div className="skeleton h-3.5 w-32" />
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="skeleton h-3 w-16" />
                    <div className="skeleton h-3 w-28" />
                  </div>
                  <div className="skeleton h-1.5 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="bg-error/10 border border-error/30 rounded-xl p-3.5 text-xs text-bad text-center">
            {error}
          </div>
        ) : profile ? (
          <div className="space-y-3.5">
            {/* 1. Ringkasan XP & Akurasi */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="bg-bg/70 border border-line rounded-xl p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  XP Minggu Ini
                </div>
                <div className="text-base sm:text-lg font-black text-accent tabular-nums leading-tight mt-0.5">
                  {profile.weeklyXp.toLocaleString('id-ID')} XP
                </div>
                <div className="text-[10px] text-muted mt-0.5 tabular-nums">
                  {profile.weeklySessions} sesi minggu ini
                </div>
              </div>

              <div className="bg-bg/70 border border-line rounded-xl p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Total XP
                </div>
                <div className="text-base sm:text-lg font-black text-ink tabular-nums leading-tight mt-0.5">
                  {profile.allTimeXp.toLocaleString('id-ID')} XP
                </div>
                <div className="text-[10px] text-muted mt-0.5 tabular-nums">
                  {profile.totalSessions} sesi
                </div>
              </div>

              <div className="bg-bg/70 border border-line rounded-xl p-2.5 col-span-2 sm:col-span-1 flex sm:block items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                    Akurasi Rata-rata
                  </div>
                  <div className="text-[10px] text-muted mt-0.5 hidden sm:block">
                    Semua sesi
                  </div>
                </div>
                <div
                  className={`text-base sm:text-lg font-black tabular-nums leading-tight sm:mt-0.5 ${
                    profile.avgAccuracyPct >= 90
                      ? 'text-good'
                      : profile.avgAccuracyPct >= 70
                        ? 'text-ink'
                        : 'text-warning'
                  }`}
                >
                  {profile.avgAccuracyPct}%
                </div>
              </div>
            </div>

            {/* 2. Konsistensi & Disiplin FSRS Tepat Waktu */}
            <div className="bg-bg/70 border border-line rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-ink">Konsistensi & Disiplin FSRS</span>
                {profile.fsrs.isOnTime ? (
                  <span className="badge badge-soft badge-success badge-xs font-bold">
                    ✓ Tepat Waktu (0 tunggakan)
                  </span>
                ) : profile.fsrs.totalDue > 0 ? (
                  <span className="badge badge-soft badge-error badge-xs font-bold tabular-nums">
                    {profile.fsrs.totalDue} kartu menunggu review
                  </span>
                ) : (
                  <span className="badge badge-soft badge-neutral badge-xs font-semibold">
                    Belum ada jadwal FSRS
                  </span>
                )}
              </div>

              {/* 7-day Mini Calendar (Sen-Min WIB) */}
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAY_LABELS.map(({ dow, short }) => {
                  const isActive = activeDowSet.has(dow)
                  const isToday = dow === profile.todayIsoDow
                  return (
                    <div
                      key={dow}
                      className={`flex flex-col items-center justify-center py-1.5 rounded-lg border text-[10px] font-bold transition-colors ${
                        isActive
                          ? 'bg-accent/15 border-accent/50 text-accent'
                          : isToday
                            ? 'bg-pill border-ink/30 text-ink'
                            : 'bg-panel border-line/60 text-muted'
                      }`}
                    >
                      <span>{short}</span>
                      <span className="text-[11px] leading-none mt-0.5" aria-hidden="true">
                        {isActive ? '✓' : '·'}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Rincian Bonus Hari Aktif, Tuntas Ulangan Terkunci & Kuota Terpisah */}
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted pt-1 border-t border-line/60 flex-wrap">
                <span>
                  Bonus hari aktif:{' '}
                  <strong className="text-ink tabular-nums">
                    +{profile.weeklyConsistencyXp} XP
                  </strong>{' '}
                  ({profile.activeDaysThisWeek.length} hari)
                </span>
                <span>
                  Bonus tuntas ulangan:{' '}
                  <strong className={profile.weeklyOnTimeBonusXp > 0 ? 'text-good tabular-nums' : 'text-muted tabular-nums'}>
                    +{profile.weeklyOnTimeBonusXp} XP
                  </strong>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-muted flex-wrap">
                <span>
                  Quiz/Kana:{' '}
                  <strong className="text-ink tabular-nums">
                    {todayCorrect}/{DAILY_FULL_XP_CORRECT} benar
                  </strong>{' '}
                  · Bonus{' '}
                  <strong className="text-ink tabular-nums">
                    {todayBonuses}/{DAILY_MAX_BONUSES}
                  </strong>
                </span>
                <span>
                  Flashcard:{' '}
                  <strong className="text-ink tabular-nums">
                    {todayFlashcardXp}/{DAILY_MAX_FLASHCARD_XP} XP
                  </strong>
                </span>
              </div>

              {todayCorrect >= DAILY_REDUCED_XP_CORRECT && (
                <div className="text-[10px] font-semibold text-warning">
                  Batas harian Quiz/Kana tercapai (progres FSRS tetap tersimpan normal!)
                </div>
              )}
            </div>

            {/* 3. Hafalan per Modul (hanya tampilkan modul yang sudah pernah dipelajari) */}
            <div className="bg-bg/70 border border-line rounded-xl p-3 space-y-2.5">
              <div className="text-xs font-bold text-ink">Hafalan Kuat per Modul</div>
              {profile.mastery.hiraganaLearned > 0 && (
                <MasteryRow
                  label="Hiragana"
                  mastered={profile.mastery.hiraganaMastered}
                  totalLabel={`/ ${TOTAL_CARDS}`}
                  pct={hiraganaPct}
                  colorClass="bg-accent"
                />
              )}
              {profile.mastery.katakanaLearned > 0 && (
                <MasteryRow
                  label="Katakana"
                  mastered={profile.mastery.katakanaMastered}
                  totalLabel={`/ ${TOTAL_CARDS}`}
                  pct={katakanaPct}
                  colorClass="bg-accent"
                />
              )}
              {profile.mastery.vocabLearned > 0 && (
                <MasteryRow
                  label="Kosakata"
                  mastered={profile.mastery.vocabMastered}
                  totalLabel={`hafal kuat · ${profile.mastery.vocabLearned} dipelajari`}
                  pct={vocabPct}
                  colorClass="bg-info"
                />
              )}
              {profile.mastery.kanjiLearned > 0 && (
                <MasteryRow
                  label="Kanji"
                  mastered={profile.mastery.kanjiMastered}
                  totalLabel={`hafal kuat · ${profile.mastery.kanjiLearned} dipelajari`}
                  pct={kanjiPct}
                  colorClass="bg-warning"
                />
              )}
              {profile.mastery.hiraganaLearned === 0 &&
                profile.mastery.katakanaLearned === 0 &&
                profile.mastery.vocabLearned === 0 &&
                profile.mastery.kanjiLearned === 0 && (
                  <p className="text-[11px] text-muted m-0">
                    Belum ada materi yang dipelajari.
                  </p>
                )}
            </div>
          </div>
        ) : null}
      </motion.div>
      <div className="modal-backdrop bg-black/45" onClick={onClose} />
    </motion.dialog>
  )
}
