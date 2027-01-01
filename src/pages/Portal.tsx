import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Flame,
  HelpCircle,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { DailyXpQuotaCard } from '../components/DailyXpQuotaCard'
import { LeagueMedalSvg } from '../components/ui/Primitives'
import { useNowTick } from '../hooks/useNowTick'
import { formatIntervalLabel } from '../lib/fsrs'
import { fetchLeaderboard, type LeagueTier } from '../lib/leaderboard'
import {
  ALL_LEARNING_MODULES,
  getDefaultKanjiLevel,
  getDefaultVocabLevel,
  isModuleEnabled,
  type LearningModule,
} from '../lib/learningPreferences'
import { streak } from '../lib/mastery'
import {
  computePortalData,
  fetchUserSessionDates,
  getIndonesianGreeting,
} from '../lib/portalStats'
import { LEAGUE_DISPLAY_ID } from '../lib/profileAssets'
import { pickHomeSticker } from '../lib/stickers'
import { supabaseEnabled } from '../lib/supabase'
import { resolveDisplayName, useAuth } from '../store/useAuth'
import { useContentStore } from '../store/useContentStore'
import { useKanjiStore } from '../store/useKanjiStore'
import { useSelection } from '../store/useSelection'
import { useStickerStore } from '../store/useStickerStore'
import { useVocabStore } from '../store/useVocabStore'

interface PortalProps {
  onLogin: () => void
}

interface MiniLeagueInfo {
  tier: LeagueTier
  rank: number
  pointsToNext: number | null
}

export default function Portal({ onLogin }: PortalProps) {
  const navigate = useNavigate()
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const profile = useAuth((s) => s.profile)
  const kanaStats = useSelection((s) => s.stats)
  const vocabStats = useVocabStore((s) => s.stats)
  const kanjiStats = useKanjiStore((s) => s.stats)
  const vocabChapters = useContentStore((s) => s.vocabChapters)
  const kanjiChapters = useContentStore((s) => s.kanjiChapters)
  const stickerRules = useStickerStore((s) => s.rules)

  const [searchParams, setSearchParams] = useSearchParams()
  const [cloudDates, setCloudDates] = useState<string[]>([])
  const [guideOpen, setGuideOpen] = useState(() => searchParams.get('guide') === '1')
  const [showDueModal, setShowDueModal] = useState(false)
  const [leagueInfo, setLeagueInfo] = useState<MiniLeagueInfo | null>(null)
  const [failedStickerUrl, setFailedStickerUrl] = useState<string | null>(null)

  const isGuest = !user
  const isAdmin = role === 'admin'

  useEffect(() => {
    if (searchParams.get('guide') === '1') {
      setGuideOpen(true)
    }
  }, [searchParams])

  const closeGuide = () => {
    setGuideOpen(false)
    if (searchParams.get('guide') === '1') {
      const next = new URLSearchParams(searchParams)
      next.delete('guide')
      setSearchParams(next, { replace: true })
    }
  }

  useEffect(() => {
    if (!user?.id) {
      setCloudDates([])
      return
    }
    let cancelled = false
    void fetchUserSessionDates(user.id).then((dates) => {
      if (!cancelled) setCloudDates(dates)
    })
    return () => {
      cancelled = true
    }
  }, [user?.id])

  useEffect(() => {
    if (!user || isAdmin || !supabaseEnabled) {
      setLeagueInfo(null)
      return
    }
    let cancelled = false
    void fetchLeaderboard('weekly', 'all', 50, 'all', 'league')
      .then((res) => {
        if (cancelled) return
        if (res.league && res.me && !res.me.isAdminViewer && res.me.rank !== null) {
          setLeagueInfo({
            tier: res.league.tier,
            rank: res.me.rank,
            pointsToNext: res.me.pointsToNext,
          })
        } else {
          setLeagueInfo(null)
        }
      })
      .catch(() => {
        if (!cancelled) setLeagueInfo(null)
      })
    return () => {
      cancelled = true
    }
  }, [user?.id, isAdmin])

  const enabledModules = useMemo(() => {
    if (user && !isAdmin && profile) {
      return profile.enabledModules
    }
    return ALL_LEARNING_MODULES
  }, [user, isAdmin, profile])

  const learningLevel = profile?.learningLevel ?? 'beginner'
  const nowTick = useNowTick(Boolean(user), 15_000)

  const portal = useMemo(
    () =>
      computePortalData({
        kanaStats: user ? kanaStats : {},
        vocabStats: user ? vocabStats : {},
        kanjiStats: user ? kanjiStats : {},
        vocabChapters,
        kanjiChapters,
        enabledModules,
        learningLevel,
        now: nowTick,
      }),
    [user, kanaStats, vocabStats, kanjiStats, vocabChapters, kanjiChapters, enabledModules, learningLevel, nowTick],
  )

  const streakDays = useMemo(() => {
    if (!user) return 0
    const merged = [...portal.localActiveDates, ...cloudDates]
    if (merged.length === 0) return 0
    return streak(merged)
  }, [user, portal.localActiveDates, cloudDates])

  const hasActivityToday = useMemo(() => {
    if (!user) return false
    const todayKey = new Date().toLocaleDateString('en-CA')
    const merged = [...portal.localActiveDates, ...cloudDates]
    return merged.some((iso) => {
      const d = new Date(iso)
      return !Number.isNaN(d.getTime()) && d.toLocaleDateString('en-CA') === todayKey
    })
  }, [user, portal.localActiveDates, cloudDates])

  const isNewLearner = portal.totals.totalLearned === 0
  const showGuide = isNewLearner || guideOpen
  const { dueSummary, modules, totals, nextStep, weakItems } = portal
  const hasDue = dueSummary.totalDue > 0

  const rawHomeStickerUrl = useMemo(
    () => pickHomeSticker(stickerRules, hasDue),
    [stickerRules, hasDue],
  )
  const homeStickerUrl =
    rawHomeStickerUrl && rawHomeStickerUrl !== failedStickerUrl ? rawHomeStickerUrl : null

  useEffect(() => {
    if (isGuest || isAdmin || dueSummary.totalDue === 0 || dueSummary.targets.length === 0) return
    const key = `ennacard_due_modal_${user.id}`
    try {
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, '1')
        setShowDueModal(true)
      }
    } catch {
      setShowDueModal(true)
    }
  }, [isGuest, isAdmin, dueSummary.totalDue, dueSummary.targets.length, user?.id])

  const nextFutureTargetTo = useMemo(() => {
    const target = dueSummary.nextFutureTarget
    if (!target) return null
    if (target.kind === 'kana') {
      return target.to.includes('katakana') ? '/katakana/flashcard' : '/hiragana/flashcard'
    }
    return target.to.split('?')[0]
  }, [dueSummary.nextFutureTarget])

  const nextDueText = useMemo(() => {
    if (!dueSummary.nextFutureDueAt) return null
    const diff = Math.max(0, dueSummary.nextFutureDueAt - nowTick)
    return formatIntervalLabel(diff)
  }, [dueSummary.nextFutureDueAt, nowTick])

  const defaultVocabLevel = getDefaultVocabLevel(learningLevel)
  const defaultKanjiLevel = getDefaultKanjiLevel(learningLevel)

  const firstVocabTarget = useMemo(() => {
    const first = vocabChapters.find((c) => c.published !== false && c.level === defaultVocabLevel)
    return first ? `/vocab/${defaultVocabLevel}/${first.chapter}` : `/vocab?level=${defaultVocabLevel}`
  }, [vocabChapters, defaultVocabLevel])

  const firstKanjiTarget = useMemo(() => {
    const first = kanjiChapters.find((c) => c.published !== false && c.level === defaultKanjiLevel)
    return first ? `/kanji/${defaultKanjiLevel}/${first.chapter}` : `/kanji?level=${defaultKanjiLevel}`
  }, [kanjiChapters, defaultKanjiLevel])

  const greeting = useMemo(() => getIndonesianGreeting(), [])
  const displayName = resolveDisplayName(user, profile, 'Siswa')
  const firstName = isGuest ? 'Tamu' : displayName.trim().split(/\s+/)[0] || 'Siswa'

  const moduleCards = useMemo(() => {
    const defs: Array<{
      id: LearningModule
      name: string
      category: string
      subtitle: string
      glyph: string
      defaultPath: string
    }> = [
      {
        id: 'hiragana',
        name: 'Hiragana',
        category: 'Aksara Dasar',
        subtitle: '71 tunggal & 33 gabungan',
        glyph: 'あ',
        defaultPath: '/hiragana/flashcard',
      },
      {
        id: 'katakana',
        name: 'Katakana',
        category: 'Kata Serapan',
        subtitle: '71 tunggal & 33 gabungan',
        glyph: 'ア',
        defaultPath: '/katakana/flashcard',
      },
      {
        id: 'vocab',
        name: 'Kosakata',
        category: 'JLPT N5 & N4',
        subtitle: 'Flashcard 3D & kuis pilihan ganda',
        glyph: '語',
        defaultPath: `/vocab?level=${defaultVocabLevel}`,
      },
      {
        id: 'kanji',
        name: 'Kanji',
        category: 'N5, N4 & JFT',
        subtitle: 'Ilustrasi, mnemonic & kuis 3 tahap',
        glyph: '漢',
        defaultPath: `/kanji?level=${defaultKanjiLevel}`,
      },
    ]

    return defs
      .filter((d) => isModuleEnabled(enabledModules, d.id))
      .map((d) => ({
        ...d,
        stat: modules[d.id],
      }))
  }, [enabledModules, modules, defaultVocabLevel, defaultKanjiLevel])

  const moduleGridClass =
    moduleCards.length <= 1
      ? 'grid-cols-1'
      : moduleCards.length === 2
        ? 'grid-cols-2'
        : moduleCards.length === 3
          ? 'grid-cols-2 lg:grid-cols-3'
          : 'grid-cols-2 lg:grid-cols-4'

  const nextStepIsChapter =
    nextStep && (nextStep.kind === 'vocab' || nextStep.kind === 'kanji') && /^\/(vocab|kanji)\/[^/]+\/[^/]+/.test(nextStep.to)
  const nextStepBase = nextStep ? nextStep.to.split('?')[0] : ''

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="w-full space-y-3 sm:space-y-5"
    >
      {/* 1. Top Greeting & Action Row */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-base-content truncate leading-snug min-w-0 m-0">
          {greeting}, {firstName}
        </h1>
        <div className="flex items-center gap-1 shrink-0">
          {user && streakDays > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-base-content mr-1">
              <Flame className="w-3.5 h-3.5 text-warning" />
              <span className="font-mono tabular-nums font-semibold">{streakDays}h</span>
            </span>
          )}
          {!isNewLearner && (
            <button
              type="button"
              onClick={() => (guideOpen ? closeGuide() : setGuideOpen(true))}
              aria-expanded={guideOpen}
              className={`btn btn-ghost btn-xs gap-1 px-1.5 ${
                guideOpen ? 'text-primary' : 'text-base-content/70'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Panduan</span>
            </button>
          )}
          {user && (
            <Link
              to="/leaderboard"
              className="hidden sm:inline-flex btn btn-ghost btn-xs gap-1 text-primary no-underline"
            >
              <Trophy className="w-3.5 h-3.5" /> Peringkat
            </Link>
          )}
        </div>
      </div>

      {/* 2. Daily XP Quota + Daily Missions Card (students only) */}
      <DailyXpQuotaCard dueCount={dueSummary.totalDue} hasActivityToday={hasActivityToday} />

      {/* 3. Compact 1-Line Mini League Strip */}
      {!isGuest && !isAdmin && leagueInfo && (
        <button
          type="button"
          onClick={() => navigate('/leaderboard')}
          className="card w-full bg-base-100 border border-base-300 hover:border-primary/50 cursor-pointer transition-colors text-left"
        >
          <div className="px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <LeagueMedalSvg tier={leagueInfo.tier} size={22} />
              <span className="text-xs font-semibold truncate">
                {LEAGUE_DISPLAY_ID[leagueInfo.tier].name}
              </span>
              <span className="font-mono tabular-nums text-xs font-bold text-primary shrink-0">
                #{leagueInfo.rank}
              </span>
              <span className="text-base-content/30 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] text-base-content/60 truncate">
                {leagueInfo.pointsToNext !== null && leagueInfo.pointsToNext > 0 && leagueInfo.rank > 1
                  ? `${leagueInfo.pointsToNext.toLocaleString('id-ID')} XP ke #${leagueInfo.rank - 1}`
                  : 'Memimpin grup!'}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-base-content/45 shrink-0" />
          </div>
        </button>
      )}

      {/* 4. Hero Section: Quick Start (new learner) vs Dual Action Cards (active) */}
      {isNewLearner ? (
        <section className="card bg-base-100 border border-base-300">
          <div className="card-body p-4 sm:p-6 gap-4">
            <div>
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight m-0">Mulai Cepat</h1>
              <p className="text-xs sm:text-sm text-base-content/65 mt-0.5 mb-0">
                Pilih modul pertama untuk mulai membangun jadwal pengulangan FSRS · {totals.totalItems} materi tersedia.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {moduleCards.slice(0, 3).map((m) => {
                const target =
                  m.id === 'vocab'
                    ? firstVocabTarget
                    : m.id === 'kanji'
                      ? firstKanjiTarget
                      : m.defaultPath
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => navigate(target)}
                    className="card bg-base-200 border border-base-300 hover:border-primary text-left cursor-pointer transition-colors"
                  >
                    <div className="card-body p-3.5 gap-1">
                      <span className="font-jp text-2xl font-bold text-primary">{m.glyph}</span>
                      <p className="font-semibold text-sm m-0">{m.name}</p>
                      <p className="text-xs text-base-content/60 m-0">{m.subtitle}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Card 1: Waktunya Ulang */}
          <div className="lg:col-span-7 card card-side bg-base-100 border border-base-300 overflow-hidden h-[136px] sm:h-[164px]">
            <figure className="w-[136px] sm:w-[164px] h-full aspect-square shrink-0 bg-base-200 border-r border-base-300 m-0 flex items-center justify-center">
              {homeStickerUrl ? (
                <img
                  src={homeStickerUrl}
                  alt={hasDue ? 'Stiker jatuh tempo' : 'Stiker semua beres'}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedStickerUrl(homeStickerUrl)}
                  className="w-full h-full object-cover block"
                />
              ) : (
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center ${
                    hasDue ? 'bg-primary/15 text-primary' : 'bg-success/15 text-success'
                  }`}
                >
                  {hasDue ? (
                    <Sparkles className="w-6 h-6 sm:w-7 sm:h-7" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7" />
                  )}
                </div>
              )}
            </figure>

            <div className="flex-1 min-w-0 p-2.5 sm:p-4 flex flex-col justify-between gap-1.5">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[10px] sm:text-xs font-medium text-base-content/60 truncate m-0">
                  {hasDue ? 'Waktunya Ulang · FSRS' : 'Semua Beres · 0 Tunggakan'}
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono tabular-nums text-2xl sm:text-4xl font-bold leading-none tracking-tight text-base-content">
                    {dueSummary.totalDue}
                  </span>
                  <span className="text-[11px] sm:text-xs text-base-content/60 truncate">
                    {hasDue
                      ? 'kartu jatuh tempo'
                      : nextDueText
                        ? `ulang berikut ${nextDueText}`
                        : 'tidak ada tunggakan'}
                  </span>
                </div>
              </div>

              {dueSummary.targets.length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {dueSummary.targets.slice(0, 5).map((t) => (
                    <button
                      key={t.to}
                      type="button"
                      onClick={() => navigate(t.to)}
                      className="btn btn-soft btn-xs h-5 min-h-0 px-2 text-[10px] whitespace-nowrap shrink-0"
                    >
                      {t.label} ({t.dueCount})
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  navigate(
                    hasDue && dueSummary.primaryTarget
                      ? dueSummary.primaryTarget.to
                      : nextFutureTargetTo || nextStep?.to || firstVocabTarget,
                  )
                }
                className="btn btn-primary btn-xs sm:btn-sm w-full sm:w-auto sm:self-start gap-1"
              >
                {hasDue ? 'Mulai Ulang' : 'Lihat Bab Berikutnya'}
                <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 2: Dynamic Recommendation */}
          <div className="lg:col-span-5 card bg-base-100 border border-base-300">
            <div className="card-body p-3.5 sm:p-5 flex-col justify-between gap-3">
              {nextStep ? (
                <>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-primary m-0 truncate">
                        {nextStep.tag}
                      </p>
                      <span className="font-mono tabular-nums text-[10px] font-semibold text-base-content/60 shrink-0">
                        {nextStep.badge}
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-base font-bold m-0 truncate sm:whitespace-normal">
                      {nextStep.title}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-base-content/60 line-clamp-1 sm:line-clamp-2 m-0">
                      {nextStep.subtitle}
                    </p>
                  </div>
                  {nextStepIsChapter ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(nextStepBase)}
                        className="btn btn-outline border-base-300 btn-sm"
                      >
                        Flashcard
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`${nextStepBase}?mode=quiz`)}
                        className="btn btn-primary btn-sm gap-1"
                      >
                        Mulai Quiz
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate(nextStep.to)}
                      className="btn btn-primary btn-sm w-full sm:w-auto sm:self-start gap-1"
                    >
                      {nextStep.ctaLabel}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              ) : (
                <div className="space-y-1.5 flex flex-col justify-between h-full">
                  <div>
                    <p className="text-[11px] font-semibold text-success m-0">Pencapaian Penuh</p>
                    <h2 className="text-sm sm:text-base font-bold m-0 mt-0.5">
                      Semua materi sudah pernah dipelajari!
                    </h2>
                    <p className="text-[11px] sm:text-xs text-base-content/60 m-0 mt-0.5">
                      Pertajam ingatan dengan latihan ulangan atau cek statistik belajarmu.
                    </p>
                  </div>
                  {user && (
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard')}
                      className="btn btn-outline border-base-300 btn-sm self-start gap-1"
                    >
                      Buka Progres <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 5. Collapsible 3-step Guide Panel */}
      {showGuide && (
        <section className="card bg-base-100 border border-base-300">
          <div className="card-body p-4 gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold m-0">Cara Belajar &amp; Fitur EnnaCard</h2>
              {!isNewLearner && (
                <button type="button" onClick={closeGuide} className="btn btn-ghost btn-xs gap-1">
                  Tutup <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="space-y-0.5">
                <p className="font-semibold m-0">1. Pelajari Kartu Baru</p>
                <p className="text-base-content/65 leading-relaxed m-0">
                  Mulai dari Kana (Hiragana &amp; Katakana), lalu lanjut ke bab Kosakata dan Kanji.
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="font-semibold m-0">2. Nilai dengan Jujur (FSRS)</p>
                <p className="text-base-content/65 leading-relaxed m-0">
                  Pilih Lupa, Sulit, Ingat, atau Mudah agar jadwal ulang menyesuaikan daya ingatmu.
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="font-semibold m-0">3. Uji di Quiz &amp; Liga XP</p>
                <p className="text-base-content/65 leading-relaxed m-0">
                  Raih akurasi ≥ 50% untuk mengumpulkan XP dan naik divisi di Liga Mingguan.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-base-content/60 pt-1 border-t border-base-300">
              <span>
                <strong className="text-base-content">N5:</strong> Tingkat Dasar
              </span>
              <span>
                <strong className="text-base-content">N4:</strong> Menengah Awal
              </span>
              <span>
                <strong className="text-base-content">JFT:</strong> Ujian Persiapan Kerja di Jepang
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 6. Module Grid */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-semibold m-0">Modul Belajar</h2>
          <span className="text-[11px] text-base-content/60">{moduleCards.length} modul</span>
        </div>

        <div className={`grid ${moduleGridClass} gap-2.5 sm:gap-3.5`}>
          {moduleCards.map((m) => (
            <div
              key={m.id}
              onClick={() => navigate(m.defaultPath)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') navigate(m.defaultPath)
              }}
              className="card bg-base-100 border border-base-300 hover:border-primary/60 cursor-pointer transition-all active:scale-[0.98]"
            >
              <div className="card-body p-3 sm:p-4 justify-between gap-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-base-200 flex items-center justify-center font-jp text-base font-bold text-primary shrink-0">
                        {m.glyph}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-xs sm:text-sm font-semibold truncate m-0">{m.name}</h3>
                        <p className="hidden sm:block text-[11px] text-base-content/60 truncate m-0">
                          {m.category}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold shrink-0">
                      {m.stat.pctMastered}%
                    </span>
                  </div>

                  <div className="space-y-1">
                    <progress
                      className="progress progress-primary w-full h-1.5"
                      value={m.stat.pctMastered}
                      max={100}
                    />
                    <div className="flex items-center justify-between text-[10px] text-base-content/60">
                      <span className="hidden sm:inline font-mono tabular-nums">
                        Hafal {m.stat.mastered}/{m.stat.total}
                      </span>
                      <span className="sm:hidden font-mono tabular-nums">
                        {m.stat.due > 0
                          ? `${m.stat.due} ulang`
                          : `${m.stat.mastered}/${m.stat.total} kuat`}
                      </span>
                      {m.stat.due > 0 && (
                        <span className="hidden sm:inline font-medium text-error">
                          {m.stat.due} ulang
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Desktop sub-level quick buttons */}
                <div
                  className="hidden sm:flex flex-wrap gap-1 pt-2 border-t border-base-300"
                  onClick={(e) => e.stopPropagation()}
                >
                  {(m.id === 'hiragana' || m.id === 'katakana') && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate(`/${m.id}/flashcard`)}
                        className="btn btn-soft btn-xs"
                      >
                        Daftar Huruf
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/${m.id}/word`)}
                        className="btn btn-soft btn-xs"
                      >
                        Kata
                      </button>
                      {m.stat.due > 0 && (
                        <button
                          type="button"
                          onClick={() => navigate(`/practice/${m.id}?due=1`)}
                          className="btn btn-soft btn-error btn-xs"
                        >
                          Ulang ({m.stat.due})
                        </button>
                      )}
                    </>
                  )}
                  {m.id === 'vocab' && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate('/vocab?level=n5')}
                        className="btn btn-soft btn-xs"
                      >
                        N5
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/vocab?level=n4')}
                        className="btn btn-soft btn-xs"
                      >
                        N4
                      </button>
                    </>
                  )}
                  {m.id === 'kanji' && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate('/kanji?level=n5')}
                        className="btn btn-soft btn-xs"
                      >
                        N5
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/kanji?level=n4')}
                        className="btn btn-soft btn-xs"
                      >
                        N4
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/kanji?level=jft')}
                        className="btn btn-soft btn-xs"
                      >
                        JFT
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Weak Items Carousel */}
      {weakItems.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-semibold m-0">Perlu Diperkuat</h2>
            {user && (
              <Link
                to="/dashboard"
                className="btn btn-link btn-xs px-0 h-auto min-h-0 no-underline hover:underline text-primary gap-0.5"
              >
                Analisis <ArrowRight className="w-3 h-3" />
              </Link>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5 snap-x snap-mandatory scroll-px-1">
            {weakItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.to)}
                className="card bg-base-100 border border-base-300 hover:border-error min-w-[112px] shrink-0 snap-start text-left cursor-pointer active:scale-[0.97] transition-transform"
              >
                <div className="card-body p-2.5 gap-1">
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="text-base-content/60 truncate">{item.badge}</span>
                    <span className="font-mono tabular-nums font-semibold text-error shrink-0">
                      {item.wrongCount}×
                    </span>
                  </div>
                  <p className="font-jp text-lg font-bold leading-none truncate m-0">{item.display}</p>
                  <p className="text-[10px] text-base-content/60 truncate m-0">{item.subtext}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 8. Guest Sync Banner */}
      {isGuest && supabaseEnabled && (
        <section className="card bg-base-100 border border-base-300">
          <div className="card-body p-4 flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold m-0">Sinkronkan Progres Belajarmu</h3>
              <p className="text-xs text-base-content/65 m-0">
                Masuk dengan Google untuk menyimpan jadwal FSRS ke cloud, membuka semua bab, dan ikut Liga Mingguan.
              </p>
            </div>
            <button type="button" onClick={onLogin} className="btn btn-primary btn-sm w-full sm:w-auto">
              Masuk dengan Google
            </button>
          </div>
        </section>
      )}

      {/* 9. Due Items Reminder Modal on Home open (once per session) */}
      {showDueModal && dueSummary.targets.length > 0 && (
        <dialog className="modal modal-open modal-middle" open>
          <div className="modal-box bg-base-100 border border-base-300 p-4 sm:p-5 w-[calc(100%-2rem)] max-w-sm mx-auto space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-base-200 border border-base-300 shrink-0 flex items-center justify-center">
                  {homeStickerUrl ? (
                    <img
                      src={homeStickerUrl}
                      alt="Pengingat jatuh tempo"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Sparkles className="w-6 h-6 text-primary" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold leading-tight m-0">Jatuh Tempo Hari Ini</h3>
                  <p className="text-xs text-base-content/65 mt-0.5 mb-0">
                    Ada{' '}
                    <span className="font-mono font-semibold text-base-content tabular-nums">
                      {dueSummary.totalDue}
                    </span>{' '}
                    kartu yang perlu diulang
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDueModal(false)}
                className="btn btn-ghost btn-square btn-xs shrink-0"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-box bg-base-200 border border-base-300 divide-y divide-base-300 overflow-hidden max-h-60 overflow-y-auto">
              {dueSummary.targets.slice(0, 6).map((t) => (
                <div key={t.to} className="px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate m-0">{t.label}</p>
                    <p className="text-[11px] font-mono tabular-nums text-error font-medium m-0">
                      {t.dueCount} kartu jatuh tempo
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDueModal(false)
                      navigate(t.to)
                    }}
                    className="btn btn-primary btn-xs shrink-0"
                  >
                    Kerjakan
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowDueModal(false)}
                className="btn btn-outline border-base-300 btn-sm"
              >
                Nanti Saja
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDueModal(false)
                  navigate(dueSummary.targets[0].to)
                }}
                className="btn btn-primary btn-sm gap-1"
              >
                Kerjakan <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="modal-backdrop bg-black/50" onClick={() => setShowDueModal(false)} />
        </dialog>
      )}
    </motion.div>
  )
}
