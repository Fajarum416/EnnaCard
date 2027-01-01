import React, { useEffect, useState } from 'react'
import { Crown, Moon, Sun, X } from 'lucide-react'
import { BANNER_PRESETS } from '../../lib/profileAssets'
import type { CardFrameStyle } from '../../store/useAuth'
import type { LeagueTier } from '../../lib/leaderboard'

export function ThemeToggle({
  theme,
  onToggle,
}: {
  theme: 'light' | 'dark'
  onToggle: () => void
}) {
  const isDark = theme === 'dark'
  return (
    <label
      className="toggle toggle-primary toggle-sm text-base-content cursor-pointer shrink-0"
      title={isDark ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap'}
      aria-label="Ganti tema"
    >
      <input type="checkbox" checked={isDark} onChange={onToggle} />
      <Sun className="w-3 h-3" aria-hidden="true" />
      <Moon className="w-3 h-3" aria-hidden="true" />
    </label>
  )
}

export function AvatarDisplay({
  avatar,
  name,
  size = 40,
  ringClass = '',
  className = '',
}: {
  avatar?: string | null
  name: string
  size?: number
  ringClass?: string
  className?: string
}) {
  const [imgErr, setImgErr] = useState(false)

  useEffect(() => {
    setImgErr(false)
  }, [avatar])

  const dimensionStyle: React.CSSProperties = { width: size, height: size }
  const hasUrl = Boolean(avatar && avatar.trim())

  if (hasUrl && !imgErr) {
    return (
      <div className={`avatar shrink-0 ${className}`}>
        <div style={dimensionStyle} className={`rounded-full overflow-hidden bg-base-200 ${ringClass}`}>
          <img
            src={avatar!}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className="block w-full h-full object-cover"
          />
        </div>
      </div>
    )
  }

  return (
    <div className={`avatar avatar-placeholder shrink-0 ${className}`} aria-label={name}>
      <div
        style={dimensionStyle}
        className={`rounded-full bg-primary/15 text-primary font-jp font-bold select-none ${ringClass}`}
      >
        <span style={{ fontSize: Math.max(12, Math.round(size * 0.42)) }}>
          {name ? name.charAt(0).toUpperCase() : 'え'}
        </span>
      </div>
    </div>
  )
}

export function ProfileBanner({
  banner,
  className = 'h-24',
  children,
}: {
  banner?: string | null
  className?: string
  children?: React.ReactNode
}) {
  const [imgErr, setImgErr] = useState(false)

  useEffect(() => {
    setImgErr(false)
  }, [banner])

  const isUrl =
    Boolean(banner) &&
    (banner!.startsWith('data:') || banner!.startsWith('/') || banner!.startsWith('http'))
  const preset = banner ? BANNER_PRESETS.find((p) => p.id === banner) : undefined

  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={
        !isUrl && preset
          ? { backgroundImage: preset.gradient }
          : !isUrl
          ? {
              backgroundImage:
                'linear-gradient(125deg, color-mix(in oklab, var(--color-primary) 26%, var(--color-base-200)) 0%, color-mix(in oklab, var(--color-primary) 12%, var(--color-base-200)) 60%, var(--color-base-300) 100%)',
            }
          : undefined
      }
    >
      {isUrl && !imgErr ? (
        <img
          src={banner!}
          alt="Banner profil"
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="block w-full h-full object-cover"
        />
      ) : preset ? (
        <>
          <div
            className="absolute -right-6 -top-8 w-36 h-36 rounded-full border-[14px] pointer-events-none"
            style={{ borderColor: preset.accent }}
            aria-hidden="true"
          />
          <span
            className="absolute right-4 bottom-0 font-jp font-black leading-none select-none pointer-events-none text-white/20"
            style={{ fontSize: '4.5rem' }}
            aria-hidden="true"
          >
            {preset.kanji}
          </span>
        </>
      ) : (
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 85% 20%, color-mix(in oklab, var(--color-primary) 35%, transparent) 0%, transparent 55%)',
          }}
          aria-hidden="true"
        />
      )}
      <div
        className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/25 via-transparent to-black/10"
        aria-hidden="true"
      />
      {children}
    </div>
  )
}

export function getCardFrameClasses(
  frame: CardFrameStyle | string | null | undefined,
  rank: number | null | undefined,
) {
  const effective = frame || 'auto'
  const showCrown = rank === 1
  const rankTextClass =
    rank === 1
      ? 'text-amber-600 dark:text-amber-400'
      : rank === 2
      ? 'text-slate-600 dark:text-slate-300'
      : rank === 3
      ? 'text-orange-700 dark:text-orange-400'
      : 'text-base-content/60'

  if (effective === 'auto') {
    if (rank === 1) {
      return {
        auraClass: 'aura aura-rainbow w-full block',
        surfaceClass: 'bg-base-100',
        borderClass: 'border-amber-500/45',
        ringClass: 'ring-2 ring-amber-400 ring-offset-2 ring-offset-base-100',
        rankTextClass,
        showCrown,
      }
    }
    if (rank === 2) {
      return {
        auraClass: 'aura aura-silver aura-sm w-full block',
        surfaceClass: 'bg-base-100',
        borderClass: 'border-slate-400/45',
        ringClass: 'ring-2 ring-slate-300 ring-offset-2 ring-offset-base-100',
        rankTextClass,
        showCrown,
      }
    }
    if (rank === 3) {
      return {
        auraClass: 'aura aura-bronze aura-sm w-full block',
        surfaceClass: 'bg-base-100',
        borderClass: 'border-amber-700/45',
        ringClass: 'ring-2 ring-amber-600/80 ring-offset-2 ring-offset-base-100',
        rankTextClass,
        showCrown,
      }
    }
    return {
      auraClass: '',
      surfaceClass: 'bg-base-100',
      borderClass: 'border-base-300',
      ringClass: 'ring-2 ring-base-100',
      rankTextClass,
      showCrown,
    }
  }

  if (effective === 'primary') {
    return {
      auraClass: '',
      surfaceClass: 'bg-base-100',
      borderClass: 'border-primary/60 ring-1 ring-primary/25',
      ringClass: 'ring-2 ring-primary ring-offset-2 ring-offset-base-100',
      rankTextClass,
      showCrown,
    }
  }
  if (effective === 'sakura') {
    return {
      auraClass: '',
      surfaceClass: 'bg-base-100',
      borderClass: 'border-pink-400/70 ring-1 ring-pink-400/25',
      ringClass: 'ring-2 ring-pink-400 ring-offset-2 ring-offset-base-100',
      rankTextClass,
      showCrown,
    }
  }
  if (effective === 'emerald') {
    return {
      auraClass: '',
      surfaceClass: 'bg-base-100',
      borderClass: 'border-emerald-500/60 ring-1 ring-emerald-500/25',
      ringClass: 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-base-100',
      rankTextClass,
      showCrown,
    }
  }
  if (effective === 'amber') {
    return {
      auraClass: '',
      surfaceClass: 'bg-base-100',
      borderClass: 'border-amber-500/65 ring-1 ring-amber-500/25',
      ringClass: 'ring-2 ring-amber-500 ring-offset-2 ring-offset-base-100',
      rankTextClass,
      showCrown,
    }
  }

  return {
    auraClass: '',
    surfaceClass: 'bg-base-100',
    borderClass: 'border-base-300',
    ringClass: 'ring-2 ring-base-100',
    rankTextClass,
    showCrown,
  }
}

export function RankCrownBadge({ size = 18 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-sm border border-amber-200"
      style={{ width: size + 8, height: size + 8 }}
      aria-label="Peringkat 1"
      title="Peringkat #1 Liga"
    >
      <Crown style={{ width: size - 3, height: size - 3 }} strokeWidth={2.5} />
    </span>
  )
}

export function LeagueMedalSvg({ tier, size = 28 }: { tier: LeagueTier; size?: number }) {
  const icons: Record<LeagueTier, string> = {
    bronze: '/bronze-svg.svg',
    silver: '/silver.svg',
    gold: '/gold.svg',
    diamond: '/diamond.svg',
  }
  return (
    <img
      src={icons[tier]}
      alt={`Medali ${tier}`}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shrink-0 object-contain select-none"
      draggable={false}
    />
  )
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <dialog className="modal modal-open modal-bottom sm:modal-middle" open>
      <div className="modal-box bg-base-100 border border-base-300 p-4 sm:p-5 space-y-3 pb-safe sm:pb-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-bold text-base-content m-0">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            className="btn btn-ghost btn-xs btn-square"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs sm:text-sm text-base-content/70 leading-relaxed m-0">{description}</p>
        <div className="modal-action mt-2 grid grid-cols-2 sm:flex gap-2">
          <button type="button" onClick={onCancel} className="btn btn-outline border-base-300 btn-sm">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`btn btn-sm ${danger ? 'btn-error' : 'btn-primary'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
      <div className="modal-backdrop bg-black/50" onClick={onCancel} />
    </dialog>
  )
}
