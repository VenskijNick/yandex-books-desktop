import type { ReactNode } from 'react'

export function Page({
  title,
  actions,
  children,
  wide
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div className={`page${wide ? ' page--wide' : ''}`}>
      {(title || actions) && (
        <header className="page__header">
          {title && <h1 className="page__title">{title}</h1>}
          {actions && <div className="page__actions">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  )
}

export function Tabs<T extends string>({
  value,
  onChange,
  options
}: {
  value: T
  onChange: (v: T) => void
  options: Array<{ value: T; label: string }>
}) {
  return (
    <div className="tabs" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          className={`tab${o.value === value ? ' tab--active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function LoadMore({
  hasMore,
  loading,
  onClick
}: {
  hasMore: boolean
  loading: boolean
  onClick: () => void
}) {
  if (!hasMore) return null
  return (
    <div className="load-more">
      <button className="btn" disabled={loading} onClick={onClick}>
        {loading ? 'Загрузка…' : 'Показать ещё'}
      </button>
    </div>
  )
}
