import { z } from 'zod'
import type {
  AudioCardInfo,
  AudiobookDetails,
  AuthorDetails,
  BookDetails,
  BookSummary,
  Cover,
  LibraryCardInfo,
  LibraryItem,
  PersonRef,
  Playlist,
  PlaylistTrack,
  Profile,
  ResourceKind,
  SeriesDetails,
  SeriesRef
} from '@shared/models'
import { ApiError } from './errors'

type Raw = Record<string, unknown>

const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 ? v : undefined)
const num = (v: unknown): number | undefined => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return undefined
}

const identity = z.looseObject({ uuid: z.string().min(1) })

export function envelope(raw: unknown, key: string): Raw {
  const parsed = z.looseObject({ [key]: identity }).safeParse(raw)
  if (!parsed.success) {
    throw new ApiError('bad_response', `Неожиданный формат ответа API (${key})`)
  }
  return parsed.data[key] as Raw
}

export function toEpochMs(v: unknown): number | undefined {
  const n = num(v)
  if (n !== undefined) return n < 1e12 ? n * 1000 : n
  if (typeof v === 'string') {
    const d = Date.parse(v)
    return Number.isNaN(d) ? undefined : d
  }
  return undefined
}

export function cleanText(v: unknown): string | undefined {
  const s = str(v)
  if (!s) return undefined
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function mapPerson(raw: unknown): PersonRef | null {
  const r = obj(raw)
  const name = str(r.name)
  if (!name || r.hidden === true || r.removed === true) return null
  return { uuid: str(r.uuid) ?? '', name }
}

function mapPeople(...candidates: unknown[]): PersonRef[] {
  for (const c of candidates) {
    if (Array.isArray(c) && c.length > 0) {
      return c.map(mapPerson).filter((p): p is PersonRef => p !== null)
    }
    if (typeof c === 'string' && c.trim()) {
      return c
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => ({ uuid: '', name }))
    }
  }
  return []
}

export function mapCover(raw: unknown, fallbackColor?: unknown): Cover {
  const c = obj(raw)
  const large = str(c.large) ?? str(c.url)
  return {
    small: str(c.small) ?? large,
    large: large ?? str(c.small),
    ratio: num(c.ratio),
    color: str(c.background_color_hex) ?? str(c.backgroundColorHex) ?? str(fallbackColor)
  }
}

function detectKind(r: Raw, hint?: ResourceKind): ResourceKind {
  if (hint) return hint
  const type = String(r.type ?? r.resource_type ?? '').toLowerCase()
  if (type.includes('audio')) return 'audiobook'
  if (type.includes('comic')) return 'comicbook'
  if ('can_be_listened' in r || ('duration' in r && !('paper_pages' in r))) return 'audiobook'
  return 'book'
}

export function mapBookSummary(raw: unknown, hint?: ResourceKind): BookSummary | null {
  const r = obj(raw)
  const uuid = str(r.uuid) ?? str(r.init_uuid)
  if (!uuid) return null
  const kind = detectKind(r, hint)
  return {
    kind,
    uuid,
    title: str(r.title) ?? str(r.name) ?? 'Без названия',
    authors: mapPeople(r.authors_objects, r.authors),
    narrators: mapPeople(r.narrators),
    cover: mapCover(r.cover, r.background_color_hex),
    durationSec: kind === 'audiobook' ? num(r.duration) : undefined
  }
}

function mapSeriesList(v: unknown): SeriesRef[] {
  return arr(v)
    .map((s): SeriesRef | null => {
      const r = obj(s)
      const uuid = str(r.uuid)
      const title = str(r.title)
      return uuid && title ? { uuid, title, positionLabel: str(r.position_label) } : null
    })
    .filter((s): s is SeriesRef => s !== null)
}

function yearOf(v: unknown): number | undefined {
  const ms = toEpochMs(v)
  return ms === undefined ? undefined : new Date(ms).getUTCFullYear()
}

function stringList(v: unknown): string[] {
  return arr(v).filter((x): x is string => typeof x === 'string' && x.length > 0)
}

export function mapLibraryCard(raw: unknown): LibraryCardInfo | undefined {
  const r = obj(raw)
  const uuid = str(r.uuid)
  if (!uuid) return undefined
  return {
    uuid,
    progress: Math.max(0, Math.min(100, num(r.progress) ?? 0)),
    state: str(r.state) ?? 'reading',
    updatedAt: toEpochMs(r.updated_at ?? r.accessed_at ?? r.created_at)
  }
}

export function mapAudioCard(raw: unknown): AudioCardInfo | undefined {
  const r = obj(raw)
  const uuid = str(r.uuid)
  if (!uuid) return undefined
  return {
    uuid,
    progressSec: Math.max(0, num(r.progress) ?? 0),
    state: str(r.state) ?? 'reading',
    updatedAt: toEpochMs(r.updated_at ?? r.accessed_at ?? r.created_at)
  }
}

export function mapBookDetails(raw: unknown): BookDetails {
  const r = envelope(raw, 'book')
  const summary = mapBookSummary(
    r,
    String(r.type ?? '')
      .toLowerCase()
      .includes('comic')
      ? 'comicbook'
      : 'book'
  )!
  const publishers = arr(r.publishers).map(mapPerson).filter(Boolean) as PersonRef[]
  return {
    ...summary,
    kind: summary.kind === 'comicbook' ? 'comicbook' : 'book',
    annotation: cleanText(r.annotation) ?? cleanText(r.editor_annotation),
    language: str(r.language),
    pages: num(r.paper_pages),
    publisher: publishers[0]?.name ?? str(r.owner_catalog_title),
    publicationYear: yearOf(r.publication_date),
    series: mapSeriesList(r.series_list),
    linkedAudiobookUuids: stringList(r.linked_audiobook_uuids),
    canBeRead: r.can_be_read !== false,
    libraryCard: mapLibraryCard(r.library_card),
    shareUrl: `https://books.yandex.ru/books/${summary.uuid}`
  }
}

export function mapAudiobookDetails(raw: unknown): AudiobookDetails {
  const r = envelope(raw, 'audiobook')
  const summary = mapBookSummary(r, 'audiobook')!
  const publishers = arr(r.publishers).map(mapPerson).filter(Boolean) as PersonRef[]
  return {
    ...summary,
    kind: 'audiobook',
    annotation: cleanText(r.annotation) ?? cleanText(r.editor_annotation),
    language: str(r.language),
    publisher: publishers[0]?.name ?? str(r.owner_catalog_title),
    durationSec: num(r.duration) ?? 0,
    canBeListened: r.can_be_listened !== false,
    linkedBookUuids: stringList(r.linked_book_uuids),
    series: mapSeriesList(r.series_list),
    audioCard: mapAudioCard(r.audio_card),
    shareUrl: str(r.share_link) ?? `https://books.yandex.ru/audiobooks/${summary.uuid}`
  }
}

function findList(raw: unknown, keys: string[]): unknown[] {
  const r = obj(raw)
  for (const k of keys) if (Array.isArray(r[k])) return r[k] as unknown[]
  for (const v of Object.values(r)) if (Array.isArray(v)) return v
  return []
}

export function mapLibraryCards(raw: unknown): LibraryItem<LibraryCardInfo>[] {
  return findList(raw, ['library_cards'])
    .map((c) => {
      const r = obj(c)
      const card = mapLibraryCard(r)
      const kind: ResourceKind = r.comicbook ? 'comicbook' : 'book'
      const resource = mapBookSummary(r.book ?? r.comicbook ?? r.resource, kind)
      return card && resource ? { card, resource } : null
    })
    .filter((x): x is LibraryItem<LibraryCardInfo> => x !== null)
}

export function mapAudioLibrary(raw: unknown): LibraryItem<AudioCardInfo>[] {
  return findList(raw, ['audiobooks', 'audio_cards'])
    .map((e) => {
      const r = obj(e)
      const nested = r.audiobook !== undefined
      const resource = mapBookSummary(nested ? r.audiobook : r, 'audiobook')
      const card = nested ? mapAudioCard(r) : mapAudioCard(r.audio_card)
      if (!resource) return null
      return { card: card ?? { uuid: '', progressSec: 0, state: 'reading' }, resource }
    })
    .filter((x): x is LibraryItem<AudioCardInfo> => x !== null)
}

export function mapPlaylist(audiobookUuid: string, raw: unknown): Playlist {
  const r = obj(raw)
  const rawTracks = arr(r.tracks)
  if (rawTracks.length === 0) throw new ApiError('bad_response', 'Плейлист аудиокниги пуст')

  const tracks: PlaylistTrack[] = rawTracks
    .map((t, i) => {
      const tr = obj(t)
      const d = obj(tr.duration)
      const durationSec = num(d.seconds) ?? num(tr.duration) ?? 0
      return {
        uuid: str(tr.uuid) ?? `track-${i}`,
        number: num(tr.number) ?? i + 1,
        durationSec,
        offsetSec: num(d.offset) ?? -1,
        previewSec: num(d.preview) ?? durationSec,
        availability: str(tr.availability) ?? 'available',
        url: str(obj(tr.url).m3u8) ?? bestOfflineUrl(tr.offline)
      }
    })
    .sort((a, b) => a.number - b.number)

  let acc = 0
  for (const t of tracks) {
    if (t.offsetSec < 0) t.offsetSec = acc
    acc = t.offsetSec + t.durationSec
  }
  for (const t of tracks) if (t.availability === 'unavailable') t.url = undefined

  const book = obj(r.book)
  return {
    audiobookUuid,
    durationSec: num(obj(book.duration).seconds) ?? acc,
    fullAccess: tracks.every((t) => t.availability === 'available' && !!t.url),
    tracks
  }
}

function bestOfflineUrl(offline: unknown): string | undefined {
  const entries = Object.entries(obj(offline))
    .map(([bitrate, v]) => ({ bitrate: Number(bitrate) || 0, url: str(obj(v).url) }))
    .filter((e) => e.url)
    .sort((a, b) => b.bitrate - a.bitrate)
  return entries[0]?.url
}

export function mapProfile(raw: unknown): Profile {
  const r = obj(obj(raw).user ?? raw)
  const avatar = obj(r.avatar)
  return {
    id: num(r.id) ?? str(r.id),
    login: str(r.login),
    name: str(r.name) ?? str(r.login) ?? 'Читатель',
    avatar: str(avatar.large) ?? str(avatar.small) ?? str(r.avatar_url)
  }
}

export function mapAuthor(raw: unknown): AuthorDetails {
  const r = envelope(raw, 'author')
  const image = obj(r.image)
  return {
    uuid: String(r.uuid),
    name: str(r.name) ?? 'Автор',
    image: str(image.large) ?? str(image.small),
    worksCount: num(r.works_count)
  }
}

export function mapBookList(raw: unknown, keys: string[], hint?: ResourceKind): BookSummary[] {
  return findList(raw, keys)
    .map((b) => mapBookSummary(b, hint))
    .filter((b): b is BookSummary => b !== null)
}

export function mapSeries(rawSeries: unknown, rawParts: unknown): SeriesDetails {
  const s = envelope(rawSeries, 'series')
  const parts = findList(rawParts, ['parts'])
    .map((p): SeriesDetails['parts'][number] | null => {
      const r = obj(p)
      const type = String(r.resource_type ?? '').toLowerCase()
      const hint: ResourceKind | undefined = type.includes('audio')
        ? 'audiobook'
        : type.includes('comic')
          ? 'comicbook'
          : type
            ? 'book'
            : undefined
      const resource = mapBookSummary(r.resource, hint)
      return resource ? { positionLabel: str(r.position_label), resource } : null
    })
    .filter((p): p is SeriesDetails['parts'][number] => p !== null)
  return { uuid: String(s.uuid), title: str(s.title) ?? 'Серия', parts }
}

export function mapSearchItem(raw: unknown): BookSummary | null {
  const r = obj(raw)
  const typename = str(r.__typename)
  const kind: ResourceKind | undefined =
    typename === 'AudioBook'
      ? 'audiobook'
      : typename === 'ComicBook'
        ? 'comicbook'
        : typename === 'TextBook'
          ? 'book'
          : undefined
  if (!kind) return null
  const book = obj(r.book)
  const uuid = str(book.initUuid) ?? str(book.uuid)
  if (!uuid) return null
  const cover = obj(book.cover)
  return {
    kind,
    uuid,
    title: str(book.name) ?? 'Без названия',
    authors: mapPeople(book.authors),
    narrators: mapPeople(r.narrators),
    cover: {
      small: str(cover.url),
      large: str(cover.url),
      ratio: num(cover.ratio),
      color: str(cover.backgroundColorHex)
    }
  }
}
