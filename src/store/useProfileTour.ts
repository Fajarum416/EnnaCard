import { create } from 'zustand'

export const PROFILE_TOUR_VERSION = 'v1'

export type ProfileTourStepId =
  | 'intro'
  | 'home-profile'
  | 'profile-style-btn'
  | 'modal-preview'
  | 'modal-rank-preview'
  | 'modal-banner'
  | 'modal-frame'
  | 'modal-save'
  | 'profile-bio'
  | 'nav-leaderboard'
  | 'leaderboard-result'

export const PROFILE_TOUR_STEPS: readonly ProfileTourStepId[] = [
  'intro',
  'home-profile',
  'profile-style-btn',
  'modal-preview',
  'modal-rank-preview',
  'modal-banner',
  'modal-frame',
  'modal-save',
  'profile-bio',
  'nav-leaderboard',
  'leaderboard-result',
] as const

export const MODAL_TOUR_STEPS: ReadonlySet<ProfileTourStepId> = new Set([
  'modal-preview',
  'modal-rank-preview',
  'modal-banner',
  'modal-frame',
  'modal-save',
])

export const INTERACTIVE_TOUR_STEPS: ReadonlySet<ProfileTourStepId> = new Set([
  'home-profile',
  'profile-style-btn',
  'modal-banner',
  'modal-frame',
  'modal-save',
  'nav-leaderboard',
])

export function getProfileTourStorageKey(userId: string): string {
  return `ennacard_profile_tour_${PROFILE_TOUR_VERSION}_seen_${userId}`
}

export function isProfileTourSeen(userId: string | null | undefined): boolean {
  if (!userId) return true
  try {
    return window.localStorage.getItem(getProfileTourStorageKey(userId)) === '1'
  } catch {
    return false
  }
}

export function markProfileTourSeen(userId: string | null | undefined): void {
  if (!userId) return
  try {
    window.localStorage.setItem(getProfileTourStorageKey(userId), '1')
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export function clearProfileTourSeen(userId: string | null | undefined): void {
  if (!userId) return
  try {
    window.localStorage.removeItem(getProfileTourStorageKey(userId))
  } catch {
    // Ignore storage errors
  }
}

interface ProfileTourState {
  active: boolean
  stepIndex: number
  userId: string | null
  bannerPicked: boolean
  framePicked: boolean
  styleSaved: boolean
  startIfUnseen: (userId: string) => boolean
  replay: (userId: string, startStep?: ProfileTourStepId) => void
  next: () => void
  prev: () => void
  goToStep: (step: ProfileTourStepId) => void
  markBannerPicked: () => void
  markFramePicked: () => void
  markStyleSaved: () => void
  finish: () => void
  skip: () => void
}

export const useProfileTour = create<ProfileTourState>((set, get) => ({
  active: false,
  stepIndex: 0,
  userId: null,
  bannerPicked: false,
  framePicked: false,
  styleSaved: false,

  startIfUnseen: (userId) => {
    if (!userId || get().active || isProfileTourSeen(userId)) return false
    set({
      active: true,
      stepIndex: 0,
      userId,
      bannerPicked: false,
      framePicked: false,
      styleSaved: false,
    })
    return true
  },

  replay: (userId, startStep = 'intro') => {
    clearProfileTourSeen(userId)
    const idx = Math.max(0, PROFILE_TOUR_STEPS.indexOf(startStep))
    set({
      active: true,
      stepIndex: idx,
      userId,
      bannerPicked: false,
      framePicked: false,
      styleSaved: false,
    })
  },

  next: () => {
    const { stepIndex, userId } = get()
    if (stepIndex + 1 >= PROFILE_TOUR_STEPS.length) {
      markProfileTourSeen(userId)
      set({
        active: false,
        stepIndex: 0,
        bannerPicked: false,
        framePicked: false,
        styleSaved: false,
      })
      return
    }
    set({ stepIndex: stepIndex + 1 })
  },

  prev: () => {
    const { stepIndex } = get()
    if (stepIndex <= 0) return
    set({ stepIndex: stepIndex - 1 })
  },

  goToStep: (step) => {
    const idx = PROFILE_TOUR_STEPS.indexOf(step)
    if (idx < 0) return
    set({ stepIndex: idx })
  },

  markBannerPicked: () => set({ bannerPicked: true }),
  markFramePicked: () => set({ framePicked: true }),
  markStyleSaved: () => set({ styleSaved: true }),

  finish: () => {
    const { userId } = get()
    markProfileTourSeen(userId)
    set({
      active: false,
      stepIndex: 0,
      bannerPicked: false,
      framePicked: false,
      styleSaved: false,
    })
  },

  skip: () => {
    const { userId } = get()
    markProfileTourSeen(userId)
    set({
      active: false,
      stepIndex: 0,
      bannerPicked: false,
      framePicked: false,
      styleSaved: false,
    })
  },
}))
