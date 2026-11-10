import { ApiError } from './errors'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export type AuthMode = 'required' | 'optional' | 'none'

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
  auth?: AuthMode
  retries?: number
}

export interface HttpClientOptions {
  baseUrl: string
  fetch: FetchLike
  getToken: () => string | null
  userAgent: string
  onUnauthorized?: () => void
  sleep?: (ms: number) => Promise<void>
  random?: () => number
}

const RETRYABLE_STATUS = new Set([429, 502, 503, 504])
const MAX_RETRY_AFTER_MS = 10_000

export class HttpClient {
  private readonly sleep: (ms: number) => Promise<void>
  private readonly random: () => number

  constructor(private readonly opts: HttpClientOptions) {
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
    this.random = opts.random ?? Math.random
  }

  buildUrl(path: string, query?: RequestOptions['query']): string {
    const url = new URL(this.opts.baseUrl.replace(/\/$/, '') + '/' + path.replace(/^\//, ''))
    for (const [k, v] of Object.entries(query ?? {})) {
      if (v !== undefined) url.searchParams.set(k, String(v))
    }
    return url.toString()
  }

  async request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
    const method = options.method ?? 'GET'
    const authMode = options.auth ?? 'optional'
    const token = authMode === 'none' ? null : this.opts.getToken()
    if (authMode === 'required' && !token) {
      throw new ApiError('unauthorized', 'Требуется вход в аккаунт')
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'App-Language': 'ru',
      'User-Agent': this.opts.userAgent
    }
    if (token) headers['Auth-Token'] = token
    let body: string | undefined
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(options.body)
    }

    const url = this.buildUrl(path, options.query)
    const idempotent = method !== 'POST'
    const retries = options.retries ?? 2

    for (let attempt = 0; ; attempt++) {
      let res: Response
      try {
        res = await this.opts.fetch(url, { method, headers, body, redirect: 'follow' })
      } catch (err) {
        if (idempotent && attempt < retries) {
          await this.sleep(this.backoff(attempt))
          continue
        }
        throw new ApiError('network', `Сеть недоступна: ${(err as Error).message ?? err}`)
      }

      if (res.ok) {
        if (res.status === 204) return undefined as T
        const text = await res.text()
        if (!text) return undefined as T
        try {
          return JSON.parse(text) as T
        } catch {
          throw new ApiError('bad_response', 'Сервер вернул не JSON', res.status)
        }
      }

      if (RETRYABLE_STATUS.has(res.status) && attempt < retries && (idempotent || res.status === 429)) {
        await this.sleep(this.retryDelay(res, attempt))
        continue
      }

      const text = await res.text().catch(() => '')
      if (res.status === 401 && token) this.opts.onUnauthorized?.()
      throw ApiError.fromStatus(res.status, text)
    }
  }

  private backoff(attempt: number): number {
    return Math.round(400 * 2 ** attempt + this.random() * 250)
  }

  private retryDelay(res: Response, attempt: number): number {
    const header = res.headers.get('retry-after')
    if (header) {
      const seconds = Number(header)
      if (Number.isFinite(seconds)) return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS)
      const date = Date.parse(header)
      if (!Number.isNaN(date)) return Math.min(Math.max(0, date - Date.now()), MAX_RETRY_AFTER_MS)
    }
    return this.backoff(attempt)
  }
}
