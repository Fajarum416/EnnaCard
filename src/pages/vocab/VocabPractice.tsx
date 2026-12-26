import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useNowTick } from '../../hooks/useNowTick'
import { SlidingTabs } from '../../components/Segmented'
import { type VocabWord } from '../../data/vocab'
import { isGuestChapterUnlocked } from '../../lib/learningPreferences'
import { useAuth } from '../../store/useAuth'
import { useContentStore } from '../../store/useContentStore'
import { useVocabStore } from '../../store/useVocabStore'
import { recordVocabAnswer, queueVocabSession } from '../../lib/sync'
import { scheduleFsrsReminderNotification } from '../../lib/notifications'
import { gradeObjectiveResponse } from '../../lib/fsrs'
import { createResponseTimer } from '../../lib/responseTimer'
import { getNextDueInfo } from '../../lib/fsrsReminder'
import { advanceFlashcardQueue, buildDueFlashcardQueue, countLearnedDueItems } from '../../lib/fsrsQueue'
import { bumpRating, bumpScorePair, createEmptyRatings, type SessionDetails } from '../../lib/sessionDetails'
import { getMasteryLabel, sortDeckBySRS, type ReviewRating } from '../../lib/srs'
import { setQuizLeaveGuard } from '../../lib/quizNavigationGuard'
import { pickQuizSticker } from '../../lib/stickers'
import { useStickerStore } from '../../store/useStickerStore'
import { FsrsRatingBar } from '../../components/FsrsRatingBar'
import { FlashcardSessionComplete } from '../../components/FlashcardSessionComplete'
import { SessionXpBadge } from '../../components/SessionXpBadge'
import { KanjiCorrectOverlay } from '../../components/kanji/KanjiCorrectOverlay'
import {
  fireQuizConfetti,
  playCorrectSound,
  playQuizWinSound,
  playWrongSound,
  triggerHaptic,
} from '../../lib/quizFeedback'
import {
  VOCAB_DIRECTION_LABELS,
  generateQuizOptions,
  pickVocabQuizDirection,
} from '../../lib/vocabQuiz'
import {
  getVocabBackPrimarySize,
  getVocabMeaningSize,
  getVocabPrimarySize,
  getVocabSubSize,
} from '../../lib/cardTextSize'

type PracticeMode = 'flashcard' | 'quiz'

export default function VocabPractice({ onLogin }: { onLogin?: () => void }) {
  const user = useAuth((s) => s.user)
  const authLoading = useAuth((s) => s.loading)
  const { level = 'n5', chapter = '1' } = useParams<{ level: string; chapter: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const chapterNum = parseInt(chapter, 10) || 1
  const validLevel = (level.toLowerCase() === 'n4' ? 'n4' : 'n5') as 'n5' | 'n4'
  const backUrl = `/vocab?level=${validLevel}`

  const vocabChapters = useContentStore((s) => s.vocabChapters)
  const chapterData = useMemo(
    () => vocabChapters.find((c) => c.level === validLevel && c.chapter === chapterNum),
    [vocabChapters, validLevel, chapterNum]
  )

  const [words, setWords] = useState<VocabWord[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [practiceMode, setPracticeMode] = useState<PracticeMode>(() =>
    new URLSearchParams(location.search).get('mode') === 'quiz' ? 'quiz' : 'flashcard',
  )
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const [isFlashcardComplete, setIsFlashcardComplete] = useState(false)
  const [isFreePractice, setIsFreePractice] = useState(false)
  const [isMistakeDrill, setIsMistakeDrill] = useState(false)
  const [isMistakeFlashcard, setIsMistakeFlashcard] = useState(false)
  const [dismissedDueNudge, setDismissedDueNudge] = useState(false)
  const [isQuizComplete, setIsQuizComplete] = useState(false)
  const [quizMistakes, setQuizMistakes] = useState<VocabWord[]>([])
  const [usageModalOpen, setUsageModalOpen] = useState(false)
  const [pendingNavTarget, setPendingNavTarget] = useState<string | null>(null)
  const [confirmExitAction, setConfirmExitAction] = useState<'flashcard' | 'flashcard-due' | 'back' | 'navigate' | null>(null)
  const [sessionCorrect, setSessionCorrect] = useState(0)
  const [sessionIncorrect, setSessionIncorrect] = useState(0)
  const [cardAnimTick, setCardAnimTick] = useState(0)
  const [correctPulseKey, setCorrectPulseKey] = useState(0)

  const sessionCorrectRef = useRef(sessionCorrect)
  const sessionIncorrectRef = useRef(sessionIncorrect)
  const practiceModeRef = useRef<PracticeMode>(practiceMode)
  const isMistakeDrillRef = useRef(isMistakeDrill)
  const isMistakeFlashcardRef = useRef(isMistakeFlashcard)
  const startedAtRef = useRef(Date.now())
  const responseTimerRef = useRef(createResponseTimer())
  const sessionDetailsRef = useRef<SessionDetails>({ mode: 'flashcard', ratings: createEmptyRatings(), directions: {} })
  const sessionSavedRef = useRef(false)
  const celebratedRef = useRef(false)
  const autoAdvanceTimerRef = useRef<number | null>(null)

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current)
      autoAdvanceTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => clearAutoAdvance()
  }, [clearAutoAdvance])

  useEffect(() => {
    sessionCorrectRef.current = sessionCorrect
    sessionIncorrectRef.current = sessionIncorrect
    practiceModeRef.current = practiceMode
    isMistakeDrillRef.current = isMistakeDrill
    isMistakeFlashcardRef.current = isMistakeFlashcard
  }, [sessionCorrect, sessionIncorrect, practiceMode, isMistakeDrill, isMistakeFlashcard])

  const flushSession = useCallback(() => {
    if (sessionSavedRef.current) return
    if (isMistakeDrillRef.current || isMistakeFlashcardRef.current) return
    const total = sessionCorrectRef.current + sessionIncorrectRef.current
    if (total > 0) {
      sessionSavedRef.current = true
      void queueVocabSession({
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

  const flushSessionRef = useRef(flushSession)
  useEffect(() => {
    flushSessionRef.current = flushSession
  }, [flushSession])

  // Simpan sesi parsial Flashcard FSRS saat pengguna keluar dari halaman sebelum seluruh antrean habis
  useEffect(() => {
    return () => {
      if (practiceModeRef.current === 'flashcard') {
        flushSessionRef.current()
      }
    }
  }, [])

  useEffect(() => {
    if (practiceMode === 'quiz' && isQuizComplete) {
      flushSession()
      if (!celebratedRef.current) {
        celebratedRef.current = true
        const total = sessionCorrectRef.current + sessionIncorrectRef.current
        const acc = total > 0 ? Math.round((sessionCorrectRef.current / total) * 100) : 0
        fireQuizConfetti(acc)
        playQuizWinSound()
      }
    }
  }, [practiceMode, isQuizComplete, flushSession])

  const { showRomajiFront, getWordStat } = useVocabStore()
  const vocabStats = useVocabStore((s) => s.stats)
  const stickerRules = useStickerStore((s) => s.rules)

  const initFlashcardQueue = useCallback((freePractice: boolean, onlyLearnedDue: boolean = false) => {
    if (!chapterData) return
    const currentStats = useVocabStore.getState().stats
    const queue = freePractice
      ? sortDeckBySRS(chapterData.words, currentStats)
      : buildDueFlashcardQueue(chapterData.words, currentStats, Date.now(), Math.random, onlyLearnedDue)
    setWords(queue)
    setCurrentIndex(0)
    setIsFlipped(false)
    setSelectedOptionId(null)
    setIsFreePractice(freePractice)
    setIsMistakeDrill(false)
    setIsMistakeFlashcard(false)
    setDismissedDueNudge(false)
    setIsFlashcardComplete(queue.length === 0)
    setSessionCorrect(0)
    setSessionIncorrect(0)
    startedAtRef.current = Date.now()
    sessionDetailsRef.current = { mode: 'flashcard', ratings: createEmptyRatings() }
    sessionSavedRef.current = false
  }, [chapterData])

  // Initialize or reset words only when route/chapter/query changes (ignore background content store ref refreshes)
  const initializedSessionKeyRef = useRef('')
  useEffect(() => {
    if (!chapterData) return
    const sessionKey = `${validLevel}:${chapterNum}:${location.key}:${location.search}`
    if (initializedSessionKeyRef.current === sessionKey) return
    initializedSessionKeyRef.current = sessionKey

    const params = new URLSearchParams(location.search)
    const targetMode: PracticeMode = params.get('mode') === 'quiz' ? 'quiz' : 'flashcard'
    const onlyDue = params.get('due') === '1'
    setPracticeMode(targetMode)
    if (targetMode === 'flashcard') {
      initFlashcardQueue(false, onlyDue)
    } else {
      const currentStats = useVocabStore.getState().stats
      setWords(sortDeckBySRS(chapterData.words, currentStats))
      setCurrentIndex(0)
      setIsFlipped(false)
      setSelectedOptionId(null)
      setIsFlashcardComplete(false)
      setIsFreePractice(false)
      setIsMistakeDrill(false)
      setIsMistakeFlashcard(false)
      setDismissedDueNudge(false)
      setSessionCorrect(0)
      setSessionIncorrect(0)
      startedAtRef.current = Date.now()
      responseTimerRef.current.reset()
      sessionDetailsRef.current = { mode: 'quiz', ratings: createEmptyRatings(), directions: {} }
      sessionSavedRef.current = false
    }
    setIsQuizComplete(false)
    setQuizMistakes([])
    celebratedRef.current = false
  }, [chapterData, validLevel, chapterNum, initFlashcardQueue, location.key, location.search])

  const currentWord: VocabWord | undefined = words[currentIndex]
  const totalCards = words.length
  const currentStat = currentWord ? getWordStat(currentWord.id) : undefined
  const nowTick = useNowTick(isQuizComplete || isFlashcardComplete, 15_000)
  const nextDueInfo = useMemo(
    () => (chapterData ? getNextDueInfo(chapterData.words, vocabStats, nowTick) : null),
    [chapterData, vocabStats, nowTick],
  )
  const dueLearnedCount = useMemo(
    () => (chapterData ? countLearnedDueItems(chapterData.words, vocabStats) : 0),
    [chapterData, vocabStats],
  )

  useEffect(() => {
    responseTimerRef.current.reset()
  }, [currentWord?.id, currentIndex, practiceMode])

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) responseTimerRef.current.pause()
      else responseTimerRef.current.resume()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const quizDirection = useMemo(() => {
    if (!currentWord || !chapterData) return 'jp_to_id'
    return pickVocabQuizDirection(currentWord, chapterData.words, currentIndex)
  }, [currentWord, chapterData, currentIndex])

  const quizOptions = useMemo(() => {
    if (!currentWord || !chapterData) return []
    return generateQuizOptions(currentWord, chapterData.words, 4, Math.random, quizDirection)
  }, [currentWord, chapterData, quizDirection])

  // Session accuracy
  const totalReviewed = sessionCorrect + sessionIncorrect
  const accuracy = totalReviewed > 0 ? Math.round((sessionCorrect / totalReviewed) * 100) : 0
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
  const quizInProgress = practiceMode === 'quiz' && !isQuizComplete && totalReviewed > 0

  const handleNext = useCallback(() => {
    clearAutoAdvance()
    setSelectedOptionId(null)
    setIsFlipped(false)
    if (practiceMode === 'quiz') {
      if (currentIndex + 1 >= totalCards) {
        setIsQuizComplete(true)
      } else {
        setCurrentIndex((prev) => prev + 1)
      }
      return
    }
    setCurrentIndex((prev) => (prev + 1 < totalCards ? prev + 1 : 0))
  }, [practiceMode, currentIndex, totalCards, clearAutoAdvance])

  const applyModeChange = (mode: PracticeMode, onlyLearnedDue: boolean = false) => {
    clearAutoAdvance()
    if (practiceMode === 'flashcard') {
      flushSession()
    }

    if (mode === 'flashcard') {
      initFlashcardQueue(false, onlyLearnedDue)
    } else if (chapterData) {
      const currentStats = useVocabStore.getState().stats
      setWords(sortDeckBySRS(chapterData.words, currentStats))
      setCurrentIndex(0)
      setIsFlipped(false)
      setSelectedOptionId(null)
      setIsFlashcardComplete(false)
      setIsFreePractice(false)
      setIsMistakeDrill(false)
      setIsMistakeFlashcard(false)
      setDismissedDueNudge(false)
      setSessionCorrect(0)
      setSessionIncorrect(0)
      startedAtRef.current = Date.now()
      responseTimerRef.current.reset()
      sessionDetailsRef.current = { mode: 'quiz', ratings: createEmptyRatings(), directions: {} }
      sessionSavedRef.current = false
    }

    setPracticeMode(mode)
    setUsageModalOpen(false)
    setConfirmExitAction(null)
    setIsQuizComplete(false)
    setQuizMistakes([])
    celebratedRef.current = false
  }

  const handleModeChange = (mode: PracticeMode) => {
    if (mode === practiceMode) return
    if (mode === 'flashcard' && quizInProgress) {
      clearAutoAdvance()
      setConfirmExitAction('flashcard')
      return
    }
    applyModeChange(mode)
  }

  const handleDueNudgeReview = () => {
    if (quizInProgress) {
      clearAutoAdvance()
      setConfirmExitAction('flashcard-due')
      return
    }
    applyModeChange('flashcard', true)
  }

  const handleBackClick = (e: React.MouseEvent) => {
    if (quizInProgress) {
      e.preventDefault()
      clearAutoAdvance()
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
    } else if (action === 'flashcard-due') {
      applyModeChange('flashcard', true)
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
      clearAutoAdvance()
      setPendingNavTarget(targetTo)
      setConfirmExitAction('navigate')
      return true
    })
    return () => setQuizLeaveGuard(null)
  }, [quizInProgress, clearAutoAdvance])

  const handleRestartQuiz = (onlyMistakes: boolean) => {
    if (!chapterData) return
    clearAutoAdvance()
    const currentStats = useVocabStore.getState().stats
    const useMistakes = onlyMistakes && quizMistakes.length > 0
    const nextDeck = useMistakes ? quizMistakes : chapterData.words
    setWords(sortDeckBySRS(nextDeck, currentStats))
    setCurrentIndex(0)
    setSelectedOptionId(null)
    setIsFlipped(false)
    setIsMistakeDrill(useMistakes)
    setIsMistakeFlashcard(false)
    setIsQuizComplete(false)
    setQuizMistakes([])
    setSessionCorrect(0)
    setSessionIncorrect(0)
    startedAtRef.current = Date.now()
    responseTimerRef.current.reset()
    sessionDetailsRef.current = { mode: 'quiz', ratings: createEmptyRatings(), directions: {} }
    sessionSavedRef.current = false
    celebratedRef.current = false
  }

  const handleStudyMistakesInFlashcard = useCallback(() => {
    if (quizMistakes.length === 0) return
    clearAutoAdvance()
    setPracticeMode('flashcard')
    setWords([...quizMistakes])
    setCurrentIndex(0)
    setIsFlipped(false)
    setSelectedOptionId(null)
    setIsFlashcardComplete(false)
    setIsFreePractice(false)
    setIsMistakeDrill(false)
    setIsMistakeFlashcard(true)
    setIsQuizComplete(false)
    setQuizMistakes([])
    setSessionCorrect(0)
    setSessionIncorrect(0)
    startedAtRef.current = Date.now()
    sessionDetailsRef.current = { mode: 'flashcard', ratings: createEmptyRatings() }
    sessionSavedRef.current = false
    celebratedRef.current = false
  }, [quizMistakes, clearAutoAdvance])

  const handleRateFlashcard = useCallback((rating: ReviewRating) => {
    if (!currentWord) return
    clearAutoAdvance()
    setIsFlipped(false)
    const isCorrect = rating !== 'again'
    if (!isMistakeFlashcard) {
      void recordVocabAnswer(currentWord.id, validLevel.toUpperCase(), chapterNum, isCorrect, rating)
      void scheduleFsrsReminderNotification(true)
    }
    sessionDetailsRef.current = {
      ...sessionDetailsRef.current,
      mode: 'flashcard',
      ratings: bumpRating(sessionDetailsRef.current.ratings ?? createEmptyRatings(), rating),
    }
    if (isCorrect) {
      setSessionCorrect((c) => c + 1)
    } else {
      setSessionIncorrect((c) => c + 1)
    }

    const { nextQueue, nextIndex, isComplete } = advanceFlashcardQueue(words, currentIndex, rating)
    setWords(nextQueue)
    setCurrentIndex(nextIndex)
    setCardAnimTick((t) => t + 1)
    if (isComplete) {
      setIsFlashcardComplete(true)
      if (!isMistakeFlashcard) {
        sessionSavedRef.current = true
        const total = sessionCorrectRef.current + sessionIncorrectRef.current + 1
        const correctTotal = sessionCorrectRef.current + (isCorrect ? 1 : 0)
        void queueVocabSession({
          level: validLevel.toUpperCase(),
          chapter: chapterNum,
          totalCards: total,
          correctCards: correctTotal,
          durationSec: Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
          startedAt: new Date(startedAtRef.current).toISOString(),
          details: sessionDetailsRef.current,
        })
      }
    }
  }, [currentWord, isMistakeFlashcard, validLevel, chapterNum, words, currentIndex, clearAutoAdvance])

  const handleSelectOption = useCallback((option: VocabWord) => {
    if (!currentWord || selectedOptionId !== null) return
    setSelectedOptionId(option.id)
    const isCorrect = option.id === currentWord.id
    if (isCorrect) {
      playCorrectSound()
      triggerHaptic('success')
      setCorrectPulseKey((k) => k + 1)
    } else {
      playWrongSound()
      triggerHaptic('error')
    }
    const elapsedMs = responseTimerRef.current.getElapsedMs()
    const rating = gradeObjectiveResponse(isCorrect, elapsedMs)
    const prevDirs = sessionDetailsRef.current.directions ?? {}
    sessionDetailsRef.current = {
      ...sessionDetailsRef.current,
      mode: 'quiz',
      ratings: bumpRating(sessionDetailsRef.current.ratings ?? createEmptyRatings(), rating),
      directions: {
        ...prevDirs,
        [quizDirection]: bumpScorePair(prevDirs[quizDirection], isCorrect),
      },
    }
    if (!isMistakeDrill) {
      void recordVocabAnswer(currentWord.id, validLevel.toUpperCase(), chapterNum, isCorrect, rating)
      void scheduleFsrsReminderNotification(true)
    }
    if (isCorrect) {
      setSessionCorrect((c) => c + 1)
    } else {
      setSessionIncorrect((c) => c + 1)
      setQuizMistakes((prev) => (prev.some((w) => w.id === currentWord.id) ? prev : [...prev, currentWord]))
    }
    clearAutoAdvance()
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      handleNext()
    }, isCorrect ? 700 : 1400)
  }, [currentWord, selectedOptionId, isMistakeDrill, validLevel, chapterNum, quizDirection, clearAutoAdvance, handleNext])

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return

      if (confirmExitAction !== null) {
        if (e.key === 'Escape') {
          setConfirmExitAction(null)
        }
        return
      }

      if (usageModalOpen) {
        if (e.key === 'Escape') {
          setUsageModalOpen(false)
        }
        return
      }

      if (practiceMode === 'quiz' && isQuizComplete) return

      if (practiceMode === 'flashcard') {
        if (isFlashcardComplete) return
        if (e.code === 'Space' || e.key === 'Enter') {
          e.preventDefault()
          setIsFlipped((f) => !f)
        } else if (isFlipped && isMistakeFlashcard && ['1', '2'].includes(e.key)) {
          e.preventDefault()
          handleRateFlashcard(e.key === '1' ? 'again' : 'good')
        } else if (isFlipped && !isMistakeFlashcard && ['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault()
          const ratings: ReviewRating[] = ['again', 'hard', 'good', 'easy']
          const picked = ratings[parseInt(e.key, 10) - 1]
          if (picked) handleRateFlashcard(picked)
        }
      } else {
        if ((e.code === 'Space' || e.key === 'Enter') && selectedOptionId !== null) {
          e.preventDefault()
          handleNext()
        } else if (['1', '2', '3', '4'].includes(e.key)) {
          const idx = parseInt(e.key, 10) - 1
          if (quizOptions[idx]) {
            handleSelectOption(quizOptions[idx])
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleNext, handleRateFlashcard, handleSelectOption, practiceMode, quizOptions, selectedOptionId, isFlipped, isMistakeFlashcard, isQuizComplete, isFlashcardComplete, usageModalOpen, confirmExitAction])

  if (!chapterData || chapterData.words.length === 0) {
    return (
      <div className="w-full max-w-md mx-auto text-center py-16 space-y-4">
        <h2 className="text-xl font-bold text-ink">Bab Tidak Ditemukan</h2>
        <p className="text-sm text-muted">Data kosakata untuk level {validLevel.toUpperCase()} Bab {chapterNum} belum tersedia.</p>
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

  if (!authLoading && !user && !isGuestChapterUnlocked(vocabChapters, validLevel, chapterNum)) {
    return (
      <div className="w-full max-w-md mx-auto bg-panel border border-line rounded-2xl p-6 text-center my-10 space-y-4 shadow-sm">
        <div className="text-3xl">🔒</div>
        <h2 className="text-lg sm:text-xl font-bold text-ink m-0">Bab Terkunci di Mode Tamu</h2>
        <p className="text-xs sm:text-sm text-muted m-0 leading-relaxed">
          Mode Tamu hanya membuka Bab 1 tiap level Kosakata. Masuk dengan akun Google untuk membuka{' '}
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
          ariaLabel="Mode Latihan Kosakata"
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

      {practiceMode === 'flashcard' && isFlashcardComplete ? (
        <FlashcardSessionComplete
          chapterTitle={chapterData.title}
          sessionCorrect={sessionCorrect}
          sessionIncorrect={sessionIncorrect}
          nextDue={nextDueInfo}
          xpModule="vocab"
          backTo={`/vocab?level=${validLevel}`}
          onStartFreePractice={() => initFlashcardQueue(true)}
          onStartQuiz={() => applyModeChange('quiz')}
        />
      ) : practiceMode === 'quiz' && isQuizComplete ? (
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
              Anda telah menyelesaikan putaran Quiz untuk {chapterData.title}.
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
            module="vocab"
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
                alt="Stiker hasil Quiz"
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
                Kosakata yang Masih Salah ({quizMistakes.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {quizMistakes.map((word) => (
                  <div
                    key={word.id}
                    className="bg-pill/40 border border-error/30 rounded-xl p-2.5 flex flex-col justify-between gap-0.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-base font-bold text-ink font-japanese">
                        {word.kanji || word.kana}
                      </span>
                      <span className="text-[11px] text-muted font-japanese">{word.kana}</span>
                    </div>
                    <div className="text-xs font-semibold text-accent font-meaning">{word.meaning}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {quizMistakes.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleStudyMistakesInFlashcard}
                  className="btn btn-sm bg-accent hover:opacity-90 text-white border-0 rounded-xl px-4 font-bold cursor-pointer"
                >
                  Hafalkan yang Salah di Flashcard ({quizMistakes.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleRestartQuiz(true)}
                  className="btn btn-sm btn-outline border-line text-ink hover:bg-pill rounded-xl px-4 font-semibold cursor-pointer"
                >
                  Ulangi yang Salah di Quiz ({quizMistakes.length})
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => handleRestartQuiz(false)}
              className="btn btn-sm btn-outline border-line text-ink hover:bg-pill rounded-xl px-4 font-semibold cursor-pointer"
            >
              Ulangi Semua Soal
            </button>
            <Link
              to={backUrl}
              className="btn btn-sm btn-ghost border border-line text-muted hover:text-ink rounded-xl px-4 font-semibold"
            >
              Daftar Bab
            </Link>
          </div>
        </motion.div>
      ) : (
        <>
          {/* Soft Nudge Banner saat ada kosakata bab yang sudah jatuh tempo FSRS */}
          {practiceMode === 'quiz' && !isMistakeDrill && dueLearnedCount > 0 && !dismissedDueNudge && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-accent/10 border border-accent/25 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-ink">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-accent shrink-0">⏱</span>
                <span>
                  Ada <strong className="text-accent">{dueLearnedCount} kosakata</strong> di bab ini yang sudah jatuh tempo review FSRS.
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleDueNudgeReview}
                  className="px-3 py-1 rounded-lg bg-accent hover:opacity-90 text-white font-semibold text-xs cursor-pointer transition-opacity"
                >
                  Review di Flashcard
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedDueNudge(true)}
                  aria-label="Tutup pengingat review"
                  className="p-1 rounded-lg text-muted hover:text-ink hover:bg-pill cursor-pointer transition-colors"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* Stats Bar (Only shown in Quiz mode) */}
          {practiceMode === 'quiz' && (
            <div className="grid grid-cols-3 gap-1.5 sm:gap-4">
              <div className="bg-panel border border-line rounded-xl p-2 sm:p-3 text-center">
                <div className="text-[11px] sm:text-xs font-semibold text-muted">Akurasi</div>
                <div className="text-base sm:text-2xl font-black text-ink tabular-nums">
                  {accuracy}%
                </div>
              </div>

              <div className="bg-panel border border-line rounded-xl p-2 sm:p-3 text-center">
                <div className="text-[11px] sm:text-xs font-semibold text-muted">Nomor Kartu</div>
                <div className="text-base sm:text-2xl font-black text-ink tabular-nums">
                  {currentIndex + 1} <span className="text-xs sm:text-sm font-normal text-muted">/ {totalCards}</span>
                </div>
              </div>

              <div className="bg-panel border border-line rounded-xl p-2 sm:p-3 text-center">
                <div className="text-[11px] sm:text-xs font-semibold text-muted">Tingkat Hafalan</div>
                <div className="text-sm sm:text-2xl font-black text-accent leading-tight">
                  {getMasteryLabel(currentStat?.box)}
                </div>
              </div>
            </div>
          )}

      {/* Flashcard / Quiz Card Container */}
      <div className="overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${currentWord?.id ?? 'none'}-${currentIndex}-${cardAnimTick}`}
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
                ? 'h-[320px] sm:h-[380px] md:h-[440px] p-4 sm:p-8 hover:border-accent/40 cursor-pointer'
                : 'h-[260px] sm:h-[310px] md:h-[350px] p-4 sm:p-8'
            }`}
          >
        {/* Top Bar */}
        <div className="w-full min-h-7 shrink-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-2 text-xs text-muted">
          <div className="sm:justify-self-start min-w-0 max-w-full flex flex-wrap items-center gap-1.5">
            <span className="badge badge-soft badge-primary badge-sm font-semibold whitespace-nowrap truncate max-w-full">
              {currentWord?.type || 'Kosakata'}
            </span>
            {practiceMode === 'flashcard' && isFreePractice && (
              <span className="badge badge-soft badge-accent badge-sm font-semibold whitespace-nowrap">
                Latihan Bebas
              </span>
            )}
            {practiceMode === 'flashcard' && isMistakeFlashcard && (
              <span className="badge badge-soft badge-warning badge-sm font-semibold whitespace-nowrap">
                Hafalkan yang Salah
              </span>
            )}
            {practiceMode === 'quiz' && isMistakeDrill && (
              <span className="badge badge-soft badge-warning badge-sm font-semibold whitespace-nowrap">
                Latihan Perbaikan
              </span>
            )}
          </div>

          <div className="sm:justify-self-center whitespace-nowrap">
            {practiceMode === 'flashcard' && (
              <span className="text-xs sm:text-sm font-semibold text-muted tabular-nums">
                Sisa <strong className="text-ink font-bold">{totalCards}</strong> kartu
              </span>
            )}
          </div>

          <div className="sm:justify-self-end min-w-0">
            {practiceMode === 'flashcard' ? (
              <span className="flex items-center gap-1 font-medium text-muted whitespace-nowrap">
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                </svg>
                <span className="hidden sm:inline truncate">{isFlipped ? 'Arti Kosakata' : 'Klik untuk membalik'}</span>
                <span className="sm:hidden">{isFlipped ? 'Arti' : 'Balik'}</span>
              </span>
            ) : (
              <span className="font-medium text-muted whitespace-nowrap">
                {VOCAB_DIRECTION_LABELS[quizDirection]}
              </span>
            )}
          </div>
        </div>

        {/* 3D Flipping Text Only (Flip stays false in quiz mode) */}
        <div className="flip-3d-scene w-full flex-1 min-h-0 flex items-center justify-center overflow-hidden py-2">
          <div
            className={`grid [grid-template-areas:'stack'] place-items-center w-full h-full max-h-full transition-transform duration-500 flip-3d-inner ${
              practiceMode === 'flashcard' && isFlipped ? 'is-flipped' : ''
            }`}
          >
            {/* Sisi Depan */}
            <div
              aria-hidden={practiceMode === 'flashcard' && isFlipped}
              className={`[grid-area:stack] flip-3d-face w-full max-h-full flex items-center justify-center ${
                practiceMode === 'flashcard' && isFlipped ? 'flip-3d-face-hidden' : ''
              }`}
            >
              <div className="flex flex-col items-center justify-center space-y-2.5 sm:space-y-4 w-full max-h-full overflow-y-auto px-2">
                {practiceMode === 'quiz' && quizDirection === 'id_to_jp' ? (
                  <div
                    className={`${getVocabMeaningSize(currentWord?.meaning)} font-black text-accent font-meaning leading-snug break-words max-w-2xl`}
                  >
                    {currentWord?.meaning}
                  </div>
                ) : practiceMode === 'quiz' && quizDirection === 'kanji_to_kana' && currentWord?.kanji ? (
                  <div
                    className={`${getVocabPrimarySize(currentWord.kanji)} font-black text-ink tracking-wide font-japanese leading-tight break-words max-w-full`}
                  >
                    {currentWord.kanji}
                  </div>
                ) : (
                  <>
                    {currentWord?.kanji ? (
                      <>
                        <div
                          className={`${getVocabPrimarySize(currentWord.kanji)} font-black text-ink tracking-wide font-japanese leading-tight break-words max-w-full`}
                        >
                          {currentWord.kanji}
                        </div>
                        <div
                          className={`${getVocabSubSize(currentWord.kana)} font-bold text-accent font-japanese leading-snug break-words max-w-full`}
                        >
                          {currentWord.kana}
                        </div>
                      </>
                    ) : (
                      <div
                        className={`${getVocabPrimarySize(currentWord?.kana)} font-black text-ink tracking-wide font-japanese leading-tight break-words max-w-full`}
                      >
                        {currentWord?.kana}
                      </div>
                    )}

                    {practiceMode === 'flashcard' && showRomajiFront && currentWord?.romaji && (
                      <div className="text-base sm:text-xl md:text-2xl font-medium text-muted tracking-wide break-words max-w-full">
                        {currentWord.romaji}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Sisi Belakang (Arti Kosakata) */}
            <div
              aria-hidden={!(practiceMode === 'flashcard' && isFlipped)}
              className={`[grid-area:stack] flip-3d-face-back w-full max-h-full flex items-center justify-center ${
                !(practiceMode === 'flashcard' && isFlipped) ? 'flip-3d-face-hidden' : ''
              }`}
            >
              <div className="flex flex-col items-center justify-center space-y-2.5 sm:space-y-4 w-full max-h-full overflow-y-auto px-2 sm:px-6">
                <div
                  className={`${getVocabBackPrimarySize(currentWord?.kanji || currentWord?.kana)} font-black text-ink font-japanese leading-tight break-words max-w-full`}
                >
                  {currentWord?.kanji || currentWord?.kana}
                </div>
                <div
                  className={`${getVocabSubSize(`${currentWord?.kana ?? ''}${currentWord?.romaji ? ` • ${currentWord.romaji}` : ''}`)} font-medium text-muted leading-snug break-words max-w-full`}
                >
                  {currentWord?.kana}
                  {currentWord?.romaji && (
                    <> • <span className="italic">{currentWord.romaji}</span></>
                  )}
                </div>

                <div className="pt-2.5 sm:pt-3 border-t border-line/60 w-full max-w-3xl">
                  <div
                    className={`${getVocabMeaningSize(currentWord?.meaning)} font-extrabold text-accent font-meaning break-words leading-snug`}
                  >
                    {currentWord?.meaning}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="w-full h-8 shrink-0 flex items-center justify-start">
          {practiceMode === 'flashcard' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setUsageModalOpen(true)
              }}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink hover:text-accent font-medium text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
              title="Lihat Penggunaan Kosakata"
              aria-label="Lihat Penggunaan Kosakata"
            >
              <svg className="w-4 h-4 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
              <span className="hidden sm:inline">Penggunaan</span>
            </button>
          )}
        </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Control Buttons */}
      <div className="space-y-3">
        {practiceMode === 'flashcard' && currentWord && (
          isFlipped ? (
            isMistakeFlashcard ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3" role="group" aria-label="Evaluasi Latihan Perbaikan">
                  <button
                    type="button"
                    onClick={() => handleRateFlashcard('again')}
                    className="flex flex-col items-center justify-center py-2.5 px-3 rounded-xl border border-error/40 bg-error/10 hover:bg-error/20 hover:border-error text-error font-semibold cursor-pointer transition-colors"
                  >
                    <span className="text-xs sm:text-sm font-bold leading-tight">Masih Lupa (Ulangi)</span>
                    <span className="text-[10px] sm:text-xs opacity-80 font-medium mt-0.5 leading-tight">Tekan 1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateFlashcard('good')}
                    className="flex flex-col items-center justify-center py-2.5 px-3 rounded-xl border border-success/40 bg-success/10 hover:bg-success/20 hover:border-success text-success font-semibold cursor-pointer transition-colors"
                  >
                    <span className="text-xs sm:text-sm font-bold leading-tight">Sudah Paham (Lanjut)</span>
                    <span className="text-[10px] sm:text-xs opacity-80 font-medium mt-0.5 leading-tight">Tekan 2</span>
                  </button>
                </div>
                <p className="text-[11px] text-muted text-center">
                  Latihan perbaikan instan — jadwal FSRS tetap menunggu waktu review berikutnya.
                </p>
              </div>
            ) : (
              <FsrsRatingBar
                stat={currentStat}
                cardKey={`${currentWord.id}-${currentStat?.lastReviewedAt ?? 0}`}
                onRate={handleRateFlashcard}
              />
            )
          ) : (
            <button
              type="button"
              onClick={() => setIsFlipped(true)}
              className="w-full h-12 rounded-xl bg-accent hover:bg-accent/90 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
            >
              <span>Lihat Jawaban (Flip)</span>
              <span className="text-xs opacity-80 hidden sm:inline">(Spasi)</span>
            </button>
          )
        )}

        {practiceMode === 'quiz' && (
          <>
            {/* Multiple Choice Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {quizOptions.map((opt, idx) => {
                const isAnswered = selectedOptionId !== null
                const isSelected = selectedOptionId === opt.id
                const isCorrectOption = opt.id === currentWord?.id

                let btnStyle = 'bg-panel border-2 border-line hover:border-accent hover:bg-pill/50 text-ink'
                if (isAnswered) {
                  if (isCorrectOption) {
                    btnStyle = 'bg-success/15 border-2 border-success text-success font-bold'
                  } else if (isSelected) {
                    btnStyle = 'bg-error/15 border-2 border-error text-error font-bold'
                  } else {
                    btnStyle = 'bg-panel border-2 border-line/50 text-muted opacity-60'
                  }
                }

                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    disabled={isAnswered}
                    whileTap={!isAnswered ? { scale: 0.97 } : undefined}
                    animate={
                      isAnswered && isCorrectOption
                        ? { scale: [1, 1.03, 1] }
                        : isAnswered && isSelected && !isCorrectOption
                          ? { x: [0, -6, 6, -4, 4, 0] }
                          : { scale: 1, x: 0 }
                    }
                    transition={{ duration: 0.3 }}
                    onClick={() => handleSelectOption(opt)}
                    className={`min-h-14 px-4 py-2.5 rounded-2xl text-sm sm:text-base font-semibold flex items-center gap-3 text-left transition-colors cursor-pointer disabled:cursor-default ${btnStyle}`}
                  >
                    <span className="w-6 h-6 rounded-lg bg-pill border border-line text-xs font-bold flex items-center justify-center shrink-0 text-ink">
                      {idx + 1}
                    </span>
                    {quizDirection === 'id_to_jp' ? (
                      <div className="flex flex-wrap items-baseline gap-1.5 min-w-0">
                        <span className="font-japanese font-bold text-base sm:text-lg leading-snug">
                          {opt.kanji || opt.kana}
                        </span>
                        {opt.kanji && (
                          <span className="text-xs text-muted font-japanese">({opt.kana})</span>
                        )}
                      </div>
                    ) : quizDirection === 'kanji_to_kana' ? (
                      <span className="font-japanese font-bold break-words leading-snug">{opt.kana}</span>
                    ) : (
                      <span className="font-meaning break-words leading-snug">{opt.meaning}</span>
                    )}
                  </motion.button>
                )
              })}
            </div>

            {/* Tombol Lanjut Cepat Hanya Muncul Setelah Soal Dijawab */}
            {selectedOptionId !== null && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleNext}
                  className="h-10 px-5 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>{currentIndex + 1 >= totalCards ? 'Lihat Hasil' : 'Soal Berikutnya'}</span>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              </div>
            )}
          </>
        )}
      </div>
        </>
      )}

      {/* Modal Penggunaan Kosakata */}
      <dialog id="usage_modal" className={`modal ${usageModalOpen ? 'modal-open' : ''}`}>
        <div className="modal-box bg-panel border border-line text-ink w-[calc(100%-2rem)] max-w-lg p-4 sm:p-6 max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-line pb-2.5 sm:pb-3">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 sm:w-5 sm:h-5 text-accent shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
              <h3 className="font-bold text-base sm:text-lg text-ink">Penggunaan Kosakata</h3>
            </div>
            <button
              type="button"
              className="btn btn-xs sm:btn-sm btn-ghost btn-circle text-muted hover:text-ink cursor-pointer"
              onClick={() => setUsageModalOpen(false)}
            >
              ✕
            </button>
          </div>

          <div className="py-3 sm:py-4 space-y-3 sm:space-y-4">
            <div className="bg-pill/60 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-line flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xl sm:text-2xl font-black text-ink font-japanese break-words">
                  {currentWord?.kanji || currentWord?.kana}
                </div>
                <div className="text-xs sm:text-sm font-medium text-muted break-words">
                  {currentWord?.kana}
                  {currentWord?.romaji && (
                    <> • <span className="italic">{currentWord.romaji}</span></>
                  )}
                </div>
              </div>
              <span className="badge badge-soft badge-accent badge-xs sm:badge-sm font-semibold shrink-0">
                {currentWord?.type || 'Kosakata'}
              </span>
            </div>

            <div>
              <div className="text-[11px] sm:text-xs font-bold text-muted uppercase tracking-wider mb-1">
                Arti Kosakata
              </div>
              <div className="text-base sm:text-lg font-bold text-ink font-meaning break-words">
                {currentWord?.meaning}
              </div>
            </div>

            {currentWord?.exampleJp ? (
              <div className="space-y-1.5 sm:space-y-2 pt-2 border-t border-line/60">
                <div className="text-[11px] sm:text-xs font-bold text-muted uppercase tracking-wider">
                  Contoh Kalimat / Pola Penggunaan
                </div>
                <div className="bg-pill/40 p-3 sm:p-3.5 rounded-xl border border-line space-y-1">
                  <div className="text-sm sm:text-lg font-bold text-ink font-japanese break-words">
                    {currentWord.exampleJp}
                  </div>
                  {currentWord.exampleId && (
                    <div className="text-xs sm:text-sm text-muted break-words">
                      {currentWord.exampleId}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="pt-2 border-t border-line/60 text-xs sm:text-sm text-muted">
                Belum ada contoh kalimat khusus untuk kata ini.
              </div>
            )}
          </div>

          <div className="modal-action border-t border-line pt-3 mt-2">
            <button
              type="button"
              className="btn btn-sm sm:btn-md bg-accent hover:opacity-90 text-white border-0 font-semibold px-5 sm:px-6 rounded-xl cursor-pointer"
              onClick={() => setUsageModalOpen(false)}
            >
              Tutup
            </button>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop" onClick={() => setUsageModalOpen(false)}>
          <button>close</button>
        </form>
      </dialog>

      {/* Modal Konfirmasi Keluar dari Quiz */}
      <dialog id="confirm_exit_quiz_modal" className={`modal ${confirmExitAction !== null ? 'modal-open' : ''}`}>
        <div className="modal-box bg-panel border border-line text-ink max-w-md">
          <h3 className="font-bold text-lg text-ink">Quiz Sedang Berjalan</h3>
          <p className="py-3 text-sm text-muted">
            Anda baru menyelesaikan <strong className="text-ink">{totalReviewed} dari {totalCards}</strong> soal. Jika keluar sekarang, sesi Quiz ini tidak akan tercatat di Riwayat Sesi. Yakin ingin keluar dari Quiz?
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
