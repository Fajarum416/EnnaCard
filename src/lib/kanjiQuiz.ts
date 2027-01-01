import type { KanjiExample, KanjiItem } from '../data/kanji/types'

export type KanjiQuizStage = 'match' | 'choice' | 'compound'
export type KanjiChoiceDirection = 'kanji_to_meaning' | 'meaning_to_kanji' | 'kanji_to_reading'

export const KANJI_CHOICE_DIRECTION_LABELS: Record<KanjiChoiceDirection, string> = {
  kanji_to_meaning: 'Kanji → Arti',
  meaning_to_kanji: 'Arti → Kanji',
  kanji_to_reading: 'Kanji → Bacaan',
}

export interface KanjiMatchRound {
  targets: KanjiItem[]
  draggables: KanjiItem[]
}

export interface KanjiTileOption {
  id: string
  char: string
}

export interface KanjiCompoundQuestion {
  id: string
  sourceItem: KanjiItem
  example: KanjiExample
  targetChars: string[]
  bankTiles: KanjiTileOption[]
}

export interface KanjiQuizPlan {
  stages: KanjiQuizStage[]
  matchRounds: KanjiMatchRound[]
  choiceItems: KanjiItem[]
  compoundQuestions: KanjiCompoundQuestion[]
}

const FALLBACK_DISTRACTOR_KANJI = ['日', '月', '火', '水', '木', '金', '土', '山', '川', '人', '口', '大', '小', '中']

function shuffleArray<T>(input: T[], rng: () => number = Math.random): T[] {
  const arr = [...input]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function getKanjiDisplayReading(item: KanjiItem): string {
  const kun = item.kunyomi?.trim()
  const on = item.onyomi?.trim()
  if (kun && kun !== '-') return kun
  if (on && on !== '-') return on
  return ''
}

function getKanjiChoiceOptionKey(item: KanjiItem, direction: KanjiChoiceDirection): string {
  if (direction === 'meaning_to_kanji') {
    return item.kanji.trim().toLowerCase()
  }
  if (direction === 'kanji_to_reading') {
    return getKanjiDisplayReading(item).toLowerCase()
  }
  return item.meaning.trim().toLowerCase()
}

/**
 * Memilih arah soal pilihan ganda Kanji secara bervariasi:
 * - `kanji_to_meaning` & `meaning_to_kanji` selalu tersedia.
 * - `kanji_to_reading` dipakai hanya jika item memiliki bacaan & bab punya >= 4 bacaan unik.
 */
export function pickKanjiChoiceDirection(
  target: KanjiItem,
  pool: KanjiItem[],
  index: number,
): KanjiChoiceDirection {
  const targetReading = getKanjiDisplayReading(target)
  const uniqueReadings = new Set(pool.map(getKanjiDisplayReading).filter(Boolean)).size

  const available: KanjiChoiceDirection[] = ['kanji_to_meaning', 'meaning_to_kanji']
  if (targetReading && uniqueReadings >= 4) {
    available.push('kanji_to_reading')
  }

  return available[Math.abs(index) % available.length]
}

/**
 * Menghasilkan daftar opsi pilihan ganda Kanji (1 jawaban benar + pengecoh unik sesuai arah soal)
 * yang sudah diacak posisinya.
 */
export function generateKanjiQuizOptions(
  target: KanjiItem,
  pool: KanjiItem[],
  count: number = 4,
  rng: () => number = Math.random,
  direction: KanjiChoiceDirection = 'kanji_to_meaning',
): KanjiItem[] {
  const distractors: KanjiItem[] = []
  const seenKeys = new Set<string>([getKanjiChoiceOptionKey(target, direction)])

  const candidates = shuffleArray(
    pool.filter((k) => k.id !== target.id),
    rng,
  )

  for (const item of candidates) {
    if (distractors.length >= count - 1) break
    const key = getKanjiChoiceOptionKey(item, direction)
    if (!key || seenKeys.has(key)) continue
    seenKeys.add(key)
    distractors.push(item)
  }

  return shuffleArray([target, ...distractors], rng)
}

/**
 * Membagi deck Kanji menjadi papan-papan cocokkan (default 4 per papan).
 * Menghindari sisa papan hanya 1 item dengan menyeimbangkan dua papan terakhir.
 */
export function buildMatchRounds(
  items: KanjiItem[],
  boardSize: number = 4,
  rng: () => number = Math.random,
): KanjiMatchRound[] {
  if (items.length < 2) return []
  const size = Math.max(2, boardSize)
  const chunks: KanjiItem[][] = []

  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }

  if (chunks.length >= 2 && chunks[chunks.length - 1].length === 1) {
    const last = chunks.pop()!
    const prev = chunks[chunks.length - 1]
    if (prev.length >= 3) {
      const moved = prev.pop()!
      chunks.push([moved, ...last])
    } else {
      prev.push(...last)
    }
  }

  return chunks.map((chunk) => ({
    targets: shuffleArray(chunk, rng),
    draggables: shuffleArray(chunk, rng),
  }))
}

function getPrimaryReading(item: KanjiItem): string {
  if (item.kunyomi && item.kunyomi.trim() && item.kunyomi.trim() !== '-') {
    return item.kunyomi.trim()
  }
  if (item.onyomi && item.onyomi.trim() && item.onyomi.trim() !== '-') {
    return item.onyomi.trim()
  }
  return ''
}

/**
 * Menyusun soal Tahap 3 (Rangkai Gabungan Kanji) langsung dari daftar Kanji
 * yang dipelajari pada tahap Pencocokan & Pilihan Ganda (bukan dari `examples`).
 * Hanya mengambil item dengan `item.kanji` berpanjang 2–6 karakter.
 */
export function buildCompoundQuestions(
  items: KanjiItem[],
  allChapterItems: KanjiItem[],
  rng: () => number = Math.random,
): KanjiCompoundQuestion[] {
  const distractorPoolSet = new Set<string>()
  for (const chItem of allChapterItems) {
    for (const c of Array.from(chItem.kanji.trim())) {
      if (c.trim()) distractorPoolSet.add(c)
    }
  }
  const chapterCharPool = Array.from(distractorPoolSet)

  const questions: KanjiCompoundQuestion[] = []

  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    const word = item.kanji.trim()
    const targetChars = Array.from(word)
    if (targetChars.length < 2 || targetChars.length > 6) continue

    const targetSet = new Set(targetChars)

    const distractorCandidates = shuffleArray(
      chapterCharPool.filter((c) => !targetSet.has(c)),
      rng,
    )
    const fallbackCandidates = shuffleArray(
      FALLBACK_DISTRACTOR_KANJI.filter((c) => !targetSet.has(c) && !distractorCandidates.includes(c)),
      rng,
    )

    const desiredDistractors = Math.min(4, Math.max(2, 6 - targetChars.length))
    const distractors = [...distractorCandidates, ...fallbackCandidates].slice(0, desiredDistractors)

    const allChars = [...targetChars, ...distractors]
    const tiles: KanjiTileOption[] = allChars.map((char, idx) => ({
      id: `${item.id}-tile-${i}-${idx}`,
      char,
    }))

    questions.push({
      id: `${item.id}-compound-${i}`,
      sourceItem: item,
      example: {
        word,
        reading: getPrimaryReading(item),
        meaning: item.meaning,
      },
      targetChars,
      bankTiles: shuffleArray(tiles, rng),
    })
  }

  return questions
}

/**
 * Menghitung jumlah soal yang dinilai dalam 1 sesi kuis Kanji penuh
 * (1:1 dengan jumlah item yang dinilai oleh `buildKanjiQuizPlan`):
 * - Match: `items.length` soal jika `items.length >= 2`, selain itu 0
 * - Choice: `items.length` soal
 * - Compound: +1 soal per item dengan panjang karakter `item.kanji.trim()` antara 2–6
 */
export function countKanjiQuizQuestions(items: Pick<KanjiItem, 'kanji'>[]): number {
  if (items.length === 0) return 0
  const matchCount = items.length >= 2 ? items.length : 0
  const choiceCount = items.length
  const compoundCount = items.reduce((acc, item) => {
    const len = Array.from(item.kanji.trim()).length
    return len >= 2 && len <= 6 ? acc + 1 : acc
  }, 0)
  return matchCount + choiceCount + compoundCount
}

/**
 * Menyusun rencana sesi kuis bertahap otomatis (Cocokkan -> Pilihan Ganda -> Rangkai).
 */
export function buildKanjiQuizPlan(
  deck: KanjiItem[],
  allChapterItems: KanjiItem[],
  rng: () => number = Math.random,
): KanjiQuizPlan {
  const matchRounds = buildMatchRounds(deck, 4, rng)
  const choiceItems = [...deck]
  const compoundQuestions = buildCompoundQuestions(deck, allChapterItems, rng)

  const stages: KanjiQuizStage[] = []
  if (matchRounds.length > 0) stages.push('match')
  if (choiceItems.length > 0) stages.push('choice')
  if (compoundQuestions.length > 0) stages.push('compound')

  return {
    stages,
    matchRounds,
    choiceItems,
    compoundQuestions,
  }
}
