import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { formatIntervalLabel } from '../lib/fsrs'
import {
  ALL_LEARNING_MODULES,
  getDefaultKanjiLevel,
  getDefaultVocabLevel,
  isModuleEnabled,
} from '../lib/learningPreferences'
import { streak } from '../lib/mastery'
import {
  computePortalData,
  fetchUserSessionDates,
  getIndonesianGreeting,
} from '../lib/portalStats'
import { supabaseEnabled } from '../lib/supabase'
import { resolveDisplayName, useAuth } from '../store/useAuth'
import { useContentStore } from '../store/useContentStore'
import { useKanjiStore } from '../store/useKanjiStore'
import { useSelection } from '../store/useSelection'
import { useVocabStore } from '../store/useVocabStore'

interface PortalProps {
  onLogin: () => void
}

export default function Portal({ onLogin }: PortalProps) {
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const profile = useAuth((s) => s.profile)
  const kanaStats = useSelection((s) => s.stats)
  const vocabStats = useVocabStore((s) => s.stats)
  const kanjiStats = useKanjiStore((s) => s.stats)
  const vocabChapters = useContentStore((s) => s.vocabChapters)
  const kanjiChapters = useContentStore((s) => s.kanjiChapters)

  const [searchParams, setSearchParams] = useSearchParams()
  const [cloudDates, setCloudDates] = useState<string[]>([])
  const [guideOpen, setGuideOpen] = useState(() => searchParams.get('guide') === '1')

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

  const enabledModules = useMemo(() => {
    if (user && role !== 'admin' && profile) {
      return profile.enabledModules
    }
    return ALL_LEARNING_MODULES
  }, [user, role, profile])

  const learningLevel = profile?.learningLevel ?? 'beginner'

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
      }),
    [user, kanaStats, vocabStats, kanjiStats, vocabChapters, kanjiChapters, enabledModules, learningLevel],
  )

  const streakDays = useMemo(() => {
    if (!user) return 0
    const merged = [...portal.localActiveDates, ...cloudDates]
    if (merged.length === 0) return 0
    return streak(merged)
  }, [user, portal.localActiveDates, cloudDates])

  const greeting = getIndonesianGreeting()
  const displayName = user ? resolveDisplayName(user, profile, 'Pelajar') : null
  const isNewLearner = portal.totals.totalLearned === 0
  const showGuide = isNewLearner || guideOpen
  const { dueSummary, modules, totals, nextStep, weakItems } = portal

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
    const diff = Math.max(0, dueSummary.nextFutureDueAt - Date.now())
    return formatIntervalLabel(diff)
  }, [dueSummary.nextFutureDueAt])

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

  const showQuickKana =
    isModuleEnabled(enabledModules, 'hiragana') || isModuleEnabled(enabledModules, 'katakana')
  const showQuickVocab = isModuleEnabled(enabledModules, 'vocab')
  const showQuickKanji = isModuleEnabled(enabledModules, 'kanji')
  const quickCardCount =
    (showQuickKana ? 1 : 0) + (showQuickVocab ? 1 : 0) + (showQuickKanji ? 1 : 0)
  const quickGridClass =
    quickCardCount <= 1
      ? 'grid-cols-1'
      : quickCardCount === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-3'

  const moduleGridClass =
    enabledModules.length <= 1
      ? 'grid-cols-1'
      : enabledModules.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : enabledModules.length === 3
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="w-full space-y-3.5 sm:space-y-4"
    >
      {/* 1. Header Sapaan & Ringkasan Kilat */}
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 sm:pb-3 border-b border-line">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl md:text-2xl font-extrabold text-ink tracking-tight m-0">
            {displayName ? `${greeting}, ${displayName}` : `${greeting}, Selamat Datang di EnnaCard`}
          </h1>
          <p className="text-[11px] sm:text-xs text-muted mt-0.5 mb-0">
            {isNewLearner
              ? 'Aplikasi flashcard & kuis bahasa Jepang offline — pilih materi apa saja sesuai kebutuhanmu.'
              : dueSummary.totalDue > 0
                ? `Ada ${dueSummary.totalDue} materi yang waktunya diulang hari ini agar hafalan makin kuat.`
                : 'Semua jadwal ulanganmu aman! Lanjutkan materi baru atau perkuat bab lain.'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-1.5 shrink-0">
          {user && streakDays > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-panel border border-line text-[11px] sm:text-xs font-bold text-ink shadow-xs tabular-nums">
              <span aria-hidden="true">🔥</span>
              <span>{streakDays} hari</span>
            </span>
          )}
          {user && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-panel border border-line text-[11px] sm:text-xs font-semibold text-ink shadow-xs tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-ok shrink-0" />
              <span>{totals.totalMastered} hafal kuat</span>
            </span>
          )}
          {!isNewLearner && (
            <button
              type="button"
              onClick={() => (guideOpen ? closeGuide() : setGuideOpen(true))}
              aria-expanded={guideOpen}
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors ${
                guideOpen
                  ? 'bg-accent/15 border-accent/40 text-accent'
                  : 'bg-pill hover:bg-pill-on border-line text-ink'
              }`}
            >
              <span>? Info &amp; Panduan</span>
            </button>
          )}
          {user && (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
            >
              <span>Progres Lengkap</span>
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>
          )}
        </div>
      </section>

      {/* 2. Hero Section: Progressive Onboarding (baru) vs Dual Action Cards (aktif) */}
      {isNewLearner ? (
        <section className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="badge badge-soft badge-accent badge-xs font-bold">Mulai Cepat</span>
              <h2 className="text-sm sm:text-base font-bold text-ink m-0">
                Pilih materi yang ingin kamu pelajari sekarang
              </h2>
            </div>
            <span className="text-[11px] text-muted">
              Bisa langsung dipakai tanpa login · Tersedia {totals.totalItems} materi
            </span>
          </div>

          <div className={`grid ${quickGridClass} gap-2.5`}>
            {showQuickKana && (
              <Link
                to={isModuleEnabled(enabledModules, 'hiragana') ? '/hiragana/flashcard' : '/katakana/flashcard'}
                className="group bg-bg/60 hover:bg-pill/60 border border-line hover:border-ok/50 rounded-xl p-3 no-underline transition-all flex items-start gap-3"
              >
                <span className="w-9 h-9 rounded-lg bg-ok/15 text-ok jp text-xl font-medium flex items-center justify-center shrink-0">
                  {isModuleEnabled(enabledModules, 'hiragana') ? 'あ' : 'ア'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold text-ink group-hover:text-ok transition-colors">
                    {isModuleEnabled(enabledModules, 'hiragana') && isModuleEnabled(enabledModules, 'katakana')
                      ? 'Hiragana & Katakana'
                      : isModuleEnabled(enabledModules, 'hiragana')
                        ? 'Hiragana'
                        : 'Katakana'}
                  </div>
                  <p className="text-[11px] text-muted mt-0.5 mb-1.5 line-clamp-2">
                    104 huruf dasar &amp; gabungan + latihan kata dan kuis.
                  </p>
                  <span className="text-[11px] font-bold text-ok inline-flex items-center gap-1">
                    {isModuleEnabled(enabledModules, 'hiragana') ? 'Buka Hiragana →' : 'Buka Katakana →'}
                  </span>
                </div>
              </Link>
            )}

            {showQuickVocab && (
              <Link
                to={firstVocabTarget}
                className="group bg-bg/60 hover:bg-pill/60 border border-line hover:border-accent/50 rounded-xl p-3 no-underline transition-all flex items-start gap-3"
              >
                <span className="w-9 h-9 rounded-lg bg-accent/15 text-accent jp text-lg font-medium flex items-center justify-center shrink-0">
                  語
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold text-ink group-hover:text-accent transition-colors">
                    Kosakata N5 &amp; N4
                  </div>
                  <p className="text-[11px] text-muted mt-0.5 mb-1.5 line-clamp-2">
                    Flashcard ber-audio pelafalan Jepang + kuis pilihan ganda bolak-balik.
                  </p>
                  <span className="text-[11px] font-bold text-accent inline-flex items-center gap-1">
                    Mulai Kosakata {defaultVocabLevel.toUpperCase()} →
                  </span>
                </div>
              </Link>
            )}

            {showQuickKanji && (
              <Link
                to={firstKanjiTarget}
                className="group bg-bg/60 hover:bg-pill/60 border border-line hover:border-secondary/50 rounded-xl p-3 no-underline transition-all flex items-start gap-3"
              >
                <span className="w-9 h-9 rounded-lg bg-secondary/15 text-secondary jp text-lg font-medium flex items-center justify-center shrink-0">
                  漢
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold text-ink group-hover:text-secondary transition-colors">
                    Kanji N5, N4 &amp; JFT
                  </div>
                  <p className="text-[11px] text-muted mt-0.5 mb-1.5 line-clamp-2">
                    Ilustrasi visual, bacaan On/Kun, contoh kata &amp; kuis 3 tahap.
                  </p>
                  <span className="text-[11px] font-bold text-secondary inline-flex items-center gap-1">
                    Mulai Kanji {defaultKanjiLevel.toUpperCase()} →
                  </span>
                </div>
              </Link>
            )}
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3">
          {/* Kartu Kiri: Waktunya Ulang */}
          <div className="lg:col-span-7 bg-panel border border-line rounded-xl sm:rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5">
            {dueSummary.totalDue > 0 && dueSummary.primaryTarget ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="badge badge-soft badge-accent badge-xs font-bold">
                        Waktunya Ulang
                      </span>
                      <span className="text-[11px] text-muted">
                        Prioritas utama: <strong className="text-ink">{dueSummary.primaryTarget.label}</strong> ({dueSummary.primaryTarget.dueCount})
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-1 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-black text-accent tabular-nums leading-none">
                        {dueSummary.totalDue}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-ink">
                        materi siap diulang hari ini
                      </span>
                    </div>
                  </div>
                </div>

                {/* Chip Antrean Ulangan per Modul/Bab */}
                <div className="flex flex-wrap gap-1.5">
                  {dueSummary.targets.slice(0, 5).map((t) => (
                    <Link
                      key={t.to}
                      to={t.to}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] font-semibold text-ink no-underline transition-colors"
                    >
                      <span>{t.label}</span>
                      <span className="px-1.5 rounded-full bg-accent/15 text-accent font-bold tabular-nums">
                        {t.dueCount}
                      </span>
                    </Link>
                  ))}
                  {dueSummary.targets.length > 5 && (
                    <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium text-muted">
                      +{dueSummary.targets.length - 5} bab lainnya
                    </span>
                  )}
                </div>

                <div>
                  <Link
                    to={dueSummary.primaryTarget.to}
                    className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-2 rounded-xl bg-accent hover:opacity-90 text-white font-bold text-xs sm:text-sm no-underline transition-opacity"
                  >
                    <span>Mulai Ulang Sekarang</span>
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </Link>
                </div>
              </>
            ) : (
              <div className="flex items-stretch gap-3.5 sm:gap-4 flex-1">
                <div className="aspect-square min-w-[76px] sm:min-w-[96px] rounded-xl bg-ok/15 text-ok flex items-center justify-center shrink-0">
                  <svg className="w-8 h-8 sm:w-10 sm:h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                  </svg>
                </div>

                <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                  <div>
                    <span className="badge badge-soft badge-success badge-xs font-bold mb-1">
                      Semua Ulangan Beres
                    </span>
                    <h2 className="text-sm sm:text-base font-bold text-ink m-0">
                      Belum ada materi yang perlu diulang saat ini
                    </h2>
                    <p className="text-[11px] sm:text-xs text-muted mt-0.5 mb-0">
                      {nextDueText && dueSummary.nextFutureTarget
                        ? `Pengingat ulangan berikutnya dalam ${nextDueText} (${dueSummary.nextFutureTarget.label}).`
                        : 'Kamu bisa mempelajari materi baru di sebelah kanan atau latihan bebas kapan saja.'}
                    </p>
                  </div>

                  {dueSummary.nextFutureTarget && nextFutureTargetTo && (
                    <div>
                      <Link
                        to={nextFutureTargetTo}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
                      >
                        <span>Lihat {dueSummary.nextFutureTarget.label}</span>
                        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Kartu Kanan: Langkah Berikutnya (Cerdas, anti-buntu) */}
          <div className="lg:col-span-5 bg-panel border border-line rounded-xl sm:rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5">
            {nextStep ? (
              <>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-pill border border-line text-ink text-[11px] font-bold">
                      {nextStep.tag}
                    </span>
                    <span className="text-[11px] font-semibold text-accent truncate">{nextStep.badge}</span>
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-ink mt-0 mb-0.5 truncate">
                    {nextStep.title}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-muted m-0">{nextStep.subtitle}</p>
                </div>

                <div>
                  <Link
                    to={nextStep.to}
                    className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-2 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-bold text-xs sm:text-sm no-underline transition-colors"
                  >
                    <span>{nextStep.ctaLabel}</span>
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div>
                  <span className="badge badge-soft badge-success badge-xs font-bold mb-1">
                    Pencapaian Penuh
                  </span>
                  <h2 className="text-sm sm:text-base font-bold text-ink m-0">
                    Semua materi sudah pernah dipelajari!
                  </h2>
                  <p className="text-[11px] sm:text-xs text-muted mt-0.5 mb-0">
                    Fokus pertajam ingatan dengan latihan ulangan atau cek statistik belajarmu.
                  </p>
                </div>
                {user && (
                  <div>
                    <Link
                      to="/dashboard"
                      className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-2 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-bold text-xs sm:text-sm no-underline transition-colors"
                    >
                      <span>Buka Progres Lengkap</span>
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* Panduan Lengkap & Informasi Fitur (otomatis untuk pengguna baru, atau via ? Info & Panduan) */}
      {showGuide && (
        <section className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-bold text-ink m-0">
              Cara Belajar &amp; Fitur EnnaCard
            </h2>
            {!isNewLearner && (
              <button
                type="button"
                onClick={closeGuide}
                className="text-[11px] font-semibold text-muted hover:text-ink bg-transparent border-0 cursor-pointer p-0"
              >
                Tutup
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="bg-bg/50 border border-line rounded-xl p-2.5 flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-accent/15 text-accent text-xs font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-ink">Pilih Materi Bebas</div>
                <p className="text-[11px] text-muted m-0 mt-0.5">
                  Bebas mulai dari Hiragana, Katakana, Kosakata, atau Kanji sesuai kebutuhan belajarmu.
                </p>
              </div>
            </div>

            <div className="bg-bg/50 border border-line rounded-xl p-2.5 flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-accent/15 text-accent text-xs font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-ink">Kartu, Audio &amp; Kuis</div>
                <p className="text-[11px] text-muted m-0 mt-0.5">
                  Tersedia flashcard ber-audio Jepang, ilustrasi Kanji, latihan kata, dan kuis interaktif.
                </p>
              </div>
            </div>

            <div className="bg-bg/50 border border-line rounded-xl p-2.5 flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-accent/15 text-accent text-xs font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-ink">Pengingat Pintar &amp; Offline</div>
                <p className="text-[11px] text-muted m-0 mt-0.5">
                  Jadwal ulangan diatur otomatis sebelum lupa. Tetap bisa dipakai tanpa internet &amp; sinkron saat login.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted pt-0.5">
            <span><strong className="text-ink">N5:</strong> Tingkat Dasar</span>
            <span><strong className="text-ink">N4:</strong> Menengah Awal</span>
            <span><strong className="text-ink">JFT:</strong> Ujian Persiapan Kerja di Jepang</span>
          </div>
        </section>
      )}

      {/* 3. Semua Modul Belajar (Bebas Pilih Tanpa Urutan) */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-bold text-ink m-0 uppercase tracking-wide">
            Semua Modul Belajar
          </h2>
          <span className="text-[11px] text-muted hidden sm:inline">
            Bebas pilih materi — tiap modul memiliki mode daftar, latihan, dan kuis
          </span>
        </div>

        <div className={`grid ${moduleGridClass} gap-2.5 sm:gap-3`}>
          {/* Modul 1: Hiragana */}
          {isModuleEnabled(enabledModules, 'hiragana') && (
          <div className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5 hover:border-ok/40 transition-colors">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ok">
                  Aksara Dasar
                </span>
                <span className="text-xs font-bold text-ink tabular-nums">
                  {modules.hiragana.pctMastered}%
                </span>
              </div>

              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-ok/15 text-ok jp text-lg font-medium flex items-center justify-center shrink-0">
                  あ
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-ink m-0">Hiragana</h3>
                    {modules.hiragana.due > 0 && (
                      <span className="badge badge-soft badge-accent badge-xs font-bold tabular-nums">
                        {modules.hiragana.due} ulang
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted m-0 truncate">
                    71 tunggal &amp; 33 gabungan
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-muted tabular-nums">
                <span>Hafal kuat: {modules.hiragana.mastered}/{modules.hiragana.total}</span>
                <span>Dipelajari: {modules.hiragana.learned}</span>
              </div>
              <div className="w-full h-1.5 bg-pill rounded-full overflow-hidden">
                <div className="h-full bg-ok transition-all duration-300" style={{ width: `${modules.hiragana.pctMastered}%` }} />
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              <Link
                to="/hiragana/flashcard"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                Daftar Huruf
              </Link>
              <Link
                to="/hiragana/word"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                Latihan Kata
              </Link>
              {modules.hiragana.due > 0 && (
                <Link
                  to="/practice/hiragana?due=1"
                  className="px-2.5 py-1 rounded-lg bg-accent/15 hover:bg-accent/25 text-[11px] sm:text-xs font-bold text-accent no-underline transition-colors ml-auto"
                >
                  Ulang ({modules.hiragana.due})
                </Link>
              )}
            </div>
          </div>
          )}

          {/* Modul 2: Katakana */}
          {isModuleEnabled(enabledModules, 'katakana') && (
          <div className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5 hover:border-accent/40 transition-colors">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-accent">
                  Kata Serapan &amp; Asing
                </span>
                <span className="text-xs font-bold text-ink tabular-nums">
                  {modules.katakana.pctMastered}%
                </span>
              </div>

              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-accent/15 text-accent jp text-lg font-medium flex items-center justify-center shrink-0">
                  ア
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-ink m-0">Katakana</h3>
                    {modules.katakana.due > 0 && (
                      <span className="badge badge-soft badge-accent badge-xs font-bold tabular-nums">
                        {modules.katakana.due} ulang
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted m-0 truncate">
                    71 tunggal &amp; 33 gabungan
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-muted tabular-nums">
                <span>Hafal kuat: {modules.katakana.mastered}/{modules.katakana.total}</span>
                <span>Dipelajari: {modules.katakana.learned}</span>
              </div>
              <div className="w-full h-1.5 bg-pill rounded-full overflow-hidden">
                <div className="h-full bg-accent transition-all duration-300" style={{ width: `${modules.katakana.pctMastered}%` }} />
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              <Link
                to="/katakana/flashcard"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                Daftar Huruf
              </Link>
              <Link
                to="/katakana/word"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                Latihan Kata
              </Link>
              {modules.katakana.due > 0 && (
                <Link
                  to="/practice/katakana?due=1"
                  className="px-2.5 py-1 rounded-lg bg-accent/15 hover:bg-accent/25 text-[11px] sm:text-xs font-bold text-accent no-underline transition-colors ml-auto"
                >
                  Ulang ({modules.katakana.due})
                </Link>
              )}
            </div>
          </div>
          )}

          {/* Modul 3: Kosakata */}
          {isModuleEnabled(enabledModules, 'vocab') && (
          <div className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5 hover:border-[#e6a23c]/50 transition-colors">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#e6a23c]">
                  Kata Harian + Audio
                </span>
                <span className="text-xs font-bold text-ink tabular-nums">
                  {modules.vocab.pctMastered}%
                </span>
              </div>

              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-[#e6a23c]/15 text-[#e6a23c] jp text-lg font-medium flex items-center justify-center shrink-0">
                  語
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-ink m-0">Kosakata</h3>
                    {modules.vocab.due > 0 && (
                      <span className="badge badge-soft badge-accent badge-xs font-bold tabular-nums">
                        {modules.vocab.due} ulang
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted m-0 truncate">
                    {modules.vocab.total} kata · flashcard &amp; kuis
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-muted tabular-nums">
                <span>Hafal kuat: {modules.vocab.mastered}/{modules.vocab.total}</span>
                <span>Dipelajari: {modules.vocab.learned}</span>
              </div>
              <div className="w-full h-1.5 bg-pill rounded-full overflow-hidden">
                <div className="h-full bg-[#e6a23c] transition-all duration-300" style={{ width: `${modules.vocab.pctMastered}%` }} />
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              <Link
                to="/vocab?level=n5"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                N5 Dasar
              </Link>
              <Link
                to="/vocab?level=n4"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                N4 Lanjutan
              </Link>
            </div>
          </div>
          )}

          {/* Modul 4: Kanji */}
          {isModuleEnabled(enabledModules, 'kanji') && (
          <div className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5 hover:border-secondary/40 transition-colors">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-secondary">
                  Arti, Bacaan &amp; Ilustrasi
                </span>
                <span className="text-xs font-bold text-ink tabular-nums">
                  {modules.kanji.pctMastered}%
                </span>
              </div>

              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-secondary/15 text-secondary jp text-lg font-medium flex items-center justify-center shrink-0">
                  漢
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-ink m-0">Kanji</h3>
                    {modules.kanji.due > 0 && (
                      <span className="badge badge-soft badge-accent badge-xs font-bold tabular-nums">
                        {modules.kanji.due} ulang
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted m-0 truncate">
                    {modules.kanji.total} kanji · kuis 3 tahap
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-muted tabular-nums">
                <span>Hafal kuat: {modules.kanji.mastered}/{modules.kanji.total}</span>
                <span>Dipelajari: {modules.kanji.learned}</span>
              </div>
              <div className="w-full h-1.5 bg-pill rounded-full overflow-hidden">
                <div className="h-full bg-secondary transition-all duration-300" style={{ width: `${modules.kanji.pctMastered}%` }} />
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              <Link
                to="/kanji?level=n5"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                N5
              </Link>
              <Link
                to="/kanji?level=n4"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                N4
              </Link>
              <Link
                to="/kanji?level=jft"
                className="px-2.5 py-1 rounded-lg bg-pill hover:bg-pill-on border border-line text-[11px] sm:text-xs font-semibold text-ink no-underline transition-colors"
              >
                JFT Kerja
              </Link>
            </div>
          </div>
          )}
        </div>
      </section>

      {/* 4. Strip Sekunder: Perlu Diperkuat */}
      {weakItems.length > 0 && (
        <section className="bg-panel border border-line rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xs sm:text-sm font-bold text-ink m-0">Perlu Diperkuat</h2>
              <span className="text-[11px] text-muted hidden sm:inline">
                Materi yang masih sering salah agar cepat kamu kuasai
              </span>
            </div>
            {user && (
              <Link
                to="/dashboard"
                className="text-[11px] sm:text-xs font-bold text-accent no-underline hover:underline shrink-0"
              >
                Analisis Lengkap →
              </Link>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {weakItems.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="min-w-[132px] sm:min-w-[150px] shrink-0 bg-bg/60 hover:bg-pill/60 border border-line rounded-xl p-2.5 no-underline transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-accent truncate">{item.badge}</span>
                  <span className="badge badge-soft badge-error badge-xs font-semibold tabular-nums shrink-0">
                    {item.wrongCount}x
                  </span>
                </div>
                <div className="jp text-base font-medium text-ink truncate">{item.display}</div>
                <div className="text-[10px] font-meaning text-muted truncate">{item.subtext}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 6. Banner Sinkronisasi Tamu (non-intrusif) */}
      {!user && totals.totalLearned > 0 && supabaseEnabled && (
        <section className="bg-panel border border-accent/30 rounded-xl sm:rounded-2xl p-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shadow-xs">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-ink">
              Kamu sudah mempelajari {totals.totalLearned} materi secara lokal
            </div>
            <p className="text-[11px] text-muted m-0">
              Masuk dengan Google agar progres &amp; jadwal pengingat ulangan tetap tersimpan antar perangkat.
            </p>
          </div>
          <button
            type="button"
            onClick={onLogin}
            className="btn btn-xs sm:btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-xl font-bold px-3.5 shrink-0 cursor-pointer"
          >
            Masuk dengan Google
          </button>
        </section>
      )}
    </motion.div>
  )
}
