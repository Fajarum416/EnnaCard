/**
 * Timer respon presisi berbasis jam monotonik (`performance.now()`) yang otomatis
 * mengabaikan durasi saat pengguna berpindah tab/aplikasi (`pause` / `resume`).
 */
export interface ResponseTimer {
  reset: () => void
  pause: () => void
  resume: () => void
  getElapsedMs: () => number
}

export function createResponseTimer(
  nowFn: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
): ResponseTimer {
  let startedAt = nowFn()
  let accumulatedMs = 0
  let paused = false

  return {
    reset() {
      accumulatedMs = 0
      startedAt = nowFn()
      paused = false
    },
    pause() {
      if (paused) return
      accumulatedMs += Math.max(0, nowFn() - startedAt)
      paused = true
    },
    resume() {
      if (!paused) return
      startedAt = nowFn()
      paused = false
    },
    getElapsedMs() {
      if (paused) return Math.round(accumulatedMs)
      return Math.round(accumulatedMs + Math.max(0, nowFn() - startedAt))
    },
  }
}
