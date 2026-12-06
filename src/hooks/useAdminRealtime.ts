import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

interface UseAdminRealtimeOptions {
  /** Nama unik channel Realtime agar tidak bentrok antar halaman admin. */
  channelName: string
  /** Filter opsional untuk hanya memantau satu siswa tertentu (di UserDetail). */
  userId?: string
  /** Callback saat ada perubahan progres di database (sudah di-debounce). */
  onDataChange: () => void
  /** Interval ticker (ms) untuk memperbarui tampilan waktu relatif di UI. Default 30 detik. */
  tickMs?: number
}

/**
 * Hook untuk menyambungkan halaman Dashboard Admin ke Supabase Realtime
 * pada tabel `card_progress`, `vocab_progress`, dan `kanji_progress`,
 * disertai debounce dan ticker waktu relatif.
 */
export function useAdminRealtime({
  channelName,
  userId,
  onDataChange,
  tickMs = 30_000,
}: UseAdminRealtimeOptions): { isLive: boolean; nowTick: number } {
  const [isLive, setIsLive] = useState(false)
  const [nowTick, setNowTick] = useState(() => Date.now())
  const onDataChangeRef = useRef(onDataChange)

  useEffect(() => {
    onDataChangeRef.current = onDataChange
  }, [onDataChange])

  // Ticker lokal agar waktu relatif ("Lewat 1 mnt", "Baru saja") tetap up-to-date
  useEffect(() => {
    if (tickMs <= 0) return
    const timer = window.setInterval(() => {
      setNowTick(Date.now())
    }, tickMs)
    return () => window.clearInterval(timer)
  }, [tickMs])

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let debounceTimer: number | null = null

    const scheduleRefresh = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer)
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null
        onDataChangeRef.current()
      }, 1_000)
    }

    const filter = userId ? `user_id=eq.${userId}` : undefined
    const channel = client.channel(userId ? `${channelName}:${userId}` : channelName)

    for (const table of ['card_progress', 'vocab_progress', 'kanji_progress'] as const) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          ...(filter ? { filter } : {}),
        },
        scheduleRefresh,
      )
    }

    channel.subscribe((status) => {
      setIsLive(status === 'SUBSCRIBED')
    })

    return () => {
      setIsLive(false)
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer)
      }
      void client.removeChannel(channel)
    }
  }, [channelName, userId])

  return { isLive, nowTick }
}
