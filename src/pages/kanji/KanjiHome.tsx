import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { CheckCircle2, Download, Lock } from 'lucide-react'
import { SlidingTabs } from '../../components/Segmented'
import { type KanjiLevel } from '../../data/kanji'
import { useDailyXpStatus } from '../../hooks/useDailyXpStatus'
import { countKanjiQuizQuestions } from '../../lib/kanjiQuiz'
import { computeSessionXp } from '../../lib/leaderboard'
import { getDefaultKanjiLevel, isGuestChapterUnlocked } from '../../lib/learningPreferences'
import { getCachedUrlsSet, isRemoteUrl, prefetchChapterMedia } from '../../lib/mediaCache'
import { isDue } from '../../lib/srs'
import { useAuth } from '../../store/useAuth'
import { useContentStore } from '../../store/useContentStore'
import { useKanjiStore } from '../../store/useKanjiStore'
import { showToast } from '../../store/useToast'

interface KanjiHomeProps {
  onLogin?: () => void
}

export default function KanjiHome({ onLogin }: KanjiHomeProps) {
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const profile = useAuth((s) => s.profile)
  void role
  const [searchParams, setSearchParams] = useSearchParams()
  const rawLevel = searchParams.get('level')?.toLowerCase()
  const level: KanjiLevel =
    rawLevel === 'n4'
      ? 'n4'
      : rawLevel === 'jft'
        ? 'jft'
        : rawLevel === 'n5'
          ? 'n5'
          : getDefaultKanjiLevel(profile?.learningLevel)
  const setLevel = (next: KanjiLevel) => setSearchParams({ level: next })
  const navigate = useNavigate()
  const kanjiStats = useKanjiStore((s) => s.stats)
  const getChapterStats = useKanjiStore((s) => s.getChapterStats)
  const kanjiChapters = useContentStore((s) => s.kanjiChapters)
  const dailyXpStatus = useDailyXpStatus()

  const chapters = useMemo(
    () => kanjiChapters.filter((c) => c.level === level),
    [kanjiChapters, level],
  )

  const [cachedUrls, setCachedUrls] = useState<Set<string>>(() => new Set())
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null)
  const [downloadProgress, setDownloadProgress] = useState<{ done: number; total: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    const allUrls = chapters.flatMap((c) => c.items.map((k) => k.image)).filter(isRemoteUrl)
    if (allUrls.length === 0) {
      setCachedUrls(new Set())
      return
    }
    void getCachedUrlsSet(allUrls).then((set) => {
      if (!cancelled) setCachedUrls(set)
    })
    return () => {
      cancelled = true
    }
  }, [chapters])

  const handleDownloadChapter = async (chapterKey: string, chapterNum: number, urls: string[]) => {
    if (downloadingKey) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast('Perlu koneksi internet untuk mengunduh ilustrasi bab.', 'warning')
      return
    }
    setDownloadingKey(chapterKey)
    setDownloadProgress({ done: 0, total: urls.length })
    const res = await prefetchChapterMedia(urls, (done, total) => {
      setDownloadProgress({ done, total })
    })
    const updated = await getCachedUrlsSet(urls)
    setCachedUrls((prev) => {
      const next = new Set(prev)
      updated.forEach((u) => next.add(u))
      return next
    })
    setDownloadingKey(null)
    setDownloadProgress(null)

    if (res.failed === 0) {
      showToast(`Ilustrasi Bab ${chapterNum} siap digunakan offline.`, 'success')
    } else {
      showToast(`${res.cached} ilustrasi tersimpan, ${res.failed} gagal diunduh.`, 'warning')
    }
  }

  return (
    <div className="space-y-3.5">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-base-content m-0">
            Kanji
          </h1>
          <p className="text-[11px] sm:text-xs text-base-content/60 truncate m-0">
            Ilustrasi mnemonic &amp; kuis 3 tahap
          </p>
        </div>

        <SlidingTabs
          ariaLabel="Pilih Level Kanji"
          value={level}
          onChange={setLevel}
          size="sm"
          options={[
            { value: 'n5', label: 'N5' },
            { value: 'n4', label: 'N4' },
            { value: 'jft', label: 'JFT' },
          ]}
        />
      </div>

      {/* Chapters Grid */}
      {chapters.length === 0 ? (
        <div className="card bg-base-100 border border-dashed border-base-300 p-8 text-center space-y-1.5">
          <h2 className="text-sm sm:text-base font-bold m-0">
            Belum ada bab untuk {level === 'jft' ? 'JFT' : `JLPT ${level.toUpperCase()}`}
          </h2>
          <p className="text-xs text-base-content/60 max-w-md mx-auto m-0">
            Silakan pilih level lain atau tambahkan bab melalui panel admin.
          </p>
        </div>
      ) : (
        <motion.div
          key={level}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5"
        >
          {chapters.map((ch) => {
            const stats = getChapterStats(ch.items)
            const masteryPct = ch.items.length > 0 ? Math.round((stats.mastered / ch.items.length) * 100) : 0
            const dueCount = ch.items.filter((k) => {
              const s = kanjiStats[k.id]
              return Boolean(s && s.ok + s.no > 0 && isDue(s))
            }).length
            const chapterKey = `${ch.level}-${ch.chapter}`
            const imageUrls = Array.from(new Set(ch.items.map((k) => k.image).filter(isRemoteUrl)))
            const hasRemoteImages = imageUrls.length > 0
            const isAllCached = hasRemoteImages && imageUrls.every((u) => cachedUrls.has(u))
            const isDownloading = downloadingKey === chapterKey
            const unlocked = Boolean(user) || isGuestChapterUnlocked(kanjiChapters, level, ch.chapter)
            const quizQuestionCount = countKanjiQuizQuestions(ch.items)
            const bonusKey = `kanji:${ch.level.toLowerCase()}:${ch.chapter}`
            const bonusUsedToday = dailyXpStatus?.bonusChaptersToday.includes(bonusKey) ?? false
            const rewardXp = computeSessionXp('kanji', quizQuestionCount, quizQuestionCount, {
              priorCorrectToday: dailyXpStatus?.todayCorrect ?? 0,
              priorBonusesToday: dailyXpStatus?.todayBonuses ?? 0,
              skipBonus: bonusUsedToday,
            })
            const isMastered = masteryPct === 100 && ch.items.length > 0

            return (
              <div
                key={chapterKey}
                className={`card bg-base-100 border border-base-300 ${
                  unlocked ? '' : 'opacity-80'
                }`}
              >
                <div className="card-body p-3.5 justify-between gap-2.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-base-content/60">
                      <span className="font-mono uppercase">
                        Bab {ch.chapter} · {level}
                      </span>
                      <div className="flex items-center gap-1">
                        <span>{ch.items.length} Kanji</span>
                        {unlocked && hasRemoteImages && (
                          isAllCached ? (
                            <span
                              title="Ilustrasi bab sudah tersimpan offline"
                              className="text-success inline-flex items-center"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={Boolean(downloadingKey)}
                              onClick={() => void handleDownloadChapter(chapterKey, ch.chapter, imageUrls)}
                              title="Unduh ilustrasi bab untuk akses offline"
                              className="btn btn-ghost btn-xs btn-square"
                            >
                              {isDownloading && downloadProgress ? (
                                <span className="font-mono text-[9px]">
                                  {downloadProgress.done}/{downloadProgress.total}
                                </span>
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <h2 className="text-sm sm:text-base font-semibold text-base-content m-0">
                      {ch.title}
                    </h2>
                  </div>

                  <div className="space-y-2">
                    {user && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono tabular-nums font-medium truncate">
                            {masteryPct}% hafal kuat
                            {dueCount > 0 && (
                              <span className="text-error font-medium"> · {dueCount} ulang</span>
                            )}
                          </span>
                          <span
                            className={`font-mono tabular-nums shrink-0 ${
                              rewardXp === 0 
                                ? 'text-base-content/45 font-medium'
                                : 'text-primary font-semibold'
                            }`}
                          >
                            {rewardXp === 0 ? '0 XP' : `+${rewardXp} XP`}
                          </span>
                        </div>
                        <progress className="progress progress-primary h-1.5 w-full" value={masteryPct} max={100} />
                      </div>
                    )}

                    {unlocked ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/kanji/${level}/${ch.chapter}`)}
                          className="btn btn-outline border-base-300 btn-sm whitespace-nowrap"
                        >
                          Flashcard
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/kanji/${level}/${ch.chapter}?mode=quiz`)}
                          className={`btn btn-sm whitespace-nowrap tabular-nums gap-1.5 ${
                            isMastered ? 'btn-soft btn-success' : 'btn-primary'
                          }`}
                        >
                          {isMastered && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          <span>
                            {rewardXp > 0
                              ? `Quiz +${rewardXp} XP`
                              : isMastered
                                ? 'Quiz · Selesai'
                                : 'Quiz'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onLogin?.()}
                        className="btn btn-outline border-base-300 btn-sm btn-block gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Masuk untuk Membuka
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </motion.div>
      )}
    </div>
  )
}
