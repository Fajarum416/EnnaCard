import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useNowTick } from '../../hooks/useNowTick'
import { SlidingTabs } from '../../components/Segmented'
import { SessionXpBadge } from '../../components/SessionXpBadge'
import { type KanjiItem, type KanjiLevel } from '../../data/kanji'
import { isGuestChapterUnlocked } from '../../lib/learningPreferences'
import { useAuth } from '../../store/useAuth'
import { useContentStore } from '../../store/useContentStore'
import { useKanjiStore } from '../../store/useKanjiStore'
import { recordKanjiAnswersBatch, queueKanjiSession } from '../../lib/sync'
import { createResponseTimer } from '../../lib/responseTimer'
import { scheduleFsrsReminderNotification } from '../../lib/notifications'
import { gradeObjectiveResponse } from '../../lib/fsrs'
import { buildDueFlashcardQueue } from '../../lib/fsrsQueue'
import { getNextDueInfo } from '../../lib/fsrsReminder'
import { bumpRating, bumpScorePair, createEmptyRatings, type SessionDetails } from '../../lib/sessionDetails'
import { sortDeckBySRS } from '../../lib/srs'
import { setQuizLeaveGuard } from '../../lib/quizNavigationGuard'
import { pickQuizSticker } from '../../lib/stickers'
import { useStickerStore } from '../../store/useStickerStore'
import {
  buildKanjiQuizPlan,
  type KanjiChoiceDirection,
  type KanjiQuizPlan,
  type KanjiQuizStage,
} from '../../lib/kanjiQuiz'
import { getKanjiDisplaySize } from '../../lib/cardTextSize'
import {
  fireQuizConfetti,
  playQuizWinSound,
  playStageCompleteSound,
  stopJapaneseSpeech,
} from '../../lib/quizFeedback'
import { KanjiStageStepper } from '../../components/kanji/KanjiStageStepper'
import { KanjiStageTransition } from '../../components/kanji/KanjiStageTransition'
import { KanjiMatchStage } from '../../components/kanji/KanjiMatchStage'
import { KanjiChoiceStage } from '../../components/kanji/KanjiChoiceStage'
import { KanjiCompoundStage } from '../../components/kanji/KanjiCompoundStage'
import { KanjiCorrectOverlay } from '../../components/kanji/KanjiCorrectOverlay'
import { CachedImage } from '../../components/CachedImage'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { ConfirmModal } from '../../components/ui/Primitives'
import { prefetchChapterMedia } from '../../lib/mediaCache'

type PracticeMode = 'flashcard' | 'quiz'

export default function KanjiPractice({ onLogin }: { onLogin?: () => void }) {
  const user = useAuth((s) => s.user)
  const authLoading = useAuth((s) => s.loading)
  const { level = 'n5', chapter = '1' } = useParams<{ level: string; chapter: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const chapterNum = parseInt(chapter, 10) || 1
  const lower = level.toLowerCase()
  const validLevel: KanjiLevel = lower === 'n4' ? 'n4' : lower === 'jft' ? 'jft' : 'n5'
  const backUrl = `/kanji?level=${validLevel}`

  const kanjiChapters = useContentStore((s) => s.kanjiChapters)
  const chapterData = useMemo(
    () => kanjiChapters.find((c) => c.level === validLevel && c.chapter === chapterNum),
    [kanjiChapters, validLevel, chapterNum]
  )

  const [items, setItems] = useState<KanjiItem[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [practiceMode, setPracticeMode] = useState<PracticeMode>(() =>
    new URLSearchParams(location.search).get('mode') === 'quiz' ? 'quiz' : 'flashcard',
  )
  const [quizPlan, setQuizPlan] = useState<KanjiQuizPlan | null>(null)
  const [activeStage, setActiveStage] = useState<KanjiQuizStage>('match')
  const [transitionNextStage, setTransitionNextStage] = useState<KanjiQuizStage | null>(null)
  const [matchRoundIdx, setMatchRoundIdx] = useState(0)
  const [choiceIdx, setChoiceIdx] = useState(0)
  const [compoundIdx, setCompoundIdx] = useState(0)
  const [isQuizComplete, setIsQuizComplete] = useState(false)
  const [isDueOnlyQuiz, setIsDueOnlyQuiz] = useState(false)
  const [isMistakeDrill, setIsMistakeDrill] = useState(false)
  const [quizMistakes, setQuizMistakes] = useState<KanjiItem[]>([])
  const [pendingNavTarget, setPendingNavTarget] = useState<string | null>(null)
  const [confirmExitAction, setConfirmExitAction] = useState<'flashcard' | 'back' | 'navigate' | null>(null)
  const [sessionCorrect, setSessionCorrect] = useState(0)
  const [sessionIncorrect, setSessionIncorrect] = useState(0)
  const [correctPulseKey, setCorrectPulseKey] = useState(0)

  const sessionCorrectRef = useRef(sessionCorrect)
  const sessionIncorrectRef = useRef(sessionIncorrect)
  const isMistakeDrillRef = useRef(isMistakeDrill)
  const startedAtRef = useRef(Date.now())
  const responseTimerRef = useRef(createResponseTimer())
  const sessionDetailsRef = useRef<SessionDetails>({ mode: 'quiz', stages: {}, directions: {}, ratings: createEmptyRatings() })
  const sessionSavedRef = useRef(false)
  const celebratedRef = useRef(false)
  const pendingKanjiOutcomesRef = useRef<
    Map<string, { item: KanjiItem; hadMistake: boolean; totalElapsedMs: number; attempts: number }>
  >(new Map())

  useEffect(() => {
    sessionCorrectRef.current = sessionCorrect
    sessionIncorrectRef.current = sessionIncorrect
    isMistakeDrillRef.current = isMistakeDrill
  }, [sessionCorrect, sessionIncorrect, isMistakeDrill])

  useEffect(() => {
    if (!chapterData || !navigator.onLine) return
    const urls = chapterData.items
      .map((item) => item.image)
      .filter((url): url is string => Boolean(url))
    if (urls.length > 0) {
      void prefetchChapterMedia(urls)
    }
  }, [chapterData])

  const flushSession = useCallback(() => {
    if (sessionSavedRef.current || isMistakeDrillRef.current) return
    const total = sessionCorrectRef.current + sessionIncorrectRef.current
    if (total > 0) {
      sessionSavedRef.current = true
      // Hitung & simpan pembaruan FSRS Kanji dalam 1 batch hanya setelah siswa menuntaskan seluruh tahapan kuis
      if (pendingKanjiOutcomesRef.current.size > 0) {
        const levelUpper = validLevel.toUpperCase()
        const batch = Array.from(pendingKanjiOutcomesRef.current.values()).map((outcome) => {
          const isCorrect = !outcome.hadMistake
          const avgElapsedMs =
            outcome.attempts > 0 ? Math.round(outcome.totalElapsedMs / outcome.attempts) : undefined
          const finalRating = gradeObjectiveResponse(isCorrect, avgElapsedMs)
          return {
            kanjiId: outcome.item.id,
            level: levelUpper,
            chapter: chapterNum,
            correct: isCorrect,
            rating: finalRating,
          }
        })
        void recordKanjiAnswersBatch(batch)
        void scheduleFsrsReminderNotification(true)
      }
      void queueKanjiSession({
        level: validLevel.toUpperCase(),
        chapter: chapterNum,
        totalCards: total,
        correctCards: sessionCorrectRef.current,
        durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        startedAt: new Date(startedAtRef.current).toISOString(),
        details: sessionDetailsRef.current,
      })
    }
  }, [validLevel, chapterNum])

  const totalReviewed = sessionCorrect + sessionIncorrect
  const accuracy = totalReviewed > 0 ? Math.round((sessionCorrect / totalReviewed) * 100) : 0
  const quizInProgress = practiceMode === 'quiz' && !isQuizComplete && totalReviewed > 0

  useEffect(() => {
    if (practiceMode === 'quiz' && isQuizComplete) {
      flushSession()
      if (!celebratedRef.current) {
        celebratedRef.current = true
        fireQuizConfetti(accuracy)
        playQuizWinSound()
      }
    }
  }, [practiceMode, isQuizComplete, flushSession, accuracy])

  const initQuizPlan = useCallback((deck: KanjiItem[], allItems: KanjiItem[]) => {
    const plan = buildKanjiQuizPlan(deck, allItems)
    setQuizPlan(plan)
    setActiveStage(plan.stages[0] ?? 'choice')
    setTransitionNextStage(null)
    setMatchRoundIdx(0)
    setChoiceIdx(0)
    setCompoundIdx(0)
    sessionDetailsRef.current = {
      mode: 'quiz',
      stages: {},
      directions: {},
      ratings: createEmptyRatings(),
    }
    pendingKanjiOutcomesRef.current = new Map()
    celebratedRef.current = false
  }, [])

  // Initialize or reset items only when route/chapter/query changes (ignore background content store ref refreshes)
  const initializedSessionKeyRef = useRef('')
  useEffect(() => {
    if (!chapterData) return
    const sessionKey = `${validLevel}:${chapterNum}:${location.key}:${location.search}`
    if (initializedSessionKeyRef.current === sessionKey) return
    initializedSessionKeyRef.current = sessionKey

    const params = new URLSearchParams(location.search)
    const targetMode: PracticeMode = params.get('mode') === 'quiz' ? 'quiz' : 'flashcard'
    const onlyDue = targetMode === 'quiz' && params.get('due') === '1'
    const currentStats = useKanjiStore.getState().stats
    const sorted = onlyDue
      ? buildDueFlashcardQueue(chapterData.items, currentStats, Date.now(), Math.random, true)
      : sortDeckBySRS(chapterData.items, currentStats)
    setItems(targetMode === 'quiz' ? sorted : chapterData.items)
    setPracticeMode(targetMode)
    setIsDueOnlyQuiz(onlyDue)
    setIsMistakeDrill(false)
    isMistakeDrillRef.current = false
    setCurrentIndex(0)
    setIsFlipped(false)
    initQuizPlan(sorted, chapterData.items)
    setIsQuizComplete(false)
    setQuizMistakes([])
    setConfirmExitAction(null)
    setSessionCorrect(0)
    setSessionIncorrect(0)
    startedAtRef.current = Date.now()
    responseTimerRef.current.reset()
    sessionSavedRef.current = false
  }, [chapterData, validLevel, chapterNum, initQuizPlan, location.key, location.search])

  const kanjiStats = useKanjiStore((s) => s.stats)
  const stickerRules = useStickerStore((s) => s.rules)
  const currentItem: KanjiItem | undefined = items[currentIndex]
  const totalCards = items.length
  const nowTick = useNowTick(isQuizComplete, 15_000)
  const nextDueInfo = useMemo(
    () => (chapterData ? getNextDueInfo(chapterData.items, kanjiStats, nowTick) : null),
    [chapterData, kanjiStats, nowTick],
  )
  const [failedStickerUrl, setFailedStickerUrl] = useState<string | null>(null)
  const rawQuizStickerUrl = useMemo(() => {
    if (!isQuizComplete || practiceMode !== 'quiz') return null
    return pickQuizSticker(stickerRules, {
      correct: sessionCorrect,
      wrong: sessionIncorrect,
      accuracy,
    })
  }, [isQuizComplete, practiceMode, stickerRules, sessionCorrect, sessionIncorrect, accuracy])
  const quizStickerUrl = rawQuizStickerUrl && rawQuizStickerUrl !== failedStickerUrl ? rawQuizStickerUrl : null

  useEffect(() => {
    responseTimerRef.current.reset()
  }, [activeStage, matchRoundIdx, choiceIdx, compoundIdx, transitionNextStage, practiceMode])

  // Jeda otomatis timer respon ketika pengguna berpindah tab/aplikasi atau layar mati
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) responseTimerRef.current.pause()
      else responseTimerRef.current.resume()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const handleNext = useCallback(() => {
    setIsFlipped(false)
    setCurrentIndex((prev) => (prev + 1 < totalCards ? prev + 1 : 0))
  }, [totalCards])

  const handlePrev = useCallback(() => {
    setIsFlipped(false)
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : totalCards - 1))
  }, [totalCards])

  const applyModeChange = (mode: PracticeMode) => {
    if (chapterData) {
      const currentStats = useKanjiStore.getState().stats
      const sorted = sortDeckBySRS(chapterData.items, currentStats)
      setItems(mode === 'quiz' ? sorted : chapterData.items)
      initQuizPlan(sorted, chapterData.items)
    }

    setPracticeMode(mode)
    setIsDueOnlyQuiz(false)
    setIsMistakeDrill(false)
    isMistakeDrillRef.current = false
    setCurrentIndex(0)
    setIsFlipped(false)
    setConfirmExitAction(null)
    setIsQuizComplete(false)
    setQuizMistakes([])
    setSessionCorrect(0)
    setSessionIncorrect(0)
    startedAtRef.current = Date.now()
    responseTimerRef.current.reset()
    sessionSavedRef.current = false
  }

  const handleModeChange = (mode: PracticeMode) => {
    if (mode === practiceMode) return
    if (mode === 'flashcard' && quizInProgress) {
      setConfirmExitAction('flashcard')
      return
    }
    applyModeChange(mode)
  }

  const handleBackClick = (e: React.MouseEvent) => {
    if (quizInProgress) {
      e.preventDefault()
      setConfirmExitAction('back')
    }
  }

  const handleConfirmExit = () => {
    const action = confirmExitAction
    const target = pendingNavTarget
    setConfirmExitAction(null)
    setPendingNavTarget(null)
    if (action === 'flashcard') {
      applyModeChange('flashcard')
    } else if (action === 'back') {
      navigate(backUrl)
    } else if (action === 'navigate' && target) {
      navigate(target)
    }
  }

  useEffect(() => {
    if (!quizInProgress) {
      setQuizLeaveGuard(null)
      return
    }
    setQuizLeaveGuard((targetTo) => {
      setPendingNavTarget(targetTo)
      setConfirmExitAction('navigate')
      return true
    })
    return () => setQuizLeaveGuard(null)
  }, [quizInProgress])

  const handleRestartQuiz = (onlyMistakes: boolean) => {
    if (!chapterData) return
    const currentStats = useKanjiStore.getState().stats
    const useMistakes = onlyMistakes && quizMistakes.length > 0
    const nextDeck = useMistakes ? quizMistakes : chapterData.items
    const sorted = sortDeckBySRS(nextDeck, currentStats)
    setItems(sorted)
    initQuizPlan(sorted, chapterData.items)
    setIsDueOnlyQuiz(false)
    setIsMistakeDrill(useMistakes)
    isMistakeDrillRef.current = useMistakes
    setCurrentIndex(0)
    setIsFlipped(false)
    setIsQuizComplete(false)
    setQuizMistakes([])
    setSessionCorrect(0)
    setSessionIncorrect(0)
    startedAtRef.current = Date.now()
    sessionSavedRef.current = false
  }

  const recordStageItemResult = useCallback(
    (
      stage: KanjiQuizStage,
      item: KanjiItem,
      isCorrect: boolean,
      recordToStats: boolean = true,
      showOverlay: boolean = true,
      direction?: KanjiChoiceDirection,
    ) => {
      if (isCorrect && showOverlay) {
        setCorrectPulseKey((k) => k + 1)
      }
      if (!recordToStats) return
      const rawElapsedMs = responseTimerRef.current.getElapsedMs()
      responseTimerRef.current.reset()
      // Kompensasi interaksi fisik merangkai beberapa kepingan pada tahap Rangkai Kata
      const elapsedMs = stage === 'compound' ? Math.round(rawElapsedMs * 0.65) : rawElapsedMs
      const rating = gradeObjectiveResponse(isCorrect, elapsedMs)

      const prevDetails = sessionDetailsRef.current
      const prevStages = prevDetails.stages ?? {}
      const prevDirs = prevDetails.directions ?? {}
      sessionDetailsRef.current = {
        ...prevDetails,
        mode: 'quiz',
        stages: {
          ...prevStages,
          [stage]: bumpScorePair(prevStages[stage], isCorrect),
        },
        directions: direction
          ? { ...prevDirs, [direction]: bumpScorePair(prevDirs[direction], isCorrect) }
          : prevDirs,
        ratings: bumpRating(prevDetails.ratings ?? createEmptyRatings(), rating),
      }

      // Tahan hasil per huruf Kanji di memori sampai seluruh kuis tuntas (commit FSRS terjadi di flushSession)
      const prevOutcome = pendingKanjiOutcomesRef.current.get(item.id)
      pendingKanjiOutcomesRef.current.set(item.id, {
        item,
        hadMistake: (prevOutcome?.hadMistake ?? false) || !isCorrect,
        totalElapsedMs: (prevOutcome?.totalElapsedMs ?? 0) + elapsedMs,
        attempts: (prevOutcome?.attempts ?? 0) + 1,
      })

      if (isCorrect) {
        setSessionCorrect((c) => c + 1)
      } else {
        setSessionIncorrect((c) => c + 1)
        setQuizMistakes((prev) => (prev.some((k) => k.id === item.id) ? prev : [...prev, item]))
      }
    },
    [],
  )

  const advanceToNextStage = useCallback(
    (finishedStage: KanjiQuizStage) => {
      if (!quizPlan) {
        setIsQuizComplete(true)
        return
      }
      const idx = quizPlan.stages.indexOf(finishedStage)
      const next = idx >= 0 ? quizPlan.stages[idx + 1] : undefined
      if (!next) {
        setIsQuizComplete(true)
        return
      }
      playStageCompleteSound()
      setTransitionNextStage(next)
    },
    [quizPlan],
  )

  useEffect(() => {
    return () => stopJapaneseSpeech()
  }, [])

  // Keyboard navigation (Flashcard mode + Exit modal)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return

      if (confirmExitAction !== null) {
        if (e.key === 'Escape') {
          setConfirmExitAction(null)
        }
        return
      }

      if (practiceMode !== 'flashcard') return

      if (e.key === 'ArrowRight') {
        e.preventDefault()
        handleNext()
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handlePrev()
        return
      }
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        setIsFlipped((f) => !f)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleNext, handlePrev, practiceMode, confirmExitAction])

  if (!chapterData || chapterData.items.length === 0) {
    return (
      <div className="w-full max-w-md mx-auto text-center py-12 space-y-3">
        <h2 className="text-lg font-bold text-base-content m-0">Bab Kanji Tidak Ditemukan</h2>
        <p className="text-xs text-base-content/65 m-0">Data Kanji untuk level {validLevel.toUpperCase()} Bab {chapterNum} belum tersedia.</p>
        <button
          type="button"
          onClick={() => navigate(backUrl)}
          className="btn btn-outline border-base-300 btn-sm"
        >
          Kembali ke Daftar Bab
        </button>
      </div>
    )
  }

  if (!authLoading && !user && !isGuestChapterUnlocked(kanjiChapters, validLevel, chapterNum)) {
    return (
      <div className="w-full max-w-md mx-auto card bg-base-100 border border-base-300 my-10">
        <div className="card-body p-5 text-center gap-3">
          <div className="text-3xl">🔒</div>
          <h2 className="text-lg font-bold text-base-content m-0">Bab Terkunci di Mode Tamu</h2>
          <p className="text-xs sm:text-sm text-base-content/65 m-0 leading-relaxed">
            Mode Tamu hanya membuka Bab 1 tiap level Kanji. Masuk dengan akun Google untuk membuka{' '}
            <strong className="text-base-content">{chapterData.title}</strong> dan menyimpan progres belajarmu.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
            {onLogin && (
              <button
                type="button"
                onClick={onLogin}
                className="btn btn-primary btn-sm w-full sm:w-auto"
              >
                Masuk dengan Google
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(backUrl)}
              className="btn btn-outline border-base-300 btn-sm w-full sm:w-auto"
            >
              Kembali ke Daftar Bab
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      <KanjiCorrectOverlay triggerKey={correctPulseKey} />
      {/* Compact Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Link
            to={backUrl}
            onClick={handleBackClick}
            className="btn btn-outline border-base-300 btn-square btn-sm shrink-0 no-underline"
            aria-label="Kembali ke Daftar Bab"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-base-content leading-tight truncate m-0">
              {chapterData.title}
            </h1>
            <p className="text-[10px] uppercase font-mono text-base-content/60 m-0">
              {validLevel} · Bab {chapterNum}
            </p>
          </div>
        </div>

        <SlidingTabs
          ariaLabel="Mode Latihan Kanji"
          value={practiceMode}
          onChange={handleModeChange}
          size="sm"
          options={[
            { value: 'flashcard', label: 'Flashcard' },
            { value: 'quiz', label: 'Quiz' },
          ]}
        />
      </div>

      {practiceMode === 'quiz' && isQuizComplete ? (
        /* Layar Selesai Kuis */
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          className="card bg-base-100 border border-base-300"
        >
          <div className="card-body p-5 gap-4 text-center">
            <div className="space-y-0.5">
              <h2 className="text-lg font-bold text-base-content m-0">Quiz Selesai!</h2>
              <p className="text-xs text-base-content/60 m-0">
                Telah menyelesaikan Quiz Kanji {chapterData.title}.
              </p>
            </div>

            {quizStickerUrl && (
              <motion.div
                initial={{ scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                className="flex justify-center"
              >
                <img
                  src={quizStickerUrl}
                  alt="Stiker hasil Quiz Kanji"
                  onError={() => setFailedStickerUrl(quizStickerUrl)}
                  className="w-20 h-20 rounded-box object-contain"
                />
              </motion.div>
            )}

            <div className="stats stats-horizontal bg-base-200 border border-base-300 w-full">
              <div className="stat py-2 px-2 place-items-center">
                <div className="stat-title text-[10px]">Benar</div>
                <div className="stat-value text-success text-lg font-mono tabular-nums">{sessionCorrect}</div>
              </div>
              <div className="stat py-2 px-2 place-items-center">
                <div className="stat-title text-[10px]">Salah</div>
                <div className="stat-value text-error text-lg font-mono tabular-nums">{sessionIncorrect}</div>
              </div>
              <div className="stat py-2 px-2 place-items-center">
                <div className="stat-title text-[10px]">Akurasi</div>
                <div className="stat-value text-primary text-lg font-mono tabular-nums">{accuracy}%</div>
              </div>
            </div>

            {isMistakeDrill ? (
              <div role="status" className="alert alert-warning alert-soft py-2 px-3 text-xs text-center flex justify-center">
                <span>Latihan perbaikan: tidak mengubah jadwal dan tidak mendapat XP.</span>
              </div>
            ) : (
              <SessionXpBadge module="kanji" totalCards={totalReviewed} correctCards={sessionCorrect} />
            )}

            {nextDueInfo && (
              <div className="alert alert-info alert-soft py-2 px-3 text-xs flex justify-center text-center">
                <span>
                  Review berikutnya dalam <strong className="font-mono">{nextDueInfo.label}</strong>
                </span>
              </div>
            )}

            {quizMistakes.length > 0 && (
              <div className="space-y-2 text-left border-t border-base-300 pt-3">
                <h3 className="text-xs font-semibold text-base-content m-0">
                  Kanji yang Masih Salah ({quizMistakes.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {quizMistakes.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg bg-error/10 border border-error/25 p-2.5 flex items-center gap-2.5"
                    >
                      <div className="text-xl font-bold text-base-content font-jp shrink-0 min-w-8 text-center">
                        {item.kanji}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-error truncate">{item.meaning}</div>
                        <div className="text-[11px] text-base-content/65 truncate">
                          On: {item.onyomi || '-'} · Kun: {item.kunyomi || '-'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {quizMistakes.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleRestartQuiz(true)}
                  className="btn btn-primary btn-sm"
                >
                  Ulangi yang Salah ({quizMistakes.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRestartQuiz(false)}
                className="btn btn-outline border-base-300 btn-sm"
              >
                Ulangi Semua
              </button>
              <Link
                to={backUrl}
                className="btn btn-outline border-base-300 btn-sm no-underline"
              >
                Daftar Bab
              </Link>
            </div>
          </div>
        </motion.div>
      ) : practiceMode === 'quiz' && isDueOnlyQuiz && quizPlan && quizPlan.stages.length === 0 ? (
        /* Layar Kosong Ketika Semua Kanji Jatuh Tempo Sudah Selesai */
        <div className="card bg-base-100 border border-base-300">
          <div className="card-body p-6 text-center items-center gap-3">
            <div className="text-3xl">🎉</div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-base-content m-0">Semua Kanji Jatuh Tempo Selesai!</h2>
              <p className="text-xs text-base-content/65 max-w-md mx-auto m-0">
                Tidak ada Kanji di {chapterData.title} yang perlu diulang saat ini.
              </p>
            </div>
            {nextDueInfo && (
              <div className="alert alert-info alert-soft py-2 px-3 text-xs flex justify-center text-center">
                <span>
                  Jadwal review berikutnya dalam <strong className="font-mono">{nextDueInfo.label}</strong>
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleRestartQuiz(false)}
                className="btn btn-primary btn-sm"
              >
                Mulai Quiz 1 Bab Penuh
              </button>
              <Link
                to={backUrl}
                className="btn btn-outline border-base-300 btn-sm no-underline"
              >
                Daftar Bab
              </Link>
            </div>
          </div>
        </div>
      ) : practiceMode === 'quiz' && quizPlan ? (
        /* Mode Kuiz Bertahap 3-Tahap */
        <div className="space-y-3 overflow-x-clip">
          {isMistakeDrill && (
            <div role="status" className="alert alert-warning alert-soft py-2 px-3 text-xs text-center flex justify-center">
              <span>Latihan perbaikan: tidak mengubah jadwal dan tidak mendapat XP.</span>
            </div>
          )}
          {isDueOnlyQuiz && (
            <div role="alert" className="alert alert-info alert-soft py-2 px-3 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold">
                Ulang Jatuh Tempo ({quizPlan.choiceItems.length} Kanji)
              </span>
              <button
                type="button"
                onClick={() => handleRestartQuiz(false)}
                className="btn btn-ghost btn-xs underline"
              >
                Latih 1 Bab Penuh
              </button>
            </div>
          )}
          {(() => {
            const totalUnits =
              quizPlan.matchRounds.length +
              quizPlan.choiceItems.length +
              quizPlan.compoundQuestions.length
            const completedUnits =
              (activeStage === 'match'
                ? matchRoundIdx
                : activeStage === 'choice'
                  ? quizPlan.matchRounds.length + choiceIdx
                  : quizPlan.matchRounds.length + quizPlan.choiceItems.length + compoundIdx)

            const stageProgressLabel =
              activeStage === 'match'
                ? `Papan ${matchRoundIdx + 1}/${quizPlan.matchRounds.length}`
                : activeStage === 'choice'
                  ? `Soal ${choiceIdx + 1}/${quizPlan.choiceItems.length}`
                  : `Rangkai ${compoundIdx + 1}/${quizPlan.compoundQuestions.length}`

            return (
              <KanjiStageStepper
                stages={quizPlan.stages}
                activeStage={transitionNextStage ?? activeStage}
                stageProgressLabel={stageProgressLabel}
                overallProgress={totalUnits > 0 ? completedUnits / totalUnits : 0}
                accuracy={accuracy}
              />
            )
          })()}

          {transitionNextStage ? (
            <KanjiStageTransition
              nextStage={transitionNextStage}
              stageNumber={quizPlan.stages.indexOf(transitionNextStage) + 1}
              totalStages={quizPlan.stages.length}
              onContinue={() => {
                setActiveStage(transitionNextStage)
                setTransitionNextStage(null)
              }}
            />
          ) : activeStage === 'match' && quizPlan.matchRounds[matchRoundIdx] ? (
            <KanjiMatchStage
              round={quizPlan.matchRounds[matchRoundIdx]}
              roundIndex={matchRoundIdx}
              onResult={(item, isCorrect, isFirstAttempt) => {
                recordStageItemResult('match', item, isCorrect, isFirstAttempt, false)
              }}
              onBoardSolved={() => {
                setCorrectPulseKey((k) => k + 1)
              }}
              onRoundComplete={() => {
                if (matchRoundIdx + 1 < quizPlan.matchRounds.length) {
                  setMatchRoundIdx((prev) => prev + 1)
                } else {
                  advanceToNextStage('match')
                }
              }}
            />
          ) : activeStage === 'choice' && quizPlan.choiceItems[choiceIdx] ? (
            <KanjiChoiceStage
              item={quizPlan.choiceItems[choiceIdx]}
              pool={chapterData.items}
              itemIndex={choiceIdx}
              totalItems={quizPlan.choiceItems.length}
              onResult={(item, isCorrect, direction) => {
                recordStageItemResult('choice', item, isCorrect, true, true, direction)
              }}
              onNext={() => {
                if (choiceIdx + 1 < quizPlan.choiceItems.length) {
                  setChoiceIdx((prev) => prev + 1)
                } else {
                  advanceToNextStage('choice')
                }
              }}
            />
          ) : activeStage === 'compound' && quizPlan.compoundQuestions[compoundIdx] ? (
            <KanjiCompoundStage
              question={quizPlan.compoundQuestions[compoundIdx]}
              onResult={(item, isCorrect) => {
                recordStageItemResult('compound', item, isCorrect, true)
              }}
              onNext={() => {
                if (compoundIdx + 1 < quizPlan.compoundQuestions.length) {
                  setCompoundIdx((prev) => prev + 1)
                } else {
                  setIsQuizComplete(true)
                }
              }}
            />
          ) : null}
        </div>
      ) : (
        <div className="w-full max-w-xl mx-auto min-h-[calc(100dvh-180px)] flex flex-col justify-center gap-3 pb-2">
          {/* Kanji Flashcard */}
          <div className="flip-3d-scene w-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${currentItem?.id ?? 'none'}-${currentIndex}-${sessionCorrect + sessionIncorrect}`}
                initial={{ opacity: 0, x: 24, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                role="button"
                tabIndex={0}
                onClick={() => setIsFlipped(!isFlipped)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault()
                    setIsFlipped(!isFlipped)
                  }
                }}
                className={`relative w-full h-[360px] sm:h-[400px] card bg-base-100 border select-none transition-colors cursor-pointer overflow-hidden ${
                  isFlipped ? 'border-primary/50' : 'border-base-300 hover:border-primary/40'
                }`}
              >
                <div className="card-body p-4 sm:p-6 justify-between text-center h-full">
                  {/* Top Bar */}
                  <div className="flex items-center justify-between text-[11px] text-base-content/60 shrink-0">
                    <span className="badge badge-soft badge-primary badge-xs font-semibold">
                      {validLevel.toUpperCase()}
                    </span>
                    <span className="font-mono font-bold text-base-content tabular-nums">
                      {currentIndex + 1}<span className="font-normal text-base-content/55">/{totalCards}</span>
                    </span>
                    <span>{isFlipped ? 'Arti & Bacaan' : 'Ketuk untuk balik'}</span>
                  </div>

                  {/* 3D Flipping Content */}
                  <div className="flip-3d-scene w-full flex-1 min-h-0 flex items-center justify-center overflow-hidden">
                    <div
                      className={`grid [grid-template-areas:'stack'] place-items-center w-full h-full transition-transform duration-500 flip-3d-inner ${
                        isFlipped ? 'is-flipped' : ''
                      }`}
                    >
                      {/* Front */}
                      <div
                        aria-hidden={isFlipped}
                        className={`[grid-area:stack] flip-3d-face flex flex-col items-center justify-center w-full px-2 ${
                          isFlipped ? 'flip-3d-face-hidden' : ''
                        }`}
                      >
                        <div className={`${getKanjiDisplaySize(currentItem?.kanji)} font-jp text-7xl sm:text-8xl font-bold text-base-content leading-none`}>
                          {currentItem?.kanji}
                        </div>
                      </div>

                      {/* Back */}
                      <div
                        aria-hidden={!isFlipped}
                        className={`[grid-area:stack] flip-3d-face-back flex flex-col items-center justify-center space-y-2.5 w-full px-1 overflow-y-auto max-h-full ${
                          !isFlipped ? 'flip-3d-face-hidden' : ''
                        }`}
                      >
                        <div className={`grid ${currentItem?.image ? 'grid-cols-12' : 'grid-cols-1'} gap-3 items-center w-full text-left`}>
                          {currentItem?.image && (
                            <div className="col-span-4">
                              <CachedImage
                                src={currentItem.image}
                                alt={`Ilustrasi ${currentItem.kanji}`}
                                className="w-full h-20 sm:h-24 rounded-box object-cover border border-base-300 bg-base-200"
                              />
                            </div>
                          )}
                          <div className={`${currentItem?.image ? 'col-span-8' : 'col-span-1 text-center'} space-y-1 min-w-0`}>
                            <div className={`flex items-baseline gap-2 flex-wrap ${currentItem?.image ? '' : 'justify-center'}`}>
                              <span className="text-2xl sm:text-3xl font-bold font-jp text-base-content">
                                {currentItem?.kanji}
                              </span>
                              <span className="text-base sm:text-lg font-bold text-primary leading-snug">
                                {currentItem?.meaning}
                              </span>
                            </div>
                            <div className={`flex flex-wrap gap-1.5 text-[11px] ${currentItem?.image ? '' : 'justify-center'}`}>
                              <span className="badge badge-soft badge-neutral badge-sm gap-1 font-normal">
                                <span className="font-semibold text-base-content/60">On:</span>
                                <span className="font-jp">{currentItem?.onyomi || '-'}</span>
                              </span>
                              <span className="badge badge-soft badge-neutral badge-sm gap-1 font-normal">
                                <span className="font-semibold text-base-content/60">Kun:</span>
                                <span className="font-jp">{currentItem?.kunyomi || '-'}</span>
                              </span>
                            </div>
                          </div>
                        </div>

                        {currentItem?.mnemonic && (
                          <div className="w-full rounded-box bg-base-200 p-2.5 text-[11px] sm:text-xs text-base-content/75 text-left">
                            {currentItem.mnemonic}
                          </div>
                        )}

                        {currentItem?.examples && currentItem.examples.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 w-full text-left">
                            {currentItem.examples.slice(0, 2).map((ex, idx) => (
                              <div key={idx} className="px-2.5 py-1.5 rounded-box bg-base-200/70 text-[11px]">
                                <span className="font-bold font-jp">{ex.word}</span>{' '}
                                <span className="text-base-content/60 font-jp">({ex.reading})</span>
                                <p className="text-primary font-medium m-0 truncate">{ex.meaning}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrev}
              className="btn btn-outline border-base-300 btn-md flex-1 gap-1 whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              onClick={() => setIsFlipped(!isFlipped)}
              className="btn btn-primary btn-md px-5 whitespace-nowrap"
            >
              Flip
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="btn btn-outline border-base-300 btn-md flex-1 gap-1 whitespace-nowrap"
            >
              <span>Berikutnya</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Keluar dari Quiz */}
      <ConfirmModal
        open={confirmExitAction !== null}
        title="Quiz Sedang Berjalan"
        description={
          quizPlan
            ? `Kamu sedang di Tahap ${Math.max(1, quizPlan.stages.indexOf(transitionNextStage ?? activeStage) + 1)} dari ${quizPlan.stages.length} (akurasi sementara ${accuracy}%). Jika keluar sekarang, sesi Quiz ini tidak akan tercatat. Yakin ingin keluar?`
            : 'Jika keluar sekarang, sesi Quiz ini tidak akan tercatat di Riwayat Sesi. Yakin ingin keluar?'
        }
        confirmLabel="Ya, Keluar Quiz"
        cancelLabel="Lanjut Quiz"
        danger
        onCancel={() => setConfirmExitAction(null)}
        onConfirm={handleConfirmExit}
      />
    </div>
  )
}
