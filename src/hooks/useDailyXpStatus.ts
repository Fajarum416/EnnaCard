import { useEffect, useState } from 'react'
import { fetchMyDailyXpStatus } from '../lib/leaderboard'
import { useAuth } from '../store/useAuth'

export interface DailyXpStatus {
  todayCorrect: number
  todayFlashcardXp: number
  todayBonuses: number
  bonusChaptersToday: string[]
}

/**
 * Mengambil status kuota XP harian pengguna (khusus siswa yang login).
 * Mengembalikan `null` untuk Mode Tamu, akun Admin, atau sebelum selesai fetch.
 */
export function useDailyXpStatus(): DailyXpStatus | null {
  const userId = useAuth((s) => s.user?.id ?? null)
  const role = useAuth((s) => s.role)
  const [status, setStatus] = useState<DailyXpStatus | null>(null)

  useEffect(() => {
    if (!userId || role === 'admin') {
      setStatus(null)
      return
    }
    let active = true
    void fetchMyDailyXpStatus().then((res) => {
      if (active) setStatus(res)
    })
    return () => {
      active = false
    }
  }, [userId, role])

  return status
}
