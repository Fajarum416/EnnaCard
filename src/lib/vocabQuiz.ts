import type { VocabWord } from '../data/vocab/types'

export type VocabQuizDirection = 'jp_to_id' | 'id_to_jp' | 'kanji_to_kana'

export const VOCAB_DIRECTION_LABELS: Record<VocabQuizDirection, string> = {
  jp_to_id: 'Jepang → Arti',
  id_to_jp: 'Arti → Jepang',
  kanji_to_kana: 'Kanji → Bacaan',
}

function getOptionKey(word: VocabWord, direction: VocabQuizDirection): string {
  if (direction === 'id_to_jp') {
    return (word.kanji || word.kana).trim().toLowerCase()
  }
  if (direction === 'kanji_to_kana') {
    return word.kana.trim().toLowerCase()
  }
  return word.meaning.trim().toLowerCase()
}

/**
 * Memilih arah soal pilihan ganda kosakata secara bervariasi:
 * - `jp_to_id` dan `id_to_jp` selalu tersedia.
 * - `kanji_to_kana` dipakai hanya jika kata memiliki Kanji dan tersedia minimal 4 bacaan kana unik di bab.
 */
export function pickVocabQuizDirection(
  target: VocabWord,
  pool: VocabWord[],
  index: number,
): VocabQuizDirection {
  const hasKanji = Boolean(target.kanji && target.kanji.trim() && target.kanji.trim() !== target.kana.trim())
  const uniqueKanaCount = new Set(pool.map((w) => w.kana.trim().toLowerCase()).filter(Boolean)).size

  const available: VocabQuizDirection[] = ['jp_to_id', 'id_to_jp']
  if (hasKanji && uniqueKanaCount >= 4) {
    available.push('kanji_to_kana')
  }

  return available[Math.abs(index) % available.length]
}

/**
 * Menghasilkan daftar opsi pilihan ganda (1 jawaban benar + pengecoh unik sesuai arah soal)
 * yang sudah diacak posisinya.
 */
export function generateQuizOptions(
  target: VocabWord,
  pool: VocabWord[],
  count: number = 4,
  rng: () => number = Math.random,
  direction: VocabQuizDirection = 'jp_to_id',
): VocabWord[] {
  const distractors: VocabWord[] = []
  const seenKeys = new Set<string>([getOptionKey(target, direction)])

  const candidates = pool.filter((w) => w.id !== target.id)
  // Acak kandidat pengecoh (Fisher-Yates)
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
  }

  for (const item of candidates) {
    if (distractors.length >= count - 1) break
    const key = getOptionKey(item, direction)
    if (!key || seenKeys.has(key)) continue
    seenKeys.add(key)
    distractors.push(item)
  }

  const options = [target, ...distractors]
  // Acak urutan akhir opsi jawaban
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[options[i], options[j]] = [options[j], options[i]]
  }

  return options
}
