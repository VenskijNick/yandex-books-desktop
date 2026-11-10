import type { Playlist } from '@shared/models'
import { Icon } from '@renderer/components/Icon'
import { usePlayer } from '@renderer/features/player/store'
import { formatClock, isPlayable } from '@renderer/features/player/progress'

export function ChapterList({ audiobookUuid, playlist }: { audiobookUuid: string; playlist: Playlist }) {
  const currentUuid = usePlayer((s) => s.book?.uuid)
  const index = usePlayer((s) => s.index)
  const playing = usePlayer((s) => s.playing)
  const open = usePlayer((s) => s.open)
  const playTrack = usePlayer((s) => s.playTrack)
  const isCurrentBook = currentUuid === audiobookUuid

  return (
    <ol className="chapters" data-testid="chapters">
      {playlist.tracks.map((t, i) => {
        const playable = isPlayable(t)
        const current = isCurrentBook && i === index
        return (
          <li key={t.uuid}>
            <button
              className={`chapter${current ? ' chapter--current' : ''}`}
              disabled={!playable}
              onClick={() =>
                isCurrentBook ? playTrack(i) : void open(audiobookUuid, { autoplay: true, index: i })
              }
            >
              <span className="chapter__num">
                {current && playing ? <Icon name="volume" size={14} /> : t.number}
              </span>
              <span className="chapter__title">Глава {t.number}</span>
              {t.availability === 'partial-available' && <span className="tag">фрагмент</span>}
              {t.availability === 'unavailable' && <span className="tag tag--muted">по подписке</span>}
              <span className="chapter__time">{formatClock(t.durationSec)}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
