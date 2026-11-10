import { app } from 'electron'
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'

const MAX_BYTES = 2 * 1024 * 1024
let file: string | null = null

export function maskSecrets(text: string): string {
  return text
    .replace(/\by0_[A-Za-z0-9_-]{10,}/g, 'y0_***')
    .replace(/(access_token=)[^&#\s]+/gi, '$1***')
    .replace(/(Auth-Token["']?\s*[:=]\s*["']?)[^"',\s}]+/gi, '$1***')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, 'JWT***')
    .replace(/(Session_id|sessionid2|yandexuid)=[^;\s]+/g, '$1=***')
}

function target(): string | null {
  if (file) return file
  try {
    const dir = join(app.getPath('userData'), 'logs')
    mkdirSync(dir, { recursive: true })
    file = join(dir, 'main.log')
    return file
  } catch {
    return null
  }
}

function write(level: string, args: unknown[]): void {
  const line = `${new Date().toISOString()} [${level}] ${args
    .map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' ? a : safeJson(a)))
    .join(' ')}`
  const masked = maskSecrets(line)
  if (!app.isPackaged) console.log(masked)
  const f = target()
  if (!f) return
  try {
    const size = statSync(f, { throwIfNoEntry: false })?.size ?? 0
    if (size > MAX_BYTES) renameSync(f, f + '.old')
    appendFileSync(f, masked + '\n')
  } catch {}
}

function safeJson(v: unknown): string {
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

export const log = {
  info: (...args: unknown[]) => write('info', args),
  warn: (...args: unknown[]) => write('warn', args),
  error: (...args: unknown[]) => write('error', args)
}
