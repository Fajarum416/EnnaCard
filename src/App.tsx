import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  BarChart3,
  ChevronDown,
  HelpCircle,
  LogOut,
  Shield,
  Sparkles,
  Trophy,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { supabaseEnabled } from './lib/supabase'
import { initCapacitorListeners, isNativeApp, syncNativeStatusBar } from './lib/capacitor'
import { startSync, syncNow } from './lib/sync'
import { resolveAvatarUrl, resolveDisplayName, useAuth } from './store/useAuth'
import { useSelection } from './store/useSelection'
import { useVocabStore } from './store/useVocabStore'
import { useKanjiStore } from './store/useKanjiStore'
import { useContentStore } from './store/useContentStore'
import { useTheme } from './store/useTheme'
import { Logo } from './components/Logo'
import { AvatarDisplay, ConfirmModal, ThemeToggle } from './components/ui/Primitives'
import Home from './pages/Home'
import Leaderboard from './pages/Leaderboard'
import LeaderboardGuide from './pages/LeaderboardGuide'
import OnboardingPage from './pages/OnboardingPage'
import Portal from './pages/Portal'
import Practice from './pages/Practice'
import Profile from './pages/Profile'
import UserDashboard from './pages/UserDashboard'
import WelcomeGate from './pages/WelcomeGate'
import AdminLayout from './pages/admin/AdminLayout'
import AdminOverview from './pages/admin/Overview'
import AdminUsers from './pages/admin/Users'
import AdminUserDetail from './pages/admin/UserDetail'
import AdminVocab from './pages/admin/AdminVocab'
import AdminKanji from './pages/admin/AdminKanji'
import AdminSettings from './pages/admin/AdminSettings'
import VocabHome from './pages/vocab/VocabHome'
import VocabPractice from './pages/vocab/VocabPractice'
import KanjiHome from './pages/kanji/KanjiHome'
import KanjiPractice from './pages/kanji/KanjiPractice'
import { InstallPrompt } from './components/InstallPrompt'
import { MobileDock, shouldHideMobileDock } from './components/MobileDock'
import { GoogleSignInModal, googleClientId } from './components/GoogleSignInModal'
import { ProfileTourOverlay } from './components/ProfileTourOverlay'
import { ToastContainer } from './components/ToastContainer'
import { PROFILE_TOUR_STEPS, useProfileTour } from './store/useProfileTour'
import { showToast, useToast } from './store/useToast'
import {
  ALL_LEARNING_MODULES,
  isGuestModeActive,
  isModuleEnabled,
  setGuestModeActive,
} from './lib/learningPreferences'
import { computeDueSummary } from './lib/fsrsReminder'
import { initNotificationListeners, scheduleFsrsReminderNotification } from './lib/notifications'
import { isQuizSfxEnabled, setQuizSfxEnabled, stopJapaneseSpeech } from './lib/quizFeedback'
import { requestQuizLeaveGuard } from './lib/quizNavigationGuard'
import { useStickerStore } from './store/useStickerStore'

function isFocusSessionRoute(pathname: string): boolean {
  if (pathname.startsWith('/practice/')) return true
  return /^\/(vocab|kanji)\/[^/]+\/[^/]+/.test(pathname)
}

function AppContent() {
  const [loginModalOpen, setLoginModalOpen] = useState(false)
  const [logoutModalOpen, setLogoutModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const navRef = useRef<HTMLDivElement>(null)
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => isQuizSfxEnabled())
  const toggleSfx = () => {
    const next = !sfxEnabled
    setSfxEnabled(next)
    setQuizSfxEnabled(next)
    if (!next) stopJapaneseSpeech()
  }
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    window.scrollTo(0, 0)
    setOpenMenu(null)
  }, [location.pathname, location.search])

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const toast = (m: string) => {
    showToast(m, 'info')
  }

  const { user, role, profile, profileLoaded, loading, init, signIn, signOut, deleteAccount } = useAuth()
  const [guestMode, setGuestMode] = useState<boolean>(() => isGuestModeActive())
  const [loginTooltipDismissed, setLoginTooltipDismissed] = useState(false)
  const enterGuestMode = () => {
    setGuestModeActive(true)
    setGuestMode(true)
    resetOnLogout()
    useVocabStore.getState().resetOnLogout()
    useKanjiStore.getState().resetOnLogout()
    useToast.getState().dismissByTag('fsrs-reminder')
    void scheduleFsrsReminderNotification(false)
  }
  const enabledModules =
    user && role !== 'admin' && profile ? profile.enabledModules : ALL_LEARNING_MODULES
  const userDisplayName = resolveDisplayName(user, profile, 'Pelajar')
  const userAvatarUrl = resolveAvatarUrl(user, profile, 'User')
  const { resetOnLogout } = useSelection()
  const { theme, toggleTheme } = useTheme()
  const [syncReady, setSyncReady] = useState(!supabaseEnabled)
  useEffect(() => init(), [init])
  useEffect(() => startSync(), [])
  useEffect(() => {
    void useStickerStore.getState().init()
  }, [])
  useEffect(() => {
    if (user && guestMode) {
      setGuestModeActive(false)
      setGuestMode(false)
    }
  }, [user, guestMode])
  useEffect(() => {
    if (loading) return
    if (!user || !navigator.onLine) {
      setSyncReady(true)
      return
    }
    let cancelled = false
    setSyncReady(false)
    void syncNow().finally(() => {
      if (!cancelled) setSyncReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [loading, user?.id])
  useEffect(() => {
    void useContentStore.getState().init()
  }, [])
  useEffect(() => {
    void syncNativeStatusBar(theme)
  }, [theme])
  useEffect(() => {
    return initNotificationListeners((to) => navigate(to))
  }, [navigate])

  const kanaStats = useSelection((s) => s.stats)
  const vocabStats = useVocabStore((s) => s.stats)
  const kanjiStats = useKanjiStore((s) => s.stats)
  const vocabChapters = useContentStore((s) => s.vocabChapters)
  const kanjiChapters = useContentStore((s) => s.kanjiChapters)
  const lastNotifiedKeyRef = useRef<string>('')

  useEffect(() => {
    if (loading || !syncReady) return
    void scheduleFsrsReminderNotification(false)
    if (!user || location.pathname === '/' || location.pathname.startsWith('/admin')) {
      useToast.getState().dismissByTag('fsrs-reminder')
      if (!user) lastNotifiedKeyRef.current = ''
      return
    }

    const isOnTargetRoute = (targetTo: string) => {
      const [targetPath] = targetTo.split('?')
      return window.location.pathname === targetPath
    }

    const checkAndNotify = () => {
      // Notif toast pengingat FSRS dinonaktifkan — indikator jatuh tempo cukup ditampilkan di MobileDock & Portal.
      useToast.getState().dismissByTag('fsrs-reminder')
      lastNotifiedKeyRef.current = ''
    }

    const summary = computeDueSummary({
      kanaStats,
      vocabStats,
      kanjiStats,
      vocabChapters,
      kanjiChapters,
      enabledModules,
    })

    if (summary.totalDue > 0 && summary.primaryTarget) {
      if (summary.targets.some((t) => isOnTargetRoute(t.to))) {
        useToast.getState().dismissByTag('fsrs-reminder')
        lastNotifiedKeyRef.current = ''
        return
      }
      const immediateTimer = window.setTimeout(checkAndNotify, 600)
      return () => window.clearTimeout(immediateTimer)
    }

    useToast.getState().dismissByTag('fsrs-reminder')
    if (summary.nextFutureDueAt !== null) {
      const MAX_SAFE_TIMER_MS = 24 * 60 * 60 * 1000
      const rawWaitMs = Math.max(500, summary.nextFutureDueAt - Date.now() + 200)
      const waitMs = Math.min(rawWaitMs, MAX_SAFE_TIMER_MS)
      const dueTimer = window.setTimeout(checkAndNotify, waitMs)
      return () => window.clearTimeout(dueTimer)
    }

    lastNotifiedKeyRef.current = ''
  }, [loading, syncReady, kanaStats, vocabStats, kanjiStats, vocabChapters, kanjiChapters, enabledModules, location.pathname, location.search])

  useEffect(() => {
    if (!loginModalOpen && !logoutModalOpen && !deleteModalOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (loginModalOpen) setLoginModalOpen(false)
      if (logoutModalOpen) setLogoutModalOpen(false)
      if (deleteModalOpen) setDeleteModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [loginModalOpen, logoutModalOpen, deleteModalOpen])

  useEffect(() => {
    return initCapacitorListeners({
      onBeforeBack: () => {
        if (logoutModalOpen) {
          setLogoutModalOpen(false)
          return true
        }
        if (deleteModalOpen) {
          setDeleteModalOpen(false)
          return true
        }
        if (loginModalOpen) {
          setLoginModalOpen(false)
          return true
        }
        const openDialogs = document.querySelectorAll('dialog[open]')
        const topOpenDialog = openDialogs[openDialogs.length - 1] as HTMLDialogElement | undefined
        if (topOpenDialog) {
          topOpenDialog.close()
          return true
        }
        const daisyModals = document.querySelectorAll('dialog.modal-open')
        const topDaisyModal = daisyModals[daisyModals.length - 1] as HTMLDialogElement | undefined
        if (topDaisyModal) {
          const backdrop = topDaisyModal.querySelector('.modal-backdrop') as HTMLElement | null
          if (backdrop) {
            backdrop.click()
            return true
          }
        }
        const dismissTargets = document.querySelectorAll('[data-back-dismiss="true"]')
        const topDismissTarget = dismissTargets[dismissTargets.length - 1] as HTMLElement | undefined
        if (topDismissTarget) {
          topDismissTarget.click()
          return true
        }
        return false
      },
    })
  }, [loginModalOpen, logoutModalOpen, deleteModalOpen])

  const onDirectGoogleLogin = async () => {
    if (!supabaseEnabled) {
      toast('Supabase belum dikonfigurasi (isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di .env)')
      return
    }
    await signIn()
  }

  const onLogin = () => {
    if (!supabaseEnabled) return toast('Supabase belum dikonfigurasi (isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di .env)')
    if (isNativeApp()) {
      void signIn()
      return
    }
    if (googleClientId) {
      setLoginModalOpen(true)
    } else {
      void signIn()
    }
  }

  const onLogout = () => {
    setOpenMenu(null)
    setLogoutModalOpen(true)
  }

  const confirmLogout = async () => {
    setLogoutModalOpen(false)
    await signOut()
    setGuestModeActive(false)
    setGuestMode(false)
    resetOnLogout()
    useVocabStore.getState().resetOnLogout()
    useKanjiStore.getState().resetOnLogout()
    useToast.getState().dismissByTag('fsrs-reminder')
    void scheduleFsrsReminderNotification(false)
    navigate('/', { replace: true })
  }

  const onDelete = () => {
    setOpenMenu(null)
    setDeleteModalOpen(true)
  }

  const confirmDelete = async () => {
    setDeleteModalOpen(false)
    const err = await deleteAccount()
    if (!err) {
      setGuestModeActive(false)
      setGuestMode(false)
      resetOnLogout()
      useVocabStore.getState().resetOnLogout()
      useKanjiStore.getState().resetOnLogout()
      useToast.getState().dismissByTag('fsrs-reminder')
      void scheduleFsrsReminderNotification(false)
      navigate('/', { replace: true })
    }
    toast(err ? `Gagal menghapus akun: ${err}` : 'Akun berhasil dihapus')
  }

  const guardedNavigate = (to: string) => {
    setOpenMenu(null)
    const currentFull = `${location.pathname}${location.search}`
    if (currentFull === to || (to === '/' && location.pathname === '/' && !location.search)) return
    if (requestQuizLeaveGuard(to)) return
    navigate(to)
  }

  const isHiragana = location.pathname.startsWith('/hiragana') || location.pathname.startsWith('/practice/hiragana')
  const isKatakana = location.pathname.startsWith('/katakana') || location.pathname.startsWith('/practice/katakana')
  const isVocab = location.pathname.startsWith('/vocab')
  const isKanji = location.pathname.startsWith('/kanji')
  const isAdmin = location.pathname.startsWith('/admin')
  const isFocusSession = isFocusSessionRoute(location.pathname)
  const activeProfileTour = useProfileTour((s) => s.active)
  const profileTourStepIndex = useProfileTour((s) => s.stepIndex)
  const startProfileTourIfUnseen = useProfileTour((s) => s.startIfUnseen)
  const replayProfileTour = useProfileTour((s) => s.replay)
  const goToProfileTourStep = useProfileTour((s) => s.goToStep)

  // Auto-trigger Profile Guided Tour once per student on Home after login & onboarding
  useEffect(() => {
    if (!user || role === 'admin' || loading) return
    if (profile && !profile.onboardingCompleted) return
    if (location.pathname !== '/') return
    const timer = window.setTimeout(() => {
      startProfileTourIfUnseen(user.id)
    }, 550)
    return () => window.clearTimeout(timer)
  }, [user, role, loading, profile, location.pathname, startProfileTourIfUnseen])

  const hideDock = shouldHideMobileDock(location.pathname)

  const activeVocabLevel = !isVocab
    ? null
    : location.pathname.startsWith('/vocab/n4') || location.search.toLowerCase().includes('level=n4')
      ? 'n4'
      : 'n5'
  const activeKanjiLevel = !isKanji
    ? null
    : location.pathname.startsWith('/kanji/n4') || location.search.toLowerCase().includes('level=n4')
      ? 'n4'
      : location.pathname.startsWith('/kanji/jft') || location.search.toLowerCase().includes('level=jft')
        ? 'jft'
        : 'n5'

  const showHiraganaMenu = isModuleEnabled(enabledModules, 'hiragana')
  const showKatakanaMenu = isModuleEnabled(enabledModules, 'katakana')
  const showVocabMenu = isModuleEnabled(enabledModules, 'vocab')
  const showKanjiMenu = isModuleEnabled(enabledModules, 'kanji')
  const showGuestLoginTooltip = !user && guestMode && supabaseEnabled && !loginTooltipDismissed && !isAdmin

  if (supabaseEnabled && (loading || (user && !profileLoaded))) {
    return (
      <>
        <div className="min-h-screen flex items-center justify-center bg-base-200 text-base-content">
          <span className="loading loading-spinner loading-md text-primary" aria-label="Memuat profil" />
        </div>
        <ToastContainer />
      <ProfileTourOverlay />
      </>
    )
  }

  if (!loading && !user && !guestMode && supabaseEnabled) {
    return (
      <>
        <WelcomeGate onLogin={onDirectGoogleLogin} onContinueGuest={enterGuestMode} />
        <ToastContainer />
      <ProfileTourOverlay />
      </>
    )
  }

  if (!loading && user && profileLoaded && role !== 'admin' && profile && !profile.onboardingCompleted) {
    return (
      <>
        <OnboardingPage />
        <ToastContainer />
      <ProfileTourOverlay />
      </>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-base-200 text-base-content">
      {!isAdmin && (
        <header
          ref={navRef}
          className={`sticky top-0 z-40 bg-base-100/95 backdrop-blur-md border-b border-base-300 pt-safe ${
            isFocusSession ? 'hidden sm:block' : ''
          }`}
        >
          <div className="navbar min-h-0 h-[46px] sm:h-14 max-w-[1200px] mx-auto px-2.5 sm:px-6 gap-2">
            {/* Left: Brand Logo */}
            <div className="navbar-start w-auto flex-1 lg:flex-none">
              <button
                type="button"
                onClick={() => guardedNavigate('/')}
                className="btn btn-ghost btn-sm px-1.5 py-1 h-auto min-h-0"
              >
                <Logo className="h-7 sm:h-8 w-auto object-contain block select-none" />
              </button>
            </div>

            {/* Center: Desktop Nav (DaisyUI menu + dropdown) */}
            <div className="navbar-center hidden lg:flex">
              <ul className="menu menu-horizontal menu-sm gap-0.5 px-0">
                <li>
                  <button
                    type="button"
                    onClick={() => guardedNavigate('/')}
                    className={location.pathname === '/' ? 'menu-active' : undefined}
                  >
                    Beranda
                  </button>
                </li>

                {showHiraganaMenu && (
                  <li className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu(openMenu === 'hira' ? null : 'hira')}
                      className={isHiragana ? 'text-primary font-semibold' : undefined}
                    >
                      Hiragana <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {openMenu === 'hira' && (
                      <ul className="menu bg-base-100 rounded-box border border-base-300 shadow-lg w-48 p-1.5 absolute top-full left-0 mt-1 z-50">
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/hiragana/flashcard')}
                            className={location.pathname === '/hiragana/flashcard' ? 'menu-active font-semibold' : undefined}
                          >
                            Flashcard Hiragana
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/hiragana/word')}
                            className={location.pathname === '/hiragana/word' ? 'menu-active font-semibold' : undefined}
                          >
                            Kata Hiragana
                          </button>
                        </li>
                      </ul>
                    )}
                  </li>
                )}

                {showKatakanaMenu && (
                  <li className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu(openMenu === 'kata' ? null : 'kata')}
                      className={isKatakana ? 'text-primary font-semibold' : undefined}
                    >
                      Katakana <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {openMenu === 'kata' && (
                      <ul className="menu bg-base-100 rounded-box border border-base-300 shadow-lg w-48 p-1.5 absolute top-full left-0 mt-1 z-50">
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/katakana/flashcard')}
                            className={location.pathname === '/katakana/flashcard' ? 'menu-active font-semibold' : undefined}
                          >
                            Flashcard Katakana
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/katakana/word')}
                            className={location.pathname === '/katakana/word' ? 'menu-active font-semibold' : undefined}
                          >
                            Kata Katakana
                          </button>
                        </li>
                      </ul>
                    )}
                  </li>
                )}

                {showVocabMenu && (
                  <li className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu(openMenu === 'vocab' ? null : 'vocab')}
                      className={isVocab ? 'text-primary font-semibold' : undefined}
                    >
                      Kosakata <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {openMenu === 'vocab' && (
                      <ul className="menu bg-base-100 rounded-box border border-base-300 shadow-lg w-40 p-1.5 absolute top-full left-0 mt-1 z-50">
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/vocab?level=n5')}
                            className={activeVocabLevel === 'n5' ? 'menu-active font-semibold' : undefined}
                          >
                            JLPT N5
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/vocab?level=n4')}
                            className={activeVocabLevel === 'n4' ? 'menu-active font-semibold' : undefined}
                          >
                            JLPT N4
                          </button>
                        </li>
                      </ul>
                    )}
                  </li>
                )}

                {showKanjiMenu && (
                  <li className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu(openMenu === 'kanji' ? null : 'kanji')}
                      className={isKanji ? 'text-primary font-semibold' : undefined}
                    >
                      Kanji <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {openMenu === 'kanji' && (
                      <ul className="menu bg-base-100 rounded-box border border-base-300 shadow-lg w-40 p-1.5 absolute top-full left-0 mt-1 z-50">
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/kanji?level=n5')}
                            className={activeKanjiLevel === 'n5' ? 'menu-active font-semibold' : undefined}
                          >
                            JLPT N5
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/kanji?level=n4')}
                            className={activeKanjiLevel === 'n4' ? 'menu-active font-semibold' : undefined}
                          >
                            JLPT N4
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => guardedNavigate('/kanji?level=jft')}
                            className={activeKanjiLevel === 'jft' ? 'menu-active font-semibold' : undefined}
                          >
                            JFT Kerja
                          </button>
                        </li>
                      </ul>
                    )}
                  </li>
                )}
              </ul>
            </div>

            {/* Right Actions */}
            <div className="navbar-end w-auto gap-0.5 sm:gap-1 shrink-0">
              {role === 'admin' && (
                <button
                  type="button"
                  onClick={() => guardedNavigate('/admin')}
                  className="btn btn-ghost btn-square btn-sm text-primary"
                  title="Panel Admin"
                  aria-label="Panel Admin"
                >
                  <Shield className="w-[17px] h-[17px]" />
                </button>
              )}

              {user && (
                <button
                  type="button"
                  data-tour="nav-leaderboard"
                  onClick={() => {
                    if (
                      activeProfileTour &&
                      PROFILE_TOUR_STEPS[profileTourStepIndex] === 'nav-leaderboard'
                    ) {
                      goToProfileTourStep('leaderboard-result')
                    }
                    guardedNavigate('/leaderboard')
                  }}
                  className={`sm:hidden btn btn-ghost btn-square btn-sm ${
                    location.pathname.startsWith('/leaderboard') ? 'text-primary' : ''
                  }`}
                  title="Papan Peringkat"
                  aria-label="Papan Peringkat"
                >
                  <Trophy className="w-[17px] h-[17px]" />
                </button>
              )}

              {user && role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => guardedNavigate('/dashboard')}
                  className={`hidden sm:inline-flex btn btn-ghost btn-square btn-sm ${
                    location.pathname.startsWith('/dashboard') ? 'text-primary' : ''
                  }`}
                  title="Dashboard Progres"
                  aria-label="Dashboard Progres"
                >
                  <BarChart3 className="w-[17px] h-[17px]" />
                </button>
              )}

              {!user ? (
                <div className="relative flex items-center gap-1.5 ml-1">
                  <ThemeToggle theme={theme} onToggle={toggleTheme} />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={onLogin}
                    className="btn btn-primary btn-xs sm:btn-sm whitespace-nowrap"
                  >
                    Masuk
                  </button>
                  {showGuestLoginTooltip && (
                    <div className="card bg-neutral text-neutral-content w-56 shadow-xl absolute right-0 top-full mt-2 z-50">
                      <div className="card-body p-3 text-xs flex-row items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={onLogin}
                          className="text-left leading-snug cursor-pointer bg-transparent border-0 p-0 text-neutral-content"
                        >
                          Mode Tamu aktif. Masuk untuk simpan progres &amp; ikut Liga Mingguan.
                        </button>
                        <button
                          type="button"
                          onClick={() => setLoginTooltipDismissed(true)}
                          className="btn btn-ghost btn-xs btn-square text-neutral-content/70 shrink-0"
                          aria-label="Tutup"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative ml-1">
                  <button
                    type="button"
                    data-tour="nav-profile"
                    onClick={() => {
                      if (
                        activeProfileTour &&
                        PROFILE_TOUR_STEPS[profileTourStepIndex] === 'home-profile'
                      ) {
                        setOpenMenu(null)
                        goToProfileTourStep('profile-style-btn')
                        guardedNavigate('/profile')
                        return
                      }
                      setOpenMenu(openMenu === 'profile' ? null : 'profile')
                    }}
                    className="btn btn-ghost btn-circle btn-sm p-0"
                    aria-label="Menu profil"
                  >
                    <AvatarDisplay avatar={userAvatarUrl} name={userDisplayName} size={28} />
                  </button>
                  {openMenu === 'profile' && (
                    <div className="card bg-base-100 border border-base-300 shadow-xl w-64 absolute right-0 top-full mt-2 z-50">
                      <div className="p-2 space-y-1">
                        <div className="px-2.5 py-2 border-b border-base-300">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-sm truncate m-0">{userDisplayName}</p>
                            <span className="text-[11px] font-semibold text-primary whitespace-nowrap">
                              {role === 'admin' ? 'Admin' : 'Aktif'}
                            </span>
                          </div>
                          {user.email && (
                            <p className="text-xs text-base-content/60 truncate mt-0.5 mb-0">{user.email}</p>
                          )}
                        </div>

                        <ul className="menu menu-sm p-0 w-full">
                          <li>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  activeProfileTour &&
                                  PROFILE_TOUR_STEPS[profileTourStepIndex] === 'home-profile'
                                ) {
                                  goToProfileTourStep('profile-style-btn')
                                }
                                guardedNavigate('/profile')
                              }}
                            >
                              <UserIcon className="w-4 h-4 opacity-70" /> Profil Saya
                            </button>
                          </li>
                          {role !== 'admin' && (
                            <li>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenu(null)
                                  replayProfileTour(user.id, 'intro')
                                  if (location.pathname !== '/') guardedNavigate('/')
                                }}
                              >
                                <Sparkles className="w-4 h-4 opacity-70 text-primary" /> Panduan Fitur Profil
                              </button>
                            </li>
                          )}
                          {role === 'admin' && (
                            <li>
                              <button type="button" onClick={() => guardedNavigate('/admin')}>
                                <Shield className="w-4 h-4 text-primary" /> Dasbor Admin
                              </button>
                            </li>
                          )}
                          <li className="sm:hidden">
                            <button type="button" onClick={() => guardedNavigate('/leaderboard/guide')}>
                              <HelpCircle className="w-4 h-4 opacity-70" /> Info &amp; Panduan
                            </button>
                          </li>
                        </ul>

                        <div className="px-2 py-2 border-t border-base-300 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-base-content/60">Tema &amp; Suara</span>
                          <div className="flex items-center gap-1.5">
                            <ThemeToggle theme={theme} onToggle={toggleTheme} />
                            <label
                              className={`swap btn btn-ghost btn-square btn-sm border border-base-300 ${
                                sfxEnabled ? 'text-base-content' : 'text-error bg-error/10 border-error/30'
                              }`}
                              title={sfxEnabled ? 'Matikan audio & SFX' : 'Aktifkan audio & SFX'}
                              aria-label="Toggle audio"
                            >
                              <input type="checkbox" checked={!sfxEnabled} onChange={toggleSfx} />
                              <Volume2 className="swap-off w-[17px] h-[17px]" />
                              <VolumeX className="swap-on w-[17px] h-[17px]" />
                            </label>
                          </div>
                        </div>

                        <ul className="menu menu-sm p-0 w-full border-t border-base-300 pt-1">
                          <li>
                            <button type="button" onClick={onLogout} className="text-error">
                              <LogOut className="w-4 h-4" /> Keluar
                            </button>
                          </li>
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
      )}

      <main
        className={
          isAdmin
            ? 'flex-1 w-full max-w-full m-0 min-h-screen'
            : `flex-1 w-full max-w-[1200px] mx-auto px-3 sm:px-6 ${
                isFocusSession ? 'pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-6' : 'pt-3 sm:pt-6'
              } ${hideDock ? 'pb-8' : 'pb-20 sm:pb-10'}`
        }
      >
        {!isAdmin && <InstallPrompt />}
        <motion.div
          key={location.pathname.split('/')[1] ?? ''}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="w-full flex-1 flex flex-col"
        >
          <Routes>
            <Route path="/" element={<Portal onLogin={onLogin} />} />
            <Route path="/hiragana" element={<Navigate to="/hiragana/flashcard" replace />} />
            <Route path="/hiragana/flashcard" element={<Home script="hiragana" mode="char" onHint={toast} />} />
            <Route path="/hiragana/word" element={<Home script="hiragana" mode="word" onHint={toast} />} />
            <Route path="/katakana" element={<Navigate to="/katakana/flashcard" replace />} />
            <Route path="/katakana/flashcard" element={<Home script="katakana" mode="char" onHint={toast} />} />
            <Route path="/katakana/word" element={<Home script="katakana" mode="word" onHint={toast} />} />
            <Route path="/practice/:script" element={<Practice />} />
            <Route path="/vocab" element={<VocabHome onLogin={onLogin} />} />
            <Route path="/vocab/:level/:chapter" element={<VocabPractice onLogin={onLogin} />} />
            <Route path="/kanji" element={<KanjiHome onLogin={onLogin} />} />
            <Route path="/kanji/:level/:chapter" element={<KanjiPractice onLogin={onLogin} />} />
            <Route path="/leaderboard" element={<Leaderboard onLogin={onLogin} />} />
            <Route path="/leaderboard/guide" element={<LeaderboardGuide />} />
            <Route path="/dashboard" element={<UserDashboard />} />
            <Route path="/profile" element={<Profile onDeleteAccount={onDelete} onLogout={onLogout} />} />
            <Route path="/admin" element={<AdminLayout onLogout={onLogout} />}>
              <Route index element={<AdminOverview />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="users/:id" element={<AdminUserDetail />} />
              <Route path="vocab" element={<AdminVocab />} />
              <Route path="kanji" element={<AdminKanji />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </motion.div>
      </main>

      <MobileDock
        pathname={location.pathname}
        showKana={showHiraganaMenu || showKatakanaMenu}
        kanaTarget={showHiraganaMenu ? '/hiragana/flashcard' : '/katakana/flashcard'}
        showVocab={showVocabMenu}
        showKanji={showKanjiMenu}
        showDashboard={Boolean(user && role !== 'admin')}
      />

      <ToastContainer />
      <ProfileTourOverlay />

      <GoogleSignInModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onFallbackOAuth={() => void signIn()}
      />

      <ConfirmModal
        open={logoutModalOpen}
        title="Keluar dari Akun?"
        description="Apakah kamu yakin ingin keluar dari akun ini? Progres yang sudah tersinkronisasi tetap aman di cloud."
        confirmLabel="Keluar"
        cancelLabel="Batal"
        danger
        onCancel={() => setLogoutModalOpen(false)}
        onConfirm={() => void confirmLogout()}
      />

      <ConfirmModal
        open={deleteModalOpen}
        title="Hapus Akun & Data?"
        description="Tindakan ini akan menghapus akun serta seluruh progres belajar kamu secara permanen dan tidak bisa dibatalkan."
        confirmLabel="Hapus Akun"
        cancelLabel="Tutup"
        danger
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  )
}
