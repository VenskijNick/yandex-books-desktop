import type { SavedPosition } from '@shared/ipc'
import type { PlaylistTrack } from '@shared/models'

export interface TrackLike {
  durationSec: number
  offsetSec: number
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

export function totalDuration(tracks: TrackLike[]): number {
  const last = tracks[tracks.length - 1]
  return last ? last.offsetSec + last.durationSec : 0
}

export function globalPosition(tracks: TrackLike[], index: number, positionSec: number): number {
  const t = tracks[index]
  if (!t) return 0
  return t.offsetSec + clamp(positionSec, 0, t.durationSec)
}

export function locateGlobal(tracks: TrackLike[], globalSec: number): { index: number; positionSec: number } {
  if (tracks.length === 0) return { index: 0, positionSec: 0 }
  const g = Math.max(0, globalSec)
  for (let i = tracks.length - 1; i >= 0; i--) {
    const t = tracks[i]!
    if (g >= t.offsetSec) return { index: i, positionSec: clamp(g - t.offsetSec, 0, t.durationSec) }
  }
  return { index: 0, positionSec: 0 }
}

export function playableLimit(t: PlaylistTrack): number {
  if (!t.url || t.availability === 'unavailable') return 0
  if (t.availability === 'partial-available') return Math.min(t.previewSec, t.durationSec)
  return t.durationSec
}

export function isPlayable(t: PlaylistTrack | undefined): t is PlaylistTrack {
  return !!t && playableLimit(t) > 0
}

export function nextPlayable(tracks: PlaylistTrack[], from: number, dir: 1 | -1): number | null {
  for (let i = from + dir; i >= 0 && i < tracks.length; i += dir) if (isPlayable(tracks[i])) return i
  return null
}

export interface ServerProgress {
  progressSec: number
  updatedAt?: number
}

const RESUME_REWIND_SEC = 3
const FINISHED_TAIL_SEC = 15

export function chooseResume(
  tracks: PlaylistTrack[],
  local: SavedPosition | null,
  server: ServerProgress | undefined
): { index: number; positionSec: number } {
  const total = totalDuration(tracks)
  let g = 0
  if (local && server && server.progressSec > 0) {
    g = (server.updatedAt ?? 0) > local.updatedAt ? server.progressSec : local.globalSec
  } else if (local) {
    g = local.globalSec
  } else if (server) {
    g = server.progressSec
  }
  if (total > 0 && g >= total - FINISHED_TAIL_SEC) g = 0
  g = Math.max(0, g - (g > RESUME_REWIND_SEC * 2 ? RESUME_REWIND_SEC : 0))

  const { index, positionSec } = locateGlobal(tracks, g)
  if (!isPlayable(tracks[index])) {
    const first = nextPlayable(tracks, -1, 1)
    return { index: first ?? 0, positionSec: 0 }
  }
  return { index, positionSec: positionSec >= playableLimit(tracks[index]!) ? 0 : positionSec }
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export function formatDurationHuman(sec: number): string {
  const total = Math.max(0, Math.round(sec / 60))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} мин`
  return m === 0 ? `${h} ч` : `${h} ч ${m} мин`
}
