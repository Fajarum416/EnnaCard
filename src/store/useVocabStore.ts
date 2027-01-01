import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { reviewCardFSRS } from '../lib/fsrs'
import { shouldUpdateSRS, type CardStat, type ReviewRating } from '../lib/srs'
import type { VocabWord } from '../data/vocab/types'

export interface VocabProgressStore {
  stats: Record<string, CardStat> // key: wordId
  showRomajiFront: boolean
  toggleShowRomajiFront: () => void
  recordAnswer: (wordId: string, isCorrect: boolean, rating?: ReviewRating, now?: number) => void
  getWordStat: (wordId: string) => CardStat | undefined
  getChapterStats: (words: VocabWord[]) => {
    total: number
    learned: number
    mastered: number
    okCount: number
    noCount: number
    accuracy: number
  }
  resetOnLogout: () => void
  setStats: (stats: Record<string, CardStat>) => void
}

export const useVocabStore = create<VocabProgressStore>()(
  persist(
    (set, get) => ({
      stats: {},
      showRomajiFront: false,

      toggleShowRomajiFront: () => {
        set((state) => ({ showRomajiFront: !state.showRomajiFront }))
      },

      recordAnswer: (wordId: string, isCorrect: boolean, rating?: ReviewRating, now: number = Date.now()) => {
        set((state) => {
          const prev = state.stats[wordId]
          // Perbarui jadwal FSRS jika salah, sedang Learning/Relearning, atau sudah jatuh tempo (cegah spam over-review)
          const canUpdateSRS = shouldUpdateSRS(prev, isCorrect, now)
          const resolvedRating: ReviewRating = rating ?? (isCorrect ? 'good' : 'again')
          const srsResult = canUpdateSRS ? reviewCardFSRS(prev, resolvedRating, now) : null

          const updated: CardStat = {
            ok: (prev?.ok ?? 0) + (isCorrect ? 1 : 0),
            no: (prev?.no ?? 0) + (isCorrect ? 0 : 1),
            box: srsResult ? srsResult.box : prev?.box ?? 1,
            lastReviewedAt: srsResult ? now : prev?.lastReviewedAt,
            fsrs: srsResult ? srsResult.fsrs : prev?.fsrs,
          }

          return {
            stats: {
              ...state.stats,
              [wordId]: updated,
            },
          }
        })
      },

      getWordStat: (wordId: string) => {
        return get().stats[wordId]
      },

      getChapterStats: (words: VocabWord[]) => {
        const stats = get().stats
        let okCount = 0
        let noCount = 0
        let learned = 0
        let mastered = 0

        for (const w of words) {
          const s = stats[w.id]
          if (s) {
            okCount += s.ok
            noCount += s.no
            if (s.ok > 0) learned++
            if ((s.box ?? 1) >= 4) mastered++
          }
        }

        const totalAnswered = okCount + noCount
        const accuracy = totalAnswered > 0 ? Math.round((okCount / totalAnswered) * 100) : 0

        return {
          total: words.length,
          learned,
          mastered,
          okCount,
          noCount,
          accuracy,
        }
      },

      resetOnLogout: () => {
        set({ stats: {} })
      },

      setStats: (stats: Record<string, CardStat>) => {
        set({ stats })
      },
    }),
    {
      name: 'vocab_progress_storage_v1',
    }
  )
)
