import type { ReviewRating } from './fsrs'

export interface ScorePair {
  ok: number
  no: number
}

export interface RatingBreakdown {
  again: number
  hard: number
  good: number
  easy: number
}

export interface SessionDetails {
  mode?: 'flashcard' | 'quiz'
  stages?: {
    match?: ScorePair
    choice?: ScorePair
    compound?: ScorePair
  }
  directions?: Record<string, ScorePair>
  ratings?: RatingBreakdown
}

export function createEmptyRatings(): RatingBreakdown {
  return { again: 0, hard: 0, good: 0, easy: 0 }
}

export function bumpRating(ratings: RatingBreakdown, rating: ReviewRating): RatingBreakdown {
  return {
    ...ratings,
    [rating]: (ratings[rating] ?? 0) + 1,
  }
}

export function bumpScorePair(pair: ScorePair | undefined, isCorrect: boolean): ScorePair {
  const cur = pair ?? { ok: 0, no: 0 }
  return {
    ok: cur.ok + (isCorrect ? 1 : 0),
    no: cur.no + (isCorrect ? 0 : 1),
  }
}
