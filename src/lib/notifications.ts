import { LocalNotifications } from '@capacitor/local-notifications'
import { isNativeApp } from './capacitor'
import { computeDueSummary } from './fsrsReminder'
import { useAuth } from '../store/useAuth'
import { useContentStore } from '../store/useContentStore'
import { useKanjiStore } from '../store/useKanjiStore'
import { useSelection } from '../store/useSelection'
import { useVocabStore } from '../store/useVocabStore'

const FSRS_NOTIFICATION_ID = 7001
const MIN_DELAY_MS = 60_000
const FALLBACK_DELAY_MS = 4 * 60 * 60 * 1000

/** Meminta izin notifikasi di Android (hanya saat berjalan sebagai aplikasi native). */
async function ensureNotificationPermission(askIfPrompt: boolean = false): Promise<boolean> {
  if (!isNativeApp()) return false
  try {
    const status = await LocalNotifications.checkPermissions()
    if (status.display === 'granted') return true
    if (!askIfPrompt) return false
    const req = await LocalNotifications.requestPermissions()
    return req.display === 'granted'
  } catch {
    return false
  }
}

/**
 * Menjadwalkan notifikasi lokal Android berdasarkan jadwal `due` FSRS terdekat.
 * Saat diklik, pengguna langsung diarahkan ke halaman flashcard yang relevan.
 */
export async function scheduleFsrsReminderNotification(askPermission: boolean = false): Promise<void> {
  if (!isNativeApp()) return
  const granted = await ensureNotificationPermission(askPermission)
  if (!granted) return

  const now = Date.now()
  const { user, role, profile } = useAuth.getState()
  const enabledModules = user && role !== 'admin' ? profile?.enabledModules : undefined
  const summary = computeDueSummary({
    kanaStats: useSelection.getState().stats,
    vocabStats: useVocabStore.getState().stats,
    kanjiStats: useKanjiStore.getState().stats,
    vocabChapters: useContentStore.getState().vocabChapters,
    kanjiChapters: useContentStore.getState().kanjiChapters,
    enabledModules,
    now,
  })

  try {
    await LocalNotifications.cancel({ notifications: [{ id: FSRS_NOTIFICATION_ID }] })
  } catch {
    // Abaikan jika belum ada notifikasi terjadwal
  }

  // Jadwalkan pada waktu due terdekat di masa depan (atau 4 jam lagi jika sudah ada yg due saat ini)
  const triggerAt =
    summary.nextFutureDueAt !== null
      ? Math.max(now + MIN_DELAY_MS, summary.nextFutureDueAt)
      : summary.totalDue > 0
        ? now + FALLBACK_DELAY_MS
        : null

  const activeTarget =
    summary.totalDue > 0 ? summary.primaryTarget : summary.nextFutureTarget ?? summary.primaryTarget

  if (triggerAt === null || !activeTarget) return

  const route = activeTarget.to
  const label = activeTarget.label
  const title =
    activeTarget.kind === 'vocab'
      ? 'Waktunya Ulang Flashcard!'
      : activeTarget.kind === 'kanji'
        ? 'Waktunya Ulang Quiz Kanji!'
        : 'Waktunya Ulang Latihan Kana!'
  const actionNoun =
    activeTarget.kind === 'vocab'
      ? 'flashcard'
      : activeTarget.kind === 'kanji'
        ? 'quiz'
        : 'latihan'

  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: FSRS_NOTIFICATION_ID,
          title,
          body:
            summary.totalDue > 0
              ? `Ada ${summary.totalDue} kartu siap diulang (fokus: ${label}). Ketuk untuk langsung mulai ${actionNoun}.`
              : `Kartu di ${label} sudah waktunya diulang agar hafalan tetap kuat. Ketuk untuk mulai ${actionNoun}.`,
          schedule: { at: new Date(triggerAt) },
          extra: { route },
        },
      ],
    })
  } catch {
    // Abaikan kegagalan penjadwalan pada perangkat yang membatasi alarm
  }
}

/**
 * Mendaftarkan listener ketika pengguna mengetuk notifikasi Android,
 * lalu langsung mengarahkan ke rute flashcard terkait.
 */
export function initNotificationListeners(navigate: (to: string) => void): () => void {
  if (!isNativeApp()) return () => {}

  const listenerPromise = LocalNotifications.addListener(
    'localNotificationActionPerformed',
    (event) => {
      const route = (event.notification.extra as { route?: string } | undefined)?.route
      if (route && typeof route === 'string') {
        navigate(route)
      }
    },
  )

  return () => {
    void listenerPromise.then((handle) => handle.remove())
  }
}
