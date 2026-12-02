import { describe, expect, it } from 'vitest'
import { advanceFlashcardQueue, buildDueFlashcardQueue, countLearnedDueItems } from './fsrsQueue'
import type { CardStat } from './srs'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

function makeFsrsStat(due: number): CardStat {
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

describe('FSRS Flashcard Queue', () => {
  it('filters only new and due cards in buildDueFlashcardQueue', () => {
    const now = Date.UTC(2026, 0, 5, 0, 0, 0)
    const items = [{ id: 'new-1' }, { id: 'due-1' }, { id: 'future-1' }]
    const stats: Record<string, CardStat> = {
      'due-1': makeFsrsStat(now - HOUR_MS),
      'future-1': makeFsrsStat(now + 2 * DAY_MS),
    }

    const queue = buildDueFlashcardQueue(items, stats, now, () => 0)
    const ids = queue.map((i) => i.id)

    expect(ids).toContain('new-1')
    expect(ids).toContain('due-1')
    expect(ids).not.toContain('future-1')
  })

  it('re-inserts card on Again and removes card on Hard/Good/Easy until complete', () => {
    const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]

    const step1 = advanceFlashcardQueue(cards, 0, 'again', 3)
    expect(step1.isComplete).toBe(false)
    expect(step1.nextQueue.map((c) => c.id)).toEqual(['b', 'c', 'd', 'a'])

    const step2 = advanceFlashcardQueue(step1.nextQueue, step1.nextIndex, 'good')
    const step3 = advanceFlashcardQueue(step2.nextQueue, step2.nextIndex, 'hard')
    const step4 = advanceFlashcardQueue(step3.nextQueue, step3.nextIndex, 'easy')
    const step5 = advanceFlashcardQueue(step4.nextQueue, step4.nextIndex, 'good')
    expect(step5.isComplete).toBe(true)
    expect(step5.nextQueue).toEqual([])
  })

  it('countLearnedDueItems hanya menghitung kartu yang sudah dipelajari dan jatuh tempo', () => {
    const now = Date.UTC(2026, 0, 5, 12, 0, 0)
    const items = [
      { id: 'new-no-stat' },
      { id: 'new-zero-count' },
      { id: 'learned-due' },
      { id: 'relearning-due' },
      { id: 'learned-future' },
    ]
    const stats: Record<string, CardStat> = {
      'new-zero-count': { ok: 0, no: 0 },
      'learned-due': makeFsrsStat(now - HOUR_MS),
      'relearning-due': {
        ok: 1,
        no: 1,
        box: 1,
        lastReviewedAt: now - 11 * 60 * 1000,
        fsrs: {
          due: now - 60 * 1000, // 10 menit Relearning sudah lewat
          stability: 1,
          stabilityFast: 1,
          difficulty: 6,
          reps: 2,
          lapses: 1,
          state: 3, // State.Relearning
          learningSteps: 0,
          scheduledDays: 0,
          lastReview: now - 11 * 60 * 1000,
        },
      },
      'learned-future': makeFsrsStat(now + 2 * DAY_MS),
    }

    expect(countLearnedDueItems(items, stats, now)).toBe(2)
  })
})
