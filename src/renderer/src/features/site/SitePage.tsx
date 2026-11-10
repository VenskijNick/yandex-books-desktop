import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { SiteCommand, SiteState } from '@shared/ipc'
import { Icon } from '@renderer/components/Icon'
import { call, on } from '@renderer/lib/yb'
import { useApp } from '@renderer/state/app'

export function SitePage() {
  const host = useRef<HTMLDivElement>(null)
  const overlays = useApp((s) => s.overlays)
  const [state, setState] = useState<SiteState | null>(null)
  const [params, setParams] = useSearchParams()
  const target = params.get('url')

  useEffect(() => {
    void call('site:state').then(setState)
    return on('site:state', setState)
  }, [])

  useEffect(() => {
    if (!target) return
    void call('site:navigate', target)
    setParams({}, { replace: true })
  }, [target, setParams])

  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    if (overlays > 0) {
      void call('site:hide')
      return
    }
    const report = () => {
      const r = el.getBoundingClientRect()
      void call('site:show', { x: r.left, y: r.top, width: r.width, height: r.height })
    }
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    window.addEventListener('resize', report)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', report)
    }
  }, [overlays])

  useEffect(() => () => void call('site:hide'), [])

  const cmd = (c: SiteCommand) => () => void call('site:command', c)

  return (
    <div className="site">
      <div className="site__toolbar">
        <button className="icon-btn" disabled={!state?.canGoBack} onClick={cmd('back')} aria-label="Назад">
          <Icon name="left" size={18} />
        </button>
        <button
          className="icon-btn"
          disabled={!state?.canGoForward}
          onClick={cmd('forward')}
          aria-label="Вперёд"
        >
          <Icon name="right" size={18} />
        </button>
        <button className="icon-btn" onClick={cmd('reload')} aria-label="Обновить">
          <Icon name="refresh" size={18} className={state?.loading ? 'spin' : undefined} />
        </button>
        <button className="icon-btn" onClick={cmd('home')} aria-label="Главная">
          <Icon name="home" size={18} />
        </button>
        <div className="site__title" title={state?.url}>
          {state?.title ?? 'Яндекс Книги'}
        </div>
        <button
          className="icon-btn"
          onClick={cmd('openExternal')}
          aria-label="Открыть в браузере"
          title="Открыть в браузере"
        >
          <Icon name="external" size={18} />
        </button>
      </div>
      <div className="site__host" ref={host} data-testid="site-host" />
    </div>
  )
}
