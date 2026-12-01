import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { reviewCardFSRS } from '../lib/fsrs'
import { shouldUpdateSRS, type CardStat, type ReviewRating } from '../lib/srs'
import type { KanjiItem } from '../data/kanji/types'

export interface KanjiProgressStore {
  stats: Record<string, CardStat> // key: kanjiId
  recordAnswer: (kanjiId: string, isCorrect: boolean, rating?: ReviewRating) => void
  getKanjiStat: (kanjiId: string) => CardStat | undefined
  getChapterStats: (items: KanjiItem[]) => {
    total: number
    learned: number
    mastered: number
    okCount: number
    noCount: number
    accuracy: number
  }
  resetChapterStats: (items: KanjiItem[]) => void
  resetOnLogout: () => void
  setStats: (stats: Record<string, CardStat>) => void
  mergeStats: (incoming: Record<string, CardStat>) => void
}

export const useKanjiStore = create<KanjiProgressStore>()(
  persist(
    (set, get) => ({
      stats: {},

      recordAnswer: (kanjiId: string, isCorrect: boolean, rating?: ReviewRating) => {
        set((state) => {
          const prev = state.stats[kanjiId]
          const now = Date.now()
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
              [kanjiId]: updated,
            },
          }
        })
      },

      getKanjiStat: (kanjiId: string) => {
        return get().stats[kanjiId]
      },

      getChapterStats: (items: KanjiItem[]) => {
        const stats = get().stats
        let okCount = 0
        let noCount = 0
        let learned = 0
        let mastered = 0

        for (const item of items) {
          const s = stats[item.id]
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
          total: items.length,
          learned,
          mastered,
          okCount,
          noCount,
          accuracy,
        }
      },

      resetChapterStats: (items: KanjiItem[]) => {
        set((state) => {
          const newStats = { ...state.stats }
          for (const item of items) {
            delete newStats[item.id]
          }
          return { stats: newStats }
        })
      },

      resetOnLogout: () => {
        set({ stats: {} })
      },

      setStats: (stats: Record<string, CardStat>) => {
        set({ stats })
      },

      mergeStats: (incoming: Record<string, CardStat>) => {
        set((state) => {
          const updated = { ...state.stats }
          for (const [id, stat] of Object.entries(incoming)) {
            const existing = updated[id]
            if (!existing) {
              updated[id] = stat
            } else {
              const existingFsrs = existing.fsrs
              const incomingFsrs = stat.fsrs
              const chosenFsrs =
                existingFsrs && incomingFsrs
                  ? (incomingFsrs.lastReview ?? 0) >= (existingFsrs.lastReview ?? 0)
                    ? incomingFsrs
                    : existingFsrs
                  : incomingFsrs ?? existingFsrs
              updated[id] = {
                ok: Math.max(existing.ok, stat.ok),
                no: Math.max(existing.no, stat.no),
                box: Math.max(existing.box ?? 1, stat.box ?? 1),
                lastReviewedAt: Math.max(existing.lastReviewedAt ?? 0, stat.lastReviewedAt ?? 0) || undefined,
                fsrs: chosenFsrs,
              }
            }
          }
          return { stats: updated }
        })
      },
    }),
    {
      name: 'kanji_progress_storage_v1',
    }
  )
)
