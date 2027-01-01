import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import type { KanjiItem } from '../../data/kanji/types'
import {
  captureDragGrabOffset,
  findBestDropTarget,
  projectDraggedRect,
  resolveViewportPoint,
  type DragGrabOffset,
  type DropCandidate,
  type Point2D,
} from '../../lib/dragHitTest'
import type { KanjiCompoundQuestion, KanjiTileOption } from '../../lib/kanjiQuiz'
import { CachedImage } from '../CachedImage'
import {
  getKanjiSpeechText,
  playCorrectSound,
  playTapSound,
  playWrongSound,
  speakJapanese,
  triggerHaptic,
} from '../../lib/quizFeedback'

interface KanjiCompoundStageProps {
  question: KanjiCompoundQuestion
  onResult: (item: KanjiItem, isCorrect: boolean) => void
  onNext: () => void
}

export function KanjiCompoundStage({
  question,
  onResult,
  onNext,
}: KanjiCompoundStageProps) {
  const slotCount = question.targetChars.length
  const [slots, setSlots] = useState<(KanjiTileOption | null)[]>(() =>
    Array.from({ length: slotCount }, () => null),
  )
  const [checkState, setCheckState] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null)
  const [imgFailed, setImgFailed] = useState(false)

  const slotRefs = useRef<(HTMLButtonElement | null)[]>([])
  const tileRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const activeGrabRef = useRef<DragGrabOffset | null>(null)
  const lastDragEndAtRef = useRef<number>(0)
  const autoTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setSlots(Array.from({ length: question.targetChars.length }, () => null))
    setCheckState('idle')
    setHoveredSlotIdx(null)
    setImgFailed(false)
    activeGrabRef.current = null
    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current)
      }
    }
  }, [question])

  const placedTileIds = new Set(slots.filter((s): s is KanjiTileOption => s !== null).map((s) => s.id))
  const availableTiles = question.bankTiles.filter((t) => !placedTileIds.has(t.id))

  const evaluateSlots = (filledSlots: (KanjiTileOption | null)[]) => {
    const assembled = filledSlots.map((s) => s?.char ?? '').join('')
    const expected = question.targetChars.join('')
    const isCorrect = assembled === expected

    setCheckState(isCorrect ? 'correct' : 'wrong')
    if (isCorrect) {
      playCorrectSound()
      triggerHaptic('success')
      onResult(question.sourceItem, true)
      let timerDone = false
      let speechDone = false
      const tryNext = () => {
        if (timerDone && speechDone) onNext()
      }
      speakJapanese(getKanjiSpeechText(question.sourceItem), 120, () => {
        speechDone = true
        tryNext()
      })
      autoTimerRef.current = window.setTimeout(() => {
        timerDone = true
        tryNext()
      }, 1150)
    } else {
      playWrongSound()
      triggerHaptic('error')
      onResult(question.sourceItem, false)
    }
  }

  const resolveHitSlotIndex = (
    event: MouseEvent | TouchEvent | PointerEvent,
    pagePoint: Point2D,
  ): number | null => {
    const candidates: DropCandidate<number>[] = []
    for (let i = 0; i < slotCount; i++) {
      const el = slotRefs.current[i]
      if (!el) continue
      candidates.push({
        key: i,
        rect: el.getBoundingClientRect(),
      })
    }
    const viewportPointer = resolveViewportPoint(event, pagePoint)
    const draggedRect = projectDraggedRect(viewportPointer, activeGrabRef.current)
    return findBestDropTarget(candidates, viewportPointer, draggedRect)
  }

  const placeTileInSlot = (tile: KanjiTileOption, targetSlotIdx?: number) => {
    if (checkState !== 'idle') return
    const idx =
      targetSlotIdx !== undefined
        ? targetSlotIdx
        : slots.findIndex((s) => s === null)
    if (idx < 0 || idx >= slots.length) return

    const next = [...slots]
    next[idx] = tile
    setSlots(next)

    if (next.every((s) => s !== null)) {
      evaluateSlots(next)
    } else {
      playTapSound()
      triggerHaptic('tap')
    }
  }

  const removeTileFromSlot = (slotIdx: number) => {
    if (checkState !== 'idle') return
    if (!slots[slotIdx]) return
    playTapSound()
    triggerHaptic('tap')
    setSlots((prev) => {
      const next = [...prev]
      next[slotIdx] = null
      return next
    })
  }

  const handleReset = () => {
    if (checkState !== 'idle') return
    playTapSound()
    setSlots(Array.from({ length: slotCount }, () => null))
  }

  return (
    <LayoutGroup id={question.id}>
      <AnimatePresence mode="wait">
        <motion.div
          key={question.id}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -18 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          className="card bg-base-100 border border-base-300 px-4 py-6 sm:px-6 sm:py-8 space-y-6"
        >
          {/* Reference Card (Illustration only; fallback to meaning if no image or offline error) */}
          {question.sourceItem.image && !imgFailed ? (
            <div className="flex items-center justify-center pt-1">
              <CachedImage
                src={question.sourceItem.image}
                alt={question.example.meaning}
                onError={() => setImgFailed(true)}
                className="w-36 h-36 sm:w-44 sm:h-44 rounded-box object-cover border border-base-300 bg-base-200"
              />
            </div>
          ) : (
            <div className="bg-base-200 border border-base-300 rounded-box p-3.5 sm:p-5 w-full md:max-w-xl md:mx-auto flex items-center justify-center text-center">
              <div className="text-lg sm:text-2xl font-bold text-primary leading-snug break-words">
                {question.example.meaning}
              </div>
            </div>
          )}

          {/* Underline Slots Area */}
          <div className="space-y-2">
            <div className="text-[11px] font-medium text-base-content/60 text-center">
              {checkState === 'idle'
                ? 'Tap atau tarik kepingan Kanji ke garis bawah sesuai urutan'
                : checkState === 'correct'
                  ? 'Benar! Susunan Kanji tepat'
                  : 'Susunan belum tepat — perhatikan jawaban benar di bawah'}
            </div>

            <motion.div
              animate={
                checkState === 'wrong'
                  ? { x: [0, -8, 8, -6, 6, 0] }
                  : checkState === 'correct'
                    ? { scale: [1, 1.04, 1] }
                    : { x: 0, scale: 1 }
              }
              transition={{ duration: 0.35 }}
              className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 py-2"
            >
              {slots.map((tile, idx) => {
                const isHovered = hoveredSlotIdx === idx
                let slotStyle = 'border-2 border-dashed border-base-300 bg-base-200'
                if (checkState === 'correct') {
                  slotStyle = 'border-2 border-success bg-success/15 text-success'
                } else if (checkState === 'wrong') {
                  slotStyle = 'border-2 border-error bg-error/15 text-error'
                } else if (isHovered) {
                  slotStyle = 'border-2 border-primary bg-primary/10 scale-105'
                } else if (tile) {
                  slotStyle = 'border-2 border-primary/60 bg-base-100 hover:border-primary'
                }

                return (
                  <button
                    key={`slot-${idx}`}
                    ref={(el) => {
                      slotRefs.current[idx] = el
                    }}
                    type="button"
                    disabled={checkState !== 'idle'}
                    onClick={() => removeTileFromSlot(idx)}
                    aria-label={tile ? `Hapus ${tile.char} dari slot ${idx + 1}` : `Slot kosong ${idx + 1}`}
                    className={`w-14 h-[60px] sm:w-16 sm:h-[68px] rounded-box flex items-center justify-center transition-all cursor-pointer disabled:cursor-default ${slotStyle}`}
                  >
                    {tile ? (
                      <motion.span
                        layoutId={tile.id}
                        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                        className="text-3xl sm:text-4xl font-bold font-jp text-base-content select-none"
                      >
                        {tile.char}
                      </motion.span>
                    ) : (
                      <span className="text-xs font-bold font-mono text-base-content/40 tabular-nums">{idx + 1}</span>
                    )}
                  </button>
                )
              })}
            </motion.div>

            {/* Wrong Answer Correction Banner */}
            {checkState === 'wrong' && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="alert alert-error alert-soft py-2.5 px-3 flex flex-col items-center text-center gap-0.5"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider">
                  Jawaban yang Benar
                </div>
                <div className="text-xl font-bold font-jp text-base-content">
                  {question.example.word}{' '}
                  <span className="text-xs font-medium text-base-content/70 font-sans">({question.example.reading})</span>
                </div>
              </motion.div>
            )}
          </div>

          {/* Scrambled Tile Bank */}
          <div className="pt-2 border-t border-base-300 space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-2 min-h-[60px]">
              {availableTiles.map((tile) => (
                <motion.button
                  key={tile.id}
                  ref={(el) => {
                    tileRefs.current[tile.id] = el
                  }}
                  layoutId={tile.id}
                  type="button"
                  disabled={checkState !== 'idle'}
                  drag={checkState === 'idle'}
                  dragSnapToOrigin
                  dragElastic={0.18}
                  dragMomentum={false}
                  whileDrag={{ scale: 1.12, zIndex: 40, boxShadow: '0 10px 22px rgba(0,0,0,0.18)' }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  onDragStart={(event, info) => {
                    activeGrabRef.current = captureDragGrabOffset(
                      tileRefs.current[tile.id],
                      event,
                      info.point,
                    )
                    playTapSound()
                    triggerHaptic('tap')
                  }}
                  onDrag={(event, info) => {
                    setHoveredSlotIdx(resolveHitSlotIndex(event, info.point))
                  }}
                  onDragEnd={(event, info) => {
                    lastDragEndAtRef.current = Date.now()
                    const hitIdx = resolveHitSlotIndex(event, info.point)
                    activeGrabRef.current = null
                    setHoveredSlotIdx(null)
                    if (hitIdx !== null) {
                      placeTileInSlot(tile, hitIdx)
                    }
                  }}
                  onClick={() => {
                    if (Date.now() - lastDragEndAtRef.current < 150) return
                    placeTileInSlot(tile)
                  }}
                  className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-box bg-base-200 hover:bg-base-300 border border-base-300 hover:border-primary/60 text-base-content text-2xl sm:text-3xl font-bold font-jp flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none"
                >
                  {tile.char}
                </motion.button>
              ))}
            </div>
          </div>

          {/* Action Bar */}
          {(checkState === 'idle' && placedTileIds.size > 0) || checkState === 'wrong' ? (
            <div className="flex items-center justify-center gap-2 pt-1">
              {checkState === 'idle' ? (
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn btn-sm btn-outline border-base-300"
                >
                  Reset Susunan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNext}
                  className="w-full sm:w-auto sm:min-w-[180px] btn btn-sm btn-primary"
                >
                  Lanjut →
                </button>
              )}
            </div>
          ) : null}
        </motion.div>
      </AnimatePresence>
    </LayoutGroup>
  )
}
