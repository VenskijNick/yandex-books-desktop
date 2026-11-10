import { app, BrowserWindow, nativeTheme } from 'electron'
import { join } from 'node:path'
import { openExternalSafe } from '../navigation'
import { sanitizeBounds, trackBounds, type WindowBounds } from './state'

export function iconPath(): string {
  return join(app.getAppPath(), 'resources', 'icon.png')
}

function isDevUrl(url: string): boolean {
  const dev = process.env.ELECTRON_RENDERER_URL
  return !!dev && url.startsWith(dev)
}

export function createMainWindow(
  saved: WindowBounds | undefined,
  save: (b: WindowBounds) => void
): BrowserWindow {
  const bounds = sanitizeBounds(saved, { width: 1280, height: 840 })
  const isMac = process.platform === 'darwin'

  const win = new BrowserWindow({
    ...bounds,
    minWidth: 920,
    minHeight: 600,
    show: false,
    title: 'YaBooks',
    icon: isMac ? undefined : iconPath(),
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 18, y: 18 } : undefined,
    autoHideMenuBar: !isMac,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#18171c' : '#f6f5f2',
    webPreferences: {
      preload: join(__dirname, '../preload/app.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  })

  if (bounds.maximized) win.maximize()
  trackBounds(win, save)
  win.once('ready-to-show', () => win.show())

  win.webContents.on('will-navigate', (event, url) => {
    if (!isDevUrl(url)) {
      event.preventDefault()
      openExternalSafe(url)
    }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url)
    return { action: 'deny' }
  })

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}
