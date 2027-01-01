type QuizLeaveGuard = (targetTo: string) => boolean

let activeGuard: QuizLeaveGuard | null = null

export function setQuizLeaveGuard(guard: QuizLeaveGuard | null): void {
  activeGuard = guard
}

/**
 * Mengecek apakah ada sesi Quiz yang sedang berjalan dan menahan navigasi
 * agar modal konfirmasi keluar dapat ditampilkan.
 */
export function requestQuizLeaveGuard(targetTo: string): boolean {
  if (!activeGuard) return false
  return activeGuard(targetTo)
}
