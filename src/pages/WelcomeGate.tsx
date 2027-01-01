import { useState } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { Logo } from '../components/Logo'
import { ThemeToggle } from '../components/ui/Primitives'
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
    <div className="min-h-screen flex flex-col bg-base-200 text-base-content">
      {/* Header */}
      <header className="w-full">
        <div className="navbar min-h-0 h-12 max-w-[1120px] w-full mx-auto px-3.5 sm:px-8 pt-safe">
          <div className="navbar-start">
            <Logo className="h-7 sm:h-8 w-auto block select-none" />
          </div>
          <div className="navbar-end">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </div>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 flex flex-col justify-between sm:justify-center px-3.5 sm:px-8 py-3 sm:py-8 pb-safe">
        <div className="max-w-[1040px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 items-center flex-1 lg:flex-none">
          {/* Left: Hero & Actions */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="lg:col-span-7 flex flex-col justify-between h-full lg:h-auto gap-4"
          >
            <div className="space-y-4 pt-1 sm:pt-0">
              <div className="space-y-2 sm:space-y-3">
                <p className="text-[11px] font-semibold tracking-wide text-primary m-0">
                  Belajar Bahasa Jepang Offline &amp; Cloud
                </p>
                <h1 className="font-display text-[23px] sm:text-4xl font-bold tracking-tight leading-[1.18] [text-wrap:balance] text-base-content m-0">
                  Kuasai Kana, Kosakata, dan Kanji dengan ritme yang tenang.
                </h1>
                <p className="text-xs sm:text-sm text-base-content/65 leading-relaxed max-w-[54ch] m-0">
                  Flashcard ber-audio, kuis interaktif 3 tahap, penjadwalan ulang pintar FSRS, dan Liga Mingguan XP — tetap lancar dipakai offline &amp; tersinkron otomatis.
                </p>
              </div>

              {/* 3 Mini Feature Cards */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="card bg-base-100 border border-base-300">
                  <div className="card-body p-2.5 sm:p-3.5 gap-1">
                    <span className="font-jp text-xl sm:text-2xl font-bold text-primary leading-none block">あ</span>
                    <p className="text-xs font-semibold m-0">Kana</p>
                    <p className="text-[10px] sm:text-xs text-base-content/60 m-0 leading-snug">Matriks vokal &amp; FSRS</p>
                  </div>
                </div>
                <div className="card bg-base-100 border border-base-300">
                  <div className="card-body p-2.5 sm:p-3.5 gap-1">
                    <span className="font-jp text-xl sm:text-2xl font-bold text-primary leading-none block">語</span>
                    <p className="text-xs font-semibold m-0">Kosakata</p>
                    <p className="text-[10px] sm:text-xs text-base-content/60 m-0 leading-snug">N5–N4 &amp; audio</p>
                  </div>
                </div>
                <div className="card bg-base-100 border border-base-300">
                  <div className="card-body p-2.5 sm:p-3.5 gap-1">
                    <span className="font-jp text-xl sm:text-2xl font-bold text-primary leading-none block">漢</span>
                    <p className="text-xs font-semibold m-0">Kanji</p>
                    <p className="text-[10px] sm:text-xs text-base-content/60 m-0 leading-snug">Ilustrasi &amp; JFT</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1 max-w-md w-full pb-1 sm:pb-0">
              <button
                type="button"
                disabled={loggingIn}
                onClick={() => void handleGoogleLogin()}
                className="btn btn-primary btn-block gap-2"
              >
                {loggingIn ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <svg className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.19 7.21 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.03C.37 7.49 0 8.97 0 10.5c0 1.53.37 3.01 1.03 4.32l4-2.78Z" />
                    <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.29 0 12 0 7.21 0 3.05 2.81 1.03 6.82l4 3.14c.98-2.94 3.73-5.21 6.97-5.21Z" />
                  </svg>
                )}
                <span>{loggingIn ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}</span>
                {!loggingIn && <ArrowRight className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onContinueGuest}
                className="btn btn-outline bg-base-100 border-base-300 btn-block"
              >
                Coba sebagai Tamu
              </button>

              <p className="text-[11px] text-base-content/55 m-0 leading-relaxed">
                Mode Tamu membuka penuh Hiragana &amp; Katakana, serta Bab 1 tiap level Kosakata &amp; Kanji.
              </p>
            </div>
          </motion.div>

          {/* Right: Static FSRS Preview Card (Desktop) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, delay: 0.05 }}
            className="hidden lg:block lg:col-span-5"
          >
            <div className="card bg-base-100 border border-base-300">
              <div className="card-body p-6 gap-5">
                <div className="flex items-center justify-between text-xs text-base-content/60">
                  <span>Pratinjau Kartu FSRS</span>
                  <span className="font-mono tabular-nums">JLPT N5 · Bab 1</span>
                </div>

                <div className="rounded-box bg-base-200 border border-base-300 py-10 text-center space-y-2">
                  <p className="font-jp text-7xl font-bold text-base-content leading-none m-0">水</p>
                  <p className="text-sm font-medium text-base-content/65 m-0">Air · みず · スイ</p>
                </div>

                <div className="grid grid-cols-4 gap-2" aria-hidden="true">
                  <span className="btn btn-soft btn-error btn-xs pointer-events-none">Lupa</span>
                  <span className="btn btn-soft btn-warning btn-xs pointer-events-none">Sulit</span>
                  <span className="btn btn-soft btn-primary btn-xs pointer-events-none">Ingat</span>
                  <span className="btn btn-soft btn-success btn-xs pointer-events-none">Mudah</span>
                </div>

                <div className="flex items-center justify-between text-xs text-base-content/60">
                  <span className="inline-flex items-center gap-1.5 text-success font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Offline-first
                  </span>
                  <span className="font-mono tabular-nums">Reset 00:00 WIB</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  )
}
