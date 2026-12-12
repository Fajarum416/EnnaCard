import { describe, expect, it } from 'vitest'
import { isKanaDockActive, shouldHideMobileDock } from './MobileDock'

describe('MobileDock visibility', () => {
  it('menyembunyikan dock di halaman admin dan sesi latihan isi Kana', () => {
    expect(shouldHideMobileDock('/admin')).toBe(true)
    expect(shouldHideMobileDock('/admin/settings')).toBe(true)
    expect(shouldHideMobileDock('/practice/hiragana')).toBe(true)
    expect(shouldHideMobileDock('/practice/katakana')).toBe(true)
  })

  it('menampilkan dock di halaman utama, daftar kana, latihan/quiz vocab & kanji, dashboard, dan profil', () => {
    expect(shouldHideMobileDock('/')).toBe(false)
    expect(shouldHideMobileDock('/hiragana/flashcard')).toBe(false)
    expect(shouldHideMobileDock('/katakana/word')).toBe(false)
    expect(shouldHideMobileDock('/vocab')).toBe(false)
    expect(shouldHideMobileDock('/vocab/n5/1')).toBe(false)
    expect(shouldHideMobileDock('/kanji')).toBe(false)
    expect(shouldHideMobileDock('/kanji/jft/2')).toBe(false)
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
