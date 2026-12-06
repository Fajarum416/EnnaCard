import { useEffect, useState } from 'react'

/**
 * Mengembalikan timestamp `Date.now()` yang diperbarui berkala saat `enabled` bernilai true,
 * sehingga tampilan hitung mundur jadwal review FSRS bergerak secara live.
 */
export function useNowTick(enabled: boolean = true, intervalMs: number = 15_000): number {
  const [nowTick, setNowTick] = useState(() => Date.now())

  useEffect(() => {
    if (!enabled) return
    setNowTick(Date.now())
    const timer = window.setInterval(() => {
      setNowTick(Date.now())
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [enabled, intervalMs])

  return nowTick
}
