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
} from '@shared/models'
import { ApiError } from './errors'
import type { FetchLike, HttpClient } from './http'
import {
  mapAudioCard,
  mapAudioLibrary,
  mapAudiobookDetails,
  mapAuthor,
  mapBookDetails,
  mapBookList,
  mapLibraryCards,
  mapPlaylist,
  mapProfile,
  mapSearchItem,
  mapSeries
} from './mappers'
import { SEARCH_QUERY } from './queries'

export const API_BASE_URL = 'https://api.bookmate.yandex.net/api/v5'
export const WEB_GRAPHQL_URL = 'https://books.yandex.ru/node-api/p-graphql/'

const LIBRARY_PAGE_SIZE = 50
const LIST_PAGE_SIZE = 30

const nextPage = (page: number, received: number, size: number): number | null =>
  received >= size ? page + 1 : null

export class BookmateApi {
  private readonly audioCardUuids = new Map<string, string>()

  constructor(
    private readonly http: HttpClient,
    private readonly gqlFetch: FetchLike,
    private readonly userAgent: string
  ) {}

  async profile(): Promise<Profile> {
    return mapProfile(await this.http.request('/profile', { auth: 'required' }))
  }

  async library(page: number): Promise<Page<LibraryItem<LibraryCardInfo>>> {
    const raw = await this.http.request('/profile/library_cards', {
      auth: 'required',
      query: { page, per_page: LIBRARY_PAGE_SIZE }
    })
    const items = mapLibraryCards(raw)
    return { items, next: nextPage(page, items.length, LIBRARY_PAGE_SIZE) }
  }

  async audioLibrary(page: number): Promise<Page<LibraryItem<AudioCardInfo>>> {
    const raw = await this.http.request('/profile/audiobooks', {
      auth: 'required',
      query: { page, per_page: LIBRARY_PAGE_SIZE }
    })
    const items = mapAudioLibrary(raw)
    return { items, next: nextPage(page, items.length, LIBRARY_PAGE_SIZE) }
  }

  async addToLibrary(kind: ResourceKind, uuid: string): Promise<void> {
    try {
      if (kind === 'audiobook') {
        await this.http.request('/profile/audio_cards', {
          method: 'POST',
          auth: 'required',
          body: { audio_card: { audiobook_uuid: uuid } }
        })
      } else {
        await this.http.request('/profile/library_cards', {
          method: 'POST',
          auth: 'required',
          body: { book_uuid: uuid }
        })
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'conflict') return
      throw err
    }
  }

  async removeFromLibrary(kind: ResourceKind, cardUuid: string): Promise<void> {
    for (const [book, card] of this.audioCardUuids) if (card === cardUuid) this.audioCardUuids.delete(book)
    const path =
      kind === 'audiobook'
        ? `/profile/audio_cards/${enc(cardUuid)}`
        : `/profile/library_cards/${enc(cardUuid)}`
    await this.http.request(path, { method: 'DELETE', auth: 'required' })
  }

  async markFinished(kind: ResourceKind, cardUuid: string): Promise<void> {
    if (kind === 'audiobook') {
      await this.http.request(`/profile/audio_cards/${enc(cardUuid)}`, {
        method: 'PUT',
        auth: 'required',
        body: { audio_card: { state: 'finished' } }
      })
    } else {
      await this.http.request(`/profile/library_cards/${enc(cardUuid)}`, {
        method: 'PUT',
        auth: 'required',
        body: { lc: { uuid: cardUuid, progress: 100, state: 'finished' } }
      })
    }
  }

  async syncAudioProgress(audiobookUuid: string, globalSec: number): Promise<AudioCardInfo | null> {
    const cachedUuid = this.audioCardUuids.get(audiobookUuid)
    let card: AudioCardInfo | undefined = cachedUuid
      ? { uuid: cachedUuid, progressSec: 0, state: 'reading' }
      : (await this.audiobook(audiobookUuid)).audioCard
    if (!card) {
      const created = await this.http.request<Record<string, unknown>>('/profile/audio_cards', {
        method: 'POST',
        auth: 'required',
        body: { audio_card: { audiobook_uuid: audiobookUuid } }
      })
      card = mapAudioCard(created?.audio_card ?? created) ?? (await this.audiobook(audiobookUuid)).audioCard
      if (!card) return null
    }
    const updated = await this.http.request<Record<string, unknown>>(
      `/profile/audio_cards/${enc(card.uuid)}`,
      {
        method: 'PUT',
        auth: 'required',
        body: { audio_card: { progress: Math.max(0, Math.floor(globalSec)) } }
      }
    )
    this.audioCardUuids.set(audiobookUuid, card.uuid)
    return mapAudioCard(updated?.audio_card ?? updated) ?? card
  }

  async book(uuid: string): Promise<BookDetails> {
    return mapBookDetails(await this.http.request(`/books/${enc(uuid)}`))
  }

  async audiobook(uuid: string): Promise<AudiobookDetails> {
    return mapAudiobookDetails(await this.http.request(`/audiobooks/${enc(uuid)}`))
  }

  async playlist(uuid: string): Promise<Playlist> {
    return mapPlaylist(uuid, await this.http.request(`/audiobooks/${enc(uuid)}/playlists.json`))
  }

  async author(uuid: string): Promise<AuthorDetails> {
    return mapAuthor(await this.http.request(`/authors/${enc(uuid)}`))
  }

  async authorBooks(uuid: string, page: number): Promise<Page<BookSummary>> {
    const raw = await this.http.request(`/authors/${enc(uuid)}/books`, {
      query: { role: 'author', page, per_page: LIST_PAGE_SIZE }
    })
    const items = mapBookList(raw, ['books'], 'book')
    return { items, next: nextPage(page, items.length, LIST_PAGE_SIZE) }
  }

  async series(uuid: string): Promise<SeriesDetails> {
    const [s, parts] = await Promise.all([
      this.http.request(`/series/${enc(uuid)}`),
      this.http.request(`/series/${enc(uuid)}/parts`, { query: { page: 1, per_page: 100 } })
    ])
    return mapSeries(s, parts)
  }

  async search(query: string, type: SearchType, cursor: string): Promise<Page<BookSummary>> {
    const res = await this.gqlFetch(WEB_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': this.userAgent
      },
      body: JSON.stringify({
        operationName: 'Search',
        variables: { search: query, cursor, type },
        query: SEARCH_QUERY
      })
    }).catch((err: Error) => {
      throw new ApiError('network', `Сеть недоступна: ${err.message}`)
    })
    if (!res.ok) throw ApiError.fromStatus(res.status, await res.text().catch(() => ''))
    const json = (await res.json().catch(() => null)) as {
      data?: { search?: { cursor?: string; page?: unknown[] } }
      errors?: Array<{ message?: string }>
    } | null
    if (!json || json.errors?.length) {
      throw new ApiError('bad_response', json?.errors?.[0]?.message ?? 'Ошибка поиска')
    }
    const search = json.data?.search
    const items = (search?.page ?? []).map(mapSearchItem).filter((x): x is BookSummary => x !== null)
    const next = search?.cursor && search.cursor !== cursor && items.length > 0 ? search.cursor : null
    return { items, next }
  }
}

const enc = encodeURIComponent
