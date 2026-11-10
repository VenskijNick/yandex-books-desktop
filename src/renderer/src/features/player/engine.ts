import Hls, { type ErrorData, type Level } from 'hls.js/light'
import type { BitratePreference } from '@shared/ipc'

export type EngineErrorKind = 'expired' | 'network' | 'media' | 'unsupported'

export interface EngineEvents {
  onTime: (positionSec: number) => void
  onPlaying: (playing: boolean) => void
  onBuffering: (buffering: boolean) => void
  onEnded: () => void
  onError: (kind: EngineErrorKind, message: string) => void
}

export function pickLevel(levels: Pick<Level, 'bitrate'>[], pref: BitratePreference): number {
  if (pref === 'auto' || levels.length === 0) return -1
  let best = 0
  levels.forEach((l, i) => {
    const cur = levels[best]!.bitrate
    if (pref === 'high' ? l.bitrate > cur : l.bitrate < cur) best = i
  })
  return best
}

export class AudioEngine {
  readonly audio: HTMLAudioElement
  private hls: Hls | null = null
  private networkRetries = 0
  private bitrate: BitratePreference = 'high'

  constructor(private readonly events: EngineEvents) {
    const audio = new Audio()
    audio.preload = 'auto'
    audio.preservesPitch = true
    audio.addEventListener('timeupdate', () => events.onTime(audio.currentTime))
    audio.addEventListener('seeked', () => events.onTime(audio.currentTime))
    audio.addEventListener('playing', () => {
      events.onBuffering(false)
      events.onPlaying(true)
    })
    audio.addEventListener('pause', () => events.onPlaying(false))
    audio.addEventListener('waiting', () => events.onBuffering(true))
    audio.addEventListener('canplay', () => events.onBuffering(false))
    audio.addEventListener('ended', () => events.onEnded())
    audio.addEventListener('error', () => {
      if (!this.hls && audio.error) events.onError('media', audio.error.message || 'Ошибка воспроизведения')
    })
    this.audio = audio
  }

  get currentTime(): number {
    return this.audio.currentTime
  }

  get paused(): boolean {
    return this.audio.paused
  }

  setBitrate(pref: BitratePreference): void {
    this.bitrate = pref
    if (this.hls) this.hls.currentLevel = pickLevel(this.hls.levels, pref)
  }

  load(url: string, startSec: number, autoplay: boolean): void {
    this.detach()
    this.networkRetries = 0
    this.events.onBuffering(true)

    if (Hls.isSupported()) {
      const hls = new Hls({
        startPosition: Math.max(0, startSec),
        enableWorker: true,
        maxBufferLength: 60,
        maxMaxBufferLength: 180,
        backBufferLength: 60,
        manifestLoadingMaxRetry: 2,
        fragLoadingMaxRetry: 4
      })
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        const level = pickLevel(hls.levels, this.bitrate)
        hls.startLevel = level
        if (level >= 0) hls.currentLevel = level
        if (autoplay) void this.play()
      })
      hls.on(Hls.Events.ERROR, (_e, data) => this.handleHlsError(hls, data))
      hls.loadSource(url)
      hls.attachMedia(this.audio)
      this.hls = hls
      return
    }

    if (this.audio.canPlayType('application/vnd.apple.mpegurl')) {
      this.audio.src = url
      this.audio.addEventListener(
        'loadedmetadata',
        () => {
          this.audio.currentTime = Math.max(0, startSec)
          if (autoplay) void this.play()
        },
        { once: true }
      )
      return
    }
    this.events.onError('unsupported', 'HLS не поддерживается в этой сборке')
  }

  async play(): Promise<void> {
    try {
      await this.audio.play()
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') this.events.onError('media', (err as Error).message)
    }
  }

  pause(): void {
    this.audio.pause()
  }

  seek(sec: number): void {
    if (Number.isFinite(sec)) this.audio.currentTime = Math.max(0, sec)
  }

  setRate(rate: number): void {
    this.audio.playbackRate = rate
    this.audio.defaultPlaybackRate = rate
  }

  setVolume(v: number): void {
    this.audio.volume = Math.min(1, Math.max(0, v))
  }

  hasSource(): boolean {
    return !!this.hls || !!this.audio.currentSrc
  }

  detach(): void {
    if (this.hls) {
      this.hls.destroy()
      this.hls = null
    }
    this.audio.removeAttribute('src')
    this.audio.load()
  }

  private handleHlsError(hls: Hls, data: ErrorData): void {
    if (!data.fatal) return
    const status = data.response?.code
    if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
      if (status === 401 || status === 403 || status === 410) {
        this.events.onError('expired', 'Ссылка на аудио устарела')
        return
      }
      if (this.networkRetries++ < 3) {
        setTimeout(() => hls.startLoad(), 1000 * this.networkRetries)
        return
      }
      this.events.onError('network', 'Не удаётся загрузить аудио. Проверьте подключение к сети.')
      return
    }
    if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
      hls.recoverMediaError()
      return
    }
    this.events.onError('media', data.details || 'Ошибка воспроизведения')
  }
}
