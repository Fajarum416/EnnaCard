import type { ManagedKanjiChapter, ManagedVocabChapter } from './content'
import type { UserDueSummary } from './adminDue'

export type MistakeModuleTab = 'all' | 'kana' | 'vocab' | 'kanji'

export interface KanaMistakeStat {
  kana_id: string
  wrong: number
  correct: number
}

export interface VocabMistakeStat {
  word_id: string
  level?: string | null
  chapter?: number | null
  wrong: number
  correct: number
}

export interface KanjiMistakeStat {
  kanji_id: string
  level?: string | null
  chapter?: number | null
  wrong: number
  correct: number
}

export interface ModuleSessions7d {
  kana: number
  vocab: number
  kanji: number
}

export interface ResolvedMistakeItem {
  key: string
  module: 'kana' | 'vocab' | 'kanji'
  itemId: string
  glyph: string
  title: string
  subtitle: string
  wrong: number
  correct: number
  errorRatePct: number
}

export interface AdminUserSummaryInput {
  disabled: boolean
  role: 'user' | 'admin'
  hiraganaPct: number
  katakanaPct: number
  vocabMastered: number
  kanjiMastered: number
  due: UserDueSummary
}

export interface AdminModuleSummary {
  kana: {
    avgHiraganaPct: number
    avgKatakanaPct: number
    dueCards: number
    sessions7d: number
  }
  vocab: {
    chapterCount: number
    wordCount: number
    totalMastered: number
    dueCards: number
    sessions7d: number
  }
  kanji: {
    chapterCount: number
    itemCount: number
    totalMastered: number
    dueCards: number
    sessions7d: number
  }
}

function calcErrorRate(wrong: number, correct: number): number {
  const total = wrong + correct
  return total > 0 ? Math.round((wrong / total) * 100) : 0
}

/**
 * Mengagregasi baris mentah `vocab_progress` menjadi Top N kesalahan Kosakata
 * (digunakan sebagai fallback otomatis bila RPC `admin_overview` v2 belum dimigrasikan).
 */
export function aggregateVocabMistakes(
  rows: Array<{ word_id: string; level?: string | null; chapter?: number | null; ok: number; no: number }>,
  limit: number = 10,
): VocabMistakeStat[] {
  const map = new Map<string, VocabMistakeStat>()
  for (const r of rows) {
    if (!r.word_id) continue
    const prev = map.get(r.word_id)
    if (prev) {
      prev.wrong += Number(r.no) || 0
      prev.correct += Number(r.ok) || 0
      if (!prev.level && r.level) prev.level = r.level
      if (!prev.chapter && r.chapter) prev.chapter = r.chapter
    } else {
      map.set(r.word_id, {
        word_id: r.word_id,
        level: r.level ?? null,
        chapter: r.chapter ?? null,
        wrong: Number(r.no) || 0,
        correct: Number(r.ok) || 0,
      })
    }
  }
  return Array.from(map.values())
    .filter((item) => item.wrong > 0)
    .sort((a, b) => (b.wrong !== a.wrong ? b.wrong - a.wrong : a.word_id.localeCompare(b.word_id)))
    .slice(0, limit)
}

/**
 * Mengagregasi baris mentah `kanji_progress` menjadi Top N kesalahan Kanji
 * (digunakan sebagai fallback otomatis bila RPC `admin_overview` v2 belum dimigrasikan).
 */
export function aggregateKanjiMistakes(
  rows: Array<{ kanji_id: string; level?: string | null; chapter?: number | null; ok: number; no: number }>,
  limit: number = 10,
): KanjiMistakeStat[] {
  const map = new Map<string, KanjiMistakeStat>()
  for (const r of rows) {
    if (!r.kanji_id) continue
    const prev = map.get(r.kanji_id)
    if (prev) {
      prev.wrong += Number(r.no) || 0
      prev.correct += Number(r.ok) || 0
      if (!prev.level && r.level) prev.level = r.level
      if (!prev.chapter && r.chapter) prev.chapter = r.chapter
    } else {
      map.set(r.kanji_id, {
        kanji_id: r.kanji_id,
        level: r.level ?? null,
        chapter: r.chapter ?? null,
        wrong: Number(r.no) || 0,
        correct: Number(r.ok) || 0,
      })
    }
  }
  return Array.from(map.values())
    .filter((item) => item.wrong > 0)
    .sort((a, b) => (b.wrong !== a.wrong ? b.wrong - a.wrong : a.kanji_id.localeCompare(b.kanji_id)))
    .slice(0, limit)
}

/**
 * Menggabungkan dan menerjemahkan daftar kesalahan Kana, Kosakata, dan Kanji
 * menjadi item siap tampil lengkap dengan huruf Jepang, arti, dan label bab.
 */
export function resolveOverviewMistakes(params: {
  tab: MistakeModuleTab
  kanaMistakes: KanaMistakeStat[]
  vocabMistakes: VocabMistakeStat[]
  kanjiMistakes: KanjiMistakeStat[]
  vocabChapters: ManagedVocabChapter[]
  kanjiChapters: ManagedKanjiChapter[]
  limit?: number
}): ResolvedMistakeItem[] {
  const {
    tab,
    kanaMistakes,
    vocabMistakes,
    kanjiMistakes,
    vocabChapters,
    kanjiChapters,
    limit = 10,
  } = params

  const vocabLookup = new Map<
    string,
    { kanji?: string; kana: string; meaning: string; level: string; chapter: number }
  >()
  for (const ch of vocabChapters) {
    for (const w of ch.words) {
      vocabLookup.set(w.id, {
        kanji: w.kanji,
        kana: w.kana,
        meaning: w.meaning,
        level: ch.level.toUpperCase(),
        chapter: ch.chapter,
      })
    }
  }

  const kanjiLookup = new Map<
    string,
    { kanji: string; meaning: string; onyomi: string; kunyomi: string; level: string; chapter: number }
  >()
  for (const ch of kanjiChapters) {
    for (const k of ch.items) {
      kanjiLookup.set(k.id, {
        kanji: k.kanji,
        meaning: k.meaning,
        onyomi: k.onyomi,
        kunyomi: k.kunyomi,
        level: ch.level.toUpperCase(),
        chapter: ch.chapter,
      })
    }
  }

  const resolvedKana: ResolvedMistakeItem[] = kanaMistakes.map((m) => {
    const [rawScript, rawChar] = m.kana_id.split(':')
    const scriptLabel =
      rawScript === 'hiragana' ? 'Hiragana' : rawScript === 'katakana' ? 'Katakana' : rawScript || 'Kana'
    return {
      key: `kana:${m.kana_id}`,
      module: 'kana',
      itemId: m.kana_id,
      glyph: rawChar || m.kana_id,
      title: scriptLabel,
      subtitle: 'Huruf Kana',
      wrong: m.wrong,
      correct: m.correct,
      errorRatePct: calcErrorRate(m.wrong, m.correct),
    }
  })

  const resolvedVocab: ResolvedMistakeItem[] = vocabMistakes.map((m) => {
    const meta = vocabLookup.get(m.word_id)
    const lvl = meta?.level ?? (m.level ? String(m.level).toUpperCase() : 'N5')
    const ch = meta?.chapter ?? m.chapter ?? 1
    const primary = meta?.kanji || meta?.kana || '語'
    const title = meta
      ? meta.kanji
        ? `${meta.kana} — ${meta.meaning}`
        : meta.meaning
      : m.word_id
    return {
      key: `vocab:${m.word_id}`,
      module: 'vocab',
      itemId: m.word_id,
      glyph: primary,
      title,
      subtitle: `Kosakata ${lvl} · Bab ${ch}`,
      wrong: m.wrong,
      correct: m.correct,
      errorRatePct: calcErrorRate(m.wrong, m.correct),
    }
  })

  const resolvedKanji: ResolvedMistakeItem[] = kanjiMistakes.map((m) => {
    const meta = kanjiLookup.get(m.kanji_id)
    const lvl = meta?.level ?? (m.level ? String(m.level).toUpperCase() : 'N5')
    const ch = meta?.chapter ?? m.chapter ?? 1
    const reading =
      meta && meta.kunyomi && meta.kunyomi !== '-'
        ? meta.kunyomi.split(' ')[0]
        : meta && meta.onyomi && meta.onyomi !== '-'
          ? meta.onyomi.split(' ')[0]
          : ''
    const title = meta ? (reading ? `${meta.meaning} (${reading})` : meta.meaning) : m.kanji_id
    return {
      key: `kanji:${m.kanji_id}`,
      module: 'kanji',
      itemId: m.kanji_id,
      glyph: meta?.kanji || '漢',
      title,
      subtitle: `Kanji ${lvl} · Bab ${ch}`,
      wrong: m.wrong,
      correct: m.correct,
      errorRatePct: calcErrorRate(m.wrong, m.correct),
    }
  })

  const pool =
    tab === 'kana'
      ? resolvedKana
      : tab === 'vocab'
        ? resolvedVocab
        : tab === 'kanji'
          ? resolvedKanji
          : [...resolvedKana, ...resolvedVocab, ...resolvedKanji]

  return pool
    .sort((a, b) =>
      b.wrong !== a.wrong
        ? b.wrong - a.wrong
        : b.errorRatePct !== a.errorRatePct
          ? b.errorRatePct - a.errorRatePct
          : a.key.localeCompare(b.key),
    )
    .slice(0, limit)
}

/**
 * Menghitung ringkasan metrik untuk 3 kartu modul (Kana, Kosakata, Kanji) pada halaman Ringkasan Admin.
 */
export function summarizeAdminModules(params: {
  users: AdminUserSummaryInput[]
  vocabChapters: ManagedVocabChapter[]
  kanjiChapters: ManagedKanjiChapter[]
  sessions7d: ModuleSessions7d
}): AdminModuleSummary {
  const { users, vocabChapters, kanjiChapters, sessions7d } = params
  const activeUsers = users.filter((u) => !u.disabled)
  const studentOnly = activeUsers.filter((u) => u.role !== 'admin')
  const avgBasis = studentOnly.length > 0 ? studentOnly : activeUsers

  const avgHiraganaPct =
    avgBasis.length > 0
      ? Math.round(avgBasis.reduce((sum, u) => sum + u.hiraganaPct, 0) / avgBasis.length)
      : 0
  const avgKatakanaPct =
    avgBasis.length > 0
      ? Math.round(avgBasis.reduce((sum, u) => sum + u.katakanaPct, 0) / avgBasis.length)
      : 0

  let kanaDue = 0
  let vocabDue = 0
  let kanjiDue = 0
  let totalVocabMastered = 0
  let totalKanjiMastered = 0

  for (const u of activeUsers) {
    kanaDue += u.due.kanaDue
    vocabDue += u.due.vocabDue
    kanjiDue += u.due.kanjiDue
    totalVocabMastered += u.vocabMastered
    totalKanjiMastered += u.kanjiMastered
  }

  const publishedVocab = vocabChapters.filter((c) => c.published !== false)
  const publishedKanji = kanjiChapters.filter((c) => c.published !== false)

  return {
    kana: {
      avgHiraganaPct,
      avgKatakanaPct,
      dueCards: kanaDue,
      sessions7d: sessions7d.kana,
    },
    vocab: {
      chapterCount: publishedVocab.length,
      wordCount: publishedVocab.reduce((acc, ch) => acc + ch.words.length, 0),
      totalMastered: totalVocabMastered,
      dueCards: vocabDue,
      sessions7d: sessions7d.vocab,
    },
    kanji: {
      chapterCount: publishedKanji.length,
      itemCount: publishedKanji.reduce((acc, ch) => acc + ch.items.length, 0),
      totalMastered: totalKanjiMastered,
      dueCards: kanjiDue,
      sessions7d: sessions7d.kanji,
    },
  }
}
