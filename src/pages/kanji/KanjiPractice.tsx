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
import { getKanjiDisplaySize, getVocabMeaningSize } from '../../lib/cardTextSize'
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
  const [quizMistakes, setQuizMistakes] = useState<KanjiItem[]>([])
  const [pendingNavTarget, setPendingNavTarget] = useState<string | null>(null)
  const [confirmExitAction, setConfirmExitAction] = useState<'flashcard' | 'back' | 'navigate' | null>(null)
  const [sessionCorrect, setSessionCorrect] = useState(0)
  const [sessionIncorrect, setSessionIncorrect] = useState(0)
  const [correctPulseKey, setCorrectPulseKey] = useState(0)

  const sessionCorrectRef = useRef(sessionCorrect)
  const sessionIncorrectRef = useRef(sessionIncorrect)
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
  }, [sessionCorrect, sessionIncorrect])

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
    if (sessionSavedRef.current) return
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
    const nextDeck = onlyMistakes && quizMistakes.length > 0 ? quizMistakes : chapterData.items
    const sorted = sortDeckBySRS(nextDeck, currentStats)
    setItems(sorted)
    initQuizPlan(sorted, chapterData.items)
    setIsDueOnlyQuiz(false)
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
      <div className="w-full max-w-md mx-auto text-center py-16 space-y-4">
        <h2 className="text-xl font-bold text-ink">Bab Kanji Tidak Ditemukan</h2>
        <p className="text-sm text-muted">Data Kanji untuk level {validLevel.toUpperCase()} Bab {chapterNum} belum tersedia.</p>
        <button
          type="button"
          onClick={() => navigate(backUrl)}
          className="btn btn-outline border-line text-ink"
        >
          Kembali ke Daftar Bab
        </button>
      </div>
    )
  }

  if (!authLoading && !user && !isGuestChapterUnlocked(kanjiChapters, validLevel, chapterNum)) {
    return (
      <div className="w-full max-w-md mx-auto bg-panel border border-line rounded-2xl p-6 text-center my-10 space-y-4 shadow-sm">
        <div className="text-3xl">🔒</div>
        <h2 className="text-lg sm:text-xl font-bold text-ink m-0">Bab Terkunci di Mode Tamu</h2>
        <p className="text-xs sm:text-sm text-muted m-0 leading-relaxed">
          Mode Tamu hanya membuka Bab 1 tiap level Kanji. Masuk dengan akun Google untuk membuka{' '}
          <strong className="text-ink">{chapterData.title}</strong> dan menyimpan progres belajarmu.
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
          <button
            type="button"
            onClick={() => navigate(backUrl)}
            className="btn btn-sm sm:btn-md w-full sm:w-auto btn-ghost border border-line text-ink rounded-xl px-4 cursor-pointer"
          >
            Kembali ke Daftar Bab
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full space-y-6">
      <KanjiCorrectOverlay triggerKey={correctPulseKey} />
      {/* Top Bar: Navigation & Chapter Info */}
      <div className="flex items-center justify-between gap-2 sm:gap-4 border-b border-line pb-3 sm:pb-4">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
          <Link
            to={backUrl}
            onClick={handleBackClick}
            className="btn btn-sm sm:btn-md bg-panel border border-line text-ink hover:bg-pill rounded-lg sm:rounded-xl px-2 sm:px-4 font-semibold text-xs sm:text-base flex items-center gap-1.5 sm:gap-2 shrink-0 shadow-xs"
          >
            <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            <span className="hidden sm:inline">Daftar Bab</span>
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-xl md:text-[26px] font-bold text-ink leading-tight truncate">
              {chapterData.title}
            </h1>
          </div>
        </div>

        {/* Mode Switcher: Flashcard (Review) vs Pilihan Ganda (Kuis) */}
        <SlidingTabs
          ariaLabel="Mode Latihan Kanji"
          value={practiceMode}
          onChange={handleModeChange}
          className="inline-flex bg-pill p-0.5 sm:p-1 rounded-lg sm:rounded-xl border border-line shrink-0"
          indicatorClassName="bg-accent rounded-md sm:rounded-lg shadow-xs"
          buttonClassName="px-2.5 py-1 sm:px-4 sm:py-1.5 rounded-md sm:rounded-lg font-semibold text-[11px] sm:text-sm"
          activeButtonClassName="text-white"
          inactiveButtonClassName="text-muted hover:text-ink"
          options={[
            { value: 'flashcard', label: 'Flashcard' },
            { value: 'quiz', label: 'Quiz' },
          ]}
        />
      </div>

      {practiceMode === 'quiz' && isQuizComplete ? (
        /* Layar Selesai Kuis */
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          className="bg-panel border border-line rounded-2xl p-3.5 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="text-center space-y-1">
            <div className="text-2xl sm:text-3xl">🎉</div>
            <h2 className="text-lg sm:text-xl font-bold text-ink">Quiz Selesai!</h2>
            <p className="text-[11px] sm:text-xs text-muted">
              Telah menyelesaikan Quiz Kanji {chapterData.title}.
            </p>
          </div>

          <div className="stats stats-horizontal shadow w-full grid grid-cols-3 bg-pill/40 border border-line rounded-xl overflow-hidden">
            <div className="stat py-2 px-2 sm:py-2.5 sm:px-4 text-center min-w-0">
              <div className="stat-title text-muted text-[10px] sm:text-[11px]">Benar</div>
              <div className="stat-value text-success text-lg sm:text-2xl font-black tabular-nums">{sessionCorrect}</div>
            </div>
            <div className="stat py-2 px-2 sm:py-2.5 sm:px-4 text-center min-w-0">
              <div className="stat-title text-muted text-[10px] sm:text-[11px]">Salah</div>
              <div className="stat-value text-error text-lg sm:text-2xl font-black tabular-nums">{sessionIncorrect}</div>
            </div>
            <div className="stat py-2 px-2 sm:py-2.5 sm:px-4 text-center min-w-0">
              <div className="stat-title text-muted text-[10px] sm:text-[11px]">Akurasi</div>
              <div className="stat-value text-accent text-lg sm:text-2xl font-black tabular-nums">{accuracy}%</div>
            </div>
          </div>

          <SessionXpBadge
            module="kanji"
            totalCards={totalReviewed}
            correctCards={sessionCorrect}
          />

          {quizStickerUrl && (
            <motion.div
              initial={{ scale: 0.75, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 22 }}
              className="flex justify-center pt-1"
            >
              <img
                src={quizStickerUrl}
                alt="Stiker hasil Quiz Kanji"
                onError={() => setFailedStickerUrl(quizStickerUrl)}
                className="w-36 h-36 sm:w-44 sm:h-44 object-contain"
              />
            </motion.div>
          )}

          {nextDueInfo && (
            <div className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-accent/10 border border-accent/25 text-xs sm:text-sm text-ink">
              <span>
                Review berikutnya dijadwalkan dalam <strong className="text-accent">{nextDueInfo.label}</strong>
              </span>
            </div>
          )}

          {quizMistakes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs sm:text-sm font-bold text-ink">
                Kanji yang Masih Salah ({quizMistakes.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {quizMistakes.map((item) => (
                  <div
                    key={item.id}
                    className="bg-pill/40 border border-error/30 rounded-xl p-2.5 flex items-center gap-2.5"
                  >
                    <div className="text-xl sm:text-2xl font-medium text-ink font-japanese shrink-0 whitespace-nowrap min-w-9 text-center">
                      {item.kanji}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-accent font-meaning truncate">{item.meaning}</div>
                      <div className="text-[11px] text-muted truncate">On: {item.onyomi}</div>
                      <div className="text-[11px] text-muted truncate">Kun: {item.kunyomi}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-nowrap items-center justify-center gap-1.5 sm:gap-2 pt-1 overflow-x-auto no-scrollbar">
            {quizMistakes.length > 0 && (
              <button
                type="button"
                onClick={() => handleRestartQuiz(true)}
                className="btn btn-xs sm:btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-xl px-2.5 sm:px-4 text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Ulangi yang Salah ({quizMistakes.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => handleRestartQuiz(false)}
              className="btn btn-xs sm:btn-sm btn-outline border-line text-ink hover:bg-pill rounded-xl px-2.5 sm:px-4 text-[11px] sm:text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Ulangi Semua Soal
            </button>
            <Link
              to={backUrl}
              className="btn btn-xs sm:btn-sm btn-ghost border border-line text-muted hover:text-ink rounded-xl px-2.5 sm:px-4 text-[11px] sm:text-xs font-semibold whitespace-nowrap"
            >
              Daftar Bab
            </Link>
          </div>
        </motion.div>
      ) : practiceMode === 'quiz' && isDueOnlyQuiz && quizPlan && quizPlan.stages.length === 0 ? (
        /* Layar Kosong Ketika Semua Kanji Jatuh Tempo Sudah Selesai */
        <div className="bg-panel border border-line rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <div className="text-3xl sm:text-4xl">🎉</div>
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-ink">Semua Kanji Jatuh Tempo Selesai!</h2>
            <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
              Tidak ada Kanji di {chapterData.title} yang perlu diulang saat ini.
            </p>
          </div>
          {nextDueInfo && (
            <div className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-accent/10 border border-accent/25 text-xs sm:text-sm text-ink">
              <span>
                Jadwal review berikutnya dalam <strong className="text-accent">{nextDueInfo.label}</strong>
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleRestartQuiz(false)}
              className="btn btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-xl px-4 font-bold cursor-pointer"
            >
              Mulai Quiz 1 Bab Penuh
            </button>
            <Link
              to={backUrl}
              className="btn btn-sm btn-ghost border border-line text-muted hover:text-ink rounded-xl px-4 font-semibold"
            >
              Daftar Bab
            </Link>
          </div>
        </div>
      ) : practiceMode === 'quiz' && quizPlan ? (
        /* Mode Kuiz Bertahap 3-Tahap */
        <div className="space-y-4 overflow-x-clip -mx-4 px-4 sm:-mx-8 sm:px-8">
          {isDueOnlyQuiz && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-accent/10 border border-accent/25 text-xs text-ink">
              <span className="font-semibold text-accent">
                Ulang Jatuh Tempo ({quizPlan.choiceItems.length} Kanji)
              </span>
              <button
                type="button"
                onClick={() => handleRestartQuiz(false)}
                className="text-muted hover:text-ink underline bg-transparent border-0 cursor-pointer text-xs p-0"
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
        <>
          {/* Flashcard / Quiz Card Container */}
          <div className="overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${currentItem?.id ?? 'none'}-${currentIndex}-${sessionCorrect + sessionIncorrect}`}
                initial={{ opacity: 0, x: 28, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -28, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                role={practiceMode === 'flashcard' ? 'button' : undefined}
                tabIndex={practiceMode === 'flashcard' ? 0 : undefined}
                onClick={() => {
                  if (practiceMode === 'flashcard') setIsFlipped(!isFlipped)
                }}
                onKeyDown={(e) => {
                  if (practiceMode === 'flashcard' && (e.key === ' ' || e.key === 'Enter')) {
                    e.preventDefault()
                    setIsFlipped(!isFlipped)
                  }
                }}
                className={`relative w-full bg-panel border-2 border-line rounded-3xl flex flex-col justify-between text-center shadow-sm select-none transition-colors overflow-hidden ${
                  practiceMode === 'flashcard'
                    ? 'h-[430px] sm:h-[470px] md:h-[520px] p-4 sm:p-8 hover:border-accent/40 cursor-pointer'
                    : 'h-[260px] sm:h-[310px] md:h-[350px] p-4 sm:p-8'
                }`}
              >
            {/* Top Bar */}
            <div className="w-full grid grid-cols-3 items-center text-xs text-muted mb-2 sm:mb-3 shrink-0">
              <div className="justify-self-start">
                <span className="badge badge-soft badge-primary badge-sm font-semibold">
                  {validLevel.toUpperCase()}
                </span>
              </div>

              <div className="justify-self-center">
                {practiceMode === 'flashcard' && (
                  <span className="text-sm font-bold text-ink tabular-nums">
                    {currentIndex + 1} <span className="font-normal text-muted">/ {totalCards}</span>
                  </span>
                )}
              </div>

              <div className="justify-self-end">
                {practiceMode === 'flashcard' ? (
                  <span className="flex items-center gap-1 font-medium text-muted whitespace-nowrap">
                    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                    </svg>
                    <span>{isFlipped ? 'Arti & Bacaan' : 'Klik untuk membalik'}</span>
                  </span>
                ) : (
                  <span className="font-medium text-muted whitespace-nowrap">
                    Quiz Pilihan Ganda
                  </span>
                )}
              </div>
            </div>

            {/* 3D Flipping Content */}
            <div className="flip-3d-scene w-full flex-1 min-h-0 flex items-center justify-center overflow-hidden">
              <div
                className={`grid [grid-template-areas:'stack'] place-items-center w-full transition-transform duration-500 flip-3d-inner ${
                  practiceMode === 'flashcard' && isFlipped ? 'is-flipped' : ''
                }`}
              >
                {/* Sisi Depan (Huruf Kanji) */}
                <div
                  aria-hidden={practiceMode === 'flashcard' && isFlipped}
                  className={`[grid-area:stack] flip-3d-face flex flex-col items-center justify-center w-full px-2 ${
                    practiceMode === 'flashcard' && isFlipped ? 'flip-3d-face-hidden' : ''
                  }`}
                >
                  <div
                    className={`${getKanjiDisplaySize(currentItem?.kanji)} font-normal text-ink tracking-wide font-japanese leading-tight max-w-full ${
                      (currentItem?.kanji?.trim().length ?? 0) <= 9 ? 'whitespace-nowrap' : 'break-words'
                    }`}
                  >
                    {currentItem?.kanji}
                  </div>
                </div>

                {/* Sisi Belakang (Ilustrasi, Arti, Onyomi, Kunyomi & Contoh Singkat) */}
                <div
                  aria-hidden={!(practiceMode === 'flashcard' && isFlipped)}
                  className={`[grid-area:stack] flip-3d-face-back flex flex-col items-center justify-center space-y-2.5 sm:space-y-3 w-full px-2 sm:px-6 ${
                    !(practiceMode === 'flashcard' && isFlipped) ? 'flip-3d-face-hidden' : ''
                  }`}
                >
                  <div className={`flex flex-col ${currentItem?.image ? 'sm:flex-row' : ''} items-center justify-center gap-3 sm:gap-5 w-full max-w-2xl`}>
                    {currentItem?.image && (
                      <div className="shrink-0">
                        <CachedImage
                          src={currentItem.image}
                          alt={`Ilustrasi ${currentItem.kanji}`}
                          className="w-44 h-44 sm:w-52 sm:h-52 md:w-60 md:h-60 rounded-2xl object-cover border-2 border-line bg-bg shadow-sm"
                        />
                      </div>
                    )}

                    <div className="flex flex-col items-center sm:items-start justify-center space-y-2 min-w-0">
                      <div className="flex items-baseline justify-center sm:justify-start gap-2.5 flex-wrap">
                        <span className="text-3xl sm:text-5xl font-medium text-ink font-japanese">
                          {currentItem?.kanji}
                        </span>
                        <span className={`${getVocabMeaningSize(currentItem?.meaning)} font-extrabold text-accent font-meaning leading-snug break-words`}>
                          {currentItem?.meaning}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2 text-xs sm:text-sm">
                        <span className="px-2.5 py-1 rounded-lg bg-pill border border-line text-ink">
                          <span className="font-bold text-muted mr-1">On:</span>
                          <span className="font-japanese font-semibold">{currentItem?.onyomi || '-'}</span>
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-pill border border-line text-ink">
                          <span className="font-bold text-muted mr-1">Kun:</span>
                          <span className="font-japanese font-semibold">{currentItem?.kunyomi || '-'}</span>
                        </span>
                      </div>

                      {currentItem?.mnemonic && (
                        <p className="text-xs sm:text-sm text-muted italic m-0 text-center sm:text-left">
                          💡 {currentItem.mnemonic}
                        </p>
                      )}
                    </div>
                  </div>

                  {currentItem?.examples && currentItem.examples.length > 0 && (
                    <div className="pt-2 border-t border-line/60 w-full max-w-2xl flex flex-wrap items-center justify-center gap-2">
                      {currentItem.examples.slice(0, 2).map((ex, idx) => (
                        <div
                          key={idx}
                          className="px-3 py-1 rounded-xl bg-pill/50 border border-line/70 text-xs sm:text-sm text-ink"
                        >
                          <span className="font-medium font-japanese">{ex.word}</span>{' '}
                          <span className="text-muted font-japanese">({ex.reading})</span>{' '}
                          <span className="text-accent font-semibold font-meaning">— {ex.meaning}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Control Buttons */}
          <div className="space-y-3">
            {/* Navigation Next / Prev */}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handlePrev}
                className="flex-1 h-11 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
                <span>Sebelumnya</span>
              </button>

              <button
                type="button"
                onClick={() => setIsFlipped(!isFlipped)}
                className="h-11 px-5 rounded-xl bg-panel border border-line text-ink font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer hover:border-accent transition-colors"
              >
                <span>Flip</span>
                <span className="text-xs text-muted hidden sm:inline">(Spasi)</span>
              </button>

              <button
                type="button"
                onClick={handleNext}
                className="flex-1 h-11 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Berikutnya</span>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Modal Konfirmasi Keluar dari Quiz */}
      <dialog id="confirm_exit_kanji_quiz_modal" className={`modal ${confirmExitAction !== null ? 'modal-open' : ''}`}>
        <div className="modal-box bg-panel border border-line text-ink max-w-md">
          <h3 className="font-bold text-lg text-ink">Quiz Sedang Berjalan</h3>
          <p className="py-3 text-sm text-muted">
            {quizPlan ? (
              <>
                Anda sedang di{' '}
                <strong className="text-ink">
                  Tahap {Math.max(1, quizPlan.stages.indexOf(transitionNextStage ?? activeStage) + 1)} dari{' '}
                  {quizPlan.stages.length}
                </strong>{' '}
                (akurasi sementara <strong className="text-ink">{accuracy}%</strong>). Jika keluar sekarang, sesi Quiz
                ini tidak akan tercatat di Riwayat Sesi. Yakin ingin keluar?
              </>
            ) : (
              'Jika keluar sekarang, sesi Quiz ini tidak akan tercatat di Riwayat Sesi. Yakin ingin keluar?'
            )}
          </p>
          <div className="modal-action border-t border-line pt-3 flex gap-2">
            <button
              type="button"
              className="btn btn-sm sm:btn-md btn-ghost border border-line text-ink hover:bg-pill font-semibold rounded-xl cursor-pointer"
              onClick={() => setConfirmExitAction(null)}
            >
              Lanjut Quiz
            </button>
            <button
              type="button"
              className="btn btn-sm sm:btn-md bg-error hover:opacity-90 text-white border-0 font-semibold rounded-xl cursor-pointer"
              onClick={handleConfirmExit}
            >
              Ya, Keluar Quiz
            </button>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop" onClick={() => setConfirmExitAction(null)}>
          <button>close</button>
        </form>
      </dialog>
    </div>
  )
}
