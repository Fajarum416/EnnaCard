import { describe, it, expect } from 'vitest'
import type { KanjiItem } from '../data/kanji/types'
import {
  buildCompoundQuestions,
  buildKanjiQuizPlan,
  buildMatchRounds,
  generateKanjiQuizOptions,
  getKanjiDisplayReading,
  pickKanjiChoiceDirection,
} from './kanjiQuiz'

const makeItem = (
  id: string,
  kanji: string,
  meaning: string,
  kunyomi: string = '-',
  onyomi: string = '-',
): KanjiItem => ({
  id,
  kanji,
  onyomi,
  kunyomi,
  meaning,
})

describe('kanjiQuiz staged engine', () => {
  it('buildMatchRounds avoids leaving a single-item trailing board', () => {
    const fiveItems = [
      makeItem('k1', '一', 'Satu'),
      makeItem('k2', '二', 'Dua'),
      makeItem('k3', '三', 'Tiga'),
      makeItem('k4', '四', 'Empat'),
      makeItem('k5', '五', 'Lima'),
    ]

    const rounds = buildMatchRounds(fiveItems, 4)
    expect(rounds).toHaveLength(2)
    expect(rounds[0].targets).toHaveLength(3)
    expect(rounds[1].targets).toHaveLength(2)
    expect(rounds[0].draggables).toHaveLength(3)
    expect(rounds[1].draggables).toHaveLength(2)
  })

  it('buildCompoundQuestions builds directly from practiced multi-char item.kanji (ignoring examples)', () => {
    const items: KanjiItem[] = [
      makeItem('k1', '情報', 'Informasi', '-', 'ジョウホウ'),
      makeItem('k2', '山', 'Gunung', 'やま'),
      makeItem('k3', '働く', 'Bekerja', 'はたらく'),
      makeItem('k4', '人々', 'Orang-orang', 'ひとびと'),
    ]

    const questions = buildCompoundQuestions(items, items)
    expect(questions).toHaveLength(3)
    expect(questions[0].sourceItem.id).toBe('k1')
    expect(questions[0].targetChars).toEqual(['情', '報'])
    expect(questions[0].example.reading).toBe('ジョウホウ')
    expect(questions[0].example.meaning).toBe('Informasi')

    expect(questions[1].sourceItem.id).toBe('k3')
    expect(questions[1].targetChars).toEqual(['働', 'く'])

    expect(questions[2].sourceItem.id).toBe('k4')
    expect(questions[2].targetChars).toEqual(['人', '々'])

    // Every tile in bankTiles has a unique id even for repeated characters
    const ids = questions[2].bankTiles.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(questions[2].bankTiles.length).toBeGreaterThan(2)
  })

  it('buildKanjiQuizPlan skips compound stage when all items are single-character kanji', () => {
    const items: KanjiItem[] = [
      makeItem('k1', '山', 'Gunung'),
      makeItem('k2', '川', 'Sungai'),
    ]

    const plan = buildKanjiQuizPlan(items, items)
    expect(plan.stages).toEqual(['match', 'choice'])
    expect(plan.compoundQuestions).toHaveLength(0)
  })

  it('buildKanjiQuizPlan includes all 3 stages when multi-character kanji items exist', () => {
    const items: KanjiItem[] = [
      makeItem('k1', '学生', 'Pelajar', '-', 'ガクセイ'),
      makeItem('k2', '生活', 'Kehidupan', '-', 'セイカツ'),
    ]

    const plan = buildKanjiQuizPlan(items, items)
    expect(plan.stages).toEqual(['match', 'choice', 'compound'])
    expect(plan.matchRounds).toHaveLength(1)
    expect(plan.choiceItems).toHaveLength(2)
    expect(plan.compoundQuestions).toHaveLength(2)
  })

  it('supports bidirectional kanji choice directions with unique distractors', () => {
    const items: KanjiItem[] = [
      makeItem('k1', '日', 'Hari', 'ひ', 'ニチ'),
      makeItem('k2', '月', 'Bulan', 'つき', 'ゲツ'),
      makeItem('k3', '火', 'Api', 'ひ2', 'カ'),
      makeItem('k4', '水', 'Air', 'みず', 'スイ'),
    ]

    expect(pickKanjiChoiceDirection(items[0], items, 0)).toBe('kanji_to_meaning')
    expect(pickKanjiChoiceDirection(items[0], items, 1)).toBe('meaning_to_kanji')
    expect(pickKanjiChoiceDirection(items[0], items, 2)).toBe('kanji_to_reading')

    const kanjiOpts = generateKanjiQuizOptions(items[0], items, 4, Math.random, 'meaning_to_kanji')
    expect(new Set(kanjiOpts.map((o) => o.kanji)).size).toBe(4)

    const readingOpts = generateKanjiQuizOptions(items[0], items, 4, Math.random, 'kanji_to_reading')
    expect(new Set(readingOpts.map(getKanjiDisplayReading)).size).toBe(4)
  })

  it('supports due-only subset deck while keeping full chapter items as distractors', () => {
    const fullChapter: KanjiItem[] = [
      makeItem('k1', '日', 'Hari', 'ひ', 'ニチ'),
      makeItem('k2', '月', 'Bulan', 'つき', 'ゲツ'),
      makeItem('k3', '火', 'Api', 'ひ2', 'カ'),
      makeItem('k4', '水', 'Air', 'みず', 'スイ'),
      makeItem('k5', '木', 'Pohon', 'き', 'モク'),
      makeItem('k6', '金', 'Emas', 'かね', 'キン'),
    ]

    // 3 Kanji jatuh tempo
    const threeDue = fullChapter.slice(0, 3)
    const planThree = buildKanjiQuizPlan(threeDue, fullChapter)
    expect(planThree.stages).toEqual(['match', 'choice'])
    expect(planThree.matchRounds).toHaveLength(1)
    expect(planThree.matchRounds[0].targets).toHaveLength(3)
    expect(planThree.choiceItems).toHaveLength(3)

    // Pilihan ganda tetap mendapat 4 opsi unik dari seluruh bab
    const opts = generateKanjiQuizOptions(threeDue[0], fullChapter, 4, Math.random, 'kanji_to_meaning')
    expect(opts).toHaveLength(4)

    // 1 Kanji jatuh tempo -> otomatis lewati tahap match tanpa error
    const oneDue = [fullChapter[0]]
    const planOne = buildKanjiQuizPlan(oneDue, fullChapter)
    expect(planOne.stages).toEqual(['choice'])
    expect(planOne.matchRounds).toHaveLength(0)
    expect(planOne.choiceItems).toHaveLength(1)
  })
})
