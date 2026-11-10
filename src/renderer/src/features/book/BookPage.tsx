import { Link, useParams } from 'react-router'
import { Cover } from '@renderer/components/Cover'
import { Icon } from '@renderer/components/Icon'
import { Page } from '@renderer/components/Page'
import { People } from '@renderer/components/People'
import { ErrorState, OpenOnSite, Spinner } from '@renderer/components/States'
import { kindLabel } from '@renderer/lib/format'
import { useBook, useLibraryActions } from '@renderer/lib/queries'
import { call, errorMessage } from '@renderer/lib/yb'
import { useIsAuthorized } from '@renderer/state/app'

export function BookPage() {
  const { uuid = '' } = useParams()
  const book = useBook(uuid)
  const authorized = useIsAuthorized()
  const { add, remove, finish } = useLibraryActions(book.data?.kind ?? 'book', uuid)

  if (book.isPending) return <Spinner />
  if (book.isError)
    return (
      <Page>
        <ErrorState
          error={book.error}
          onRetry={() => void book.refetch()}
          siteUrl={`https://books.yandex.ru/books/${uuid}`}
        />
      </Page>
    )

  const b = book.data
  const card = b.libraryCard
  const mutationError = add.error ?? remove.error ?? finish.error
  const facts = [
    b.publisher,
    b.publicationYear,
    b.pages ? `${b.pages} стр.` : undefined,
    b.language?.toUpperCase()
  ].filter(Boolean)

  return (
    <Page>
      <section className="hero">
        <Cover cover={b.cover} kind={b.kind} title={b.title} size="large" />
        <div className="hero__body">
          <div className="hero__kind">{kindLabel(b.kind)}</div>
          <h1 className="hero__title">{b.title}</h1>
          <div className="hero__people">
            <People people={b.authors} />
          </div>
          {b.series.map((s) => (
            <div key={s.uuid} className="muted">
              Серия: <Link to={`/series/${s.uuid}`}>{s.title}</Link>
              {s.positionLabel ? ` · книга ${s.positionLabel}` : ''}
            </div>
          ))}
          {facts.length > 0 && <div className="muted">{facts.join(' · ')}</div>}
          {card && (
            <div className="hero__progress">
              <div className="progress">
                <div className="progress__bar" style={{ width: `${card.progress}%` }} />
              </div>
              <span className="muted">
                {card.state === 'finished' ? 'Прочитано' : `Прочитано ${Math.round(card.progress)}%`}
              </span>
            </div>
          )}
          <div className="row hero__actions">
            <button
              className="btn btn--primary"
              onClick={() => void call('reader:open', b.kind, b.uuid)}
              data-testid="read"
            >
              <Icon name="book" size={16} /> {card && card.progress > 0 ? 'Продолжить чтение' : 'Читать'}
            </button>
            {authorized &&
              (card ? (
                <>
                  {card.state !== 'finished' && (
                    <button
                      className="btn"
                      disabled={finish.isPending}
                      onClick={() => finish.mutate(card.uuid)}
                    >
                      <Icon name="check" size={16} /> Прочитано
                    </button>
                  )}
                  <button
                    className="btn btn--ghost"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(card.uuid)}
                  >
                    <Icon name="trash" size={16} /> Убрать из библиотеки
                  </button>
                </>
              ) : (
                <button className="btn" disabled={add.isPending} onClick={() => add.mutate()}>
                  <Icon name="plus" size={16} /> В библиотеку
                </button>
              ))}
            {b.linkedAudiobookUuids[0] && (
              <Link className="btn" to={`/audiobook/${b.linkedAudiobookUuids[0]}`}>
                <Icon name="headphones" size={16} /> Аудиоверсия
              </Link>
            )}
            <OpenOnSite url={b.shareUrl} />
          </div>
          {!b.canBeRead && (
            <div className="note">
              Книга недоступна для чтения по текущей подписке — подробности на сайте.
            </div>
          )}
          {mutationError && <div className="note note--error">{errorMessage(mutationError)}</div>}
          <div className="note muted">
            Текст открывается в официальной читалке Яндекс Книг — прогресс синхронизируется с телефоном.
          </div>
        </div>
      </section>
      {b.annotation && (
        <section className="section">
          <h2>О книге</h2>
          <p className="annotation">{b.annotation}</p>
        </section>
      )}
    </Page>
  )
}
