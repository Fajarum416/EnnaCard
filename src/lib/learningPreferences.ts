export type LearningLevel = 'beginner' | 'n5' | 'n4' | 'jft'
export type LearningModule = 'hiragana' | 'katakana' | 'vocab' | 'kanji'

export const ALL_LEARNING_MODULES: LearningModule[] = ['hiragana', 'katakana', 'vocab', 'kanji']

export const GUEST_MODE_STORAGE_KEY = 'enna_guest_mode'

export interface LearningPreferences {
  teacherName: string | null
  learningLevel: LearningLevel
  enabledModules: LearningModule[]
  onboardingCompleted: boolean
}

export function normalizeLearningLevel(raw: unknown): LearningLevel {
  if (raw === 'beginner' || raw === 'n5' || raw === 'n4' || raw === 'jft') {
    return raw
  }
  return 'beginner'
}

/**
 * Memvalidasi daftar modul aktif dari database/form dan menjamin minimal 1 modul tetap aktif.
 */
export function normalizeEnabledModules(raw: unknown): LearningModule[] {
  if (!Array.isArray(raw)) return [...ALL_LEARNING_MODULES]
  const set = new Set<LearningModule>()
  for (const item of raw) {
    if (item === 'hiragana' || item === 'katakana' || item === 'vocab' || item === 'kanji') {
      set.add(item)
    }
  }
  if (set.size === 0) return [...ALL_LEARNING_MODULES]
  return ALL_LEARNING_MODULES.filter((m) => set.has(m))
}

export function isModuleEnabled(enabledModules: LearningModule[] | undefined, mod: LearningModule): boolean {
  if (!enabledModules || enabledModules.length === 0) return true
  return enabledModules.includes(mod)
}

export function getDefaultVocabLevel(level?: LearningLevel): 'n5' | 'n4' {
  return level === 'n4' ? 'n4' : 'n5'
}

export function getDefaultKanjiLevel(level?: LearningLevel): 'n5' | 'n4' | 'jft' {
  if (level === 'n4') return 'n4'
  if (level === 'jft') return 'jft'
  return 'n5'
}

export function formatLearningLevel(level?: LearningLevel | string | null): string {
  switch (level) {
    case 'n5':
      return 'JLPT N5'
    case 'n4':
      return 'JLPT N4'
    case 'jft':
      return 'JFT / Kerja'
    default:
      return 'Pemula'
  }
}

export function formatModuleLabel(mod: LearningModule): string {
  switch (mod) {
    case 'hiragana':
      return 'Hiragana'
    case 'katakana':
      return 'Katakana'
    case 'vocab':
      return 'Kosakata'
    case 'kanji':
      return 'Kanji'
  }
}

/**
 * Aturan Mode Tamu (Opsi B): pada Kosakata & Kanji, hanya bab pertama yang dipublikasikan
 * di setiap level (N5 Bab 1, N4 Bab 1, JFT Bab 1) yang terbuka tanpa login.
 */
export function isGuestChapterUnlocked<T extends { level: string; chapter: number; published?: boolean }>(
  chapters: T[],
  level: string,
  chapterNum: number,
): boolean {
  const normalizedLevel = level.toLowerCase()
  let minChapter: number | null = null
  for (const ch of chapters) {
    if (ch.published === false) continue
    if (ch.level.toLowerCase() !== normalizedLevel) continue
    if (minChapter === null || ch.chapter < minChapter) {
      minChapter = ch.chapter
    }
  }
  if (minChapter === null) return chapterNum === 1
  return chapterNum === minChapter
}

export function isGuestModeActive(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(GUEST_MODE_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setGuestModeActive(active: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (active) localStorage.setItem(GUEST_MODE_STORAGE_KEY, '1')
    else localStorage.removeItem(GUEST_MODE_STORAGE_KEY)
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}
