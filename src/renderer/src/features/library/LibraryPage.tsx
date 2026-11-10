import { useMemo, useState, type CSSProperties } from 'react'
import { BookGrid, type GridItem } from '@renderer/components/BookGrid'
import { Icon } from '@renderer/components/Icon'
import { LoadMore, Page, Tabs } from '@renderer/components/Page'
import { EmptyState, ErrorState, Spinner } from '@renderer/components/States'
import { useAudioLibrary, useLibrary } from '@renderer/lib/queries'
import { useApp, useIsAuthorized } from '@renderer/state/app'
import { usePlayer } from '@renderer/features/player/store'
import { formatClock } from '@renderer/features/player/progress'

type Kind = 'books' | 'audio'
type Filter = 'active' | 'finished' | 'all'

function ContinueListening() {
  const book = usePlayer((s) => s.book)
  const track = usePlayer((s) => s.playlist?.tracks[s.index])
  const position = usePlayer((s) => s.position)
  const playing = usePlayer((s) => s.playing)
  const toggle = usePlayer((s) => s.toggle)
  if (!book) return null
  return (
    <section
      className="continue"
      style={{ '--accent-bg': book.color ?? 'var(--surface-2)' } as CSSProperties}
    >
      {book.cover && <img className="continue__cover" src={book.cover} alt="" />}
      <div className="continue__body">
        <div className="continue__label">{playing ? 'Сейчас играет' : 'Продолжить слушать'}</div>
        <div className="continue__title">{book.title}</div>
        <div className="muted">
          {book.authors}
          {track ? ` · Глава ${track.number}, ${formatClock(position)}` : ''}
        </div>
      </div>
      <button className="play-btn" onClick={toggle} aria-label={playing ? 'Пауза' : 'Продолжить'}>
        <Icon name={playing ? 'pause' : 'play'} size={22} />
      </button>
    </section>
  )
}

export function LibraryPage() {
  const authorized = useIsAuthorized()
  const login = useApp((s) => s.login)
  const [kind, setKind] = useState<Kind>('books')
  const [filter, setFilter] = useState<Filter>('active')
  const books = useLibrary()
  const audio = useAudioLibrary()
  const query = kind === 'books' ? books : audio

  const items: GridItem[] = useMemo(() => {
    const list =
      kind === 'books'
        ? (books.data?.pages.flatMap((p) => p.items) ?? []).map((i) => ({
            resource: i.resource,
            progress: i.card.progress,
            finished: i.card.state === 'finished',
            updatedAt: i.card.updatedAt ?? 0
          }))
        : (audio.data?.pages.flatMap((p) => p.items) ?? []).map((i) => {
            const d = i.resource.durationSec
            return {
              resource: i.resource,
              progress: d ? (i.card.progressSec / d) * 100 : undefined,
              finished: i.card.state === 'finished',
              updatedAt: i.card.updatedAt ?? 0
            }
          })
    return list
      .filter((i) => (filter === 'all' ? true : filter === 'finished' ? i.finished : !i.finished))
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }, [kind, filter, books.data, audio.data])

  if (!authorized) {
    return (
      <Page title="Библиотека">
        <ContinueListening />
        <EmptyState icon="user" title="Войдите, чтобы увидеть свою библиотеку">
          <p className="muted center">
            Без входа доступны поиск, карточки книг и фрагменты аудиокниг. Вход выполняется на странице Яндекс
            ID, приложение не видит ваш пароль.
          </p>
          <button className="btn btn--primary" onClick={() => void login().catch(() => {})}>
            Войти через Яндекс
          </button>
        </EmptyState>
      </Page>
    )
  }

  return (
    <Page
      title="Библиотека"
      actions={
        <Tabs<Kind>
          value={kind}
          onChange={setKind}
          options={[
            { value: 'books', label: 'Книги' },
            { value: 'audio', label: 'Аудиокниги' }
          ]}
        />
      }
    >
      <ContinueListening />
      <Tabs<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'active', label: kind === 'books' ? 'Читаю' : 'Слушаю' },
          { value: 'finished', label: kind === 'books' ? 'Прочитано' : 'Прослушано' },
          { value: 'all', label: 'Все' }
        ]}
      />
      {query.isPending ? (
        <Spinner />
      ) : query.isError ? (
        <ErrorState
          error={query.error}
          onRetry={() => void query.refetch()}
          siteUrl="https://books.yandex.ru/my"
        />
      ) : items.length === 0 ? (
        <EmptyState icon={kind === 'books' ? 'book' : 'headphones'} title="Здесь пока пусто">
          <p className="muted">Добавляйте книги из поиска или витрины.</p>
        </EmptyState>
      ) : (
        <BookGrid items={items} testId="library-grid" />
      )}
      <LoadMore
        hasMore={!!query.hasNextPage}
        loading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
    </Page>
  )
}
