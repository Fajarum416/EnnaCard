import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  LogOut,
  MoreVertical,
  Palette,
  Pencil,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { ImageCropModal } from '../components/ImageCropModal'
import {
  AvatarDisplay,
  LeagueMedalSvg,
  ProfileBanner,
  RankCrownBadge,
  getCardFrameClasses,
} from '../components/ui/Primitives'
import {
  fetchLeaderboard,
  type LeagueTier,
} from '../lib/leaderboard'
import {
  ALL_LEARNING_MODULES,
  formatLearningLevel,
  formatModuleLabel,
  type LearningLevel,
  type LearningModule,
} from '../lib/learningPreferences'
import {
  AVATAR_PRESET_SEEDS,
  BANNER_PRESETS,
  CARD_FRAME_OPTIONS,
  LEAGUE_DISPLAY_ID,
} from '../lib/profileAssets'
import { supabaseEnabled } from '../lib/supabase'
import {
  resolveAvatarUrl,
  resolveDisplayName,
  useAuth,
  type CardFrameStyle,
} from '../store/useAuth'
import {
  MODAL_TOUR_STEPS,
  PROFILE_TOUR_STEPS,
  useProfileTour,
} from '../store/useProfileTour'
import { showToast } from '../store/useToast'

interface ProfileProps {
  onDeleteAccount: () => void
  onLogout: () => void
}

interface ProfileLeagueState {
  tier: LeagueTier
  rank: number
  weeklyXp: number
  sessionsCount: number
}

export default function Profile({ onDeleteAccount, onLogout }: ProfileProps) {
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const profile = useAuth((s) => s.profile)
  const updateProfile = useAuth((s) => s.updateProfile)
  const saveLearningPreferences = useAuth((s) => s.saveLearningPreferences)

  const tourActive = useProfileTour((s) => s.active)
  const tourStepIndex = useProfileTour((s) => s.stepIndex)
  const tourGoToStep = useProfileTour((s) => s.goToStep)
  const tourMarkBannerPicked = useProfileTour((s) => s.markBannerPicked)
  const tourMarkFramePicked = useProfileTour((s) => s.markFramePicked)
  const tourMarkStyleSaved = useProfileTour((s) => s.markStyleSaved)
  const tourReplay = useProfileTour((s) => s.replay)
  const currentTourStep = tourActive ? PROFILE_TOUR_STEPS[tourStepIndex] : null

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const [leagueState, setLeagueState] = useState<ProfileLeagueState | null>(null)

  // Alternating Edit Profile <-> Avatar Crop Modal
  const [editOpen, setEditOpen] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftAvatar, setDraftAvatar] = useState('')
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null)
  const avatarFileRef = useRef<HTMLInputElement | null>(null)

  // Alternating Atur Tampilan <-> Banner Crop Modal
  const [styleOpen, setStyleOpen] = useState(false)
  const [savingStyle, setSavingStyle] = useState(false)
  const [draftBanner, setDraftBanner] = useState('')
  const [draftFrame, setDraftFrame] = useState<CardFrameStyle>('auto')
  const [pendingBannerFile, setPendingBannerFile] = useState<File | null>(null)
  const bannerFileRef = useRef<HTMLInputElement | null>(null)

  // Inline Motto Edit on Profile Card
  const [editingMotto, setEditingMotto] = useState(false)
  const [savingMotto, setSavingMotto] = useState(false)
  const [draftMotto, setDraftMotto] = useState('')

  // Unified Settings Modal
  const [prefOpen, setPrefOpen] = useState(false)
  const [savingPref, setSavingPref] = useState(false)
  const [draftTeacher, setDraftTeacher] = useState('')
  const [draftLevel, setDraftLevel] = useState<LearningLevel>('beginner')
  const [draftModules, setDraftModules] = useState<LearningModule[]>(ALL_LEARNING_MODULES)

  const isCropping = pendingAvatarFile !== null || pendingBannerFile !== null

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  useEffect(() => {
    if (!user || role === 'admin' || !supabaseEnabled) {
      setLeagueState(null)
      return
    }
    let cancelled = false
    void fetchLeaderboard('weekly', 'all', 50, 'all', 'league')
      .then((res) => {
        if (cancelled) return
        if (res.league && res.me && !res.me.isAdminViewer && res.me.rank !== null) {
          setLeagueState({
            tier: res.league.tier,
            rank: res.me.rank,
            weeklyXp: res.me.score,
            sessionsCount: res.me.sessionsCount,
          })
        } else {
          setLeagueState(null)
        }
      })
      .catch(() => {
        if (!cancelled) setLeagueState(null)
      })
    return () => {
      cancelled = true
    }
  }, [user?.id, role])

  // Sinkronkan Modal Atur Tampilan dengan langkah Guided Tour
  useEffect(() => {
    if (!tourActive || !currentTourStep) return
    if (MODAL_TOUR_STEPS.has(currentTourStep)) {
      if (!styleOpen && !pendingBannerFile) {
        setPendingBannerFile(null)
        setDraftBanner(profile?.banner ?? '')
        setDraftFrame(profile?.cardFrame ?? 'auto')
        setMenuOpen(false)
        setStyleOpen(true)
      }
    } else if (
      (currentTourStep === 'profile-bio' ||
        currentTourStep === 'profile-style-btn' ||
        currentTourStep === 'nav-leaderboard') &&
      styleOpen &&
      !savingStyle
    ) {
      setStyleOpen(false)
    }
  }, [tourActive, currentTourStep, styleOpen, pendingBannerFile, savingStyle, profile?.banner, profile?.cardFrame])

  useEffect(() => {
    if ((!editOpen && !styleOpen && !prefOpen) || isCropping) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (editOpen && !savingProfile) setEditOpen(false)
      if (styleOpen && !savingStyle) {
        // Saat Mode Terkunci di dalam tur modal, blokir tutup modal dengan Escape
        if (currentTourStep && MODAL_TOUR_STEPS.has(currentTourStep)) return
        setStyleOpen(false)
      }
      if (prefOpen && !savingPref) setPrefOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editOpen, styleOpen, prefOpen, savingProfile, savingStyle, savingPref, isCropping, currentTourStep])

  if (!user) return <Navigate to="/" replace />

  const fullName = resolveDisplayName(user, profile, 'Pelajar')
  const email = user.email || '-'
  const avatarUrl = resolveAvatarUrl(user, profile, 'User')
  const activeModules = profile?.enabledModules ?? ALL_LEARNING_MODULES
  const currentLevel = profile?.learningLevel ?? 'beginner'
  const currentBanner = profile?.banner ?? ''
  const currentFrame = profile?.cardFrame ?? 'auto'
  const currentMotto = profile?.motto ?? ''
  const joinedAt = user.created_at
    ? new Date(user.created_at).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '-'

  const frameClasses = getCardFrameClasses(currentFrame, leagueState?.rank)
  const draftFrameClasses = getCardFrameClasses(draftFrame, leagueState?.rank)

  const openEditModal = () => {
    setPendingAvatarFile(null)
    setDraftName(fullName)
    setDraftAvatar(avatarUrl)
    setMenuOpen(false)
    setEditOpen(true)
  }

  const openStyleModal = () => {
    setPendingBannerFile(null)
    setDraftBanner(currentBanner)
    setDraftFrame(currentFrame)
    setMenuOpen(false)
    setStyleOpen(true)
    if (currentTourStep === 'profile-style-btn') {
      tourGoToStep('modal-preview')
    }
  }

  const closeStyleModalByUser = () => {
    if (savingStyle) return
    // Guard Mode Terkunci: cegah penutupan modal acak saat langkah tur modal aktif
    if (currentTourStep && MODAL_TOUR_STEPS.has(currentTourStep)) return
    setStyleOpen(false)
  }

  const startEditMotto = () => {
    setDraftMotto(currentMotto)
    setEditingMotto(true)
  }

  const cancelEditMotto = () => {
    setEditingMotto(false)
    setDraftMotto(currentMotto)
  }

  const handleSaveMotto = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingMotto(true)
    const err = await updateProfile({ motto: draftMotto.trim() || null })
    setSavingMotto(false)
    if (err) {
      showToast(err, 'error')
      return
    }
    setEditingMotto(false)
    showToast('Motto berhasil diperbarui.', 'success')
  }

  const openPrefModal = () => {
    setDraftTeacher(profile?.teacherName ?? '')
    setDraftLevel(currentLevel)
    setDraftModules(activeModules)
    setMenuOpen(false)
    setPrefOpen(true)
  }

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 15 * 1024 * 1024) {
      showToast('Ukuran foto maksimal 15 MB.', 'error')
      return
    }
    setPendingAvatarFile(file)
  }

  const handleBannerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 15 * 1024 * 1024) {
      showToast('Ukuran banner maksimal 15 MB.', 'error')
      return
    }
    setPendingBannerFile(file)
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!draftName.trim()) {
      showToast('Nama lengkap tidak boleh kosong.', 'error')
      return
    }
    setSavingProfile(true)
    const err = await updateProfile({
      fullName: draftName.trim(),
      avatarUrl: draftAvatar.trim(),
    })
    setSavingProfile(false)
    if (err) {
      showToast(err, 'error')
      return
    }
    setEditOpen(false)
    showToast('Profil berhasil diperbarui.', 'success')
  }

  const handleSaveStyle = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingStyle(true)
    const err = await updateProfile({
      banner: draftBanner || null,
      cardFrame: draftFrame,
    })
    setSavingStyle(false)
    if (err) {
      showToast(err, 'error')
      return
    }
    setStyleOpen(false)
    if (currentTourStep && MODAL_TOUR_STEPS.has(currentTourStep)) {
      tourMarkStyleSaved()
      tourGoToStep('profile-bio')
    }
    showToast('Tampilan profil berhasil disimpan.', 'success')
  }

  const toggleDraftModule = (mod: LearningModule) => {
    setDraftModules((prev) => {
      if (prev.includes(mod)) {
        if (prev.length <= 1) {
          showToast('Minimal 1 modul belajar wajib aktif.', 'warning')
          return prev
        }
        return prev.filter((m) => m !== mod)
      }
      return [...prev, mod]
    })
  }

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault()
    if (draftModules.length === 0) {
      showToast('Pilih minimal 1 modul belajar.', 'error')
      return
    }
    setSavingPref(true)
    const err = await saveLearningPreferences({
      teacherName: draftTeacher.trim(),
      learningLevel: draftLevel,
      enabledModules: draftModules,
      onboardingCompleted: true,
    })
    setSavingPref(false)
    if (err) {
      showToast(err, 'error')
      return
    }
    setPrefOpen(false)
    showToast('Pengaturan belajar berhasil diperbarui.', 'success')
  }

  const isCustomBanner = Boolean(
    draftBanner &&
      (draftBanner.startsWith('data:') || draftBanner.startsWith('/') || draftBanner.startsWith('http')),
  )

  const identityCard = (
    <section className={`relative w-full card ${frameClasses.surfaceClass} border ${frameClasses.borderClass} overflow-hidden`}>
      <ProfileBanner banner={currentBanner} className="aspect-[3/1]" />

        <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-0 relative">
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={openEditModal}
              className="relative -mt-11 sm:-mt-12 z-10 cursor-pointer shrink-0 rounded-full group"
              aria-label="Ubah foto profil"
            >
              {frameClasses.showCrown && (
                <span className="absolute -top-4 left-1/2 -translate-x-1/2 z-10">
                  <RankCrownBadge size={16} />
                </span>
              )}
              <AvatarDisplay
                avatar={avatarUrl}
                name={fullName}
                size={88}
                ringClass={frameClasses.ringClass}
              />
              <span className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-primary text-primary-content flex items-center justify-center shadow-xs border-2 border-base-100 group-hover:scale-105 transition-transform">
                <Pencil className="w-3 h-3" />
              </span>
            </button>

            <button
              type="button"
              data-tour="profile-style-btn"
              onClick={openStyleModal}
              className="btn btn-soft btn-primary !border-primary/25 btn-xs sm:btn-sm gap-1.5 shrink-0 mt-3"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Atur Tampilan</span>
            </button>
          </div>

          <div className="mt-3 space-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-lg sm:text-2xl font-bold truncate m-0">{fullName}</h2>
              {leagueState && (
                <span className={`font-mono tabular-nums text-xs sm:text-sm font-bold shrink-0 ${frameClasses.rankTextClass}`}>
                  #{leagueState.rank}
                </span>
              )}
              <span className="text-base-content/30 shrink-0" aria-hidden="true">·</span>
              <span className="text-xs font-medium text-base-content/60 shrink-0">
                {role === 'admin' ? 'Admin' : 'Siswa'}
              </span>
            </div>
            <div data-tour="profile-bio" className="rounded-lg">
            {editingMotto ? (
              <form onSubmit={(e) => void handleSaveMotto(e)} className="pt-1 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label className="input input-sm input-primary flex-1 min-w-0">
                    <input
                      type="text"
                      autoFocus
                      maxLength={60}
                      disabled={savingMotto}
                      placeholder="Contoh: Konsisten 15 menit setiap hari"
                      value={draftMotto}
                      onChange={(e) => setDraftMotto(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape' && !savingMotto) cancelEditMotto()
                      }}
                      className="grow min-w-0"
                    />
                    <span className="font-mono tabular-nums text-[10px] text-base-content/50 shrink-0">
                      {draftMotto.length}/60
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={savingMotto}
                    className="btn btn-primary btn-sm shrink-0"
                  >
                    {savingMotto ? '...' : 'Simpan'}
                  </button>
                  <button
                    type="button"
                    disabled={savingMotto}
                    onClick={cancelEditMotto}
                    className="btn btn-ghost btn-sm shrink-0"
                  >
                    Batal
                  </button>
                </div>
              </form>
            ) : currentMotto ? (
              <div className="flex items-center gap-1.5 group">
                <p className="text-xs sm:text-sm text-base-content/75 italic leading-snug m-0">
                  “{currentMotto}”
                </p>
                <button
                  type="button"
                  onClick={startEditMotto}
                  aria-label="Edit motto"
                  title="Edit motto"
                  className="btn btn-ghost btn-xs btn-square text-base-content/45 hover:text-primary shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={startEditMotto}
                className="text-xs text-primary/80 hover:text-primary cursor-pointer bg-transparent border-0 p-0"
              >
                + Tambahkan motto singkat
              </button>
            )}
            </div>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 mt-4 pt-4 border-t border-base-300 text-xs sm:text-sm m-0">
            <div className="min-w-0">
              <dt className="text-[10px] text-base-content/55">Guru / Sensei</dt>
              <dd className="font-semibold mt-0.5 truncate m-0">{profile?.teacherName || 'Belum diatur'}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] text-base-content/55">Level Belajar</dt>
              <dd className="font-semibold mt-0.5 truncate text-primary m-0">
                {formatLearningLevel(currentLevel)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] text-base-content/55">Divisi Liga</dt>
              <dd className="font-semibold mt-0.5 truncate m-0">
                {leagueState ? LEAGUE_DISPLAY_ID[leagueState.tier].name : '-'}
              </dd>
            </div>
            <div className="min-w-0 col-span-2 sm:col-span-2">
              <dt className="text-[10px] text-base-content/55">Email</dt>
              <dd className="font-semibold mt-0.5 truncate m-0">{email}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] text-base-content/55">Bergabung</dt>
              <dd className="font-mono tabular-nums text-[11px] font-semibold mt-0.5 truncate m-0">
                {joinedAt}
              </dd>
            </div>
          </dl>

          <div className="mt-2.5 pt-2.5 border-t border-base-300 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-base-content/60 truncate">
              Modul:{' '}
              <span className="text-base-content/85 font-medium">
                {activeModules.map((m) => formatModuleLabel(m)).join(' · ')}
              </span>
            </span>
            <span className="font-semibold shrink-0 text-success">Aktif</span>
          </div>

          <div className="mt-3 pt-3 border-t border-base-300">
            <button
              type="button"
              onClick={openPrefModal}
              className="btn btn-outline border-base-300 btn-sm w-full gap-1.5"
            >
              <Settings className="w-3.5 h-3.5" />
              Pengaturan
            </button>
          </div>
        </div>
      <div ref={menuRef} className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-20">
        {leagueState && (
          <span
            className="inline-flex items-center justify-center drop-shadow-md"
            title={`#${leagueState.rank} ${LEAGUE_DISPLAY_ID[leagueState.tier].name}`}
          >
            <LeagueMedalSvg tier={leagueState.tier} size={36} />
          </span>
        )}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="btn btn-circle btn-xs bg-black/45 hover:bg-black/65 !border-transparent !shadow-none text-white"
            aria-label="Menu akun"
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.ul
                initial={{ opacity: 0, scale: 0.92, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -6 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                style={{ transformOrigin: 'top right' }}
                className="menu menu-sm absolute right-0 top-full mt-1 w-44 bg-base-100 text-base-content border border-base-300 rounded-box shadow-xl p-1 z-30"
              >
                <li>
                  <button type="button" onClick={openEditModal}>
                    Edit Nama &amp; Foto
                  </button>
                </li>
                <li>
                  <button type="button" onClick={openStyleModal}>
                    Atur Tampilan
                  </button>
                </li>
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 280, damping: 26 }}
      className="max-w-4xl w-full mx-auto space-y-5"
    >

      {/* Live Identity Card */}
      {frameClasses.auraClass ? (
        <div className={frameClasses.auraClass}>{identityCard}</div>
      ) : (
        identityCard
      )}

      {/* Standalone Logout Button Directly Below Card */}
      <button
        type="button"
        onClick={onLogout}
        className="btn btn-soft btn-error !border-error/25 hover:!bg-error/18 btn-sm w-full gap-1.5"
      >
        <LogOut className="w-3.5 h-3.5" />
        Keluar Akun
      </button>

      {/* Atur Tampilan Modal (Banner, Frame) — Sticky Header & Footer */}
      <AnimatePresence>
        {styleOpen && !pendingBannerFile && (
          <motion.dialog
            key="modal-style"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="modal modal-open modal-bottom sm:modal-middle"
            open
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="modal-box bg-base-100 border border-base-300 max-w-lg max-h-[90dvh] flex flex-col p-0 overflow-hidden"
            >
              {/* Sticky Header */}
              <div className="shrink-0 flex items-center justify-between px-4 py-3 sm:px-5 sm:py-3.5 border-b border-base-300 bg-base-100">
                <h3 className="text-base font-bold m-0">Atur Tampilan Profil</h3>
                <button
                  type="button"
                  disabled={savingStyle}
                  onClick={closeStyleModalByUser}
                  className="btn btn-ghost btn-square btn-xs focus:outline-none focus-visible:outline-none focus:ring-0"
                  aria-label="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <form
                id="profile-style-form"
                onSubmit={handleSaveStyle}
                className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-5 space-y-4"
              >
              {/* Live Profile Card Preview */}
              <div className="space-y-2">
                <div data-tour="style-preview" className="space-y-2 rounded-box">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-base-content/70">Pratinjau Kartu Profil</span>
                  <span className="text-[10px] text-base-content/55">Otomatis tampil di peringkat</span>
                </div>

                <div className={draftFrameClasses.auraClass || ''}>
                  <div className={`card ${draftFrameClasses.surfaceClass} border ${draftFrameClasses.borderClass} overflow-hidden`}>
                    <ProfileBanner banner={draftBanner} className="aspect-[3/1]" />
                    <div className="px-4 pb-4 pt-0 space-y-2">
                      <div className="flex items-start justify-between">
                        <div className="relative shrink-0 -mt-8 z-10">
                          {draftFrameClasses.showCrown && (
                            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10">
                              <RankCrownBadge size={13} />
                            </span>
                          )}
                          <AvatarDisplay
                            avatar={avatarUrl}
                            name={fullName}
                            size={64}
                            ringClass={draftFrameClasses.ringClass}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-primary pt-2">Rasio 3:1</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate leading-tight m-0">{fullName}</p>
                        <p className="text-xs text-base-content/65 italic truncate m-0">
                          {draftMotto.trim() ? `“${draftMotto.trim()}”` : 'Pratinjau motto profilmu'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                </div>

                {/* Ranked List #4+ Row Preview */}
                <div data-tour="style-rank-preview" className="pt-1 space-y-1 rounded-box">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-medium text-base-content/60">Daftar Peringkat (#4+)</span>
                    {!draftBanner && (
                      <span className="text-[10px] text-base-content/45">Tanpa banner</span>
                    )}
                  </div>
                  <div className="relative overflow-hidden rounded-box bg-base-100 border border-base-300 px-3 py-2 flex items-center justify-between gap-2.5">
                    {draftBanner && (
                      <div
                        className="absolute inset-y-0 right-0 w-[44%] sm:w-[38%] pointer-events-none opacity-20 dark:opacity-25"
                        style={{
                          maskImage: 'linear-gradient(to left, black 35%, transparent 100%)',
                          WebkitMaskImage: 'linear-gradient(to left, black 35%, transparent 100%)',
                        }}
                        aria-hidden="true"
                      >
                        <ProfileBanner banner={draftBanner} className="w-full h-full" />
                      </div>
                    )}
                    <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <span className="w-4 text-center font-mono tabular-nums text-[11px] font-semibold text-base-content/55 shrink-0">
                        {leagueState && leagueState.rank >= 4 ? leagueState.rank : 4}
                      </span>
                      <AvatarDisplay avatar={avatarUrl} name={fullName} size={28} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-semibold truncate m-0">{fullName}</p>
                          <span className="text-[10px] font-semibold text-primary shrink-0">Kamu</span>
                        </div>
                        <p className="text-[10px] text-base-content/60 truncate m-0">
                          {formatLearningLevel(currentLevel)} · {leagueState?.sessionsCount ?? 0} sesi
                        </p>
                      </div>
                    </div>
                    <span className="relative z-10 font-mono tabular-nums text-xs font-bold shrink-0">
                      {(leagueState?.weeklyXp ?? 0).toLocaleString('id-ID')} XP
                    </span>
                  </div>
                </div>
              </div>

              {/* Banner Presets + Upload */}
              <div data-tour="style-banner" className="space-y-2 rounded-box">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold block">Banner Profil</span>
                    <span className="text-[10px] text-base-content/60 font-mono tabular-nums">
                      Ideal 720 × 240 px (3:1) · Fokus di tengah
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => bannerFileRef.current?.click()}
                    className="btn btn-outline border-base-300 btn-xs gap-1 shrink-0"
                  >
                    <Upload className="w-3 h-3" /> Upload Sendiri
                  </button>
                  <input
                    ref={bannerFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleBannerFile}
                    className="hidden"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBanner('')
                      tourMarkBannerPicked()
                    }}
                    className={`rounded-lg overflow-hidden border text-left cursor-pointer transition-all focus:outline-none focus-visible:outline-none focus:ring-0 ${
                      draftBanner === ''
                        ? 'border-base-content/60 shadow-sm bg-base-200/70'
                        : 'border-base-300 hover:border-base-content/30'
                    }`}
                  >
                    <ProfileBanner banner="" className="aspect-[3/1]" />
                    <p className="text-[10px] font-medium px-1.5 py-1 truncate m-0">Default</p>
                  </button>
                  {BANNER_PRESETS.map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      onClick={() => {
                        setDraftBanner(bp.id)
                        tourMarkBannerPicked()
                      }}
                      className={`rounded-lg overflow-hidden border text-left cursor-pointer transition-all focus:outline-none focus-visible:outline-none focus:ring-0 ${
                        draftBanner === bp.id
                          ? 'border-base-content/60 shadow-sm bg-base-200/70'
                          : 'border-base-300 hover:border-base-content/30'
                      }`}
                    >
                      <ProfileBanner banner={bp.id} className="aspect-[3/1]" />
                      <p className="text-[10px] font-medium px-1.5 py-1 truncate m-0">{bp.label}</p>
                    </button>
                  ))}
                </div>
                {isCustomBanner && (
                  <p className="text-[10px] text-success font-medium m-0">Banner kustom (3:1) aktif.</p>
                )}
              </div>

              {/* Card Frame Selector */}
              <div data-tour="style-frame" className="space-y-1.5 rounded-box">
                <span className="text-xs font-semibold block">Bingkai Kartu</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {CARD_FRAME_OPTIONS.map((opt) => {
                    const active = draftFrame === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setDraftFrame(opt.id)
                          tourMarkFramePicked()
                        }}
                        className={`rounded-lg border p-2 text-left cursor-pointer transition-colors focus:outline-none focus-visible:outline-none focus:ring-0 ${
                          active
                            ? 'border-base-content/60 bg-base-200'
                            : 'border-base-300 hover:bg-base-200/70'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-black/10"
                            style={{ background: opt.dot }}
                          />
                          <span className="text-[11px] font-semibold truncate">{opt.label}</span>
                        </div>
                        <p className="text-[9px] text-base-content/60 mt-0.5 mb-0 truncate">{opt.desc}</p>
                      </button>
                    )
                  })}
                </div>
              </div>

              </form>

              {/* Sticky Footer */}
              <div className="shrink-0 px-4 py-3 sm:px-5 border-t border-base-300 bg-base-100 grid grid-cols-2 sm:flex sm:justify-end gap-2 pb-safe sm:pb-3.5">
                <button
                  type="button"
                  disabled={savingStyle}
                  onClick={closeStyleModalByUser}
                  className="btn btn-outline border-base-300 btn-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  form="profile-style-form"
                  data-tour="style-save-btn"
                  disabled={savingStyle}
                  className="btn btn-primary btn-sm focus:outline-none focus-visible:outline-none focus:ring-0"
                >
                  {savingStyle ? 'Menyimpan...' : 'Simpan Tampilan'}
                </button>
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="modal-backdrop bg-black/50"
              onClick={closeStyleModalByUser}
            />
          </motion.dialog>
        )}
      </AnimatePresence>

      {/* Alternating Banner Crop Modal (3:1 -> 720x240 WebP) */}
      <ImageCropModal
        file={pendingBannerFile}
        title="Atur Banner Profil"
        cropShape="rect"
        aspect={3}
        outputSize={720}
        outputHeight={240}
        allowPassthrough={false}
        onCancel={() => setPendingBannerFile(null)}
        onConfirm={(res) => {
          setDraftBanner(res.dataUrl)
          tourMarkBannerPicked()
          setPendingBannerFile(null)
        }}
      />

      {/* Edit Profile Modal (alternates cleanly with Avatar Crop modal) */}
      <AnimatePresence>
        {editOpen && !pendingAvatarFile && (
          <motion.dialog
            key="modal-edit"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="modal modal-open modal-bottom sm:modal-middle"
            open
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="modal-box bg-base-100 border border-base-300 p-4 sm:p-5 space-y-4 max-w-md max-h-[90dvh] overflow-y-auto pb-safe sm:pb-5"
            >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold m-0">Edit Profil</h3>
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => setEditOpen(false)}
                className="btn btn-ghost btn-square btn-xs"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-3.5">
                <AvatarDisplay avatar={draftAvatar || avatarUrl} name={draftName || fullName} size={56} />
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => avatarFileRef.current?.click()}
                    className="btn btn-outline border-base-300 btn-xs gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" /> Upload Foto
                  </button>
                  <p className="text-[10px] text-base-content/60 m-0">Maks. 15 MB</p>
                  <input
                    ref={avatarFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFile}
                    className="hidden"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-base-content/70 m-0">Atau pilih avatar preset</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {AVATAR_PRESET_SEEDS.map((seed) => {
                    const presetUrl = `https://api.dicebear.com/7.x/fun-emoji/svg?seed=${encodeURIComponent(seed)}`
                    const active = draftAvatar === presetUrl
                    return (
                      <button
                        key={seed}
                        type="button"
                        onClick={() => setDraftAvatar(presetUrl)}
                        className={`rounded-xl p-1 flex flex-col items-center gap-0.5 cursor-pointer border transition-colors ${
                          active
                            ? 'border-primary bg-primary/10'
                            : 'border-transparent hover:bg-base-200'
                        }`}
                        title={seed}
                      >
                        <AvatarDisplay avatar={presetUrl} name={seed} size={34} />
                        <span className="text-[9px] truncate max-w-full">{seed}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <fieldset className="fieldset p-0">
                <legend className="fieldset-legend text-xs py-1">Nama Lengkap</legend>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Masukkan nama tampilan..."
                  className="input input-sm w-full"
                />
              </fieldset>

              <div className="pt-2 border-t border-base-300 grid grid-cols-2 sm:flex sm:justify-end gap-2">
                <button
                  type="button"
                  disabled={savingProfile}
                  onClick={() => setEditOpen(false)}
                  className="btn btn-outline border-base-300 btn-sm"
                >
                  Batal
                </button>
                <button type="submit" disabled={savingProfile} className="btn btn-primary btn-sm">
                  {savingProfile ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
            </motion.div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="modal-backdrop bg-black/50"
              onClick={() => {
                if (!savingProfile) setEditOpen(false)
              }}
            />
          </motion.dialog>
        )}
      </AnimatePresence>

      {/* Alternating Avatar Crop Modal (1:1 round -> 256x256 WebP) */}
      <ImageCropModal
        file={pendingAvatarFile}
        title="Atur Foto Profil"
        cropShape="round"
        aspect={1}
        outputSize={256}
        allowPassthrough={false}
        onCancel={() => setPendingAvatarFile(null)}
        onConfirm={(res) => {
          setDraftAvatar(res.dataUrl)
          setPendingAvatarFile(null)
        }}
      />

      {/* Unified Settings Modal */}
      <AnimatePresence>
        {prefOpen && (
          <motion.dialog
            key="modal-pref"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="modal modal-open modal-bottom sm:modal-middle"
            open
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="modal-box bg-base-100 border border-base-300 p-4 sm:p-5 space-y-4 max-w-md max-h-[90dvh] overflow-y-auto pb-safe sm:pb-5"
            >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold m-0">Pengaturan</h3>
              <button
                type="button"
                disabled={savingPref}
                onClick={() => setPrefOpen(false)}
                className="btn btn-ghost btn-square btn-xs"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePreferences} className="space-y-4">
              <fieldset className="fieldset p-0">
                <legend className="fieldset-legend text-xs py-1">Nama Guru / Sensei</legend>
                <input
                  type="text"
                  maxLength={80}
                  placeholder="Contoh: Tanaka Sensei / Bu Rina"
                  value={draftTeacher}
                  onChange={(e) => setDraftTeacher(e.target.value)}
                  className="input input-sm w-full"
                />
              </fieldset>

              <div className="space-y-1.5">
                <span className="text-xs font-medium block">Level Belajar</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { value: 'beginner', label: 'Pemula' },
                      { value: 'n5', label: 'JLPT N5' },
                      { value: 'n4', label: 'JLPT N4' },
                      { value: 'jft', label: 'JFT / Kerja' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDraftLevel(opt.value)}
                      className={`btn btn-sm text-xs ${
                        draftLevel === opt.value
                          ? 'btn-soft btn-primary !border-primary'
                          : 'btn-outline border-base-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium block">Modul Latihan Aktif</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_LEARNING_MODULES.map((m) => {
                    const isOn = draftModules.includes(m)
                    return (
                      <label
                        key={m}
                        className={`btn btn-sm justify-between text-xs px-2.5 cursor-pointer ${
                          isOn
                            ? 'btn-soft btn-primary !border-primary'
                            : 'btn-outline border-base-300 opacity-75'
                        }`}
                      >
                        <span>{formatModuleLabel(m)}</span>
                        <input
                          type="checkbox"
                          checked={isOn}
                          onChange={() => toggleDraftModule(m)}
                          className="toggle toggle-primary toggle-xs"
                        />
                      </label>
                    )
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-base-300 space-y-1">
                {role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrefOpen(false)
                      tourReplay(user.id, 'profile-style-btn')
                    }}
                    className="btn btn-ghost btn-sm text-primary hover:bg-primary/10 w-full justify-start gap-1.5 px-2"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Buka Ulang Panduan Profil
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPrefOpen(false)
                    onDeleteAccount()
                  }}
                  className="btn btn-ghost btn-sm text-error hover:bg-error/10 w-full justify-start gap-1.5 px-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Akun
                </button>
              </div>

              <div className="pt-2 border-t border-base-300 grid grid-cols-2 sm:flex sm:justify-end gap-2">
                <button
                  type="button"
                  disabled={savingPref}
                  onClick={() => setPrefOpen(false)}
                  className="btn btn-outline border-base-300 btn-sm"
                >
                  Batal
                </button>
                <button type="submit" disabled={savingPref} className="btn btn-primary btn-sm">
                  {savingPref ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
            </motion.div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="modal-backdrop bg-black/50"
              onClick={() => {
                if (!savingPref) setPrefOpen(false)
              }}
            />
          </motion.dialog>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
