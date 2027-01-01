import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import { isNativeApp } from '../lib/capacitor'

export function InstallPrompt() {
  const [showIOS, setShowIOS] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (isNativeApp()) return
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true

    if (isStandalone) return

    const userAgent = window.navigator.userAgent.toLowerCase()
    const isIOS = /iphone|ipad|ipod/.test(userAgent)

    if (isIOS) {
      const hasSeenBanner = localStorage.getItem('ios-install-dismissed')
      if (!hasSeenBanner) {
        setShowIOS(true)
      }
    }

    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }

    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const handleInstallClick = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') {
      setDeferredPrompt(null)
    }
  }

  const dismissIOS = () => {
    setDismissed(true)
    setShowIOS(false)
    localStorage.setItem('ios-install-dismissed', '1')
  }

  if (dismissed) return null

  if (showIOS) {
    return (
      <div className="mb-3">
        <div role="alert" className="alert bg-base-100 border border-primary/35 shadow-sm py-2.5 px-3 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0 text-xs leading-snug text-base-content">
            <strong>Pasang EnnaCard di iPhone/iPad:</strong> Ketuk <strong>Bagikan</strong> (⎋) di Safari, lalu pilih{' '}
            <strong>Tambah ke Layar Utama</strong> untuk akses offline cepat.
          </div>
          <button
            type="button"
            onClick={dismissIOS}
            className="btn btn-ghost btn-xs btn-square shrink-0"
            aria-label="Tutup banner"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    )
  }

  if (deferredPrompt) {
    return (
      <div className="mb-3">
        <div role="alert" className="alert bg-base-100 border border-base-300 shadow-sm py-2.5 px-3 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold m-0 text-base-content">Pasang EnnaCard</p>
            <p className="text-[11px] text-base-content/60 truncate m-0">
              Akses cepat offline di layar utama
            </p>
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            className="btn btn-primary btn-xs whitespace-nowrap"
          >
            Pasang
          </button>
          <button
            type="button"
            onClick={() => setDeferredPrompt(null)}
            className="btn btn-ghost btn-xs btn-square shrink-0"
            aria-label="Tutup banner"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    )
  }

  return null
}
