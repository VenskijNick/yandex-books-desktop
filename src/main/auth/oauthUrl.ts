export const OAUTH_CLIENT_ID = '4483e97bab6e486a9822973109a14d05'
export const OAUTH_REDIRECT_SCHEME = `yx${OAUTH_CLIENT_ID}`

export interface OAuthToken {
  kind: 'token'
  accessToken: string
  expiresInSec?: number
}

export interface OAuthFailure {
  kind: 'error'
  error: string
  description?: string
}

export function buildAuthorizeUrl(state: string): string {
  const url = new URL('https://oauth.yandex.ru/authorize')
  url.searchParams.set('response_type', 'token')
  url.searchParams.set('client_id', OAUTH_CLIENT_ID)
  url.searchParams.set('state', state)
  return url.toString()
}

export function isRedirectTarget(raw: string): boolean {
  const lower = raw.toLowerCase()
  if (lower.startsWith(`${OAUTH_REDIRECT_SCHEME}:`)) return true
  try {
    const url = new URL(raw)
    if (url.hostname.startsWith(OAUTH_REDIRECT_SCHEME)) return true
    if (url.hostname === 'oauth.yandex.ru' && url.pathname.startsWith('/verification_code')) return true
    return /[#&?]access_token=/.test(raw)
  } catch {
    return false
  }
}

export function parseOAuthRedirect(raw: string, expectedState?: string): OAuthToken | OAuthFailure | null {
  if (!isRedirectTarget(raw)) return null
  const hashIndex = raw.indexOf('#')
  const queryIndex = raw.indexOf('?')
  const params = new URLSearchParams()
  if (queryIndex >= 0) {
    const end = hashIndex > queryIndex ? hashIndex : raw.length
    new URLSearchParams(raw.slice(queryIndex + 1, end)).forEach((v, k) => params.set(k, v))
  }
  if (hashIndex >= 0) new URLSearchParams(raw.slice(hashIndex + 1)).forEach((v, k) => params.set(k, v))

  const state = params.get('state')
  if (expectedState && state && state !== expectedState) {
    return {
      kind: 'error',
      error: 'state_mismatch',
      description: 'Ответ авторизации не совпадает с запросом'
    }
  }
  const error = params.get('error')
  if (error) return { kind: 'error', error, description: params.get('error_description') ?? undefined }

  const token = params.get('access_token')
  if (!token) return null
  const expires = Number(params.get('expires_in'))
  return {
    kind: 'token',
    accessToken: token,
    expiresInSec: Number.isFinite(expires) && expires > 0 ? expires : undefined
  }
}
