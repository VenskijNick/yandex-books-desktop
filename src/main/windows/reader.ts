import { BrowserWindow, type Session } from 'electron'
import type { ResourceKind } from '@shared/models'
import { readerUrl } from '../navigation'
import { applySitePolicy, type SiteHooks } from './policy'
import { iconPath } from './mainWindow'
import { sanitizeBounds, trackBounds, type WindowBounds } from './state'

const readers = new Map<string, BrowserWindow>()

export function openReader(
  kind: ResourceKind,
  uuid: string,
  ses: Session,
  saved: WindowBounds | undefined,
  save: (b: WindowBounds) => void,
  hooks: SiteHooks
): BrowserWindow {
  const key = `${kind}:${uuid}`
  const existing = readers.get(key)
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore()
    existing.focus()
    return existing
  }

  const bounds = sanitizeBounds(saved, { width: 1040, height: 900 })
  const win = new BrowserWindow({
    ...bounds,
    x: undefined,
    y: undefined,
    minWidth: 480,
    minHeight: 480,
    title: 'Читалка',
    icon: process.platform === 'darwin' ? undefined : iconPath(),
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  trackBounds(win, save)
  applySitePolicy(win.webContents, (url) => void win.webContents.loadURL(url), hooks)
  readers.set(key, win)
  win.on('closed', () => readers.delete(key))
  void win.loadURL(readerUrl(kind, uuid))
  return win
}
