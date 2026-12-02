import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { COL_IDS, YOON_IDS, type Script } from '../data/kana'
import type { Mode, Selection } from '../lib/deck'
import type { SelectionState } from '../lib/settings'
import { reviewCardFSRS } from '../lib/fsrs'
import { shouldUpdateSRS, type CardStat, type ReviewRating } from '../lib/srs'

export type Stat = CardStat

interface Actions {
  setScript: (s: Script) => void
  setMode: (m: Mode) => void
  setComp: (c: boolean) => void
  toggleCol: (script: Script, id: string) => void
  toggleYoon: (script: Script, id: string) => void
  selectAll: (script: Script) => void
  clearAll: (script: Script) => void
  useDefault: (script: Script) => void
  record: (id: string, correct: boolean, rating?: ReviewRating) => void
  /** Mengganti seluruh stats dengan data dari server. */
  setStats: (stats: Record<string, Stat>) => void
  /** Menerapkan pilihan dari server. */
  applySelection: (s: SelectionState) => void
  /** Mereset seluruh toggle ke kondisi nonaktif saat pengguna logout. */
  resetOnLogout: () => void
}

export type AppState = Selection & { srsMode: boolean; stats: Record<string, Stat> } & Actions

const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id]

/** Kunci 'kana-v2' dan bentuk state sama dengan prototipe, jadi data lama tetap terbaca. */
export const useSelection = create<AppState>()(
  persist(
    (set, get) => {
      const yoonActive = () => get().comp && get().mode === 'char'
      const patch = (script: Script, yoon: string[], gojuon: string[]) =>
        yoonActive()
          ? set((s) => ({ selY: { ...s.selY, [script]: yoon } }))
          : set((s) => ({ sel: { ...s.sel, [script]: gojuon } }))
      return {
        script: 'hiragana',
        mode: 'char',
        comp: false,
        srsMode: true,
        sel: { hiragana: ['a'], katakana: ['a'] },
        selY: { hiragana: ['ki'], katakana: ['ki'] },
        stats: {},
        setScript: (script) => set({ script }),
        setMode: (mode) => set({ mode }),
        setComp: (comp) => set({ comp }),
        toggleCol: (script, id) => set((s) => ({ sel: { ...s.sel, [script]: toggle(s.sel[script], id) } })),
        toggleYoon: (script, id) => set((s) => ({ selY: { ...s.selY, [script]: toggle(s.selY[script], id) } })),
        selectAll: (script) => patch(script, [...YOON_IDS], [...COL_IDS]),
        clearAll: (script) => patch(script, [], []),
        useDefault: (script) =>
          set((s) => ({
            sel: { ...s.sel, [script]: s.sel[script].length > 0 ? s.sel[script] : ['a'] },
            selY: { ...s.selY, [script]: s.selY[script].length > 0 ? s.selY[script] : ['ki'] },
          })),
        setStats: (stats) => set({ stats }),
        applySelection: (s) => set({ ...s }),
        resetOnLogout: () =>
          set({
            script: 'hiragana',
            mode: 'char',
            comp: false,
            srsMode: true,
            sel: { hiragana: ['a'], katakana: ['a'] },
            selY: { hiragana: ['ki'], katakana: ['ki'] },
            stats: {},
          }),
        record: (id, correct, rating) =>
          set((s) => {
            const cur = s.stats[id]
            const now = Date.now()
            const canUpdateSRS = shouldUpdateSRS(cur, correct, now)
            const resolvedRating: ReviewRating = rating ?? (correct ? 'good' : 'again')
            const srsResult = canUpdateSRS ? reviewCardFSRS(cur, resolvedRating, now) : null
            const next: Stat = {
              ok: (cur?.ok ?? 0) + (correct ? 1 : 0),
              no: (cur?.no ?? 0) + (correct ? 0 : 1),
              box: srsResult ? srsResult.box : cur?.box ?? 1,
              lastReviewedAt: srsResult ? now : cur?.lastReviewedAt,
              fsrs: srsResult ? srsResult.fsrs : cur?.fsrs,
            }
            return { stats: { ...s.stats, [id]: next } }
          }),
      }
    },
    {
      name: 'kana-v2',
      partialize: (s) => ({
        script: s.script,
        mode: s.mode,
        comp: s.comp,
        srsMode: s.srsMode,
        sel: s.sel,
        selY: s.selY,
        stats: s.stats,
      }),
    },
  ),
)
