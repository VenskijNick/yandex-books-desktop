import { screen, type BrowserWindow } from 'electron'

export interface WindowBounds {
  x?: number
  y?: number
  width: number
  height: number
  maximized?: boolean
}

export function sanitizeBounds(b: WindowBounds | undefined, fallback: WindowBounds): WindowBounds {
  if (!b || !(b.width > 200 && b.height > 200)) return fallback
  if (b.x === undefined || b.y === undefined) return { ...b, x: undefined, y: undefined }
  const visible = screen.getAllDisplays().some(({ workArea: a }) => {
    const x = b.x!
    const y = b.y!
    return x < a.x + a.width - 50 && x + b.width > a.x + 50 && y >= a.y - 10 && y < a.y + a.height - 50
  })
  return visible ? b : { ...b, x: undefined, y: undefined }
}

export function trackBounds(win: BrowserWindow, save: (b: WindowBounds) => void): void {
  let timer: NodeJS.Timeout | null = null
  const persist = (): void => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      if (win.isDestroyed()) return
      const maximized = win.isMaximized()
      const bounds = maximized ? win.getNormalBounds() : win.getBounds()
      save({ ...bounds, maximized })
    }, 400)
  }
  win.on('resize', persist)
  win.on('move', persist)
  win.on('maximize', persist)
  win.on('unmaximize', persist)
}
