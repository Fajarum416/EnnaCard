import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Flame, X } from 'lucide-react'
import {
  AvatarDisplay,
  LeagueMedalSvg,
  ProfileBanner,
  RankCrownBadge,
} from './ui/Primitives'
import { formatLearningLevel } from '../lib/learningPreferences'
import { LEAGUE_DISPLAY_ID } from '../lib/profileAssets'
import {
  fetchLeaderboardProfile,
  type LeaderboardEntry,
  type LeaderboardStudentProfile,
} from '../lib/leaderboard'

function getAuraWrapClass(rank: number): string {
  if (rank === 1) return 'aura aura-rainbow w-full block'
  if (rank === 2) return 'aura aura-silver aura-sm w-full block'
  if (rank === 3) return 'aura aura-bronze aura-sm w-full block'
  return ''
}

function getAvatarRingClass(rank: number): string {
  if (rank === 1) return 'ring-2 ring-amber-400 ring-offset-2 ring-offset-base-100'
  if (rank === 2) return 'ring-2 ring-slate-300 ring-offset-2 ring-offset-base-100'
  if (rank === 3) return 'ring-2 ring-amber-600/80 ring-offset-2 ring-offset-base-100'
  return 'ring-2 ring-base-100'
}

function getRankTextClass(rank: number): string {
  if (rank === 1) return 'text-amber-600 dark:text-amber-400'
  if (rank === 2) return 'text-slate-600 dark:text-slate-300'
  if (rank === 3) return 'text-orange-700 dark:text-orange-400'
  return 'text-base-content/60'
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

  const displayName = profile?.displayName ?? entry.displayName
  const avatarUrl = profile?.avatarUrl ?? entry.avatarUrl
  const banner = profile?.banner ?? entry.banner ?? null
  const motto = profile?.motto ?? entry.motto ?? null
  const teacherName = profile?.teacherName ?? null
  const level = profile?.learningLevel ?? entry.learningLevel
  const leagueTier = profile?.leagueTier ?? entry.leagueTier
  const isMe = profile?.isMe ?? entry.isMe
  const auraClass = getAuraWrapClass(entry.rank)
  const ringClass = getAvatarRingClass(entry.rank)
  const rankTextClass = getRankTextClass(entry.rank)

  const cardInner = (
    <div className="card w-full bg-base-100 max-h-[85dvh] overflow-y-auto overflow-x-hidden">
      <ProfileBanner banner={banner} className="aspect-[3/1] max-h-40 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup modal performa siswa"
          className="btn btn-circle btn-xs bg-black/45 hover:bg-black/65 border-none text-white absolute top-2.5 right-2.5 z-10"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </ProfileBanner>

      <div className="card-body px-4 sm:px-5 pb-4 sm:pb-5 pt-0 gap-3.5 relative">
        {/* Identity */}
        <div>
          <div className="flex items-end justify-between gap-2">
            <div className="relative shrink-0 -mt-8 z-10">
              {entry.rank === 1 && (
                <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10">
                  <RankCrownBadge size={13} />
                </span>
              )}
              <AvatarDisplay
                avatar={avatarUrl}
                name={displayName}
                size={62}
                ringClass={ringClass}
              />
            </div>

            <div className="flex items-center gap-1.5 pt-2 shrink-0 text-xs font-semibold text-base-content/80">
              <LeagueMedalSvg tier={leagueTier} size={26} />
              <span>{LEAGUE_DISPLAY_ID[leagueTier].short}</span>
            </div>
          </div>

          <div className="space-y-0.5 min-w-0 mt-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold leading-tight truncate m-0">
                {displayName}
              </h3>
              <span className={`font-mono tabular-nums text-xs font-bold ${rankTextClass}`}>
                #{entry.rank}
              </span>
              {isMe && (
                <span className="badge badge-soft badge-primary badge-xs font-semibold">Kamu</span>
              )}
            </div>

            {motto && (
              <p className="text-xs text-base-content/75 italic leading-snug m-0">
                “{motto}”
              </p>
            )}

            <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-base-content/65 pt-0.5">
              <span className="font-medium text-primary">{formatLearningLevel(level)}</span>
              {teacherName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[140px]">{teacherName}</span>
                </>
              )}
              {profile && profile.streakDays > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 text-warning font-semibold font-mono tabular-nums">
                    <Flame className="w-3 h-3" /> {profile.streakDays}h streak
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Memuat performa belajar">
            <div className="rounded-box bg-base-200/60 border border-base-300 p-3 space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="skeleton h-10 rounded-lg" />
                <div className="skeleton h-10 rounded-lg" />
                <div className="skeleton h-10 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="skeleton h-8 rounded-lg" />
                <div className="skeleton h-8 rounded-lg" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="skeleton h-3 w-28" />
              <div className="skeleton h-2 w-full rounded-full" />
              <div className="skeleton h-2 w-4/5 rounded-full" />
            </div>
          </div>
        ) : error ? (
          <div role="alert" className="alert alert-error alert-soft py-2.5 px-3 text-xs">
            <span>{error}</span>
          </div>
        ) : profile ? (
          <div className="space-y-3">
            {/* Ringkasan Performa 5-cell grid */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-base-content/80 m-0">
                Ringkasan Performa
              </p>
              <div className="rounded-box bg-base-200/60 border border-base-300 divide-y divide-base-300 overflow-hidden">
                <div className="grid grid-cols-3 divide-x divide-base-300">
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="text-[10px] text-base-content/60 m-0">Minggu Ini</p>
                    <p className="font-mono tabular-nums text-sm font-bold m-0 mt-0.5">
                      {profile.weeklyXp.toLocaleString('id-ID')} XP
                    </p>
                  </div>
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="text-[10px] text-base-content/60 m-0">Total XP</p>
                    <p className="font-mono tabular-nums text-sm font-bold m-0 mt-0.5">
                      {profile.allTimeXp.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="text-[10px] text-base-content/60 m-0">Akurasi</p>
                    <p
                      className={`font-mono tabular-nums text-sm font-bold m-0 mt-0.5 ${
                        profile.avgAccuracyPct >= 90
                          ? 'text-success'
                          : profile.avgAccuracyPct >= 70
                            ? 'text-base-content'
                            : 'text-warning'
                      }`}
                    >
                      {profile.avgAccuracyPct}%
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-base-300">
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="text-[10px] text-base-content/60 m-0">Total Sesi</p>
                    <p className="font-mono tabular-nums text-sm font-bold m-0 mt-0.5">
                      {profile.totalSessions}
                    </p>
                  </div>
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="text-[10px] text-base-content/60 m-0">Streak</p>
                    <p className="font-mono tabular-nums text-sm font-bold m-0 mt-0.5 inline-flex items-center justify-center gap-1 text-warning">
                      <Flame className="w-3.5 h-3.5" /> {profile.streakDays} hr
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )

  return (
    <motion.dialog
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="modal modal-open modal-middle"
      open
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="modal-box !p-0 bg-transparent shadow-none overflow-visible max-w-md w-[calc(100%-2rem)] sm:w-full mx-auto"
      >
        {auraClass ? <div className={auraClass}>{cardInner}</div> : cardInner}
      </motion.div>
      <div className="modal-backdrop bg-black/50" onClick={onClose} />
    </motion.dialog>
  )
}
