import { app, Menu, shell, type MenuItemConstructorOptions } from 'electron'
import type { PlayerCommand } from '@shared/ipc'

export interface MenuActions {
  go: (route: string) => void
  player: (cmd: PlayerCommand) => void
  login: () => void
  logout: () => void
  reloadSite: () => void
  isAuthorized: () => boolean
}

export function buildAppMenu(a: MenuActions): void {
  const isMac = process.platform === 'darwin'
  const authorized = a.isAuthorized()

  const account: MenuItemConstructorOptions[] = [
    authorized
      ? { label: 'Выйти из аккаунта', click: a.logout }
      : { label: 'Войти через Яндекс ID…', click: a.login }
  ]

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about', label: `О программе ${app.name}` },
              { type: 'separator' },
              { label: 'Настройки…', accelerator: 'Cmd+,', click: () => a.go('/settings') },
              { type: 'separator' },
              ...account,
              { type: 'separator' },
              { role: 'hide', label: `Скрыть ${app.name}` },
              { role: 'hideOthers', label: 'Скрыть остальные' },
              { role: 'unhide', label: 'Показать все' },
              { type: 'separator' },
              { role: 'quit', label: `Завершить ${app.name}` }
            ]
          } satisfies MenuItemConstructorOptions
        ]
      : [
          {
            label: 'Файл',
            submenu: [
              ...account,
              { label: 'Настройки', accelerator: 'Ctrl+,', click: () => a.go('/settings') },
              { type: 'separator' },
              { role: 'quit', label: 'Выход' }
            ]
          } satisfies MenuItemConstructorOptions
        ]),
    {
      label: 'Правка',
      submenu: [
        { role: 'undo', label: 'Отменить' },
        { role: 'redo', label: 'Повторить' },
        { type: 'separator' },
        { role: 'cut', label: 'Вырезать' },
        { role: 'copy', label: 'Копировать' },
        { role: 'paste', label: 'Вставить' },
        { role: 'selectAll', label: 'Выбрать всё' }
      ]
    },
    {
      label: 'Перейти',
      submenu: [
        { label: 'Библиотека', accelerator: 'CmdOrCtrl+1', click: () => a.go('/library') },
        { label: 'Поиск', accelerator: 'CmdOrCtrl+2', click: () => a.go('/search') },
        { label: 'Витрина (сайт)', accelerator: 'CmdOrCtrl+3', click: () => a.go('/site') },
        { label: 'Сейчас играет', accelerator: 'CmdOrCtrl+4', click: () => a.go('/now-playing') },
        { type: 'separator' },
        { label: 'Найти…', accelerator: 'CmdOrCtrl+K', click: () => a.go('/search?focus=1') }
      ]
    },
    {
      label: 'Воспроизведение',
      submenu: [
        { label: 'Воспроизвести / Пауза', accelerator: 'CmdOrCtrl+P', click: () => a.player('toggle') },
        { label: 'Назад', accelerator: 'CmdOrCtrl+Alt+Left', click: () => a.player('back') },
        { label: 'Вперёд', accelerator: 'CmdOrCtrl+Alt+Right', click: () => a.player('forward') },
        { label: 'Предыдущая глава', accelerator: 'CmdOrCtrl+Alt+Up', click: () => a.player('prev') },
        { label: 'Следующая глава', accelerator: 'CmdOrCtrl+Alt+Down', click: () => a.player('next') },
        { type: 'separator' },
        { label: 'Быстрее', accelerator: 'CmdOrCtrl+]', click: () => a.player('faster') },
        { label: 'Медленнее', accelerator: 'CmdOrCtrl+[', click: () => a.player('slower') }
      ]
    },
    {
      label: 'Вид',
      submenu: [
        { label: 'Обновить сайт', click: a.reloadSite },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Реальный размер' },
        { role: 'zoomIn', label: 'Увеличить' },
        { role: 'zoomOut', label: 'Уменьшить' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Полный экран' },
        ...(app.isPackaged
          ? []
          : ([
              { type: 'separator' },
              { role: 'toggleDevTools', label: 'Инструменты разработчика' }
            ] as MenuItemConstructorOptions[]))
      ]
    },
    { role: 'windowMenu', label: 'Окно' },
    {
      role: 'help',
      label: 'Справка',
      submenu: [
        {
          label: 'Открыть Яндекс Книги в браузере',
          click: () => void shell.openExternal('https://books.yandex.ru/')
        },
        { label: 'Папка с логами', click: () => void shell.openPath(app.getPath('logs')) }
      ]
    }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
