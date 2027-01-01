import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { fetchStickerRules, type StickerRule } from '../lib/stickers'

interface StickerStoreState {
  rules: StickerRule[]
  loaded: boolean
  init: () => Promise<void>
  refresh: () => Promise<void>
  setRules: (rules: StickerRule[]) => void
}

export const useStickerStore = create<StickerStoreState>()(
  persist(
    (set, get) => ({
      rules: [],
      loaded: false,

      init: async () => {
        await get().refresh()
      },

      refresh: async () => {
        try {
          const rules = await fetchStickerRules()
          set({ rules, loaded: true })
        } catch {
          set({ loaded: true })
        }
      },

      setRules: (rules: StickerRule[]) => {
        set({ rules, loaded: true })
      },
    }),
    {
      name: 'enna_stickers_v1',
      partialize: (state) => ({ rules: state.rules }),
    },
  ),
)
