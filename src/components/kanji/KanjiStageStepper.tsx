import { motion } from 'motion/react'
import type { KanjiQuizStage } from '../../lib/kanjiQuiz'

interface KanjiStageStepperProps {
  stages: KanjiQuizStage[]
  activeStage: KanjiQuizStage
  stageProgressLabel: string
  overallProgress: number // 0..1
  accuracy: number
}

const STAGE_META: Record<KanjiQuizStage, { title: string; short: string }> = {
  match: { title: 'Pencocokan', short: 'Cocokkan' },
  choice: { title: 'Pilihan Ganda', short: 'Pilihan' },
  compound: { title: 'Rangkai Kanji', short: 'Rangkai' },
}

export function KanjiStageStepper({
  stages,
  activeStage,
  stageProgressLabel,
  overallProgress,
  accuracy,
}: KanjiStageStepperProps) {
  const activeIdx = Math.max(0, stages.indexOf(activeStage))
  const clampedProgress = Math.max(0, Math.min(1, overallProgress))
  const totalStages = Math.max(1, stages.length)

  return (
    <div className="card bg-base-100 border border-base-300">
      <div className="card-body p-2.5 sm:p-3 gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-content px-4 py-2 text-xs sm:text-sm font-bold leading-none">
            <span className="truncate">{STAGE_META[activeStage].title}</span>
            <span className="font-mono tabular-nums opacity-90 shrink-0">
              {activeIdx + 1}/{totalStages}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="rounded-full bg-base-200 border border-base-300 px-3 py-2 text-xs sm:text-sm font-semibold font-mono tabular-nums leading-none">
              {stageProgressLabel}
            </span>
            <span className="hidden sm:inline-flex rounded-full bg-primary/10 border border-primary/20 text-primary px-3 py-2 text-xs sm:text-sm font-semibold font-mono tabular-nums leading-none">
              Akurasi {accuracy}%
            </span>
          </div>
        </div>

        {/* 3-Segment Horizontal Progress Bar */}
        <div className="grid gap-2 px-0.5 w-full" style={{ gridTemplateColumns: `repeat(${totalStages}, minmax(0, 1fr))` }}>
          {stages.map((st, idx) => {
            const isDone = idx < activeIdx
            const isCurrent = idx === activeIdx
            const segStart = idx / totalStages
            const segSpan = 1 / totalStages
            const localPct = isDone
              ? 100
              : isCurrent
                ? Math.max(12, Math.min(100, Math.round(((clampedProgress - segStart) / segSpan) * 100)))
                : 0

            return (
              <div
                key={st}
                className="h-2 rounded-full bg-base-200 overflow-hidden"
              >
                <motion.div
                  className={`h-full rounded-full ${isDone ? 'bg-success' : 'bg-primary'}`}
                  initial={false}
                  animate={{ width: `${localPct}%` }}
                  transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                />
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
