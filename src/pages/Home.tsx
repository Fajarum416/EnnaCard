import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play } from 'lucide-react'
import { SlidingTabs } from '../components/Segmented'
import { COL_IDS, TABLE, YOON_IDS, YOON_TABLE, type Kana, type Script } from '../data/kana'
import { COMP_WORDS, WORDS } from '../data/words'
import { buildDeck, compositeWordOk, selectedChars, wordOk, type Mode } from '../lib/deck'
import { ALL_LEARNING_MODULES, isModuleEnabled } from '../lib/learningPreferences'
import { masteryLevel, type Level } from '../lib/mastery'
import { isDue } from '../lib/srs'
import { useAuth } from '../store/useAuth'
import { useSelection } from '../store/useSelection'

interface Props {
  script: Script
  mode: Mode
  onHint: (msg: string) => void
}

type KanaGroup = 'dasar' | 'dakuten' | 'yoon'

const DASAR_IDS = COL_IDS.slice(0, 11) // a, ka, sa, ta, na, ha, ma, ya, ra, wa, n
const DAKUTEN_IDS = COL_IDS.slice(11) // ga, za, da, ba, pa

const CELL_TONE: Record<Level, string> = {
  none: 'bg-base-200 text-base-content',
  weak: 'bg-error/15 text-error',
  learning: 'bg-warning/15 text-warning',
  almost: 'bg-primary/15 text-primary',
  mastered: 'bg-success/15 text-success',
}

export default function Home({ script, mode, onHint }: Props) {
  const navigate = useNavigate()
  const st = useSelection()
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const profile = useAuth((s) => s.profile)
  const enabledModules =
    user && role !== 'admin' && profile ? profile.enabledModules : ALL_LEARNING_MODULES
  const canSwitchScript =
    isModuleEnabled(enabledModules, 'hiragana') && isModuleEnabled(enabledModules, 'katakana')

  const [group, setGroup] = useState<KanaGroup>(() => (st.comp ? 'yoon' : 'dasar'))
  const [dueOnly, setDueOnly] = useState(false)

  useEffect(() => {
    st.setScript(script)
    st.setMode(mode)
  }, [script, mode])

  useEffect(() => {
    if (st.comp && group !== 'yoon') setGroup('yoon')
    if (!st.comp && group === 'yoon') setGroup('dasar')
  }, [st.comp])

  const handleGroupChange = (next: KanaGroup) => {
    setGroup(next)
    st.setComp(next === 'yoon')
  }

  const sc = script
  const isYoon = group === 'yoon'
  const chars = selectedChars(st, sc)
  const totalDue = chars.filter((c) => {
    const stat = st.stats[`${sc}:${c.k}`]
    return Boolean(stat && stat.ok + stat.no > 0 && isDue(stat))
  }).length
  const deck = buildDeck({ ...st, script: sc, mode }, { stats: st.stats, srsMode: st.srsMode })

  const activeRows =
    group === 'dasar' ? DASAR_IDS : group === 'dakuten' ? DAKUTEN_IDS : YOON_IDS

  const selectedCount = isYoon ? st.selY[sc].length : st.sel[sc].length
  const totalRowCount = isYoon ? YOON_IDS.length : COL_IDS.length

  const startPractice = () => {
    if (dueOnly && totalDue > 0) {
      navigate(`/practice/${sc}?due=1`)
      return
    }
    if (deck.length === 0) {
      onHint('Aktifkan minimal satu baris terlebih dahulu')
      return
    }
    navigate(`/practice/${sc}`)
  }

  const wordList = st.comp ? COMP_WORDS[sc] : WORDS[sc]

  return (
    <div className="space-y-3">
      {/* Compact Top Switcher Row */}
      <div className="flex items-center justify-between gap-2">
        {canSwitchScript ? (
          <SlidingTabs
            ariaLabel="Pilih Aksara Kana"
            value={sc}
            onChange={(next) => navigate(`/${next}/${mode === 'char' ? 'flashcard' : 'word'}`)}
            size="sm"
            options={[
              { value: 'hiragana', label: 'Hiragana' },
              { value: 'katakana', label: 'Katakana' },
            ]}
          />
        ) : (
          <h1 className="text-lg font-bold m-0">
            {sc === 'hiragana' ? 'Hiragana' : 'Katakana'}
          </h1>
        )}

        <SlidingTabs
          ariaLabel="Mode Latihan Kana"
          value={mode}
          onChange={(m) => navigate(`/${sc}/${m === 'char' ? 'flashcard' : 'word'}`)}
          size="sm"
          options={[
            { value: 'char', label: 'Huruf' },
            { value: 'word', label: 'Kata' },
          ]}
        />
      </div>

      {/* Compact Controls Card */}
      <section className="card bg-base-100 border border-base-300">
        <div className="card-body p-3 gap-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 text-base-content/70 min-w-0">
              <span className="truncate">
                {mode === 'word' ? 'Mode Kata · ' : ''}
                <strong className="font-mono text-base-content">
                  {mode === 'char' ? `${selectedCount}/${totalRowCount}` : deck.length}
                </strong>{' '}
                {mode === 'char' ? 'baris dipilih' : 'kata aktif'}
              </span>
            </div>

            <div className="join shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDueOnly(false)
                  st.selectAll(sc)
                }}
                className={`join-item btn btn-xs ${
                  !dueOnly && selectedCount === totalRowCount ? 'btn-primary' : 'btn-soft'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                disabled={selectedCount === 0 && !dueOnly}
                onClick={() => {
                  setDueOnly(false)
                  st.clearAll(sc)
                }}
                className="join-item btn btn-soft btn-xs"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode === 'char' && totalDue > 0 && (
              <label className="label cursor-pointer gap-1.5 px-2.5 py-1.5 rounded-field border border-base-300 bg-base-200/70 shrink-0">
                <input
                  type="checkbox"
                  checked={dueOnly}
                  onChange={(e) => setDueOnly(e.target.checked)}
                  className="toggle toggle-error toggle-xs"
                />
                <span className={`text-[11px] font-semibold whitespace-nowrap ${dueOnly ? 'text-error' : 'text-base-content/75'}`}>
                  Ulang ({totalDue})
                </span>
              </label>
            )}
            {mode === 'word' && (
              <SlidingTabs
                ariaLabel="Jenis Kata"
                value={st.comp ? 'yoon' : 'dasar'}
                onChange={(v) => st.setComp(v === 'yoon')}
                size="sm"
                options={[
                  { value: 'dasar', label: 'Dasar' },
                  { value: 'yoon', label: 'Gabungan' },
                ]}
              />
            )}

            <button
              type="button"
              onClick={startPractice}
              className="btn btn-primary btn-sm flex-1 gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {dueOnly && totalDue > 0
                  ? `Ulang ${totalDue} Huruf`
                  : mode === 'char'
                    ? `Latihan Huruf (${selectedCount} baris)`
                    : `Latihan Kata (${deck.length})`}
              </span>
            </button>
          </div>
        </div>
      </section>

      {mode === 'char' ? (
        <div className="space-y-3">
          {/* Group Tabs */}
          <div className="w-full space-y-1">
            <SlidingTabs
              ariaLabel="Kelompok Baris Kana"
              value={group}
              onChange={handleGroupChange}
              size="sm"
              fullWidth
              options={[
                { value: 'dasar', label: 'Dasar' },
                { value: 'dakuten', label: 'Dakuten' },
                { value: 'yoon', label: 'Yoon' },
              ]}
            />
            <span className="text-[11px] text-base-content/60 hidden sm:block text-right">
              Ketuk baris untuk memilih latihan
            </span>
          </div>

          {/* Vowel-Row Matrix Table */}
          <section className="card bg-base-100 border border-base-300 overflow-hidden">
            {/* Header */}
            <div className="grid grid-cols-[54px_1fr_44px] items-center gap-1.5 px-2.5 py-1.5 bg-base-200 border-b border-base-300 text-[10px] font-semibold uppercase tracking-wider text-base-content/60">
              <span>Baris</span>
              <div className="grid grid-cols-5 gap-1 text-center">
                {isYoon ? (
                  <>
                    <span>YA</span>
                    <span>—</span>
                    <span>YU</span>
                    <span>—</span>
                    <span>YO</span>
                  </>
                ) : (
                  <>
                    <span>A</span>
                    <span>I</span>
                    <span>U</span>
                    <span>E</span>
                    <span>O</span>
                  </>
                )}
              </div>
              <span className="text-right">Status</span>
            </div>

            {/* Rows */}
            <div className="divide-y divide-base-300">
              {activeRows.map((rowId) => {
                const isSelected = (isYoon
                  ? st.selY[sc].includes(rowId)
                  : st.sel[sc].includes(rowId)) && !dueOnly

                const slots: Array<Kana | null> = isYoon
                  ? [
                      YOON_TABLE[sc][rowId][0] ?? null,
                      null,
                      YOON_TABLE[sc][rowId][1] ?? null,
                      null,
                      YOON_TABLE[sc][rowId][2] ?? null,
                    ]
                  : TABLE[sc][rowId]

                const rowChars = slots.filter(Boolean) as Kana[]
                const rowDue = rowChars.filter((c) => {
                  const stat = st.stats[`${sc}:${c.k}`]
                  return Boolean(stat && stat.ok + stat.no > 0 && isDue(stat))
                }).length
                const rowStrong = rowChars.filter((c) => {
                  const stat = st.stats[`${sc}:${c.k}`]
                  return masteryLevel(stat ? { ok: stat.ok, no: stat.no, box: stat.box ?? 1 } : undefined) === 'mastered'
                }).length

                const handleToggle = () => {
                  setDueOnly(false)
                  if (isYoon) st.toggleYoon(sc, rowId)
                  else st.toggleCol(sc, rowId)
                }

                return (
                  <button
                    key={rowId}
                    type="button"
                    onClick={handleToggle}
                    aria-pressed={isSelected}
                    className={`w-full grid grid-cols-[54px_1fr_44px] items-center gap-1.5 px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-primary/8' : 'hover:bg-base-200/50'
                    }`}
                  >
                    {/* Checkbox + Row Label */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        readOnly
                        className="checkbox checkbox-primary checkbox-xs pointer-events-none"
                      />
                      <span className="font-mono text-[11px] font-bold uppercase text-base-content truncate">
                        {rowId}
                      </span>
                    </div>

                    {/* 5 Vowel Cells */}
                    <div className="grid grid-cols-5 gap-1">
                      {slots.map((cell, idx) => {
                        if (!cell) {
                          return <div key={idx} className="h-[34px] rounded-md bg-transparent" />
                        }
                        const stat = st.stats[`${sc}:${cell.k}`]
                        const tone = CELL_TONE[masteryLevel(stat ? { ok: stat.ok, no: stat.no, box: stat.box ?? 1 } : undefined)]
                        return (
                          <div
                            key={cell.k}
                            className={`h-[34px] rounded-md flex flex-col items-center justify-center leading-none ${tone}`}
                          >
                            <span className="font-jp text-[13px] font-bold">
                              {cell.k}
                            </span>
                            <span className="font-mono text-[9px] opacity-75 mt-0.5">
                              {cell.r}
                            </span>
                          </div>
                        )
                      })}
                    </div>

                    {/* Status */}
                    <div className="text-right">
                      {rowDue > 0 ? (
                        <span className="font-mono tabular-nums text-[10px] font-semibold text-error">
                          {rowDue} ulg
                        </span>
                      ) : (
                        <span className="font-mono tabular-nums text-[10px] font-semibold text-base-content/60">
                          {rowStrong}/{rowChars.length}
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Compact Mastery Legend */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-base-content/60 px-1">
            {[
              { label: 'Belum', cls: 'bg-base-200 border-base-300' },
              { label: 'Lemah', cls: 'bg-error/15 border-error/40' },
              { label: 'Belajar', cls: 'bg-warning/15 border-warning/40' },
              { label: 'Hampir', cls: 'bg-primary/15 border-primary/40' },
              { label: 'Kuat', cls: 'bg-success/15 border-success/40' },
            ].map((l) => (
              <span key={l.label} className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-xs border ${l.cls}`} />
                {l.label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-xs text-base-content/65 m-0 px-1">
            {st.comp
              ? 'Kosakata gabungan (memuat Yōon & Sokuon). Aktif jika baris huruf dan yoon terpilih.'
              : 'Kata aktif jika seluruh hurufnya ada di baris yang dipilih. Beralih ke Huruf untuk memilih baris.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {wordList.map((w) => {
              const active = st.comp
                ? compositeWordOk(w[0], sc, st.sel[sc], st.selY[sc])
                : wordOk(w[0], sc, st.sel[sc])
              return (
                <div
                  key={w[0]}
                  className={`card bg-base-100 border border-base-300 ${
                    active ? '' : 'opacity-45'
                  }`}
                >
                  <div className="card-body p-3 gap-0.5">
                    <span className="font-jp text-2xl font-medium text-base-content leading-tight">
                      {w[0]}
                    </span>
                    <span className="text-xs text-base-content/65">
                      <span className="font-mono">{w[1]}</span> · {w[2]}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
