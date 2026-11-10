import { Link } from 'react-router'
import { Page } from '@renderer/components/Page'
import { EmptyState, Spinner } from '@renderer/components/States'
import { ChapterList } from '@renderer/features/audiobook/ChapterList'
import { describeSleep } from './sleepTimer'
import { formatClock, globalPosition, totalDuration } from './progress'
import { Seekbar, SleepMenu, SpeedMenu, Transport } from './PlayerBar'
import { usePlayer } from './store'

export function NowPlayingPage() {
  const book = usePlayer((s) => s.book)
  const playlist = usePlayer((s) => s.playlist)
  const index = usePlayer((s) => s.index)
  const position = usePlayer((s) => s.position)
  const sleep = usePlayer((s) => s.sleep)
  const loading = usePlayer((s) => s.loadingBook)

  if (loading && !book) return <Spinner />
  if (!book || !playlist) return <EmptyState icon="headphones" title="Ничего не воспроизводится" />

  const track = playlist.tracks[index]
  const total = totalDuration(playlist.tracks)
  const g = globalPosition(playlist.tracks, index, position)

  return (
    <Page>
      <div className="now">
        <div className="now__art" style={{ backgroundColor: book.color }}>
          {book.cover && <img src={book.cover} alt="" />}
        </div>
        <div className="now__main">
          <Link to={`/audiobook/${book.uuid}`} className="now__title">
            {book.title}
          </Link>
          <div className="muted">{book.authors}</div>
          {book.narrators && <div className="muted small">Читает: {book.narrators}</div>}
          <div className="now__chapter">
            {track ? `Глава ${track.number} из ${playlist.tracks.length}` : ''}
            <span className="muted small">
              {' '}
              · всего {formatClock(g)} из {formatClock(total)} ({total ? Math.floor((g / total) * 100) : 0}%)
            </span>
          </div>
          <Seekbar />
          <Transport large />
          <div className="row now__extras">
            <SpeedMenu />
            <SleepMenu />
            <span className="muted small">
              {sleep.kind !== 'off' ? describeSleep(sleep, Date.now()) : ''}
            </span>
          </div>
        </div>
      </div>
      <section className="section">
        <h2>Главы</h2>
        <ChapterList audiobookUuid={book.uuid} playlist={playlist} />
      </section>
    </Page>
  )
}
