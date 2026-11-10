import { Menu, nativeImage, Tray } from 'electron'
import { join } from 'node:path'
import { app } from 'electron'
import type { PlayerCommand, PlayerStatus } from '@shared/ipc'

export interface TrayActions {
  show: () => void
  command: (cmd: PlayerCommand) => void
  quit: () => void
}

export class AppTray {
  private tray: Tray | null = null
  private status: PlayerStatus = { hasMedia: false, playing: false }

  constructor(private readonly actions: TrayActions) {}

  create(): void {
    const isMac = process.platform === 'darwin'
    const file = isMac ? 'trayTemplate.png' : 'tray.png'
    const image = nativeImage.createFromPath(join(app.getAppPath(), 'resources', file))
    if (isMac) image.setTemplateImage(true)
    this.tray = new Tray(image)
    this.tray.setToolTip('YaBooks')
    if (!isMac) this.tray.on('click', () => this.actions.show())
    this.rebuild()
  }

  update(status: PlayerStatus): void {
    this.status = status
    this.rebuild()
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }

  private rebuild(): void {
    if (!this.tray) return
    const { hasMedia, playing, title, subtitle } = this.status
    const cmd = (c: PlayerCommand) => () => this.actions.command(c)
    this.tray.setToolTip(hasMedia && title ? `YaBooks — ${title}` : 'YaBooks')
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: hasMedia ? truncate(title ?? 'Аудиокнига', 48) : 'Ничего не воспроизводится',
          enabled: false
        },
        ...(hasMedia && subtitle ? [{ label: truncate(subtitle, 48), enabled: false }] : []),
        { type: 'separator' },
        { label: playing ? 'Пауза' : 'Воспроизвести', enabled: hasMedia, click: cmd('toggle') },
        { label: 'Назад', enabled: hasMedia, click: cmd('back') },
        { label: 'Вперёд', enabled: hasMedia, click: cmd('forward') },
        { label: 'Предыдущая глава', enabled: hasMedia, click: cmd('prev') },
        { label: 'Следующая глава', enabled: hasMedia, click: cmd('next') },
        { type: 'separator' },
        { label: 'Показать окно', click: () => this.actions.show() },
        { label: 'Выход', click: () => this.actions.quit() }
      ])
    )
  }
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}
