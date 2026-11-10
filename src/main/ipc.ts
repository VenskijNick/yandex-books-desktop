import { app, ipcMain, type IpcMainInvokeEvent } from 'electron'
import type {
  InvokeArgs,
  InvokeChannel,
  InvokeResult,
  LastPlayed,
  SavedPosition,
  Settings
} from '@shared/ipc'
import type { ResourceKind, SearchType } from '@shared/models'
import type { BookmateApi } from './api/bookmate'
import { ApiError, serializeError } from './api/errors'
import type { AuthService } from './auth/service'
import { log } from './log'
import { openExternalSafe } from './navigation'
import type { JsonStore } from './store'
import type { SiteView } from './windows/siteView'
import type { AppTray } from './tray'
import type { MediaArbiter } from './media'

export interface PlaybackData {
  positions: Record<string, SavedPosition & { title: string }>
  last?: string
}

export interface IpcDeps {
  api: BookmateApi
  auth: AuthService
  settings: JsonStore<Settings>
  playback: JsonStore<PlaybackData>
  site: () => SiteView | null
  tray: () => AppTray | null
  media: MediaArbiter
  openReader: (kind: ResourceKind, uuid: string) => void
  login: () => Promise<void>
  broadcastSettings: (s: Settings) => void
  isTrustedSender: (event: IpcMainInvokeEvent) => boolean
}

const MAX_POSITIONS = 300
const KINDS: ResourceKind[] = ['book', 'audiobook', 'comicbook']
const SEARCH_TYPES: SearchType[] = ['TEXTBOOK', 'AUDIOBOOK']

function handle<C extends InvokeChannel>(
  deps: IpcDeps,
  channel: C,
  fn: (...args: InvokeArgs<C>) => Promise<InvokeResult<C>> | InvokeResult<C>
): void {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!deps.isTrustedSender(event)) {
      log.warn('rejected IPC from untrusted sender', channel, event.senderFrame?.url)
      return { ok: false, error: { code: 'forbidden', message: 'Untrusted sender' } }
    }
    try {
      return { ok: true, data: await fn(...(args as InvokeArgs<C>)) }
    } catch (err) {
      const error = serializeError(err)
      if (error.code !== 'cancelled' && error.code !== 'unauthorized') log.warn('ipc', channel, error)
      return { ok: false, error }
    }
  })
}

const uuidArg = (v: unknown): string => {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(v))
    throw new ApiError('bad_response', 'Некорректный идентификатор')
  return v
}
const kindArg = (v: unknown): ResourceKind => {
  if (!KINDS.includes(v as ResourceKind)) throw new ApiError('bad_response', 'Некорректный тип')
  return v as ResourceKind
}
const pageArg = (v: unknown): number => (typeof v === 'number' && v >= 1 && v < 10_000 ? Math.floor(v) : 1)

function sanitizeSettings(patch: Partial<Settings>, current: Settings): Settings {
  const next = { ...current }
  if (patch.theme && ['system', 'light', 'dark'].includes(patch.theme)) next.theme = patch.theme
  if (patch.bitrate && ['auto', 'high', 'low'].includes(patch.bitrate)) next.bitrate = patch.bitrate
  if (typeof patch.skipBackSec === 'number') next.skipBackSec = clamp(patch.skipBackSec, 5, 120)
  if (typeof patch.skipForwardSec === 'number') next.skipForwardSec = clamp(patch.skipForwardSec, 5, 300)
  if (typeof patch.playbackRate === 'number') next.playbackRate = clamp(patch.playbackRate, 0.5, 3)
  if (typeof patch.volume === 'number') next.volume = clamp(patch.volume, 0, 1)
  if (typeof patch.syncProgress === 'boolean') next.syncProgress = patch.syncProgress
  if (typeof patch.closeToTray === 'boolean') next.closeToTray = patch.closeToTray
  if (patch.startPage && ['library', 'site'].includes(patch.startPage)) next.startPage = patch.startPage
  return next
}

const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

export function registerIpc(deps: IpcDeps): void {
  const { api, auth } = deps

  handle(deps, 'auth:state', async () => {
    await auth.whenReady()
    return auth.state()
  })
  handle(deps, 'auth:login', async () => {
    await deps.login()
    return auth.state()
  })
  handle(deps, 'auth:logout', () => auth.logout())

  handle(deps, 'api:library', (page) => api.library(pageArg(page)))
  handle(deps, 'api:audioLibrary', (page) => api.audioLibrary(pageArg(page)))
  handle(deps, 'api:book', (uuid) => api.book(uuidArg(uuid)))
  handle(deps, 'api:audiobook', (uuid) => api.audiobook(uuidArg(uuid)))
  handle(deps, 'api:playlist', (uuid) => api.playlist(uuidArg(uuid)))
  handle(deps, 'api:author', (uuid) => api.author(uuidArg(uuid)))
  handle(deps, 'api:authorBooks', (uuid, page) => api.authorBooks(uuidArg(uuid), pageArg(page)))
  handle(deps, 'api:series', (uuid) => api.series(uuidArg(uuid)))
  handle(deps, 'api:search', (query, type, cursor) => {
    const q = String(query ?? '')
      .trim()
      .slice(0, 200)
    if (!q) return { items: [], next: null }
    const t = SEARCH_TYPES.includes(type) ? type : 'TEXTBOOK'
    return api.search(q, t, typeof cursor === 'string' ? cursor.slice(0, 100) : '')
  })
  handle(deps, 'api:addToLibrary', (kind, uuid) => api.addToLibrary(kindArg(kind), uuidArg(uuid)))
  handle(deps, 'api:removeFromLibrary', (kind, card) => api.removeFromLibrary(kindArg(kind), uuidArg(card)))
  handle(deps, 'api:markFinished', (kind, card) => api.markFinished(kindArg(kind), uuidArg(card)))
  handle(deps, 'api:syncAudioProgress', async (uuid, globalSec) => {
    if (!deps.settings.get().syncProgress || !auth.getToken()) return null
    const sec = typeof globalSec === 'number' && Number.isFinite(globalSec) ? globalSec : 0
    return api.syncAudioProgress(uuidArg(uuid), sec)
  })

  handle(deps, 'playback:get', (uuid) => deps.playback.get().positions[uuidArg(uuid)] ?? null)
  handle(deps, 'playback:save', (uuid, title, position) => {
    const id = uuidArg(uuid)
    const data = deps.playback.get()
    const positions = {
      ...data.positions,
      [id]: {
        trackIndex: Math.max(0, Math.floor(finite(position?.trackIndex))),
        positionSec: Math.max(0, finite(position?.positionSec)),
        globalSec: Math.max(0, finite(position?.globalSec)),
        title: String(title ?? '').slice(0, 300),
        updatedAt: Date.now()
      }
    }
    const keys = Object.keys(positions)
    if (keys.length > MAX_POSITIONS) {
      keys
        .sort((a, b) => positions[a]!.updatedAt - positions[b]!.updatedAt)
        .slice(0, keys.length - MAX_POSITIONS)
        .forEach((k) => delete positions[k])
    }
    deps.playback.set({ positions, last: id })
  })
  handle(deps, 'playback:last', (): LastPlayed | null => {
    const data = deps.playback.get()
    const pos = data.last ? data.positions[data.last] : undefined
    if (!data.last || !pos) return null
    const { title, ...position } = pos
    return { uuid: data.last, title, position }
  })

  handle(deps, 'settings:get', () => deps.settings.get())
  handle(deps, 'settings:set', (patch) => {
    const next = sanitizeSettings(patch ?? {}, deps.settings.get())
    deps.settings.set(next)
    deps.broadcastSettings(next)
    return next
  })

  handle(deps, 'site:show', (bounds) => deps.site()?.show(bounds))
  handle(deps, 'site:hide', () => deps.site()?.hide())
  handle(deps, 'site:navigate', (url) => deps.site()?.navigate(String(url)))
  handle(deps, 'site:command', (cmd) => deps.site()?.command(cmd))
  handle(
    deps,
    'site:state',
    () =>
      deps.site()?.state() ?? {
        url: 'https://books.yandex.ru/',
        title: 'Яндекс Книги',
        canGoBack: false,
        canGoForward: false,
        loading: false
      }
  )

  handle(deps, 'reader:open', (kind, uuid) => deps.openReader(kindArg(kind), uuidArg(uuid)))
  handle(deps, 'app:openExternal', (url) => openExternalSafe(String(url)))
  handle(deps, 'app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    electron: process.versions.electron ?? '',
    userData: app.getPath('userData')
  }))
  handle(deps, 'player:status', (status) => {
    if (status?.playing) deps.media.pauseAll()
    deps.tray()?.update(status)
  })
  handle(deps, 'site:pauseMedia', () => deps.media.pauseAll())
}
