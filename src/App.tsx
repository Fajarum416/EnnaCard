import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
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
import { BackgroundPattern } from './components/BackgroundPattern'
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
import { ToastContainer } from './components/ToastContainer'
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

function AppContent() {
  const [loginModalOpen, setLoginModalOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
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
  }, [location.pathname])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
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
      const summary = computeDueSummary({
        kanaStats,
        vocabStats,
        kanjiStats,
        vocabChapters,
        kanjiChapters,
        enabledModules,
      })

      if (summary.totalDue > 0 && summary.primaryTarget) {
        // Jika pengguna sudah berada di salah satu halaman target yang sedang jatuh tempo, tutup notif pengingat
        if (summary.targets.some((t) => isOnTargetRoute(t.to))) {
          useToast.getState().dismissByTag('fsrs-reminder')
          lastNotifiedKeyRef.current = ''
          return
        }

        const topTargets = summary.targets.slice(0, 3)
        const notifyKey = topTargets.map((t) => `${t.to}:${t.dueCount}`).join('|')
        if (lastNotifiedKeyRef.current === notifyKey) return
        lastNotifiedKeyRef.current = notifyKey

        const isSingle = topTargets.length === 1
        const kind = summary.primaryTarget.kind
        showToast({
          title: isSingle
            ? kind === 'vocab'
              ? 'Waktunya Ulang Flashcard'
              : kind === 'kanji'
                ? 'Waktunya Ulang Quiz'
                : 'Waktunya Ulang Latihan'
            : 'Waktunya Ulang FSRS',
          message: isSingle
            ? `Ada ${summary.totalDue} kartu jatuh tempo di ${summary.primaryTarget.label}.`
            : `Ada ${summary.totalDue} kartu jatuh tempo (${topTargets.map((t) => `${t.label}: ${t.dueCount}`).join(', ')}).`,
          type: 'info',
          actions: topTargets.map((t) => ({
            label: isSingle
              ? t.kind === 'vocab'
                ? 'Buka Flashcard'
                : t.kind === 'kanji'
                  ? 'Mulai Quiz'
                  : 'Mulai Latihan'
              : t.label,
            to: t.to,
          })),
          persistent: true,
          tag: 'fsrs-reminder',
        })
        return
      }

      // Reset key jika semua kartu sudah tuntas sehingga gelombang jatuh tempo berikutnya bisa memicu toast lagi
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
      // Batasi maksimum 24 jam per siklus timer untuk mencegah signed 32-bit integer overflow (~24,8 hari) pada setTimeout
      const MAX_SAFE_TIMER_MS = 24 * 60 * 60 * 1000
      const rawWaitMs = Math.max(500, summary.nextFutureDueAt - Date.now() + 200)
      const waitMs = Math.min(rawWaitMs, MAX_SAFE_TIMER_MS)
      const dueTimer = window.setTimeout(checkAndNotify, waitMs)
      return () => window.clearTimeout(dueTimer)
    }

    lastNotifiedKeyRef.current = ''
  }, [loading, syncReady, kanaStats, vocabStats, kanjiStats, vocabChapters, kanjiChapters, enabledModules, location.pathname, location.search])
  useEffect(() => {
    if (!loginModalOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (loginModalOpen) {
        setLoginModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [loginModalOpen])

  useEffect(() => {
    return initCapacitorListeners({
      onBeforeBack: () => {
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
        if (loginModalOpen) {
          setLoginModalOpen(false)
          return true
        }
        return false
      },
    })
  }, [loginModalOpen])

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
    closeDropdowns()
    ;(document.getElementById('logout_confirm_modal') as HTMLDialogElement | null)?.showModal()
  }

  const confirmLogout = async () => {
    ;(document.getElementById('logout_confirm_modal') as HTMLDialogElement | null)?.close()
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
    closeDropdowns()
    ;(document.getElementById('delete_account_modal') as HTMLDialogElement | null)?.showModal()
  }

  const confirmDelete = async () => {
    ;(document.getElementById('delete_account_modal') as HTMLDialogElement | null)?.close()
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

  const closeDropdowns = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    document.querySelectorAll('[popover]').forEach((el) => {
      try {
        (el as HTMLElement & { hidePopover?: () => void }).hidePopover?.()
      } catch {}
    })
  }

  const handleGuardedNavClick = (e: React.MouseEvent, to: string) => {
    closeDropdowns()
    const currentFull = `${location.pathname}${location.search}`
    if (currentFull === to || location.pathname === to) return
    if (requestQuizLeaveGuard(to)) {
      e.preventDefault()
    }
  }

  const isHiragana = location.pathname.startsWith('/hiragana') || location.pathname.startsWith('/practice/hiragana')
  const isKatakana = location.pathname.startsWith('/katakana') || location.pathname.startsWith('/practice/katakana')
  const isPractice = location.pathname.startsWith('/practice/')
  const isDashboard = location.pathname.startsWith('/dashboard')
  const isVocab = location.pathname.startsWith('/vocab')
  const isKanji = location.pathname.startsWith('/kanji')
  const isAdmin = location.pathname.startsWith('/admin')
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
  const dropdownItemClass = (active: boolean) =>
    `py-2.5 text-base rounded-lg transition-colors ${
      active ? 'bg-accent/15 text-accent font-bold' : 'font-medium text-ink hover:bg-pill'
    }`

  const showHiraganaMenu = isModuleEnabled(enabledModules, 'hiragana')
  const showKatakanaMenu = isModuleEnabled(enabledModules, 'katakana')
  const showVocabMenu = isModuleEnabled(enabledModules, 'vocab')
  const showKanjiMenu = isModuleEnabled(enabledModules, 'kanji')
  const showGuestLoginTooltip = !user && guestMode && supabaseEnabled && !loginTooltipDismissed && !isAdmin

  if (supabaseEnabled && (loading || (user && !profileLoaded))) {
    return (
      <>
        <BackgroundPattern />
        <div className="relative z-10 min-h-screen flex items-center justify-center">
          <span className="loading loading-spinner loading-md text-accent" aria-label="Memuat profil" />
        </div>
        <ToastContainer />
      </>
    )
  }

  if (!loading && !user && !guestMode && supabaseEnabled) {
    return (
      <>
        <BackgroundPattern />
        <WelcomeGate onLogin={onDirectGoogleLogin} onContinueGuest={enterGuestMode} />
        <ToastContainer />
      </>
    )
  }

  if (!loading && user && profileLoaded && role !== 'admin' && profile && !profile.onboardingCompleted) {
    return (
      <>
        <BackgroundPattern />
        <OnboardingPage />
        <ToastContainer />
      </>
    )
  }

  return (
    <>
      <BackgroundPattern />
      {!isAdmin && (
      <>
      <header
        className={`sticky top-0 z-50 w-full transition-all duration-200 ${
          scrolled
            ? 'bg-panel sm:bg-panel/90 sm:backdrop-blur-md shadow-sm'
            : 'bg-panel sm:bg-transparent'
        }`}
      >
        <div className="navbar bg-transparent w-full px-4 sm:px-6 md:px-12 lg:px-20 xl:px-[120px] py-3 sm:py-3.5 md:py-4 justify-between">
          {/* Navbar Start: Brand Logo */}
          <div className="navbar-start w-auto">
            <NavLink
              to="/"
              onClick={(e) => handleGuardedNavClick(e, '/')}
              className="flex items-center hover:opacity-90 px-1 no-underline"
            >
              <Logo className="h-7 sm:h-11 w-auto block" />
            </NavLink>
          </div>

          {/* Navbar End: Desktop Megamenu + Profile (sm:flex) & Mobile Quick Buttons (sm:hidden) */}
          <div className="navbar-end w-auto gap-1 sm:gap-3">
            {/* Mobile Admin Icon Button on Navbar */}
            {role === 'admin' && (
              <NavLink
                to="/admin"
                onClick={(e) => handleGuardedNavClick(e, '/admin')}
                title="Admin"
                aria-label="Admin"
                className={({ isActive }) =>
                  `sm:hidden inline-flex items-center justify-center p-2 min-w-9 min-h-9 rounded-lg no-underline transition-colors ${
                    isActive ? 'text-accent' : 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                  }`
                }
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
              </NavLink>
            )}
            {/* Mobile Leaderboard Icon Button */}
            {user && (
              <NavLink
                to="/leaderboard"
                onClick={(e) => handleGuardedNavClick(e, '/leaderboard')}
                title="Papan Peringkat"
                aria-label="Papan Peringkat"
                className={({ isActive }) =>
                  `sm:hidden inline-flex items-center justify-center p-2 min-w-9 min-h-9 rounded-lg no-underline transition-colors ${
                    isActive ? 'text-accent' : 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                  }`
                }
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                  <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                  <path d="M4 22h16" />
                  <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                  <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                  <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                </svg>
              </NavLink>
            )}
            {/* Mobile Mute / SFX Toggle Button */}
            <button
              type="button"
              onClick={toggleSfx}
              aria-label={sfxEnabled ? 'Matikan Efek Suara Quiz' : 'Aktifkan Efek Suara Quiz'}
              title={sfxEnabled ? 'Efek Suara Aktif (Ketuk untuk Mute)' : 'Efek Suara Mati (Mute)'}
              className={`sm:hidden inline-flex items-center justify-center p-2 min-w-9 min-h-9 rounded-lg transition-colors cursor-pointer ${
                sfxEnabled ? 'text-ink hover:text-accent' : 'text-muted hover:text-ink'
              }`}
            >
              {sfxEnabled ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
                </svg>
              )}
            </button>

            {/* Mobile Theme Toggle Button (pengganti drawer) */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
              title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              className="sm:hidden inline-flex items-center justify-center p-2 min-w-9 min-h-9 rounded-lg text-ink hover:text-accent transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
                </svg>
              )}
            </button>

            {/* Mobile Profile Dropdown / Masuk Button (Paling Kanan) */}
            {user ? (
              <div className="dropdown dropdown-end sm:hidden">
                <div
                  tabIndex={0}
                  role="button"
                  title="Profil"
                  aria-label="Profil"
                  className="w-7 h-7 rounded-full overflow-hidden ring-2 ring-line hover:ring-accent transition-all shrink-0 cursor-pointer"
                >
                  <img
                    alt={userDisplayName}
                    className="w-full h-full object-cover"
                    src={userAvatarUrl}
                  />
                </div>
                <ul
                  tabIndex={-1}
                  className="menu menu-sm dropdown-content bg-panel rounded-2xl z-50 mt-2 w-60 p-2 shadow-xl border border-line text-xs"
                >
                  <li className="menu-title px-3 py-2 border-b border-line mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink text-xs truncate">
                        {userDisplayName}
                      </span>
                      {role === 'admin' ? (
                        <span className="badge badge-soft badge-warning badge-xs font-bold shrink-0">Admin</span>
                      ) : (
                        <span className="badge badge-soft badge-success badge-xs font-semibold shrink-0">Aktif</span>
                      )}
                    </div>
                    {user.email && (
                      <span className="text-[11px] text-muted font-normal truncate block mt-0.5">
                        {user.email}
                      </span>
                    )}
                  </li>
                  <li>
                    <NavLink
                      to="/profile"
                      onClick={(e) => handleGuardedNavClick(e, '/profile')}
                      className="py-2 rounded-xl font-medium"
                    >
                      Profil Saya
                    </NavLink>
                  </li>
                  <li>
                    <NavLink
                      to="/?guide=1"
                      onClick={(e) => handleGuardedNavClick(e, '/?guide=1')}
                      className="py-2 rounded-xl font-medium"
                    >
                      Info &amp; Panduan
                    </NavLink>
                  </li>
                  <li className="border-t border-line mt-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        closeDropdowns()
                        void onLogout()
                      }}
                      className="py-2 rounded-xl font-semibold text-error flex items-center gap-2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0">
                        <path fillRule="evenodd" d="M16.5 3.75a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5h-6a1.5 1.5 0 0 1-1.5-1.5V15a.75.75 0 0 0-1.5 0v3.75a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V5.25a3 3 0 0 0-3-3h-6a3 3 0 0 0-3 3V9A.75.75 0 1 0 9 9V5.25a1.5 1.5 0 0 1 1.5-1.5h6ZM5.78 8.47a.75.75 0 0 0-1.06 0l-3 3a.75.75 0 0 0 0 1.06l3 3a.75.75 0 0 0 1.06-1.06l-1.72-1.72H15a.75.75 0 0 0 0-1.5H4.06l1.72-1.72a.75.75 0 0 0 0-1.06Z" clipRule="evenodd" />
                      </svg>
                      <span>Keluar</span>
                    </button>
                  </li>
                </ul>
              </div>
            ) : (
              <div className="relative sm:hidden">
                <button
                  type="button"
                  disabled={loading}
                  onClick={onLogin}
                  title="Masuk"
                  aria-label="Masuk"
                  className="inline-flex items-center justify-center p-1.5 text-ink hover:text-accent transition-colors bg-transparent border-0 cursor-pointer"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </button>
                {showGuestLoginTooltip && (
                  <div className="absolute right-0 top-full mt-2 w-56 bg-panel border border-accent/40 rounded-xl shadow-lg p-2.5 z-50 text-[11px] leading-snug text-ink">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={onLogin}
                        className="text-left bg-transparent border-0 p-0 cursor-pointer text-ink"
                      >
                        <strong className="text-accent block mb-0.5">Mode Tamu Aktif</strong>
                        <span>Masuk dengan Google untuk membuka semua bab &amp; simpan progres.</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLoginTooltipDismissed(true)}
                        aria-label="Tutup pengingat login"
                        className="text-muted hover:text-ink bg-transparent border-0 p-0 text-xs cursor-pointer shrink-0"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div
              className="hidden sm:flex megamenu megamenu-lg p-1.5 bg-transparent border border-line rounded-box text-base font-medium"
              id="my-megamenu-5"
            >
              <span className="megamenu-active"></span>

              <NavLink
                to="/"
                end
                onClick={(e) => handleGuardedNavClick(e, '/')}
                className={({ isActive }) =>
                  `text-base font-semibold no-underline ${isActive ? 'text-accent font-bold' : ''}`
                }
              >
                Beranda
              </NavLink>

              {showHiraganaMenu && (
              <>
              <button
                type="button"
                popoverTarget="k1"
                className={`text-base font-semibold ${isHiragana ? 'text-accent font-bold' : ''}`}
              >
                Hiragana
              </button>
              <div id="k1" popover="auto">
                <ul className="menu menu-md bg-base-100 rounded-box shadow-xl p-2.5 border border-base-200 min-w-60 text-base">
                  <li>
                    <Link
                      to="/hiragana/flashcard"
                      onClick={(e) => handleGuardedNavClick(e, '/hiragana/flashcard')}
                      className={dropdownItemClass(location.pathname === '/hiragana/flashcard')}
                    >
                      Flashcard Hiragana
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/hiragana/word"
                      onClick={(e) => handleGuardedNavClick(e, '/hiragana/word')}
                      className={dropdownItemClass(location.pathname === '/hiragana/word')}
                    >
                      Kata Hiragana
                    </Link>
                  </li>
                </ul>
              </div>
              </>
              )}

              {showKatakanaMenu && (
              <>
              <button
                type="button"
                popoverTarget="k2"
                className={`text-base font-semibold ${isKatakana ? 'text-accent font-bold' : ''}`}
              >
                Katakana
              </button>
              <div id="k2" popover="auto">
                <ul className="menu menu-md bg-base-100 rounded-box shadow-xl p-2.5 border border-base-200 min-w-60 text-base">
                  <li>
                    <Link
                      to="/katakana/flashcard"
                      onClick={(e) => handleGuardedNavClick(e, '/katakana/flashcard')}
                      className={dropdownItemClass(location.pathname === '/katakana/flashcard')}
                    >
                      Flashcard Katakana
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/katakana/word"
                      onClick={(e) => handleGuardedNavClick(e, '/katakana/word')}
                      className={dropdownItemClass(location.pathname === '/katakana/word')}
                    >
                      Kata Katakana
                    </Link>
                  </li>
                </ul>
              </div>
              </>
              )}

              {showVocabMenu && (
              <>
              <button
                type="button"
                popoverTarget="k3"
                className={`text-base font-semibold ${isVocab ? 'text-accent font-bold' : ''}`}
              >
                Kosakata
              </button>
              <div id="k3" popover="auto">
                <ul className="menu menu-md bg-base-100 rounded-box shadow-xl p-2.5 border border-base-200 min-w-44 text-base">
                  <li>
                    <Link
                      to="/vocab?level=n5"
                      onClick={(e) => handleGuardedNavClick(e, '/vocab?level=n5')}
                      className={dropdownItemClass(activeVocabLevel === 'n5')}
                    >
                      N5
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/vocab?level=n4"
                      onClick={(e) => handleGuardedNavClick(e, '/vocab?level=n4')}
                      className={dropdownItemClass(activeVocabLevel === 'n4')}
                    >
                      N4
                    </Link>
                  </li>
                </ul>
              </div>
              </>
              )}

              {/* Kanji Megamenu */}
              {showKanjiMenu && (
              <>
              <button
                type="button"
                popoverTarget="k4"
                className={`text-base font-semibold ${isKanji ? 'text-accent font-bold' : ''}`}
              >
                Kanji
              </button>
              <div id="k4" popover="auto">
                <ul className="menu menu-md bg-base-100 rounded-box shadow-xl p-2.5 border border-base-200 min-w-44 text-base">
                  <li>
                    <Link
                      to="/kanji?level=n5"
                      onClick={(e) => handleGuardedNavClick(e, '/kanji?level=n5')}
                      className={dropdownItemClass(activeKanjiLevel === 'n5')}
                    >
                      JLPT N5
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/kanji?level=n4"
                      onClick={(e) => handleGuardedNavClick(e, '/kanji?level=n4')}
                      className={dropdownItemClass(activeKanjiLevel === 'n4')}
                    >
                      JLPT N4
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/kanji?level=jft"
                      onClick={(e) => handleGuardedNavClick(e, '/kanji?level=jft')}
                      className={dropdownItemClass(activeKanjiLevel === 'jft')}
                    >
                      JFT
                    </Link>
                  </li>
                </ul>
              </div>
              </>
              )}
            </div>

            {/* Standalone Admin / Progress Button beside profile */}
            {role === 'admin' && (
              <NavLink
                to="/admin"
                onClick={(e) => handleGuardedNavClick(e, '/admin')}
                title="Admin"
                aria-label="Admin"
                className={({ isActive }) =>
                  `hidden sm:inline-flex items-center justify-center p-1.5 transition-colors no-underline cursor-pointer ${
                    isActive
                      ? 'text-accent'
                      : 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                  }`
                }
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
              </NavLink>
            )}

            {user && role !== 'admin' && (
              <NavLink
                to="/dashboard"
                onClick={(e) => handleGuardedNavClick(e, '/dashboard')}
                title="Progres"
                aria-label="Progres"
                className={({ isActive }) =>
                  `hidden sm:inline-flex items-center justify-center p-1.5 transition-colors no-underline cursor-pointer ${
                    isActive
                      ? 'text-accent'
                      : 'text-ink/80 hover:text-ink'
                  }`
                }
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="1.5"
                  stroke="currentColor"
                  className="w-6 h-6"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z"
                  />
                </svg>
              </NavLink>
            )}

            {/* Desktop SFX Mute Toggle Button */}
            <button
              type="button"
              onClick={toggleSfx}
              title={sfxEnabled ? 'Matikan Efek Suara' : 'Aktifkan Efek Suara'}
              aria-label={sfxEnabled ? 'Matikan Efek Suara' : 'Aktifkan Efek Suara'}
              className="hidden sm:inline-flex items-center justify-center p-1.5 text-ink hover:text-accent transition-colors bg-transparent border-0 cursor-pointer"
            >
              {sfxEnabled ? (
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              ) : (
                <svg className="w-5 h-5 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              )}
            </button>

            {/* Desktop Theme Toggle using swap swap-rotate */}
            <label className="hidden sm:inline-grid swap swap-rotate cursor-pointer p-1 text-ink hover:text-accent transition-colors">
              {/* this hidden checkbox controls the state */}
              <input
                type="checkbox"
                checked={theme === 'dark'}
                onChange={toggleTheme}
              />

              {/* sun icon */}
              <svg
                className="swap-off h-6 w-6 fill-current"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
              >
                <path d="M5.64,17l-.71.71a1,1,0,0,0,0,1.41,1,1,0,0,0,1.41,0l.71-.71A1,1,0,0,0,5.64,17ZM5,12a1,1,0,0,0-1-1H3a1,1,0,0,0,0,2H4A1,1,0,0,0,5,12Zm7-7a1,1,0,0,0,1-1V3a1,1,0,0,0-2,0V4A1,1,0,0,0,12,5ZM5.64,7.05a1,1,0,0,0,.7.29,1,1,0,0,0,.71-.29,1,1,0,0,0,0-1.41l-.71-.71A1,1,0,0,0,4.93,6.34Zm12,.29a1,1,0,0,0,.7-.29l.71-.71a1,1,0,1,0-1.41-1.41L17,5.64a1,1,0,0,0,0,1.41A1,1,0,0,0,17.66,7.34ZM21,11H20a1,1,0,0,0,0,2h1a1,1,0,0,0,0-2Zm-9,8a1,1,0,0,0-1,1v1a1,1,0,0,0,2,0V20A1,1,0,0,0,12,19ZM18.36,17A1,1,0,0,0,17,18.36l.71.71a1,1,0,0,0,1.41,0,1,1,0,0,0,0-1.41ZM12,6.5A5.5,5.5,0,1,0,17.5,12,5.51,5.51,0,0,0,12,6.5Zm0,9A3.5,3.5,0,1,1,15.5,12,3.5,3.5,0,0,1,12,15.5Z" />
              </svg>

              {/* moon icon */}
              <svg
                className="swap-on h-6 w-6 fill-current"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
              >
                <path d="M21.64,13a1,1,0,0,0-1.05-.14,8.05,8.05,0,0,1-3.37.73A8.15,8.15,0,0,1,9.08,5.49a8.59,8.59,0,0,1,.25-2A1,1,0,0,0,8,2.36,10.14,10.14,0,1,0,22,14.05,1,1,0,0,0,21.64,13Zm-9.5,6.69A8.14,8.14,0,0,1,7.08,5.22v.27A10.15,10.15,0,0,0,17.22,15.63a9.79,9.79,0,0,0,2.1-.22A8.11,8.11,0,0,1,12.14,19.73Z" />
              </svg>
            </label>

            {/* Desktop Profile / Sign In Component */}
            <div className="hidden sm:block">
            {user ? (
              <div className="dropdown dropdown-end">
                <div
                  tabIndex={0}
                  role="button"
                  className="flex items-center gap-2.5 h-10 md:h-11 pl-2 pr-3 md:pr-3.5 rounded-xl bg-pill/70 hover:bg-pill border border-line text-ink cursor-pointer transition-colors"
                >
                  <img
                    alt={userDisplayName}
                    src={userAvatarUrl}
                    className="w-7 h-7 md:w-8 md:h-8 rounded-full object-cover border border-line shrink-0"
                  />
                  <span className="text-sm md:text-base font-semibold max-w-[160px] truncate hidden md:inline">
                    {userDisplayName}
                  </span>
                  <svg className="w-4 h-4 text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                  </svg>
                </div>
                <ul
                  tabIndex={-1}
                  className="menu menu-md dropdown-content bg-panel rounded-2xl z-50 mt-2 w-64 md:w-72 p-2.5 shadow-xl border border-line text-sm md:text-base"
                >
                  <li className="menu-title px-3 py-2 border-b border-line mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink text-sm md:text-base truncate">
                        {userDisplayName}
                      </span>
                      {role === 'admin' ? (
                        <span className="badge badge-soft badge-warning badge-xs sm:badge-sm font-bold shrink-0">Admin</span>
                      ) : (
                        <span className="badge badge-soft badge-success badge-xs sm:badge-sm font-semibold shrink-0">Aktif</span>
                      )}
                    </div>
                    {user.email && (
                      <span className="text-xs text-muted font-normal truncate block mt-0.5">
                        {user.email}
                      </span>
                    )}
                  </li>
                  <li>
                    <NavLink
                      to="/profile"
                      onClick={(e) => handleGuardedNavClick(e, '/profile')}
                      className="py-2.5 rounded-xl font-medium"
                    >
                      Profil Saya
                    </NavLink>
                  </li>
                  {role === 'admin' && (
                    <li>
                      <NavLink to="/admin" onClick={(e) => handleGuardedNavClick(e, '/admin')} className="justify-between text-amber-500 dark:text-amber-400 font-semibold py-2.5 rounded-xl">
                        Dasbor Admin
                      </NavLink>
                    </li>
                  )}
                  <li className="border-t border-line mt-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        closeDropdowns()
                        void onLogout()
                      }}
                      className="py-2.5 rounded-xl font-semibold text-error flex items-center gap-2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 md:w-5 md:h-5 shrink-0">
                        <path fillRule="evenodd" d="M16.5 3.75a1.5 1.5 0 0 1 1.5 1.5v13.5a1.5 1.5 0 0 1-1.5 1.5h-6a1.5 1.5 0 0 1-1.5-1.5V15a.75.75 0 0 0-1.5 0v3.75a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V5.25a3 3 0 0 0-3-3h-6a3 3 0 0 0-3 3V9A.75.75 0 1 0 9 9V5.25a1.5 1.5 0 0 1 1.5-1.5h6ZM5.78 8.47a.75.75 0 0 0-1.06 0l-3 3a.75.75 0 0 0 0 1.06l3 3a.75.75 0 0 0 1.06-1.06l-1.72-1.72H15a.75.75 0 0 0 0-1.5H4.06l1.72-1.72a.75.75 0 0 0 0-1.06Z" clipRule="evenodd" />
                      </svg>
                      <span>Keluar</span>
                    </button>
                  </li>
                </ul>
              </div>
            ) : (
              <div className="relative">
                <div className="dropdown dropdown-end">
                  <div
                    tabIndex={0}
                    role="button"
                    className="btn btn-ghost rounded-full normal-case gap-3 px-5 text-base font-semibold border border-base-300 hover:border-base-content/60 bg-base-200/50 h-12 min-h-12"
                  >
                    <svg className="w-5 h-5 opacity-75" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    <span>Masuk</span>
                  </div>
                  <ul tabIndex={-1} className="menu menu-md dropdown-content bg-base-100 rounded-box z-50 mt-2 w-72 p-3 shadow-xl border border-base-200 text-base">
                    <li className="menu-title px-4 py-2 border-b border-base-200 mb-1">
                      <span className="font-semibold text-base-content text-base block">
                        Tamu
                      </span>
                      <span className="text-xs text-base-content/60 font-normal block">
                        Masuk untuk sinkronisasi cloud
                      </span>
                    </li>
                    <li className="pt-2 mt-1">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          closeDropdowns()
                          onLogin()
                        }}
                        className="btn btn-md w-full rounded-full bg-pill hover:bg-pill-on border border-white/15 hover:border-white/30 text-ink text-base font-semibold normal-case mt-1 shadow-none"
                      >
                        Masuk
                      </button>
                    </li>
                  </ul>
                </div>
                {showGuestLoginTooltip && (
                  <div className="absolute right-0 top-full mt-2 w-64 bg-panel border border-accent/40 rounded-xl shadow-lg p-3 z-40 text-xs leading-snug text-ink">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={onLogin}
                        className="text-left bg-transparent border-0 p-0 cursor-pointer text-ink"
                      >
                        <strong className="text-accent block mb-0.5">Mode Tamu Aktif</strong>
                        <span>Masuk dengan Google untuk membuka semua bab &amp; simpan progres.</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLoginTooltipDismissed(true)}
                        aria-label="Tutup pengingat login"
                        className="text-muted hover:text-ink bg-transparent border-0 p-0 text-xs cursor-pointer shrink-0"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            </div>
          </div>
        </div>
      </header>

      </>
      )}

      <main
        className={
          isAdmin
            ? 'relative z-10 w-full max-w-full m-0 min-h-screen'
            : isPractice
              ? 'relative z-10 w-full max-w-full m-0 flex flex-col px-4 pt-3 pb-4 sm:pb-2 md:px-16 md:pt-5 md:pb-8 xl:px-[120px] xl:pt-6 xl:pb-10'
              : isDashboard
                ? 'relative z-10 w-full max-w-full m-0 px-5 pt-4 pb-20 sm:pb-3 md:px-16 md:pt-5 md:pb-5 xl:px-[120px] xl:pt-6 xl:pb-6'
                : `relative z-10 w-full max-w-full m-0 px-5 pt-4 ${
                    shouldHideMobileDock(location.pathname) ? 'pb-10' : 'pb-20 sm:pb-10'
                  } md:px-16 md:pt-5 md:pb-12 xl:px-[120px] xl:pt-6 xl:pb-14`
        }
      >
        <InstallPrompt />
        <motion.div
          key={location.pathname.split('/')[1] ?? ''}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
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

      <GoogleSignInModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onFallbackOAuth={() => void signIn()}
      />

      <dialog id="logout_confirm_modal" className="modal">
        <div className="modal-box">
          <h3 className="text-lg font-bold">Keluar dari Akun?</h3>
          <p className="py-4">Apakah Anda yakin ingin keluar dari akun ini? Progres yang sudah tersinkronisasi tetap aman di cloud.</p>
          <div className="modal-action">
            <form method="dialog" className="flex gap-2 sm:gap-3">
              <button
                type="button"
                className="btn btn-error text-white sm:w-36 sm:h-11 sm:min-h-11"
                onClick={() => void confirmLogout()}
              >
                Keluar
              </button>
              <button className="btn sm:w-36 sm:h-11 sm:min-h-11">Batal</button>
            </form>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button>close</button>
        </form>
      </dialog>

      <dialog id="delete_account_modal" className="modal">
        <div className="modal-box">
          <h3 className="text-lg font-bold">Hapus Akun?</h3>
          <p className="py-4">Hapus akun dan seluruh progres belajar? Tindakan ini tidak bisa dibatalkan.</p>
          <div className="modal-action">
            <form method="dialog" className="flex gap-2 sm:gap-3">
              <button
                type="button"
                className="btn btn-error text-white sm:w-36 sm:h-11 sm:min-h-11"
                onClick={() => void confirmDelete()}
              >
                Hapus Akun
              </button>
              <button className="btn sm:w-36 sm:h-11 sm:min-h-11">Tutup</button>
            </form>
          </div>
        </div>
      </dialog>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  )
}
