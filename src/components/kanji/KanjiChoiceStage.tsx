import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { KanjiItem } from '../../data/kanji/types'
import { generateKanjiQuizOptions } from '../../lib/kanjiQuiz'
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
  onResult: (item: KanjiItem, isCorrect: boolean) => void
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

  const options = useMemo(
    () => generateKanjiQuizOptions(item, pool, 4),
    [item, pool],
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
    onResult(item, isCorrect)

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

  return (
    <div className="space-y-4 overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.div
          key={`${item.id}-${itemIndex}`}
          initial={{ opacity: 0, x: 28, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: -28, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 320, damping: 26 }}
          className="bg-panel border-2 border-line rounded-3xl h-[230px] sm:h-[270px] p-4 sm:p-7 flex flex-col justify-between text-center shadow-sm"
        >
          <div className="w-full grid grid-cols-3 items-center text-xs text-muted">
            <span className="justify-self-start badge badge-soft badge-primary badge-sm font-semibold">
              Pilihan Ganda
            </span>
            <span className="justify-self-center font-bold text-ink tabular-nums">
              {itemIndex + 1} <span className="font-normal text-muted">/ {totalItems}</span>
            </span>
            <span className="justify-self-end hidden sm:inline">Tekan 1–4</span>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center">
            <div className="text-6xl sm:text-8xl font-black text-ink font-japanese leading-none">
              {item.kanji}
            </div>
          </div>

          <div className="text-xs font-medium text-muted">
            Pilih arti yang paling tepat untuk Kanji di atas
          </div>
        </motion.div>
      </AnimatePresence>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {options.map((opt, idx) => {
          const isAnswered = selectedOptionId !== null
          const isSelected = selectedOptionId === opt.id
          const isCorrectOption = opt.id === item.id

          let btnStyle = 'bg-panel border-2 border-line hover:border-accent hover:bg-pill/50 text-ink'
          if (isAnswered) {
            if (isCorrectOption) {
              btnStyle = 'bg-success/15 border-2 border-success text-success font-bold'
            } else if (isSelected) {
              btnStyle = 'bg-error/15 border-2 border-error text-error font-bold'
            } else {
              btnStyle = 'bg-panel border-2 border-line/50 text-muted opacity-60'
            }
          }

          return (
            <motion.button
              key={opt.id}
              type="button"
              disabled={isAnswered}
              whileTap={!isAnswered ? { scale: 0.97 } : undefined}
              animate={
                isAnswered && isCorrectOption
                  ? { scale: [1, 1.03, 1] }
                  : isAnswered && isSelected && !isCorrectOption
                    ? { x: [0, -6, 6, -4, 4, 0] }
                    : { scale: 1, x: 0 }
              }
              transition={{ duration: 0.3 }}
              onClick={() => handleSelect(opt)}
              className={`min-h-14 px-4 py-2.5 rounded-2xl text-sm sm:text-base font-semibold flex items-center gap-3 text-left transition-colors cursor-pointer disabled:cursor-default ${btnStyle}`}
            >
              <span className="w-6 h-6 rounded-lg bg-pill border border-line text-xs font-bold flex items-center justify-center shrink-0 text-ink">
                {idx + 1}
              </span>
              <span className="break-words leading-snug font-meaning">{opt.meaning}</span>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}
