import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { SearchType } from '@shared/models'
import { BookGrid } from '@renderer/components/BookGrid'
import { Icon } from '@renderer/components/Icon'
import { LoadMore, Page, Tabs } from '@renderer/components/Page'
import { EmptyState, ErrorState, Spinner } from '@renderer/components/States'
import { names } from '@renderer/lib/format'
import { useSearch } from '@renderer/lib/queries'

let lastQuery = ''
let lastType: SearchType = 'TEXTBOOK'

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function SearchPage() {
  const [params] = useSearchParams()
  const [text, setText] = useState(lastQuery)
  const [type, setType] = useState<SearchType>(lastType)
  const query = useDebounced(text.trim(), 350)
  const input = useRef<HTMLInputElement>(null)
  const search = useSearch(query, type)

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [params])

  useEffect(() => {
    lastQuery = text
    lastType = type
  }, [text, type])

  const items = search.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <Page title="Поиск">
      <div className="search-box">
        <Icon name="search" size={18} />
        <input
          ref={input}
          type="search"
          placeholder="Название, автор или чтец"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Поисковый запрос"
          data-testid="search-input"
        />
      </div>
      <Tabs<SearchType>
        value={type}
        onChange={setType}
        options={[
          { value: 'TEXTBOOK', label: 'Книги' },
          { value: 'AUDIOBOOK', label: 'Аудиокниги' }
        ]}
      />
      {query.length < 2 ? (
        <EmptyState icon="search" title="Введите запрос">
          <p className="muted">Поиск работает и без входа в аккаунт.</p>
        </EmptyState>
      ) : search.isPending ? (
        <Spinner label="Ищем…" />
      ) : search.isError ? (
        <ErrorState
          error={search.error}
          onRetry={() => void search.refetch()}
          siteUrl={`https://books.yandex.ru/search/all?query=${encodeURIComponent(query)}`}
        />
      ) : items.length === 0 ? (
        <EmptyState icon="search" title="Ничего не найдено" />
      ) : (
        <BookGrid
          testId="search-results"
          items={items.map((resource) => ({
            resource,
            caption:
              resource.kind === 'audiobook' && resource.narrators.length
                ? `${names(resource.authors, 1)} · читает ${names(resource.narrators, 1)}`
                : undefined
          }))}
        />
      )}
      <LoadMore
        hasMore={!!search.hasNextPage}
        loading={search.isFetchingNextPage}
        onClick={() => void search.fetchNextPage()}
      />
    </Page>
  )
}
