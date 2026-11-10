import { NavLink } from 'react-router'
import { useApp } from '@renderer/state/app'
import { usePlayer } from '@renderer/features/player/store'
import { Icon, type IconName } from './Icon'

const NAV: Array<{ to: string; label: string; icon: IconName; hint: string }> = [
  { to: '/library', label: 'Библиотека', icon: 'library', hint: '⌘1' },
  { to: '/search', label: 'Поиск', icon: 'search', hint: '⌘2' },
  { to: '/site', label: 'Витрина', icon: 'globe', hint: '⌘3' },
  { to: '/now-playing', label: 'Сейчас играет', icon: 'headphones', hint: '⌘4' }
]

export function Sidebar() {
  const auth = useApp((s) => s.auth)
  const login = useApp((s) => s.login)
  const loginPending = useApp((s) => s.loginPending)
  const hasMedia = usePlayer((s) => !!s.book)

  return (
    <aside className="sidebar">
      <div className="sidebar__drag" />
      <div className="brand">
        <span className="brand__logo">
          <Icon name="book" size={18} />
        </span>
        <span>YaBooks</span>
      </div>
      <nav className="nav" aria-label="Разделы">
        {NAV.filter((n) => n.to !== '/now-playing' || hasMedia).map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            className={({ isActive }) => `nav__item${isActive ? ' nav__item--active' : ''}`}
          >
            <Icon name={n.icon} size={18} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar__spacer" />
      <NavLink
        to="/settings"
        className={({ isActive }) => `nav__item${isActive ? ' nav__item--active' : ''}`}
      >
        <Icon name="settings" size={18} />
        <span>Настройки</span>
      </NavLink>
      <div className="account" data-testid="account">
        {auth?.status === 'authorized' ? (
          <NavLink to="/settings" className="account__user" title="Аккаунт">
            {auth.profile?.avatar ? (
              <img className="avatar" src={auth.profile.avatar} alt="" />
            ) : (
              <span className="avatar avatar--empty">
                <Icon name="user" size={16} />
              </span>
            )}
            <span className="account__name">{auth.profile?.name ?? 'Аккаунт'}</span>
          </NavLink>
        ) : (
          <button
            className="btn btn--primary btn--block"
            disabled={loginPending}
            onClick={() => void login().catch(() => {})}
          >
            {loginPending ? 'Вход…' : 'Войти через Яндекс'}
          </button>
        )}
      </div>
    </aside>
  )
}
