import { BrowserWindow, type Session } from 'electron'
import { randomUUID } from 'node:crypto'
import { ApiError } from '../api/errors'
import { isInternalUrl, openExternalSafe } from '../navigation'
import { log } from '../log'
import { buildAuthorizeUrl, parseOAuthRedirect, type OAuthFailure, type OAuthToken } from './oauthUrl'

export function runOAuthFlow(parent: BrowserWindow | null, siteSession: Session): Promise<OAuthToken> {
  return new Promise((resolve, reject) => {
    const state = randomUUID()
    let settled = false

    const win = new BrowserWindow({
      parent: parent ?? undefined,
      modal: false,
      width: 520,
      height: 760,
      minWidth: 420,
      title: 'Вход через Яндекс ID',
      autoHideMenuBar: true,
      show: false,
      webPreferences: {
        session: siteSession,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })

    const finish = (result: OAuthToken | OAuthFailure): void => {
      if (settled) return
      settled = true
      setImmediate(() => !win.isDestroyed() && win.destroy())
      if (result.kind === 'token') resolve(result)
      else reject(new ApiError('unauthorized', result.description ?? `Вход не выполнен: ${result.error}`))
    }

    const check = (url: string | undefined, event?: { preventDefault: () => void }): void => {
      if (!url) return
      const result = parseOAuthRedirect(url, state)
      if (!result) return
      event?.preventDefault()
      finish(result)
    }

    const wc = win.webContents
    wc.on('will-redirect', (event, url) => check(url, event))
    wc.on('will-navigate', (event, url) => check(url, event))
    wc.on('did-navigate', (_e, url) => check(url))
    wc.on('did-navigate-in-page', (_e, url) => check(url))
    wc.on('did-fail-load', (_e, _code, _desc, url) => check(url))
    wc.setWindowOpenHandler(({ url }) => {
      if (isInternalUrl(url)) {
        void wc.loadURL(url)
      } else {
        openExternalSafe(url)
      }
      return { action: 'deny' }
    })

    win.once('ready-to-show', () => win.show())
    win.on('closed', () => {
      if (!settled) {
        settled = true
        reject(new ApiError('cancelled', 'Вход отменён'))
      }
    })

    win.loadURL(buildAuthorizeUrl(state)).catch((err: Error) => {
      if (!settled) log.warn('oauth window load', err.message)
    })
  })
}
