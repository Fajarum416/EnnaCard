import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { KanjiItem } from '../../data/kanji/types'
import {
  KANJI_CHOICE_DIRECTION_LABELS,
  generateKanjiQuizOptions,
  getKanjiDisplayReading,
  pickKanjiChoiceDirection,
  type KanjiChoiceDirection,
} from '../../lib/kanjiQuiz'
import { getKanjiDisplaySize, getKanjiOptionSize, getVocabMeaningSize } from '../../lib/cardTextSize'
import {
  playCorrectSound,
  playWrongSound,
  triggerHaptic,
} from '../../lib/quizFeedback'

interface KanjiChoiceStageProps {
  item: KanjiItem
  pool: KanjiItem[]
  itemIndex: number
  totalItems: number
  onResult: (item: KanjiItem, isCorrect: boolean, direction?: KanjiChoiceDirection) => void
  onNext: () => void
}

export function KanjiChoiceStage({
  item,
  pool,
  itemIndex,
  totalItems,
  onResult,
  onNext,
}: KanjiChoiceStageProps) {
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const autoTimerRef = useRef<number | null>(null)

  const direction = useMemo(
    () => pickKanjiChoiceDirection(item, pool, itemIndex),
    [item, pool, itemIndex],
  )

  const options = useMemo(
    () => generateKanjiQuizOptions(item, pool, 4, Math.random, direction),
    [item, pool, direction],
  )

  useEffect(() => {
    setSelectedOptionId(null)
    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current)
      }
    }
  }, [item.id, itemIndex])

  const handleSelect = (opt: KanjiItem) => {
    if (selectedOptionId !== null) return
    setSelectedOptionId(opt.id)
    const isCorrect = opt.id === item.id
    if (isCorrect) {
      playCorrectSound()
      triggerHaptic('success')
    } else {
      playWrongSound()
      triggerHaptic('error')
    }
    onResult(item, isCorrect, direction)

    autoTimerRef.current = window.setTimeout(() => {
      onNext()
    }, isCorrect ? 1050 : 1250)
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if ((e.code === 'Space' || e.key === 'Enter') && selectedOptionId !== null) {
        e.preventDefault()
        if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current)
        onNext()
        return
      }
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = parseInt(e.key, 10) - 1
        if (options[idx]) {
          handleSelect(options[idx])
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const promptHint =
    direction === 'meaning_to_kanji'
      ? 'Pilih huruf Kanji yang sesuai dengan arti di atas'
      : direction === 'kanji_to_reading'
        ? 'Pilih cara baca (Onyomi / Kunyomi) yang tepat'
        : 'Pilih arti yang paling tepat untuk Kanji di atas'

  return (
    <div className="card bg-base-100 border border-base-300">
      <div className="card-body px-4 py-6 sm:px-6 sm:py-8 gap-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${item.id}-${itemIndex}`}
            initial={{ opacity: 0, x: 24, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -24, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="min-h-[210px] sm:min-h-[240px] flex flex-col justify-between text-center gap-4 py-2"
          >
            <div className="w-full grid grid-cols-3 items-center text-[11px] text-base-content/60">
              <span className="justify-self-start badge badge-soft badge-primary badge-xs font-semibold whitespace-nowrap">
                {KANJI_CHOICE_DIRECTION_LABELS[direction]}
              </span>
              <span className="justify-self-center font-bold font-mono text-base-content tabular-nums">
                {itemIndex + 1} <span className="font-normal text-base-content/55">/ {totalItems}</span>
              </span>
              <span className="justify-self-end hidden sm:inline">Tekan 1–4</span>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center px-2 py-4 sm:py-6">
              {direction === 'meaning_to_kanji' ? (
                <div className={`${getVocabMeaningSize(item.meaning)} font-bold text-primary leading-snug break-words max-w-2xl`}>
                  {item.meaning}
                </div>
              ) : (
                <div
                  className={`${getKanjiDisplaySize(item.kanji)} font-bold text-base-content font-jp leading-tight max-w-full ${
                    item.kanji.trim().length <= 9 ? 'whitespace-nowrap' : 'break-words'
                  }`}
                >
                  {item.kanji}
                </div>
              )}
            </div>

            <div className="text-xs font-medium text-base-content/60">
              {promptHint}
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 pt-1">
          {options.map((opt, idx) => {
            const isAnswered = selectedOptionId !== null
            const isSelected = selectedOptionId === opt.id
            const isCorrectOption = opt.id === item.id

            let btnStyle = 'btn-outline border-base-300 bg-base-200/50 text-base-content hover:border-primary hover:bg-primary/5'
            if (isAnswered) {
              if (isCorrectOption) {
                btnStyle = 'btn-success btn-soft border-success text-success font-bold'
              } else if (isSelected) {
                btnStyle = 'btn-error btn-soft border-error text-error font-bold'
              } else {
                btnStyle = 'btn-outline border-base-300/60 text-base-content/45 opacity-60'
              }
            }

            return (
              <motion.button
                key={opt.id}
                type="button"
                disabled={isAnswered}
                whileTap={!isAnswered ? { scale: 0.98 } : undefined}
                animate={
                  isAnswered && isCorrectOption
                    ? { scale: [1, 1.02, 1] }
                    : isAnswered && isSelected && !isCorrectOption
                      ? { x: [0, -6, 6, -4, 4, 0] }
                      : { scale: 1, x: 0 }
                }
                transition={{ duration: 0.3 }}
                onClick={() => handleSelect(opt)}
                className={`btn h-auto min-h-[52px] sm:min-h-[56px] py-3 px-4 justify-start gap-3 text-left font-medium cursor-pointer disabled:cursor-default ${btnStyle}`}
              >
                <kbd className="kbd kbd-xs font-mono shrink-0">{idx + 1}</kbd>
                {direction === 'meaning_to_kanji' ? (
                  <span className={`${getKanjiOptionSize(opt.kanji)} font-bold font-jp leading-tight`}>
                    {opt.kanji}
                  </span>
                ) : direction === 'kanji_to_reading' ? (
                  <span className="break-words leading-snug font-jp text-sm sm:text-base">{getKanjiDisplayReading(opt) || '-'}</span>
                ) : (
                  <span className="break-words leading-snug text-sm sm:text-base">{opt.meaning}</span>
                )}
              </motion.button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
