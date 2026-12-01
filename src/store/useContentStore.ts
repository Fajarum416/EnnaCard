import { create } from 'zustand'
import {
  fetchRemoteContent,
  getBuiltInKanjiChapters,
  getBuiltInVocabChapters,
  loadCachedContent,
  type ManagedKanjiChapter,
  type ManagedVocabChapter,
} from '../lib/content'
import type { KanjiItem, KanjiLevel } from '../data/kanji/types'
import type { VocabWord } from '../data/vocab/types'
import { isRemoteUrl, pruneOrphanMedia } from '../lib/mediaCache'

interface ContentState {
  /** Daftar bab Kosakata yang sudah dipublikasikan (khusus halaman siswa, dasbor, & pengingat FSRS). */
  vocabChapters: ManagedVocabChapter[]
  /** Daftar bab Kanji yang sudah dipublikasikan (khusus halaman siswa, dasbor, & pengingat FSRS). */
  kanjiChapters: ManagedKanjiChapter[]
  /** Daftar bab Kosakata lengkap termasuk draft (khusus CMS AdminVocab). */
  adminVocabChapters: ManagedVocabChapter[]
  /** Daftar bab Kanji lengkap termasuk draft (khusus CMS AdminKanji). */
  adminKanjiChapters: ManagedKanjiChapter[]
  loaded: boolean
  init: () => Promise<void>
  refresh: (includeDrafts?: boolean) => Promise<void>
  getVocabByLevel: (level: 'n5' | 'n4') => ManagedVocabChapter[]
  getVocabChapter: (level: 'n5' | 'n4', chapter: number) => ManagedVocabChapter | undefined
  getAllVocabWords: () => VocabWord[]
  getKanjiByLevel: (level: KanjiLevel) => ManagedKanjiChapter[]
  getKanjiChapter: (level: KanjiLevel, chapter: number) => ManagedKanjiChapter | undefined
  getAllKanjiItems: () => KanjiItem[]
}

const initialVocab = getBuiltInVocabChapters()
const initialKanji = getBuiltInKanjiChapters()

export const useContentStore = create<ContentState>((set, get) => ({
  vocabChapters: initialVocab,
  kanjiChapters: initialKanji,
  adminVocabChapters: initialVocab,
  adminKanjiChapters: initialKanji,
  loaded: false,

  init: async () => {
    // 1. Muat cache Dexie terlebih dahulu agar instan (offline-ready, hanya bab published)
    const cached = await loadCachedContent()
    if (cached.vocab || cached.kanji) {
      set((s) => {
        const pubVocab = cached.vocab ? cached.vocab.filter((c) => c.published !== false) : s.vocabChapters
        const pubKanji = cached.kanji ? cached.kanji.filter((c) => c.published !== false) : s.kanjiChapters
        return {
          vocabChapters: pubVocab,
          kanjiChapters: pubKanji,
          adminVocabChapters: pubVocab,
          adminKanjiChapters: pubKanji,
        }
      })
    }
    // 2. Sync dari Supabase jika online
    await get().refresh(false)
  },

  refresh: async (includeDrafts = false) => {
    try {
      const remote = await fetchRemoteContent(includeDrafts)
      set((s) => {
        const nextPubVocab = remote.vocab
          ? remote.vocab.filter((c) => c.published !== false)
          : s.vocabChapters
        const nextPubKanji = remote.kanji
          ? remote.kanji.filter((c) => c.published !== false)
          : s.kanjiChapters

        return {
          vocabChapters: nextPubVocab,
          kanjiChapters: nextPubKanji,
          adminVocabChapters: remote.vocab
            ? includeDrafts
              ? remote.vocab
              : nextPubVocab
            : s.adminVocabChapters,
          adminKanjiChapters: remote.kanji
            ? includeDrafts
              ? remote.kanji
              : nextPubKanji
            : s.adminKanjiChapters,
          loaded: true,
        }
      })
      if (remote.kanji && !includeDrafts) {
        const activeImageUrls = new Set(
          remote.kanji
            .filter((ch) => ch.published !== false)
            .flatMap((ch) => ch.items)
            .map((item) => item.image)
            .filter(isRemoteUrl)
        )
        void pruneOrphanMedia(activeImageUrls)
      }
    } catch {
      set({ loaded: true })
    }
  },

  getVocabByLevel: (level) => get().vocabChapters.filter((c) => c.level === level),

  getVocabChapter: (level, chapter) =>
    get().vocabChapters.find((c) => c.level === level && c.chapter === chapter),

  getAllVocabWords: () => get().vocabChapters.flatMap((c) => c.words),

  getKanjiByLevel: (level) => get().kanjiChapters.filter((c) => c.level === level),

  getKanjiChapter: (level, chapter) =>
    get().kanjiChapters.find((c) => c.level === level && c.chapter === chapter),

  getAllKanjiItems: () => get().kanjiChapters.flatMap((c) => c.items),
}))
