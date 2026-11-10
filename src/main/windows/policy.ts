import type { WebContents } from 'electron'
import { audiobookPlayerFromUrl } from '../media'
import { isInternalUrl, openExternalSafe, parseUrl, SITE_HOME } from '../navigation'

const POPUP_HOSTS = /(^|\.)(passport|oauth|pay|trust|plus|id|sso)\.yandex\.(ru|net|com)$/i

export interface SiteHooks {
  track: (wc: WebContents) => void
  handoff: (audiobookUuid: string) => void
}

export function applySitePolicy(
  wc: WebContents,
  openInternal: (url: string) => void,
  hooks: SiteHooks
): void {
  hooks.track(wc)

  wc.on('will-navigate', (event, url) => {
    const audiobook = audiobookPlayerFromUrl(url)
    if (audiobook) {
      event.preventDefault()
      hooks.handoff(audiobook)
      return
    }
    if (!isInternalUrl(url)) {
      event.preventDefault()
      openExternalSafe(url)
    }
  })

  wc.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (!isMainFrame) return
    const audiobook = audiobookPlayerFromUrl(url)
    if (!audiobook) return
    if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
    else void wc.loadURL(SITE_HOME)
    hooks.handoff(audiobook)
  })

  wc.on('will-redirect', (event, url) => {
    const parsed = parseUrl(url)
    if (parsed && parsed.protocol !== 'https:' && parsed.protocol !== 'http:') event.preventDefault()
  })

  wc.setWindowOpenHandler(({ url }) => {
    const audiobook = audiobookPlayerFromUrl(url)
    if (audiobook) {
      hooks.handoff(audiobook)
      return { action: 'deny' }
    }
    if (!isInternalUrl(url)) {
      openExternalSafe(url)
      return { action: 'deny' }
    }
    const host = parseUrl(url)?.hostname ?? ''
    if (POPUP_HOSTS.test(host)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 560,
          height: 760,
          autoHideMenuBar: true,
          webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
        }
      }
    }
    openInternal(url)
    return { action: 'deny' }
  })

  wc.on('did-create-window', (child) => {
    applySitePolicy(child.webContents, (u) => void child.webContents.loadURL(u), hooks)
  })
}
