import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { StatusBar, Style } from '@capacitor/status-bar'
import { supabase } from './supabase'

export const NATIVE_AUTH_REDIRECT_URL = 'com.ennacard.app://login-callback'

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform()
}

/**
 * Sync Android native status bar background & icon color with the app theme.
 */
export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!isNativeApp()) return
  try {
    await StatusBar.setOverlaysWebView({ overlay: false })
    await StatusBar.setBackgroundColor({
      color: theme === 'dark' ? '#090d16' : '#f8fafc',
    })
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    })
  } catch {
    // Abaikan jika plugin StatusBar belum siap di perangkat tertentu
  }
}

/**
 * Register Android hardware back button & OAuth deep-link callback listeners.
 * Returns a cleanup function.
 */
export function initCapacitorListeners(options: {
  onBeforeBack?: () => boolean
}): () => void {
  if (!isNativeApp()) return () => {}

  const backPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
    if (options.onBeforeBack?.()) return

    const path = window.location.pathname
    const isRootHome = path === '/' || path === '/hiragana/flashcard'
    if (canGoBack && !isRootHome) {
      window.history.back()
    } else {
      void CapApp.exitApp()
    }
  })

  const urlPromise = CapApp.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith(NATIVE_AUTH_REDIRECT_URL)) return
    try {
      await Browser.close()
    } catch {
      // Abaikan jika Chrome Custom Tab sudah tertutup
    }
    if (!supabase) return

    try {
      const parsed = new URL(url)
      const code = parsed.searchParams.get('code')
      if (code) {
        await supabase.auth.exchangeCodeForSession(code)
        return
      }

      if (parsed.hash) {
        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''))
        const accessToken = hashParams.get('access_token')
        const refreshToken = hashParams.get('refresh_token')
        if (accessToken && refreshToken) {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
        }
      }
    } catch {
      // Abaikan URL callback yang tidak valid
    }
  })

  return () => {
    void backPromise.then((h) => h.remove())
    void urlPromise.then((h) => h.remove())
  }
}
