export type ResourceKind = 'book' | 'audiobook' | 'comicbook'

export interface PersonRef {
  uuid: string
  name: string
}

export interface Cover {
  small?: string
  large?: string
  ratio?: number
  color?: string
}

export interface SeriesRef {
  uuid: string
  title: string
  positionLabel?: string
}

export interface BookSummary {
  kind: ResourceKind
  uuid: string
  title: string
  authors: PersonRef[]
  narrators: PersonRef[]
  cover: Cover
  durationSec?: number
}

export interface LibraryCardInfo {
  uuid: string
  progress: number
  state: string
  updatedAt?: number
}

export interface AudioCardInfo {
  uuid: string
  progressSec: number
  state: string
  updatedAt?: number
}

export interface BookDetails extends BookSummary {
  kind: 'book' | 'comicbook'
  annotation?: string
  language?: string
  pages?: number
  publisher?: string
  publicationYear?: number
  series: SeriesRef[]
  linkedAudiobookUuids: string[]
  canBeRead: boolean
  libraryCard?: LibraryCardInfo
  shareUrl: string
}

export interface AudiobookDetails extends BookSummary {
  kind: 'audiobook'
  annotation?: string
  language?: string
  publisher?: string
  durationSec: number
  canBeListened: boolean
  linkedBookUuids: string[]
  series: SeriesRef[]
  audioCard?: AudioCardInfo
  shareUrl: string
}

export interface LibraryItem<C = LibraryCardInfo | AudioCardInfo> {
  card: C
  resource: BookSummary
}

export type TrackAvailability = 'available' | 'partial-available' | 'unavailable' | (string & {})

export interface PlaylistTrack {
  uuid: string
  number: number
  durationSec: number
  offsetSec: number
  previewSec: number
  availability: TrackAvailability
  url?: string
}

export interface Playlist {
  audiobookUuid: string
  durationSec: number
  fullAccess: boolean
  tracks: PlaylistTrack[]
}

export interface Page<T> {
  items: T[]
  next: number | string | null
}

export type SearchType = 'TEXTBOOK' | 'AUDIOBOOK'

export interface Profile {
  id?: number | string
  login?: string
  name: string
  avatar?: string
}

export interface AuthorDetails {
  uuid: string
  name: string
  image?: string
  worksCount?: number
}

export interface SeriesDetails {
  uuid: string
  title: string
  parts: Array<{ positionLabel?: string; resource: BookSummary }>
}
