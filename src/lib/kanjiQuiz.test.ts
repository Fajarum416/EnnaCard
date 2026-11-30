import { describe, it, expect } from 'vitest'
import type { KanjiItem } from '../data/kanji/types'
import {
  buildCompoundQuestions,
  buildKanjiQuizPlan,
  buildMatchRounds,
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
})
