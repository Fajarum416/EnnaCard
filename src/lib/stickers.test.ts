import { describe, expect, it } from 'vitest'
import {
  matchesQuizStickerRule,
  pickHomeSticker,
  pickQuizSticker,
  type StickerRule,
} from './stickers'

function makeRule(overrides: Partial<StickerRule>): StickerRule {
  return {
    id: 'r1',
    slot: 'quiz_result',
    label: 'Aturan',
    metric: 'accuracy',
    minValue: null,
    maxValue: null,
    stickerUrls: ['https://example.com/a.gif'],
    enabled: true,
    priority: 10,
    ...overrides,
  }
}

describe('Sticker rules & selection', () => {
  it('memilih stiker home sesuai status jatuh tempo dan acak dari daftar stiker', () => {
    const rules: StickerRule[] = [
      makeRule({
        id: 'no-due',
        slot: 'home_no_due',
        stickerUrls: ['https://example.com/ok1.gif', 'https://example.com/ok2.webp'],
      }),
      makeRule({
        id: 'due',
        slot: 'home_due',
        stickerUrls: ['https://example.com/due1.gif'],
      }),
    ]

    expect(pickHomeSticker(rules, false, () => 0)).toBe('https://example.com/ok1.gif')
    expect(pickHomeSticker(rules, false, () => 0.9)).toBe('https://example.com/ok2.webp')
    expect(pickHomeSticker(rules, true, () => 0)).toBe('https://example.com/due1.gif')
    expect(pickHomeSticker([{ ...rules[0], enabled: false }], false)).toBeNull()
  })

  it('mengevaluasi metrik perfect, accuracy, wrong_count, dan correct_count dengan akurat', () => {
    const perfectRule = makeRule({ metric: 'perfect' })
    expect(matchesQuizStickerRule(perfectRule, { correct: 10, wrong: 0, accuracy: 100 })).toBe(true)
    expect(matchesQuizStickerRule(perfectRule, { correct: 9, wrong: 1, accuracy: 90 })).toBe(false)

    const wrongRule = makeRule({ metric: 'wrong_count', minValue: 3, maxValue: null })
    expect(matchesQuizStickerRule(wrongRule, { correct: 5, wrong: 3, accuracy: 63 })).toBe(true)
    expect(matchesQuizStickerRule(wrongRule, { correct: 8, wrong: 2, accuracy: 80 })).toBe(false)

    const accRange = makeRule({ metric: 'accuracy', minValue: 50, maxValue: 80 })
    expect(matchesQuizStickerRule(accRange, { correct: 6, wrong: 4, accuracy: 60 })).toBe(true)
    expect(matchesQuizStickerRule(accRange, { correct: 9, wrong: 1, accuracy: 90 })).toBe(false)

    const correctRule = makeRule({ metric: 'correct_count', minValue: 10, maxValue: 20 })
    expect(matchesQuizStickerRule(correctRule, { correct: 12, wrong: 2, accuracy: 86 })).toBe(true)
    expect(matchesQuizStickerRule(correctRule, { correct: 5, wrong: 0, accuracy: 100 })).toBe(false)
  })

  it('memilih stiker quiz berdasarkan prioritas aturan teratas yang cocok', () => {
    const rules: StickerRule[] = [
      makeRule({
        id: 'low-prio',
        priority: 20,
        metric: 'accuracy',
        minValue: 0,
        maxValue: 100,
        stickerUrls: ['https://example.com/fallback.png'],
      }),
      makeRule({
        id: 'high-prio-perfect',
        priority: 1,
        metric: 'perfect',
        stickerUrls: ['https://example.com/perfect1.gif', 'https://example.com/perfect2.gif'],
      }),
      makeRule({
        id: 'fail-3',
        priority: 5,
        metric: 'wrong_count',
        minValue: 3,
        maxValue: null,
        stickerUrls: ['https://example.com/retry.gif'],
      }),
    ]

    expect(pickQuizSticker(rules, { correct: 10, wrong: 0, accuracy: 100 }, () => 0.7)).toBe(
      'https://example.com/perfect2.gif',
    )
    expect(pickQuizSticker(rules, { correct: 4, wrong: 4, accuracy: 50 }, () => 0)).toBe(
      'https://example.com/retry.gif',
    )
    expect(pickQuizSticker(rules, { correct: 8, wrong: 2, accuracy: 80 }, () => 0)).toBe(
      'https://example.com/fallback.png',
    )
  })
})
