import { formatIntervalLabel } from './fsrs'
import { ALL_LEARNING_MODULES, type LearningModule } from './learningPreferences'
import { isDue, type CardStat } from './srs'
import type { ManagedKanjiChapter, ManagedVocabChapter } from './content'

export interface DueTarget {
  kind: 'vocab' | 'kanji' | 'kana'
  label: string
  to: string
  dueCount: number
}

export interface DueSummary {
  totalDue: number
  primaryTarget: DueTarget | null
  targets: DueTarget[]
  nextFutureDueAt: number | null
  nextFutureTarget: DueTarget | null
}

export interface NextDueInfo {
  dueAt: number
  label: string
}

export interface ComputeDueInput {
  kanaStats: Record<string, CardStat>
  vocabStats: Record<string, CardStat>
  kanjiStats: Record<string, CardStat>
  vocabChapters: ManagedVocabChapter[]
  kanjiChapters: ManagedKanjiChapter[]
  enabledModules?: LearningModule[]
  now?: number
}

/**
 * Mencari jadwal review terdekat di masa depan dari daftar item pada sebuah bab.
 */
export function getNextDueInfo<T extends { id: string }>(
  items: T[],
  stats: Record<string, CardStat>,
  now: number = Date.now(),
): NextDueInfo | null {
  let earliestDue: number | null = null

  for (const item of items) {
    const stat = stats[item.id]
    const dueAt = stat?.fsrs?.due
    if (dueAt !== undefined && dueAt > now) {
      if (earliestDue === null || dueAt < earliestDue) {
        earliestDue = dueAt
      }
    }
  }

  if (earliestDue === null) return null

  return {
    dueAt: earliestDue,
    label: formatIntervalLabel(earliestDue - now),
  }
}

/**
 * Menghitung ringkasan kartu yang sudah pernah dipelajari dan kini jatuh tempo (`isDue`),
 * menentukan target Kuis / Latihan utama (dengan kartu jatuh tempo terbanyak), serta
 * mencari jadwal jatuh tempo terdekat di masa depan untuk pengingat Android.
 */
export function computeDueSummary(input: ComputeDueInput): DueSummary {
  const now = input.now ?? Date.now()
  const enabled = new Set<LearningModule>(
    input.enabledModules && input.enabledModules.length > 0 ? input.enabledModules : ALL_LEARNING_MODULES,
  )
  const targets: DueTarget[] = []
  let totalDue = 0
  let nextFutureDueAt: number | null = null
  let nextFutureTarget: DueTarget | null = null

  const considerFutureCandidate = (dueAt: number | undefined, candidate: DueTarget) => {
    if (dueAt === undefined || dueAt <= now) return
    if (nextFutureDueAt === null || dueAt < nextFutureDueAt) {
      nextFutureDueAt = dueAt
      nextFutureTarget = candidate
    }
  }

  // 1. Cek Kosakata per bab (hanya bab published) -> arahkan ke Flashcard FSRS Kosakata
  if (enabled.has('vocab')) {
    for (const ch of input.vocabChapters) {
      if (ch.published === false) continue
      let dueCount = 0
      const label = `Kosakata ${ch.level.toUpperCase()} Bab ${ch.chapter}`
      const to = `/vocab/${ch.level}/${ch.chapter}?due=1`
      for (const w of ch.words) {
        const stat = input.vocabStats[w.id]
        if (!stat || stat.ok + stat.no === 0) continue
        if (isDue(stat, now)) {
          dueCount++
        } else {
          considerFutureCandidate(stat.fsrs?.due, { kind: 'vocab', label, to, dueCount: 1 })
        }
      }
      if (dueCount > 0) {
        totalDue += dueCount
        targets.push({
          kind: 'vocab',
          label,
          to,
          dueCount,
        })
      }
    }
  }

  // 2. Cek Kanji per bab (hanya bab published) -> arahkan ke tab Kuis (?mode=quiz)
  if (enabled.has('kanji')) {
    for (const ch of input.kanjiChapters) {
      if (ch.published === false) continue
      let dueCount = 0
      const label = `Kanji ${ch.level.toUpperCase()} Bab ${ch.chapter}`
      const to = `/kanji/${ch.level}/${ch.chapter}?mode=quiz&due=1`
      for (const item of ch.items) {
        const stat = input.kanjiStats[item.id]
        if (!stat || stat.ok + stat.no === 0) continue
        if (isDue(stat, now)) {
          dueCount++
        } else {
          considerFutureCandidate(stat.fsrs?.due, { kind: 'kanji', label, to, dueCount: 1 })
        }
      }
      if (dueCount > 0) {
        totalDue += dueCount
        targets.push({
          kind: 'kanji',
          label,
          to,
          dueCount,
        })
      }
    }
  }

  // 3. Cek Hiragana & Katakana -> arahkan ke halaman latihan Kana
  let hiraDue = 0
  let kataDue = 0
  if (enabled.has('hiragana') || enabled.has('katakana')) {
    for (const [id, stat] of Object.entries(input.kanaStats)) {
      if (!stat || stat.ok + stat.no === 0) continue
      const isHira = id.startsWith('hiragana:') && enabled.has('hiragana')
      const isKata = id.startsWith('katakana:') && enabled.has('katakana')
      if (!isHira && !isKata) continue
      if (isDue(stat, now)) {
        if (isHira) hiraDue++
        else kataDue++
      } else {
        considerFutureCandidate(stat.fsrs?.due, {
          kind: 'kana',
          label: isHira ? 'Latihan Hiragana' : 'Latihan Katakana',
          to: isHira ? '/practice/hiragana?due=1' : '/practice/katakana?due=1',
          dueCount: 1,
        })
      }
    }
  }
  if (hiraDue > 0) {
    totalDue += hiraDue
    targets.push({
      kind: 'kana',
      label: 'Latihan Hiragana',
      to: '/practice/hiragana?due=1',
      dueCount: hiraDue,
    })
  }
  if (kataDue > 0) {
    totalDue += kataDue
    targets.push({
      kind: 'kana',
      label: 'Latihan Katakana',
      to: '/practice/katakana?due=1',
      dueCount: kataDue,
    })
  }

  targets.sort((a, b) => b.dueCount - a.dueCount)
  const primaryTarget = targets[0] ?? null

  return {
    totalDue,
    primaryTarget,
    targets,
    nextFutureDueAt,
    nextFutureTarget,
  }
}
