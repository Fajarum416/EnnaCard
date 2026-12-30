import { useNavigate } from 'react-router-dom'
import { requestQuizLeaveGuard } from '../lib/quizNavigationGuard'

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

  if (shouldHideMobileDock(pathname)) return null

  const go = (to: string) => {
    if (pathname === to) return
    if (requestQuizLeaveGuard(to)) return
    navigate(to)
  }

  const isHome = pathname === '/'
  const isKana = isKanaDockActive(pathname)
  const isVocab = pathname.startsWith('/vocab')
  const isKanji = pathname.startsWith('/kanji')
  const isDashboard = pathname.startsWith('/dashboard')

  return (
    <nav
      aria-label="Navigasi Utama Mobile"
      className="dock dock-md sm:hidden fixed bottom-0 left-0 right-0 z-50 bg-panel/95 backdrop-blur-md border-t border-line pb-[env(safe-area-inset-bottom,0px)]"
    >
      <button
        type="button"
        aria-label="Home"
        title="Home"
        onClick={() => go('/')}
        className={isHome ? 'dock-active text-accent' : 'text-muted hover:text-ink'}
      >
        <svg className="size-[1.2em]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="1 11 12 2 23 11" />
          <path d="m5,13v7c0,1.105.895,2,2,2h10c1.105,0,2-.895,2-2v-7" />
          <line x1="12" y1="22" x2="12" y2="18" />
        </svg>
        <span className="dock-label">Home</span>
      </button>

      {showKana && (
        <button
          type="button"
          aria-label="Kana"
          title="Hiragana & Katakana"
          onClick={() => go(kanaTarget)}
          className={isKana ? 'dock-active text-accent' : 'text-muted hover:text-ink'}
        >
          <span className="jp text-[1.15em] font-bold leading-none">あ</span>
          <span className="dock-label">Kana</span>
        </button>
      )}

      {showVocab && (
        <button
          type="button"
          aria-label="Kosakata"
          title="Kosakata"
          onClick={() => go('/vocab')}
          className={isVocab ? 'dock-active text-accent' : 'text-muted hover:text-ink'}
        >
          <span className="jp text-[1.15em] font-bold leading-none">語</span>
          <span className="dock-label">Kosakata</span>
        </button>
      )}

      {showKanji && (
        <button
          type="button"
          aria-label="Kanji"
          title="Kanji"
          onClick={() => go('/kanji')}
          className={isKanji ? 'dock-active text-accent' : 'text-muted hover:text-ink'}
        >
          <span className="jp text-[1.15em] font-bold leading-none">漢</span>
          <span className="dock-label">Kanji</span>
        </button>
      )}

      {showDashboard && (
        <button
          type="button"
          aria-label="Dashboard"
          title="Progres Saya"
          onClick={() => go('/dashboard')}
          className={isDashboard ? 'dock-active text-accent' : 'text-muted hover:text-ink'}
        >
          <svg className="size-[1.2em]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75Z" />
            <path d="M9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625Z" />
            <path d="M16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
          </svg>
          <span className="dock-label">Dashboard</span>
        </button>
      )}
    </nav>
  )
}
