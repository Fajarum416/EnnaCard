import { describe, expect, it } from 'vitest'
import { computeDueSummary, getNextDueInfo } from './fsrsReminder'
import type { ManagedKanjiChapter, ManagedVocabChapter } from './content'
import type { CardStat } from './srs'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

function makeStat(due: number): CardStat {
  return {
    ok: 1,
    no: 0,
    box: 2,
    lastReviewedAt: due - DAY_MS,
    fsrs: {
      due,
      stability: 2,
      stabilityFast: 2,
      difficulty: 5,
      reps: 1,
      lapses: 0,
      state: 2,
      learningSteps: 0,
      scheduledDays: 1,
      lastReview: due - DAY_MS,
    },
  }
}

describe('FSRS Reminder Summary', () => {
  const vocabChapters: ManagedVocabChapter[] = [
    {
      id: 'v1',
      level: 'n5',
      chapter: 1,
      title: 'Bab 1',
      published: true,
      words: [
        { id: 'w1', kana: 'あ', romaji: 'a', meaning: 'satu' },
        { id: 'w2', kana: 'い', romaji: 'i', meaning: 'dua' },
      ],
    },
  ]

  const kanjiChapters: ManagedKanjiChapter[] = [
    {
      id: 'k1',
      level: 'n5',
      chapter: 2,
      title: 'Bab 2',
      published: true,
      items: [{ id: 'kj1', kanji: '日', onyomi: 'ニチ', kunyomi: 'ひ', meaning: 'hari' }],
    },
  ]

  it('ignores unlearned cards and selects the target with most due cards', () => {
    const now = Date.UTC(2026, 0, 10, 0, 0, 0)
    const summary = computeDueSummary({
      now,
      vocabChapters,
      kanjiChapters,
      vocabStats: {
        w1: makeStat(now - HOUR_MS),
        w2: makeStat(now - 2 * HOUR_MS),
      },
      kanjiStats: {
        kj1: makeStat(now + 5 * HOUR_MS), // future, not due yet
      },
      kanaStats: {
        'hiragana:あ': makeStat(now - HOUR_MS),
      },
    })

    expect(summary.totalDue).toBe(3)
    expect(summary.primaryTarget).toEqual({
      kind: 'vocab',
      label: 'Kosakata N5 Bab 1',
      to: '/vocab/n5/1?due=1',
      dueCount: 2,
    })
    expect(summary.nextFutureDueAt).toBe(now + 5 * HOUR_MS)
  })

  it('returns null primaryTarget when no learned cards are due and finds earliest next due info', () => {
    const now = Date.UTC(2026, 0, 10, 0, 0, 0)
    const summary = computeDueSummary({
      now,
      vocabChapters,
      kanjiChapters,
      vocabStats: {},
      kanjiStats: {
        kj1: makeStat(now + 3 * HOUR_MS),
      },
      kanaStats: {},
    })

    expect(summary.totalDue).toBe(0)
    expect(summary.primaryTarget).toBeNull()
    expect(summary.nextFutureDueAt).toBe(now + 3 * HOUR_MS)
    expect(summary.nextFutureTarget).toEqual({
      kind: 'kanji',
      label: 'Kanji N5 Bab 2',
      to: '/kanji/n5/2?mode=quiz&due=1',
      dueCount: 1,
    })

    const nextInfo = getNextDueInfo(kanjiChapters[0].items, { kj1: makeStat(now + 3 * HOUR_MS) }, now)
    expect(nextInfo?.dueAt).toBe(now + 3 * HOUR_MS)
    expect(nextInfo?.label).toBe('3 jam')
  })

  it('ignores unpublished draft chapters in due summary and future target', () => {
    const now = Date.UTC(2026, 0, 10, 0, 0, 0)
    const draftVocab: ManagedVocabChapter[] = [
      {
        id: 'draft-v',
        level: 'n4',
        chapter: 9,
        title: 'Draft Bab 9',
        published: false,
        words: [{ id: 'dw1', kana: 'てすと', romaji: 'tesuto', meaning: 'tes' }],
      },
    ]
    const summary = computeDueSummary({
      now,
      vocabChapters: draftVocab,
      kanjiChapters: [],
      vocabStats: { dw1: makeStat(now - HOUR_MS) },
      kanjiStats: {},
      kanaStats: {},
    })

    expect(summary.totalDue).toBe(0)
    expect(summary.primaryTarget).toBeNull()
    expect(summary.nextFutureDueAt).toBeNull()
  })
})
