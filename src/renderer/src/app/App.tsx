import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Sidebar } from '@renderer/components/Sidebar'
import { Spinner } from '@renderer/components/States'
import { AudiobookPage } from '@renderer/features/audiobook/AudiobookPage'
import { AuthorPage } from '@renderer/features/author/AuthorPage'
import { BookPage } from '@renderer/features/book/BookPage'
import { LibraryPage } from '@renderer/features/library/LibraryPage'
import { NowPlayingPage } from '@renderer/features/player/NowPlayingPage'
import { PlayerBar } from '@renderer/features/player/PlayerBar'
import { initPlayerIntegration, usePlayer } from '@renderer/features/player/store'
import { SearchPage } from '@renderer/features/search/SearchPage'
import { SeriesPage } from '@renderer/features/series/SeriesPage'
import { SettingsPage } from '@renderer/features/settings/SettingsPage'
import { SitePage } from '@renderer/features/site/SitePage'
import { isMac, on } from '@renderer/lib/yb'
import { useApp } from '@renderer/state/app'

function useTheme(): void {
  const theme = useApp((s) => s.settings.theme)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

const isEditable = (el: EventTarget | null): boolean => {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return el.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

function useKeyboard(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target)) return
      const p = usePlayer.getState()
      const s = useApp.getState().settings
      if (!p.book) return
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        p.toggle()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (e.shiftKey) p.prev()
        else p.skip(-s.skipBackSec)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (e.shiftKey) p.next()
        else p.skip(s.skipForwardSec)
      } else if (e.key === ']') p.changeRate(1)
      else if (e.key === '[') p.changeRate(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

export function App() {
  const ready = useApp((s) => s.auth !== null)
  const status = useApp((s) => s.auth?.status)
  const startPage = useApp((s) => s.settings.startPage)
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()

  useTheme()
  useKeyboard()

  useEffect(() => {
    void useApp.getState().init()
    return initPlayerIntegration()
  }, [])

  useEffect(() => on('nav:go', (route) => void navigate(route)), [navigate])

  useEffect(() => {
    if (status) void qc.invalidateQueries()
  }, [status, qc])

  if (!ready) {
    return (
      <div className="boot">
        <Spinner label="Запуск…" />
      </div>
    )
  }

  return (
    <div className={`app${isMac ? ' app--mac' : ''}`} data-route={location.pathname.split('/')[1] || 'root'}>
      <Sidebar />
      <main className="content">
        <Routes>
          <Route path="/" element={<Navigate to={startPage === 'site' ? '/site' : '/library'} replace />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/site" element={<SitePage />} />
          <Route path="/now-playing" element={<NowPlayingPage />} />
          <Route path="/book/:uuid" element={<BookPage />} />
          <Route path="/audiobook/:uuid" element={<AudiobookPage />} />
          <Route path="/author/:uuid" element={<AuthorPage />} />
          <Route path="/series/:uuid" element={<SeriesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/library" replace />} />
        </Routes>
      </main>
      <PlayerBar />
    </div>
  )
}
