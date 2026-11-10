import type { WebContents } from 'electron'
import { parseUrl } from './urls'

const ID_RE = /^[A-Za-z0-9]{6,16}$/

function idFromSegment(segment: string | undefined): string | null {
  if (!segment) return null
  const decoded = decodeURIComponent(segment)
  const id = decoded.includes('-') ? decoded.split('-').pop()! : decoded
  return ID_RE.test(id) ? id : null
}

export function audiobookPlayerFromUrl(raw: string): string | null {
  const url = parseUrl(raw)
  if (!url || url.hostname !== 'books.yandex.ru') return null
  const parts = url.pathname.split('/').filter(Boolean)
  if (parts[0] !== 'reader') return null
  if (parts[1] === 'audio') return idFromSegment(parts[2])
  if (parts.length === 2 && url.searchParams.get('resource') === 'audiobook') return idFromSegment(parts[1])
  return null
}

export function audiobookPageFromUrl(raw: string): string | null {
  const url = parseUrl(raw)
  if (!url || url.hostname !== 'books.yandex.ru') return null
  const parts = url.pathname.split('/').filter(Boolean)
  return parts[0] === 'audiobooks' && parts.length === 2 ? idFromSegment(parts[1]) : null
}

const PAUSE_HOOK = `(() => {
  if (window.__ybPauseMedia) return
  const media = new Set()
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (...args) {
    media.add(this)
    return play.apply(this, args)
  }
  window.__ybPauseMedia = () => {
    for (const m of media) { try { m.pause() } catch {} }
    document.querySelectorAll('audio, video').forEach((m) => { try { m.pause() } catch {} })
  }
})()`

const PAUSE_CALL = `window.__ybPauseMedia ? window.__ybPauseMedia() : document.querySelectorAll('audio, video').forEach((m) => m.pause())`

async function runInPage(wc: WebContents, code: string): Promise<void> {
  try {
    if (!wc.isDestroyed()) await wc.mainFrame.executeJavaScript(code, false)
  } catch {
    return
  }
}

export interface SiteMediaInfo {
  playing: boolean
  title: string
}

export interface MediaArbiterEvents {
  handoff: (audiobookUuid: string) => void
  siteMedia: (info: SiteMediaInfo) => void
}

export class MediaArbiter {
  private readonly tracked = new Set<WebContents>()
  private readonly playing = new Set<WebContents>()

  constructor(private readonly events: MediaArbiterEvents) {}

  track(wc: WebContents): void {
    if (this.tracked.has(wc)) return
    this.tracked.add(wc)
    wc.on('dom-ready', () => void runInPage(wc, PAUSE_HOOK))
    wc.on('media-started-playing', () => this.started(wc))
    wc.on('media-paused', () => {
      if (this.playing.delete(wc)) this.emit()
    })
    wc.on('did-navigate', () => {
      if (wc.isAudioMuted()) wc.setAudioMuted(false)
    })
    wc.once('destroyed', () => {
      this.tracked.delete(wc)
      if (this.playing.delete(wc)) this.emit()
    })
  }

  handoffFromSite(audiobookUuid: string): void {
    this.pauseAll()
    this.events.handoff(audiobookUuid)
  }

  pauseAll(): void {
    for (const wc of this.tracked) this.pause(wc)
  }

  isSitePlaying(): boolean {
    return this.playing.size > 0
  }

  private started(wc: WebContents): void {
    const url = wc.getURL()
    const uuid = audiobookPlayerFromUrl(url) ?? audiobookPageFromUrl(url)
    if (uuid) {
      this.pause(wc)
      this.events.handoff(uuid)
      return
    }
    this.playing.add(wc)
    this.emit()
  }

  private pause(wc: WebContents): void {
    if (wc.isDestroyed()) return
    void runInPage(wc, PAUSE_CALL)
    setTimeout(() => {
      if (!wc.isDestroyed() && wc.isCurrentlyAudible()) wc.setAudioMuted(true)
    }, 1500)
    if (this.playing.delete(wc)) this.emit()
  }

  private emit(): void {
    const first = [...this.playing][0]
    this.events.siteMedia({
      playing: !!first,
      title: first && !first.isDestroyed() ? (first.getTitle().split(' — ')[0] ?? '') : ''
    })
  }
}
