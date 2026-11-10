export type SleepTimer =
  { kind: 'off' } | { kind: 'minutes'; minutes: number; endsAt: number } | { kind: 'chapter' }

export const SLEEP_OFF: SleepTimer = { kind: 'off' }
export const SLEEP_PRESETS = [5, 10, 15, 30, 45, 60, 90]
const FADE_MS = 10_000

export function startSleep(minutes: number, now: number): SleepTimer {
  return { kind: 'minutes', minutes, endsAt: now + minutes * 60_000 }
}

export function remainingMs(timer: SleepTimer, now: number): number | null {
  return timer.kind === 'minutes' ? Math.max(0, timer.endsAt - now) : null
}

export function isExpired(timer: SleepTimer, now: number): boolean {
  return timer.kind === 'minutes' && now >= timer.endsAt
}

export function fadeFactor(timer: SleepTimer, now: number): number {
  const left = remainingMs(timer, now)
  if (left === null || left >= FADE_MS) return 1
  return Math.max(0, left / FADE_MS)
}

export function stopsAtChapterEnd(timer: SleepTimer): boolean {
  return timer.kind === 'chapter'
}

export function describeSleep(timer: SleepTimer, now: number): string {
  if (timer.kind === 'off') return 'Таймер сна выключен'
  if (timer.kind === 'chapter') return 'До конца главы'
  const left = Math.ceil((remainingMs(timer, now) ?? 0) / 60_000)
  return `Осталось ${left} мин`
}

export function sleepShortLabel(timer: SleepTimer, now: number): string {
  if (timer.kind === 'chapter') return 'глава'
  if (timer.kind === 'off') return ''
  const left = Math.ceil((remainingMs(timer, now) ?? 0) / 60_000)
  return `${left} мин`
}
