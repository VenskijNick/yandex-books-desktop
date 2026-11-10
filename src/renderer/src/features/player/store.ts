import { create } from 'zustand'
import type { AudiobookDetails, Playlist } from '@shared/models'
import type { SiteMediaState } from '@shared/ipc'
import { queryClient } from '@renderer/lib/queries'
import { call, errorMessage } from '@renderer/lib/yb'
import { names } from '@renderer/lib/format'
import { useApp } from '@renderer/state/app'
import { AudioEngine, type EngineErrorKind } from './engine'
import { bindMediaActions, setMediaMetadata, setMediaPlaybackState, setMediaPosition } from './mediaSession'
import { chooseResume, globalPosition, isPlayable, nextPlayable, playableLimit } from './progress'
import { fadeFactor, isExpired, SLEEP_OFF, stopsAtChapterEnd, type SleepTimer } from './sleepTimer'

export const RATES = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]

export interface NowPlayingBook {
  uuid: string
  title: string
  authors: string
  narrators: string
  cover?: string
  color?: string
}

interface PlayerState {
  book: NowPlayingBook | null
  playlist: Playlist | null
  index: number
  position: number
  playing: boolean
  buffering: boolean
  loadingBook: boolean
  rate: number
  volume: number
  sleep: SleepTimer
  error: string | null
  notice: string | null
  siteMedia: SiteMediaState

  open: (uuid: string, opts?: { autoplay?: boolean; index?: number; positionSec?: number }) => Promise<void>
  play: () => void
  pause: () => void
  toggle: () => void
  seek: (sec: number) => void
  skip: (deltaSec: number) => void
  playTrack: (index: number, positionSec?: number) => void
  next: () => void
  prev: () => void
  setRate: (rate: number) => void
  changeRate: (dir: 1 | -1) => void
  setVolume: (v: number) => void
  setSleep: (t: SleepTimer) => void
  dismissNotice: () => void
  close: () => void
}

const LOCAL_SAVE_MS = 5_000
const SERVER_SYNC_MS = 60_000

let engine: AudioEngine | null = null
let loadedIndex: number | null = null
let lastLocalSave = 0
let lastServerSync = 0
let refreshingUrls = false
let sleepTicker: ReturnType<typeof setInterval> | null = null
let volumeTimer: ReturnType<typeof setTimeout> | null = null
let openSeq = 0

const settings = () => useApp.getState().settings

function getEngine(): AudioEngine {
  engine ??= new AudioEngine({
    onTime: (t) => onTime(t),
    onPlaying: (playing) => {
      usePlayer.setState({ playing })
      setMediaPlaybackState(playing ? 'playing' : 'paused')
      if (!playing) persist(true)
    },
    onBuffering: (buffering) => usePlayer.setState({ buffering }),
    onEnded: () => handleTrackEnd(),
    onError: (kind, message) => void onEngineError(kind, message)
  })
  return engine
}

function currentTrack() {
  const { playlist, index } = usePlayer.getState()
  return playlist?.tracks[index]
}

function trackTitle(index: number, playlist: Playlist | null): string {
  const t = playlist?.tracks[index]
  return t ? `Глава ${t.number}` : ''
}

function updateMediaMeta(): void {
  const { book, playlist, index } = usePlayer.getState()
  if (!book) {
    setMediaMetadata(null)
    setMediaPlaybackState('none')
    return
  }
  setMediaMetadata({
    title: book.title,
    artist: book.authors || book.narrators,
    album: trackTitle(index, playlist),
    artwork: book.cover
  })
}

function reportStatus(): void {
  const { book, playing, playlist, index } = usePlayer.getState()
  void call('player:status', {
    hasMedia: !!book,
    playing,
    title: book?.title,
    subtitle: book ? [book.authors, trackTitle(index, playlist)].filter(Boolean).join(' · ') : undefined
  }).catch(() => {})
}

function persist(force = false): void {
  const { book, playlist, index, position } = usePlayer.getState()
  if (!book || !playlist) return
  const now = Date.now()
  const globalSec = globalPosition(playlist.tracks, index, position)
  if (force || now - lastLocalSave > LOCAL_SAVE_MS) {
    lastLocalSave = now
    void call('playback:save', book.uuid, book.title, {
      trackIndex: index,
      positionSec: position,
      globalSec,
      updatedAt: now
    }).catch(() => {})
  }
  if (playlist.fullAccess && (force || now - lastServerSync > SERVER_SYNC_MS)) {
    lastServerSync = now
    void call('api:syncAudioProgress', book.uuid, globalSec).catch(() => {})
  }
}

function startTrack(index: number, positionSec: number, autoplay: boolean): void {
  const { playlist, rate, volume } = usePlayer.getState()
  const track = playlist?.tracks[index]
  if (!track || !isPlayable(track)) {
    usePlayer.setState({ notice: 'Эта глава недоступна' })
    return
  }
  const e = getEngine()
  e.setBitrate(settings().bitrate)
  e.setRate(rate)
  e.setVolume(volume)
  e.load(track.url!, positionSec, autoplay)
  loadedIndex = index
  usePlayer.setState({ index, position: positionSec, error: null, notice: null })
  updateMediaMeta()
  reportStatus()
}

function onTime(t: number): void {
  const state = usePlayer.getState()
  const track = currentTrack()
  if (!track || loadedIndex !== state.index) return
  usePlayer.setState({ position: t })
  const limit = playableLimit(track)
  if (track.availability === 'partial-available' && t >= limit - 0.25) {
    getEngine().pause()
    handleTrackEnd()
    return
  }
  setMediaPosition(limit, t, state.rate)
  persist()
}

function handleTrackEnd(): void {
  const { playlist, index, sleep } = usePlayer.getState()
  if (!playlist) return
  persist(true)
  const next = nextPlayable(playlist.tracks, index, 1)
  if (stopsAtChapterEnd(sleep)) {
    getEngine().pause()
    usePlayer.setState({ sleep: SLEEP_OFF, notice: 'Таймер сна: глава закончилась' })
    if (next !== null) {
      loadedIndex = null
      usePlayer.setState({ index: next, position: 0 })
    }
    return
  }
  if (next !== null) {
    startTrack(next, 0, true)
    return
  }
  getEngine().pause()
  usePlayer.setState({
    notice: playlist.fullAccess
      ? 'Книга прослушана до конца'
      : 'Фрагмент закончился. Полная версия доступна по подписке после входа в аккаунт.'
  })
}

async function onEngineError(kind: EngineErrorKind, message: string): Promise<void> {
  const { book, index, position } = usePlayer.getState()
  if (kind === 'expired' && book && !refreshingUrls) {
    refreshingUrls = true
    try {
      const playlist = await queryClient.fetchQuery({
        queryKey: ['playlist', book.uuid],
        queryFn: () => call('api:playlist', book.uuid),
        staleTime: 0
      })
      usePlayer.setState({ playlist })
      startTrack(index, position, true)
      return
    } catch (err) {
      message = errorMessage(err)
    } finally {
      setTimeout(() => (refreshingUrls = false), 60_000)
    }
  }
  usePlayer.setState({ error: message, playing: false, buffering: false })
}

function ensureSleepTicker(): void {
  if (sleepTicker) return
  sleepTicker = setInterval(() => {
    const { sleep, volume } = usePlayer.getState()
    if (sleep.kind !== 'minutes') {
      clearInterval(sleepTicker!)
      sleepTicker = null
      return
    }
    const now = Date.now()
    if (isExpired(sleep, now)) {
      getEngine().pause()
      getEngine().setVolume(volume)
      usePlayer.setState({ sleep: SLEEP_OFF, notice: 'Таймер сна сработал' })
      return
    }
    getEngine().setVolume(volume * fadeFactor(sleep, now))
    usePlayer.setState({ sleep: { ...sleep } })
  }, 1000)
}

export const usePlayer = create<PlayerState>((set, get) => ({
  book: null,
  playlist: null,
  index: 0,
  position: 0,
  playing: false,
  buffering: false,
  loadingBook: false,
  rate: 1,
  volume: 1,
  sleep: SLEEP_OFF,
  error: null,
  notice: null,
  siteMedia: { playing: false, title: '' },

  async open(uuid, opts = {}) {
    const current = get().book
    if (current?.uuid === uuid && get().playlist && opts.index === undefined) {
      if (opts.autoplay) get().play()
      return
    }
    const seq = ++openSeq
    persist(true)
    engine?.detach()
    loadedIndex = null
    setMediaPlaybackState('paused')
    set({
      loadingBook: true,
      error: null,
      notice: null,
      playing: false,
      rate: settings().playbackRate,
      volume: settings().volume
    })
    try {
      const [details, playlist, local] = await Promise.all([
        queryClient.fetchQuery({ queryKey: ['audiobook', uuid], queryFn: () => call('api:audiobook', uuid) }),
        queryClient.fetchQuery({
          queryKey: ['playlist', uuid],
          queryFn: () => call('api:playlist', uuid),
          staleTime: 60_000
        }),
        call('playback:get', uuid)
      ])
      if (seq !== openSeq) return
      const resume =
        opts.index !== undefined
          ? { index: opts.index, positionSec: opts.positionSec ?? 0 }
          : chooseResume(playlist.tracks, local, details.audioCard)
      set({
        book: toNowPlaying(details),
        playlist,
        index: resume.index,
        position: resume.positionSec,
        loadingBook: false
      })
      updateMediaMeta()
      reportStatus()
      if (opts.autoplay) startTrack(resume.index, resume.positionSec, true)
    } catch (err) {
      if (seq === openSeq) set({ loadingBook: false, error: errorMessage(err) })
    }
  },

  play() {
    const { book, index, position } = get()
    if (!book) return
    if (loadedIndex !== index || !getEngine().hasSource()) startTrack(index, position, true)
    else void getEngine().play()
  },

  pause() {
    engine?.pause()
  },

  toggle() {
    if (get().playing) get().pause()
    else get().play()
  },

  seek(sec) {
    const track = currentTrack()
    if (!track) return
    const pos = Math.min(Math.max(0, sec), Math.max(0, playableLimit(track) - 0.5))
    set({ position: pos })
    if (loadedIndex === get().index) getEngine().seek(pos)
    persist(true)
  },

  skip(delta) {
    const { playlist, index, position } = get()
    const track = currentTrack()
    if (!playlist || !track) return
    const target = position + delta
    const limit = playableLimit(track)
    if (target < 0) {
      const prev = nextPlayable(playlist.tracks, index, -1)
      if (prev !== null && position < 1) {
        const prevLimit = playableLimit(playlist.tracks[prev]!)
        startTrack(prev, Math.max(0, prevLimit + target), get().playing)
      } else get().seek(0)
      return
    }
    if (target >= limit) {
      const next = nextPlayable(playlist.tracks, index, 1)
      if (next !== null)
        startTrack(next, Math.min(target - limit, playableLimit(playlist.tracks[next]!) - 1), get().playing)
      else get().seek(limit)
      return
    }
    get().seek(target)
  },

  playTrack(i, positionSec = 0) {
    startTrack(i, positionSec, true)
  },

  next() {
    const { playlist, index } = get()
    if (!playlist) return
    const n = nextPlayable(playlist.tracks, index, 1)
    if (n !== null) startTrack(n, 0, get().playing || loadedIndex === null)
    else set({ notice: 'Это последняя доступная глава' })
  },

  prev() {
    const { playlist, index, position } = get()
    if (!playlist) return
    if (position > 5) {
      get().seek(0)
      return
    }
    const p = nextPlayable(playlist.tracks, index, -1)
    if (p !== null) startTrack(p, 0, get().playing || loadedIndex === null)
    else get().seek(0)
  },

  setRate(rate) {
    const r = Math.min(3, Math.max(0.5, rate))
    set({ rate: r })
    engine?.setRate(r)
    void useApp.getState().updateSettings({ playbackRate: r })
  },

  changeRate(dir) {
    const { rate } = get()
    const next =
      dir > 0 ? RATES.find((r) => r > rate + 0.001) : [...RATES].reverse().find((r) => r < rate - 0.001)
    if (next !== undefined) get().setRate(next)
  },

  setVolume(v) {
    const volume = Math.min(1, Math.max(0, v))
    set({ volume })
    engine?.setVolume(volume)
    if (volumeTimer) clearTimeout(volumeTimer)
    volumeTimer = setTimeout(() => void useApp.getState().updateSettings({ volume }), 500)
  },

  setSleep(t) {
    if (get().sleep.kind === 'minutes') engine?.setVolume(get().volume)
    set({ sleep: t, notice: null })
    if (t.kind === 'minutes') ensureSleepTicker()
  },

  dismissNotice: () => set({ notice: null, error: null }),

  close() {
    persist(true)
    engine?.detach()
    loadedIndex = null
    set({
      book: null,
      playlist: null,
      playing: false,
      index: 0,
      position: 0,
      sleep: SLEEP_OFF,
      error: null,
      notice: null
    })
    updateMediaMeta()
    reportStatus()
  }
}))

function toNowPlaying(d: AudiobookDetails): NowPlayingBook {
  return {
    uuid: d.uuid,
    title: d.title,
    authors: names(d.authors),
    narrators: names(d.narrators),
    cover: d.cover.large ?? d.cover.small,
    color: d.cover.color
  }
}

export function initPlayerIntegration(): () => void {
  const p = () => usePlayer.getState()
  bindMediaActions({
    play: () => p().play(),
    pause: () => p().pause(),
    stop: () => p().pause(),
    seekBackward: () => p().skip(-settings().skipBackSec),
    seekForward: () => p().skip(settings().skipForwardSec),
    previousTrack: () => p().prev(),
    nextTrack: () => p().next(),
    seekTo: (sec) => p().seek(sec)
  })
  const offCommand = window.yb.on('player:command', (cmd) => {
    switch (cmd) {
      case 'toggle':
        return p().toggle()
      case 'next':
        return p().next()
      case 'prev':
        return p().prev()
      case 'forward':
        return p().skip(settings().skipForwardSec)
      case 'back':
        return p().skip(-settings().skipBackSec)
      case 'faster':
        return p().changeRate(1)
      case 'slower':
        return p().changeRate(-1)
    }
  })
  let noticeTimer: ReturnType<typeof setTimeout> | null = null
  const unsub = usePlayer.subscribe((s, prev) => {
    if (s.playing !== prev.playing || s.book?.uuid !== prev.book?.uuid || s.index !== prev.index)
      reportStatus()
    if (s.notice && s.notice !== prev.notice) {
      if (noticeTimer) clearTimeout(noticeTimer)
      const shown = s.notice
      noticeTimer = setTimeout(() => {
        if (usePlayer.getState().notice === shown) usePlayer.setState({ notice: null })
      }, 7000)
    }
  })
  const onUnload = () => persist(true)
  window.addEventListener('beforeunload', onUnload)

  void call('playback:last')
    .then((last) => {
      if (last && !p().book) return p().open(last.uuid, { autoplay: false })
    })
    .catch(() => {})

  const offHandoff = window.yb.on('player:handoff', (uuid) => {
    window.location.hash = `#/audiobook/${uuid}`
    void p()
      .open(uuid, { autoplay: true })
      .then(() => usePlayer.setState({ notice: 'Аудиокнига с сайта открыта в плеере приложения' }))
  })
  const offSiteMedia = window.yb.on('site:media', (siteMedia) => {
    usePlayer.setState({ siteMedia })
    if (siteMedia.playing && p().playing) p().pause()
  })

  return () => {
    offHandoff()
    offSiteMedia()
    offCommand()
    unsub()
    window.removeEventListener('beforeunload', onUnload)
  }
}
