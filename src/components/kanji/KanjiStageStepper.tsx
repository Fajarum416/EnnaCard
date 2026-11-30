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
  match: { title: 'Cocokkan Visual', short: 'Cocokkan' },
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
  const activeIdx = stages.indexOf(activeStage)
  const clampedProgress = Math.max(0, Math.min(1, overallProgress))

  return (
    <div className="bg-panel border border-line rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        {/* Stage Pills */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar min-w-0">
          {stages.map((st, idx) => {
            const isDone = idx < activeIdx
            const isCurrent = st === activeStage
            return (
              <div
                key={st}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors ${
                  isCurrent
                    ? 'bg-accent text-white shadow-xs'
                    : isDone
                      ? 'bg-success/15 text-success border border-success/30'
                      : 'bg-pill text-muted border border-line/70'
                }`}
              >
                <span className="tabular-nums">
                  {isDone ? '✓' : `${idx + 1}.`}
                </span>
                <span className="sm:hidden">{STAGE_META[st].short}</span>
                <span className="hidden sm:inline">{STAGE_META[st].title}</span>
              </div>
            )
          })}
        </div>

        {/* Right Controls: Progress Count & Accuracy */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] sm:text-xs font-bold text-ink tabular-nums bg-pill/70 border border-line px-2 py-1 rounded-lg">
            {stageProgressLabel}
          </span>
          <span className="hidden sm:inline-flex text-xs font-bold text-accent tabular-nums bg-accent/10 border border-accent/20 px-2 py-1 rounded-lg">
            Akurasi {accuracy}%
          </span>
        </div>
      </div>

      {/* Animated Spring Progress Bar */}
      <div className="w-full h-2 rounded-full bg-pill overflow-hidden border border-line/50">
        <motion.div
          className="h-full rounded-full bg-accent"
          initial={{ width: 0 }}
          animate={{ width: `${Math.round(clampedProgress * 100)}%` }}
          transition={{ type: 'spring', stiffness: 220, damping: 26 }}
        />
      </div>
    </div>
  )
}
