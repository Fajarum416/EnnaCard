import { isDue, sortDeckBySRS, type CardStat, type ReviewRating } from './srs'

export interface QueueAdvanceResult<T> {
  nextQueue: T[]
  nextIndex: number
  isComplete: boolean
}

/**
 * Memfilter kartu yang baru atau sudah jatuh tempo (`isDue`) lalu mengurutkannya
 * menggunakan prioritas FSRS-7 (`sortDeckBySRS`).
 */
export function buildDueFlashcardQueue<T extends { id: string }>(
  items: T[],
  stats: Record<string, CardStat>,
  now: number = Date.now(),
  rng: () => number = Math.random,
  onlyLearnedDue: boolean = false,
): T[] {
  const dueItems = items.filter((item) => {
    const stat = stats[item.id]
    if (onlyLearnedDue && (!stat || stat.ok + stat.no === 0)) {
      return false
    }
    return isDue(stat, now)
  })
  return sortDeckBySRS(dueItems, stats, now, rng)
}

/**
 * Menghitung jumlah kartu yang sudah pernah dipelajari (`ok + no > 0`)
 * dan saat ini sudah jatuh tempo (`isDue`) untuk kebutuhan banner Soft Nudge.
 */
export function countLearnedDueItems<T extends { id: string }>(
  items: T[],
  stats: Record<string, CardStat>,
  now: number = Date.now(),
): number {
  let count = 0
  for (const item of items) {
    const stat = stats[item.id]
    if (!stat || stat.ok + stat.no === 0) continue
    if (isDue(stat, now)) count++
  }
  return count
}

/**
 * Memajukan antrean sesi Flashcard FSRS setelah siswa memilih rating:
 * - `again` (Lupa): menyelipkan kartu kembali ke antrean (`reinsertOffset` posisi ke depan)
 *   agar diulang di sesi yang sama sampai siswa ingat.
 * - `hard` / `good` / `easy`: mengeluarkan kartu dari antrean sesi saat ini.
 */
export function advanceFlashcardQueue<T>(
  queue: T[],
  currentIndex: number,
  rating: ReviewRating,
  reinsertOffset: number = 3,
): QueueAdvanceResult<T> {
  if (queue.length === 0) {
    return { nextQueue: [], nextIndex: 0, isComplete: true }
  }

  const safeIndex = Math.max(0, Math.min(queue.length - 1, currentIndex))
  const currentItem = queue[safeIndex]
  const remaining = [...queue.slice(0, safeIndex), ...queue.slice(safeIndex + 1)]

  if (rating === 'again') {
    const insertAt = Math.min(remaining.length, safeIndex + Math.max(1, reinsertOffset))
    const nextQueue = [
      ...remaining.slice(0, insertAt),
      currentItem,
      ...remaining.slice(insertAt),
    ]
    const nextIndex = safeIndex < nextQueue.length ? safeIndex : 0
    return {
      nextQueue,
      nextIndex,
      isComplete: false,
    }
  }

  if (remaining.length === 0) {
    return {
      nextQueue: [],
      nextIndex: 0,
      isComplete: true,
    }
  }

  const nextIndex = safeIndex < remaining.length ? safeIndex : 0
  return {
    nextQueue: remaining,
    nextIndex,
    isComplete: false,
  }
}
