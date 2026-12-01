import { create } from 'zustand'
import type { User } from '@supabase/supabase-js'
import { Browser } from '@capacitor/browser'
import { supabase } from '../lib/supabase'
import { db } from '../lib/db'
import { isNativeApp, NATIVE_AUTH_REDIRECT_URL } from '../lib/capacitor'
import { useSelection } from './useSelection'
import { useVocabStore } from './useVocabStore'
import { useKanjiStore } from './useKanjiStore'

export type Role = 'user' | 'admin'

export interface UserProfileMeta {
  displayName: string | null
  avatarUrl: string | null
}

interface AuthState {
  user: User | null
  /** null selama belum login atau role masih dimuat. Hanya untuk tampilan, hak akses ditegakkan RLS. */
  role: Role | null
  /** Profil yang tersimpan di tabel `public.profiles` (bebas dari batas ukuran JWT header). */
  profile: UserProfileMeta | null
  loading: boolean
  /** Mulai mendengarkan sesi. Mengembalikan fungsi untuk berhenti. */
  init: () => () => void
  signIn: () => Promise<void>
  signInWithGoogleIdToken: (token: string, nonce?: string) => Promise<string | null>
  updateProfile: (input: { fullName?: string; avatarUrl?: string }) => Promise<string | null>
  signOut: () => Promise<void>
  deleteAccount: () => Promise<string | null>
}

export function resolveDisplayName(user: User | null, profile?: UserProfileMeta | null, fallback = 'Pelajar'): string {
  return (
    profile?.displayName?.trim() ||
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    fallback
  )
}

export function resolveAvatarUrl(user: User | null, profile?: UserProfileMeta | null, seedFallback = 'User'): string {
  return (
    profile?.avatarUrl?.trim() ||
    (user?.user_metadata?.avatar_url as string | undefined)?.trim() ||
    (user?.user_metadata?.picture as string | undefined)?.trim() ||
    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.email ?? seedFallback)}`
  )
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  role: null,
  profile: null,
  loading: supabase !== null,
  init: () => {
    if (!supabase) {
      set({ loading: false })
      return () => {}
    }
    const client = supabase
    const loadProfileAndRole = (uid: string | undefined) => {
      if (!uid) {
        set({ role: null, profile: null })
        return
      }
      void client
        .from('profiles')
        .select('role, display_name, avatar_url')
        .eq('id', uid)
        .maybeSingle()
        .then(({ data }) => {
          set({
            role: data?.role === 'admin' ? 'admin' : 'user',
            profile: data
              ? {
                  displayName: (data.display_name as string | null) ?? null,
                  avatarUrl: (data.avatar_url as string | null) ?? null,
                }
              : null,
          })
        })
    }

    client.auth.getSession().then(({ data }) => {
      set({ user: data.session?.user ?? null, loading: false })
      loadProfileAndRole(data.session?.user.id)
    })

    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        useSelection.getState().resetOnLogout()
        useVocabStore.getState().resetOnLogout()
        useKanjiStore.getState().resetOnLogout()
        try {
          localStorage.removeItem('enna_last_synced_user_id')
        } catch {
          // Abaikan jika storage tidak tersedia
        }
      }
      set({ user: session?.user ?? null, loading: false })
      loadProfileAndRole(session?.user.id)
      if (event === 'SIGNED_IN' && session) {
        const meta = session.user.user_metadata
        const oauthAvatar = ((meta?.avatar_url || meta?.picture || null) as string | null)
        const safeOAuthAvatar = oauthAvatar && !oauthAvatar.startsWith('data:') ? oauthAvatar : null
        const oauthName = (meta?.full_name || null) as string | null

        // Perbarui waktu login terakhir tanpa menimpa nama/avatar kustom yang sudah diatur pengguna
        void client
          .from('profiles')
          .select('display_name, avatar_url')
          .eq('id', session.user.id)
          .maybeSingle()
          .then(({ data: existing }) => {
            const patch: Record<string, string> = {
              last_login_at: new Date().toISOString(),
            }
            if (!existing?.display_name && oauthName) {
              patch.display_name = oauthName
            }
            if (!existing?.avatar_url && safeOAuthAvatar) {
              patch.avatar_url = safeOAuthAvatar
            }
            return client
              .from('profiles')
              .update(patch)
              .eq('id', session.user.id)
              .then(() => loadProfileAndRole(session.user.id))
          })
      }
    })
    return () => data.subscription.unsubscribe()
  },
  signIn: async () => {
    if (!supabase) return
    if (isNativeApp()) {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: NATIVE_AUTH_REDIRECT_URL,
          skipBrowserRedirect: true,
        },
      })
      if (!error && data?.url) {
        await Browser.open({ url: data.url })
      }
      return
    }
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
  },
  signInWithGoogleIdToken: async (token, nonce) => {
    if (!supabase) return 'Supabase belum dikonfigurasi'
    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token,
      nonce,
    })
    return error ? error.message : null
  },
  updateProfile: async ({ fullName, avatarUrl }) => {
    if (!supabase) return 'Supabase belum dikonfigurasi'
    const currentUser = get().user
    if (!currentUser) return 'Sesi login tidak ditemukan'

    const trimmedName = fullName?.trim()
    const trimmedAvatar = avatarUrl?.trim()
    const isDataUrlAvatar = Boolean(trimmedAvatar?.startsWith('data:'))

    // JANGAN PERNAH menyimpan Base64 Data URL ke `auth.users.user_metadata` karena akan masuk ke JWT header
    // dan dapat menyebabkan HTTP 431 Request Header Fields Too Large di seluruh API Supabase.
    const metadataUpdate: Record<string, string | null> = {}
    if (trimmedName) metadataUpdate.full_name = trimmedName
    if (trimmedAvatar) {
      if (!isDataUrlAvatar) {
        metadataUpdate.avatar_url = trimmedAvatar
      } else if (String(currentUser.user_metadata?.avatar_url ?? '').startsWith('data:')) {
        // Bersihkan sisa Data URL lama dari JWT jika sebelumnya pernah tersimpan
        metadataUpdate.avatar_url = null
      }
    }

    if (Object.keys(metadataUpdate).length > 0) {
      const { data, error } = await supabase.auth.updateUser({
        data: metadataUpdate,
      })
      if (error) return error.message
      if (data.user) {
        set({ user: data.user })
      }
    }

    const profileUpdate: Record<string, string> = {}
    if (trimmedName) profileUpdate.display_name = trimmedName
    if (trimmedAvatar) profileUpdate.avatar_url = trimmedAvatar

    if (Object.keys(profileUpdate).length > 0) {
      const { error: profErr } = await supabase
        .from('profiles')
        .update(profileUpdate)
        .eq('id', currentUser.id)
      if (profErr) return profErr.message

      const prevProfile = get().profile
      set({
        profile: {
          displayName: trimmedName ?? prevProfile?.displayName ?? null,
          avatarUrl: trimmedAvatar ?? prevProfile?.avatarUrl ?? null,
        },
      })
    }

    return null
  },
  signOut: async () => {
    if (!supabase) return
    await supabase.auth.signOut()
  },
  deleteAccount: async () => {
    if (!supabase) return 'Supabase belum dikonfigurasi'
    const { error } = await supabase.rpc('delete_my_account')
    if (error) return error.message

    useSelection.getState().resetOnLogout()
    useVocabStore.getState().resetOnLogout()
    useKanjiStore.getState().resetOnLogout()
    try {
      localStorage.removeItem('vocab_progress_storage_v1')
      localStorage.removeItem('kanji_progress_storage_v1')
      localStorage.removeItem('kana-legacy-snapshot')
      localStorage.removeItem('enna_last_synced_user_id')
      localStorage.setItem('kana-legacy-migrated', '1')
    } catch {
      // Abaikan jika storage tidak tersedia
    }
    await Promise.allSettled([
      db.pending_answers.clear(),
      db.pending_sessions.clear(),
      db.pending_vocab_answers.clear(),
      db.pending_vocab_sessions.clear(),
      db.pending_kanji_answers.clear(),
      db.pending_kanji_sessions.clear(),
    ])

    await supabase.auth.signOut()
    return null
  },
}))
