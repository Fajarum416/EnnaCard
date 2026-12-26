import { describe, expect, it } from 'vitest'
import {
  aggregateKanjiMistakes,
  aggregateVocabMistakes,
  resolveOverviewMistakes,
  summarizeAdminModules,
} from './adminOverviewStats'
import type { ManagedKanjiChapter, ManagedVocabChapter } from './content'

const sampleVocabChapters: ManagedVocabChapter[] = [
  {
    id: 'vc-1',
    level: 'n5',
    chapter: 1,
    title: 'Bab 1',
    published: true,
    words: [
      { id: 'n5-01-hana', kanji: '鼻', kana: 'はな', romaji: 'hana', meaning: 'hidung' },
    ],
  },
]

const sampleKanjiChapters: ManagedKanjiChapter[] = [
  {
    id: 'kc-1',
    level: 'n5',
    chapter: 1,
    title: 'Kanji Bab 1',
    published: true,
    items: [
      {
        id: 'n5-k01-yama',
        kanji: '山',
        onyomi: 'サン',
        kunyomi: 'やま',
        meaning: 'Gunung',
        examples: [],
      },
    ],
  },
]

describe('adminOverviewStats', () => {
  it('mengagregasi kesalahan Kosakata dan Kanji lintas pengguna secara akurat', () => {
    const vocabAgg = aggregateVocabMistakes([
      { word_id: 'n5-01-hana', level: 'N5', chapter: 1, ok: 2, no: 3 },
      { word_id: 'n5-01-hana', level: 'N5', chapter: 1, ok: 4, no: 2 },
      { word_id: 'n5-01-safe', level: 'N5', chapter: 1, ok: 5, no: 0 },
    ])
    expect(vocabAgg).toEqual([
      { word_id: 'n5-01-hana', level: 'N5', chapter: 1, wrong: 5, correct: 6 },
    ])

    const kanjiAgg = aggregateKanjiMistakes([
      { kanji_id: 'n5-k01-yama', level: 'N5', chapter: 1, ok: 1, no: 4 },
      { kanji_id: 'n5-k01-yama', level: 'N5', chapter: 1, ok: 2, no: 3 },
    ])
    expect(kanjiAgg).toEqual([
      { kanji_id: 'n5-k01-yama', level: 'N5', chapter: 1, wrong: 7, correct: 3 },
    ])
  })

  it('meresolusi kesalahan gabungan Kana, Kosakata, dan Kanji lengkap dengan huruf & arti', () => {
    const all = resolveOverviewMistakes({
      tab: 'all',
      kanaMistakes: [{ kana_id: 'hiragana:あ', wrong: 3, correct: 7 }],
      vocabMistakes: [{ word_id: 'n5-01-hana', level: 'N5', chapter: 1, wrong: 5, correct: 5 }],
      kanjiMistakes: [{ kanji_id: 'n5-k01-yama', level: 'N5', chapter: 1, wrong: 8, correct: 2 }],
      vocabChapters: sampleVocabChapters,
      kanjiChapters: sampleKanjiChapters,
    })

    expect(all.map((i) => i.module)).toEqual(['kanji', 'vocab', 'kana'])
    expect(all[0].glyph).toBe('山')
    expect(all[0].title).toBe('Gunung (やま)')
    expect(all[0].subtitle).toBe('Kanji N5 · Bab 1')
    expect(all[0].errorRatePct).toBe(80)

    expect(all[1].glyph).toBe('鼻')
    expect(all[1].title).toBe('はな — hidung')

    const onlyKanji = resolveOverviewMistakes({
      tab: 'kanji',
      kanaMistakes: [{ kana_id: 'hiragana:あ', wrong: 3, correct: 7 }],
      vocabMistakes: [],
      kanjiMistakes: [{ kanji_id: 'n5-k01-yama', level: 'N5', chapter: 1, wrong: 8, correct: 2 }],
      vocabChapters: sampleVocabChapters,
      kanjiChapters: sampleKanjiChapters,
    })
    expect(onlyKanji).toHaveLength(1)
    expect(onlyKanji[0].glyph).toBe('山')
  })

  it('menghitung ringkasan modul Kana, Kosakata, dan Kanji', () => {
    const summary = summarizeAdminModules({
      users: [
        {
          disabled: false,
          role: 'user',
          hiraganaPct: 80,
          katakanaPct: 40,
          vocabMastered: 12,
          kanjiMastered: 6,
          due: { kanaDue: 2, vocabDue: 5, kanjiDue: 4, totalDue: 11, oldestDueAt: null, nextDueAt: null },
        },
        {
          disabled: false,
          role: 'admin',
          hiraganaPct: 0,
          katakanaPct: 0,
          vocabMastered: 3,
          kanjiMastered: 2,
          due: { kanaDue: 0, vocabDue: 0, kanjiDue: 1, totalDue: 1, oldestDueAt: null, nextDueAt: null },
        },
      ],
      vocabChapters: sampleVocabChapters,
      kanjiChapters: sampleKanjiChapters,
      sessions7d: { kana: 4, vocab: 9, kanji: 7 },
    })

    expect(summary.kana.avgHiraganaPct).toBe(80)
    expect(summary.kana.avgKatakanaPct).toBe(40)
    expect(summary.vocab.wordCount).toBe(1)
    expect(summary.vocab.totalMastered).toBe(15)
    expect(summary.kanji.itemCount).toBe(1)
    expect(summary.kanji.totalMastered).toBe(8)
    expect(summary.kanji.dueCards).toBe(5)
    expect(summary.kanji.sessions7d).toBe(7)
  })
})
