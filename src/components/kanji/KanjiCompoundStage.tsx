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
          className="bg-panel border-2 border-line rounded-3xl p-4 sm:p-6 space-y-5 shadow-sm"
        >
          {/* Reference Card (Illustration only; fallback to meaning if no image or offline error) */}
          {question.sourceItem.image && !imgFailed ? (
            <div className="flex items-center justify-center pt-1">
              <CachedImage
                src={question.sourceItem.image}
                alt={question.example.meaning}
                onError={() => setImgFailed(true)}
                className="w-40 h-40 sm:w-48 sm:h-48 md:w-56 md:h-56 rounded-2xl object-cover border-2 border-line bg-panel shadow-sm"
              />
            </div>
          ) : (
            <div className="bg-bg/70 border border-line rounded-2xl p-3.5 sm:p-5 md:p-6 w-full md:max-w-xl md:mx-auto flex items-center justify-center text-center">
              <div className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-extrabold text-accent font-meaning leading-snug break-words">
                {question.example.meaning}
              </div>
            </div>
          )}

          {/* Underline Slots Area */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-muted text-center">
              {checkState === 'idle'
                ? 'Tap atau tarik kepingan Kanji ke garis bawah sesuai urutan'
                : checkState === 'correct'
                  ? 'Benar! Susunan Kanji tepat 🎉'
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
              className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 py-2"
            >
              {slots.map((tile, idx) => {
                const isHovered = hoveredSlotIdx === idx
                let slotStyle = 'border-b-4 border-line bg-bg/50'
                if (checkState === 'correct') {
                  slotStyle = 'border-2 border-success bg-success/15 text-success'
                } else if (checkState === 'wrong') {
                  slotStyle = 'border-2 border-error bg-error/15 text-error'
                } else if (isHovered) {
                  slotStyle = 'border-2 border-accent bg-accent/10 scale-105'
                } else if (tile) {
                  slotStyle = 'border-2 border-accent/60 bg-pill/80 hover:border-accent'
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
                    className={`w-14 h-16 sm:w-18 sm:h-20 rounded-2xl flex items-center justify-center transition-all cursor-pointer disabled:cursor-default ${slotStyle}`}
                  >
                    {tile ? (
                      <motion.span
                        layoutId={tile.id}
                        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                        className="text-3xl sm:text-4xl font-medium font-japanese text-ink select-none"
                      >
                        {tile.char}
                      </motion.span>
                    ) : (
                      <span className="text-xs font-bold text-muted/50 tabular-nums">{idx + 1}</span>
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
                className="bg-error/10 border border-error/30 rounded-xl p-3 text-center space-y-1"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-error">
                  Jawaban yang Benar
                </div>
                <div className="text-2xl font-medium font-japanese text-ink">
                  {question.example.word}{' '}
                  <span className="text-sm font-semibold text-muted">({question.example.reading})</span>
                </div>
              </motion.div>
            )}
          </div>

          {/* Scrambled Tile Bank */}
          <div className="pt-2 border-t border-line/70 space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 min-h-[68px]">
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
                  className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-pill hover:bg-pill-on border-2 border-line hover:border-accent/60 text-ink text-2xl sm:text-3xl font-medium font-japanese flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none shadow-xs"
                >
                  {tile.char}
                </motion.button>
              ))}
            </div>
          </div>

          {/* Action Bar */}
          {(checkState === 'idle' && placedTileIds.size > 0) || checkState === 'wrong' ? (
            <div className="flex items-center justify-center gap-2.5 pt-1">
              {checkState === 'idle' ? (
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn btn-sm sm:btn-md btn-outline border-line text-ink hover:bg-pill rounded-xl px-6 font-semibold cursor-pointer"
                >
                  Reset Susunan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNext}
                  className="w-full sm:w-auto sm:min-w-[200px] btn btn-sm sm:btn-md bg-accent hover:opacity-90 text-white border-0 rounded-xl font-bold cursor-pointer"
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
