export interface MediaMeta {
  title: string
  artist: string
  album: string
  artwork?: string
}

export interface MediaActions {
  play: () => void
  pause: () => void
  seekBackward: () => void
  seekForward: () => void
  previousTrack: () => void
  nextTrack: () => void
  seekTo: (sec: number) => void
  stop: () => void
}

const supported = (): boolean => typeof navigator !== 'undefined' && 'mediaSession' in navigator

export function setMediaMetadata(meta: MediaMeta | null): void {
  if (!supported()) return
  navigator.mediaSession.metadata = meta
    ? new MediaMetadata({
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        artwork: meta.artwork ? [{ src: meta.artwork, sizes: '512x512', type: 'image/jpeg' }] : []
      })
    : null
}

export function setMediaPlaybackState(state: 'playing' | 'paused' | 'none'): void {
  if (supported()) navigator.mediaSession.playbackState = state
}

export function setMediaPosition(duration: number, position: number, rate: number): void {
  if (!supported() || !(duration > 0)) return
  try {
    navigator.mediaSession.setPositionState({
      duration,
      position: Math.min(Math.max(0, position), duration),
      playbackRate: rate
    })
  } catch {}
}

export function bindMediaActions(a: MediaActions): void {
  if (!supported()) return
  const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null): void => {
    try {
      navigator.mediaSession.setActionHandler(action, handler)
    } catch {}
  }
  set('play', a.play)
  set('pause', a.pause)
  set('stop', a.stop)
  set('seekbackward', a.seekBackward)
  set('seekforward', a.seekForward)
  set('previoustrack', a.previousTrack)
  set('nexttrack', a.nextTrack)
  set('seekto', (d) => {
    if (typeof d.seekTime === 'number') a.seekTo(d.seekTime)
  })
}
