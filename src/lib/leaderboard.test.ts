import { describe, expect, it } from 'vitest'
import {
  computeConsistencyBonusXp,
  computeDiminishingSessionXp,
  computeSessionXp,
  detectEffectiveLevel,
  formatScoreUnit,
  getLeaderboardInitials,
  getLeagueMeta,
  getLeagueZones,
  splitPodiumAndList,
  type LeaderboardEntry,
} from './leaderboard'

describe('leaderboard helpers v4', () => {
  it('menyetarakan 5x10 soal dengan 1x50 soal (bonus per 10 soal, maks 5 unit/hari)', () => {
    expect(computeSessionXp('kana', 10, 10) * 5).toBe(150)
    expect(computeSessionXp('kana', 50, 50)).toBe(150)

    expect(computeSessionXp('kanji', 10, 10) * 5).toBe(225)
    expect(computeSessionXp('kanji', 50, 50)).toBe(225)

    // Bonus hanya min. 10 soal
    expect(computeSessionXp('kana', 5, 5)).toBe(10)
    // Anti-spam < 50%
    expect(computeSessionXp('kana', 10, 4)).toBe(0)
    expect(computeSessionXp('kanji', 10, 3)).toBe(0)
  })

  it('memisahkan kuota Flashcard (maks 20 XP/hari) dari kuota Quiz 50/100', () => {
    expect(computeSessionXp('kanji', 10, 10, { isFlashcard: true })).toBe(10)
    expect(computeSessionXp('vocab', 25, 25, { isFlashcard: true })).toBe(20)
    expect(
      computeSessionXp('vocab', 10, 10, { isFlashcard: true, priorFlashcardXpToday: 15 }),
    ).toBe(5)
    expect(
      computeSessionXp('vocab', 10, 10, { isFlashcard: true, priorFlashcardXpToday: 20 }),
    ).toBe(0)

    // Setelah Flashcard penuh 20 XP, Quiz 50 soal tetap dapat 100% penuh!
    expect(
      computeSessionXp('kana', 50, 50, { priorCorrectToday: 0, priorBonusesToday: 0 }),
    ).toBe(150)
  })

  it('menerapkan kuota Quiz progresif (1–50: 100%, 51–100: 30%, 101+: 0 XP & tanpa bonus)', () => {
    // 45 sebelumnya + 15 benar baru -> 5 penuh + 10 tereduksi + 1 bonus unit (floor(15/10) = 1)
    expect(
      computeSessionXp('kanji', 15, 15, { priorCorrectToday: 45, priorBonusesToday: 0 }),
    ).toBe(39)

    // Melewati batas 100: bonus maks 5 sudah habis -> hanya 5 kartu tereduksi (30%) = 5 XP
    expect(
      computeSessionXp('kanji', 20, 20, { priorCorrectToday: 95, priorBonusesToday: 5 }),
    ).toBe(5)

    // Sudah di 100 benar -> 0 XP & bonus tidak diberikan lagi
    expect(
      computeSessionXp('vocab', 10, 10, { priorCorrectToday: 100, priorBonusesToday: 0 }),
    ).toBe(0)

    // skipBonus = true (bonus bab sudah terpakai hari ini) -> hanya XP dasar
    expect(
      computeSessionXp('kanji', 20, 20, { priorCorrectToday: 0, priorBonusesToday: 0, skipBonus: true }),
    ).toBe(60)
    expect(
      computeSessionXp('vocab', 10, 10, { priorCorrectToday: 0, priorBonusesToday: 0, skipBonus: true }),
    ).toBe(20)
  })

  it('memisahkan Top 3 ke urutan visual podium [#2, #1, #3] dan sisa daftar #4+', () => {
    const entries: LeaderboardEntry[] = [1, 2, 3, 4, 5].map((rank) => ({
      entryKey: `k-${rank}`,
      rank,
      displayName: `Siswa ${rank}`,
      avatarUrl: null,
      learningLevel: 'n5',
      leagueTier: 'bronze',
      score: 100 - rank * 10,
      masteredCount: 10,
      sessionsCount: 3,
      isMe: rank === 4,
    }))

    const { podium, rest } = splitPodiumAndList(entries)
    expect(podium.map((e) => e.rank)).toEqual([2, 1, 3])
    expect(rest.map((e) => e.rank)).toEqual([4, 5])
  })

  it('memformat unit skor universal XP dan inisial nama dengan benar', () => {
    expect(formatScoreUnit('weekly')).toBe('XP')
    expect(formatScoreUnit('all_time')).toBe('XP')
    expect(getLeaderboardInitials('Budi Santoso')).toBe('BS')
    expect(getLeaderboardInitials('Aiko')).toBe('AI')
  })

  it('menghitung bonus konsistensi (+10 XP/hari) & bonus tepat waktu terkunci (+15 XP)', () => {
    expect(computeConsistencyBonusXp(0, false)).toBe(0)
    expect(computeConsistencyBonusXp(3, false)).toBe(30)
    expect(computeConsistencyBonusXp(7, true)).toBe(85)
  })

  it('menerapkan helper diminishing returns lama untuk kompatibilitas', () => {
    expect(computeDiminishingSessionXp(50, 1)).toBe(50)
    expect(computeDiminishingSessionXp(50, 6)).toBe(15)
  })

  it('menghitung zona promosi & degradasi liga v4 (FLOOR 20%/20%, min 150 XP, ruang < 5 target 300 XP)', () => {
    expect(getLeagueZones(25, 'silver')).toEqual({
      promoteCount: 5,
      demoteCount: 5,
      minPromoteXp: 150,
      isSmallRoom: false,
    })
    expect(getLeagueZones(13, 'silver')).toEqual({
      promoteCount: 2,
      demoteCount: 2,
      minPromoteXp: 150,
      isSmallRoom: false,
    })
    expect(getLeagueZones(25, 'bronze')).toEqual({
      promoteCount: 5,
      demoteCount: 0,
      minPromoteXp: 150,
      isSmallRoom: false,
    })
    expect(getLeagueZones(25, 'diamond')).toEqual({
      promoteCount: 0,
      demoteCount: 5,
      minPromoteXp: 0,
      isSmallRoom: false,
    })
    expect(getLeagueZones(4, 'silver')).toEqual({
      promoteCount: 0,
      demoteCount: 0,
      minPromoteXp: 300,
      isSmallRoom: true,
    })
  })

  it('mengembalikan metadata label & emoji untuk 4 tier liga', () => {
    expect(getLeagueMeta('bronze').label).toBe('Bronze League')
    expect(getLeagueMeta('silver').emoji).toBe('🥈')
    expect(getLeagueMeta('gold').label).toBe('Gold League')
    expect(getLeagueMeta('diamond').emoji).toBe('💎')
  })

  it('mendeteksi level efektif otomatis dari bukti sesi & kartu dipelajari', () => {
    expect(detectEffectiveLevel({ validSessions: {}, learnedCards: {} })).toBe('beginner')
    expect(detectEffectiveLevel({ validSessions: {}, learnedCards: { n4: 4 } })).toBe('beginner')
    expect(detectEffectiveLevel({ validSessions: { n5: 1 }, learnedCards: {} })).toBe('n5')
    expect(detectEffectiveLevel({ validSessions: {}, learnedCards: { n4: 5 } })).toBe('n4')
    expect(detectEffectiveLevel({ validSessions: { jft: 1 }, learnedCards: {} })).toBe('jft')
  })
})
