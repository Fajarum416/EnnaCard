import { TABLE, YOON_TABLE, type Script } from '../data/kana'
import { computeDueSummary, type DueSummary } from './fsrsReminder'
import { masteryLevel, percent, TOTAL_CARDS } from './mastery'
import { isDue, type CardStat } from './srs'
import { supabase } from './supabase'
import type { ManagedKanjiChapter, ManagedVocabChapter } from './content'
import {
  ALL_LEARNING_MODULES,
  isModuleEnabled,
  type LearningLevel,
  type LearningModule,
} from './learningPreferences'

export type PortalModuleKey = 'hiragana' | 'katakana' | 'vocab' | 'kanji'

export interface ModuleProgressSummary {
  total: number
  learned: number
  mastered: number
  due: number
  pctMastered: number
  pctLearned: number
  chaptersCount: number
  levelChapters: Record<string, number>
}

export interface LastActivityTarget {
  kind: PortalModuleKey
  badge: string
  title: string
  subtitle: string
  to: string
  timestamp: number
}

export interface NextStepTarget {
  kind: PortalModuleKey
  reason: 'continue' | 'next_chapter' | 'next_module'
  tag: string
  badge: string
  title: string
  subtitle: string
  ctaLabel: string
  to: string
}

export interface PortalWeakItem {
  id: string
  kind: PortalModuleKey
  display: string
  subtext: string
  badge: string
  wrongCount: number
  to: string
}

export interface PortalData {
  dueSummary: DueSummary
  modules: Record<PortalModuleKey, ModuleProgressSummary>
  totals: {
    totalLearned: number
    totalMastered: number
    totalItems: number
  }
  lastActivity: LastActivityTarget | null
  nextStep: NextStepTarget | null
  weakItems: PortalWeakItem[]
  localActiveDates: string[]
}

export interface ComputePortalInput {
  kanaStats: Record<string, CardStat>
  vocabStats: Record<string, CardStat>
  kanjiStats: Record<string, CardStat>
  vocabChapters: ManagedVocabChapter[]
  kanjiChapters: ManagedKanjiChapter[]
  enabledModules?: LearningModule[]
  learningLevel?: LearningLevel
  now?: number
}

/** Sapaan waktu Indonesia berdasarkan jam lokal perangkat. */
export function getIndonesianGreeting(date: Date = new Date()): string {
  const hour = date.getHours()
  if (hour >= 4 && hour < 11) return 'Selamat pagi'
  if (hour >= 11 && hour < 15) return 'Selamat siang'
  if (hour >= 15 && hour < 18) return 'Selamat sore'
  return 'Selamat malam'
}

const kanaRomajiCache: Record<Script, Map<string, string>> = {
  hiragana: new Map<string, string>(),
  katakana: new Map<string, string>(),
}

function buildKanaRomajiLookup(script: Script): Map<string, string> {
  const map = kanaRomajiCache[script]
  if (map.size > 0) return map
  for (const col of Object.values(TABLE[script])) {
    for (const cell of col) {
      if (cell) map.set(cell.k, cell.r)
    }
  }
  for (const col of Object.values(YOON_TABLE[script])) {
    for (const cell of col) {
      map.set(cell.k, cell.r)
    }
  }
  return map
}

function resolveActivityTimestamp(stat?: CardStat): number {
  if (!stat) return 0
  return Math.max(stat.lastReviewedAt ?? 0, stat.fsrs?.lastReview ?? 0)
}

interface ChapterCandidate {
  kind: 'vocab' | 'kanji'
  level: string
  chapter: number
  title: string
  total: number
  attempted: number
  unseen: number
  due: number
  latestTs: number
  to: string
}

/**
 * Mengagregasi seluruh progres lokal (Kana, Kosakata, Kanji) untuk Portal Utama
 * secara 100% sinkron & offline-first.
 */
export function computePortalData(input: ComputePortalInput): PortalData {
  const now = input.now ?? Date.now()
  const enabledModules = input.enabledModules ?? ALL_LEARNING_MODULES
  const dueSummary = computeDueSummary({
    kanaStats: input.kanaStats,
    vocabStats: input.vocabStats,
    kanjiStats: input.kanjiStats,
    vocabChapters: input.vocabChapters,
    kanjiChapters: input.kanjiChapters,
    enabledModules,
    now,
  })

  const localDatesSet = new Set<string>()
  const collectDate = (ts: number) => {
    if (ts > 0) {
      localDatesSet.add(new Date(ts).toISOString())
    }
  }

  let lastActivity: LastActivityTarget | null = null
  const considerLastActivity = (candidate: LastActivityTarget | null) => {
    if (!candidate || candidate.timestamp <= 0) return
    if (!lastActivity || candidate.timestamp > lastActivity.timestamp) {
      lastActivity = candidate
    }
  }

  const weakCandidates: Array<PortalWeakItem & { acc: number }> = []

  // 1. Hiragana & Katakana
  const kanaCounts: Record<'hiragana' | 'katakana', { attempted: number; learned: number; mastered: number; due: number; latestTs: number }> = {
    hiragana: { attempted: 0, learned: 0, mastered: 0, due: 0, latestTs: 0 },
    katakana: { attempted: 0, learned: 0, mastered: 0, due: 0, latestTs: 0 },
  }

  for (const [id, stat] of Object.entries(input.kanaStats)) {
    if (!stat || stat.ok + stat.no === 0) continue
    const script: 'hiragana' | 'katakana' | null = id.startsWith('hiragana:')
      ? 'hiragana'
      : id.startsWith('katakana:')
        ? 'katakana'
        : null
    if (!script) continue

    const bucket = kanaCounts[script]
    const box = stat.box ?? 1
    bucket.attempted++
    if (stat.ok > 0) bucket.learned++
    if (masteryLevel({ ok: stat.ok, no: stat.no, box }) === 'mastered') bucket.mastered++
    if (isDue(stat, now)) bucket.due++

    const ts = resolveActivityTimestamp(stat)
    collectDate(ts)
    if (ts > bucket.latestTs) bucket.latestTs = ts

    if (stat.no > 0 && box < 4 && isModuleEnabled(enabledModules, script)) {
      const char = id.slice(script.length + 1)
      const romaji = buildKanaRomajiLookup(script).get(char) ?? ''
      const total = stat.ok + stat.no
      weakCandidates.push({
        id,
        kind: script,
        display: char,
        subtext: romaji ? `/${romaji}/` : script === 'hiragana' ? 'Hiragana' : 'Katakana',
        badge: script === 'hiragana' ? 'Hiragana' : 'Katakana',
        wrongCount: stat.no,
        acc: total > 0 ? stat.ok / total : 0,
        to: `/${script}/flashcard`,
      })
    }
  }

  for (const script of ['hiragana', 'katakana'] as const) {
    if (!isModuleEnabled(enabledModules, script)) continue
    const bucket = kanaCounts[script]
    if (bucket.latestTs > 0) {
      const title = script === 'hiragana' ? 'Latihan Hiragana' : 'Latihan Katakana'
      considerLastActivity({
        kind: script,
        badge: script === 'hiragana' ? 'Hiragana' : 'Katakana',
        title,
        subtitle: `${bucket.mastered}/${TOTAL_CARDS} huruf hafal kuat`,
        to: `/${script}/flashcard`,
        timestamp: bucket.latestTs,
      })
    }
  }

  // 2. Kosakata (hanya bab published)
  let vocabTotal = 0
  let vocabLearned = 0
  let vocabMastered = 0
  let vocabDue = 0
  let vocabChaptersCount = 0
  const vocabLevelChapters: Record<string, number> = { n5: 0, n4: 0 }
  const vocabCandidates: ChapterCandidate[] = []

  for (const ch of input.vocabChapters) {
    if (ch.published === false) continue
    vocabChaptersCount++
    vocabLevelChapters[ch.level] = (vocabLevelChapters[ch.level] ?? 0) + 1
    let chAttempted = 0
    let chLearned = 0
    let chDue = 0
    let chLatestTs = 0

    for (const w of ch.words) {
      vocabTotal++
      const stat = input.vocabStats[w.id]
      if (!stat || stat.ok + stat.no === 0) continue
      chAttempted++
      const box = stat.box ?? 1
      if (stat.ok > 0) {
        vocabLearned++
        chLearned++
      }
      if (box >= 4) vocabMastered++
      if (isDue(stat, now)) {
        vocabDue++
        chDue++
      }

      const ts = resolveActivityTimestamp(stat)
      collectDate(ts)
      if (ts > chLatestTs) chLatestTs = ts

      if (stat.no > 0 && box < 4 && isModuleEnabled(enabledModules, 'vocab')) {
        const total = stat.ok + stat.no
        weakCandidates.push({
          id: `vocab:${w.id}`,
          kind: 'vocab',
          display: w.kanji || w.kana,
          subtext: w.meaning,
          badge: `Kosakata ${ch.level.toUpperCase()} Bab ${ch.chapter}`,
          wrongCount: stat.no,
          acc: total > 0 ? stat.ok / total : 0,
          to: `/vocab/${ch.level}/${ch.chapter}`,
        })
      }
    }

    vocabCandidates.push({
      kind: 'vocab',
      level: ch.level,
      chapter: ch.chapter,
      title: ch.title,
      total: ch.words.length,
      attempted: chAttempted,
      unseen: Math.max(0, ch.words.length - chAttempted),
      due: chDue,
      latestTs: chLatestTs,
      to: `/vocab/${ch.level}/${ch.chapter}`,
    })

    if (chLatestTs > 0 && isModuleEnabled(enabledModules, 'vocab')) {
      considerLastActivity({
        kind: 'vocab',
        badge: `Kosakata ${ch.level.toUpperCase()} · Bab ${ch.chapter}`,
        title: ch.title,
        subtitle: `${chLearned}/${ch.words.length} kosakata dipelajari`,
        to: `/vocab/${ch.level}/${ch.chapter}`,
        timestamp: chLatestTs,
      })
    }
  }

  // 3. Kanji (hanya bab published)
  let kanjiTotal = 0
  let kanjiLearned = 0
  let kanjiMastered = 0
  let kanjiDue = 0
  let kanjiChaptersCount = 0
  const kanjiLevelChapters: Record<string, number> = { n5: 0, n4: 0, jft: 0 }
  const kanjiCandidates: ChapterCandidate[] = []

  for (const ch of input.kanjiChapters) {
    if (ch.published === false) continue
    kanjiChaptersCount++
    kanjiLevelChapters[ch.level] = (kanjiLevelChapters[ch.level] ?? 0) + 1
    let chAttempted = 0
    let chLearned = 0
    let chDue = 0
    let chLatestTs = 0

    for (const item of ch.items) {
      kanjiTotal++
      const stat = input.kanjiStats[item.id]
      if (!stat || stat.ok + stat.no === 0) continue
      chAttempted++
      const box = stat.box ?? 1
      if (stat.ok > 0) {
        kanjiLearned++
        chLearned++
      }
      if (box >= 4) kanjiMastered++
      if (isDue(stat, now)) {
        kanjiDue++
        chDue++
      }

      const ts = resolveActivityTimestamp(stat)
      collectDate(ts)
      if (ts > chLatestTs) chLatestTs = ts

      if (stat.no > 0 && box < 4 && isModuleEnabled(enabledModules, 'kanji')) {
        const total = stat.ok + stat.no
        weakCandidates.push({
          id: `kanji:${item.id}`,
          kind: 'kanji',
          display: item.kanji,
          subtext: item.meaning,
          badge: `Kanji ${ch.level.toUpperCase()} Bab ${ch.chapter}`,
          wrongCount: stat.no,
          acc: total > 0 ? stat.ok / total : 0,
          to: `/kanji/${ch.level}/${ch.chapter}`,
        })
      }
    }

    kanjiCandidates.push({
      kind: 'kanji',
      level: ch.level,
      chapter: ch.chapter,
      title: ch.title,
      total: ch.items.length,
      attempted: chAttempted,
      unseen: Math.max(0, ch.items.length - chAttempted),
      due: chDue,
      latestTs: chLatestTs,
      to: `/kanji/${ch.level}/${ch.chapter}`,
    })

    if (chLatestTs > 0 && isModuleEnabled(enabledModules, 'kanji')) {
      considerLastActivity({
        kind: 'kanji',
        badge: `Kanji ${ch.level.toUpperCase()} · Bab ${ch.chapter}`,
        title: ch.title,
        subtitle: `${chLearned}/${ch.items.length} kanji dipelajari`,
        to: `/kanji/${ch.level}/${ch.chapter}`,
        timestamp: chLatestTs,
      })
    }
  }

  weakCandidates.sort((a, b) => {
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount
    return a.acc - b.acc
  })

  const weakItems: PortalWeakItem[] = weakCandidates.slice(0, 5).map(({ acc: _acc, ...rest }) => rest)

  const hira = kanaCounts.hiragana
  const kata = kanaCounts.katakana

  const modules: Record<PortalModuleKey, ModuleProgressSummary> = {
    hiragana: {
      total: TOTAL_CARDS,
      learned: hira.learned,
      mastered: hira.mastered,
      due: hira.due,
      pctMastered: percent(hira.mastered, TOTAL_CARDS),
      pctLearned: percent(hira.learned, TOTAL_CARDS),
      chaptersCount: 0,
      levelChapters: {},
    },
    katakana: {
      total: TOTAL_CARDS,
      learned: kata.learned,
      mastered: kata.mastered,
      due: kata.due,
      pctMastered: percent(kata.mastered, TOTAL_CARDS),
      pctLearned: percent(kata.learned, TOTAL_CARDS),
      chaptersCount: 0,
      levelChapters: {},
    },
    vocab: {
      total: vocabTotal,
      learned: vocabLearned,
      mastered: vocabMastered,
      due: vocabDue,
      pctMastered: percent(vocabMastered, vocabTotal),
      pctLearned: percent(vocabLearned, vocabTotal),
      chaptersCount: vocabChaptersCount,
      levelChapters: vocabLevelChapters,
    },
    kanji: {
      total: kanjiTotal,
      learned: kanjiLearned,
      mastered: kanjiMastered,
      due: kanjiDue,
      pctMastered: percent(kanjiMastered, kanjiTotal),
      pctLearned: percent(kanjiLearned, kanjiTotal),
      chaptersCount: kanjiChaptersCount,
      levelChapters: kanjiLevelChapters,
    },
  }

  const nextStep = computeNextStep({
    lastActivity,
    kanaCounts,
    vocabCandidates,
    kanjiCandidates,
    enabledModules,
    learningLevel: input.learningLevel,
  })

  const includeHira = isModuleEnabled(enabledModules, 'hiragana')
  const includeKata = isModuleEnabled(enabledModules, 'katakana')
  const includeVocab = isModuleEnabled(enabledModules, 'vocab')
  const includeKanji = isModuleEnabled(enabledModules, 'kanji')

  return {
    dueSummary,
    modules,
    totals: {
      totalLearned:
        (includeHira ? hira.learned : 0) +
        (includeKata ? kata.learned : 0) +
        (includeVocab ? vocabLearned : 0) +
        (includeKanji ? kanjiLearned : 0),
      totalMastered:
        (includeHira ? hira.mastered : 0) +
        (includeKata ? kata.mastered : 0) +
        (includeVocab ? vocabMastered : 0) +
        (includeKanji ? kanjiMastered : 0),
      totalItems:
        (includeHira ? TOTAL_CARDS : 0) +
        (includeKata ? TOTAL_CARDS : 0) +
        (includeVocab ? vocabTotal : 0) +
        (includeKanji ? kanjiTotal : 0),
    },
    lastActivity,
    nextStep,
    weakItems,
    localActiveDates: Array.from(localDatesSet),
  }
}

function toChapterTarget(
  ch: ChapterCandidate,
  reason: NextStepTarget['reason'],
): NextStepTarget {
  const noun = ch.kind === 'vocab' ? 'kosakata' : 'kanji'
  const moduleName = ch.kind === 'vocab' ? 'Kosakata' : 'Kanji'
  return {
    kind: ch.kind,
    reason,
    tag:
      reason === 'continue'
        ? 'Lanjutkan Bab'
        : reason === 'next_chapter'
          ? 'Bab Berikutnya'
          : 'Materi Lainnya',
    badge: `${moduleName} ${ch.level.toUpperCase()} · Bab ${ch.chapter}`,
    title: ch.title,
    subtitle: `${ch.unseen} ${noun} baru siap dipelajari (${ch.attempted}/${ch.total} selesai)`,
    ctaLabel: reason === 'continue' ? 'Lanjutkan Bab' : 'Mulai Bab Baru',
    to: ch.to,
  }
}

function toKanaTarget(
  script: 'hiragana' | 'katakana',
  attempted: number,
  reason: NextStepTarget['reason'],
): NextStepTarget {
  const name = script === 'hiragana' ? 'Hiragana' : 'Katakana'
  const unseen = Math.max(0, TOTAL_CARDS - attempted)
  return {
    kind: script,
    reason,
    tag: reason === 'continue' ? 'Lanjutkan Aksara' : 'Materi Lainnya',
    badge: script === 'hiragana' ? 'Aksara Hiragana' : 'Aksara Katakana',
    title: `Belajar Huruf ${name}`,
    subtitle: `${unseen} huruf baru belum dicoba (${attempted}/${TOTAL_CARDS})`,
    ctaLabel: reason === 'continue' ? `Lanjutkan ${name}` : `Mulai ${name}`,
    to: `/${script}/flashcard`,
  }
}

function findNextChapterInList(
  list: ChapterCandidate[],
  afterTo?: string,
  preferredLevel?: LearningLevel,
): ChapterCandidate | undefined {
  if (afterTo) {
    const idx = list.findIndex((c) => c.to === afterTo)
    if (idx >= 0) {
      const after = list.slice(idx + 1).find((c) => c.unseen > 0)
      if (after) return after
    }
  }
  if (preferredLevel && preferredLevel !== 'beginner') {
    const preferred = list.find((c) => c.level === preferredLevel && c.unseen > 0)
    if (preferred) return preferred
  }
  return list.find((c) => c.unseen > 0)
}

function computeNextStep(params: {
  lastActivity: LastActivityTarget | null
  kanaCounts: Record<'hiragana' | 'katakana', { attempted: number; learned: number; mastered: number; due: number; latestTs: number }>
  vocabCandidates: ChapterCandidate[]
  kanjiCandidates: ChapterCandidate[]
  enabledModules: LearningModule[]
  learningLevel?: LearningLevel
}): NextStepTarget | null {
  const { lastActivity, kanaCounts, vocabCandidates, kanjiCandidates, enabledModules, learningLevel } = params
  if (!lastActivity) return null

  const findNextModuleTarget = (skipKind?: PortalModuleKey): NextStepTarget | null => {
    if (skipKind !== 'hiragana' && isModuleEnabled(enabledModules, 'hiragana') && kanaCounts.hiragana.attempted < TOTAL_CARDS) {
      return toKanaTarget('hiragana', kanaCounts.hiragana.attempted, 'next_module')
    }
    if (skipKind !== 'katakana' && isModuleEnabled(enabledModules, 'katakana') && kanaCounts.katakana.attempted < TOTAL_CARDS) {
      return toKanaTarget('katakana', kanaCounts.katakana.attempted, 'next_module')
    }
    if (skipKind !== 'vocab' && isModuleEnabled(enabledModules, 'vocab')) {
      const nextVocab = findNextChapterInList(vocabCandidates, undefined, learningLevel)
      if (nextVocab) return toChapterTarget(nextVocab, 'next_module')
    }
    if (skipKind !== 'kanji' && isModuleEnabled(enabledModules, 'kanji')) {
      const nextKanji = findNextChapterInList(kanjiCandidates, undefined, learningLevel)
      if (nextKanji) return toChapterTarget(nextKanji, 'next_module')
    }
    return null
  }

  if (lastActivity.kind === 'hiragana' || lastActivity.kind === 'katakana') {
    const bucket = kanaCounts[lastActivity.kind]
    if (bucket.attempted < TOTAL_CARDS) {
      return toKanaTarget(lastActivity.kind, bucket.attempted, 'continue')
    }
    return findNextModuleTarget(lastActivity.kind)
  }

  const list = lastActivity.kind === 'vocab' ? vocabCandidates : kanjiCandidates
  const current = list.find((c) => c.to === lastActivity.to)
  if (current && current.unseen > 0) {
    return toChapterTarget(current, 'continue')
  }

  const nextChapter = findNextChapterInList(list, lastActivity.to)
  if (nextChapter) {
    return toChapterTarget(nextChapter, 'next_chapter')
  }

  return findNextModuleTarget(lastActivity.kind)
}

/**
 * Mengambil tanggal sesi terakhir dari Supabase (hanya kolom `started_at`)
 * untuk menghitung streak harian lintas perangkat tanpa beban kueri berat.
 */
export async function fetchUserSessionDates(userId: string): Promise<string[]> {
  if (!supabase || !userId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return []
  }

  try {
    const [kanaRes, vocabRes, kanjiRes] = await Promise.all([
      supabase
        .from('study_sessions')
        .select('started_at')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .limit(60),
      supabase
        .from('vocab_sessions')
        .select('started_at')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .limit(60),
      supabase
        .from('kanji_sessions')
        .select('started_at')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .limit(60),
    ])

    const dates: string[] = []
    for (const res of [kanaRes, vocabRes, kanjiRes]) {
      if (!res.error && Array.isArray(res.data)) {
        for (const row of res.data) {
          if (typeof row.started_at === 'string') dates.push(row.started_at)
        }
      }
    }
    return dates
  } catch {
    return []
  }
}
