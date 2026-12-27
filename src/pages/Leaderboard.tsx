import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import LeaderboardProfileModal from '../components/LeaderboardProfileModal'
import { SlidingTabs } from '../components/Segmented'
import { useNowTick } from '../hooks/useNowTick'
import { formatIntervalLabel } from '../lib/fsrs'
import { formatLearningLevel } from '../lib/learningPreferences'
import {
  fetchLeaderboard,
  formatScoreUnit,
  getLeaderboardInitials,
  getLeagueMeta,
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

function RankAvatar({
  name,
  avatarUrl,
  sizeClass = 'w-10 h-10',
  ringClass = 'ring-line',
}: {
  name: string
  avatarUrl: string | null
  sizeClass?: string
  ringClass?: string
}) {
  const [failed, setFailed] = useState(false)
  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover ring-2 ${ringClass} shrink-0 bg-pill`}
      />
    )
  }
  return (
    <span
      className={`${sizeClass} rounded-full bg-pill ring-2 ${ringClass} text-xs sm:text-sm font-extrabold text-ink flex items-center justify-center shrink-0`}
    >
      {getLeaderboardInitials(name)}
    </span>
  )
}

function PodiumCard({
  entry,
  period,
  showLeagueEmoji,
  onSelect,
}: {
  entry: LeaderboardEntry
  period: LeaderboardPeriod
  showLeagueEmoji: boolean
  onSelect: (entry: LeaderboardEntry) => void
}) {
  const isFirst = entry.rank === 1
  const isSecond = entry.rank === 2
  const unit = formatScoreUnit(period)
  const leagueMeta = getLeagueMeta(entry.leagueTier)

  const badgeStyle = isFirst
    ? 'bg-amber-500 text-white'
    : isSecond
      ? 'bg-slate-400 text-white'
      : 'bg-amber-700 text-white'

  const ringClass = isFirst
    ? 'ring-amber-400'
    : isSecond
      ? 'ring-slate-300 dark:ring-slate-500'
      : 'ring-amber-700/70'

  const cardBg = isFirst
    ? 'bg-amber-500/10 border-amber-400/50 shadow-md sm:-mt-3'
    : entry.isMe
      ? 'bg-accent/10 border-accent/50 shadow-sm'
      : 'bg-panel border-line shadow-xs'

  return (
    <motion.button
      type="button"
      onClick={() => onSelect(entry)}
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24, delay: isFirst ? 0.04 : 0.08 }}
      className={`w-full rounded-2xl border p-2.5 sm:p-4 flex flex-col items-center text-center gap-1.5 min-w-0 cursor-pointer hover:border-accent/60 hover:-translate-y-0.5 transition-all ${cardBg}`}
    >
      <div className="relative">
        {isFirst && (
          <span
            aria-hidden="true"
            className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-base sm:text-lg leading-none select-none"
          >
            👑
          </span>
        )}
        <RankAvatar
          name={entry.displayName}
          avatarUrl={entry.avatarUrl}
          sizeClass={isFirst ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-11 h-11 sm:w-13 sm:h-13'}
          ringClass={ringClass}
        />
        <span
          className={`absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full text-[10px] font-black tabular-nums shadow-xs ${badgeStyle}`}
        >
          #{entry.rank}
        </span>
      </div>

      <div className="w-full min-w-0 pt-1">
        <div className="text-xs sm:text-sm font-bold text-ink truncate">
          {entry.displayName}
        </div>
        <div className="flex items-center justify-center gap-1 mt-0.5 flex-wrap">
          {showLeagueEmoji && (
            <img
              src={leagueMeta.iconUrl}
              alt={leagueMeta.label}
              title={leagueMeta.label}
              className="w-3.5 h-3.5 object-contain shrink-0"
            />
          )}
          <span className="text-[10px] font-semibold text-muted">
            {formatLearningLevel(entry.learningLevel)}
          </span>
          {entry.isMe && (
            <span className="badge badge-soft badge-accent badge-xs font-bold">Kamu</span>
          )}
        </div>
      </div>

      <div className="pt-1 border-t border-line/60 w-full">
        <div className={`text-sm sm:text-lg font-black tabular-nums leading-tight ${isFirst ? 'text-amber-500' : 'text-accent'}`}>
          {entry.score.toLocaleString('id-ID')}{' '}
          <span className="text-[10px] sm:text-xs font-bold opacity-85">{unit}</span>
        </div>
        <div className="text-[10px] text-muted tabular-nums">
          {period === 'weekly'
            ? `${entry.sessionsCount} sesi minggu ini`
            : `${entry.masteredCount} hafal kuat`}
        </div>
      </div>
    </motion.button>
  )
}

function LeaderboardSkeleton({ showLeagueCard }: { showLeagueCard: boolean }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Memuat papan peringkat">
      {/* Skeleton Kartu Info Liga */}
      {showLeagueCard && (
        <div className="bg-panel border border-line rounded-2xl p-3.5 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="skeleton w-10 h-10 rounded-xl shrink-0" />
              <div className="space-y-2 min-w-0 flex-1">
                <div className="skeleton h-4 w-28 sm:w-36" />
                <div className="skeleton h-3 w-44 sm:w-56 max-w-full" />
              </div>
            </div>
            <div className="skeleton w-4 h-4 rounded shrink-0" />
          </div>
        </div>
      )}

      {/* Skeleton Banner Posisi Kamu */}
      <div className="bg-panel border border-line rounded-2xl p-3 sm:p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="skeleton w-10 h-10 sm:w-11 sm:h-11 rounded-xl shrink-0" />
          <div className="space-y-2 min-w-0 flex-1">
            <div className="skeleton h-3.5 w-40 sm:w-56 max-w-full" />
            <div className="skeleton h-3 w-48 sm:w-64 max-w-full" />
          </div>
        </div>
        <div className="space-y-1.5 shrink-0 flex flex-col items-end">
          <div className="skeleton h-5 w-16 sm:w-20" />
          <div className="skeleton h-2.5 w-12" />
        </div>
      </div>

      {/* Skeleton Podium Top 3 */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3.5 items-end pt-3">
        {[1, 0, 2].map((orderIdx) => {
          const isFirst = orderIdx === 0
          return (
            <div
              key={orderIdx}
              className={`w-full rounded-2xl border border-line bg-panel p-2.5 sm:p-4 flex flex-col items-center gap-2 shadow-xs ${
                isFirst ? 'sm:-mt-3 border-amber-400/30' : ''
              }`}
            >
              <div
                className={`skeleton rounded-full shrink-0 ${
                  isFirst ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-11 h-11 sm:w-13 sm:h-13'
                }`}
              />
              <div className="w-full flex flex-col items-center gap-1.5 pt-1">
                <div className="skeleton h-3.5 w-16 sm:w-24 max-w-full" />
                <div className="skeleton h-2.5 w-12 sm:w-16" />
              </div>
              <div className="pt-2 border-t border-line/60 w-full flex flex-col items-center gap-1.5">
                <div className="skeleton h-4 sm:h-5 w-14 sm:w-20" />
                <div className="skeleton h-2.5 w-16 sm:w-24 max-w-full" />
              </div>
            </div>
          )
        })}
      </div>

      {/* Skeleton Daftar Peringkat #4 - #8 */}
      <div className="bg-panel border border-line rounded-2xl overflow-hidden shadow-xs divide-y divide-line/60">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-2.5 px-3 sm:px-4 py-2.5 sm:py-3"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <div className="skeleton h-4 w-6 rounded shrink-0" />
              <div className="skeleton w-8 h-8 sm:w-9 sm:h-9 rounded-full shrink-0" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="skeleton h-3.5 w-28 sm:w-44 max-w-full" />
                <div className="skeleton h-2.5 w-20 sm:w-28" />
              </div>
            </div>
            <div className="skeleton h-4 w-12 sm:w-16 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Leaderboard({ onLogin }: { onLogin?: () => void }) {
  const { user, loading: authLoading } = useAuth()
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

  const { podium, rest } = useMemo(
    () => splitPodiumAndList(data?.entries ?? []),
    [data?.entries],
  )

  const leagueInfo = data?.league ?? null
  const leagueMeta = leagueInfo ? getLeagueMeta(leagueInfo.tier) : null
  const demoteStartRank =
    scope === 'league' && leagueInfo && leagueInfo.demoteCount > 0 && leagueInfo.roomSize > 0
      ? leagueInfo.roomSize - leagueInfo.demoteCount + 1
      : null

  const unit = formatScoreUnit(period)

  if (!authLoading && !user) {
    return (
      <div className="w-full max-w-md mx-auto bg-panel border border-line rounded-2xl p-6 text-center my-8 space-y-4 shadow-sm">
        <div className="text-4xl" aria-hidden="true">🏆</div>
        <h1 className="text-lg sm:text-xl font-extrabold text-ink m-0">Papan Peringkat</h1>
        <p className="text-xs sm:text-sm text-muted m-0 leading-relaxed">
          Masuk dengan akun Google untuk bergabung di Liga Mingguan, mengumpulkan XP secara adil, dan bersaing dengan pelajar lain.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
          {onLogin && (
            <button
              type="button"
              onClick={onLogin}
              className="btn btn-sm sm:btn-md w-full sm:w-auto bg-accent hover:opacity-90 text-white border-0 rounded-xl font-bold px-5 cursor-pointer"
            >
              Masuk dengan Google
            </button>
          )}
          <Link
            to="/"
            className="btn btn-sm sm:btn-md w-full sm:w-auto btn-ghost border border-line text-ink rounded-xl px-4 no-underline"
          >
            Kembali ke Home
          </Link>
        </div>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="w-full space-y-4 pb-6"
    >
      {/* Header */}
      <section className="space-y-1 pb-3 border-b border-line">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <h1 className="text-lg sm:text-xl md:text-2xl font-extrabold text-ink tracking-tight m-0">
              Papan Peringkat
            </h1>
            {resetCountdown && (
              <span className="badge badge-soft badge-warning badge-xs font-semibold tabular-nums">
                Reset {resetCountdown}
              </span>
            )}
          </div>

          <Link
            to="/leaderboard/guide"
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors whitespace-nowrap shrink-0"
          >
            <span>Cara Hitung?</span>
          </Link>
        </div>

        <p className="hidden sm:block text-xs text-muted m-0">
          {mainTab === 'league'
            ? 'Liga mingguan berisi maksimal 25 siswa per ruangan dengan promosi & degradasi tiap Senin.'
            : mainTab === 'weekly'
              ? 'Peringkat global berdasarkan XP minggu ini (bisa difilter per modul & level belajar).'
              : 'Akumulasi seluruh XP sejak awal belajar. Klik nama siswa mana pun untuk melihat performanya.'}
        </p>
      </section>

      {/* 3 Tab Utama: Liga | Global | Sepanjang Masa */}
      <section className="space-y-2.5">
        <SlidingTabs
          ariaLabel="Mode Papan Peringkat"
          value={mainTab}
          options={MAIN_TABS}
          onChange={handleMainTabChange}
          className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex shrink-0 bg-pill border border-line rounded-full p-0.5"
          buttonClassName="text-xs sm:text-sm font-semibold px-3 sm:px-4 py-1.5 rounded-full text-center whitespace-nowrap"
        />

        {scope === 'global' && (
          <div className="flex items-center justify-between gap-2">
            <SlidingTabs
              ariaLabel="Filter Modul Papan Peringkat"
              value={moduleFilter}
              options={MODULE_TABS}
              onChange={setModuleFilter}
              className="grid grid-cols-4 flex-1 min-w-0 sm:flex-none sm:inline-flex bg-pill border border-line rounded-full p-0.5"
              buttonClassName="text-[11px] sm:text-xs font-semibold px-1.5 sm:px-3.5 py-1.5 rounded-full text-center truncate"
            />

            <div className="dropdown dropdown-end shrink-0">
              <div
                tabIndex={0}
                role="button"
                aria-label="Filter Level Belajar"
                className="btn btn-sm h-8 min-h-8 sm:h-9 sm:min-h-9 rounded-full bg-pill hover:bg-pill-on border border-line text-ink font-semibold px-2.5 sm:px-3.5 text-[11px] sm:text-xs gap-1.5 whitespace-nowrap"
              >
                <span className="max-w-[78px] sm:max-w-none truncate">
                  {LEVEL_OPTIONS.find((o) => o.value === levelFilter)?.label ?? 'Semua Level'}
                </span>
                <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-70 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </div>
              <ul
                tabIndex={-1}
                className="dropdown-content menu bg-base-100 rounded-box z-20 mt-1 w-48 p-2 shadow-sm border border-base-300"
              >
                {LEVEL_OPTIONS.map((opt) => (
                  <li key={opt.value}>
                    <button
                      type="button"
                      onClick={() => {
                        setLevelFilter(opt.value)
                        ;(document.activeElement as HTMLElement | null)?.blur()
                      }}
                      className={levelFilter === opt.value ? 'active font-bold text-accent' : ''}
                    >
                      {opt.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      {/* Kartu Info Liga (Accordion — klik untuk membuka daftar ruangan ke bawah) */}
      {!loading && !error && scope === 'league' && leagueInfo && leagueMeta && (() => {
        const canSwitchRooms =
          leagueInfo.rooms.length > 0 &&
          (Boolean(data?.me?.isAdminViewer) || leagueInfo.rooms.length > 1)
        const headerInner = (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={leagueMeta.iconUrl}
                alt={leagueMeta.label}
                className="w-11 h-11 sm:w-12 sm:h-12 object-contain shrink-0"
              />
              <div className="min-w-0 text-left">
                <div className={`text-sm sm:text-base font-extrabold leading-tight truncate ${leagueMeta.accentClass}`}>
                  {leagueMeta.label}
                </div>
                <div className="text-[11px] sm:text-xs text-muted tabular-nums truncate">
                  Ruang #{leagueInfo.roomNumber} · {leagueInfo.roomSize}/25 siswa minggu ini
                </div>
              </div>
            </div>

            {canSwitchRooms && (
              <svg
                className={`w-4 h-4 text-ink shrink-0 transition-transform duration-200 ${
                  roomPickerOpen ? 'rotate-180' : ''
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            )}
          </div>
        )

        return (
          <section className="bg-panel border border-line rounded-2xl shadow-xs overflow-hidden">
            {canSwitchRooms ? (
              <button
                type="button"
                onClick={() => setRoomPickerOpen((prev) => !prev)}
                aria-expanded={roomPickerOpen}
                aria-label="Lihat daftar ruangan liga lain"
                className="w-full text-left p-3.5 sm:p-4 hover:bg-pill/40 transition-colors cursor-pointer"
              >
                {headerInner}
              </button>
            ) : (
              <div className="p-3.5 sm:p-4">{headerInner}</div>
            )}

            <AnimatePresence initial={false}>
              {canSwitchRooms && roomPickerOpen && (
                <motion.div
                  key="room-accordion"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden border-t border-line/60"
                >
                  <div className="p-3 sm:p-3.5 space-y-1.5 bg-bg/40">
                    <div className="space-y-1.5">
                      {leagueInfo.rooms.map((room) => {
                        const rmMeta = getLeagueMeta(room.tier)
                        const isSelected = (selectedRoomId ?? leagueInfo.roomId) === room.id
                        return (
                          <button
                            key={room.id}
                            type="button"
                            onClick={() => {
                              setSelectedRoomId(room.id)
                              setRoomPickerOpen(false)
                            }}
                            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-accent/10 border-accent/50'
                                : 'bg-panel hover:bg-pill/70 border-line'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={rmMeta.iconUrl}
                                alt={rmMeta.label}
                                className="w-7 h-7 object-contain shrink-0"
                              />
                              <div className="min-w-0">
                                <div className={`text-xs sm:text-sm font-bold leading-tight truncate ${rmMeta.accentClass}`}>
                                  {rmMeta.label} — Ruang #{room.roomNumber}
                                </div>
                                <div className="text-[10px] sm:text-[11px] text-muted tabular-nums">
                                  {room.roomSize}/25 siswa minggu ini
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {room.isMyRoom && (
                                <span className="badge badge-soft badge-accent badge-xs font-bold">
                                  Ruanganmu
                                </span>
                              )}
                              {isSelected && (
                                <span className="text-accent text-xs font-black" aria-hidden="true">
                                  ✓
                                </span>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {leagueInfo.lastOutcome && leagueInfo.lastRank && (
              <div className="px-3.5 sm:px-4 pb-3.5 pt-2 border-t border-line/60">
                <div className="text-[11px] sm:text-xs px-3 py-1.5 rounded-xl bg-bg/70 border border-line text-muted">
                  Hasil minggu lalu (Peringkat #{leagueInfo.lastRank}):{' '}
                  <strong
                    className={
                      leagueInfo.lastOutcome === 'promoted'
                        ? 'text-good'
                        : leagueInfo.lastOutcome === 'demoted'
                          ? 'text-bad'
                          : 'text-ink'
                    }
                  >
                    {leagueInfo.lastOutcome === 'promoted'
                      ? 'Promosi ke Liga lebih tinggi 🎉'
                      : leagueInfo.lastOutcome === 'demoted'
                        ? 'Turun Liga — ayo bangkit minggu ini!'
                        : 'Bertahan di Liga ini'}
                  </strong>
                </div>
              </div>
            )}
          </section>
        )
      })()}

      {/* Banner Posisi Kamu / Mengintip Ruangan / Mode Pantau Admin */}
      {!loading && !error && data?.me && (
        data.me.isAdminViewer ? (
          <div className="bg-warning/10 border border-warning/30 rounded-2xl px-3.5 py-2.5 text-xs text-ink flex items-center gap-2">
            <span aria-hidden="true">🛡️</span>
            <span>
              <strong>Mode Pantau Admin:</strong> Akun Admin otomatis disembunyikan dari daftar peringkat agar kompetisi khusus untuk siswa.
            </span>
          </div>
        ) : scope === 'league' && leagueInfo && !leagueInfo.isViewingOwnRoom ? (
          <div className="bg-info/10 border border-info/30 rounded-2xl px-3.5 py-2.5 text-xs text-ink flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span aria-hidden="true">👀</span>
              <span>
                <strong>Sedang mengintip ruangan lain</strong> (tidak memengaruhi nilai atau peringkatmu).
              </span>
            </div>
            {leagueInfo.myRoomId && (
              <button
                type="button"
                onClick={() => setSelectedRoomId(leagueInfo.myRoomId ?? null)}
                className="btn btn-xs rounded-full bg-accent hover:opacity-90 text-white border-0 font-bold px-3 cursor-pointer"
              >
                Kembali ke Ruanganmu
              </button>
            )}
          </div>
        ) : !data.me.rank && data.me.score === 0 ? null : (
          <div className="bg-panel border-2 border-accent/35 rounded-2xl p-3 sm:p-4 shadow-xs flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <div className="text-accent font-black text-xl sm:text-2xl tabular-nums shrink-0 min-w-[2.25rem] text-center">
                {data.me.rank ? `#${data.me.rank}` : '—'}
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-ink truncate">
                  {data.me.rank
                    ? `Posisimu: Peringkat #${data.me.rank} dari ${data.totalRanked} pelajar`
                    : period === 'weekly'
                      ? 'Kamu belum punya XP di kategori ini minggu ini'
                      : 'Kamu belum punya XP di kategori ini'}
                </div>
                <div className="text-[11px] sm:text-xs text-muted leading-snug">
                  {data.me.rank === 1
                    ? 'Luar biasa! Kamu berada di puncak klasemen 🎉'
                    : data.me.pointsToNext !== null && data.me.rank
                      ? `Butuh +${data.me.pointsToNext.toLocaleString('id-ID')} ${unit} lagi untuk naik ke #${data.me.rank - 1}.`
                      : 'Selesaikan 1 sesi latihan atau Quiz untuk mulai naik peringkat.'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right">
                <div className="text-sm sm:text-lg font-black text-accent tabular-nums leading-none whitespace-nowrap">
                  {data.me.score.toLocaleString('id-ID')} {unit}
                </div>
                <div className="text-[10px] text-muted mt-0.5 tabular-nums whitespace-nowrap">
                  {period === 'weekly'
                    ? `${data.me.sessionsCount} sesi`
                    : `${data.me.masteredCount} hafal kuat`}
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {/* Konten Utama */}
      {loading ? (
        <LeaderboardSkeleton showLeagueCard={scope === 'league'} />
      ) : error ? (
        <div className="bg-panel border border-error/35 rounded-2xl p-5 text-center space-y-3">
          <p className="text-xs sm:text-sm text-bad m-0">{error}</p>
          <button
            type="button"
            onClick={() => void loadLeaderboard()}
            className="btn btn-xs sm:btn-sm rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-semibold cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      ) : data && data.entries.length === 0 ? (
        <div className="bg-panel border border-dashed border-line rounded-2xl p-8 text-center space-y-2.5">
          <div className="text-3xl" aria-hidden="true">🏆</div>
          <h2 className="text-sm sm:text-base font-bold text-ink m-0">Belum Ada Peserta di Kategori Ini</h2>
          <p className="text-xs sm:text-sm text-muted max-w-md mx-auto m-0">
            Jadilah yang pertama menempati Peringkat #1 dengan menyelesaikan sesi latihan atau Quiz sekarang!
          </p>
          <div className="pt-1">
            <Link
              to="/"
              className="btn btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-xl font-bold px-5 no-underline"
            >
              Mulai Belajar →
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Podium Top 3 */}
          {podium.length > 0 && (
            <div
              className={`grid gap-2 sm:gap-3.5 items-end pt-3 ${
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
                  showLeagueEmoji={scope === 'global'}
                  onSelect={setSelectedEntry}
                />
              ))}
            </div>
          )}

          {/* Divider Zona Promosi jika batas promosi jatuh tepat di #3 */}
          {scope === 'league' && leagueInfo && leagueInfo.promoteCount === 3 && rest.length > 0 && (
            <div className="flex items-center gap-2 text-[11px] font-bold text-good px-2">
              <span className="h-px flex-1 bg-good/30" />
              <span>▲ Zona Promosi — Top 3 naik Liga</span>
              <span className="h-px flex-1 bg-good/30" />
            </div>
          )}

          {/* Daftar Peringkat #4 - #50 */}
          {rest.length > 0 && (
            <div className="bg-panel border border-line rounded-2xl overflow-hidden shadow-xs divide-y divide-line/60">
              {rest.map((entry) => {
                const entryLeague = getLeagueMeta(entry.leagueTier)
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
                      <div className="px-3 sm:px-4 py-1.5 bg-error/10 text-bad text-[11px] font-bold flex items-center justify-center gap-1.5">
                        <span>▼ Zona Degradasi — {leagueInfo?.demoteCount} terbawah turun Liga</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className={`w-full text-left flex items-center justify-between gap-2.5 px-3 sm:px-4 py-2.5 sm:py-3 transition-colors cursor-pointer ${
                        entry.isMe ? 'bg-accent/10 hover:bg-accent/15' : 'hover:bg-pill/50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <span className="w-7 text-center text-xs sm:text-sm font-extrabold text-muted tabular-nums shrink-0">
                          #{entry.rank}
                        </span>
                        <RankAvatar
                          name={entry.displayName}
                          avatarUrl={entry.avatarUrl}
                          sizeClass="w-8 h-8 sm:w-9 sm:h-9"
                          ringClass={entry.isMe ? 'ring-accent' : 'ring-line'}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs sm:text-sm font-bold text-ink truncate">
                              {entry.displayName}
                            </span>
                            {entry.isMe && (
                              <span className="badge badge-soft badge-accent badge-xs font-bold shrink-0">
                                Kamu
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-muted truncate flex items-center gap-1">
                            {scope === 'global' && (
                              <img
                                src={entryLeague.iconUrl}
                                alt={entryLeague.label}
                                title={entryLeague.label}
                                className="w-3.5 h-3.5 object-contain shrink-0"
                              />
                            )}
                            <span className="truncate">
                              {formatLearningLevel(entry.learningLevel)} ·{' '}
                              {period === 'weekly'
                                ? `${entry.sessionsCount} sesi`
                                : `${entry.masteredCount} hafal kuat`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs sm:text-sm font-black text-ink tabular-nums">
                          {entry.score.toLocaleString('id-ID')}
                        </span>{' '}
                        <span className="text-[10px] sm:text-xs font-semibold text-muted">{unit}</span>
                      </div>
                    </button>

                    {showPromoteDividerAfter && (
                      <div className="px-3 sm:px-4 py-1.5 bg-success/10 text-good text-[11px] font-bold flex items-center justify-center gap-1.5">
                        <span>
                          ▲ Batas Zona Promosi — Top {leagueInfo.promoteCount} naik Liga (min. {leagueInfo.minPromoteXp} XP)
                        </span>
                      </div>
                    )}
                  </Fragment>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Performa Siswa */}
      <AnimatePresence>
        {selectedEntry && (
          <LeaderboardProfileModal
            key={selectedEntry.entryKey}
            entry={selectedEntry}
            onClose={() => setSelectedEntry(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
