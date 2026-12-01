import confetti from 'canvas-confetti'
import type { KanjiItem } from '../data/kanji/types'

const SFX_STORAGE_KEY = 'kanji_quiz_sfx_v1'

let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx()
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

export function isQuizSfxEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SFX_STORAGE_KEY)
    if (raw === null) return true
    return raw !== 'false'
  } catch {
    return true
  }
}

export function setQuizSfxEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SFX_STORAGE_KEY, enabled ? 'true' : 'false')
  } catch {
    // ignore storage quota errors
  }
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak: number = 0.08,
  delaySec: number = 0,
): void {
  if (!isQuizSfxEnabled()) return
  const ctx = getAudioContext()
  if (!ctx) return

  const start = ctx.currentTime + delaySec
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = type
  osc.frequency.setValueAtTime(freqStart, start)
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + durationSec)
  }

  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(start)
  osc.stop(start + durationSec + 0.02)
}

export function playTapSound(): void {
  playTone(520, 700, 0.045, 'sine', 0.055)
}

export function playCorrectSound(): void {
  playTone(523.25, 523.25, 0.09, 'triangle', 0.28, 0)
  playTone(659.25, 659.25, 0.11, 'triangle', 0.28, 0.065)
  playTone(783.99, 783.99, 0.16, 'triangle', 0.3, 0.13)
}

let wrongAudio: HTMLAudioElement | null = null

export function playWrongSound(): void {
  if (!isQuizSfxEnabled()) return
  if (typeof Audio !== 'undefined') {
    try {
      if (!wrongAudio) {
        wrongAudio = new Audio('/sounds/incorrect.mp3')
        wrongAudio.preload = 'auto'
        wrongAudio.volume = 0.35
      }
      wrongAudio.currentTime = 0
      void wrongAudio.play().catch(() => {
        playTone(190, 135, 0.18, 'sawtooth', 0.015, 0)
      })
      return
    } catch {
      // fallback to synthesized tone
    }
  }
  playTone(190, 135, 0.18, 'sawtooth', 0.015, 0)
}

export function playStageCompleteSound(): void {
  playTone(523.25, 523.25, 0.08, 'triangle', 0.07, 0)
  playTone(659.25, 659.25, 0.08, 'triangle', 0.07, 0.07)
  playTone(783.99, 783.99, 0.09, 'triangle', 0.07, 0.14)
  playTone(1046.5, 1046.5, 0.22, 'triangle', 0.085, 0.21)
}

export function playQuizWinSound(): void {
  playTone(523.25, 523.25, 0.09, 'triangle', 0.075, 0)
  playTone(659.25, 659.25, 0.09, 'triangle', 0.075, 0.08)
  playTone(783.99, 783.99, 0.09, 'triangle', 0.075, 0.16)
  playTone(1046.5, 1046.5, 0.28, 'triangle', 0.095, 0.24)
}

export function triggerHaptic(kind: 'tap' | 'success' | 'error'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  try {
    if (kind === 'tap') navigator.vibrate(12)
    else if (kind === 'success') navigator.vibrate([18, 30, 24])
    else navigator.vibrate([35, 30, 35])
  } catch {
    // ignore unsupported environments
  }
}

export function fireQuizConfetti(accuracy: number): void {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  const particleCount = accuracy >= 80 ? 85 : 45
  try {
    void confetti({
      particleCount,
      spread: 70,
      origin: { y: 0.62 },
    })
    if (accuracy >= 80) {
      window.setTimeout(() => {
        void confetti({
          particleCount: 45,
          angle: 60,
          spread: 55,
          origin: { x: 0.1, y: 0.7 },
        })
        void confetti({
          particleCount: 45,
          angle: 120,
          spread: 55,
          origin: { x: 0.9, y: 0.7 },
        })
      }, 220)
    }
  } catch {
    // ignore canvas errors
  }
}

// ================= TEXT-TO-SPEECH (ja-JP) =================

let speechTimerId: number | null = null
let pendingSpeechFinish: (() => void) | null = null

function flushPendingSpeechFinish(): void {
  if (pendingSpeechFinish) {
    const cb = pendingSpeechFinish
    pendingSpeechFinish = null
    cb()
  }
}

function cleanKanaReading(raw?: string): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed || trimmed === '-') return ''
  // Remove romaji in parentheses and okurigana/morpheme separators like ・ or spaces
  const withoutParens = trimmed.replace(/\([^)]*\)/g, '').trim()
  const firstVariant = withoutParens.split(/[、,／/]/)[0]?.trim() ?? ''
  return firstVariant.replace(/[・\s]+/g, '')
}

/**
 * Menentukan teks Jepang paling akurat untuk dibacakan oleh mesin TTS `ja-JP`.
 * - Kata majemuk / ber-okurigana (>= 2 huruf): gunakan bentuk kata langsung agar pitch alami.
 * - Kanji tunggal (1 huruf): utamakan bacaan kana bersih (kunyomi -> onyomi -> kanji).
 */
export function getKanjiSpeechText(
  item: Pick<KanjiItem, 'kanji' | 'kunyomi' | 'onyomi'>,
): string {
  const kanjiText = item.kanji.trim()
  if (Array.from(kanjiText).length >= 2) {
    return kanjiText
  }
  return cleanKanaReading(item.kunyomi) || cleanKanaReading(item.onyomi) || kanjiText
}

export function stopJapaneseSpeech(): void {
  if (speechTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(speechTimerId)
    speechTimerId = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // ignore unsupported environments
    }
  }
  // Pastikan callback onDone yang sedang menunggu tetap terpanggil agar UI kuis tidak pernah membeku
  flushPendingSpeechFinish()
}

export function speakJapanese(text: string, delayMs: number = 120, onDone?: () => void): void {
  const clean = text.trim()
  let finished = false
  const finishOnce = () => {
    if (finished) return
    finished = true
    if (pendingSpeechFinish === finishOnce) {
      pendingSpeechFinish = null
    }
    onDone?.()
  }

  if (!clean || !isQuizSfxEnabled() || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    finishOnce()
    return
  }

  stopJapaneseSpeech()
  pendingSpeechFinish = finishOnce

  const runSpeak = () => {
    speechTimerId = null
    if (!isQuizSfxEnabled()) {
      finishOnce()
      return
    }
    try {
      const synth = window.speechSynthesis
      const utterance = new SpeechSynthesisUtterance(clean)
      utterance.lang = 'ja-JP'
      utterance.rate = 0.7
      const voices = synth.getVoices?.() ?? []
      const jpVoice =
        voices.find((v) => v.lang.toLowerCase() === 'ja-jp') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('ja'))
      if (jpVoice) {
        utterance.voice = jpVoice
      }

      const safetyTimer = window.setTimeout(finishOnce, 2600)
      utterance.onend = () => {
        window.clearTimeout(safetyTimer)
        finishOnce()
      }
      utterance.onerror = () => {
        window.clearTimeout(safetyTimer)
        finishOnce()
      }

      synth.speak(utterance)
    } catch {
      finishOnce()
    }
  }

  if (delayMs > 0) {
    speechTimerId = window.setTimeout(runSpeak, delayMs)
  } else {
    runSpeak()
  }
}
