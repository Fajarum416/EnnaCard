import { describe, expect, it } from 'vitest'
import { isKanaDockActive, resolveDockStatuses, shouldHideMobileDock } from './MobileDock'

describe('MobileDock visibility', () => {
  it('menyembunyikan dock di halaman admin dan sesi latihan/quiz', () => {
    expect(shouldHideMobileDock('/admin')).toBe(true)
    expect(shouldHideMobileDock('/admin/settings')).toBe(true)
    expect(shouldHideMobileDock('/practice/hiragana')).toBe(true)
    expect(shouldHideMobileDock('/practice/katakana')).toBe(true)
    expect(shouldHideMobileDock('/vocab/n5/1')).toBe(true)
    expect(shouldHideMobileDock('/kanji/jft/2')).toBe(true)
  })

  it('menampilkan dock di halaman utama, daftar kana, daftar vocab & kanji, dashboard, dan profil', () => {
    expect(shouldHideMobileDock('/')).toBe(false)
    expect(shouldHideMobileDock('/hiragana/flashcard')).toBe(false)
    expect(shouldHideMobileDock('/katakana/word')).toBe(false)
    expect(shouldHideMobileDock('/vocab')).toBe(false)
    expect(shouldHideMobileDock('/kanji')).toBe(false)
    expect(shouldHideMobileDock('/dashboard')).toBe(false)
    expect(shouldHideMobileDock('/profile')).toBe(false)
  })

  it('menandai tab Kana tetap aktif saat di halaman daftar maupun sesi latihan ketik Kana', () => {
    expect(isKanaDockActive('/hiragana/flashcard')).toBe(true)
    expect(isKanaDockActive('/katakana/word')).toBe(true)
    expect(isKanaDockActive('/practice/hiragana')).toBe(true)
    expect(isKanaDockActive('/practice/katakana')).toBe(true)
    expect(isKanaDockActive('/')).toBe(false)
    expect(isKanaDockActive('/vocab/n5/1')).toBe(false)
  })
})

describe('resolveDockStatuses', () => {
  it('menyembunyikan titik status pada tab yang sedang aktif (Opsi B)', () => {
    const onHome = resolveDockStatuses({
      pathname: '/',
      isStudent: true,
      hasKanaDue: true,
      hasVocabDue: true,
      hasKanjiDue: false,
      hasNewVocabChapter: false,
      hasNewKanjiChapter: true,
      todayQuizCorrect: 0,
    })
    expect(onHome.home).toBeNull()
    expect(onHome.kana?.color).toBe('error')
    expect(onHome.vocab?.color).toBe('error')
    expect(onHome.kanji?.color).toBe('info')

    const onVocab = resolveDockStatuses({
      pathname: '/vocab',
      isStudent: true,
      hasKanaDue: true,
      hasVocabDue: true,
      hasKanjiDue: false,
      hasNewVocabChapter: true,
      hasNewKanjiChapter: true,
      todayQuizCorrect: 0,
    })
    expect(onVocab.home?.color).toBe('warning')
    expect(onVocab.vocab).toBeNull()
  })

  it('menghilangkan status Home saat misi harian 3/3 selesai', () => {
    const done = resolveDockStatuses({
      pathname: '/dashboard',
      isStudent: true,
      hasKanaDue: false,
      hasVocabDue: false,
      hasKanjiDue: false,
      hasNewVocabChapter: false,
      hasNewKanjiChapter: false,
      todayQuizCorrect: 10,
    })
    expect(done.home).toBeNull()
    expect(done.kana).toBeNull()
    expect(done.vocab).toBeNull()
    expect(done.kanji).toBeNull()
  })

  it('memprioritaskan status jatuh tempo (error) di atas bab baru (info)', () => {
    const statuses = resolveDockStatuses({
      pathname: '/',
      isStudent: true,
      hasKanaDue: false,
      hasVocabDue: true,
      hasKanjiDue: false,
      hasNewVocabChapter: true,
      hasNewKanjiChapter: true,
      todayQuizCorrect: 5,
    })
    expect(statuses.vocab?.color).toBe('error')
    expect(statuses.kanji?.color).toBe('info')
  })

  it('tidak menampilkan status jatuh tempo/misi untuk tamu atau admin, tapi tetap info bab baru', () => {
    const guest = resolveDockStatuses({
      pathname: '/',
      isStudent: false,
      hasKanaDue: true,
      hasVocabDue: true,
      hasKanjiDue: true,
      hasNewVocabChapter: true,
      hasNewKanjiChapter: false,
      todayQuizCorrect: 0,
    })
    expect(guest.home).toBeNull()
    expect(guest.kana).toBeNull()
    expect(guest.vocab?.color).toBe('info')
    expect(guest.kanji).toBeNull()
  })
})
