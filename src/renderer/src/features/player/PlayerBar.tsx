import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useApp } from '@renderer/state/app'
import { call } from '@renderer/lib/yb'
import { Icon } from '@renderer/components/Icon'
import { Popover } from '@renderer/components/Popover'
import { SkipIcon } from '@renderer/components/SkipIcon'
import { formatClock, playableLimit } from './progress'
import { describeSleep, SLEEP_OFF, SLEEP_PRESETS, sleepShortLabel, startSleep } from './sleepTimer'
import { RATES, usePlayer } from './store'

export function rateLabel(r: number): string {
  return `${r.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}×`
}

export function SpeedMenu() {
  const rate = usePlayer((s) => s.rate)
  const setRate = usePlayer((s) => s.setRate)
  return (
    <Popover
      label="Скорость"
      trigger={({ toggle, open }) => (
        <button
          className={`chip${open ? ' chip--active' : ''}`}
          onClick={toggle}
          title="Скорость воспроизведения"
          data-testid="speed"
        >
          {rateLabel(rate)}
        </button>
      )}
    >
      {(close) => (
        <div className="menu">
          {RATES.map((r) => (
            <button
              key={r}
              className={`menu__item${Math.abs(r - rate) < 0.001 ? ' menu__item--active' : ''}`}
              onClick={() => {
                setRate(r)
                close()
              }}
            >
              {rateLabel(r)}
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}

export function SleepMenu() {
  const sleep = usePlayer((s) => s.sleep)
  const setSleep = usePlayer((s) => s.setSleep)
  const active = sleep.kind !== 'off'
  return (
    <Popover
      label="Таймер сна"
      trigger={({ toggle, open }) =>
        active ? (
          <button
            className="chip chip--icon chip--active"
            onClick={toggle}
            title={describeSleep(sleep, Date.now())}
            aria-label={describeSleep(sleep, Date.now())}
            data-testid="sleep"
          >
            <Icon name="moon" size={14} />
            <span>{sleepShortLabel(sleep, Date.now())}</span>
          </button>
        ) : (
          <button
            className={`icon-btn${open ? ' icon-btn--active' : ''}`}
            onClick={toggle}
            title="Таймер сна"
            aria-label="Таймер сна"
            data-testid="sleep"
          >
            <Icon name="moon" size={18} />
          </button>
        )
      }
    >
      {(close) => (
        <div className="menu">
          <div className="menu__title">Таймер сна</div>
          {SLEEP_PRESETS.map((m) => (
            <button
              key={m}
              className="menu__item"
              onClick={() => {
                setSleep(startSleep(m, Date.now()))
                close()
              }}
            >
              {m} мин
            </button>
          ))}
          <button
            className={`menu__item${sleep.kind === 'chapter' ? ' menu__item--active' : ''}`}
            onClick={() => {
              setSleep({ kind: 'chapter' })
              close()
            }}
          >
            До конца главы
          </button>
          {active && (
            <button
              className="menu__item menu__item--danger"
              onClick={() => {
                setSleep(SLEEP_OFF)
                close()
              }}
            >
              Выключить
            </button>
          )}
        </div>
      )}
    </Popover>
  )
}

export function Transport({ large = false }: { large?: boolean }) {
  const playing = usePlayer((s) => s.playing)
  const buffering = usePlayer((s) => s.buffering)
  const { toggle, skip, next, prev } = usePlayer.getState()
  const back = useApp((s) => s.settings.skipBackSec)
  const fwd = useApp((s) => s.settings.skipForwardSec)
  const skipSize = large ? 34 : 26
  const chapterSize = large ? 20 : 16
  return (
    <div className={`transport${large ? ' transport--large' : ''}`}>
      <button className="icon-btn" onClick={prev} aria-label="Предыдущая глава" title="Предыдущая глава">
        <Icon name="prev" size={chapterSize} />
      </button>
      <button
        className="icon-btn icon-btn--skip"
        onClick={() => skip(-back)}
        aria-label={`Назад на ${back} секунд`}
        title={`Назад на ${back} с`}
        data-testid="skip-back"
      >
        <SkipIcon direction="back" seconds={back} size={skipSize} />
      </button>
      <button
        className={`play-btn${buffering && playing ? ' play-btn--busy' : ''}`}
        onClick={toggle}
        aria-label={playing ? 'Пауза' : 'Воспроизвести'}
        data-testid="play-toggle"
      >
        <Icon name={playing ? 'pause' : 'play'} size={large ? 28 : 20} />
      </button>
      <button
        className="icon-btn icon-btn--skip"
        onClick={() => skip(fwd)}
        aria-label={`Вперёд на ${fwd} секунд`}
        title={`Вперёд на ${fwd} с`}
        data-testid="skip-forward"
      >
        <SkipIcon direction="forward" seconds={fwd} size={skipSize} />
      </button>
      <button className="icon-btn" onClick={next} aria-label="Следующая глава" title="Следующая глава">
        <Icon name="next" size={chapterSize} />
      </button>
    </div>
  )
}

export function Seekbar() {
  const position = usePlayer((s) => s.position)
  const track = usePlayer((s) => s.playlist?.tracks[s.index])
  const seek = usePlayer((s) => s.seek)
  const limit = track ? playableLimit(track) : 0
  const duration = track?.durationSec ?? 0
  return (
    <div className="seek">
      <span className="seek__time" data-testid="position">
        {formatClock(position)}
      </span>
      <input
        type="range"
        className="seek__range"
        min={0}
        max={Math.max(1, duration)}
        step={1}
        value={Math.min(position, duration)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Позиция в главе"
        style={
          {
            '--fill': `${duration ? (position / duration) * 100 : 0}%`,
            '--limit': `${duration ? (limit / duration) * 100 : 100}%`
          } as CSSProperties
        }
      />
      <span className="seek__time">-{formatClock(Math.max(0, duration - position))}</span>
    </div>
  )
}

function VolumeControl() {
  const volume = usePlayer((s) => s.volume)
  const setVolume = usePlayer((s) => s.setVolume)
  return (
    <div className="volume">
      <button className="icon-btn" onClick={() => setVolume(volume > 0 ? 0 : 1)} aria-label="Звук">
        <Icon name={volume > 0 ? 'volume' : 'mute'} size={18} />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.02}
        value={volume}
        onChange={(e) => setVolume(Number(e.target.value))}
        aria-label="Громкость"
        style={{ '--fill': `${volume * 100}%` } as CSSProperties}
      />
    </div>
  )
}

function SiteMediaStrip() {
  const siteMedia = usePlayer((s) => s.siteMedia)
  if (!siteMedia.playing) return null
  return (
    <div className="site-media" role="status" data-testid="site-media">
      <Icon name="globe" size={16} />
      <span className="site-media__text">На сайте играет{siteMedia.title ? `: ${siteMedia.title}` : ''}</span>
      <button className="btn btn--small" onClick={() => void call('site:pauseMedia')}>
        <Icon name="pause" size={12} /> Пауза
      </button>
      <Link className="btn btn--small btn--ghost" to="/site">
        Показать
      </Link>
    </div>
  )
}

export function PlayerBar() {
  const book = usePlayer((s) => s.book)
  const track = usePlayer((s) => s.playlist?.tracks[s.index])
  const total = usePlayer((s) => s.playlist?.tracks.length ?? 0)
  const notice = usePlayer((s) => s.notice ?? s.error)
  const loading = usePlayer((s) => s.loadingBook)
  const dismiss = usePlayer((s) => s.dismissNotice)

  if (!book) {
    if (loading) return <footer className="player player--empty">Загрузка аудиокниги…</footer>
    return (
      <footer className="player player--site-only">
        <div className="player__toasts">
          <SiteMediaStrip />
        </div>
      </footer>
    )
  }

  return (
    <footer className="player" data-testid="player-bar">
      <Link to="/now-playing" className="player__info" title="Открыть плеер">
        {book.cover ? (
          <img className="player__cover" src={book.cover} alt="" />
        ) : (
          <span className="player__cover" />
        )}
        <span className="player__text">
          <span className="player__title">{book.title}</span>
          <span className="player__sub">
            {track ? `Глава ${track.number} из ${total}` : ''}
            {track?.availability === 'partial-available' ? ' · фрагмент' : ''}
            {book.authors ? ` · ${book.authors}` : ''}
          </span>
        </span>
      </Link>
      <div className="player__center">
        <Transport />
        <Seekbar />
      </div>
      <div className="player__right">
        <SpeedMenu />
        <SleepMenu />
        <VolumeControl />
      </div>
      <div className="player__toasts">
        <SiteMediaStrip />
        {notice && (
          <div className="player__notice" role="status">
            <span>{notice}</span>
            <button className="icon-btn" onClick={dismiss} aria-label="Закрыть">
              <Icon name="close" size={14} />
            </button>
          </div>
        )}
      </div>
    </footer>
  )
}
