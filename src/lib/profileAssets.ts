import type { CardFrameStyle } from '../store/useAuth'
import type { LeagueTier } from './leaderboard'

export interface BannerPreset {
  id: string
  label: string
  kanji: string
  gradient: string
  accent: string
  swatch: string
}

export const BANNER_PRESETS: BannerPreset[] = [
  {
    id: 'preset:sakura',
    label: 'Sakura',
    kanji: '桜',
    gradient: 'linear-gradient(125deg, #FBCFE8 0%, #F472B6 48%, #9D174D 100%)',
    accent: 'rgba(255,255,255,0.28)',
    swatch: '#EC4899',
  },
  {
    id: 'preset:fuji',
    label: 'Fuji',
    kanji: '山',
    gradient: 'linear-gradient(125deg, #1E3A8A 0%, #2563EB 52%, #38BDF8 100%)',
    accent: 'rgba(255,255,255,0.24)',
    swatch: '#2563EB',
  },
  {
    id: 'preset:shibuya',
    label: 'Shibuya',
    kanji: '夜',
    gradient: 'linear-gradient(125deg, #0F172A 0%, #312E81 55%, #00C4B3 100%)',
    accent: 'rgba(255,255,255,0.22)',
    swatch: '#312E81',
  },
  {
    id: 'preset:matcha',
    label: 'Matcha',
    kanji: '茶',
    gradient: 'linear-gradient(125deg, #064E3B 0%, #059669 55%, #6EE7B7 100%)',
    accent: 'rgba(255,255,255,0.24)',
    swatch: '#059669',
  },
  {
    id: 'preset:kintsugi',
    label: 'Kintsugi',
    kanji: '金',
    gradient: 'linear-gradient(125deg, #1C1917 0%, #78350F 55%, #F59E0B 100%)',
    accent: 'rgba(254,243,199,0.26)',
    swatch: '#D97706',
  },
]

export interface CardFrameOption {
  id: CardFrameStyle
  label: string
  desc: string
  dot: string
}

export const CARD_FRAME_OPTIONS: CardFrameOption[] = [
  { id: 'auto', label: 'Ikuti Peringkat', desc: 'Aura otomatis Top 3', dot: 'linear-gradient(135deg,#F59E0B,#2563EB)' },
  { id: 'none', label: 'Polos', desc: 'Bersih tanpa aksen', dot: '#CBD5E1' },
  { id: 'primary', label: 'Biru', desc: 'Aksen utama EnnaCard', dot: '#2563EB' },
  { id: 'sakura', label: 'Sakura', desc: 'Merah muda lembut', dot: '#EC4899' },
  { id: 'emerald', label: 'Zamrud', desc: 'Hijau segar', dot: '#10B981' },
  { id: 'amber', label: 'Emas', desc: 'Hangat keemasan', dot: '#F59E0B' },
]

export const AVATAR_PRESET_SEEDS = ['Kitsune', 'Sakura', 'Fuji', 'Neko', 'Daruma', 'Samurai'] as const

export const LEAGUE_DISPLAY_ID: Record<
  LeagueTier,
  { name: string; short: string; color: string; accent: string }
> = {
  bronze: {
    name: 'Liga Perunggu',
    short: 'Perunggu',
    color: '#B45309',
    accent: 'text-amber-700 dark:text-amber-400',
  },
  silver: {
    name: 'Liga Perak',
    short: 'Perak',
    color: '#64748B',
    accent: 'text-slate-600 dark:text-slate-300',
  },
  gold: {
    name: 'Liga Emas',
    short: 'Emas',
    color: '#CA8A04',
    accent: 'text-yellow-700 dark:text-yellow-400',
  },
  diamond: {
    name: 'Liga Berlian',
    short: 'Berlian',
    color: '#0284C7',
    accent: 'text-sky-600 dark:text-sky-400',
  },
}
