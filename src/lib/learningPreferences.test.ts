import { describe, expect, it } from 'vitest'
import {
  ALL_LEARNING_MODULES,
  formatLearningLevel,
  getDefaultKanjiLevel,
  getDefaultVocabLevel,
  isGuestChapterUnlocked,
  isModuleEnabled,
  normalizeEnabledModules,
  normalizeLearningLevel,
} from './learningPreferences'

describe('learningPreferences', () => {
  it('menormalisasi level belajar dan mengembalikan default beginner untuk nilai tak dikenal', () => {
    expect(normalizeLearningLevel('n5')).toBe('n5')
    expect(normalizeLearningLevel('n4')).toBe('n4')
    expect(normalizeLearningLevel('jft')).toBe('jft')
    expect(normalizeLearningLevel('unknown')).toBe('beginner')
  })

  it('menjaga urutan modul standar dan mencegah daftar modul kosong', () => {
    expect(normalizeEnabledModules(['kanji', 'vocab'])).toEqual(['vocab', 'kanji'])
    expect(normalizeEnabledModules([])).toEqual(ALL_LEARNING_MODULES)
    expect(normalizeEnabledModules(['invalid'])).toEqual(ALL_LEARNING_MODULES)
    expect(isModuleEnabled(['vocab', 'kanji'], 'hiragana')).toBe(false)
    expect(isModuleEnabled(['vocab', 'kanji'], 'vocab')).toBe(true)
  })

  it('memetakan level default Kosakata & Kanji dengan benar', () => {
    expect(getDefaultVocabLevel('n4')).toBe('n4')
    expect(getDefaultVocabLevel('jft')).toBe('n5')
    expect(getDefaultKanjiLevel('n4')).toBe('n4')
    expect(getDefaultKanjiLevel('jft')).toBe('jft')
    expect(getDefaultKanjiLevel('beginner')).toBe('n5')
    expect(formatLearningLevel('jft')).toBe('JFT / Kerja')
  })

  it('menerapkan pembatasan Mode Tamu Opsi B (bab pertama published per level terbuka)', () => {
    const chapters = [
      { level: 'n5', chapter: 1, published: false }, // draft diabaikan
      { level: 'n5', chapter: 2, published: true },
      { level: 'n5', chapter: 3, published: true },
      { level: 'n4', chapter: 1, published: true },
      { level: 'n4', chapter: 2, published: true },
      { level: 'jft', chapter: 1, published: true },
    ]

    expect(isGuestChapterUnlocked(chapters, 'n5', 2)).toBe(true)
    expect(isGuestChapterUnlocked(chapters, 'n5', 3)).toBe(false)
    expect(isGuestChapterUnlocked(chapters, 'n4', 1)).toBe(true)
    expect(isGuestChapterUnlocked(chapters, 'n4', 2)).toBe(false)
    expect(isGuestChapterUnlocked(chapters, 'jft', 1)).toBe(true)
    expect(isGuestChapterUnlocked(chapters, 'jft', 2)).toBe(false)
  })
})
