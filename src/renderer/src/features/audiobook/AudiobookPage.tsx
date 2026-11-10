import { Link, useParams } from 'react-router'
import { Cover } from '@renderer/components/Cover'
import { Icon } from '@renderer/components/Icon'
import { Page } from '@renderer/components/Page'
import { People } from '@renderer/components/People'
import { ErrorState, OpenOnSite, Spinner } from '@renderer/components/States'
import { useAudiobook, useLibraryActions, usePlaylist } from '@renderer/lib/queries'
import { errorMessage } from '@renderer/lib/yb'
import { useApp, useIsAuthorized } from '@renderer/state/app'
import { usePlayer } from '@renderer/features/player/store'
import { formatDurationHuman } from '@renderer/features/player/progress'
import { ChapterList } from './ChapterList'

export function AudiobookPage() {
  const { uuid = '' } = useParams()
  const audiobook = useAudiobook(uuid)
  const playlist = usePlaylist(uuid)
  const authorized = useIsAuthorized()
  const login = useApp((s) => s.login)
  const { add, remove, finish } = useLibraryActions('audiobook', uuid)
  const isCurrent = usePlayer((s) => s.book?.uuid === uuid)
  const playing = usePlayer((s) => s.playing && s.book?.uuid === uuid)
  const loading = usePlayer((s) => s.loadingBook)
  const open = usePlayer((s) => s.open)
  const toggle = usePlayer((s) => s.toggle)

  if (audiobook.isPending) return <Spinner />
  if (audiobook.isError)
    return (
      <Page>
        <ErrorState
          error={audiobook.error}
          onRetry={() => void audiobook.refetch()}
          siteUrl={`https://books.yandex.ru/audiobooks/${uuid}`}
        />
      </Page>
    )

  const a = audiobook.data
  const card = a.audioCard
  const pl = playlist.data
  const preview = pl && !pl.fullAccess
  const progress = card && a.durationSec ? Math.min(100, (card.progressSec / a.durationSec) * 100) : 0
  const mutationError = add.error ?? remove.error ?? finish.error

  return (
    <Page>
      <section className="hero">
        <Cover cover={a.cover} kind="audiobook" title={a.title} size="large" />
        <div className="hero__body">
          <div className="hero__kind">Аудиокнига · {formatDurationHuman(a.durationSec)}</div>
          <h1 className="hero__title">{a.title}</h1>
          <div className="hero__people">
            <People people={a.authors} />
          </div>
          {a.narrators.length > 0 && (
            <div className="muted">
              Читает: <People people={a.narrators} />
            </div>
          )}
          {a.series.map((s) => (
            <div key={s.uuid} className="muted">
              Серия: <Link to={`/series/${s.uuid}`}>{s.title}</Link>
              {s.positionLabel ? ` · часть ${s.positionLabel}` : ''}
            </div>
          ))}
          {a.publisher && <div className="muted">{a.publisher}</div>}
          {card && progress > 0 && (
            <div className="hero__progress">
              <div className="progress">
                <div className="progress__bar" style={{ width: `${progress}%` }} />
              </div>
              <span className="muted">
                {card.state === 'finished' ? 'Прослушано' : `Прослушано ${Math.round(progress)}%`}
              </span>
            </div>
          )}
          <div className="row hero__actions">
            <button
              className="btn btn--primary"
              disabled={loading || (pl ? !pl.tracks.some((t) => t.url) : false)}
              onClick={() => (isCurrent ? toggle() : void open(uuid, { autoplay: true }))}
              data-testid="listen"
            >
              <Icon name={playing ? 'pause' : 'play'} size={16} />
              {playing
                ? 'Пауза'
                : isCurrent || progress > 0
                  ? 'Продолжить'
                  : preview
                    ? 'Слушать фрагмент'
                    : 'Слушать'}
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
                      <Icon name="check" size={16} /> Прослушано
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
            {a.linkedBookUuids[0] && (
              <Link className="btn" to={`/book/${a.linkedBookUuids[0]}`}>
                <Icon name="book" size={16} /> Текстовая версия
              </Link>
            )}
            <OpenOnSite url={a.shareUrl} />
          </div>
          {preview && (
            <div className="note">
              {authorized
                ? 'Полная версия недоступна по текущей подписке — доступен фрагмент.'
                : 'Без входа доступен только фрагмент.'}
              {!authorized && (
                <button className="link-btn" onClick={() => void login().catch(() => {})}>
                  Войти
                </button>
              )}
            </div>
          )}
          {mutationError && <div className="note note--error">{errorMessage(mutationError)}</div>}
        </div>
      </section>
      <div className="columns">
        {a.annotation && (
          <section className="section">
            <h2>Об аудиокниге</h2>
            <p className="annotation">{a.annotation}</p>
          </section>
        )}
        <section className="section">
          <h2>Главы</h2>
          {playlist.isPending ? (
            <Spinner label="Загружаем главы…" />
          ) : playlist.isError ? (
            <ErrorState error={playlist.error} onRetry={() => void playlist.refetch()} />
          ) : (
            <ChapterList audiobookUuid={uuid} playlist={playlist.data} />
          )}
        </section>
      </div>
    </Page>
  )
}
