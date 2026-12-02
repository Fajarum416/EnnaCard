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
import VocabHome from './pages/vocab/VocabHome'
import VocabPractice from './pages/vocab/VocabPractice'
import KanjiHome from './pages/kanji/KanjiHome'
import KanjiPractice from './pages/kanji/KanjiPractice'
import { InstallPrompt } from './components/InstallPrompt'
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

function AppContent() {
  const [loginModalOpen, setLoginModalOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openSection, setOpenSection] = useState<'hira' | 'kata' | 'vocab' | 'kanji' | null>(null)
  const openHira = openSection === 'hira'
  const openKata = openSection === 'kata'
  const openVocab = openSection === 'vocab'
  const openKanji = openSection === 'kanji'
  const setOpenHira = (v: boolean) => setOpenSection(v ? 'hira' : null)
  const setOpenKata = (v: boolean) => setOpenSection(v ? 'kata' : null)
  const setOpenVocab = (v: boolean) => setOpenSection(v ? 'vocab' : null)
  const setOpenKanji = (v: boolean) => setOpenSection(v ? 'kanji' : null)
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
    if (!loginModalOpen && !mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (loginModalOpen) {
        setLoginModalOpen(false)
      } else if (mobileOpen) {
        setMobileOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [loginModalOpen, mobileOpen])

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
        if (mobileOpen) {
          setMobileOpen(false)
          return true
        }
        return false
      },
    })
  }, [loginModalOpen, mobileOpen])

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
    setMobileOpen(false)
    ;(document.getElementById('logout_confirm_modal') as HTMLDialogElement | null)?.showModal()
  }

  const confirmLogout = async () => {
    ;(document.getElementById('logout_confirm_modal') as HTMLDialogElement | null)?.close()
    await signOut()
    resetOnLogout()
    useVocabStore.getState().resetOnLogout()
    useKanjiStore.getState().resetOnLogout()
    useToast.getState().dismissByTag('fsrs-reminder')
    void scheduleFsrsReminderNotification(false)
    navigate('/', { replace: true })
  }

  const onDelete = () => {
    closeDropdowns()
    setMobileOpen(false)
    ;(document.getElementById('delete_account_modal') as HTMLDialogElement | null)?.showModal()
  }

  const confirmDelete = async () => {
    ;(document.getElementById('delete_account_modal') as HTMLDialogElement | null)?.close()
    const err = await deleteAccount()
    if (!err) {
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

  if (!loading && user && !profileLoaded) {
    return (
      <>
        <BackgroundPattern />
        <div className="relative z-10 min-h-screen flex items-center justify-center">
          <span className="loading loading-spinner loading-lg text-accent" />
        </div>
      </>
    )
  }

  if (!loading && user && !profileLoaded) {
    return (
      <>
        <BackgroundPattern />
        <div className="relative z-10 min-h-screen flex items-center justify-center">
          <span className="loading loading-spinner loading-lg text-accent" />
        </div>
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
          scrolled ? 'bg-panel/90 backdrop-blur-md shadow-sm' : 'bg-transparent'
        }`}
      >
        <div className="navbar bg-transparent w-full px-4 sm:px-6 md:px-12 lg:px-20 xl:px-[120px] py-3 sm:py-3.5 md:py-4 justify-between">
          {/* Navbar Start: Brand Logo */}
          <div className="navbar-start w-auto">
            <NavLink to="/" className="flex items-center hover:opacity-90 px-1 no-underline">
              <Logo className="h-7 sm:h-11 w-auto block" />
            </NavLink>
          </div>

          {/* Navbar End: Desktop Megamenu + Profile (sm:flex) & Mobile Hamburger Button (sm:hidden) */}
          <div className="navbar-end w-auto gap-2 sm:gap-3">
            {/* Mobile Admin / Progres Icon Button on Navbar */}
            {role === 'admin' && (
              <NavLink
                to="/admin"
                title="Admin"
                aria-label="Admin"
                className={({ isActive }) =>
                  `sm:hidden inline-flex items-center justify-center p-1.5 no-underline transition-colors ${
                    isActive ? 'text-accent' : 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                  }`
                }
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
              </NavLink>
            )}
            {user && role !== 'admin' && (
              <NavLink
                to="/dashboard"
                title="Progres"
                aria-label="Progres"
                className={({ isActive }) =>
                  `sm:hidden inline-flex items-center justify-center p-1.5 no-underline transition-colors ${
                    isActive ? 'text-accent' : 'text-ink hover:text-accent'
                  }`
                }
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="1.75"
                  stroke="currentColor"
                  className="w-5 h-5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z"
                  />
                </svg>
              </NavLink>
            )}

            {/* Mobile Hamburger Button on Right using swap swap-rotate */}
            <label
              className="sm:hidden swap swap-rotate cursor-pointer p-1.5 text-ink hover:text-accent transition-colors"
              aria-label="Toggle Menu"
            >
              <input
                type="checkbox"
                checked={mobileOpen}
                onChange={() => setMobileOpen(!mobileOpen)}
              />
              {/* hamburger icon */}
              <svg
                className="swap-off fill-current w-6 h-6"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 512 512"
              >
                <path d="M64,384H448V341.33H64Zm0-106.67H448V234.67H64ZM64,128v42.67H448V128Z" />
              </svg>
              {/* close icon */}
              <svg
                className="swap-on fill-current w-6 h-6"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 512 512"
              >
                <polygon points="400 145.49 366.51 112 256 222.51 145.49 112 112 145.49 222.51 256 112 366.51 145.49 400 256 289.49 366.51 400 400 366.51 289.49 256 400 145.49" />
              </svg>
            </label>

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
                    <NavLink to="/profile" onClick={closeDropdowns} className="py-2 rounded-xl font-medium">
                      Profil Saya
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
                onClick={closeDropdowns}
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
                      onClick={closeDropdowns}
                      className={dropdownItemClass(location.pathname === '/hiragana/flashcard')}
                    >
                      Flashcard Hiragana
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/hiragana/word"
                      onClick={closeDropdowns}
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
                      onClick={closeDropdowns}
                      className={dropdownItemClass(location.pathname === '/katakana/flashcard')}
                    >
                      Flashcard Katakana
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/katakana/word"
                      onClick={closeDropdowns}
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
                      onClick={closeDropdowns}
                      className={dropdownItemClass(activeVocabLevel === 'n5')}
                    >
                      N5
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/vocab?level=n4"
                      onClick={closeDropdowns}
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
                      onClick={closeDropdowns}
                      className={dropdownItemClass(activeKanjiLevel === 'n5')}
                    >
                      JLPT N5
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/kanji?level=n4"
                      onClick={closeDropdowns}
                      className={dropdownItemClass(activeKanjiLevel === 'n4')}
                    >
                      JLPT N4
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/kanji?level=jft"
                      onClick={closeDropdowns}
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
                onClick={closeDropdowns}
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
                onClick={closeDropdowns}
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
                      onClick={closeDropdowns}
                      className="py-2.5 rounded-xl font-medium"
                    >
                      Profil Saya
                    </NavLink>
                  </li>
                  {role === 'admin' && (
                    <li>
                      <NavLink to="/admin" onClick={closeDropdowns} className="justify-between text-amber-500 dark:text-amber-400 font-semibold py-2.5 rounded-xl">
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
        <div
          className={`w-full transition-all duration-300 ${
            scrolled ? 'px-0' : 'px-4 sm:px-6 md:px-12 lg:px-20 xl:px-[120px]'
          }`}
        >
          <div className="h-0.5 w-full bg-ink/20" />
        </div>
      </header>

      {/* Mobile Right Slide-Over Drawer (smooth open & close animation) */}
      <div
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-[100] sm:hidden transition-[visibility] duration-300 ${
          mobileOpen ? 'pointer-events-auto visible' : 'pointer-events-none invisible'
        }`}
      >
        <div
          className={`fixed inset-0 bg-black/50 backdrop-blur-[1px] transition-opacity duration-300 ease-out ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={`fixed top-0 right-0 bottom-0 w-[85%] max-w-[440px] bg-bg border-l border-line flex flex-col overflow-y-auto shadow-2xl z-[101] transform transition-transform duration-300 ease-out ${
            mobileOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
            <div className="flex-1">
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
                <NavLink
                  to="/"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center no-underline"
                >
                  <Logo className="h-7 w-auto block" />
                </NavLink>
                <div className="flex items-center gap-2">
                  {/* Mobile Drawer SFX Mute Toggle Button */}
                  <button
                    type="button"
                    onClick={toggleSfx}
                    title={sfxEnabled ? 'Matikan Efek Suara' : 'Aktifkan Efek Suara'}
                    aria-label={sfxEnabled ? 'Matikan Efek Suara' : 'Aktifkan Efek Suara'}
                    className="w-9 h-9 rounded-lg bg-transparent border border-transparent active:bg-pill active:border-line active:scale-95 text-ink flex items-center justify-center cursor-pointer transition-all"
                  >
                    {sfxEnabled ? (
                      <svg className="w-4 h-4 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                        <line x1="23" y1="9" x2="17" y2="15" />
                        <line x1="17" y1="9" x2="23" y2="15" />
                      </svg>
                    )}
                  </button>

                  {/* Mobile Drawer Theme Toggle Button */}
                  <label
                    className="swap swap-rotate w-9 h-9 rounded-lg bg-transparent border border-transparent active:bg-pill active:border-line active:scale-95 text-ink cursor-pointer transition-all"
                    title={theme === 'dark' ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
                    aria-label="Ubah tema terang atau gelap"
                  >
                    <input
                      type="checkbox"
                      checked={theme === 'dark'}
                      onChange={toggleTheme}
                    />
                    {/* sun icon */}
                    <svg
                      className="swap-off h-4 w-4 fill-current"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                    >
                      <path d="M5.64,17l-.71.71a1,1,0,0,0,0,1.41,1,1,0,0,0,1.41,0l.71-.71A1,1,0,0,0,5.64,17ZM5,12a1,1,0,0,0-1-1H3a1,1,0,0,0,0,2H4A1,1,0,0,0,5,12Zm7-7a1,1,0,0,0,1-1V3a1,1,0,0,0-2,0V4A1,1,0,0,0,12,5ZM5.64,7.05a1,1,0,0,0,.7.29,1,1,0,0,0,.71-.29,1,1,0,0,0,0-1.41l-.71-.71A1,1,0,0,0,4.93,6.34Zm12,.29a1,1,0,0,0,.7-.29l.71-.71a1,1,0,1,0-1.41-1.41L17,5.64a1,1,0,0,0,0,1.41A1,1,0,0,0,17.66,7.34ZM21,11H20a1,1,0,0,0,0,2h1a1,1,0,0,0,0-2Zm-9,8a1,1,0,0,0-1,1v1a1,1,0,0,0,2,0V20A1,1,0,0,0,12,19ZM18.36,17A1,1,0,0,0,17,18.36l.71.71a1,1,0,0,0,1.41,0,1,1,0,0,0,0-1.41ZM12,6.5A5.5,5.5,0,1,0,17.5,12,5.51,5.51,0,0,0,12,6.5Zm0,9A3.5,3.5,0,1,1,15.5,12,3.5,3.5,0,0,1,12,15.5Z" />
                    </svg>
                    {/* moon icon */}
                    <svg
                      className="swap-on h-4 w-4 fill-current"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                    >
                      <path d="M21.64,13a1,1,0,0,0-1.05-.14,8.05,8.05,0,0,1-3.37.73A8.15,8.15,0,0,1,9.08,5.49a8.59,8.59,0,0,1,.25-2A1,1,0,0,0,8,2.36,10.14,10.14,0,1,0,22,14.05,1,1,0,0,0,21.64,13Zm-9.5,6.69A8.14,8.14,0,0,1,7.08,5.22v.27A10.15,10.15,0,0,0,17.22,15.63a9.79,9.79,0,0,0,2.1-.22A8.11,8.11,0,0,1,12.14,19.73Z" />
                    </svg>
                  </label>

                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Tutup Menu"
                    className="w-9 h-9 rounded-lg bg-transparent border border-transparent active:bg-pill active:border-line active:scale-95 text-ink flex items-center justify-center cursor-pointer transition-all"
                  >
                    <svg
                      className="fill-current w-4 h-4"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 512 512"
                    >
                      <polygon points="400 145.49 366.51 112 256 222.51 145.49 112 112 145.49 222.51 256 112 366.51 145.49 400 256 289.49 366.51 400 400 366.51 289.49 256 400 145.49" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Drawer Accordion Links */}
              <div className="px-5">
                {/* Beranda Section */}
                <div className="border-b border-line py-2.5">
                  <NavLink
                    to="/"
                    end
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `block py-1.5 text-[15px] font-semibold no-underline ${
                        isActive ? 'text-accent' : 'text-ink hover:text-accent'
                      }`
                    }
                  >
                    Beranda
                  </NavLink>
                </div>

                {/* Hiragana Section */}
                {showHiraganaMenu && (
                <div className="border-b border-line py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenHira(!openHira)}
                    className={`w-full flex items-center justify-between py-1.5 bg-transparent border-0 text-left text-[15px] font-semibold cursor-pointer ${
                      isHiragana ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    <span>Hiragana</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${openHira ? 'rotate-180' : ''}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <div
                    className={`grid transition-all duration-200 ease-out ${
                      openHira ? 'grid-rows-[1fr] opacity-100 mt-0.5' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <NavLink
                        to="/hiragana/flashcard"
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `block py-2.5 text-sm no-underline border-b border-line/70 ${
                            isActive ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                          }`
                        }
                      >
                        Flashcard Hiragana
                      </NavLink>
                      <NavLink
                        to="/hiragana/word"
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `block py-2.5 text-sm no-underline ${
                            isActive ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                          }`
                        }
                      >
                        Kata Hiragana
                      </NavLink>
                    </div>
                  </div>
                </div>
                )}

                {/* Katakana Section */}
                {showKatakanaMenu && (
                <div className="border-b border-line py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenKata(!openKata)}
                    className={`w-full flex items-center justify-between py-1.5 bg-transparent border-0 text-left text-[15px] font-semibold cursor-pointer ${
                      isKatakana ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    <span>Katakana</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${openKata ? 'rotate-180' : ''}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <div
                    className={`grid transition-all duration-200 ease-out ${
                      openKata ? 'grid-rows-[1fr] opacity-100 mt-0.5' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <NavLink
                        to="/katakana/flashcard"
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `block py-2.5 text-sm no-underline border-b border-line/70 ${
                            isActive ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                          }`
                        }
                      >
                        Flashcard Katakana
                      </NavLink>
                      <NavLink
                        to="/katakana/word"
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `block py-2.5 text-sm no-underline ${
                            isActive ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                          }`
                        }
                      >
                        Kata Katakana
                      </NavLink>
                    </div>
                  </div>
                </div>
                )}

                {/* Kosakata Section */}
                {showVocabMenu && (
                <div className="border-b border-line py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenVocab(!openVocab)}
                    className={`w-full flex items-center justify-between py-1.5 bg-transparent border-0 text-left text-[15px] font-semibold cursor-pointer ${
                      isVocab ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    <span>Kosakata</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${openVocab ? 'rotate-180' : ''}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <div
                    className={`grid transition-all duration-200 ease-out ${
                      openVocab ? 'grid-rows-[1fr] opacity-100 mt-0.5' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <Link
                        to="/vocab?level=n5"
                        onClick={() => setMobileOpen(false)}
                        className={`block py-2.5 text-sm no-underline border-b border-line/70 ${
                          activeVocabLevel === 'n5' ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                        }`}
                      >
                        N5
                      </Link>
                      <Link
                        to="/vocab?level=n4"
                        onClick={() => setMobileOpen(false)}
                        className={`block py-2.5 text-sm no-underline ${
                          activeVocabLevel === 'n4' ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                        }`}
                      >
                        N4
                      </Link>
                    </div>
                  </div>
                </div>
                )}

                {/* Kanji Section */}
                {showKanjiMenu && (
                <div className="border-b border-line py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenKanji(!openKanji)}
                    className={`w-full flex items-center justify-between py-1.5 bg-transparent border-0 text-left text-[15px] font-semibold cursor-pointer ${
                      isKanji ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    <span>Kanji</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${openKanji ? 'rotate-180' : ''}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <div
                    className={`grid transition-all duration-200 ease-out ${
                      openKanji ? 'grid-rows-[1fr] opacity-100 mt-0.5' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <Link
                        to="/kanji?level=n5"
                        onClick={() => setMobileOpen(false)}
                        className={`block py-2.5 text-sm no-underline border-b border-line/70 ${
                          activeKanjiLevel === 'n5' ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                        }`}
                      >
                        JLPT N5
                      </Link>
                      <Link
                        to="/kanji?level=n4"
                        onClick={() => setMobileOpen(false)}
                        className={`block py-2.5 text-sm no-underline border-b border-line/70 ${
                          activeKanjiLevel === 'n4' ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                        }`}
                      >
                        JLPT N4
                      </Link>
                      <Link
                        to="/kanji?level=jft"
                        onClick={() => setMobileOpen(false)}
                        className={`block py-2.5 text-sm no-underline ${
                          activeKanjiLevel === 'jft' ? 'text-accent font-semibold' : 'text-muted hover:text-ink'
                        }`}
                      >
                        JFT
                      </Link>
                    </div>
                  </div>
                </div>
                )}

                {/* Info & Panduan Section */}
                <div className="py-2.5">
                  <Link
                    to="/?guide=1"
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center justify-between py-1.5 text-[15px] font-semibold no-underline ${
                      location.pathname === '/' && location.search.includes('guide=1')
                        ? 'text-accent'
                        : 'text-ink hover:text-accent'
                    }`}
                  >
                    <span>Info &amp; Panduan</span>
                    <svg className="w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                  </Link>
                </div>
              </div>
            </div>
          </aside>
      </div>
      </>
      )}

      <main
        className={
          isAdmin
            ? 'relative z-10 w-full max-w-full m-0 min-h-screen'
            : isPractice
              ? 'relative z-10 w-full max-w-full m-0 flex flex-col px-4 pt-3 pb-2 md:px-16 md:pt-5 md:pb-8 xl:px-[120px] xl:pt-6 xl:pb-10'
              : isDashboard
                ? 'relative z-10 w-full max-w-full m-0 px-5 pt-4 pb-3 md:px-16 md:pt-5 md:pb-5 xl:px-[120px] xl:pt-6 xl:pb-6'
                : 'relative z-10 w-full max-w-full m-0 px-5 pt-4 pb-10 md:px-16 md:pt-5 md:pb-12 xl:px-[120px] xl:pt-6 xl:pb-14'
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
          <Route path="/dashboard" element={<UserDashboard />} />
          <Route path="/profile" element={<Profile onDeleteAccount={onDelete} onLogout={onLogout} />} />
          <Route path="/admin" element={<AdminLayout onLogout={onLogout} />}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="users/:id" element={<AdminUserDetail />} />
            <Route path="vocab" element={<AdminVocab />} />
            <Route path="kanji" element={<AdminKanji />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </motion.div>
      </main>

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
