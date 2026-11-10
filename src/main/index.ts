import { app, BrowserWindow, net, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import {
  DEFAULT_SETTINGS,
  type EventChannel,
  type EventMap,
  type PlayerCommand,
  type Settings
} from '@shared/ipc'
import { BookmateApi, API_BASE_URL } from './api/bookmate'
import { HttpClient } from './api/http'
import { AuthService } from './auth/service'
import { TokenStore } from './auth/tokenStore'
import { attachNetLog } from './devNetLog'
import { registerIpc, type PlaybackData } from './ipc'
import { log } from './log'
import { MediaArbiter } from './media'
import { buildAppMenu } from './menu'
import { appUserAgent, setupAppSession, setupSiteSession } from './sessions'
import { JsonStore } from './store'
import { AppTray } from './tray'
import { createMainWindow } from './windows/mainWindow'
import type { SiteHooks } from './windows/policy'
import { openReader } from './windows/reader'
import type { WindowBounds } from './windows/state'
import { SiteView } from './windows/siteView'

if (process.env.YB_USER_DATA) app.setPath('userData', process.env.YB_USER_DATA)
app.setAppLogsPath(join(app.getPath('userData'), 'logs'))

interface WindowStateData {
  main?: WindowBounds
  reader?: WindowBounds
}

let mainWindow: BrowserWindow | null = null
let siteView: SiteView | null = null
let tray: AppTray | null = null
let quitting = false

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => showMain())
  void app.whenReady().then(bootstrap)
}

function send<C extends EventChannel>(channel: C, payload: EventMap[C]): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload)
}

function showMain(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

let createWindow: () => void = () => {}

function bootstrap(): void {
  const userData = app.getPath('userData')
  const settings = new JsonStore<Settings>(join(userData, 'settings.json'), DEFAULT_SETTINGS)
  const playback = new JsonStore<PlaybackData>(join(userData, 'playback.json'), { positions: {} }, 1000)
  const windowState = new JsonStore<WindowStateData>(join(userData, 'window-state.json'), {})

  setupAppSession()
  const siteSession = setupSiteSession()
  if (process.env.YB_NETLOG === '1') {
    const file = join(userData, 'netlog.jsonl')
    attachNetLog(siteSession, file)
    log.info('network discovery log enabled:', file)
  }

  const userAgent = appUserAgent()
  const auth: AuthService = new AuthService({
    store: new TokenStore(join(userData, 'auth.bin')),
    siteSession: () => siteSession,
    fetchProfile: () => api.profile()
  })
  const http = new HttpClient({
    baseUrl: API_BASE_URL,
    fetch: (input, init) => net.fetch(input, init),
    getToken: () => auth.getToken(),
    userAgent,
    onUnauthorized: () => auth.handleUnauthorized()
  })
  const api: BookmateApi = new BookmateApi(http, (input, init) => net.fetch(input, init), userAgent)

  const media = new MediaArbiter({
    handoff: (uuid) => {
      log.info('site audiobook playback handed off to the native player', uuid)
      showMain()
      send('player:handoff', uuid)
    },
    siteMedia: (info) => send('site:media', info)
  })
  const siteHooks: SiteHooks = {
    track: (wc) => media.track(wc),
    handoff: (uuid) => media.handoffFromSite(uuid)
  }

  const rebuildMenu = (): void =>
    buildAppMenu({
      go: (route) => {
        showMain()
        send('nav:go', route)
      },
      player: (cmd) => send('player:command', cmd),
      login: () => void login(),
      logout: () => void auth.logout(),
      reloadSite: () => siteView?.command('reload'),
      isAuthorized: () => auth.state().status === 'authorized'
    })

  const login = async (): Promise<void> => {
    showMain()
    await auth.login(mainWindow)
  }

  auth.on('changed', (state) => {
    send('auth:changed', state)
    rebuildMenu()
  })

  const trustedUrl = (url: string): boolean => {
    const dev = process.env.ELECTRON_RENDERER_URL
    if (dev && !app.isPackaged && url.startsWith(dev)) return true
    return url.startsWith('file://') && url.includes('/renderer/index.html')
  }
  const isTrustedSender = (event: IpcMainInvokeEvent): boolean =>
    !!mainWindow && event.sender === mainWindow.webContents && trustedUrl(event.senderFrame?.url ?? '')

  registerIpc({
    api,
    auth,
    settings,
    playback,
    site: () => siteView,
    tray: () => tray,
    media,
    openReader: (kind, uuid) =>
      openReader(
        kind,
        uuid,
        siteSession,
        windowState.get().reader,
        (b) => windowState.update({ reader: b }),
        siteHooks
      ),
    login,
    broadcastSettings: (s) => send('settings:changed', s),
    isTrustedSender
  })

  createWindow = () => {
    mainWindow = createMainWindow(windowState.get().main, (b) => windowState.update({ main: b }))
    siteView = new SiteView(mainWindow, siteSession, (state) => send('site:state', state), siteHooks)
    mainWindow.on('close', (event) => {
      if (quitting) return
      const hide = process.platform === 'darwin' || (settings.get().closeToTray && tray !== null)
      if (hide) {
        event.preventDefault()
        mainWindow?.hide()
      }
    })
    mainWindow.on('closed', () => {
      mainWindow = null
      siteView = null
    })
  }

  void auth.init()
  rebuildMenu()
  createWindow()

  try {
    tray = new AppTray({
      show: showMain,
      command: (cmd: PlayerCommand) => send('player:command', cmd),
      quit: () => app.quit()
    })
    tray.create()
  } catch (err) {
    log.warn('tray unavailable', err)
    tray = null
  }

  app.on('activate', () => showMain())
  app.on('before-quit', () => {
    quitting = true
    settings.flush()
    playback.flush()
    windowState.flush()
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  log.info('started', {
    version: app.getVersion(),
    electron: process.versions.electron,
    platform: process.platform
  })
}
