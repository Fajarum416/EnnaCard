import { useEffect, useReducer, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, CheckCircle2, RotateCcw, Volume2 } from 'lucide-react'
import type { Script } from '../data/kana'
import { buildDeck, buildDueKanaDeck, shuffle, type Card } from '../lib/deck'
import { accuracy, norm } from '../lib/romaji'
import { queueSession, recordAnswer } from '../lib/sync'
import { gradeObjectiveResponse } from '../lib/fsrs'
import { createResponseTimer } from '../lib/responseTimer'
import { scheduleFsrsReminderNotification } from '../lib/notifications'
import {
  fireQuizConfetti,
  playCorrectSound,
  playQuizWinSound,
  playWrongSound,
  speakJapanese,
} from '../lib/quizFeedback'
import { setQuizLeaveGuard } from '../lib/quizNavigationGuard'
import { SessionXpBadge } from '../components/SessionXpBadge'
import { scriptTitle } from '../components/TypeStyleSwitches'
import { ConfirmModal } from '../components/ui/Primitives'
import { KanjiCorrectOverlay } from '../components/kanji/KanjiCorrectOverlay'
import { useSelection } from '../store/useSelection'

interface PState {
  q: Card[]
  i: number
  ok: number
  bad: number
  mist: Card[]
  wrong: boolean
  rev: boolean
  lock: boolean
  cls: '' | 'ok' | 'bad'
  value: string
  mistakeDrill: boolean
}

type Act =
  | { t: 'type'; v: string }
  | { t: 'wrong' }
  | { t: 'good' }
  | { t: 'reveal' }
  | { t: 'next' }
  | { t: 'reset'; q: Card[]; mistakeDrill?: boolean }

const init = (q: Card[], mistakeDrill: boolean = false): PState => ({
  q,
  i: 0,
  ok: 0,
  bad: 0,
  mist: [],
  wrong: false,
  rev: false,
  lock: false,
  cls: '',
  value: '',
  mistakeDrill,
})

const markBad = (s: PState): PState =>
  s.wrong ? s : { ...s, wrong: true, bad: s.bad + 1, mist: [...s.mist, s.q[s.i]] }

function reducer(s: PState, a: Act): PState {
  switch (a.t) {
    case 'type':
      return { ...s, value: a.v, cls: '' }
    case 'wrong':
      return { ...markBad(s), cls: 'bad', value: '' }
    case 'good':
      return { ...s, lock: true, cls: 'ok', ok: s.wrong ? s.ok : s.ok + 1 }
    case 'reveal':
      return { ...markBad(s), rev: !s.rev }
    case 'next':
      return { ...s, i: s.i + 1, wrong: false, rev: false, lock: false, cls: '', value: '' }
    case 'reset':
      return init(a.q, a.mistakeDrill ?? false)
  }
}

function makeDeck(script: Script, onlyDue: boolean) {
  const st = useSelection.getState()
  if (onlyDue) {
    return buildDueKanaDeck(script, st.stats)
  }
  return buildDeck({ ...st, script }, { stats: st.stats, srsMode: st.srsMode })
}

function Session({ script, onlyDue }: { script: Script; onlyDue: boolean }) {
  const navigate = useNavigate()
  const [s, dispatch] = useReducer(reducer, undefined, () => init(makeDeck(script, onlyDue)))
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const startedAt = useRef(Date.now())
  const responseTimerRef = useRef(createResponseTimer())
  const saved = useRef(false)
  const [correctPulseKey, setCorrectPulseKey] = useState(0)
  const [pendingLeaveTo, setPendingLeaveTo] = useState<string | null>(null)
  const done = s.i >= s.q.length
  const card = s.q[s.i]
  const inProgress = !done && s.q.length > 0 && (s.i > 0 || s.wrong)

  useEffect(() => {
    if (!inProgress) {
      setQuizLeaveGuard(null)
      return
    }
    setQuizLeaveGuard((targetTo) => {
      setPendingLeaveTo(targetTo)
      return true
    })
    return () => setQuizLeaveGuard(null)
  }, [inProgress])

  useEffect(() => {
    responseTimerRef.current.reset()
    if (!done) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [s.i, s.q, done])

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) responseTimerRef.current.pause()
      else responseTimerRef.current.resume()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // catat sesi satu kali setiap putaran normal selesai (lewati jika drill ulangi kesalahan)
  useEffect(() => {
    if (!done) {
      saved.current = false
      if (s.i === 0) startedAt.current = Date.now()
      return
    }
    if (saved.current || !s.q.length) return
    saved.current = true
    const acc = accuracy(s.ok, s.q.length)
    fireQuizConfetti(acc)
    playQuizWinSound()
    if (s.mistakeDrill) return
    const { mode, comp } = useSelection.getState()
    void queueSession({
      script,
      mode,
      composite: comp,
      totalCards: s.q.length,
      correctCards: s.ok,
      durationSec: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)),
      startedAt: new Date(startedAt.current).toISOString(),
    })
  }, [done, s.i, s.q.length, s.ok, s.mistakeDrill, script])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const stat = (correct: boolean) => {
    if (!s.mistakeDrill && !s.wrong && card?.id) {
      const elapsedMs = responseTimerRef.current.getElapsedMs()
      const rating = gradeObjectiveResponse(correct, elapsedMs)
      void recordAnswer(card.id, correct, rating)
      void scheduleFsrsReminderNotification(true)
    }
  }
  const check = (value: string, enter: boolean) => {
    if (done || s.lock) return
    const v = norm(value)
    const a = norm(card.ans)
    if (!v) return
    if (v === a) {
      playCorrectSound()
      setCorrectPulseKey((k) => k + 1)
      stat(true)
      dispatch({ t: 'good' })
      timer.current = window.setTimeout(() => dispatch({ t: 'next' }), 320)
    } else if (enter || (card.kind !== 'word' && v.length >= a.length)) {
      playWrongSound()
      stat(false)
      dispatch({ t: 'wrong' })
    }
  }
  const reveal = () => {
    if (done || s.lock) return
    stat(false)
    dispatch({ t: 'reveal' })
    inputRef.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || s.lock) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('dialog[open], dialog.modal-open')) return

      const target = e.target as HTMLElement | null
      const inInput = target === inputRef.current
      const inOtherField =
        !inInput &&
        (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT' || target?.isContentEditable)
      if (inOtherField) return

      if (e.key === ' ') {
        e.preventDefault()
        reveal()
      } else if (e.key === 'Enter') {
        e.preventDefault()
        check(s.value, true)
      } else if (!inInput && e.key === 'Backspace') {
        e.preventDefault()
        dispatch({ t: 'type', v: s.value.slice(0, -1) })
      } else if (!inInput && /^[a-zA-Z'-]$/.test(e.key)) {
        e.preventDefault()
        const next = s.value + e.key
        dispatch({ t: 'type', v: next })
        check(next, false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const backUrl = `/${script}/${useSelection.getState().mode === 'char' ? 'flashcard' : 'word'}`

  if (!s.q.length) {
    if (onlyDue) {
      return (
        <div className="w-full max-w-md mx-auto py-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-box bg-success/15 text-success flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-base-content m-0">Semua Jatuh Tempo Selesai</h1>
            <p className="text-xs text-base-content/65 m-0">
              Tidak ada huruf {scriptTitle(script)} yang sedang jatuh tempo saat ini.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Link
              className="btn btn-primary btn-sm no-underline"
              to={`/practice/${script}`}
              onClick={() => {
                const cur = useSelection.getState()
                if (cur.sel[script].length === 0 && cur.selY[script].length === 0) {
                  cur.useDefault(script)
                }
              }}
            >
              Latihan Bebas
            </Link>
            <Link
              className="btn btn-outline border-base-300 btn-sm no-underline"
              to={backUrl}
            >
              Kembali
            </Link>
          </div>
        </div>
      )
    }
    const word = useSelection.getState().mode === 'word'
    return (
      <div className="w-full max-w-md mx-auto py-10 text-center space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-base-content m-0">Belum Ada Kartu Terpilih</h1>
          <p className="text-xs text-base-content/65 m-0 leading-relaxed">
            {word ? 'Tidak ada kata yang cocok dengan kolom yang dipilih.' : 'Belum ada kolom yang dipilih.'}
            {' '}Pilih baris huruf di Daftar {scriptTitle(script)}, atau mulai dengan baris dasar.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              const st = useSelection.getState()
              st.setScript(script)
              st.useDefault(script)
              dispatch({ t: 'reset', q: makeDeck(script, onlyDue) })
            }}
          >
            Pakai Baris Dasar
          </button>
          <Link
            className="btn btn-outline border-base-300 btn-sm no-underline"
            to={backUrl}
          >
            Kembali
          </Link>
        </div>
      </div>
    )
  }

  if (done) {
    const remainingDue = onlyDue ? buildDueKanaDeck(script, useSelection.getState().stats) : []
    const acc = accuracy(s.ok, s.q.length)
    return (
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className="w-full max-w-md mx-auto py-1"
      >
        <div className="card bg-base-100 border border-base-300 text-center">
          <div className="card-body p-4 sm:p-5 gap-3.5">
            <div className="space-y-0.5">
              <h1 className="text-lg font-bold text-base-content m-0">Sesi Latihan Selesai</h1>
              <p className="text-xs text-base-content/60 m-0">
                {scriptTitle(script)} · {s.q.length} kartu
              </p>
            </div>

            <div className="stats stats-horizontal bg-base-200 border border-base-300 w-full">
              <div className="stat py-2 px-2 place-items-center">
                <div className="stat-title text-[10px]">Benar</div>
                <div className="stat-value font-mono text-lg text-success">{s.ok}</div>
              </div>
              <div className="stat py-2 px-2 place-items-center">
                <div className="stat-title text-[10px]">Salah</div>
                <div className="stat-value font-mono text-lg text-error">{s.bad}</div>
              </div>
              <div className="stat py-2 px-2 place-items-center">
                <div className="stat-title text-[10px]">Akurasi</div>
                <div className="stat-value font-mono text-lg">{acc}%</div>
              </div>
            </div>

            {s.mistakeDrill ? (
              <div role="status" className="alert alert-warning alert-soft py-2 px-3 text-xs text-center flex justify-center">
                <span>Latihan perbaikan: tidak mengubah jadwal dan tidak mendapat XP.</span>
              </div>
            ) : (
              <SessionXpBadge module="kana" totalCards={s.q.length} correctCards={s.ok} />
            )}

            {s.mist.length > 0 && (
              <div className="text-left space-y-1.5 border-t border-base-300 pt-2.5">
                <p className="text-[11px] font-semibold text-base-content m-0">Daftar Kesalahan</p>
                <div className="flex flex-wrap gap-1.5">
                  {s.mist.map((m, idx) => (
                    <span
                      key={`${m.id}-${idx}`}
                      className="badge badge-soft badge-error badge-md gap-1.5 py-3"
                    >
                      <span className="font-jp font-bold">{m.front}</span>
                      <span className="font-mono">{m.ans}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
              {s.mist.length > 0 && (
                <button
                  type="button"
                  className="btn btn-warning btn-sm"
                  onClick={() => dispatch({ t: 'reset', q: shuffle(s.mist), mistakeDrill: true })}
                >
                  Ulangi Kesalahan
                </button>
              )}
              {onlyDue && remainingDue.length === 0 ? (
                <Link
                  className="btn btn-primary btn-sm no-underline"
                  to={`/practice/${script}`}
                  onClick={() => {
                    const cur = useSelection.getState()
                    if (cur.sel[script].length === 0 && cur.selY[script].length === 0) {
                      cur.useDefault(script)
                    }
                  }}
                >
                  Latihan Bebas
                </Link>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm gap-1.5"
                  onClick={() => dispatch({ t: 'reset', q: makeDeck(script, onlyDue), mistakeDrill: false })}
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Ulangi Sesi
                </button>
              )}
              <Link className="btn btn-outline border-base-300 btn-sm no-underline" to={backUrl}>
                Kembali
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    )
  }

  const kanaSizeClass =
    card.kind === 'comp'
      ? 'text-5xl sm:text-6xl font-bold leading-none'
      : card.kind === 'word'
        ? 'text-4xl sm:text-5xl font-bold leading-none'
        : 'text-6xl sm:text-7xl font-bold leading-none'

  const inpBorderClass =
    s.cls === 'ok'
      ? 'input-success text-success'
      : s.cls === 'bad'
        ? 'input-error text-error animate-[sh_0.3s]'
        : ''

  return (
    <div className="w-full max-w-md mx-auto space-y-3">
      <KanjiCorrectOverlay triggerKey={correctPulseKey} />

      {/* Top Live Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => (inProgress ? setPendingLeaveTo(backUrl) : navigate(backUrl))}
            className="btn btn-outline border-base-300 btn-square btn-sm shrink-0"
            aria-label="Kembali"
            title="Kembali"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <progress
            className="progress progress-primary flex-1 h-2"
            value={s.i}
            max={Math.max(1, s.q.length)}
          />
          <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
            <span className="badge badge-soft badge-success badge-sm font-semibold">✓ {s.ok}</span>
            <span className="badge badge-soft badge-error badge-sm font-semibold">✕ {s.bad}</span>
            <span className="badge badge-outline border-base-300 text-base-content/75 badge-sm">
              {s.q.length - s.i}
            </span>
          </div>
        </div>
      </div>

      {s.mistakeDrill && (
        <div role="status" className="alert alert-warning alert-soft py-2 px-3 text-xs text-center flex justify-center">
          <span>Latihan perbaikan: tidak mengubah jadwal dan tidak mendapat XP.</span>
        </div>
      )}

      {/* Main Practice Card */}
      <div className="card bg-base-100 border border-base-300 text-center">
        <div className="card-body px-5 py-6 sm:px-7 sm:py-8 gap-6">
          <div className="flex items-center justify-between text-[11px] text-base-content/60">
            <div className="flex items-center gap-1.5">
              {s.mistakeDrill && (
                <span className="badge badge-soft badge-warning badge-xs font-semibold">
                  Latihan Perbaikan
                </span>
              )}
              {onlyDue && (
                <span className="badge badge-soft badge-warning badge-xs font-semibold">
                  Ulang Jatuh Tempo
                </span>
              )}
            </div>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => speakJapanese(card.front, 0)}
              className="btn btn-ghost btn-square btn-xs"
              aria-label="Dengarkan pelafalan Jepang"
              title="Dengarkan pelafalan Jepang"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          <div className="flip-3d-scene w-full flex justify-center py-4 sm:py-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={s.i}
                initial={{ opacity: 0, x: 18, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -18, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 340, damping: 28 }}
              >
                <div
                  className={`grid [grid-template-areas:'stack'] place-items-center transition-transform duration-500 flip-3d-inner ${
                    s.rev ? 'is-flipped' : ''
                  }`}
                >
                  <div
                    aria-hidden={s.rev}
                    className={`[grid-area:stack] flip-3d-face flex flex-col items-center justify-center ${
                      s.rev ? 'flip-3d-face-hidden' : ''
                    }`}
                  >
                    <p className={`font-jp text-center m-0 ${kanaSizeClass}`}>{card.front}</p>
                    {card.kind === 'word' && card.note && (
                      <p className="text-xs text-base-content/65 pt-1 mb-0">Arti: {card.note}</p>
                    )}
                  </div>
                  <div
                    aria-hidden={!s.rev}
                    className={`[grid-area:stack] flip-3d-face-back flex flex-col items-center justify-center ${
                      !s.rev ? 'flip-3d-face-hidden' : ''
                    }`}
                  >
                    <div className="text-4xl sm:text-5xl font-bold font-mono text-primary leading-tight">
                      {card.ans}
                    </div>
                    {card.note && (
                      <div className="text-base-content/65 text-xs mt-1.5">{card.note}</div>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="space-y-4">
            <input
              ref={inputRef}
              className={`input input-md w-full text-center text-base font-mono focus:outline-none focus-visible:outline-none focus:border-base-300 focus:shadow-none ${inpBorderClass}`}
              value={s.value}
              placeholder="Ketik romaji..."
              inputMode="text"
              enterKeyHint="go"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Ketik romaji"
              onChange={(e) => {
                if (s.lock) return
                dispatch({ t: 'type', v: e.target.value })
                check(e.target.value, false)
              }}
            />

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-base-content/45 hidden sm:inline">
                Otomatis dikoreksi saat mengetik · Spasi: lihat jawaban
              </span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                className="btn btn-outline border-base-300 btn-sm w-full sm:w-auto px-5"
                onClick={reveal}
              >
                {s.rev ? 'Sembunyikan' : 'Lihat Jawaban'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingLeaveTo)}
        title="Keluar dari Sesi Latihan?"
        description={`Sesi latihan ${scriptTitle(script)} masih berjalan (${s.i} dari ${s.q.length} kartu selesai). Yakin ingin keluar sekarang?`}
        confirmLabel="Ya, Keluar"
        cancelLabel="Lanjut Latihan"
        danger
        onCancel={() => setPendingLeaveTo(null)}
        onConfirm={() => {
          const target = pendingLeaveTo
          setPendingLeaveTo(null)
          setQuizLeaveGuard(null)
          dispatch({ t: 'reset', q: [], mistakeDrill: false })
          if (target) navigate(target)
        }}
      />
    </div>
  )
}

export default function Practice() {
  const { script } = useParams()
  const location = useLocation()
  const mode = useSelection((s) => s.mode)
  const comp = useSelection((s) => s.comp)
  const setScript = useSelection((s) => s.setScript)
  const onlyDue = new URLSearchParams(location.search).get('due') === '1'
  useEffect(() => {
    if (script === 'hiragana' || script === 'katakana') {
      setScript(script)
    }
  }, [script, setScript])
  if (script !== 'hiragana' && script !== 'katakana') return <Navigate to="/" replace />
  return (
    <Session
      key={`${onlyDue ? `${script}-due` : `${script}-${mode}-${comp}`}-${location.key}`}
      script={script}
      onlyDue={onlyDue}
    />
  )
}
