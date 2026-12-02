import { describe, expect, it } from 'vitest'
import type { ManagedKanjiChapter, ManagedVocabChapter } from './content'
import { computePortalData, getIndonesianGreeting } from './portalStats'
import { TOTAL_CARDS } from './mastery'

const VOCAB_CHAPTERS: ManagedVocabChapter[] = [
  {
    id: 'n5-1',
    level: 'n5',
    chapter: 1,
    title: 'Salam & Perkenalan',
    description: 'Kosakata dasar sehari-hari',
    published: true,
    words: [
      { id: 'v1', kana: 'おはよう', kanji: 'お早う', romaji: 'ohayou', meaning: 'Selamat pagi' },
      { id: 'v2', kana: 'ありがとう', romaji: 'arigatou', meaning: 'Terima kasih' },
    ],
  },
  {
    id: 'n5-2',
    level: 'n5',
    chapter: 2,
    title: 'Angka & Waktu',
    description: 'Kosakata angka dasar',
    published: true,
    words: [
      { id: 'v3', kana: 'いち', romaji: 'ichi', meaning: 'Satu' },
    ],
  },
  {
    id: 'n4-draft',
    level: 'n4',
    chapter: 2,
    title: 'Bab Draft',
    description: 'Tidak boleh dihitung',
    published: false,
    words: [{ id: 'vd1', kana: 'テスト', romaji: 'tesuto', meaning: 'Tes' }],
  },
]

const KANJI_CHAPTERS: ManagedKanjiChapter[] = [
  {
    id: 'kanji-n5-1',
    level: 'n5',
    chapter: 1,
    title: 'Angka Dasar',
    description: 'Kanji angka 1-10',
    published: true,
    items: [
      { id: 'k1', kanji: '一', onyomi: 'イチ', kunyomi: 'ひと.つ', meaning: 'Satu', examples: [] },
      { id: 'k2', kanji: '二', onyomi: 'ニ', kunyomi: 'ふた.つ', meaning: 'Dua', examples: [] },
    ],
  },
]

describe('getIndonesianGreeting', () => {
  it('mengembalikan sapaan sesuai jam lokal', () => {
    expect(getIndonesianGreeting(new Date(2026, 0, 1, 7, 0))).toBe('Selamat pagi')
    expect(getIndonesianGreeting(new Date(2026, 0, 1, 13, 0))).toBe('Selamat siang')
    expect(getIndonesianGreeting(new Date(2026, 0, 1, 16, 30))).toBe('Selamat sore')
    expect(getIndonesianGreeting(new Date(2026, 0, 1, 21, 0))).toBe('Selamat malam')
  })
})

describe('computePortalData', () => {
  it('mengembalikan status kosong untuk pengguna baru tanpa progres', () => {
    const res = computePortalData({
      kanaStats: {},
      vocabStats: {},
      kanjiStats: {},
      vocabChapters: VOCAB_CHAPTERS,
      kanjiChapters: KANJI_CHAPTERS,
      now: 1_000_000,
    })

    expect(res.totals.totalLearned).toBe(0)
    expect(res.totals.totalMastered).toBe(0)
    expect(res.totals.totalItems).toBe(TOTAL_CARDS * 2 + 3 + 2)
    expect(res.lastActivity).toBeNull()
    expect(res.nextStep).toBeNull()
    expect(res.weakItems).toEqual([])
    expect(res.dueSummary.totalDue).toBe(0)
    expect(res.modules.vocab.total).toBe(3) // draft tidak ikut dihitung
    expect(res.modules.vocab.chaptersCount).toBe(2)
    expect(res.modules.vocab.levelChapters.n5).toBe(2)
    expect(res.modules.kanji.chaptersCount).toBe(1)
    expect(res.modules.kanji.levelChapters.n5).toBe(1)
  })

  it('menghitung agregasi modul, lastActivity terbaru, nextStep continue, due, dan weakItems', () => {
    const now = 5_000_000
    const res = computePortalData({
      kanaStats: {
        'hiragana:あ': {
          ok: 8,
          no: 1,
          box: 4,
          lastReviewedAt: now - 10_000,
          fsrs: { due: now + 60_000, stability: 5, stabilityFast: 5, difficulty: 4, state: 2, reps: 4, lapses: 0, learningSteps: 0, scheduledDays: 1, lastReview: now - 10_000 },
        },
        'katakana:キャ': {
          ok: 1,
          no: 4,
          box: 1,
          lastReviewedAt: now - 5_000,
          fsrs: { due: now - 1_000, stability: 1, stabilityFast: 1, difficulty: 7, state: 3, reps: 3, lapses: 2, learningSteps: 0, scheduledDays: 0, lastReview: now - 5_000 },
        },
      },
      vocabStats: {
        v1: {
          ok: 6,
          no: 0,
          box: 4,
          lastReviewedAt: now - 2_000,
          fsrs: { due: now - 500, stability: 4, stabilityFast: 4, difficulty: 4, state: 2, reps: 4, lapses: 0, learningSteps: 0, scheduledDays: 1, lastReview: now - 2_000 },
        },
        v2: {
          ok: 1,
          no: 2,
          box: 1,
          lastReviewedAt: now - 20_000,
          fsrs: { due: now + 10_000, stability: 1, stabilityFast: 1, difficulty: 6, state: 1, reps: 2, lapses: 1, learningSteps: 0, scheduledDays: 0, lastReview: now - 20_000 },
        },
      },
      kanjiStats: {
        k1: {
          ok: 2,
          no: 3,
          box: 2,
          lastReviewedAt: now - 1_000,
          fsrs: { due: now - 200, stability: 1.5, stabilityFast: 1.5, difficulty: 6, state: 2, reps: 3, lapses: 1, learningSteps: 0, scheduledDays: 1, lastReview: now - 1_000 },
        },
      },
      vocabChapters: VOCAB_CHAPTERS,
      kanjiChapters: KANJI_CHAPTERS,
      now,
    })

    expect(res.modules.hiragana.mastered).toBe(1)
    expect(res.modules.katakana.due).toBe(1)
    expect(res.modules.vocab.learned).toBe(2)
    expect(res.modules.vocab.mastered).toBe(1)
    expect(res.modules.vocab.due).toBe(1)
    expect(res.modules.kanji.learned).toBe(1)
    expect(res.modules.kanji.due).toBe(1)
    expect(res.dueSummary.totalDue).toBe(3)

    // Aktivitas terbaru adalah Kanji Bab 1 yang masih punya 1 item belum dicoba (k2)
    expect(res.lastActivity?.kind).toBe('kanji')
    expect(res.nextStep?.reason).toBe('continue')
    expect(res.nextStep?.to).toBe('/kanji/n5/1')

    expect(res.weakItems.map((w) => w.id)).toEqual(['katakana:キャ', 'kanji:k1', 'vocab:v2'])
    expect(res.weakItems[0].subtext).toBe('/kya/')
  })

  it('otomatis melompat ke bab berikutnya ketika bab terakhir sudah 100% dipelajari dan menunggu jatuh tempo', () => {
    const now = 5_000_000
    const res = computePortalData({
      kanaStats: {},
      vocabStats: {
        v1: {
          ok: 2,
          no: 0,
          box: 2,
          lastReviewedAt: now - 1_000,
          fsrs: { due: now + 86_400_000, stability: 2, stabilityFast: 2, difficulty: 5, state: 2, reps: 1, lapses: 0, learningSteps: 0, scheduledDays: 1, lastReview: now - 1_000 },
        },
        v2: {
          ok: 2,
          no: 0,
          box: 2,
          lastReviewedAt: now - 500,
          fsrs: { due: now + 86_400_000, stability: 2, stabilityFast: 2, difficulty: 5, state: 2, reps: 1, lapses: 0, learningSteps: 0, scheduledDays: 1, lastReview: now - 500 },
        },
      },
      kanjiStats: {},
      vocabChapters: VOCAB_CHAPTERS,
      kanjiChapters: KANJI_CHAPTERS,
      now,
    })

    expect(res.dueSummary.totalDue).toBe(0)
    expect(res.lastActivity?.to).toBe('/vocab/n5/1')
    expect(res.nextStep?.reason).toBe('next_chapter')
    expect(res.nextStep?.to).toBe('/vocab/n5/2')
    expect(res.nextStep?.title).toBe('Angka & Waktu')
  })

  it('berpindah ke modul berikutnya ketika seluruh bab pada modul terakhir sudah dipelajari 100%', () => {
    const now = 5_000_000
    const res = computePortalData({
      kanaStats: {},
      vocabStats: {},
      kanjiStats: {
        k1: { ok: 1, no: 0, box: 2, lastReviewedAt: now - 2_000, fsrs: { due: now + 86_400_000, stability: 2, stabilityFast: 2, difficulty: 5, state: 2, reps: 1, lapses: 0, learningSteps: 0, scheduledDays: 1, lastReview: now - 2_000 } },
        k2: { ok: 1, no: 0, box: 2, lastReviewedAt: now - 1_000, fsrs: { due: now + 86_400_000, stability: 2, stabilityFast: 2, difficulty: 5, state: 2, reps: 1, lapses: 0, learningSteps: 0, scheduledDays: 1, lastReview: now - 1_000 } },
      },
      vocabChapters: VOCAB_CHAPTERS,
      kanjiChapters: KANJI_CHAPTERS,
      now,
    })

    expect(res.nextStep?.reason).toBe('next_module')
    expect(res.nextStep?.kind).toBe('hiragana')
    expect(res.nextStep?.to).toBe('/hiragana/flashcard')
  })

  it('menyaring dueSummary, totals, weakItems, dan nextStep sesuai enabledModules', () => {
    const now = 5_000_000
    const res = computePortalData({
      kanaStats: {
        'hiragana:あ': {
          ok: 0,
          no: 3,
          box: 1,
          lastReviewedAt: now - 1_000,
          fsrs: { due: now - 500, stability: 1, stabilityFast: 1, difficulty: 5, state: 1, reps: 1, lapses: 1, learningSteps: 0, scheduledDays: 1, lastReview: now - 1_000 },
        },
      },
      vocabStats: {
        v1: {
          ok: 1,
          no: 0,
          box: 2,
          lastReviewedAt: now - 500,
          fsrs: { due: now + 86_400_000, stability: 2, stabilityFast: 2, difficulty: 5, state: 2, reps: 1, lapses: 0, learningSteps: 0, scheduledDays: 1, lastReview: now - 500 },
        },
      },
      kanjiStats: {
        k1: {
          ok: 0,
          no: 2,
          box: 1,
          lastReviewedAt: now - 2_000,
          fsrs: { due: now - 1_000, stability: 1, stabilityFast: 1, difficulty: 5, state: 1, reps: 1, lapses: 1, learningSteps: 0, scheduledDays: 1, lastReview: now - 2_000 },
        },
      },
      vocabChapters: VOCAB_CHAPTERS,
      kanjiChapters: KANJI_CHAPTERS,
      enabledModules: ['vocab', 'kanji'],
      learningLevel: 'n5',
      now,
    })

    expect(res.totals.totalItems).toBe(3 + 2)
    expect(res.totals.totalLearned).toBe(1)
    expect(res.dueSummary.targets.map((t) => t.kind)).toEqual(['kanji'])
    expect(res.dueSummary.primaryTarget?.kind).toBe('kanji')
    expect(res.dueSummary.totalDue).toBe(1)
    expect(res.weakItems.map((w) => w.id)).toEqual(['kanji:k1'])
    expect(res.lastActivity?.kind).toBe('vocab')
    expect(res.nextStep?.kind).toBe('vocab')
  })
})
