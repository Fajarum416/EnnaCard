import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearProfileTourSeen,
  getProfileTourStorageKey,
  INTERACTIVE_TOUR_STEPS,
  isProfileTourSeen,
  MODAL_TOUR_STEPS,
  PROFILE_TOUR_STEPS,
  useProfileTour,
} from './useProfileTour'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key)
    },
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('useProfileTour store', () => {
  beforeEach(() => {
    const storage = createMemoryStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true,
    })
    useProfileTour.setState({
      active: false,
      stepIndex: 0,
      userId: null,
      bannerPicked: false,
      framePicked: false,
      styleSaved: false,
    })
  })

  it('starts at intro confirmation once per account and does not re-trigger after skip', () => {
    const uid = 'student-1'
    expect(isProfileTourSeen(uid)).toBe(false)

    expect(useProfileTour.getState().startIfUnseen(uid)).toBe(true)
    expect(useProfileTour.getState().active).toBe(true)
    expect(PROFILE_TOUR_STEPS[useProfileTour.getState().stepIndex]).toBe('intro')

    // Skipping marks seen in versioned localStorage key
    useProfileTour.getState().skip()
    expect(useProfileTour.getState().active).toBe(false)
    expect(isProfileTourSeen(uid)).toBe(true)
    expect(window.localStorage.getItem(getProfileTourStorageKey(uid))).toBe('1')

    // Subsequent login does not auto-trigger
    expect(useProfileTour.getState().startIfUnseen(uid)).toBe(false)
    expect(useProfileTour.getState().active).toBe(false)

    // Different account still gets the tour
    expect(useProfileTour.getState().startIfUnseen('student-2')).toBe(true)
  })

  it('walks through all 11 steps in order including modal-save and marks seen on final next()', () => {
    const uid = 'student-3'
    useProfileTour.getState().startIfUnseen(uid)

    expect(PROFILE_TOUR_STEPS).toHaveLength(11)
    expect(MODAL_TOUR_STEPS.has('modal-save')).toBe(true)
    expect(INTERACTIVE_TOUR_STEPS.has('home-profile')).toBe(true)
    expect(INTERACTIVE_TOUR_STEPS.has('profile-style-btn')).toBe(true)
    expect(INTERACTIVE_TOUR_STEPS.has('modal-banner')).toBe(true)
    expect(INTERACTIVE_TOUR_STEPS.has('modal-frame')).toBe(true)
    expect(INTERACTIVE_TOUR_STEPS.has('modal-save')).toBe(true)
    expect(INTERACTIVE_TOUR_STEPS.has('nav-leaderboard')).toBe(true)

    for (let i = 0; i < PROFILE_TOUR_STEPS.length - 1; i++) {
      expect(PROFILE_TOUR_STEPS[useProfileTour.getState().stepIndex]).toBe(PROFILE_TOUR_STEPS[i])
      useProfileTour.getState().next()
      expect(useProfileTour.getState().active).toBe(true)
    }

    expect(PROFILE_TOUR_STEPS[useProfileTour.getState().stepIndex]).toBe('leaderboard-result')
    useProfileTour.getState().next()
    expect(useProfileTour.getState().active).toBe(false)
    expect(isProfileTourSeen(uid)).toBe(true)
  })

  it('tracks mandatory bannerPicked, framePicked, and styleSaved flags and resets them on replay/skip', () => {
    const uid = 'student-4'
    useProfileTour.getState().startIfUnseen(uid)

    expect(useProfileTour.getState().bannerPicked).toBe(false)
    expect(useProfileTour.getState().framePicked).toBe(false)
    expect(useProfileTour.getState().styleSaved).toBe(false)

    useProfileTour.getState().markBannerPicked()
    useProfileTour.getState().markFramePicked()
    useProfileTour.getState().markStyleSaved()

    expect(useProfileTour.getState().bannerPicked).toBe(true)
    expect(useProfileTour.getState().framePicked).toBe(true)
    expect(useProfileTour.getState().styleSaved).toBe(true)

    useProfileTour.getState().replay(uid, 'profile-style-btn')
    expect(useProfileTour.getState().active).toBe(true)
    expect(PROFILE_TOUR_STEPS[useProfileTour.getState().stepIndex]).toBe('profile-style-btn')
    expect(useProfileTour.getState().bannerPicked).toBe(false)
    expect(useProfileTour.getState().framePicked).toBe(false)
    expect(useProfileTour.getState().styleSaved).toBe(false)

    useProfileTour.getState().finish()
    expect(isProfileTourSeen(uid)).toBe(true)
    clearProfileTourSeen(uid)
    expect(isProfileTourSeen(uid)).toBe(false)
  })
})
