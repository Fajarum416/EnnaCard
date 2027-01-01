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
import { gradeMultipleChoice } from '../../lib/fsrs'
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
  speakJapanese,
  triggerHaptic,
} from '../../lib/quizFeedback'
import { ArrowLeft, Volume2 } from 'lucide-react'
import { ConfirmModal } from '../../components/ui/Primitives'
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

const DONT_KNOW_OPTION_ID = '__dont_know__'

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
      void recordVocabAnswer(currentWord.id, validLevel.toUpperCase(), chapterNum, isCorrect, rating, {
        mode: 'flashcard',
        direction: null,
        dontKnow: false,
        responseMs: null,
      })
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

  const commitQuizAnswer = useCallback(
    (isCorrect: boolean, selectedId: string) => {
      if (!currentWord || selectedOptionId !== null) return
      setSelectedOptionId(selectedId)
      if (isCorrect) {
        playCorrectSound()
        triggerHaptic('success')
        setCorrectPulseKey((k) => k + 1)
      } else {
        playWrongSound()
        triggerHaptic('error')
      }
      const responseMs = Math.max(0, Math.round(responseTimerRef.current.getElapsedMs()))
      const rating = gradeMultipleChoice(isCorrect)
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
        void recordVocabAnswer(currentWord.id, validLevel.toUpperCase(), chapterNum, isCorrect, rating, {
          mode: 'quiz',
          direction: quizDirection,
          dontKnow: selectedId === DONT_KNOW_OPTION_ID,
          responseMs,
        })
        void scheduleFsrsReminderNotification(true)
      }
      if (isCorrect) {
        setSessionCorrect((c) => c + 1)
        clearAutoAdvance()
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          handleNext()
        }, 700)
      } else {
        setSessionIncorrect((c) => c + 1)
        setQuizMistakes((prev) => (prev.some((w) => w.id === currentWord.id) ? prev : [...prev, currentWord]))
        clearAutoAdvance()
      }
    },
    [currentWord, selectedOptionId, isMistakeDrill, validLevel, chapterNum, quizDirection, clearAutoAdvance, handleNext],
  )

  const handleSelectOption = useCallback((option: VocabWord) => {
    if (!currentWord || selectedOptionId !== null) return
    commitQuizAnswer(option.id === currentWord.id, option.id)
  }, [currentWord, selectedOptionId, commitQuizAnswer])

  const handleDontKnow = useCallback(() => {
    if (!currentWord || selectedOptionId !== null) return
    commitQuizAnswer(false, DONT_KNOW_OPTION_ID)
  }, [currentWord, selectedOptionId, commitQuizAnswer])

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
        } else if (e.key === '0' && selectedOptionId === null) {
          e.preventDefault()
          handleDontKnow()
        } else if (['1', '2', '3', '4'].includes(e.key) && selectedOptionId === null) {
          const idx = parseInt(e.key, 10) - 1
          if (quizOptions[idx]) {
            handleSelectOption(quizOptions[idx])
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleNext, handleRateFlashcard, handleSelectOption, handleDontKnow, practiceMode, quizOptions, selectedOptionId, isFlipped, isMistakeFlashcard, isQuizComplete, isFlashcardComplete, usageModalOpen, confirmExitAction])

  if (!chapterData || chapterData.words.length === 0) {
    return (
      <div className="w-full max-w-md mx-auto text-center py-12 space-y-3">
        <h2 className="text-lg font-bold text-base-content m-0">Bab Tidak Ditemukan</h2>
        <p className="text-xs text-base-content/65 m-0">Data kosakata untuk level {validLevel.toUpperCase()} Bab {chapterNum} belum tersedia.</p>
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

  if (!authLoading && !user && !isGuestChapterUnlocked(vocabChapters, validLevel, chapterNum)) {
    return (
      <div className="w-full max-w-md mx-auto card bg-base-100 border border-base-300 my-10">
        <div className="card-body p-5 text-center gap-3">
          <div className="text-3xl">🔒</div>
          <h2 className="text-lg font-bold text-base-content m-0">Bab Terkunci di Mode Tamu</h2>
          <p className="text-xs sm:text-sm text-base-content/65 m-0 leading-relaxed">
            Mode Tamu hanya membuka Bab 1 tiap level Kosakata. Masuk dengan akun Google untuk membuka{' '}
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
    <div className="w-full max-w-2xl mx-auto space-y-3">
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
          ariaLabel="Mode Latihan Kosakata"
          value={practiceMode}
          onChange={handleModeChange}
          size="sm"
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
          isMistakeDrill={isMistakeFlashcard}
          backTo={`/vocab?level=${validLevel}`}
          onStartFreePractice={() => initFlashcardQueue(true)}
          onStartQuiz={() => applyModeChange('quiz')}
        />
      ) : practiceMode === 'quiz' && isQuizComplete ? (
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
                Putaran Quiz selesai untuk {chapterData.title}.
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
                  alt="Stiker hasil Quiz"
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
              <SessionXpBadge module="vocab" totalCards={totalReviewed} correctCards={sessionCorrect} />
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
                  Kosakata yang Masih Salah ({quizMistakes.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {quizMistakes.map((word) => (
                    <div
                      key={word.id}
                      className="rounded-lg bg-error/10 border border-error/25 p-2.5 flex flex-col gap-0.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-bold text-base-content font-jp">
                          {word.kanji || word.kana}
                        </span>
                        <span className="text-[11px] text-base-content/60 font-jp">{word.kana}</span>
                      </div>
                      <div className="text-xs font-semibold text-error">{word.meaning}</div>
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
                    className="btn btn-primary btn-sm"
                  >
                    Hafalkan di Flashcard ({quizMistakes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRestartQuiz(true)}
                    className="btn btn-outline border-base-300 btn-sm"
                  >
                    Ulangi yang Salah ({quizMistakes.length})
                  </button>
                </>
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
                className="btn btn-ghost btn-sm no-underline"
              >
                Daftar Bab
              </Link>
            </div>
          </div>
        </motion.div>
      ) : (
        <>
          {practiceMode === 'quiz' && isMistakeDrill && (
            <div role="status" className="alert alert-warning alert-soft py-2 px-3 text-xs text-center flex justify-center">
              <span>Latihan perbaikan: tidak mengubah jadwal dan tidak mendapat XP.</span>
            </div>
          )}

          {/* Soft Nudge Banner saat ada kosakata bab yang sudah jatuh tempo FSRS */}
          {practiceMode === 'quiz' && !isMistakeDrill && dueLearnedCount > 0 && !dismissedDueNudge && (
            <div role="alert" className="alert alert-info alert-soft py-2 px-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Ada <strong>{dueLearnedCount} kosakata</strong> jatuh tempo review FSRS di bab ini.
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleDueNudgeReview}
                  className="btn btn-primary btn-xs"
                >
                  Review Flashcard
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedDueNudge(true)}
                  aria-label="Tutup pengingat review"
                  className="btn btn-ghost btn-xs btn-square"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* Progress Strip */}
          {practiceMode === 'quiz' ? (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-box bg-base-100 border border-base-300 py-2 px-2">
                <div className="text-[10px] text-base-content/60">Akurasi</div>
                <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-base-content">
                  {accuracy}%
                </div>
              </div>
              <div className="rounded-box bg-base-100 border border-base-300 py-2 px-2">
                <div className="text-[10px] text-base-content/60">Soal</div>
                <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-base-content">
                  {currentIndex + 1}<span className="text-xs font-normal text-base-content/55">/{totalCards}</span>
                </div>
              </div>
              <div className="rounded-box bg-base-100 border border-base-300 py-2 px-2">
                <div className="text-[10px] text-base-content/60">Status</div>
                <div className="text-xs sm:text-sm font-bold text-primary leading-tight">
                  {getMasteryLabel(currentStat?.box)}
                </div>
              </div>
            </div>
          ) : practiceMode !== 'flashcard' ? (
            <div className="flex items-center justify-between text-[11px] text-base-content/60 px-0.5">
              <span>Sisa <strong className="font-mono text-base-content">{totalCards}</strong> kartu</span>
              <span>{getMasteryLabel(currentStat?.box)}</span>
            </div>
          ) : null}

          {practiceMode === 'flashcard' ? (
            <div className="min-h-[calc(100dvh-180px)] flex flex-col justify-center gap-3 pb-2">
              <div className="flex items-center justify-between text-[11px] text-base-content/60 px-0.5">
                <span>Sisa <strong className="font-mono text-base-content">{totalCards}</strong> kartu</span>
                <span>{getMasteryLabel(currentStat?.box)}</span>
              </div>
              {/* Flashcard 3D */}
              <div className="flip-3d-scene w-full">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${currentWord?.id ?? 'none'}-${currentIndex}-${cardAnimTick}`}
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
                      <div className="flex items-center justify-between gap-2 text-[11px] text-base-content/60 shrink-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="badge badge-soft badge-primary badge-xs font-semibold truncate">
                            {currentWord?.type || 'Kosakata'}
                          </span>
                          {isFreePractice && (
                            <span className="badge badge-soft badge-accent badge-xs font-semibold">Bebas</span>
                          )}
                          {isMistakeFlashcard && (
                            <span className="badge badge-soft badge-warning badge-xs font-semibold">Perbaikan</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {currentWord && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                speakJapanese(currentWord.kanji || currentWord.kana, 0)
                              }}
                              aria-label="Dengarkan pelafalan Jepang"
                              className="btn btn-ghost btn-xs btn-square"
                            >
                              <Volume2 className="w-4 h-4 text-primary" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setUsageModalOpen(true)
                            }}
                            className="btn btn-ghost btn-xs px-2"
                          >
                            Contoh
                          </button>
                        </div>
                      </div>

                      {/* 3D Content */}
                      <div className="flip-3d-scene w-full flex-1 min-h-0 flex items-center justify-center overflow-hidden">
                        <div
                          className={`grid [grid-template-areas:'stack'] place-items-center w-full h-full transition-transform duration-500 flip-3d-inner ${
                            isFlipped ? 'is-flipped' : ''
                          }`}
                        >
                          {/* Front */}
                          <div
                            aria-hidden={isFlipped}
                            className={`[grid-area:stack] flip-3d-face flex flex-col items-center justify-center space-y-2 px-2 ${
                              isFlipped ? 'flip-3d-face-hidden' : ''
                            }`}
                          >
                            {currentWord?.kanji ? (
                              <>
                                <div className={`${getVocabPrimarySize(currentWord.kanji)} font-jp font-bold text-base-content leading-tight break-words`}>
                                  {currentWord.kanji}
                                </div>
                                <div className={`${getVocabSubSize(currentWord.kana)} font-medium text-primary font-jp`}>
                                  {currentWord.kana}
                                </div>
                              </>
                            ) : (
                              <div className={`${getVocabPrimarySize(currentWord?.kana)} font-jp font-bold text-base-content leading-tight break-words`}>
                                {currentWord?.kana}
                              </div>
                            )}
                            {showRomajiFront && currentWord?.romaji && (
                              <div className="text-xs sm:text-sm font-mono text-base-content/60">
                                {currentWord.romaji}
                              </div>
                            )}
                          </div>

                          {/* Back */}
                          <div
                            aria-hidden={!isFlipped}
                            className={`[grid-area:stack] flip-3d-face-back flex flex-col items-center justify-center space-y-2 px-2 w-full ${
                              !isFlipped ? 'flip-3d-face-hidden' : ''
                            }`}
                          >
                            <div className={`${getVocabBackPrimarySize(currentWord?.kanji || currentWord?.kana)} font-bold font-jp text-base-content leading-tight`}>
                              {currentWord?.kanji || currentWord?.kana}
                            </div>
                            <div className="text-xs font-mono text-base-content/60">
                              {currentWord?.kana}{currentWord?.romaji ? ` · ${currentWord.romaji}` : ''}
                            </div>
                            <div className="text-base sm:text-lg font-bold text-primary pt-1 border-t border-base-300 w-full max-w-sm">
                              {currentWord?.meaning}
                            </div>
                            {currentWord?.exampleJp && (
                              <div className="rounded-lg bg-base-200 p-2.5 text-left w-full max-w-sm space-y-0.5">
                                <p className="font-jp text-xs font-semibold text-base-content m-0">{currentWord.exampleJp}</p>
                                {currentWord.exampleId && (
                                  <p className="text-[11px] text-base-content/65 m-0">{currentWord.exampleId}</p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-base-content/50 shrink-0">
                        {isFlipped ? 'Pilih tingkat penguasaan di bawah' : 'Ketuk kartu atau tekan Spasi untuk membalik'}
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Flashcard Controls (fixed min-height so card never jumps up when flipped) */}
              <div className="min-h-[126px] sm:min-h-[134px] flex flex-col justify-start">
              {currentWord && (
                isFlipped ? (
                  isMistakeFlashcard ? (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Evaluasi Latihan Perbaikan">
                        <button
                          type="button"
                          onClick={() => handleRateFlashcard('again')}
                          className="btn btn-soft btn-error h-auto min-h-[56px] sm:min-h-[60px] py-2.5 flex-col gap-0.5"
                        >
                          <span className="text-sm font-bold leading-none">Masih Lupa</span>
                          <span className="text-xs font-mono opacity-80 leading-none">Tekan 1</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRateFlashcard('good')}
                          className="btn btn-soft btn-success h-auto min-h-[56px] sm:min-h-[60px] py-2.5 flex-col gap-0.5"
                        >
                          <span className="text-sm font-bold leading-none">Sudah Paham</span>
                          <span className="text-xs font-mono opacity-80 leading-none">Tekan 2</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-base-content/55 text-center m-0">
                        Latihan perbaikan: tidak mengubah jadwal dan tidak mendapat XP.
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
                    className="btn btn-primary btn-md w-full"
                  >
                    Lihat Jawaban <span className="hidden sm:inline opacity-80 font-normal">(Spasi)</span>
                  </button>
                )
              )}
              </div>
            </div>
          ) : (
            /* Single-Card Quiz View */
            <div className="card bg-base-100 border border-base-300">
              <div className="card-body px-4 py-6 sm:px-6 sm:py-8 gap-6">
                <div className="flex items-center justify-between text-[11px] text-base-content/60">
                  <div className="flex items-center gap-1.5">
                    <span className="badge badge-soft badge-primary badge-xs font-semibold">
                      {VOCAB_DIRECTION_LABELS[quizDirection]}
                    </span>
                    {isMistakeDrill && (
                      <span className="badge badge-soft badge-warning badge-xs font-semibold">Perbaikan</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {currentWord && (
                      <button
                        type="button"
                        onClick={() => speakJapanese(currentWord.kanji || currentWord.kana, 0)}
                        className="btn btn-ghost btn-xs btn-square"
                        aria-label="Dengarkan pelafalan"
                      >
                        <Volume2 className="w-4 h-4 text-primary" />
                      </button>
                    )}
                    <span className="hidden sm:inline">Tekan 1–4 · 0: Tidak tahu</span>
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${currentWord?.id ?? 'none'}-${currentIndex}-${cardAnimTick}`}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                    className="min-h-[210px] sm:min-h-[240px] flex flex-col items-center justify-center text-center gap-1.5 px-2 py-4 sm:py-6"
                  >
                    {quizDirection === 'id_to_jp' ? (
                      <div className={`${getVocabMeaningSize(currentWord?.meaning)} font-bold text-primary leading-snug break-words max-w-xl`}>
                        {currentWord?.meaning}
                      </div>
                    ) : quizDirection === 'kanji_to_kana' && currentWord?.kanji ? (
                      <div className={`${getVocabPrimarySize(currentWord.kanji)} font-bold text-base-content font-jp leading-tight`}>
                        {currentWord.kanji}
                      </div>
                    ) : (
                      <>
                        {currentWord?.kanji ? (
                          <>
                            <div className={`${getVocabPrimarySize(currentWord.kanji)} font-bold text-base-content font-jp leading-tight`}>
                              {currentWord.kanji}
                            </div>
                            <div className={`${getVocabSubSize(currentWord.kana)} font-medium text-primary font-jp`}>
                              {currentWord.kana}
                            </div>
                          </>
                        ) : (
                          <div className={`${getVocabPrimarySize(currentWord?.kana)} font-bold text-base-content font-jp leading-tight`}>
                            {currentWord?.kana}
                          </div>
                        )}
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 pt-1">
                  {quizOptions.map((opt, idx) => {
                    const isAnswered = selectedOptionId !== null
                    const isSelected = selectedOptionId === opt.id
                    const isCorrectOption = opt.id === currentWord?.id

                    let btnStyle = 'btn-outline border-base-300 bg-base-200/50 text-base-content hover:border-primary hover:bg-primary/5'
                    if (isAnswered) {
                      if (isCorrectOption) {
                        btnStyle = 'btn-success btn-soft border-success text-success font-bold'
                      } else if (isSelected) {
                        btnStyle = 'btn-error btn-soft border-error text-error font-bold'
                      } else {
                        btnStyle = 'btn-outline border-base-300/60 text-base-content/45 opacity-60'
                      }
                    }

                    return (
                      <motion.button
                        key={opt.id}
                        type="button"
                        disabled={isAnswered}
                        whileTap={!isAnswered ? { scale: 0.98 } : undefined}
                        animate={
                          isAnswered && isCorrectOption
                            ? { scale: [1, 1.02, 1] }
                            : isAnswered && isSelected && !isCorrectOption
                              ? { x: [0, -6, 6, -4, 4, 0] }
                              : { scale: 1, x: 0 }
                        }
                        transition={{ duration: 0.3 }}
                        onClick={() => handleSelectOption(opt)}
                        className={`btn h-auto min-h-[52px] sm:min-h-[56px] py-3 px-4 justify-start gap-3 text-left font-medium cursor-pointer disabled:cursor-default ${btnStyle}`}
                      >
                        <kbd className="kbd kbd-xs font-mono shrink-0">{idx + 1}</kbd>
                        {quizDirection === 'id_to_jp' ? (
                          <div className="flex flex-wrap items-baseline gap-1.5 min-w-0">
                            <span className="font-jp font-bold text-sm sm:text-base leading-snug">
                              {opt.kanji || opt.kana}
                            </span>
                            {opt.kanji && (
                              <span className="text-[11px] opacity-75 font-jp">({opt.kana})</span>
                            )}
                          </div>
                        ) : quizDirection === 'kanji_to_kana' ? (
                          <span className="font-jp font-bold text-sm sm:text-base break-words leading-snug">{opt.kana}</span>
                        ) : (
                          <span className="text-sm sm:text-base break-words leading-snug">{opt.meaning}</span>
                        )}
                      </motion.button>
                    )
                  })}
                </div>

                {selectedOptionId === null && (
                  <button
                    type="button"
                    onClick={handleDontKnow}
                    className="btn btn-outline border-base-300 text-base-content/75 btn-sm w-full gap-2"
                  >
                    <kbd className="kbd kbd-xs font-mono">0</kbd>
                    <span>Tidak Tahu</span>
                  </button>
                )}

                {selectedOptionId !== null && currentWord && selectedOptionId !== currentWord.id && (
                  <div
                    role="status"
                    className="rounded-box bg-error/10 border border-error/25 p-3.5 text-left space-y-1"
                  >
                    <p className="text-[11px] font-semibold text-error uppercase tracking-wider m-0">
                      {selectedOptionId === DONT_KNOW_OPTION_ID ? 'Jawaban Benar' : 'Kurang tepat — Jawaban Benar'}
                    </p>
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-jp font-bold text-lg text-base-content">
                        {currentWord.kanji || currentWord.kana}
                      </span>
                      {currentWord.kanji && (
                        <span className="font-jp text-sm text-base-content/75">{currentWord.kana}</span>
                      )}
                      {currentWord.romaji && (
                        <span className="font-mono text-xs text-base-content/60">({currentWord.romaji})</span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-success m-0">{currentWord.meaning}</p>
                  </div>
                )}

                {selectedOptionId !== null && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="btn btn-primary btn-sm px-5 gap-1.5"
                    >
                      <span>{currentIndex + 1 >= totalCards ? 'Lihat Hasil' : 'Lanjut'}</span>
                      <kbd className="kbd kbd-xs font-mono bg-primary-content/20 border-primary-content/30 text-primary-content hidden sm:inline">Enter</kbd>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Penggunaan Kosakata */}
      {usageModalOpen && (
        <dialog id="usage_modal" className="modal modal-open modal-bottom sm:modal-middle" open>
          <div className="modal-box bg-base-100 border border-base-300 text-base-content p-4 sm:p-5 pb-safe sm:pb-5 max-w-lg max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-base-300 pb-2.5">
              <h3 className="font-bold text-sm sm:text-base m-0">Penggunaan Kosakata</h3>
              <button
                type="button"
                className="btn btn-xs btn-ghost btn-square"
                onClick={() => setUsageModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="py-3 space-y-3">
              <div className="bg-base-200 p-3 rounded-box border border-base-300 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xl font-bold font-jp break-words">
                    {currentWord?.kanji || currentWord?.kana}
                  </div>
                  <div className="text-xs text-base-content/65 break-words">
                    {currentWord?.kana}
                    {currentWord?.romaji && <> · <span className="font-mono">{currentWord.romaji}</span></>}
                  </div>
                </div>
                <span className="badge badge-soft badge-primary badge-xs font-semibold shrink-0">
                  {currentWord?.type || 'Kosakata'}
                </span>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-base-content/60 uppercase tracking-wider mb-0.5">
                  Arti Kosakata
                </div>
                <div className="text-base font-bold text-primary break-words">
                  {currentWord?.meaning}
                </div>
              </div>

              {currentWord?.exampleJp ? (
                <div className="space-y-1.5 pt-2 border-t border-base-300">
                  <div className="text-[11px] font-semibold text-base-content/60 uppercase tracking-wider">
                    Contoh Kalimat
                  </div>
                  <div className="bg-base-200 p-3 rounded-box border border-base-300 space-y-1">
                    <div className="text-sm sm:text-base font-bold font-jp break-words">
                      {currentWord.exampleJp}
                    </div>
                    {currentWord.exampleId && (
                      <div className="text-xs text-base-content/65 break-words">
                        {currentWord.exampleId}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pt-2 border-t border-base-300 text-xs text-base-content/60">
                  Belum ada contoh kalimat khusus untuk kata ini.
                </div>
              )}
            </div>

            <div className="modal-action border-t border-base-300 pt-2.5 mt-1">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setUsageModalOpen(false)}
              >
                Tutup
              </button>
            </div>
          </div>
          <div className="modal-backdrop bg-black/50" onClick={() => setUsageModalOpen(false)} />
        </dialog>
      )}

      {/* Modal Konfirmasi Keluar dari Quiz */}
      <ConfirmModal
        open={confirmExitAction !== null}
        title="Quiz Sedang Berjalan"
        description={`Kamu baru menyelesaikan ${totalReviewed} dari ${totalCards} soal. Jika keluar sekarang, sesi Quiz ini tidak akan tercatat di Riwayat Sesi. Yakin ingin keluar?`}
        confirmLabel="Ya, Keluar Quiz"
        cancelLabel="Lanjut Quiz"
        danger
        onCancel={() => setConfirmExitAction(null)}
        onConfirm={handleConfirmExit}
      />
    </div>
  )
}
