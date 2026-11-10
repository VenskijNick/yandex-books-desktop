import { useParams } from 'react-router'
import { BookGrid } from '@renderer/components/BookGrid'
import { LoadMore, Page } from '@renderer/components/Page'
import { EmptyState, ErrorState, OpenOnSite, Spinner } from '@renderer/components/States'
import { plural } from '@renderer/lib/format'
import { useAuthor, useAuthorBooks } from '@renderer/lib/queries'

export function AuthorPage() {
  const { uuid = '' } = useParams()
  const author = useAuthor(uuid)
  const books = useAuthorBooks(uuid)
  const items = books.data?.pages.flatMap((p) => p.items) ?? []

  if (author.isPending) return <Spinner />
  if (author.isError)
    return (
      <Page>
        <ErrorState
          error={author.error}
          onRetry={() => void author.refetch()}
          siteUrl={`https://books.yandex.ru/authors/${uuid}`}
        />
      </Page>
    )

  const a = author.data
  return (
    <Page>
      <section className="person">
        {a.image ? <img className="person__photo" src={a.image} alt="" /> : <div className="person__photo" />}
        <div>
          <h1 className="hero__title">{a.name}</h1>
          {a.worksCount !== undefined && (
            <div className="muted">
              {a.worksCount} {plural(a.worksCount, 'произведение', 'произведения', 'произведений')}
            </div>
          )}
          <div className="row hero__actions">
            <OpenOnSite url={`https://books.yandex.ru/authors/${a.uuid}`} />
          </div>
        </div>
      </section>
      <h2>Книги</h2>
      {books.isPending ? (
        <Spinner />
      ) : books.isError ? (
        <ErrorState error={books.error} onRetry={() => void books.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="Книг не найдено" />
      ) : (
        <BookGrid items={items.map((resource) => ({ resource }))} />
      )}
      <LoadMore
        hasMore={!!books.hasNextPage}
        loading={books.isFetchingNextPage}
        onClick={() => void books.fetchNextPage()}
      />
      <p className="muted small">Аудиокниги автора можно найти через поиск или на сайте.</p>
    </Page>
  )
}
