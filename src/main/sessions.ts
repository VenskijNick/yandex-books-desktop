import { app, session, type Session } from 'electron'

export const SITE_PARTITION = 'persist:yandex'

const SITE_PERMISSIONS = new Set(['fullscreen', 'clipboard-sanitized-write', 'clipboard-read'])

export function browserLikeUserAgent(): string {
  return app.userAgentFallback
    .replace(/\s+Electron\/\S+/i, '')
    .replace(new RegExp(`\\s+${escapeRe(app.getName())}\\/\\S+`, 'i'), '')
    .replace(/\s+yabooks-desktop\/\S+/i, '')
}

export function appUserAgent(): string {
  return `YaBooksDesktop/${app.getVersion()} (${process.platform}; Electron ${process.versions.electron})`
}

export function setupSiteSession(): Session {
  const ses = session.fromPartition(SITE_PARTITION)
  ses.setUserAgent(browserLikeUserAgent(), 'ru-RU,ru;q=0.9,en;q=0.7')
  ses.setPermissionRequestHandler((_wc, permission, callback) => callback(SITE_PERMISSIONS.has(permission)))
  ses.setPermissionCheckHandler((_wc, permission) => SITE_PERMISSIONS.has(permission))
  return ses
}

export function setupAppSession(): void {
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  ses.setPermissionCheckHandler(() => false)
  ses.webRequest.onHeadersReceived({ urls: ['https://audio.bookmate.ru/*'] }, (details, callback) => {
    const headers: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(details.responseHeaders ?? {})) {
      if (!k.toLowerCase().startsWith('access-control-')) headers[k] = v
    }
    headers['Access-Control-Allow-Origin'] = ['*']
    headers['Access-Control-Expose-Headers'] = ['Content-Length, Content-Range']
    callback({ responseHeaders: headers })
  })
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
