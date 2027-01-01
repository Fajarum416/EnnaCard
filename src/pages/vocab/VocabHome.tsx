import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { CheckCircle2, Lock } from 'lucide-react'
import { SlidingTabs } from '../../components/Segmented'
import { useDailyXpStatus } from '../../hooks/useDailyXpStatus'
import { computeSessionXp } from '../../lib/leaderboard'
import { getDefaultVocabLevel, isGuestChapterUnlocked } from '../../lib/learningPreferences'
import { isDue } from '../../lib/srs'
import { useAuth } from '../../store/useAuth'
import { useContentStore } from '../../store/useContentStore'
import { useVocabStore } from '../../store/useVocabStore'

interface VocabHomeProps {
  onLogin?: () => void
}

export default function VocabHome({ onLogin }: VocabHomeProps) {
  const user = useAuth((s) => s.user)
  const role = useAuth((s) => s.role)
  const profile = useAuth((s) => s.profile)
  void role
  const [searchParams, setSearchParams] = useSearchParams()
  const rawLevel = searchParams.get('level')?.toLowerCase()
  const level: 'n5' | 'n4' =
    rawLevel === 'n4' ? 'n4' : rawLevel === 'n5' ? 'n5' : getDefaultVocabLevel(profile?.learningLevel)
  const setLevel = (next: 'n5' | 'n4') => setSearchParams({ level: next })
  const navigate = useNavigate()
  const vocabStats = useVocabStore((s) => s.stats)
  const getChapterStats = useVocabStore((s) => s.getChapterStats)
  const vocabChapters = useContentStore((s) => s.vocabChapters)
  const dailyXpStatus = useDailyXpStatus()

  const chapters = vocabChapters.filter((c) => c.level === level)

  return (
    <div className="space-y-3.5">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-base-content m-0">
            Kosakata JLPT
          </h1>
          <p className="text-[11px] sm:text-xs text-base-content/60 truncate m-0">
            Flashcard 3D FSRS &amp; kuis pilihan ganda
          </p>
        </div>

        <SlidingTabs
          ariaLabel="Pilih Level Kosakata"
          value={level}
          onChange={setLevel}
          size="sm"
          options={[
            { value: 'n5', label: 'N5' },
            { value: 'n4', label: 'N4' },
          ]}
        />
      </div>

      {/* Chapters Grid */}
      {chapters.length === 0 ? (
        <div className="card bg-base-100 border border-dashed border-base-300 p-8 text-center space-y-1.5">
          <h2 className="text-sm sm:text-base font-bold m-0">
            Belum ada bab untuk JLPT {level.toUpperCase()}
          </h2>
          <p className="text-xs text-base-content/60 max-w-md mx-auto m-0">
            Silakan pilih level lain atau tambahkan bab melalui panel admin.
          </p>
        </div>
      ) : (
        <motion.div
          key={level}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5"
        >
          {chapters.map((ch) => {
            const stats = getChapterStats(ch.words)
            const masteryPct = ch.words.length > 0 ? Math.round((stats.mastered / ch.words.length) * 100) : 0
            const dueCount = ch.words.filter((w) => {
              const s = vocabStats[w.id]
              return Boolean(s && s.ok + s.no > 0 && isDue(s))
            }).length
            const unlocked = Boolean(user) || isGuestChapterUnlocked(vocabChapters, level, ch.chapter)
            const bonusKey = `vocab:${ch.level.toLowerCase()}:${ch.chapter}`
            const bonusUsedToday = dailyXpStatus?.bonusChaptersToday.includes(bonusKey) ?? false
            const rewardXp = computeSessionXp('vocab', ch.words.length, ch.words.length, {
              priorCorrectToday: dailyXpStatus?.todayCorrect ?? 0,
              priorBonusesToday: dailyXpStatus?.todayBonuses ?? 0,
              skipBonus: bonusUsedToday,
            })
            const isMastered = masteryPct === 100 && ch.words.length > 0

            return (
              <div
                key={ch.chapter}
                className={`card bg-base-100 border border-base-300 ${
                  unlocked ? '' : 'opacity-80'
                }`}
              >
                <div className="card-body p-3.5 justify-between gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-base-content/60">
                      <span className="font-mono uppercase">
                        Bab {ch.chapter} · {level}
                      </span>
                      <span>{ch.words.length} kata</span>
                    </div>
                    <h2 className="text-sm sm:text-base font-semibold text-base-content m-0">
                      {ch.title}
                    </h2>
                    {ch.description && (
                      <p className="text-[11px] text-base-content/65 line-clamp-2 m-0">
                        {ch.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    {user && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono tabular-nums font-medium truncate">
                            {masteryPct}% hafal kuat
                            {dueCount > 0 && (
                              <span className="text-error font-medium"> · {dueCount} ulang</span>
                            )}
                          </span>
                          <span
                            className={`font-mono tabular-nums shrink-0 ${
                              rewardXp === 0
                                ? 'text-base-content/45 font-medium'
                                : 'text-primary font-semibold'
                            }`}
                          >
                            {rewardXp === 0 ? '0 XP' : `+${rewardXp} XP`}
                          </span>
                        </div>
                        <progress className="progress progress-primary h-1.5 w-full" value={masteryPct} max={100} />
                      </div>
                    )}

                    {unlocked ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/vocab/${level}/${ch.chapter}`)}
                          className="btn btn-outline border-base-300 btn-sm whitespace-nowrap"
                        >
                          Flashcard
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/vocab/${level}/${ch.chapter}?mode=quiz`)}
                          className={`btn btn-sm whitespace-nowrap tabular-nums gap-1.5 ${
                            isMastered ? 'btn-soft btn-success' : 'btn-primary'
                          }`}
                        >
                          {isMastered && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          <span>
                            {rewardXp > 0
                              ? `Quiz +${rewardXp} XP`
                              : isMastered
                                ? 'Quiz · Selesai'
                                : 'Quiz'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onLogin?.()}
                        className="btn btn-outline border-base-300 btn-sm btn-block gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Masuk untuk Membuka
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </motion.div>
      )}
    </div>
  )
}
