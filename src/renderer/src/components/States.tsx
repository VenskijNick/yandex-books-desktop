import type { ReactNode } from 'react'
import { errorMessage, YbError } from '@renderer/lib/yb'
import { useApp } from '@renderer/state/app'
import { Icon } from './Icon'

export function Spinner({ label = 'Загрузка…' }: { label?: string }) {
  return (
    <div className="state" role="status">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  )
}

export function EmptyState({
  icon = 'book',
  title,
  children
}: {
  icon?: 'book' | 'search' | 'headphones' | 'user'
  title: string
  children?: ReactNode
}) {
  return (
    <div className="state">
      <Icon name={icon} size={40} className="state__icon" />
      <div className="state__title">{title}</div>
      {children}
    </div>
  )
}

export function ErrorState({
  error,
  onRetry,
  siteUrl
}: {
  error: unknown
  onRetry?: () => void
  siteUrl?: string
}) {
  const login = useApp((s) => s.login)
  const code = error instanceof YbError ? error.code : 'unknown'
  return (
    <div className="state state--error" role="alert">
      <div className="state__title">
        {code === 'unauthorized' ? 'Нужно войти в аккаунт' : 'Не удалось загрузить'}
      </div>
      <div className="state__text">{errorMessage(error)}</div>
      {code === 'bad_response' && (
        <div className="state__text muted">
          Похоже, внутреннее API Яндекс Книг изменилось. Этот раздел можно открыть на сайте.
        </div>
      )}
      <div className="row">
        {code === 'unauthorized' && (
          <button className="btn btn--primary" onClick={() => void login()}>
            Войти
          </button>
        )}
        {onRetry && (
          <button className="btn" onClick={onRetry}>
            Повторить
          </button>
        )}
        {siteUrl && <OpenOnSite url={siteUrl} />}
      </div>
    </div>
  )
}

export function OpenOnSite({ url, label = 'Открыть на сайте' }: { url: string; label?: string }) {
  return (
    <a
      className="btn"
      href={`#/site?url=${encodeURIComponent(url)}`}
      title="Открыть во встроенной вкладке «Витрина»"
    >
      <Icon name="globe" size={16} /> {label}
    </a>
  )
}
