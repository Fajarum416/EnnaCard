import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronDown,
  HelpCircle,
  Shield,
  Trophy,
} from 'lucide-react'
import LeaderboardProfileModal from '../components/LeaderboardProfileModal'
import { SlidingTabs } from '../components/Segmented'
import {
  AvatarDisplay,
  LeagueMedalSvg,
  ProfileBanner,
  RankCrownBadge,
} from '../components/ui/Primitives'
import { useNowTick } from '../hooks/useNowTick'
import { formatIntervalLabel } from '../lib/fsrs'
import { formatLearningLevel } from '../lib/learningPreferences'
import { LEAGUE_DISPLAY_ID } from '../lib/profileAssets'
import {
  fetchLeaderboard,
  formatScoreUnit,
  splitPodiumAndList,
  type LeaderboardData,
  type LeaderboardEntry,
  type LeaderboardLevelFilter,
  type LeaderboardModule,
  type LeaderboardPeriod,
  type LeaderboardScope,
} from '../lib/leaderboard'
import { useAuth } from '../store/useAuth'

type MainTab = 'league' | 'weekly' | 'all_time'

const MAIN_TABS: Array<{ value: MainTab; label: string }> = [
  { value: 'league', label: 'Liga' },
  { value: 'weekly', label: 'Minggu Ini' },
  { value: 'all_time', label: 'Total XP' },
]

const MODULE_TABS: Array<{ value: LeaderboardModule; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'kana', label: 'Kana' },
  { value: 'vocab', label: 'Kosakata' },
  { value: 'kanji', label: 'Kanji' },
]

const LEVEL_OPTIONS: Array<{ value: LeaderboardLevelFilter; label: string }> = [
  { value: 'all', label: 'Semua Level' },
  { value: 'beginner', label: 'Pemula' },
  { value: 'n5', label: 'JLPT N5' },
  { value: 'n4', label: 'JLPT N4' },
  { value: 'jft', label: 'JFT / Kerja' },
]

function PodiumCard({
  entry,
  period,
  showLeagueMedal,
  onSelect,
}: {
  entry: LeaderboardEntry
  period: LeaderboardPeriod
  showLeagueMedal: boolean
  onSelect: (entry: LeaderboardEntry) => void
}) {
  const isFirst = entry.rank === 1
  const isSecond = entry.rank === 2
  const unit = formatScoreUnit(period)
  const firstName = entry.displayName.trim().split(/\s+/)[0] || entry.displayName

  const auraClass = isFirst
    ? 'aura aura-rainbow w-full block'
    : isSecond
      ? 'aura aura-silver aura-sm w-full block'
      : 'aura aura-bronze aura-sm w-full block'

  const podiumGrad = isFirst
    ? 'podium-grad-gold'
    : isSecond
      ? 'podium-grad-silver'
      : 'podium-grad-bronze'

  const rankCircleClass = isFirst
    ? 'bg-amber-400 text-amber-950 border-base-100 -top-3.5 w-7 h-7 sm:w-8 sm:h-8 text-xs sm:text-sm'
    : isSecond
      ? 'bg-slate-300 text-slate-900 border-base-100 -top-3 w-6 h-6 sm:w-7 sm:h-7 text-xs sm:text-[13px]'
      : 'bg-[#cd7f32] text-white border-base-100 -top-3 w-6 h-6 sm:w-7 sm:h-7 text-xs sm:text-[13px]'

  const avatarRingClass = isFirst
    ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-base-100'
    : isSecond
      ? 'ring-2 ring-slate-400 ring-offset-2 ring-offset-base-100'
      : 'ring-2 ring-[#cd7f32] ring-offset-2 ring-offset-base-100'

  const heightClass = isFirst
    ? 'min-h-[196px] sm:min-h-[212px]'
    : isSecond
      ? 'min-h-[172px] sm:min-h-[188px]'
      : 'min-h-[154px] sm:min-h-[170px]'

  const bodyPadCls = isFirst
    ? 'pb-6 sm:pb-7'
    : isSecond
      ? 'pb-5 sm:pb-6'
      : 'pb-4 sm:pb-5'

  const scoreColor = isFirst
    ? 'text-amber-600 dark:text-amber-400'
    : isSecond
      ? 'text-slate-600 dark:text-slate-300'
      : 'text-orange-700 dark:text-orange-400'

  const fallbackBanner = isFirst
    ? 'linear-gradient(135deg, #F59E0B 0%, #D97706 60%, #92400E 100%)'
    : isSecond
      ? 'linear-gradient(135deg, #94A3B8 0%, #64748B 60%, #334155 100%)'
      : 'linear-gradient(135deg, #CD7F32 0%, #9A3412 65%, #431407 100%)'

  return (
    <motion.div
      data-tour={entry.isMe ? 'leaderboard-me-podium' : undefined}
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24, delay: isFirst ? 0.03 : 0.08 }}
      className="relative w-full"
    >
      {/* Floating Rank Circle */}
      <span
        className={`absolute left-1/2 -translate-x-1/2 z-20 rounded-full border-2 font-mono tabular-nums font-extrabold leading-none flex items-center justify-center shadow-sm pointer-events-none ${rankCircleClass}`}
      >
        {entry.rank}
      </span>

      <div className={auraClass}>
        <button
          type="button"
          onClick={() => onSelect(entry)}
          className={`card w-full ${heightClass} bg-base-100 overflow-hidden text-center cursor-pointer transition-transform hover:-translate-y-0.5 flex flex-col`}
        >
          {/* Mini Banner Strip */}
          {entry.banner ? (
            <ProfileBanner banner={entry.banner} className="h-12 sm:h-14 shrink-0" />
          ) : (
            <div
              className="relative h-12 sm:h-14 w-full shrink-0 overflow-hidden"
              style={{ backgroundImage: fallbackBanner }}
              aria-hidden="true"
            >
              <div className="absolute -right-4 -top-5 w-16 h-16 rounded-full border-[6px] border-white/20" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
            </div>
          )}

          {/* Body */}
          <div className={`flex-1 w-full px-2 sm:px-3 pt-0 flex flex-col items-center justify-between ${podiumGrad} ${bodyPadCls} relative min-w-0`}>
            <div className="flex flex-col items-center w-full min-w-0">
              <div className="relative shrink-0 z-10 -mt-5">
                {isFirst && (
                  <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10">
                    <RankCrownBadge size={11} />
                  </span>
                )}
                <AvatarDisplay
                  avatar={entry.avatarUrl}
                  name={entry.displayName}
                  size={isFirst ? 44 : 38}
                  ringClass={avatarRingClass}
                />
              </div>

              <div className="mt-2.5 w-full space-y-1 min-w-0">
                <p className="text-xs sm:text-sm font-bold text-base-content truncate m-0">
                  {firstName}
                </p>
                <div className="flex flex-col items-center gap-1">
                  <p className={`font-mono tabular-nums text-[11px] sm:text-xs font-bold m-0 leading-tight ${scoreColor}`}>
                    {entry.score.toLocaleString('id-ID')} {unit}
                  </p>
                  {showLeagueMedal && <LeagueMedalSvg tier={entry.leagueTier} size={30} />}
                </div>
              </div>
            </div>

            <div className="pt-2 w-full flex flex-col items-center gap-0.5 text-[10px] text-base-content/55 leading-tight">
              <div className="flex items-center justify-center gap-1">
                <span className="truncate">{formatLearningLevel(entry.learningLevel)}</span>
                {entry.isMe && (
                  <span className="text-primary font-semibold shrink-0">· Kamu</span>
                )}
              </div>
              <span className="font-mono tabular-nums">
                {period === 'weekly'
                  ? `${entry.sessionsCount} sesi`
                  : `${entry.masteredCount} kuat`}
              </span>
            </div>
          </div>
        </button>
      </div>
    </motion.div>
  )
}

function LeaderboardSkeleton({ showLeagueCard }: { showLeagueCard: boolean }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat papan peringkat">
      {showLeagueCard && (
        <div className="card bg-base-100 border border-base-300 p-3 flex-row items-center gap-2.5">
          <div className="skeleton w-7 h-7 rounded-full shrink-0" />
          <div className="space-y-1.5 flex-1">
            <div className="skeleton h-3.5 w-28" />
            <div className="skeleton h-2.5 w-44 max-w-full" />
          </div>
        </div>
      )}
      <div className="card bg-base-100 border border-base-300 p-3 flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="skeleton w-9 h-9 rounded-xl shrink-0" />
          <div className="space-y-1.5 flex-1">
            <div className="skeleton h-3.5 w-36 max-w-full" />
            <div className="skeleton h-2.5 w-48 max-w-full" />
          </div>
        </div>
        <div className="skeleton h-5 w-16 shrink-0" />
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3 items-end pt-3">
        <div className="skeleton h-[172px] sm:h-[188px] rounded-box" />
        <div className="skeleton h-[196px] sm:h-[212px] rounded-box" />
        <div className="skeleton h-[154px] sm:h-[170px] rounded-box" />
      </div>
      <div className="card bg-base-100 border border-base-300 divide-y divide-base-300 overflow-hidden">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="px-3 py-2.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <div className="skeleton h-3.5 w-4 shrink-0" />
              <div className="skeleton w-7 h-7 rounded-full shrink-0" />
              <div className="space-y-1 flex-1">
                <div className="skeleton h-3 w-28" />
                <div className="skeleton h-2.5 w-20" />
              </div>
            </div>
            <div className="skeleton h-3.5 w-12 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Leaderboard({ onLogin }: { onLogin?: () => void }) {
  const { user, profile, loading: authLoading } = useAuth()
  const [mainTab, setMainTab] = useState<MainTab>('league')
  const [moduleFilter, setModuleFilter] = useState<LeaderboardModule>('all')
  const [levelFilter, setLevelFilter] = useState<LeaderboardLevelFilter>('all')
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null)
  const [roomPickerOpen, setRoomPickerOpen] = useState(false)
  const [data, setData] = useState<LeaderboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedEntry, setSelectedEntry] = useState<LeaderboardEntry | null>(null)

  const scope: LeaderboardScope = mainTab === 'league' ? 'league' : 'global'
  const period: LeaderboardPeriod = mainTab === 'all_time' ? 'all_time' : 'weekly'
  const nowTick = useNowTick(period === 'weekly' && Boolean(data?.weekEndsAt), 30_000)

  const handleMainTabChange = useCallback((nextTab: MainTab) => {
    if (nextTab === 'league') {
      setSelectedRoomId(null)
    }
    setRoomPickerOpen(false)
    setMainTab(nextTab)
  }, [])

  const loadLeaderboard = useCallback(async () => {
    if (!user) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const effectiveModule: LeaderboardModule = scope === 'league' ? 'all' : moduleFilter
      const effectiveLevel: LeaderboardLevelFilter = scope === 'league' ? 'all' : levelFilter
      const effectiveRoomId = scope === 'league' ? selectedRoomId : null
      const res = await fetchLeaderboard(period, effectiveModule, 50, effectiveLevel, scope, effectiveRoomId)
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat papan peringkat.')
    } finally {
      setLoading(false)
    }
  }, [user, scope, period, moduleFilter, levelFilter, selectedRoomId])

  useEffect(() => {
    if (authLoading) return
    void loadLeaderboard()
  }, [authLoading, loadLeaderboard])

  const resetCountdown = useMemo(() => {
    if (period !== 'weekly' || !data?.weekEndsAt) return null
    const endMs = Date.parse(data.weekEndsAt)
    if (!Number.isFinite(endMs)) return null
    const diff = Math.max(0, endMs - nowTick)
    return formatIntervalLabel(diff)
  }, [period, data?.weekEndsAt, nowTick])

  // Gabungkan banner/frame/motto profil terbaru milik user agar perubahan langsung tampil
  // meski cache RPC papan peringkat belum ter-refresh.
  const syncedEntries = useMemo(() => {
    const entries = data?.entries ?? []
    if (!profile) return entries
    return entries.map((e) =>
      e.isMe
        ? {
            ...e,
            banner: profile.banner ?? e.banner ?? null,
            cardFrame: profile.cardFrame ?? e.cardFrame ?? null,
            motto: profile.motto ?? e.motto ?? null,
          }
        : e,
    )
  }, [data?.entries, profile])

  const { podium, rest } = useMemo(
    () => splitPodiumAndList(syncedEntries),
    [syncedEntries],
  )

  const leagueInfo = data?.league ?? null
  const demoteStartRank =
    scope === 'league' && leagueInfo && leagueInfo.demoteCount > 0 && leagueInfo.roomSize > 0
      ? leagueInfo.roomSize - leagueInfo.demoteCount + 1
      : null

  const unit = formatScoreUnit(period)

  if (!authLoading && !user) {
    return (
      <div className="w-full max-w-md mx-auto my-8 card bg-base-100 border border-base-300">
        <div className="card-body items-center text-center gap-3 p-6">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <Trophy className="w-6 h-6" />
          </div>
          <h1 className="text-lg sm:text-xl font-bold m-0">Gabung Liga Mingguan</h1>
          <p className="text-xs sm:text-sm text-base-content/65 m-0 leading-relaxed">
            Masuk dengan akun Google untuk bergabung di Liga Mingguan, mengumpulkan XP secara adil, dan bersaing dengan pelajar lain.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto pt-1">
            {onLogin && (
              <button type="button" onClick={onLogin} className="btn btn-primary btn-sm">
                Masuk dengan Google
              </button>
            )}
            <Link to="/" className="btn btn-outline border-base-300 btn-sm no-underline">
              Kembali ke Home
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="w-full max-w-3xl mx-auto space-y-2.5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h1 className="text-base sm:text-xl font-bold tracking-tight truncate m-0">
            Papan Peringkat
          </h1>
          {resetCountdown && (
            <span className="font-mono tabular-nums text-[10px] sm:text-xs text-base-content/60 whitespace-nowrap">
              Reset {resetCountdown}
            </span>
          )}
        </div>
        <Link
          to="/leaderboard/guide"
          className="btn btn-link btn-xs text-primary no-underline hover:underline px-1 gap-1 whitespace-nowrap shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Aturan</span>
        </Link>
      </div>

      {/* Main Tabs & Filters */}
      <SlidingTabs
        ariaLabel="Mode Papan Peringkat"
        value={mainTab}
        options={MAIN_TABS}
        onChange={handleMainTabChange}
        size="sm"
      />

      {scope === 'global' && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <SlidingTabs
            ariaLabel="Filter Modul Papan Peringkat"
            value={moduleFilter}
            options={MODULE_TABS}
            onChange={setModuleFilter}
            size="sm"
          />
          <select
            aria-label="Filter Level Belajar"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as LeaderboardLevelFilter)}
            className="select select-bordered select-sm text-xs bg-base-100 w-auto shrink-0"
          >
            {LEVEL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Contextual Banners */}
      {!loading && !error && data?.me?.isAdminViewer && (
        <div role="alert" className="alert alert-info alert-soft py-2.5 px-3 text-xs flex items-center gap-2">
          <Shield className="w-4 h-4 shrink-0" />
          <span>Mode Pantau Admin — akun Admin otomatis disembunyikan dari daftar Papan Peringkat.</span>
        </div>
      )}

      {!loading && !error && scope === 'league' && leagueInfo && !leagueInfo.isViewingOwnRoom && (
        <div role="alert" className="alert alert-warning alert-soft py-2.5 px-3 text-xs flex items-center justify-between gap-2">
          <span>Sedang mengintip ruangan lain (read-only).</span>
          {leagueInfo.myRoomId && (
            <button
              type="button"
              onClick={() => setSelectedRoomId(leagueInfo.myRoomId ?? null)}
              className="btn btn-ghost btn-xs underline shrink-0"
            >
              Kembali ke Ruanganmu
            </button>
          )}
        </div>
      )}

      {/* League Info Accordion */}
      {!loading && !error && scope === 'league' && leagueInfo && (() => {
        const canSwitchRooms =
          leagueInfo.rooms.length > 0 &&
          (Boolean(data?.me?.isAdminViewer) || leagueInfo.rooms.length > 1)
        const meta = LEAGUE_DISPLAY_ID[leagueInfo.tier]

        return (
          <section className="card bg-base-100 border border-base-300 overflow-hidden">
            {canSwitchRooms ? (
              <button
                type="button"
                onClick={() => setRoomPickerOpen((prev) => !prev)}
                aria-expanded={roomPickerOpen}
                className="w-full px-3 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-3 hover:bg-base-200/50 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <LeagueMedalSvg tier={leagueInfo.tier} size={36} />
                  <div className="min-w-0">
                    <p className={`text-xs sm:text-sm font-bold m-0 truncate ${meta.accent}`}>
                      {meta.name}
                    </p>
                    <p className="text-[11px] text-base-content/60 font-mono tabular-nums m-0 truncate">
                      Ruang #{leagueInfo.roomNumber} · {leagueInfo.roomSize}/25 siswa
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-base-content/50 shrink-0 transition-transform duration-200 ${
                    roomPickerOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            ) : (
              <div className="px-3 py-2.5 sm:px-4 sm:py-3 flex items-center gap-2.5">
                <LeagueMedalSvg tier={leagueInfo.tier} size={36} />
                <div className="min-w-0">
                  <p className={`text-xs sm:text-sm font-bold m-0 truncate ${meta.accent}`}>
                    {meta.name}
                  </p>
                  <p className="text-[11px] text-base-content/60 font-mono tabular-nums m-0 truncate">
                    Ruang #{leagueInfo.roomNumber} · {leagueInfo.roomSize}/25 siswa
                  </p>
                </div>
              </div>
            )}

            <AnimatePresence initial={false}>
              {canSwitchRooms && roomPickerOpen && (
                <motion.div
                  key="room-accordion"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden border-t border-base-300"
                >
                  <div className="p-2.5 sm:p-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-base-200/40">
                    {leagueInfo.rooms.map((room) => {
                      const rmMeta = LEAGUE_DISPLAY_ID[room.tier]
                      const isSelected = (selectedRoomId ?? leagueInfo.roomId) === room.id
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => {
                            setSelectedRoomId(room.id)
                            setRoomPickerOpen(false)
                          }}
                          className={`btn btn-sm h-auto py-2 px-2.5 justify-between font-normal ${
                            isSelected
                              ? 'btn-soft btn-primary border-primary/40'
                              : 'btn-outline border-base-300 bg-base-100'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <LeagueMedalSvg tier={room.tier} size={24} />
                            <div className="text-left min-w-0">
                              <p className="text-xs font-semibold m-0 truncate">
                                {rmMeta.short} #{room.roomNumber}
                              </p>
                              <p className="text-[10px] opacity-65 font-mono tabular-nums m-0">
                                {room.roomSize}/25 siswa
                              </p>
                            </div>
                          </div>
                          {room.isMyRoom && (
                            <span className="badge badge-soft badge-primary badge-xs font-semibold shrink-0">
                              Ruanganmu
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {leagueInfo.lastOutcome && leagueInfo.lastRank && (
              <div className="px-3 py-1.5 bg-base-200/70 border-t border-base-300 text-[10px] sm:text-[11px] text-base-content/65">
                Minggu lalu (#{leagueInfo.lastRank}):{' '}
                <strong
                  className={
                    leagueInfo.lastOutcome === 'promoted'
                      ? 'text-success'
                      : leagueInfo.lastOutcome === 'demoted'
                        ? 'text-error'
                        : 'text-base-content'
                  }
                >
                  {leagueInfo.lastOutcome === 'promoted'
                    ? 'Promosi ke liga lebih tinggi'
                    : leagueInfo.lastOutcome === 'demoted'
                      ? 'Turun liga — ayo bangkit minggu ini!'
                      : 'Bertahan di liga ini'}
                </strong>
              </div>
            )}
          </section>
        )
      })()}

      {/* My Rank Banner */}
      {!loading &&
        !error &&
        data?.me &&
        !data.me.isAdminViewer &&
        !(scope === 'league' && leagueInfo && !leagueInfo.isViewingOwnRoom) &&
        (data.me.rank !== null || data.me.score > 0) && (
          <div data-tour="leaderboard-me-summary" className="card bg-base-100 border border-primary/40">
            <div className="card-body p-2.5 sm:p-3 flex-row items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono tabular-nums text-base font-bold text-primary shrink-0">
                  {data.me.rank ? `#${data.me.rank}` : '—'}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate m-0">
                    {data.me.rank
                      ? `Peringkat #${data.me.rank} dari ${data.totalRanked}`
                      : 'Belum masuk peringkat'}
                  </p>
                  <p className="text-[11px] text-base-content/60 truncate m-0">
                    {data.me.rank === 1
                      ? 'Memimpin di peringkat teratas!'
                      : data.me.pointsToNext !== null && data.me.rank
                        ? `+${data.me.pointsToNext.toLocaleString('id-ID')} ${unit} lagi ke #${data.me.rank - 1}`
                        : 'Selesaikan 1 sesi untuk naik peringkat.'}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono tabular-nums text-sm font-bold m-0 leading-none">
                  {data.me.score.toLocaleString('id-ID')} {unit}
                </p>
                <p className="text-[10px] text-base-content/55 font-mono tabular-nums m-0 mt-0.5">
                  {period === 'weekly'
                    ? `${data.me.sessionsCount} sesi`
                    : `${data.me.masteredCount} hafal kuat`}
                </p>
              </div>
            </div>
          </div>
        )}

      {/* Main Content */}
      {loading ? (
        <LeaderboardSkeleton showLeagueCard={scope === 'league'} />
      ) : error ? (
        <div className="card bg-base-100 border border-error/35 p-5 text-center space-y-3">
          <p className="text-xs sm:text-sm text-error m-0">{error}</p>
          <button
            type="button"
            onClick={() => void loadLeaderboard()}
            className="btn btn-outline border-base-300 btn-sm self-center"
          >
            Coba Lagi
          </button>
        </div>
      ) : data && data.entries.length === 0 ? (
        <div className="card bg-base-100 border border-dashed border-base-300 p-8 text-center space-y-2.5">
          <Trophy className="w-8 h-8 text-base-content/35 mx-auto" />
          <h2 className="text-sm sm:text-base font-bold m-0">Belum Ada Peserta di Kategori Ini</h2>
          <p className="text-xs sm:text-sm text-base-content/60 max-w-md mx-auto m-0">
            Jadilah yang pertama menempati Peringkat #1 dengan menyelesaikan sesi latihan atau Quiz sekarang!
          </p>
          <div className="pt-1">
            <Link to="/" className="btn btn-primary btn-sm no-underline">
              Mulai Belajar
            </Link>
          </div>
        </div>
      ) : (
        <div data-tour="leaderboard-list-area" className="space-y-3">
          {/* Podium Top 3 */}
          {podium.length > 0 && (
            <div
              className={`grid gap-2 sm:gap-3 items-end pt-5 pb-2 px-1 ${
                podium.length === 1
                  ? 'grid-cols-1 max-w-xs mx-auto'
                  : podium.length === 2
                    ? 'grid-cols-2 max-w-md mx-auto'
                    : 'grid-cols-3'
              }`}
            >
              {podium.map((entry) => (
                <PodiumCard
                  key={entry.entryKey}
                  entry={entry}
                  period={period}
                  showLeagueMedal={scope === 'global'}
                  onSelect={setSelectedEntry}
                />
              ))}
            </div>
          )}

          {/* Daftar Peringkat #4+ */}
          {rest.length > 0 && (
            <div className="card bg-base-100 border border-base-300 divide-y divide-base-300 overflow-hidden">
              {scope === 'league' && leagueInfo && leagueInfo.promoteCount === 3 && (
                <div className="px-3 py-1 bg-success/10 text-success text-[10px] font-semibold">
                  Zona Promosi — Top 3 naik liga
                </div>
              )}
              {rest.map((entry) => {
                const showPromoteDividerAfter =
                  scope === 'league' &&
                  leagueInfo &&
                  leagueInfo.promoteCount > 3 &&
                  entry.rank === leagueInfo.promoteCount
                const showDemoteDividerBefore =
                  scope === 'league' &&
                  demoteStartRank !== null &&
                  entry.rank === demoteStartRank

                return (
                  <Fragment key={entry.entryKey}>
                    {showDemoteDividerBefore && (
                      <div className="px-3 py-1 bg-error/10 text-error text-[10px] font-semibold">
                        Zona Degradasi — Hati-hati turun liga ({leagueInfo?.demoteCount} terbawah)
                      </div>
                    )}

                    <button
                      type="button"
                      data-tour={entry.isMe ? 'leaderboard-me-row' : undefined}
                      onClick={() => setSelectedEntry(entry)}
                      className="relative w-full text-left px-3 py-2 flex items-center justify-between gap-2.5 overflow-hidden transition-colors cursor-pointer hover:bg-base-200/60"
                    >
                      {entry.banner && (
                        <div
                          className="absolute inset-y-0 right-0 w-[44%] sm:w-[38%] pointer-events-none opacity-20 dark:opacity-25"
                          style={{
                            maskImage: 'linear-gradient(to left, black 35%, transparent 100%)',
                            WebkitMaskImage: 'linear-gradient(to left, black 35%, transparent 100%)',
                          }}
                          aria-hidden="true"
                        >
                          <ProfileBanner banner={entry.banner} className="w-full h-full" />
                        </div>
                      )}

                      <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="w-5 text-center font-mono tabular-nums text-[11px] sm:text-xs font-semibold text-base-content/55 shrink-0">
                          {entry.rank}
                        </span>
                        <AvatarDisplay
                          avatar={entry.avatarUrl}
                          name={entry.displayName}
                          size={28}
                          ringClass={entry.isMe ? 'ring-2 ring-primary' : ''}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs sm:text-sm font-semibold text-base-content truncate">
                              {entry.displayName}
                            </span>
                            {entry.isMe && (
                              <span className="text-[10px] font-semibold text-primary shrink-0">
                                Kamu
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-base-content/60 truncate">
                            {scope === 'global' && (
                              <LeagueMedalSvg tier={entry.leagueTier} size={18} />
                            )}
                            <span>{formatLearningLevel(entry.learningLevel)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {period === 'weekly'
                                ? `${entry.sessionsCount} sesi`
                                : `${entry.masteredCount} kuat`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span className="relative z-10 font-mono tabular-nums text-xs sm:text-sm font-bold text-base-content shrink-0">
                        {entry.score.toLocaleString('id-ID')} {unit}
                      </span>
                    </button>

                    {showPromoteDividerAfter && (
                      <div className="px-3 py-1.5 bg-success/10 text-success text-[11px] font-semibold text-center">
                        Batas Zona Promosi — Top {leagueInfo?.promoteCount} naik liga
                      </div>
                    )}
                  </Fragment>
                )
              })}
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {selectedEntry && (
          <LeaderboardProfileModal
            entry={selectedEntry}
            onClose={() => setSelectedEntry(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
