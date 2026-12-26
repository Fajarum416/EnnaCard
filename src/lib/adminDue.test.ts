import { describe, expect, it } from 'vitest'
import {
  formatRelativeDue,
  matchesOverdueAgeFilter,
  matchesUpcomingWindowFilter,
  summarizeCollectionDue,
  summarizeUserDetailDue,
} from './adminDue'
import type { ProgressRow } from './mastery'

const MIN_MS = 60 * 1000
const HOUR_MS = 60 * MIN_MS
const DAY_MS = 24 * HOUR_MS

describe('adminDue helpers', () => {
  it('memformat waktu relatif jatuh tempo dan mendatang dengan tepat', () => {
    const now = Date.UTC(2026, 11, 4, 10, 0, 0)

    expect(formatRelativeDue(null, now)).toBe('-')
    expect(formatRelativeDue('bukan-tanggal', now)).toBe('-')
    expect(formatRelativeDue(new Date(now - 20_000).toISOString(), now)).toBe('Baru saja')
    expect(formatRelativeDue(new Date(now - 15 * MIN_MS).toISOString(), now)).toBe('Lewat 15 mnt')
    expect(formatRelativeDue(new Date(now - 2 * DAY_MS).toISOString(), now)).toBe('Lewat 2 hr')
    expect(formatRelativeDue(new Date(now + 10 * MIN_MS).toISOString(), now)).toBe('10 mnt lagi')
    expect(formatRelativeDue(new Date(now + 3 * HOUR_MS).toISOString(), now)).toBe('3 jam lagi')
  })

  it('menghitung jumlah kartu due, oldestDueAt, dan nextDueAt dalam satu koleksi', () => {
    const now = Date.UTC(2026, 11, 4, 10, 0, 0)
    const map = new Map<string, ProgressRow>([
      ['a', { ok: 1, no: 0, box: 2, dueAt: new Date(now - 2 * DAY_MS).toISOString() }],
      ['b', { ok: 1, no: 1, box: 1, dueAt: new Date(now - 10 * MIN_MS).toISOString() }],
      ['c', { ok: 3, no: 0, box: 4, dueAt: new Date(now + 5 * HOUR_MS).toISOString() }],
      ['d', { ok: 2, no: 0, box: 3, dueAt: null }],
    ])

    const summary = summarizeCollectionDue(['a', 'b', 'c', 'd', 'missing'], map, now)
    expect(summary.dueCount).toBe(2)
    expect(summary.oldestDueAt).toBe(new Date(now - 2 * DAY_MS).toISOString())
    expect(summary.nextDueAt).toBe(new Date(now + 5 * HOUR_MS).toISOString())
  })

  it('menggabungkan ringkasan jatuh tempo Kana, Kosakata, dan Kanji siswa', () => {
    const now = Date.UTC(2026, 11, 4, 10, 0, 0)
    const kana = new Map<string, ProgressRow>([
      ['hiragana:あ', { ok: 1, no: 0, box: 2, dueAt: new Date(now - 30 * MIN_MS).toISOString() }],
    ])
    const vocab = new Map<string, ProgressRow>([
      ['v1', { ok: 1, no: 1, box: 1, dueAt: new Date(now - 3 * DAY_MS).toISOString() }],
      ['v2', { ok: 2, no: 0, box: 3, dueAt: new Date(now + 4 * HOUR_MS).toISOString() }],
    ])
    const kanji = new Map<string, ProgressRow>([
      ['k1', { ok: 2, no: 0, box: 3, dueAt: new Date(now + 1 * HOUR_MS).toISOString() }],
    ])

    const userDue = summarizeUserDetailDue(kana, vocab, kanji, now)
    expect(userDue.kanaDue).toBe(1)
    expect(userDue.vocabDue).toBe(1)
    expect(userDue.kanjiDue).toBe(0)
    expect(userDue.totalDue).toBe(2)
    expect(userDue.oldestDueAt).toBe(new Date(now - 3 * DAY_MS).toISOString())
    expect(userDue.nextDueAt).toBe(new Date(now + 1 * HOUR_MS).toISOString())
  })

  it('memfilter durasi keterlambatan jatuh tempo dan rentang jadwal berikutnya', () => {
    const now = Date.UTC(2026, 11, 4, 10, 0, 0)
    const overdue6h = new Date(now - 6 * HOUR_MS).toISOString()
    const overdue2d = new Date(now - 2 * DAY_MS).toISOString()
    const overdue10d = new Date(now - 10 * DAY_MS).toISOString()

    expect(matchesOverdueAgeFilter(overdue6h, 'under_1d', now)).toBe(true)
    expect(matchesOverdueAgeFilter(overdue6h, 'gte_1d', now)).toBe(false)
    expect(matchesOverdueAgeFilter(overdue2d, 'gte_1d', now)).toBe(true)
    expect(matchesOverdueAgeFilter(overdue2d, 'gte_3d', now)).toBe(false)
    expect(matchesOverdueAgeFilter(overdue10d, 'gte_7d', now)).toBe(true)
    expect(matchesOverdueAgeFilter(overdue10d, 'gte_14d', now)).toBe(false)
    expect(matchesOverdueAgeFilter(null, 'gte_1d', now)).toBe(false)
    expect(matchesOverdueAgeFilter(null, 'all', now)).toBe(true)

    const next12h = new Date(now + 12 * HOUR_MS).toISOString()
    const next5d = new Date(now + 5 * DAY_MS).toISOString()
    const next14d = new Date(now + 14 * DAY_MS).toISOString()

    expect(matchesUpcomingWindowFilter(next12h, 'lte_1d', now)).toBe(true)
    expect(matchesUpcomingWindowFilter(next5d, 'lte_1d', now)).toBe(false)
    expect(matchesUpcomingWindowFilter(next5d, 'lte_7d', now)).toBe(true)
    expect(matchesUpcomingWindowFilter(next14d, 'gt_7d', now)).toBe(true)
  })
})
