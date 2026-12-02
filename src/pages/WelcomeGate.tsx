import { useState } from 'react'
import { motion } from 'motion/react'
import { Logo } from '../components/Logo'
import { useTheme } from '../store/useTheme'

interface WelcomeGateProps {
  onLogin: () => Promise<void> | void
  onContinueGuest: () => void
}

export default function WelcomeGate({ onLogin, onContinueGuest }: WelcomeGateProps) {
  const { theme, toggleTheme } = useTheme()
  const [loggingIn, setLoggingIn] = useState(false)

  const handleGoogleLogin = async () => {
    if (loggingIn) return
    setLoggingIn(true)
    try {
      await onLogin()
    } finally {
      setLoggingIn(false)
    }
  }

  return (
    <div className="relative z-10 min-h-screen flex flex-col justify-between px-4 py-6 sm:px-8">
      {/* Top Bar: Theme Toggle */}
      <div className="w-full max-w-4xl mx-auto flex items-center justify-end">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Ganti Tema"
          title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          className="w-9 h-9 rounded-xl bg-panel border border-line text-ink hover:border-accent/50 flex items-center justify-center cursor-pointer transition-colors"
        >
          {theme === 'dark' ? (
            <svg className="w-4 h-4 fill-current text-amber-400" viewBox="0 0 24 24">
              <path d="M21.64,13a1,1,0,0,0-1.05-.14,8.05,8.05,0,0,1-3.37.73A8.15,8.15,0,0,1,9.08,5.49a8.59,8.59,0,0,1,.25-2A1,1,0,0,0,8,2.36,10.14,10.14,0,1,0,22,14.05,1,1,0,0,0,21.64,13Zm-9.5,6.69A8.14,8.14,0,0,1,7.08,5.22v.27A10.15,10.15,0,0,0,17.22,15.63a9.79,9.79,0,0,0,2.1-.22A8.11,8.11,0,0,1,12.14,19.73Z" />
            </svg>
          ) : (
            <svg className="w-4 h-4 fill-current text-amber-500" viewBox="0 0 24 24">
              <path d="M5.64,17l-.71.71a1,1,0,0,0,0,1.41,1,1,0,0,0,1.41,0l.71-.71A1,1,0,0,0,5.64,17ZM5,12a1,1,0,0,0-1-1H3a1,1,0,0,0,0,2H4A1,1,0,0,0,5,12Zm7-7a1,1,0,0,0,1-1V3a1,1,0,0,0-2,0V4A1,1,0,0,0,12,5ZM5.64,7.05a1,1,0,0,0,.7.29,1,1,0,0,0,.71-.29,1,1,0,0,0,0-1.41l-.71-.71A1,1,0,0,0,4.93,6.34Zm12,.29a1,1,0,0,0,.7-.29l.71-.71a1,1,0,1,0-1.41-1.41L17,5.64a1,1,0,0,0,0,1.41A1,1,0,0,0,17.66,7.34ZM21,11H20a1,1,0,0,0,0,2h1a1,1,0,0,0,0-2Zm-9,8a1,1,0,0,0-1,1v1a1,1,0,0,0,2,0V20A1,1,0,0,0,12,19ZM18.36,17A1,1,0,0,0,17,18.36l.71.71a1,1,0,0,0,1.41,0,1,1,0,0,0,0-1.41ZM12,6.5A5.5,5.5,0,1,0,17.5,12,5.51,5.51,0,0,0,12,6.5Zm0,9A3.5,3.5,0,1,1,15.5,12,3.5,3.5,0,0,1,12,15.5Z" />
            </svg>
          )}
        </button>
      </div>

      {/* Main Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="w-full max-w-md mx-auto my-8 bg-panel border border-line rounded-2xl p-5 sm:p-7 shadow-lg space-y-5"
      >
        <div className="space-y-2.5 text-center">
          <div className="flex justify-center pb-1">
            <Logo className="h-11 sm:h-12 w-auto block" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/15 text-accent text-xs font-bold">
            Belajar Bahasa Jepang Offline &amp; Cloud
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-ink m-0 tracking-tight">
            Selamat Datang di EnnaCard
          </h1>
          <p className="text-xs sm:text-sm text-muted m-0 leading-relaxed">
            Kuasai Hiragana, Katakana, Kosakata N5/N4, dan Kanji dengan flashcard ber-audio, kuis interaktif, dan pengingat ulangan pintar.
          </p>
        </div>

        <div className="space-y-2 text-xs text-ink">
          <div className="flex items-center gap-2.5 bg-bg/60 border border-line rounded-xl px-3 py-2.5">
            <span className="w-7 h-7 rounded-lg bg-ok/15 text-ok jp font-medium flex items-center justify-center shrink-0">
              あ
            </span>
            <span>Materi disesuaikan dengan level &amp; target belajarmu</span>
          </div>
          <div className="flex items-center gap-2.5 bg-bg/60 border border-line rounded-xl px-3 py-2.5">
            <span className="w-7 h-7 rounded-lg bg-accent/15 text-accent jp font-medium flex items-center justify-center shrink-0">
              語
            </span>
            <span>Progres &amp; jadwal ulangan tersinkronisasi aman di cloud</span>
          </div>
          <div className="flex items-center gap-2.5 bg-bg/60 border border-line rounded-xl px-3 py-2.5">
            <span className="w-7 h-7 rounded-lg bg-secondary/15 text-secondary jp font-medium flex items-center justify-center shrink-0">
              漢
            </span>
            <span>Terhubung dengan catatan guru &amp; laporan progres lengkap</span>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={loggingIn}
            onClick={() => void handleGoogleLogin()}
            className="w-full py-3 px-4 rounded-xl bg-accent hover:opacity-90 disabled:opacity-70 text-white font-bold text-sm flex items-center justify-center gap-2.5 border-0 cursor-pointer transition-opacity shadow-sm"
          >
            {loggingIn ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              <svg className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.19 7.21 24 12 24Z" />
                <path fill="#FBBC05" d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.03C.37 7.49 0 8.97 0 10.5c0 1.53.37 3.01 1.03 4.32l4-2.78Z" />
                <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.29 0 12 0 7.21 0 3.05 2.81 1.03 6.82l4 3.14c.98-2.94 3.73-5.21 6.97-5.21Z" />
              </svg>
            )}
            <span>{loggingIn ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}</span>
          </button>

          <button
            type="button"
            onClick={onContinueGuest}
            className="w-full py-2.5 px-4 rounded-xl bg-pill hover:bg-pill-on border border-line text-ink font-semibold text-xs sm:text-sm cursor-pointer transition-colors"
          >
            Coba sebagai Tamu
          </button>

          <p className="text-[11px] text-muted text-center m-0 leading-relaxed">
            Mode Tamu membuka penuh Hiragana &amp; Katakana, serta Bab 1 tiap level Kosakata &amp; Kanji.
          </p>
        </div>
      </motion.div>

      <div className="text-center text-[11px] text-muted">
        EnnaCard · Flashcard &amp; Kuis Bahasa Jepang
      </div>
    </div>
  )
}
