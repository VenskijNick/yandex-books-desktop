import { shell } from 'electron'
import { parseUrl } from './urls'

export * from './urls'

export function openExternalSafe(raw: string): void {
  const url = parseUrl(raw)
  if (!url) return
  if (['https:', 'http:', 'mailto:'].includes(url.protocol)) void shell.openExternal(url.toString())
}
