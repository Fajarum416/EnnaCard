import { describe, expect, it } from 'vitest'
import {
  deriveBoxFromFSRS,
  formatIntervalLabel,
  getCardRetrievability,
  gradeMultipleChoice,
  gradeObjectiveResponse,
  previewCardIntervals,
  resolveFSRSCard,
  reviewCardFSRS,
} from './fsrs'
import { getCardPriority, isDue, shouldUpdateSRS, sortDeckBySRS, type CardStat } from './srs'
import { createResponseTimer } from './responseTimer'

const DAY_MS = 24 * 60 * 60 * 1000

describe('FSRS-7 Engine (ts-fsrs)', () => {
  it('reviews a new card with 4 ratings and produces monotonic due intervals', () => {
    const now = Date.UTC(2026, 0, 1, 0, 0, 0)
    const previews = previewCardIntervals(undefined, now)

    expect(previews.again.due).toBeGreaterThanOrEqual(now)
    expect(previews.hard.due).toBeGreaterThanOrEqual(previews.again.due)
    expect(previews.good.due).toBeGreaterThanOrEqual(previews.hard.due)
    expect(previews.easy.due).toBeGreaterThanOrEqual(previews.good.due)

    expect(previews.again.label.length).toBeGreaterThan(0)
    expect(previews.easy.label.length).toBeGreaterThan(0)
  })

  it('advances stability on Good/Easy and resets to Box 1 on Again', () => {
    const t0 = Date.UTC(2026, 0, 1, 0, 0, 0)
    const r1 = reviewCardFSRS(undefined, 'easy', t0)
    expect(r1.fsrs.reps).toBe(1)
    expect(r1.fsrs.due).toBeGreaterThan(t0)
    expect(r1.box).toBeGreaterThanOrEqual(2)

    // Review again at due time with Good -> stability grows further
    const stat1: CardStat = { ok: 1, no: 0, box: r1.box, lastReviewedAt: t0, fsrs: r1.fsrs }
    const r2 = reviewCardFSRS(stat1, 'good', r1.fsrs.due)
    expect(r2.fsrs.stability).toBeGreaterThan(r1.fsrs.stability)
    expect(r2.fsrs.reps).toBe(2)

    // Mistake (Again) -> lapses increments and derived box drops to 1
    const stat2: CardStat = { ok: 2, no: 0, box: r2.box, lastReviewedAt: r1.fsrs.due, fsrs: r2.fsrs }
    const r3 = reviewCardFSRS(stat2, 'again', r2.fsrs.due)
    expect(r3.fsrs.lapses).toBeGreaterThanOrEqual(1)
    expect(r3.box).toBe(1)
  })

  it('migrates legacy Leitner box stat smoothly into an FSRS card', () => {
    const now = Date.UTC(2026, 0, 10, 0, 0, 0)
    const legacy: CardStat = { ok: 5, no: 1, box: 4, lastReviewedAt: now - 7 * DAY_MS }
    const resolved = resolveFSRSCard(legacy, now)

    expect(resolved.stability).toBeGreaterThan(5)
    expect(resolved.reps).toBe(6)
    expect(resolved.lapses).toBe(1)
  })

  it('computes retrievability decay over time and prioritizes overdue FSRS cards', () => {
    const t0 = Date.UTC(2026, 0, 1, 0, 0, 0)
    const reviewed = reviewCardFSRS(undefined, 'good', t0)
    const stat: CardStat = { ok: 1, no: 0, box: reviewed.box, lastReviewedAt: t0, fsrs: reviewed.fsrs }

    const rNow = getCardRetrievability(stat, t0 + 60_000)!
    const rLater = getCardRetrievability(stat, t0 + 10 * DAY_MS)!
    expect(rNow).toBeGreaterThan(rLater)
    expect(rLater).toBeGreaterThan(0)
    expect(rNow).toBeLessThanOrEqual(1)

    // Before due -> not due; after due -> due with higher priority
    expect(isDue(stat, t0 + 1_000)).toBe(false)
    expect(isDue(stat, reviewed.fsrs.due + 1_000)).toBe(true)
    expect(getCardPriority(stat, reviewed.fsrs.due + 1_000)).toBeGreaterThan(
      getCardPriority(stat, t0 + 1_000),
    )

    // Sorting puts overdue card ahead of freshly reviewed Easy card
    const easyReviewed = reviewCardFSRS(undefined, 'easy', t0)
    const easyStat: CardStat = { ok: 1, no: 0, box: easyReviewed.box, lastReviewedAt: t0, fsrs: easyReviewed.fsrs }
    const sorted = sortDeckBySRS(
      [{ id: 'fresh' }, { id: 'overdue' }],
      { fresh: easyStat, overdue: stat },
      reviewed.fsrs.due + 5 * DAY_MS,
      () => 0,
    )
    expect(sorted[0].id).toBe('overdue')
  })

  it('formats Indonesian interval labels and derives boxes 1-5 accurately', () => {
    expect(formatIntervalLabel(500)).toBe('< 1 dtk')
    expect(formatIntervalLabel(30_000)).toBe('30 dtk')
    expect(formatIntervalLabel(10 * 60_000)).toBe('10 mnt')
    expect(formatIntervalLabel(3 * 60 * 60_000)).toBe('3 jam')
    expect(formatIntervalLabel(5 * DAY_MS)).toBe('5 hr')
    expect(formatIntervalLabel(60 * DAY_MS)).toBe('2 bln')
    expect(formatIntervalLabel(400 * DAY_MS)).toBe('1.1 thn')

    expect(
      deriveBoxFromFSRS({
        due: 0,
        stability: 30,
        stabilityFast: 30,
        difficulty: 4,
        reps: 5,
        lapses: 0,
        state: 2,
        learningSteps: 0,
        scheduledDays: 30,
      }),
    ).toBe(5)
  })

  it('grades objective quiz/typing responses with AFK safeguard', () => {
    expect(gradeObjectiveResponse(false, 1_500)).toBe('again')
    expect(gradeObjectiveResponse(true, 2_000)).toBe('easy')
    expect(gradeObjectiveResponse(true, 6_000)).toBe('good')
    expect(gradeObjectiveResponse(true, 15_000)).toBe('hard')
    expect(gradeObjectiveResponse(true, 45_000)).toBe('good') // AFK safeguard
    expect(gradeObjectiveResponse(true)).toBe('good')
  })

  it('grades multiple-choice vocab quiz strictly as good or again', () => {
    expect(gradeMultipleChoice(true)).toBe('good')
    expect(gradeMultipleChoice(false)).toBe('again')
  })

  it('allows short-term Learning/Relearning cards to advance within 15s while blocking Review spam', () => {
    const t0 = Date.UTC(2026, 0, 1, 0, 0, 0)
    // Kartu dinilai Again -> masuk Learning step (due = t0 + 1 menit)
    const lapse = reviewCardFSRS(undefined, 'again', t0)
    const learningStat: CardStat = { ok: 0, no: 1, box: lapse.box, lastReviewedAt: t0, fsrs: lapse.fsrs }

    // 15 detik kemudian (belum lewat 1 menit), muncul lagi di antrean sesi yang sama
    expect(isDue(learningStat, t0 + 15_000)).toBe(false)
    expect(shouldUpdateSRS(learningStat, true, t0 + 15_000)).toBe(true)

    // Sebaliknya, kartu yang sudah lulus ke State.Review (Easy -> due berhari-hari ke depan) ditahan saat latihan bebas
    const graduated = reviewCardFSRS(undefined, 'easy', t0)
    const reviewStat: CardStat = { ok: 1, no: 0, box: graduated.box, lastReviewedAt: t0, fsrs: graduated.fsrs }
    expect(shouldUpdateSRS(reviewStat, true, t0 + 15_000)).toBe(false)
    // Namun jika salah (Again) saat latihan bebas, tetap dicatat sebagai lapse
    expect(shouldUpdateSRS(reviewStat, false, t0 + 15_000)).toBe(true)
  })

  it('pauses and resumes response timer cleanly when user switches tabs', () => {
    let clock = 1_000
    const timer = createResponseTimer(() => clock)

    clock += 2_000 // aktif 2 detik
    timer.pause()
    clock += 15_000 // pindah tab 15 detik (harus diabaikan)
    timer.resume()
    clock += 1_200 // aktif lagi 1,2 detik

    expect(timer.getElapsedMs()).toBe(3_200)

    timer.reset()
    clock += 500
    expect(timer.getElapsedMs()).toBe(500)
  })
})
