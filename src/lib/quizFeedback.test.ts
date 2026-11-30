import { describe, it, expect } from 'vitest'
import { getKanjiSpeechText } from './quizFeedback'

describe('getKanjiSpeechText', () => {
  it('returns multi-character kanji words directly for natural pronunciation', () => {
    expect(getKanjiSpeechText({ kanji: '急ぐ', kunyomi: 'いそぐ', onyomi: 'キュウ' })).toBe('急ぐ')
    expect(getKanjiSpeechText({ kanji: '洗濯する', kunyomi: '-', onyomi: 'センタク' })).toBe('洗濯する')
  })

  it('uses cleaned kunyomi for single-character kanji when available', () => {
    expect(getKanjiSpeechText({ kanji: '一', kunyomi: 'ひと・つ (hitotsu)', onyomi: 'イチ (ichi)' })).toBe('ひとつ')
    expect(getKanjiSpeechText({ kanji: '山', kunyomi: 'やま (yama)', onyomi: 'サン (san)' })).toBe('やま')
  })

  it('falls back to cleaned onyomi or raw kanji for single-character kanji', () => {
    expect(getKanjiSpeechText({ kanji: '本', kunyomi: '-', onyomi: 'ホン (hon)' })).toBe('ホン')
    expect(getKanjiSpeechText({ kanji: '川', kunyomi: '-', onyomi: '-' })).toBe('川')
  })
})
