import { WebContentsView, type BrowserWindow, type Session } from 'electron'
import type { Rect, SiteCommand, SiteState } from '@shared/ipc'
import { isInternalUrl, openExternalSafe, SITE_HOME } from '../navigation'
import { audiobookPlayerFromUrl } from '../media'
import { applySitePolicy, type SiteHooks } from './policy'

export class SiteView {
  private view: WebContentsView | null = null

  constructor(
    private readonly win: BrowserWindow,
    private readonly ses: Session,
    private readonly onState: (state: SiteState) => void,
    private readonly hooks: SiteHooks
  ) {}

  show(bounds: Rect): void {
    const view = this.ensure()
    view.setBounds(roundRect(bounds))
    view.setVisible(true)
  }

  hide(): void {
    this.view?.setVisible(false)
  }

  navigate(url: string): void {
    const audiobook = audiobookPlayerFromUrl(url)
    if (audiobook) {
      this.hooks.handoff(audiobook)
      return
    }
    if (!isInternalUrl(url)) {
      openExternalSafe(url)
      return
    }
    void this.ensure().webContents.loadURL(url)
  }

  command(cmd: SiteCommand): void {
    const wc = this.ensure().webContents
    switch (cmd) {
      case 'back':
        if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
        break
      case 'forward':
        if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
        break
      case 'reload':
        wc.reload()
        break
      case 'home':
        void wc.loadURL(SITE_HOME)
        break
      case 'openExternal':
        openExternalSafe(wc.getURL() || SITE_HOME)
        break
    }
  }

  state(): SiteState {
    const wc = this.view?.webContents
    if (!wc)
      return { url: SITE_HOME, title: 'Яндекс Книги', canGoBack: false, canGoForward: false, loading: false }
    return {
      url: wc.getURL() || SITE_HOME,
      title: wc.getTitle() || 'Яндекс Книги',
      canGoBack: wc.navigationHistory.canGoBack(),
      canGoForward: wc.navigationHistory.canGoForward(),
      loading: wc.isLoading()
    }
  }

  private ensure(): WebContentsView {
    if (this.view) return this.view
    const view = new WebContentsView({
      webPreferences: {
        session: this.ses,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        autoplayPolicy: 'no-user-gesture-required'
      }
    })
    view.setBackgroundColor('#ffffff')
    view.setVisible(false)
    this.win.contentView.addChildView(view)

    const wc = view.webContents
    applySitePolicy(wc, (url) => void wc.loadURL(url), this.hooks)
    const emit = (): void => this.onState(this.state())
    wc.on('did-navigate', emit)
    wc.on('did-navigate-in-page', emit)
    wc.on('page-title-updated', emit)
    wc.on('did-start-loading', emit)
    wc.on('did-stop-loading', emit)

    this.view = view
    void wc.loadURL(SITE_HOME)
    return view
  }
}

function roundRect(r: Rect): Rect {
  return {
    x: Math.max(0, Math.round(r.x)),
    y: Math.max(0, Math.round(r.y)),
    width: Math.max(0, Math.round(r.width)),
    height: Math.max(0, Math.round(r.height))
  }
}
