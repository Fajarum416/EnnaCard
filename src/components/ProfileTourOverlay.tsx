import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Sparkles, X } from 'lucide-react'
import {
  INTERACTIVE_TOUR_STEPS,
  MODAL_TOUR_STEPS,
  PROFILE_TOUR_STEPS,
  useProfileTour,
  type ProfileTourStepId,
} from '../store/useProfileTour'

interface TourStepConfig {
  id: ProfileTourStepId
  title: string
  description: string
  selectors: string[]
  nextLabel?: string
  route: '/' | '/profile' | '/leaderboard'
}

const STEP_CONFIGS: Record<ProfileTourStepId, TourStepConfig> = {
  intro: {
    id: 'intro',
    title: 'Mode Panduan Terkunci',
    description:
      'Selama panduan ini aktif, tombol dan area di luar sorotan dikunci sementara agar langkah tidak terlewati. Kamu hanya dapat menekan Berikutnya, Sebelumnya, atau Lewati (serta memilih banner & bingkai saat diminta).',
    selectors: [],
    nextLabel: 'Mulai Panduan',
    route: '/',
  },
  'home-profile': {
    id: 'home-profile',
    title: 'Profil Saya',
    description:
      'Sekarang kamu bisa mempercantik profil dengan banner, bingkai kartu, dan motto singkat. Tekan "Buka Profil Saya" untuk menuju halaman profilmu.',
    selectors: ['[data-tour="nav-profile"]'],
    nextLabel: 'Buka Profil Saya',
    route: '/',
  },
  'profile-style-btn': {
    id: 'profile-style-btn',
    title: 'Atur Tampilan Profil',
    description:
      'Tombol "Atur Tampilan" membuka pengaturan banner, pratinjau peringkat, dan bingkai kartumu. Tekan tombol lanjut di bawah untuk membukanya.',
    selectors: ['[data-tour="profile-style-btn"]'],
    nextLabel: 'Buka Atur Tampilan',
    route: '/profile',
  },
  'modal-preview': {
    id: 'modal-preview',
    title: 'Pratinjau Kartu Profil',
    description:
      'Bagian ini memperlihatkan hasil tampilan profilmu secara real-time — banner, avatar, dan bingkai — sebelum disimpan.',
    selectors: ['[data-tour="style-preview"]'],
    route: '/profile',
  },
  'modal-rank-preview': {
    id: 'modal-rank-preview',
    title: 'Pratinjau Daftar Peringkat',
    description:
      'Di sini kamu bisa melihat bagaimana banner profilmu akan tampil secara halus di baris Papan Peringkat (#4 ke bawah).',
    selectors: ['[data-tour="style-rank-preview"]'],
    route: '/profile',
  },
  'modal-banner': {
    id: 'modal-banner',
    title: 'Pilih Banner Profil',
    description:
      'Silakan pilih salah satu preset banner (atau unggah gambarmu sendiri rasio 3:1) di area sorotan agar pratinjau berubah sebelum lanjut.',
    selectors: ['[data-tour="style-banner"]'],
    route: '/profile',
  },
  'modal-frame': {
    id: 'modal-frame',
    title: 'Pilih Bingkai Kartu',
    description:
      'Silakan pilih salah satu bingkai kartu & cincin avatar favoritmu di area sorotan. Mode Otomatis memberi aura khusus saat kamu masuk Top 3 Liga.',
    selectors: ['[data-tour="style-frame"]'],
    route: '/profile',
  },
  'modal-save': {
    id: 'modal-save',
    title: 'Simpan Tampilan',
    description:
      'Klik tombol "Simpan Tampilan" di area sorotan (atau tekan Simpan & Lanjut di bawah) agar banner & bingkai barumu tersimpan.',
    selectors: ['[data-tour="style-save-btn"]'],
    nextLabel: 'Simpan & Lanjut',
    route: '/profile',
  },
  'profile-bio': {
    id: 'profile-bio',
    title: 'Edit Bio / Motto Langsung',
    description:
      'Di sini kamu bisa menambahkan atau mengubah motto/bio singkatmu langsung di kartu profil — tanpa perlu membuka modal tambahan.',
    selectors: ['[data-tour="profile-bio"]'],
    route: '/profile',
  },
  'nav-leaderboard': {
    id: 'nav-leaderboard',
    title: 'Lihat di Papan Peringkat',
    description:
      'Banner dan bingkai yang sudah disimpan akan langsung tampil di Papan Peringkat. Yuk buka Papan Peringkat untuk melihat hasilnya!',
    selectors: ['[data-tour="nav-leaderboard"]'],
    nextLabel: 'Buka Papan Peringkat',
    route: '/profile',
  },
  'leaderboard-result': {
    id: 'leaderboard-result',
    title: 'Tampilanmu di Papan Peringkat',
    description:
      'Ini posisi kamu di Papan Peringkat! Jika berada di peringkat 1–3, banner tampil penuh di kartu podium bersama medali di bawah Total XP; di peringkat #4+, banner tampil rapi di baris namamu.',
    selectors: [
      '[data-tour="leaderboard-me-podium"]',
      '[data-tour="leaderboard-me-row"]',
      '[data-tour="leaderboard-me-summary"]',
      '[data-tour="leaderboard-list-area"]',
    ],
    nextLabel: 'Selesai',
    route: '/leaderboard',
  },
}

interface TargetRect {
  top: number
  left: number
  width: number
  height: number
}

function findVisibleTarget(selectors: string[]): HTMLElement | null {
  for (const sel of selectors) {
    const candidates = document.querySelectorAll<HTMLElement>(sel)
    for (const el of candidates) {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        return el
      }
    }
  }
  return null
}

export function ProfileTourOverlay() {
  const active = useProfileTour((s) => s.active)
  const stepIndex = useProfileTour((s) => s.stepIndex)
  const bannerPicked = useProfileTour((s) => s.bannerPicked)
  const framePicked = useProfileTour((s) => s.framePicked)
  const next = useProfileTour((s) => s.next)
  const prev = useProfileTour((s) => s.prev)
  const skip = useProfileTour((s) => s.skip)
  const finish = useProfileTour((s) => s.finish)

  const navigate = useNavigate()
  const location = useLocation()

  const stepId = PROFILE_TOUR_STEPS[stepIndex] ?? 'intro'
  const config = STEP_CONFIGS[stepId]
  const totalSteps = PROFILE_TOUR_STEPS.length
  const isLastStep = stepIndex >= totalSteps - 1
  const isIntroStep = stepId === 'intro'
  const isInteractive = INTERACTIVE_TOUR_STEPS.has(stepId)

  const [targetRect, setTargetRect] = useState<TargetRect | null>(null)
  const [pausedByCropModal, setPausedByCropModal] = useState(false)
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }))

  // Guard: keep user on expected route while Tour Lock is active
  useEffect(() => {
    if (!active) return
    if (location.pathname !== config.route) {
      navigate(config.route)
    }
  }, [active, config.route, location.pathname, navigate])

  // Keyboard Guard: prevent Escape / accidental Enter from bypassing Tour Lock while crop modal is closed
  useEffect(() => {
    if (!active || pausedByCropModal) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [active, pausedByCropModal])

  const measureTarget = useCallback(() => {
    if (!active) {
      setTargetRect(null)
      setPausedByCropModal(false)
      return
    }
    const cropOpen = Boolean(document.querySelector('[data-tour-pause="crop-modal"]'))
    setPausedByCropModal(cropOpen)
    if (cropOpen || isIntroStep || config.selectors.length === 0) {
      setTargetRect(null)
      return
    }
    const el = findVisibleTarget(config.selectors)
    if (!el) {
      setTargetRect(null)
      return
    }
    const r = el.getBoundingClientRect()
    const pad = 6
    const clampedTop = Math.max(4, r.top - pad)
    const clampedLeft = Math.max(4, r.left - pad)
    const clampedWidth = Math.min(window.innerWidth - clampedLeft - 4, r.width + pad * 2)
    const clampedHeight = Math.min(window.innerHeight - clampedTop - 4, r.height + pad * 2)
    setTargetRect({
      top: clampedTop,
      left: clampedLeft,
      width: Math.max(24, clampedWidth),
      height: Math.max(24, clampedHeight),
    })
  }, [active, isIntroStep, config.selectors])

  // Wait for modal/page entrance animation & async DOM ready before locking spotlight
  useLayoutEffect(() => {
    if (!active) {
      setTargetRect(null)
      setPausedByCropModal(false)
      return
    }

    const isModalStep = MODAL_TOUR_STEPS.has(stepId)
    let cancelled = false
    let scrolledOnce = false
    let rafId = 0
    let scrollTimerId = 0

    const syncPosition = (allowScroll: boolean) => {
      if (cancelled) return
      const cropOpen = Boolean(document.querySelector('[data-tour-pause="crop-modal"]'))
      if (!cropOpen && !isIntroStep && config.selectors.length > 0) {
        const el = findVisibleTarget(config.selectors)
        if (el && allowScroll && !scrolledOnce) {
          scrolledOnce = true
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
        }
      }
      measureTarget()
    }

    // Immediate measure (no premature scroll while modal enter animation is still transforming)
    rafId = window.requestAnimationFrame(() => syncPosition(!isModalStep))
    // For modal steps, trigger smooth auto-scroll once the modal entrance settles (~240ms)
    if (isModalStep) {
      scrollTimerId = window.setTimeout(() => syncPosition(true), 260)
    }

    const timers = [60, 140, 260, 380, 520, 720, 960, 1250, 1500].map((ms) =>
      window.setTimeout(() => syncPosition(!isModalStep || ms >= 260), ms),
    )

    const onViewportChange = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight })
      measureTarget()
    }

    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', measureTarget, true)

    const mo = new MutationObserver(() => {
      syncPosition(!isModalStep)
    })
    mo.observe(document.body, { childList: true, subtree: true })

    return () => {
      cancelled = true
      window.cancelAnimationFrame(rafId)
      if (scrollTimerId) window.clearTimeout(scrollTimerId)
      timers.forEach((t) => window.clearTimeout(t))
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', measureTarget, true)
      mo.disconnect()
    }
  }, [active, stepId, isIntroStep, location.pathname, config.selectors, measureTarget])

  const isNextLocked =
    (stepId === 'modal-banner' && !bannerPicked) ||
    (stepId === 'modal-frame' && !framePicked)

  const handleNext = () => {
    if (isNextLocked) return
    if (stepId === 'modal-save') {
      const form = document.getElementById('profile-style-form') as HTMLFormElement | null
      if (form) {
        form.requestSubmit()
        return
      }
    }
    if (isLastStep) {
      finish()
      return
    }
    const nextStepId = PROFILE_TOUR_STEPS[stepIndex + 1]
    const nextRoute = STEP_CONFIGS[nextStepId].route
    if (location.pathname !== nextRoute) {
      navigate(nextRoute)
    }
    next()
  }

  const handlePrev = () => {
    if (stepIndex <= 0) return
    const prevStepId = PROFILE_TOUR_STEPS[stepIndex - 1]
    const prevRoute = STEP_CONFIGS[prevStepId].route
    if (location.pathname !== prevRoute) {
      navigate(prevRoute)
    }
    prev()
  }

  // Stop stray clicks on blocked backdrop regions
  const swallowClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  // Compute safe popover coordinates (above or below spotlight, or centered for intro/fallback)
  const cardWidth = Math.min(352, viewport.w - 24)
  const estimatedCardHeight = isIntroStep ? 236 : isInteractive ? 226 : 196
  let cardTop = Math.max(16, (viewport.h - estimatedCardHeight) / 2)
  let cardLeft = Math.max(12, (viewport.w - cardWidth) / 2)

  if (targetRect && !isIntroStep) {
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height)
    const spaceAbove = targetRect.top
    if (spaceBelow >= estimatedCardHeight + 16) {
      cardTop = targetRect.top + targetRect.height + 12
    } else if (spaceAbove >= estimatedCardHeight + 16) {
      cardTop = Math.max(12, targetRect.top - estimatedCardHeight - 12)
    } else {
      cardTop = Math.max(12, viewport.h - estimatedCardHeight - 16)
    }
    const targetCenterX = targetRect.left + targetRect.width / 2
    cardLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, targetCenterX - cardWidth / 2))
  }

  const actionHint =
    stepId === 'modal-banner'
      ? bannerPicked
        ? { ok: true, text: 'Banner dipilih! Tekan Berikutnya.' }
        : { ok: false, text: 'Wajib pilih salah satu banner di atas.' }
      : stepId === 'modal-frame'
        ? framePicked
          ? { ok: true, text: 'Bingkai dipilih! Tekan Berikutnya.' }
          : { ok: false, text: 'Wajib pilih salah satu bingkai di atas.' }
        : null

  return (
    <AnimatePresence>
      {active && !pausedByCropModal && (
        <motion.div
          key="profile-tour-root"
          data-tour-root="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[1050] pointer-events-none"
          aria-live="polite"
        >
          {/* Backdrop pemblokir klik di luar tur */}
          {isInteractive && targetRect ? (
            <>
              {/* 4-panel spotlight cutout: hanya area target yang dapat diklik */}
              <div
                aria-hidden="true"
                onClick={swallowClick}
                className="fixed bg-black/55 pointer-events-auto"
                style={{ top: 0, left: 0, right: 0, height: Math.max(0, targetRect.top) }}
              />
              <div
                aria-hidden="true"
                onClick={swallowClick}
                className="fixed bg-black/55 pointer-events-auto"
                style={{
                  top: targetRect.top + targetRect.height,
                  left: 0,
                  right: 0,
                  bottom: 0,
                }}
              />
              <div
                aria-hidden="true"
                onClick={swallowClick}
                className="fixed bg-black/55 pointer-events-auto"
                style={{
                  top: targetRect.top,
                  left: 0,
                  width: Math.max(0, targetRect.left),
                  height: targetRect.height,
                }}
              />
              <div
                aria-hidden="true"
                onClick={swallowClick}
                className="fixed bg-black/55 pointer-events-auto"
                style={{
                  top: targetRect.top,
                  left: targetRect.left + targetRect.width,
                  right: 0,
                  height: targetRect.height,
                }}
              />
              {/* Clean spotlight cutout without blue border/ring */}
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={{
                  top: targetRect.top,
                  left: targetRect.left,
                  width: targetRect.width,
                  height: targetRect.height,
                }}
                transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                className="fixed rounded-box pointer-events-none"
                style={{
                  boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.18), 0 8px 28px rgba(0, 0, 0, 0.25)',
                }}
              />
            </>
          ) : (
            <>
              {/* Full blocker backdrop for intro & non-interactive explanation steps */}
              <div
                aria-hidden="true"
                onClick={swallowClick}
                className={`fixed inset-0 pointer-events-auto ${
                  targetRect ? 'bg-transparent' : 'bg-black/55'
                }`}
              />
              {targetRect && (
                <motion.div
                  aria-hidden="true"
                  initial={false}
                  animate={{
                    top: targetRect.top,
                    left: targetRect.left,
                    width: targetRect.width,
                    height: targetRect.height,
                  }}
                  transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                  className="fixed rounded-box pointer-events-none"
                  style={{
                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
                  }}
                />
              )}
            </>
          )}

          {/* Kartu Panduan / Konfirmasi Aturan Tur */}
          <motion.div
            key={stepId}
            role="dialog"
            aria-modal="true"
            aria-label={config.title}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{
              top: cardTop,
              left: cardLeft,
              width: cardWidth,
            }}
            className="fixed pointer-events-auto card bg-base-100 border border-base-300 shadow-2xl focus:outline-none"
          >
            <div className="card-body p-3.5 sm:p-4 gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isIntroStep ? (
                    <Lock className="w-4 h-4 text-primary shrink-0" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-primary shrink-0" />
                  )}
                  <span className="badge badge-soft badge-primary badge-xs font-mono tabular-nums font-semibold">
                    {isIntroStep ? 'Aturan Tur' : `${stepIndex} / ${totalSteps - 1}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={skip}
                  className="btn btn-ghost btn-xs btn-square -mr-1 -mt-1 focus:outline-none focus-visible:outline-none focus:ring-0"
                  aria-label="Lewati panduan"
                  title="Lewati panduan"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-sm sm:text-base font-bold text-base-content m-0 leading-snug">
                  {config.title}
                </h3>
                <p className="text-xs text-base-content/75 m-0 leading-relaxed">
                  {config.description}
                </p>
                {actionHint && (
                  <div
                    role="status"
                    className={`alert alert-soft py-1.5 px-2.5 text-[11px] font-medium flex items-center gap-1.5 ${
                      actionHint.ok ? 'alert-success' : 'alert-warning'
                    }`}
                  >
                    {actionHint.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{actionHint.text}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-base-300">
                <button
                  type="button"
                  onClick={skip}
                  className="btn btn-ghost btn-xs text-base-content/60 focus:outline-none focus-visible:outline-none focus:ring-0"
                >
                  Lewati
                </button>

                <div className="flex items-center gap-1.5">
                  {stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="btn btn-outline border-base-300 btn-xs gap-1 focus:outline-none focus-visible:outline-none focus:ring-0"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      Sebelumnya
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isNextLocked}
                    onClick={handleNext}
                    className="btn btn-primary btn-xs gap-1 focus:outline-none focus-visible:outline-none focus:ring-0"
                  >
                    <span>{config.nextLabel ?? 'Berikutnya'}</span>
                    {!isLastStep && <ArrowRight className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
