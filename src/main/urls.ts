const INTERNAL_SUFFIXES = ['yandex.ru', 'yandex.net', 'yandex.com', 'bookmate.ru', 'ya.ru']

export const SITE_HOME = 'https://books.yandex.ru/'

export function parseUrl(raw: string): URL | null {
  try {
    return new URL(raw)
  } catch {
    return null
  }
}

export function isInternalUrl(raw: string): boolean {
  const url = parseUrl(raw)
  if (!url || url.protocol !== 'https:') return false
  const host = url.hostname.toLowerCase()
  return INTERNAL_SUFFIXES.some((s) => host === s || host.endsWith('.' + s))
}

export function readerUrl(kind: 'book' | 'comicbook' | 'audiobook', uuid: string): string {
  const resource = kind === 'comicbook' ? 'comicbook' : kind === 'audiobook' ? 'audiobook' : 'book'
  return `https://books.yandex.ru/reader/${encodeURIComponent(uuid)}?resource=${resource}`
}
