import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BarChart3, BookOpen, Languages } from 'lucide-react'
import { useDailyXpStatus } from '../hooks/useDailyXpStatus'
import { requestQuizLeaveGuard } from '../lib/quizNavigationGuard'
import { isDue } from '../lib/srs'
import { useAuth } from '../store/useAuth'
import { useContentStore } from '../store/useContentStore'
import { useKanjiStore } from '../store/useKanjiStore'
import { useSelection } from '../store/useSelection'
import { useVocabStore } from '../store/useVocabStore'

const SEEN_VOCAB_KEY = 'ennacard_seen_vocab_chapters_v1'
const SEEN_KANJI_KEY = 'ennacard_seen_kanji_chapters_v1'

function readSeenKeys(storageKey: string): string[] | null {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : null
  } catch {
    return null
  }
}

function writeSeenKeys(storageKey: string, keys: string[]): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(keys))
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export interface DockTabStatus {
  color: 'error' | 'warning' | 'info'
  label: string
}

function DockStatusDot({ status }: { status: DockTabStatus }) {
  const colorClass =
    status.color === 'warning'
      ? 'status-warning'
      : status.color === 'info'
        ? 'status-info'
        : 'status-error'

  return (
    <span
      aria-label={status.label}
      title={status.label}
      className={`status status-md ${colorClass} absolute -top-1 -right-1.5 pointer-events-none`}
    />
  )
}

export function resolveDockStatuses(input: {
  pathname: string
  isStudent: boolean
  hasKanaDue: boolean
  hasVocabDue: boolean
  hasKanjiDue: boolean
  hasNewVocabChapter: boolean
  hasNewKanjiChapter: boolean
  todayQuizCorrect: number | null
}): {
  home: DockTabStatus | null
  kana: DockTabStatus | null
  vocab: DockTabStatus | null
  kanji: DockTabStatus | null
} {
  const isHome = input.pathname === '/'
  const isKana = isKanaDockActive(input.pathname)
  const isVocab = input.pathname.startsWith('/vocab')
  const isKanji = input.pathname.startsWith('/kanji')

  const hasAnyDue = input.isStudent && (input.hasKanaDue || input.hasVocabDue || input.hasKanjiDue)
  const hasPendingMission =
    input.isStudent && (hasAnyDue || (input.todayQuizCorrect !== null && input.todayQuizCorrect === 0))

  return {
    home:
      !isHome && hasPendingMission
        ? { color: 'warning', label: 'Misi harian belum tuntas' }
        : null,
    kana:
      !isKana && input.isStudent && input.hasKanaDue
        ? { color: 'error', label: 'Ada kartu Kana jatuh tempo' }
        : null,
    vocab: !isVocab
      ? input.isStudent && input.hasVocabDue
        ? { color: 'error', label: 'Ada Kosakata jatuh tempo' }
        : input.hasNewVocabChapter
          ? { color: 'info', label: 'Ada bab Kosakata baru' }
          : null
      : null,
    kanji: !isKanji
      ? input.isStudent && input.hasKanjiDue
        ? { color: 'error', label: 'Ada Kanji jatuh tempo' }
        : input.hasNewKanjiChapter
          ? { color: 'info', label: 'Ada bab Kanji baru' }
          : null
      : null,
  }
}

interface MobileDockProps {
  pathname: string
  showKana: boolean
  kanaTarget: string
  showVocab: boolean
  showKanji: boolean
  showDashboard: boolean
}

/**
 * Menyembunyikan Bottom Dock saat membuka panel Admin, sesi latihan isi Kana
 * (`/practice/hiragana` & `/practice/katakana`), atau sesi Flashcard/Quiz per bab
 * Kosakata & Kanji (`/vocab/:level/:chapter` & `/kanji/:level/:chapter`) agar area belajar lebih lega.
 */
export function shouldHideMobileDock(pathname: string): boolean {
  if (pathname.startsWith('/admin') || pathname.startsWith('/practice/')) return true
  return /^\/(vocab|kanji)\/[^/]+\/[^/]+/.test(pathname)
}

export function isKanaDockActive(pathname: string): boolean {
  return (
    pathname.startsWith('/hiragana') ||
    pathname.startsWith('/katakana') ||
    pathname.startsWith('/practice/')
  )
}

export function MobileDock({
  pathname,
  showKana,
  kanaTarget,
  showVocab,
  showKanji,
  showDashboard,
}: MobileDockProps) {
  const navigate = useNavigate()
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const kanaStats = useSelection((s) => s.stats)
  const vocabStats = useVocabStore((s) => s.stats)
  const kanjiStats = useKanjiStore((s) => s.stats)
  const vocabChapters = useContentStore((s) => s.vocabChapters)
  const kanjiChapters = useContentStore((s) => s.kanjiChapters)
  const dailyXpStatus = useDailyXpStatus()

  const isStudent = Boolean(user && role !== 'admin')

  const hasKanaDue = useMemo(
    () => isStudent && Object.values(kanaStats).some((s) => s && s.ok + s.no > 0 && isDue(s)),
    [isStudent, kanaStats],
  )
  const hasVocabDue = useMemo(
    () => isStudent && Object.values(vocabStats).some((s) => s && s.ok + s.no > 0 && isDue(s)),
    [isStudent, vocabStats],
  )
  const hasKanjiDue = useMemo(
    () => isStudent && Object.values(kanjiStats).some((s) => s && s.ok + s.no > 0 && isDue(s)),
    [isStudent, kanjiStats],
  )

  const vocabKeys = useMemo(
    () => vocabChapters.map((c) => `${c.level}:${c.chapter}`),
    [vocabChapters],
  )
  const kanjiKeys = useMemo(
    () => kanjiChapters.map((c) => `${c.level}:${c.chapter}`),
    [kanjiChapters],
  )

  const [hasNewVocabChapter, setHasNewVocabChapter] = useState(false)
  const [hasNewKanjiChapter, setHasNewKanjiChapter] = useState(false)

  const isVocab = pathname.startsWith('/vocab')
  const isKanji = pathname.startsWith('/kanji')

  useEffect(() => {
    if (vocabKeys.length === 0) {
      setHasNewVocabChapter(false)
      return
    }
    const seen = readSeenKeys(SEEN_VOCAB_KEY)
    if (!seen || isVocab) {
      writeSeenKeys(SEEN_VOCAB_KEY, vocabKeys)
      setHasNewVocabChapter(false)
      return
    }
    const seenSet = new Set(seen)
    setHasNewVocabChapter(vocabKeys.some((k) => !seenSet.has(k)))
  }, [vocabKeys, isVocab])

  useEffect(() => {
    if (kanjiKeys.length === 0) {
      setHasNewKanjiChapter(false)
      return
    }
    const seen = readSeenKeys(SEEN_KANJI_KEY)
    if (!seen || isKanji) {
      writeSeenKeys(SEEN_KANJI_KEY, kanjiKeys)
      setHasNewKanjiChapter(false)
      return
    }
    const seenSet = new Set(seen)
    setHasNewKanjiChapter(kanjiKeys.some((k) => !seenSet.has(k)))
  }, [kanjiKeys, isKanji])

  if (shouldHideMobileDock(pathname)) return null

  const go = (to: string) => {
    if (pathname === to) return
    if (requestQuizLeaveGuard(to)) return
    navigate(to)
  }

  const isHome = pathname === '/'
  const isKana = isKanaDockActive(pathname)
  const isDashboard = pathname.startsWith('/dashboard')

  const dockStatuses = resolveDockStatuses({
    pathname,
    isStudent,
    hasKanaDue,
    hasVocabDue,
    hasKanjiDue,
    hasNewVocabChapter,
    hasNewKanjiChapter,
    todayQuizCorrect: dailyXpStatus ? dailyXpStatus.todayCorrect : null,
  })

  return (
    <nav
      aria-label="Navigasi Utama Mobile"
      className="dock dock-md sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-base-100/95 backdrop-blur-md border-t border-base-300 text-base-content/65 pb-[env(safe-area-inset-bottom,0px)]"
    >
      <button
        type="button"
        aria-label="Home"
        title="Home"
        onClick={() => go('/')}
        className={isHome ? 'dock-active text-primary' : undefined}
      >
        <span className="relative inline-flex">
          <svg className="size-[1.2em]" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
            <g fill="currentColor" strokeLinejoin="miter" strokeLinecap="butt">
              <polyline points="1 11 12 2 23 11" fill="none" stroke="currentColor" strokeMiterlimit="10" strokeWidth="2" />
              <path d="m5,13v7c0,1.105.895,2,2,2h10c1.105,0,2-.895,2-2v-7" fill="none" stroke="currentColor" strokeLinecap="square" strokeMiterlimit="10" strokeWidth="2" />
              <line x1="12" y1="22" x2="12" y2="18" fill="none" stroke="currentColor" strokeLinecap="square" strokeMiterlimit="10" strokeWidth="2" />
            </g>
          </svg>
          {dockStatuses.home && <DockStatusDot status={dockStatuses.home} />}
        </span>
        <span className="dock-label">Home</span>
      </button>

      {showKana && (
        <button
          type="button"
          aria-label="Kana"
          title="Hiragana & Katakana"
          onClick={() => go(kanaTarget)}
          className={isKana ? 'dock-active text-primary' : undefined}
        >
          <span className="relative inline-flex">
            <Languages className="size-[1.2em]" />
            {dockStatuses.kana && <DockStatusDot status={dockStatuses.kana} />}
          </span>
          <span className="dock-label">Kana</span>
        </button>
      )}

      {showVocab && (
        <button
          type="button"
          aria-label="Kosakata"
          title="Kosakata"
          onClick={() => go('/vocab')}
          className={isVocab ? 'dock-active text-primary' : undefined}
        >
          <span className="relative inline-flex">
            <BookOpen className="size-[1.2em]" />
            {dockStatuses.vocab && <DockStatusDot status={dockStatuses.vocab} />}
          </span>
          <span className="dock-label">Kosakata</span>
        </button>
      )}

      {showKanji && (
        <button
          type="button"
          aria-label="Kanji"
          title="Kanji"
          onClick={() => go('/kanji')}
          className={isKanji ? 'dock-active text-primary' : undefined}
        >
          <span className="relative inline-flex">
            <span className="font-jp text-[1.2em] font-bold leading-none">漢</span>
            {dockStatuses.kanji && <DockStatusDot status={dockStatuses.kanji} />}
          </span>
          <span className="dock-label">Kanji</span>
        </button>
      )}

      {showDashboard && (
        <button
          type="button"
          aria-label="Dashboard"
          title="Progres Saya"
          onClick={() => go('/dashboard')}
          className={isDashboard ? 'dock-active text-primary' : undefined}
        >
          <BarChart3 className="size-[1.2em]" />
          <span className="dock-label">Dashboard</span>
        </button>
      )}
    </nav>
  )
}
