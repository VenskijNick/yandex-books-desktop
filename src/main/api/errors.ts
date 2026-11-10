import type { ErrorCode, SerializedError } from '@shared/ipc'

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'ApiError'
  }

  static fromStatus(status: number, body?: string): ApiError {
    const detail = extractMessage(body)
    switch (status) {
      case 401:
        return new ApiError('unauthorized', detail ?? 'Требуется вход в аккаунт', status)
      case 403:
        return new ApiError('forbidden', detail ?? 'Нет доступа к этому материалу', status)
      case 404:
        return new ApiError('not_found', detail ?? 'Не найдено', status)
      case 410:
        return new ApiError('gone', detail ?? 'Метод API больше не поддерживается', status)
      case 409:
      case 422:
        return new ApiError('conflict', detail ?? 'Конфликт данных', status)
      case 429:
        return new ApiError('rate_limited', 'Слишком много запросов, попробуйте позже', status)
      default:
        return new ApiError('http', detail ?? `Ошибка сервера (${status})`, status)
    }
  }
}

function extractMessage(body?: string): string | undefined {
  if (!body) return undefined
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>
    const candidates = [parsed.error, parsed.message, parsed.errors]
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) return c.slice(0, 300)
      if (Array.isArray(c) && typeof c[0] === 'string') return c[0].slice(0, 300)
      if (c && typeof c === 'object' && typeof (c as { message?: unknown }).message === 'string') {
        return (c as { message: string }).message.slice(0, 300)
      }
    }
  } catch {}
  return undefined
}

export function serializeError(err: unknown): SerializedError {
  if (err instanceof ApiError) return { code: err.code, message: err.message, status: err.status }
  if (err instanceof Error) {
    if (err.name === 'AbortError') return { code: 'cancelled', message: 'Запрос отменён' }
    return { code: 'unknown', message: err.message }
  }
  return { code: 'unknown', message: String(err) }
}
