import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { SlidingTabs } from '../../components/Segmented'
import { type KanjiLevel } from '../../data/kanji'
import { getDefaultKanjiLevel, isGuestChapterUnlocked } from '../../lib/learningPreferences'
import { useAuth } from '../../store/useAuth'
import { useContentStore } from '../../store/useContentStore'
import { useKanjiStore } from '../../store/useKanjiStore'
import { getCachedUrlsSet, isRemoteUrl, prefetchChapterMedia } from '../../lib/mediaCache'
import { showToast } from '../../store/useToast'

interface KanjiHomeProps {
  onLogin?: () => void
}

export default function KanjiHome({ onLogin }: KanjiHomeProps) {
  const user = useAuth((s) => s.user)
  const profile = useAuth((s) => s.profile)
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
  const { getChapterStats } = useKanjiStore()
  const kanjiChapters = useContentStore((s) => s.kanjiChapters)

  const chapters = useMemo(
    () => kanjiChapters.filter((c) => c.level === level),
    [kanjiChapters, level]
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
    <div className="w-full space-y-4 sm:space-y-6">
      {/* Header & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 border-b border-line pb-3 sm:pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-ink tracking-tight">
            Flashcard Kanji
          </h1>
          <p className="hidden sm:block text-sm md:text-base text-muted mt-1">
            Pilih level (JLPT N5, JLPT N4, atau JFT) dan bab Kanji untuk mulai menghafal dengan sistem SRS.
          </p>
        </div>

        {/* Level Switcher (N5 / N4 / JFT) */}
        <SlidingTabs
          ariaLabel="Pilih Level Kanji"
          value={level}
          onChange={setLevel}
          className="flex w-full sm:w-auto sm:inline-flex items-center gap-1 sm:gap-1.5 bg-pill p-1 rounded-xl border border-line"
          indicatorClassName="bg-panel rounded-lg shadow-sm"
          buttonClassName="flex-1 sm:flex-initial px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-bold text-center"
          activeButtonClassName="text-accent"
          inactiveButtonClassName="text-muted hover:text-ink"
          options={[
            { value: 'n5', label: 'JLPT N5' },
            { value: 'n4', label: 'JLPT N4' },
            { value: 'jft', label: 'JFT' },
          ]}
        />
      </div>

      {/* Chapters Grid */}
      {chapters.length === 0 ? (
        <div className="bg-panel border border-dashed border-line rounded-2xl p-8 sm:p-12 text-center space-y-2">
          <div className="text-2xl sm:text-3xl">🈳</div>
          <h2 className="text-base sm:text-lg font-bold text-ink m-0">
            Belum ada bab untuk {level === 'jft' ? 'JFT' : `JLPT ${level.toUpperCase()}`}
          </h2>
          <p className="text-xs sm:text-sm text-muted max-w-md mx-auto m-0">
            Bab Kanji pada kategori ini masih kosong. Silakan pilih kategori level lain atau tambahkan bab melalui dashboard admin.
          </p>
        </div>
      ) : (
        <motion.div
          key={level}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          {chapters.map((ch) => {
            const stats = getChapterStats(ch.items)
            const percentLearned = Math.round((stats.learned / ch.items.length) * 100) || 0
            const chapterKey = `${ch.level}-${ch.chapter}`
            const imageUrls = Array.from(new Set(ch.items.map((k) => k.image).filter(isRemoteUrl)))
            const hasRemoteImages = imageUrls.length > 0
            const isAllCached = hasRemoteImages && imageUrls.every((u) => cachedUrls.has(u))
            const isDownloading = downloadingKey === chapterKey
            const unlocked = Boolean(user) || isGuestChapterUnlocked(kanjiChapters, level, ch.chapter)

            return (
              <div
                key={chapterKey}
                className={`bg-panel border border-line rounded-xl sm:rounded-2xl p-3.5 sm:p-5 transition-all flex flex-col justify-between gap-2.5 sm:gap-4 group shadow-sm ${
                  unlocked ? 'hover:border-accent/40' : 'opacity-85'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1 sm:mb-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="badge badge-soft badge-accent badge-sm font-bold">
                        Bab {ch.chapter}
                      </span>
                      {!unlocked && (
                        <span className="badge badge-soft badge-warning badge-xs font-bold">
                          🔒 Terkunci
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] sm:text-xs font-semibold text-muted">
                      {ch.items.length} Kanji
                    </span>
                  </div>

                  <h2 className="text-base sm:text-lg font-bold text-ink group-hover:text-accent transition-colors">
                    {ch.title}
                  </h2>
                  {ch.description && (
                    <p className="text-xs sm:text-sm text-muted mt-0.5 sm:mt-1 line-clamp-2">
                      {ch.description}
                    </p>
                  )}
                </div>

                {/* Progress & Stats */}
                <div className="space-y-2 sm:space-y-3 pt-2.5 sm:pt-3 border-t border-line/60">
                  {user && (
                    <>
                      <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-muted">
                        <span>Dipelajari: {stats.learned}/{ch.items.length}</span>
                        <span>Akurasi: {stats.accuracy}%</span>
                      </div>

                      <div className="w-full bg-pill rounded-full h-1.5 sm:h-2 overflow-hidden border border-line/40">
                        <div
                          className="bg-accent h-full transition-all duration-300"
                          style={{ width: `${percentLearned}%` }}
                        />
                      </div>
                    </>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-0.5 sm:pt-1">
                    {unlocked ? (
                      <>
                        {hasRemoteImages &&
                          (isAllCached ? (
                            <span
                              title="Semua ilustrasi bab ini sudah tersimpan di perangkat"
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-success/10 border border-success/30 text-success text-[11px] sm:text-xs font-bold shrink-0"
                            >
                              <span>✓ Offline</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={Boolean(downloadingKey)}
                              onClick={() => void handleDownloadChapter(chapterKey, ch.chapter, imageUrls)}
                              title="Unduh ilustrasi bab ini agar tetap tampil saat offline"
                              className="px-3 py-2 sm:py-2.5 rounded-xl border border-line bg-pill hover:border-accent/50 text-ink font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
                            >
                              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                              </svg>
                              <span>
                                {isDownloading && downloadProgress
                                  ? `${downloadProgress.done}/${downloadProgress.total}`
                                  : 'Unduh'}
                              </span>
                            </button>
                          ))}
                        <button
                          type="button"
                          onClick={() => navigate(`/kanji/${level}/${ch.chapter}`)}
                          className="flex-1 sm:flex-initial px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-accent hover:opacity-90 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-opacity"
                        >
                          <span>Mulai Belajar</span>
                          <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onLogin?.()}
                        className="w-full sm:w-auto px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>Masuk untuk Membuka</span>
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
