import { describe, expect, it } from 'vitest'
import { reviewCardFSRS } from './fsrs'
import { shouldUpdateSRS, type CardStat } from './srs'
import { buildReviewLogSnapshot, syncReviewLogBatch } from './sync'

const DAY_MS = 24 * 60 * 60 * 1000

describe('review_logs snapshot builder', () => {
  it('captures pre-review state accurately for a new card in quiz mode (dont know)', () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0)
    const log = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-001',
      prevStat: undefined,
      isCorrect: false,
      rating: 'again',
      now,
      meta: {
        mode: 'quiz',
        direction: 'jp_to_id',
        dontKnow: true,
        responseMs: 4321.6,
      },
    })

    expect(log.id).toMatch(/^[0-9a-f-]{36}$/i)
    expect(log.module).toBe('vocab')
    expect(log.mode).toBe('quiz')
    expect(log.direction).toBe('jp_to_id')
    expect(log.rating).toBe('again')
    expect(log.isCorrect).toBe(false)
    expect(log.dontKnow).toBe(true)
    expect(log.responseMs).toBe(4322)
    expect(log.reviewedAt).toBe(new Date(now).toISOString())
    expect(log.wasDue).toBe(true)
    expect(log.scheduleUpdated).toBe(true)
    expect(log.stateBefore).toBeNull()
    expect(log.stabilityBefore).toBeNull()
    expect(log.retrievabilityBefore).toBeNull()
  })

  it('captures before-update FSRS metrics and clears direction for flashcard mode', () => {
    const t0 = Date.UTC(2027, 0, 1, 0, 0, 0)
    const grad = reviewCardFSRS(undefined, 'easy', t0)
    const prevStat: CardStat = {
      ok: 1,
      no: 0,
      box: grad.box,
      lastReviewedAt: t0,
      fsrs: grad.fsrs,
    }
    const now = t0 + 1 * DAY_MS // belum jatuh tempo

    const log = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-002',
      prevStat,
      isCorrect: true,
      rating: 'easy',
      now,
      meta: {
        mode: 'flashcard',
        direction: 'jp_to_id', // harus dikosongkan untuk flashcard
        dontKnow: false,
        responseMs: null,
      },
    })

    expect(log.direction).toBeNull()
    expect(log.wasDue).toBe(false)
    expect(log.scheduleUpdated).toBe(shouldUpdateSRS(prevStat, true, now))
    expect(log.scheduleUpdated).toBe(false)
    expect(log.stateBefore).toBe(grad.fsrs.state)
    expect(log.stabilityBefore).toBe(grad.fsrs.stability)
    expect(log.retrievabilityBefore).not.toBeNull()
    expect(log.responseMs).toBeNull()
  })

  it('isolates one permanently rejected review log row so valid rows in the same batch still sync', async () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0)
    const rowA = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-001',
      prevStat: undefined,
      isCorrect: true,
      rating: 'good',
      now,
      meta: { mode: 'quiz', direction: 'jp_to_id', responseMs: 1200 },
    })
    const badRow = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-bad',
      prevStat: undefined,
      isCorrect: false,
      rating: 'again',
      now: now + 1000,
      meta: { mode: 'quiz', direction: 'jp_to_id', responseMs: 900 },
    })
    const rowC = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-003',
      prevStat: undefined,
      isCorrect: true,
      rating: 'easy',
      now: now + 2000,
      meta: { mode: 'flashcard' },
    })

    const res = await syncReviewLogBatch([rowA, badRow, rowC], async (rows) => {
      if (rows.some((r) => r.item_id === 'n5-1-bad')) {
        return { error: { code: '23514', message: 'violates check constraint' } }
      }
      return { error: null }
    })

    expect(res.stoppedEarly).toBe(false)
    expect(res.rejectedIds).toEqual([badRow.id])
    expect(res.deletedIds).toEqual([rowA.id, badRow.id, rowC.id])
  })

  it('keeps all rows queued when server reports missing table or network error', async () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0)
    const rowA = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-001',
      prevStat: undefined,
      isCorrect: true,
      rating: 'good',
      now,
      meta: { mode: 'quiz', direction: 'jp_to_id', responseMs: 1200 },
    })
    const rowB = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-002',
      prevStat: undefined,
      isCorrect: true,
      rating: 'good',
      now: now + 1000,
      meta: { mode: 'quiz', direction: 'id_to_jp', responseMs: 1500 },
    })

    let calls = 0
    const res = await syncReviewLogBatch([rowA, rowB], async () => {
      calls++
      return { error: { code: 'PGRST205', message: 'Could not find the table public.review_logs' } }
    })

    expect(calls).toBe(1) // tidak mengulang per baris jika tabel belum ada
    expect(res.stoppedEarly).toBe(true)
    expect(res.deletedIds).toEqual([])
    expect(res.rejectedIds).toEqual([])
  })

  it('keeps all rows queued when server reports PGRST204 (missing column / stale schema cache)', async () => {
    const now = Date.UTC(2027, 0, 2, 10, 0, 0)
    const rowA = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-001',
      prevStat: undefined,
      isCorrect: true,
      rating: 'good',
      now,
      meta: { mode: 'quiz', direction: 'jp_to_id', responseMs: 1200 },
    })
    const rowB = buildReviewLogSnapshot({
      userId: 'u1',
      module: 'vocab',
      itemId: 'n5-1-002',
      prevStat: undefined,
      isCorrect: false,
      rating: 'again',
      now: now + 1000,
      meta: { mode: 'quiz', direction: 'id_to_jp', dontKnow: true, responseMs: 800 },
    })

    let calls = 0
    const res = await syncReviewLogBatch([rowA, rowB], async () => {
      calls++
      return { error: { code: 'PGRST204', message: "Could not find the 'dont_know' column of 'review_logs' in the schema cache" } }
    })

    expect(calls).toBe(1)
    expect(res.stoppedEarly).toBe(true)
    expect(res.deletedIds).toEqual([])
    expect(res.rejectedIds).toEqual([])
  })
})
