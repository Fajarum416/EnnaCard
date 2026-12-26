import { formatIntervalLabel } from './fsrs'
import type { ProgressRow } from './mastery'

export interface UserDueSummary {
  kanaDue: number
  vocabDue: number
  kanjiDue: number
  totalDue: number
  oldestDueAt: string | null
  nextDueAt: string | null
}

export interface CollectionDueSummary {
  dueCount: number
  oldestDueAt: string | null
  nextDueAt: string | null
}

export function createEmptyUserDueSummary(): UserDueSummary {
  return {
    kanaDue: 0,
    vocabDue: 0,
    kanjiDue: 0,
    totalDue: 0,
    oldestDueAt: null,
    nextDueAt: null,
  }
}

/**
 * Memformat timestamp ISO `dueAt` menjadi keterangan waktu relatif Bahasa Indonesia:
 * - Sudah jatuh tempo & < 60 detik -> "Baru saja"
 * - Sudah jatuh tempo -> "Lewat 15 mnt", "Lewat 2 hr", dll.
 * - Akan jatuh tempo -> "10 mnt lagi", "3 hr lagi", dll.
 */
export function formatRelativeDue(
  dueAtIso: string | null | undefined,
  now: number = Date.now(),
): string {
  if (!dueAtIso) return '-'
  const dueMs = Date.parse(dueAtIso)
  if (!Number.isFinite(dueMs)) return '-'

  const diff = dueMs - now
  if (diff <= 0) {
    const overdueMs = Math.abs(diff)
    if (overdueMs < 60_000) return 'Baru saja'
    return `Lewat ${formatIntervalLabel(overdueMs)}`
  }

  return `${formatIntervalLabel(diff)} lagi`
}

/**
 * Menghitung ringkasan jatuh tempo FSRS untuk satu koleksi kartu (1 bab atau 1 aksara).
 */
export function summarizeCollectionDue(
  ids: Iterable<string>,
  progressMap: Map<string, ProgressRow>,
  now: number = Date.now(),
): CollectionDueSummary {
  let dueCount = 0
  let oldestDueMs: number | null = null
  let oldestDueAt: string | null = null
  let nextDueMs: number | null = null
  let nextDueAt: string | null = null

  for (const id of ids) {
    const row = progressMap.get(id)
    if (!row?.dueAt) continue
    const dueMs = Date.parse(row.dueAt)
    if (!Number.isFinite(dueMs)) continue

    if (dueMs <= now) {
      dueCount++
      if (oldestDueMs === null || dueMs < oldestDueMs) {
        oldestDueMs = dueMs
        oldestDueAt = row.dueAt
      }
    } else if (nextDueMs === null || dueMs < nextDueMs) {
      nextDueMs = dueMs
      nextDueAt = row.dueAt
    }
  }

  return { dueCount, oldestDueAt, nextDueAt }
}

/**
 * Menggabungkan ringkasan jatuh tempo Kana, Kosakata, dan Kanji untuk halaman Detail Siswa.
 */
export function summarizeUserDetailDue(
  progress: Map<string, ProgressRow>,
  vocabProgress: Map<string, ProgressRow>,
  kanjiProgress: Map<string, ProgressRow>,
  now: number = Date.now(),
): UserDueSummary {
  const kana = summarizeCollectionDue(progress.keys(), progress, now)
  const vocab = summarizeCollectionDue(vocabProgress.keys(), vocabProgress, now)
  const kanji = summarizeCollectionDue(kanjiProgress.keys(), kanjiProgress, now)

  const oldestCandidates = [kana.oldestDueAt, vocab.oldestDueAt, kanji.oldestDueAt].filter(
    (v): v is string => Boolean(v),
  )
  const nextCandidates = [kana.nextDueAt, vocab.nextDueAt, kanji.nextDueAt].filter(
    (v): v is string => Boolean(v),
  )

  let oldestDueAt: string | null = null
  let oldestMs: number | null = null
  for (const iso of oldestCandidates) {
    const ms = Date.parse(iso)
    if (Number.isFinite(ms) && (oldestMs === null || ms < oldestMs)) {
      oldestMs = ms
      oldestDueAt = iso
    }
  }

  let nextDueAt: string | null = null
  let nextMs: number | null = null
  for (const iso of nextCandidates) {
    const ms = Date.parse(iso)
    if (Number.isFinite(ms) && (nextMs === null || ms < nextMs)) {
      nextMs = ms
      nextDueAt = iso
    }
  }

  return {
    kanaDue: kana.dueCount,
    vocabDue: vocab.dueCount,
    kanjiDue: kanji.dueCount,
    totalDue: kana.dueCount + vocab.dueCount + kanji.dueCount,
    oldestDueAt,
    nextDueAt,
  }
}

export type OverdueAgeFilter =
  | 'all'
  | 'under_1d'
  | 'gte_1d'
  | 'gte_3d'
  | 'gte_7d'
  | 'gte_14d'
  | 'gte_30d'

export type UpcomingWindowFilter = 'all' | 'lte_1d' | 'lte_3d' | 'lte_7d' | 'gt_7d'

const DAY_MS = 24 * 60 * 60 * 1000

export const OVERDUE_AGE_OPTIONS: Array<{ value: OverdueAgeFilter; label: string }> = [
  { value: 'all', label: 'Semua Durasi' },
  { value: 'under_1d', label: 'Baru lewat (< 1 hari)' },
  { value: 'gte_1d', label: 'Lewat ≥ 1 hari' },
  { value: 'gte_3d', label: 'Lewat ≥ 3 hari' },
  { value: 'gte_7d', label: 'Lewat ≥ 7 hari' },
  { value: 'gte_14d', label: 'Lewat ≥ 14 hari' },
  { value: 'gte_30d', label: 'Lewat ≥ 30 hari' },
]

export const UPCOMING_WINDOW_OPTIONS: Array<{ value: UpcomingWindowFilter; label: string }> = [
  { value: 'all', label: 'Semua Jadwal' },
  { value: 'lte_1d', label: '≤ 24 jam lagi' },
  { value: 'lte_3d', label: '≤ 3 hari lagi' },
  { value: 'lte_7d', label: '≤ 7 hari lagi' },
  { value: 'gt_7d', label: '> 7 hari lagi' },
]

export function matchesOverdueAgeFilter(
  oldestDueAt: string | null | undefined,
  filter: OverdueAgeFilter,
  now: number = Date.now(),
): boolean {
  if (filter === 'all') return true
  if (!oldestDueAt) return false
  const dueMs = Date.parse(oldestDueAt)
  if (!Number.isFinite(dueMs)) return false
  const overdueMs = now - dueMs
  if (overdueMs < 0) return false
  switch (filter) {
    case 'under_1d':
      return overdueMs < DAY_MS
    case 'gte_1d':
      return overdueMs >= 1 * DAY_MS
    case 'gte_3d':
      return overdueMs >= 3 * DAY_MS
    case 'gte_7d':
      return overdueMs >= 7 * DAY_MS
    case 'gte_14d':
      return overdueMs >= 14 * DAY_MS
    case 'gte_30d':
      return overdueMs >= 30 * DAY_MS
  }
}

export function matchesUpcomingWindowFilter(
  nextDueAt: string | null | undefined,
  filter: UpcomingWindowFilter,
  now: number = Date.now(),
): boolean {
  if (filter === 'all') return true
  if (!nextDueAt) return false
  const dueMs = Date.parse(nextDueAt)
  if (!Number.isFinite(dueMs)) return false
  const remainMs = dueMs - now
  if (remainMs <= 0) return false
  switch (filter) {
    case 'lte_1d':
      return remainMs <= 1 * DAY_MS
    case 'lte_3d':
      return remainMs <= 3 * DAY_MS
    case 'lte_7d':
      return remainMs <= 7 * DAY_MS
    case 'gt_7d':
      return remainMs > 7 * DAY_MS
  }
}
