import type {
  AudioCardInfo,
  AudiobookDetails,
  AuthorDetails,
  BookDetails,
  BookSummary,
  LibraryCardInfo,
  LibraryItem,
  Page,
  Playlist,
  Profile,
  ResourceKind,
  SearchType,
  SeriesDetails
} from './models'

export type ErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'gone'
  | 'conflict'
  | 'rate_limited'
  | 'network'
  | 'http'
  | 'bad_response'
  | 'cancelled'
  | 'unknown'

export interface SerializedError {
  code: ErrorCode
  message: string
  status?: number
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: SerializedError }

export interface AuthState {
  status: 'anonymous' | 'authorized'
  profile?: Profile
  storageBackend: string
  secureStorage: boolean
}

export type Theme = 'system' | 'light' | 'dark'
export type BitratePreference = 'auto' | 'high' | 'low'

export interface Settings {
  theme: Theme
  bitrate: BitratePreference
  skipBackSec: number
  skipForwardSec: number
  playbackRate: number
  volume: number
  syncProgress: boolean
  closeToTray: boolean
  startPage: 'library' | 'site'
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  bitrate: 'high',
  skipBackSec: 15,
  skipForwardSec: 30,
  playbackRate: 1,
  volume: 1,
  syncProgress: true,
  closeToTray: false,
  startPage: 'library'
}

export interface SavedPosition {
  trackIndex: number
  positionSec: number
  globalSec: number
  updatedAt: number
}

export interface LastPlayed {
  uuid: string
  title: string
  position: SavedPosition
}

export interface PlayerStatus {
  hasMedia: boolean
  playing: boolean
  title?: string
  subtitle?: string
}

export interface SiteMediaState {
  playing: boolean
  title: string
}

export type PlayerCommand = 'toggle' | 'next' | 'prev' | 'forward' | 'back' | 'faster' | 'slower'

export interface SiteState {
  url: string
  title: string
  canGoBack: boolean
  canGoForward: boolean
  loading: boolean
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export type SiteCommand = 'back' | 'forward' | 'reload' | 'home' | 'openExternal'

export interface AppInfo {
  version: string
  platform: string
  electron: string
  userData: string
}

export interface InvokeMap {
  'auth:state': [[], AuthState]
  'auth:login': [[], AuthState]
  'auth:logout': [[], AuthState]

  'api:library': [[page: number], Page<LibraryItem<LibraryCardInfo>>]
  'api:audioLibrary': [[page: number], Page<LibraryItem<AudioCardInfo>>]
  'api:book': [[uuid: string], BookDetails]
  'api:audiobook': [[uuid: string], AudiobookDetails]
  'api:playlist': [[uuid: string], Playlist]
  'api:author': [[uuid: string], AuthorDetails]
  'api:authorBooks': [[uuid: string, page: number], Page<BookSummary>]
  'api:series': [[uuid: string], SeriesDetails]
  'api:search': [[query: string, type: SearchType, cursor: string], Page<BookSummary>]
  'api:addToLibrary': [[kind: ResourceKind, uuid: string], void]
  'api:removeFromLibrary': [[kind: ResourceKind, cardUuid: string], void]
  'api:markFinished': [[kind: ResourceKind, cardUuid: string], void]
  'api:syncAudioProgress': [[audiobookUuid: string, globalSec: number], AudioCardInfo | null]

  'playback:get': [[uuid: string], SavedPosition | null]
  'playback:save': [[uuid: string, title: string, position: SavedPosition], void]
  'playback:last': [[], LastPlayed | null]

  'settings:get': [[], Settings]
  'settings:set': [[patch: Partial<Settings>], Settings]

  'site:show': [[bounds: Rect], void]
  'site:hide': [[], void]
  'site:navigate': [[url: string], void]
  'site:command': [[command: SiteCommand], void]
  'site:state': [[], SiteState]

  'reader:open': [[kind: ResourceKind, uuid: string], void]
  'app:openExternal': [[url: string], void]
  'app:info': [[], AppInfo]
  'player:status': [[status: PlayerStatus], void]
  'site:pauseMedia': [[], void]
}

export interface EventMap {
  'auth:changed': AuthState
  'settings:changed': Settings
  'site:state': SiteState
  'player:command': PlayerCommand
  'player:handoff': string
  'site:media': SiteMediaState
  'nav:go': string
}

export type InvokeChannel = keyof InvokeMap
export type EventChannel = keyof EventMap
export type InvokeArgs<C extends InvokeChannel> = InvokeMap[C][0]
export type InvokeResult<C extends InvokeChannel> = InvokeMap[C][1]

export const INVOKE_CHANNELS = [
  'auth:state',
  'auth:login',
  'auth:logout',
  'api:library',
  'api:audioLibrary',
  'api:book',
  'api:audiobook',
  'api:playlist',
  'api:author',
  'api:authorBooks',
  'api:series',
  'api:search',
  'api:addToLibrary',
  'api:removeFromLibrary',
  'api:markFinished',
  'api:syncAudioProgress',
  'playback:get',
  'playback:save',
  'playback:last',
  'settings:get',
  'settings:set',
  'site:show',
  'site:hide',
  'site:navigate',
  'site:command',
  'site:state',
  'reader:open',
  'app:openExternal',
  'app:info',
  'player:status',
  'site:pauseMedia'
] as const satisfies readonly InvokeChannel[]

export const EVENT_CHANNELS = [
  'auth:changed',
  'settings:changed',
  'site:state',
  'player:command',
  'player:handoff',
  'site:media',
  'nav:go'
] as const satisfies readonly EventChannel[]

export interface YbBridge {
  platform: string
  invoke<C extends InvokeChannel>(channel: C, ...args: InvokeArgs<C>): Promise<Result<InvokeResult<C>>>
  on<C extends EventChannel>(channel: C, listener: (payload: EventMap[C]) => void): () => void
}
