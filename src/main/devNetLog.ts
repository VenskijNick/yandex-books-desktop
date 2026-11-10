import type { Session } from 'electron'
import { appendFileSync } from 'node:fs'
import { maskSecrets } from './log'

const URLS = [
  'https://api.bookmate.yandex.net/*',
  'https://api.bookmate.ru/api/*',
  'https://api-gateway.bookmate.yandex.net/*',
  'https://books.yandex.ru/node-api/*',
  'https://books.yandex.ru/p/*',
  'https://books.yandex.ru/reader/p/*',
  'https://books.yandex.ru/api/*',
  'https://audio.bookmate.ru/*'
]

export function attachNetLog(ses: Session, file: string): void {
  const pending = new Map<number, { method: string; url: string; body?: string; t: number }>()

  ses.webRequest.onBeforeRequest({ urls: URLS }, (details, callback) => {
    let body: string | undefined
    const chunk = details.uploadData?.[0]?.bytes
    if (chunk) body = chunk.toString('utf8').slice(0, 4000)
    pending.set(details.id, { method: details.method, url: details.url, body, t: Date.now() })
    callback({})
  })

  ses.webRequest.onCompleted({ urls: URLS }, (details) => {
    const req = pending.get(details.id)
    pending.delete(details.id)
    if (details.url.includes('audio.bookmate.ru') && !details.url.endsWith('.m3u8')) return
    const entry = {
      at: new Date().toISOString(),
      method: details.method,
      status: details.statusCode,
      type: details.resourceType,
      ms: req ? Date.now() - req.t : undefined,
      url: details.url,
      body: req?.body
    }
    try {
      appendFileSync(file, maskSecrets(JSON.stringify(entry)) + '\n')
    } catch {}
  })
}
