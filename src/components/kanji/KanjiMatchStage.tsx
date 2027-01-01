import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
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
import type { KanjiMatchRound } from '../../lib/kanjiQuiz'
import { CachedImage } from '../CachedImage'
import {
  getKanjiSpeechText,
  playCorrectSound,
  playTapSound,
  playWrongSound,
  speakJapanese,
  triggerHaptic,
} from '../../lib/quizFeedback'

interface KanjiMatchStageProps {
  round: KanjiMatchRound
  roundIndex: number
  onResult: (item: KanjiItem, isCorrect: boolean, isFirstAttempt: boolean) => void
  onBoardSolved?: () => void
  onRoundComplete: () => void
}

export function KanjiMatchStage({
  round,
  roundIndex,
  onResult,
  onBoardSolved,
  onRoundComplete,
}: KanjiMatchStageProps) {
  const [matchedIds, setMatchedIds] = useState<string[]>([])
  const [selectedKanjiId, setSelectedKanjiId] = useState<string | null>(null)
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null)
  const [hoveredTargetId, setHoveredTargetId] = useState<string | null>(null)
  const [shakeTargetId, setShakeTargetId] = useState<string | null>(null)
  const [shakeKanjiId, setShakeKanjiId] = useState<string | null>(null)
  const [attemptedWrongIds, setAttemptedWrongIds] = useState<Set<string>>(() => new Set())
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(() => new Set())

  const targetRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const draggableRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const activeGrabRef = useRef<DragGrabOffset | null>(null)
  const lastDragEndAtRef = useRef<number>(0)
  const advanceTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setMatchedIds([])
    setSelectedKanjiId(null)
    setSelectedTargetId(null)
    setHoveredTargetId(null)
    setShakeTargetId(null)
    setShakeKanjiId(null)
    setAttemptedWrongIds(new Set())
    setFailedImageIds(new Set())
    activeGrabRef.current = null
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current)
      }
    }
  }, [round, roundIndex])

  const resolveHitTargetId = (
    event: MouseEvent | TouchEvent | PointerEvent,
    pagePoint: Point2D,
  ): string | null => {
    const candidates: DropCandidate<string>[] = []
    for (const target of round.targets) {
      if (matchedIds.includes(target.id)) continue
      const el = targetRefs.current[target.id]
      if (!el) continue
      candidates.push({
        key: target.id,
        rect: el.getBoundingClientRect(),
      })
    }
    const viewportPointer = resolveViewportPoint(event, pagePoint)
    const draggedRect = projectDraggedRect(viewportPointer, activeGrabRef.current)
    return findBestDropTarget(candidates, viewportPointer, draggedRect)
  }

  const attemptMatch = (kanjiId: string, targetId: string) => {
    if (matchedIds.includes(targetId) || matchedIds.includes(kanjiId)) return
    const targetItem = round.targets.find((t) => t.id === targetId)
    if (!targetItem) return

    setSelectedKanjiId(null)
    setSelectedTargetId(null)
    setHoveredTargetId(null)

    if (kanjiId === targetId) {
      const nextMatched = [...matchedIds, targetId]
      setMatchedIds(nextMatched)
      playCorrectSound()
      triggerHaptic('success')

      const hadWrongBefore = attemptedWrongIds.has(targetId)
      onResult(targetItem, true, !hadWrongBefore)

      if (nextMatched.length >= round.targets.length) {
        onBoardSolved?.()
        let timerDone = false
        let speechDone = false
        const tryComplete = () => {
          if (timerDone && speechDone) onRoundComplete()
        }
        speakJapanese(getKanjiSpeechText(targetItem), 120, () => {
          speechDone = true
          tryComplete()
        })
        advanceTimerRef.current = window.setTimeout(() => {
          timerDone = true
          tryComplete()
        }, 1050)
      } else {
        speakJapanese(getKanjiSpeechText(targetItem), 120)
      }
    } else {
      playWrongSound()
      triggerHaptic('error')
      setShakeTargetId(targetId)
      setShakeKanjiId(kanjiId)

      const firstWrongForItem = !attemptedWrongIds.has(targetId)
      setAttemptedWrongIds((prev) => {
        const next = new Set(prev)
        next.add(targetId)
        next.add(kanjiId)
        return next
      })
      onResult(targetItem, false, firstWrongForItem)

      window.setTimeout(() => {
        setShakeTargetId(null)
        setShakeKanjiId(null)
      }, 420)
    }
  }

  const handleSelectKanji = (id: string) => {
    if (matchedIds.includes(id)) return
    playTapSound()
    triggerHaptic('tap')
    if (selectedTargetId) {
      attemptMatch(id, selectedTargetId)
    } else {
      setSelectedKanjiId((prev) => (prev === id ? null : id))
    }
  }

  const handleSelectTarget = (id: string) => {
    if (matchedIds.includes(id)) return
    playTapSound()
    triggerHaptic('tap')
    if (selectedKanjiId) {
      attemptMatch(selectedKanjiId, id)
    } else {
      setSelectedTargetId((prev) => (prev === id ? null : id))
    }
  }

  return (
    <motion.div
      key={`match-round-${roundIndex}`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -14 }}
      transition={{ type: 'spring', stiffness: 280, damping: 24 }}
      className="card bg-base-100 border border-base-300 px-4 py-6 sm:px-6 sm:py-8 w-full space-y-6"
    >
      {/* Target Grid (Images or Fallback Meanings) */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-center gap-3 sm:gap-5 max-w-[400px] sm:max-w-none mx-auto w-full">
        {round.targets.map((item) => {
          const isMatched = matchedIds.includes(item.id)
          const isHovered = hoveredTargetId === item.id
          const isSelected = selectedTargetId === item.id
          const isShaking = shakeTargetId === item.id
          const hasImage = Boolean(item.image) && !failedImageIds.has(item.id)

          return (
            <motion.button
              key={item.id}
              ref={(el) => {
                targetRefs.current[item.id] = el
              }}
              type="button"
              disabled={isMatched}
              onClick={() => handleSelectTarget(item.id)}
              animate={
                isShaking
                  ? { x: [0, -8, 8, -6, 6, 0] }
                  : isMatched
                    ? { scale: [1, 1.04, 1] }
                    : isHovered
                      ? { scale: 1.03 }
                      : { scale: 1, x: 0 }
              }
              transition={{ duration: isShaking ? 0.35 : 0.2 }}
              className={`relative overflow-hidden rounded-box border aspect-square w-full sm:w-44 md:w-48 shrink-0 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer disabled:cursor-default ${
                hasImage ? 'p-0' : 'p-2.5 sm:p-3.5'
              } ${
                isMatched
                  ? 'bg-success/10 border-success text-success'
                  : isHovered || isSelected
                    ? 'bg-primary/10 border-primary'
                    : isShaking
                      ? 'bg-error/10 border-error'
                      : hasImage
                        ? 'bg-base-200/70 border-base-300 hover:border-primary/50'
                        : 'bg-base-200/70 border-dashed border-base-300 hover:border-primary/50'
              }`}
            >
              {hasImage ? (
                <CachedImage
                  src={item.image}
                  alt={item.meaning}
                  draggable={false}
                  onError={() => {
                    setFailedImageIds((prev) => new Set(prev).add(item.id))
                  }}
                  className="w-full h-full object-cover pointer-events-none select-none"
                />
              ) : (
                <div className="px-2 py-2 flex items-center justify-center">
                  <span className="text-sm sm:text-base font-bold text-base-content leading-snug break-words">
                    {item.meaning}
                  </span>
                </div>
              )}

              {isMatched ? (
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                  className={`flex items-center justify-center bg-success text-success-content w-7 h-7 sm:w-8 sm:h-8 rounded-full text-sm font-bold ${
                    hasImage ? 'absolute bottom-2 left-1/2 -translate-x-1/2' : ''
                  }`}
                >
                  <span>✓</span>
                </motion.div>
              ) : !hasImage ? (
                <span className="text-[11px] font-medium text-base-content/55">
                  Pasangkan Kanji
                </span>
              ) : null}
            </motion.button>
          )
        })}
      </div>

      {/* Draggable Kanji Bank */}
      <div className="pt-2 border-t border-base-300 space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-base-content/60 text-center">
          Pilih / Tarik Kanji
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-center gap-3 sm:gap-5 max-w-[400px] sm:max-w-none mx-auto w-full">
          {round.draggables.map((item) => {
            const isMatched = matchedIds.includes(item.id)
            const isSelected = selectedKanjiId === item.id
            const isShaking = shakeKanjiId === item.id

            if (isMatched) {
              return (
                <div
                  key={item.id}
                  className="h-14 sm:h-20 w-full sm:w-44 md:w-48 shrink-0 rounded-box border border-dashed border-base-300 bg-base-200/40 flex items-center justify-center text-[11px] sm:text-xs text-base-content/50 select-none"
                >
                  Cocok ✓
                </div>
              )
            }

            return (
              <motion.div
                key={item.id}
                ref={(el) => {
                  draggableRefs.current[item.id] = el
                }}
                drag
                dragSnapToOrigin
                dragElastic={0.18}
                dragMomentum={false}
                dragTransition={{ bounceStiffness: 340, bounceDamping: 26 }}
                whileDrag={{ scale: 1.08, rotate: -2, zIndex: 40 }}
                whileTap={{ scale: 0.96 }}
                onDragStart={(event, info) => {
                  activeGrabRef.current = captureDragGrabOffset(
                    draggableRefs.current[item.id],
                    event,
                    info.point,
                  )
                  playTapSound()
                  triggerHaptic('tap')
                }}
                onDrag={(event, info) => {
                  const hit = resolveHitTargetId(event, info.point)
                  setHoveredTargetId(hit)
                }}
                onDragEnd={(event, info) => {
                  lastDragEndAtRef.current = Date.now()
                  const hit = resolveHitTargetId(event, info.point)
                  activeGrabRef.current = null
                  setHoveredTargetId(null)
                  if (hit) {
                    attemptMatch(item.id, hit)
                  }
                }}
                onClick={() => {
                  if (Date.now() - lastDragEndAtRef.current < 150) return
                  handleSelectKanji(item.id)
                }}
                className="relative w-full sm:w-44 md:w-48 shrink-0 cursor-grab active:cursor-grabbing select-none touch-none"
              >
                <motion.div
                  animate={isShaking ? { x: [0, -7, 7, -5, 5, 0] } : { x: 0 }}
                  transition={{ duration: 0.3 }}
                  className={`h-14 sm:h-20 rounded-box border px-2 py-1 sm:py-2 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    isSelected
                      ? 'bg-primary/15 border-primary text-primary'
                      : isShaking
                        ? 'bg-error/10 border-error text-error'
                        : 'bg-base-200 hover:bg-base-300/70 border-base-300 text-base-content hover:border-primary/60'
                  }`}
                >
                  <span className="text-xl sm:text-4xl font-bold font-jp leading-none">
                    {item.kanji}
                  </span>
                </motion.div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </motion.div>
  )
}
