import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { DailyXpQuotaBars } from '../components/DailyXpQuotaCard'
import { SlidingTabs } from '../components/Segmented'
import {
  AvatarDisplay,
  LeagueMedalSvg,
  ProfileBanner,
  RankCrownBadge,
  getCardFrameClasses,
} from '../components/ui/Primitives'
import { COL_IDS, TABLE, YOON_IDS, YOON_TABLE, type Script } from '../data/kana'
import { type KanjiLevel } from '../data/kanji'
import { fetchUserDetail } from '../lib/admin'
import { computeDueSummary } from '../lib/fsrsReminder'
import {
  computeSessionXp,
  fetchLeaderboard,
  fetchMyDailyXpStatus,
  type LeagueTier,
} from '../lib/leaderboard'
import {
  ALL_LEARNING_MODULES,
  formatLearningLevel,
  getDefaultKanjiLevel,
  getDefaultVocabLevel,
  isModuleEnabled,
} from '../lib/learningPreferences'
import {
  TOTAL_CARDS,
  masteryLevel,
  percent,
  streak,
  type Level,
  type ProgressRow,
} from '../lib/mastery'
import { fetchUserSessionDates } from '../lib/portalStats'
import { getMasteryLabel } from '../lib/srs'
import { syncNow } from '../lib/sync'
import { resolveAvatarUrl, resolveDisplayName, useAuth } from '../store/useAuth'
import { useContentStore } from '../store/useContentStore'
import { useKanjiStore } from '../store/useKanjiStore'
import { useSelection } from '../store/useSelection'
import { useVocabStore } from '../store/useVocabStore'

const WEEKDAY_LABELS = [
  { dow: 1, short: 'Sen' },
  { dow: 2, short: 'Sel' },
  { dow: 3, short: 'Rab' },
  { dow: 4, short: 'Kam' },
  { dow: 5, short: 'Jum' },
  { dow: 6, short: 'Sab' },
  { dow: 7, short: 'Min' },
]

function getWibIsoDowAndWeekStart(now = new Date()): { todayDow: number; weekStartMs: number } {
  const wibStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
  const [y, m, d] = wibStr.split('-').map(Number)
  const utcDate = new Date(Date.UTC(y, m - 1, d))
  const jsDay = utcDate.getUTCDay()
  const todayDow = jsDay === 0 ? 7 : jsDay
  const weekStartMs = Date.UTC(y, m - 1, d - (todayDow - 1))
  return { todayDow, weekStartMs }
}

function formatRelativeTime(ts: number): string {
  const diffMs = Math.max(0, Date.now() - ts)
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Baru saja'
  if (mins < 60) return `${mins}m lalu`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}j lalu`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}h lalu`
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
}

const LEVEL_STYLES: Record<Level, { boxClass: string; textClass: string; label: string }> = {
  none: {
    boxClass: 'bg-base-200 border-base-300',
    textClass: 'text-base-content/50',
    label: 'Belum',
  },
  weak: {
    boxClass: 'bg-error/15 border-error/40',
    textClass: 'text-error',
    label: 'Lemah',
  },
  learning: {
    boxClass: 'bg-warning/15 border-warning/40',
    textClass: 'text-warning',
    label: 'Belajar',
  },
  almost: {
    boxClass: 'bg-primary/15 border-primary/40',
    textClass: 'text-primary',
    label: 'Hampir',
  },
  mastered: {
    boxClass: 'bg-success/15 border-success/40',
    textClass: 'text-success',
    label: 'Kuat',
  },
}

interface RecentSessionItem {
  id: string
  module: 'Kana' | 'Kosakata' | 'Kanji'
  title: string
  startedAt: number
  correct: number
  total: number
  accuracyPct: number
  xp: number
}

export default function UserDashboard() {
  const { user, role, profile, loading: authLoading } = useAuth()
  const localStats = useSelection((s) => s.stats)
  const vocabStats = useVocabStore((s) => s.stats)
  const getChapterStats = useVocabStore((s) => s.getChapterStats)
  const kanjiStats = useKanjiStore((s) => s.stats)
  const getKanjiChapterStats = useKanjiStore((s) => s.getChapterStats)
  const vocabChapters = useContentStore((s) => s.vocabChapters)
  const kanjiChapters = useContentStore((s) => s.kanjiChapters)

  const enabledModules =
    user && role !== 'admin' && profile ? profile.enabledModules : ALL_LEARNING_MODULES
  const showHiragana = isModuleEnabled(enabledModules, 'hiragana')
  const showKatakana = isModuleEnabled(enabledModules, 'katakana')
  const showKanaTab = showHiragana || showKatakana
  const showVocabTab = isModuleEnabled(enabledModules, 'vocab')
  const showKanjiTab = isModuleEnabled(enabledModules, 'kanji')

  const [progress, setProgress] = useState<Map<string, ProgressRow>>(new Map())
  const [recentSessions, setRecentSessions] = useState<RecentSessionItem[]>([])
  const [visibleSessionsCount, setVisibleSessionsCount] = useState(5)
  const [loadingMoreSessions, setLoadingMoreSessions] = useState(false)
  const loadMoreTimerRef = useRef<number | null>(null)
  const [avgAccuracyPct, setAvgAccuracyPct] = useState(0)
  const [xpTotals, setXpTotals] = useState<{ weekly: number; total: number }>({ weekly: 0, total: 0 })
  const [leagueState, setLeagueState] = useState<{ tier: LeagueTier; rank: number | null } | null>(null)
  const [streakDays, setStreakDays] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [kanaGroup, setKanaGroup] = useState<'single' | 'yoon'>('single')
  const [activeDaysThisWeek, setActiveDaysThisWeek] = useState<number[]>([])
  const [dailyXp, setDailyXp] = useState<{
    todayCorrect: number
    todayFlashcardXp: number
    todayBonuses: number
  } | null>(null)

  const [mainTab, setMainTab] = useState<'kana' | 'vocab' | 'kanji'>(() =>
    showKanaTab ? 'kana' : showVocabTab ? 'vocab' : 'kanji',
  )
  const [activeTab, setActiveTab] = useState<Script>(() =>
    showHiragana || !showKatakana ? 'hiragana' : 'katakana',
  )
  const [vocabLevel, setVocabLevel] = useState<'n5' | 'n4'>(() =>
    getDefaultVocabLevel(profile?.learningLevel ?? 'beginner'),
  )
  const [kanjiLevel, setKanjiLevel] = useState<KanjiLevel>(() =>
    getDefaultKanjiLevel(profile?.learningLevel ?? 'beginner'),
  )
  const appliedProfileLevelRef = useRef<string | null>(null)

  useEffect(() => {
    if (mainTab === 'kana' && !showKanaTab) {
      setMainTab(showVocabTab ? 'vocab' : 'kanji')
    } else if (mainTab === 'vocab' && !showVocabTab) {
      setMainTab(showKanaTab ? 'kana' : 'kanji')
    } else if (mainTab === 'kanji' && !showKanjiTab) {
      setMainTab(showKanaTab ? 'kana' : 'vocab')
    }
  }, [mainTab, showKanaTab, showVocabTab, showKanjiTab])

  useEffect(() => {
    if (!showHiragana && showKatakana && activeTab === 'hiragana') {
      setActiveTab('katakana')
    } else if (showHiragana && !showKatakana && activeTab === 'katakana') {
      setActiveTab('hiragana')
    }
  }, [showHiragana, showKatakana, activeTab])

  useEffect(() => {
    if (profile?.learningLevel && appliedProfileLevelRef.current !== profile.learningLevel) {
      appliedProfileLevelRef.current = profile.learningLevel
      setVocabLevel(getDefaultVocabLevel(profile.learningLevel))
      setKanjiLevel(getDefaultKanjiLevel(profile.learningLevel))
    }
  }, [profile?.learningLevel])

  useEffect(() => {
    if (!user) return
    let active = true

    const loadAll = async () => {
      setLoading(true)
      setError(null)
      try {
        await syncNow()
        const [detail, dates, xpStatus, weeklyLb, allTimeLb, leagueLb] = await Promise.all([
          fetchUserDetail(user.id),
          fetchUserSessionDates(user.id).catch(() => [] as string[]),
          fetchMyDailyXpStatus().catch(() => ({
            todayCorrect: 0,
            todayFlashcardXp: 0,
            todayBonuses: 0,
            bonusChaptersToday: [] as string[],
          })),
          fetchLeaderboard('weekly', 'all', 1, 'all', 'global').catch(() => null),
          fetchLeaderboard('all_time', 'all', 1, 'all', 'global').catch(() => null),
          fetchLeaderboard('weekly', 'all', 1, 'all', 'league').catch(() => null),
        ])

        if (!active) return

        const merged = new Map<string, ProgressRow>(detail.progress)
        for (const [k, v] of Object.entries(useSelection.getState().stats)) {
          if (!merged.has(k) && v && v.ok + v.no > 0) {
            merged.set(k, { ok: v.ok, no: v.no, box: v.box ?? 1 })
          }
        }
        setProgress(merged)

        // Build recent sessions & overall accuracy from all 3 session tables
        const vocabTitleMap = new Map(
          useContentStore
            .getState()
            .vocabChapters.map((c) => [`${c.level}:${c.chapter}`, c.title]),
        )
        const kanjiTitleMap = new Map(
          useContentStore
            .getState()
            .kanjiChapters.map((c) => [`${c.level}:${c.chapter}`, c.title]),
        )

        const combined: RecentSessionItem[] = []
        let totalCardsAllSessions = 0
        let totalCorrectAllSessions = 0

        for (const s of detail.sessions ?? []) {
          const total = Math.max(0, s.total_cards ?? 0)
          const correct = Math.min(total, Math.max(0, s.correct_cards ?? 0))
          totalCardsAllSessions += total
          totalCorrectAllSessions += correct
          combined.push({
            id: `kana-${s.id}`,
            module: 'Kana',
            title: `${s.script === 'katakana' ? 'Katakana' : 'Hiragana'} · ${s.mode === 'word' ? 'Kata' : 'Huruf'}`,
            startedAt: Date.parse(s.started_at) || 0,
            correct,
            total,
            accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
            xp: computeSessionXp('kana', total, correct),
          })
        }

        for (const s of detail.vocabSessions ?? []) {
          const total = Math.max(0, s.total_cards ?? 0)
          const correct = Math.min(total, Math.max(0, s.correct_cards ?? 0))
          totalCardsAllSessions += total
          totalCorrectAllSessions += correct
          const lv = String(s.level ?? 'n5').toLowerCase()
          const chTitle = vocabTitleMap.get(`${lv}:${s.chapter}`)
          const isFc = s.details?.mode === 'flashcard'
          combined.push({
            id: `vocab-${s.id}`,
            module: 'Kosakata',
            title: `${isFc ? 'Flashcard' : 'Quiz'} ${lv.toUpperCase()} · Bab ${s.chapter}${chTitle ? ` ${chTitle}` : ''}`,
            startedAt: Date.parse(s.started_at) || 0,
            correct,
            total,
            accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
            xp: computeSessionXp('vocab', total, correct, { isFlashcard: isFc }),
          })
        }

        for (const s of detail.kanjiSessions ?? []) {
          const total = Math.max(0, s.total_cards ?? 0)
          const correct = Math.min(total, Math.max(0, s.correct_cards ?? 0))
          totalCardsAllSessions += total
          totalCorrectAllSessions += correct
          const lv = String(s.level ?? 'n5').toLowerCase()
          const chTitle = kanjiTitleMap.get(`${lv}:${s.chapter}`)
          const isFc = s.details?.mode === 'flashcard'
          combined.push({
            id: `kanji-${s.id}`,
            module: 'Kanji',
            title: `${isFc ? 'Flashcard' : 'Quiz'} ${lv.toUpperCase()} · Bab ${s.chapter}${chTitle ? ` ${chTitle}` : ''}`,
            startedAt: Date.parse(s.started_at) || 0,
            correct,
            total,
            accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
            xp: computeSessionXp('kanji', total, correct, { isFlashcard: isFc }),
          })
        }

        combined.sort((a, b) => b.startedAt - a.startedAt)
        setRecentSessions(combined)
        setVisibleSessionsCount(5)
        setLoadingMoreSessions(false)
        setAvgAccuracyPct(
          totalCardsAllSessions > 0
            ? Math.round((totalCorrectAllSessions / totalCardsAllSessions) * 100)
            : 0,
        )

        setXpTotals({
          weekly: weeklyLb?.me?.score ?? 0,
          total: allTimeLb?.me?.score ?? 0,
        })
        setLeagueState(
          leagueLb?.league
            ? {
                tier: leagueLb.league.tier,
                rank:
                  leagueLb.me && !leagueLb.me.isAdminViewer
                    ? leagueLb.me.rank
                    : null,
              }
            : null,
        )

        // Active days this week (WIB) & Streak
        const { weekStartMs } = getWibIsoDowAndWeekStart()
        const dowSet = new Set<number>()
        for (const raw of dates) {
          const ms = Date.parse(raw.length === 10 ? `${raw}T00:00:00Z` : raw)
          if (!Number.isFinite(ms)) continue
          const diffDays = Math.floor((ms - weekStartMs) / 86_400_000)
          if (diffDays >= 0 && diffDays < 7) dowSet.add(diffDays + 1)
        }
        setActiveDaysThisWeek(Array.from(dowSet).sort((a, b) => a - b))
        setStreakDays(dates.length > 0 ? streak(dates) : 0)
        setDailyXp(xpStatus)
      } catch (err: any) {
        if (!active) return
        const fallback = new Map<string, ProgressRow>()
        for (const [k, v] of Object.entries(useSelection.getState().stats)) {
          if (v && v.ok + v.no > 0) {
            fallback.set(k, { ok: v.ok, no: v.no, box: v.box ?? 1 })
          }
        }
        setProgress(fallback)
        setError(err?.message ?? null)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadAll()
    return () => {
      active = false
      if (loadMoreTimerRef.current !== null) {
        window.clearTimeout(loadMoreTimerRef.current)
      }
    }
  }, [user?.id])

  const handleLoadMoreSessions = () => {
    if (loadingMoreSessions || visibleSessionsCount >= recentSessions.length) return
    setLoadingMoreSessions(true)
    if (loadMoreTimerRef.current !== null) {
      window.clearTimeout(loadMoreTimerRef.current)
    }
    loadMoreTimerRef.current = window.setTimeout(() => {
      setVisibleSessionsCount((prev) => Math.min(prev + 5, recentSessions.length))
      setLoadingMoreSessions(false)
    }, 300)
  }

  const dueSummary = useMemo(
    () =>
      computeDueSummary({
        kanaStats: localStats,
        vocabStats,
        kanjiStats,
        vocabChapters,
        kanjiChapters,
        enabledModules,
      }),
    [localStats, vocabStats, kanjiStats, vocabChapters, kanjiChapters, enabledModules],
  )

  if (authLoading) {
    return (
      <div className="min-h-[300px] flex items-center justify-center">
        <span className="loading loading-spinner loading-md text-primary" />
      </div>
    )
  }

  if (!user) return <Navigate to="/" replace />

  const displayName = resolveDisplayName(user, profile, user.email || 'Pelajar')
  const avatarUrl = resolveAvatarUrl(user, profile, 'User')

  let hiraMastered = 0
  let kataMastered = 0
  for (const [k, v] of progress.entries()) {
    if (masteryLevel(v) === 'mastered') {
      if (k.startsWith('hiragana:')) hiraMastered++
      else if (k.startsWith('katakana:')) kataMastered++
    }
  }
  const hiraPct = percent(hiraMastered, TOTAL_CARDS)
  const kataPct = percent(kataMastered, TOTAL_CARDS)

  const allVocab = vocabChapters.flatMap((c) => c.words)
  const vocabMastered = allVocab.filter((w) => (vocabStats[w.id]?.box ?? 0) >= 4).length
  const vocabPct = allVocab.length > 0 ? Math.round((vocabMastered / allVocab.length) * 100) : 0

  const allKanji = kanjiChapters.flatMap((c) => c.items)
  const kanjiMastered = allKanji.filter((k) => (kanjiStats[k.id]?.box ?? 0) >= 4).length
  const kanjiPct = allKanji.length > 0 ? Math.round((kanjiMastered / allKanji.length) * 100) : 0

  const totalStrongAll =
    (showHiragana ? hiraMastered : 0) +
    (showKatakana ? kataMastered : 0) +
    (showVocabTab ? vocabMastered : 0) +
    (showKanjiTab ? kanjiMastered : 0)
  const totalCardsAll =
    (showHiragana ? TOTAL_CARDS : 0) +
    (showKatakana ? TOTAL_CARDS : 0) +
    (showVocabTab ? allVocab.length : 0) +
    (showKanjiTab ? allKanji.length : 0)
  const overallMasteryPct =
    totalCardsAll > 0 ? Math.round((totalStrongAll / totalCardsAll) * 100) : 0

  const hasAnyFsrs =
    Object.keys(localStats).length > 0 ||
    Object.keys(vocabStats).length > 0 ||
    Object.keys(kanjiStats).length > 0

  const { todayDow } = getWibIsoDowAndWeekStart()
  const activeDowSet = new Set(activeDaysThisWeek)

  const weakWords = allVocab
    .map((w) => {
      const ch = vocabChapters.find((c) => c.words.some((word) => word.id === w.id))
      return {
        ...w,
        level: (ch?.level ?? 'n5').toUpperCase(),
        chapter: ch?.chapter ?? 1,
        levelKey: (ch?.level ?? 'n5').toLowerCase(),
        wrong: vocabStats[w.id]?.no ?? 0,
      }
    })
    .filter((w) => w.wrong > 0 && (vocabStats[w.id]?.box ?? 1) < 4)
    .sort((a, b) => b.wrong - a.wrong)
    .slice(0, 12)

  const weakKanji = allKanji
    .map((k) => {
      const ch = kanjiChapters.find((c) => c.items.some((item) => item.id === k.id))
      return {
        ...k,
        level: (ch?.level ?? 'n5').toUpperCase(),
        chapter: ch?.chapter ?? 1,
        levelKey: (ch?.level ?? 'n5').toLowerCase(),
        wrong: kanjiStats[k.id]?.no ?? 0,
      }
    })
    .filter((k) => k.wrong > 0 && (kanjiStats[k.id]?.box ?? 1) < 4)
    .sort((a, b) => b.wrong - a.wrong)
    .slice(0, 12)

  const moduleProgressRows = [
    showHiragana && { key: 'hira', label: 'Hiragana', strong: hiraMastered, total: TOTAL_CARDS, pct: hiraPct },
    showKatakana && { key: 'kata', label: 'Katakana', strong: kataMastered, total: TOTAL_CARDS, pct: kataPct },
    showVocabTab && { key: 'vocab', label: 'Kosakata', strong: vocabMastered, total: allVocab.length, pct: vocabPct },
    showKanjiTab && { key: 'kanji', label: 'Kanji', strong: kanjiMastered, total: allKanji.length, pct: kanjiPct },
  ].filter(Boolean) as Array<{ key: string; label: string; strong: number; total: number; pct: number }>

  const mainTabOptions: Array<{ value: 'kana' | 'vocab' | 'kanji'; label: string }> = []
  if (showKanaTab) mainTabOptions.push({ value: 'kana', label: 'Kana' })
  if (showVocabTab) mainTabOptions.push({ value: 'vocab', label: 'Kosakata' })
  if (showKanjiTab) mainTabOptions.push({ value: 'kanji', label: 'Kanji' })

  const kanaScriptOptions: Array<{ value: Script; label: string }> = []
  if (showHiragana) kanaScriptOptions.push({ value: 'hiragana', label: 'Hiragana' })
  if (showKatakana) kanaScriptOptions.push({ value: 'katakana', label: 'Katakana' })

  const activeVocabChapters = vocabChapters.filter((c) => c.level === vocabLevel)
  const activeKanjiChapters = kanjiChapters.filter((c) => c.level === kanjiLevel)

  const currentBanner = profile?.banner ?? ''
  const currentFrame = profile?.cardFrame ?? 'auto'
  const activeRank = leagueState?.rank ?? null
  const frameClasses = getCardFrameClasses(currentFrame, activeRank)
  const rankGradClass =
    activeRank === 1
      ? 'podium-grad-gold'
      : activeRank === 2
        ? 'podium-grad-silver'
        : activeRank === 3
          ? 'podium-grad-bronze'
          : ''

  const profileBannerCard = (
    <Link
      to="/profile"
      className={`relative w-full card ${frameClasses.surfaceClass} ${rankGradClass} border ${frameClasses.borderClass} overflow-hidden px-3 py-2 flex-row items-center justify-between gap-2 hover:brightness-[0.99] transition-all no-underline`}
    >
      {currentBanner && (
        <div
          className="absolute inset-y-0 right-0 w-[44%] sm:w-[36%] pointer-events-none opacity-20 dark:opacity-25"
          style={{
            maskImage: 'linear-gradient(to left, black 35%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to left, black 35%, transparent 100%)',
          }}
          aria-hidden="true"
        >
          <ProfileBanner banner={currentBanner} className="w-full h-full" />
        </div>
      )}

      <div className="relative z-10 flex items-center gap-2 min-w-0 flex-1">
        <div className="relative shrink-0">
          {frameClasses.showCrown && (
            <span className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
              <RankCrownBadge size={10} />
            </span>
          )}
          <AvatarDisplay
            avatar={avatarUrl}
            name={displayName}
            size={30}
            ringClass={frameClasses.ringClass}
          />
        </div>
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span className="text-xs sm:text-sm font-bold text-base-content truncate leading-none">
            {displayName}
          </span>
          <span className="badge badge-soft badge-primary badge-xs font-semibold shrink-0 whitespace-nowrap">
            {formatLearningLevel(profile?.learningLevel ?? 'beginner')}
          </span>
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-1.5 shrink-0">
        {activeRank !== null && (
          <span className={`font-mono tabular-nums text-xs font-bold ${frameClasses.rankTextClass}`}>
            #{activeRank}
          </span>
        )}
        {leagueState && <LeagueMedalSvg tier={leagueState.tier} size={20} />}
      </div>
    </Link>
  )

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="w-full space-y-4"
    >
      {/* Full-Width Synced Profile Banner Card */}
      {frameClasses.auraClass ? (
        <div className={frameClasses.auraClass}>{profileBannerCard}</div>
      ) : (
        profileBannerCard
      )}

      {error && (
        <div role="alert" className="alert alert-warning alert-soft py-2 px-3 text-xs">
          <span>Menampilkan sinkronisasi lokal terakhir ({error}).</span>
        </div>
      )}

      {/* 4-KPI Summary Strip */}
      <section className="card bg-base-100 border border-base-300 grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-base-300 overflow-hidden">
        <div className="p-3.5 sm:p-4 space-y-1">
          <p className="text-[11px] font-medium text-base-content/60 m-0">Total XP</p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold tracking-tight leading-none text-base-content m-0">
            {xpTotals.total.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-base-content/55 font-mono tabular-nums m-0">
            <span className="font-medium text-success">+{xpTotals.weekly.toLocaleString('id-ID')} XP</span> minggu ini
          </p>
        </div>

        <div className="p-3.5 sm:p-4 space-y-1">
          <p className="text-[11px] font-medium text-base-content/60 m-0">Streak Belajar</p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold tracking-tight leading-none text-base-content m-0">
            {streakDays}{' '}
            <span className="text-sm font-sans font-medium text-base-content/60">hari</span>
          </p>
          <p className="text-[11px] text-base-content/55 m-0">
            {activeDaysThisWeek.length}/7 hari aktif (WIB)
          </p>
        </div>

        <div className="p-3.5 sm:p-4 space-y-1">
          <p className="text-[11px] font-medium text-base-content/60 m-0">Hafal Kuat</p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold tracking-tight leading-none text-base-content m-0">
            {totalStrongAll}
            <span className="text-sm font-medium text-base-content/45">/{totalCardsAll}</span>
          </p>
          <p className="text-[11px] text-base-content/55 font-mono tabular-nums m-0">
            <span className="font-medium text-primary">{overallMasteryPct}%</span> dari semua materi
          </p>
        </div>

        <div className="p-3.5 sm:p-4 space-y-1">
          <p className="text-[11px] font-medium text-base-content/60 m-0">Jadwal FSRS</p>
          <p
            className={`font-mono tabular-nums text-xl sm:text-2xl font-bold tracking-tight leading-none m-0 ${
              dueSummary.totalDue > 0 ? 'text-error' : 'text-success'
            }`}
          >
            {dueSummary.totalDue}
          </p>
          <p className="text-[11px] text-base-content/55 m-0">
            {dueSummary.totalDue > 0
              ? 'kartu menunggu review'
              : hasAnyFsrs
                ? 'Tepat waktu · 0 tunggakan'
                : 'Belum ada jadwal'}
          </p>
        </div>
      </section>

      {/* Main Analytics Grid (12-col) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* Left: Konsistensi Mingguan + Quota + Progres Modul */}
        <div className="lg:col-span-7 card bg-base-100 border border-base-300">
          <div className="card-body p-4 gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-base-content m-0">
                  Konsistensi Mingguan
                </h2>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    dueSummary.totalDue > 0
                      ? 'text-error'
                      : hasAnyFsrs
                        ? 'text-success'
                        : 'text-base-content/55'
                  }`}
                >
                  {dueSummary.totalDue > 0
                    ? `${dueSummary.totalDue} menunggu`
                    : hasAnyFsrs
                      ? 'Tepat Waktu'
                      : 'Belum mulai'}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAY_LABELS.map(({ dow, short }) => {
                  const isActive = activeDowSet.has(dow)
                  const isToday = dow === todayDow
                  return (
                    <div
                      key={dow}
                      className={`rounded-lg py-2 text-center border transition-colors ${
                        isActive
                          ? 'bg-primary border-primary text-primary-content'
                          : 'bg-base-200 border-base-300 text-base-content/60'
                      } ${isToday ? 'ring-2 ring-offset-1 ring-primary/50 ring-offset-base-100' : ''}`}
                    >
                      <span className="text-[11px] font-medium">{short}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-base-300">
              <DailyXpQuotaBars
                status={{
                  todayCorrect: dailyXp?.todayCorrect ?? 0,
                  todayFlashcardXp: dailyXp?.todayFlashcardXp ?? 0,
                  todayBonuses: dailyXp?.todayBonuses ?? 0,
                }}
              />
            </div>

            <div className="pt-3 border-t border-base-300 space-y-2.5">
              <h3 className="text-xs font-semibold text-base-content/80 m-0">Progres per Modul</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                {moduleProgressRows.map((m) => (
                  <div key={m.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-base-content">{m.label}</span>
                      <span className="text-[11px] font-mono tabular-nums text-base-content/65">
                        {m.strong}/{m.total} · {m.pct}%
                      </span>
                    </div>
                    <progress className="progress progress-primary h-1.5 w-full" value={m.pct} max={100} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Aktivitas Terakhir */}
        <div className="lg:col-span-5 card bg-base-100 border border-base-300">
          <div className="card-body p-4 gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-base-content m-0">
                Aktivitas Terakhir
              </h2>
              <span className="text-[11px] text-base-content/60 font-mono tabular-nums">
                Akurasi {avgAccuracyPct}%
              </span>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="skeleton h-11 w-full rounded-lg" />
                ))}
              </div>
            ) : recentSessions.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-6 space-y-2">
                <p className="text-xs text-base-content/65 m-0">
                  Belum ada riwayat sesi belajar yang tercatat.
                </p>
                <Link to="/" className="btn btn-outline border-base-300 btn-xs mt-1 no-underline">
                  Mulai Latihan
                </Link>
              </div>
            ) : (
              <div
                onScroll={(e) => {
                  const el = e.currentTarget
                  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
                    handleLoadMoreSessions()
                  }
                }}
                className="max-h-[290px] overflow-y-auto pr-1 divide-y divide-base-300 -mx-1"
              >
                {recentSessions.slice(0, visibleSessionsCount).map((s) => (
                  <div key={s.id} className="px-1 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-base-content truncate m-0">{s.title}</p>
                      <p className="text-[11px] text-base-content/60 m-0 truncate">
                        {s.module} · {formatRelativeTime(s.startedAt)} · {s.accuracyPct}% benar
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-primary shrink-0">
                      +{s.xp} XP
                    </span>
                  </div>
                ))}

                {loadingMoreSessions && (
                  <div className="py-3 flex items-center justify-center gap-2 text-[11px] text-base-content/60">
                    <span className="loading loading-spinner loading-xs text-primary" />
                    <span>Memuat aktivitas...</span>
                  </div>
                )}

                {!loadingMoreSessions && visibleSessionsCount < recentSessions.length && (
                  <div className="py-2 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={handleLoadMoreSessions}
                      className="btn btn-ghost btn-xs text-primary"
                    >
                      Muat lagi ({recentSessions.length - visibleSessionsCount} tersisa)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Detail Penguasaan Materi */}
      <div className="space-y-2.5 pt-2">
        <div>
          <h2 className="text-sm font-semibold text-base-content mt-0 mb-3 px-0.5">
            Detail Penguasaan Materi
          </h2>
          <SlidingTabs
            ariaLabel="Kategori Analitik"
            value={mainTab}
            onChange={setMainTab}
            fullWidth
            size="md"
            options={mainTabOptions}
          />
        </div>

        {loading ? (
          <div className="card bg-base-100 border border-base-300 p-8 flex items-center justify-center">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {mainTab === 'kana' && (
              <motion.div
                key="tab-kana"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="card bg-base-100 border border-base-300"
              >
                <div className="card-body p-3.5 sm:p-4 gap-3">
                  <div className="flex flex-col gap-2.5 pb-3 border-b border-base-300">
                    <div className={`grid gap-2 w-full ${kanaScriptOptions.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      {kanaScriptOptions.length > 1 && (
                        <SlidingTabs
                          ariaLabel="Jenis Aksara"
                          value={activeTab}
                          onChange={setActiveTab}
                          fullWidth
                          size="sm"
                          options={kanaScriptOptions}
                        />
                      )}
                      <SlidingTabs
                        ariaLabel="Kelompok Huruf Kana"
                        value={kanaGroup}
                        onChange={setKanaGroup}
                        fullWidth
                        size="sm"
                        options={[
                          { value: 'single', label: 'Tunggal' },
                          { value: 'yoon', label: 'Gabungan' },
                        ]}
                      />
                    </div>

                    {/* Legend */}
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-base-content/65">
                      {Object.entries(LEVEL_STYLES).map(([k, val]) => (
                        <span key={k} className="inline-flex items-center gap-1">
                          <span className={`w-2 h-2 rounded-xs border ${val.boxClass}`} />
                          {val.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {kanaGroup === 'single' ? (
                    <div className="space-y-4">
                      <div>
                        <p className="text-[11px] font-semibold text-base-content/65 mt-0 mb-2.5">
                          Dasar (46 Huruf)
                        </p>
                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                          {COL_IDS.slice(0, 11).flatMap((id) => TABLE[activeTab][id]).filter(Boolean).map((cell) => {
                            if (!cell) return null
                            const stat = progress.get(`${activeTab}:${cell.k}`)
                            const st = LEVEL_STYLES[masteryLevel(stat)]
                            const title = stat
                              ? `${cell.k} (${cell.r}) - Benar: ${stat.ok}, Salah: ${stat.no}, Status: ${getMasteryLabel(stat.box)}`
                              : `${cell.k} (${cell.r}) - Belum dicoba`
                            return (
                              <div
                                key={cell.k}
                                title={title}
                                className={`rounded-lg py-1.5 text-center font-jp border cursor-default ${st.boxClass}`}
                              >
                                <p className={`text-sm font-bold leading-none m-0 ${st.textClass}`}>
                                  {cell.k}
                                </p>
                                <p className="text-[9px] font-mono mt-0.5 mb-0 text-base-content/60">
                                  {cell.r}
                                </p>
                              </div>
                            )
                          })}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-base-300">
                        <p className="text-[11px] font-semibold text-base-content/65 mt-0 mb-2.5">
                          Dakuten &amp; Handakuten (25 Huruf)
                        </p>
                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                          {COL_IDS.slice(11).flatMap((id) => TABLE[activeTab][id]).filter(Boolean).map((cell) => {
                            if (!cell) return null
                            const stat = progress.get(`${activeTab}:${cell.k}`)
                            const st = LEVEL_STYLES[masteryLevel(stat)]
                            const title = stat
                              ? `${cell.k} (${cell.r}) - Benar: ${stat.ok}, Salah: ${stat.no}, Status: ${getMasteryLabel(stat.box)}`
                              : `${cell.k} (${cell.r}) - Belum dicoba`
                            return (
                              <div
                                key={cell.k}
                                title={title}
                                className={`rounded-lg py-1.5 text-center font-jp border cursor-default ${st.boxClass}`}
                              >
                                <p className={`text-sm font-bold leading-none m-0 ${st.textClass}`}>
                                  {cell.k}
                                </p>
                                <p className="text-[9px] font-mono mt-0.5 mb-0 text-base-content/60">
                                  {cell.r}
                                </p>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p className="text-[11px] font-semibold text-base-content/65 mt-0 mb-2.5">
                        Gabungan / Yōon (33 Huruf)
                      </p>
                      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                        {YOON_IDS.flatMap((id) => YOON_TABLE[activeTab][id]).map((cell) => {
                          const stat = progress.get(`${activeTab}:${cell.k}`)
                          const st = LEVEL_STYLES[masteryLevel(stat)]
                          const title = stat
                            ? `${cell.k} (${cell.r}) - Benar: ${stat.ok}, Salah: ${stat.no}, Status: ${getMasteryLabel(stat.box)}`
                            : `${cell.k} (${cell.r}) - Belum dicoba`
                          return (
                            <div
                              key={cell.k}
                              title={title}
                              className={`rounded-lg py-1.5 text-center font-jp border cursor-default ${st.boxClass}`}
                            >
                              <p className={`text-sm font-bold leading-none m-0 ${st.textClass}`}>
                                {cell.k}
                              </p>
                              <p className="text-[9px] font-mono mt-0.5 mb-0 text-base-content/60">
                                {cell.r}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {mainTab === 'vocab' && (
              <motion.div
                key="tab-vocab"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="space-y-2.5"
              >
                <SlidingTabs
                  ariaLabel="Level Kosakata"
                  value={vocabLevel}
                  onChange={setVocabLevel}
                  size="sm"
                  options={[
                    { value: 'n5', label: 'N5' },
                    { value: 'n4', label: 'N4' },
                  ]}
                />

                {weakWords.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto no-scrollbar">
                    {weakWords.map((w) => (
                      <Link
                        key={w.id}
                        to={`/vocab/${w.levelKey}/${w.chapter}`}
                        className="card bg-base-100 border border-base-300 hover:border-error min-w-[140px] shrink-0 no-underline transition-colors"
                      >
                        <div className="card-body p-2.5 gap-0.5">
                          <p className="text-[10px] font-mono text-error m-0">{w.wrong}× salah</p>
                          <p className="font-jp text-base font-bold leading-snug text-base-content m-0 truncate">
                            {w.kanji || w.kana}
                          </p>
                          <p className="text-[11px] text-base-content/65 m-0 truncate">{w.meaning}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                <div className="card bg-base-100 border border-base-300 divide-y divide-base-300 overflow-hidden">
                  {activeVocabChapters.length === 0 ? (
                    <div className="p-6 text-center text-xs text-base-content/60">
                      Belum ada bab Kosakata {vocabLevel.toUpperCase()}.
                    </div>
                  ) : (
                    activeVocabChapters.map((ch) => {
                      const st = getChapterStats(ch.words)
                      const pct = ch.words.length > 0 ? Math.round((st.mastered / ch.words.length) * 100) : 0
                      return (
                        <Link
                          key={ch.chapter}
                          to={`/vocab/${vocabLevel}/${ch.chapter}`}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-base-200/60 transition-colors no-underline"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-base-content truncate m-0">
                              Bab {ch.chapter} · {ch.title}
                            </p>
                            <p className="text-[11px] text-base-content/60 m-0">
                              {st.mastered}/{ch.words.length} hafal kuat
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-primary shrink-0">
                            {pct}%
                          </span>
                        </Link>
                      )
                    })
                  )}
                </div>
              </motion.div>
            )}

            {mainTab === 'kanji' && (
              <motion.div
                key="tab-kanji"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="space-y-2.5"
              >
                <SlidingTabs
                  ariaLabel="Level Kanji"
                  value={kanjiLevel}
                  onChange={setKanjiLevel}
                  size="sm"
                  options={[
                    { value: 'n5', label: 'N5' },
                    { value: 'n4', label: 'N4' },
                    { value: 'jft', label: 'JFT' },
                  ]}
                />

                {weakKanji.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto no-scrollbar">
                    {weakKanji.map((k) => (
                      <Link
                        key={k.id}
                        to={`/kanji/${k.levelKey}/${k.chapter}`}
                        className="card bg-base-100 border border-base-300 hover:border-error min-w-[130px] shrink-0 no-underline transition-colors"
                      >
                        <div className="card-body p-2.5 gap-0.5">
                          <p className="text-[10px] font-mono text-error m-0">{k.wrong}× salah</p>
                          <p className="font-jp text-xl font-bold leading-snug text-base-content m-0 truncate">
                            {k.kanji}
                          </p>
                          <p className="text-[11px] text-base-content/65 m-0 truncate">{k.meaning}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                <div className="card bg-base-100 border border-base-300 divide-y divide-base-300 overflow-hidden">
                  {activeKanjiChapters.length === 0 ? (
                    <div className="p-6 text-center text-xs text-base-content/60">
                      Belum ada bab Kanji {kanjiLevel.toUpperCase()}.
                    </div>
                  ) : (
                    activeKanjiChapters.map((ch) => {
                      const st = getKanjiChapterStats(ch.items)
                      const pct = ch.items.length > 0 ? Math.round((st.mastered / ch.items.length) * 100) : 0
                      return (
                        <Link
                          key={`${ch.level}-${ch.chapter}`}
                          to={`/kanji/${kanjiLevel}/${ch.chapter}`}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-base-200/60 transition-colors no-underline"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-base-content truncate m-0">
                              Bab {ch.chapter} · {ch.title}
                            </p>
                            <p className="text-[11px] text-base-content/60 m-0">
                              {st.mastered}/{ch.items.length} hafal kuat
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-primary shrink-0">
                            {pct}%
                          </span>
                        </Link>
                      )
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </motion.div>
  )
}
