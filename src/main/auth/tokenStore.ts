import { safeStorage } from 'electron'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { log } from '../log'

export interface StoredToken {
  accessToken: string
  obtainedAt: number
  expiresAt?: number
}

const ENC_PREFIX = 'v1:enc:'
const PLAIN_PREFIX = 'v1:plain:'

export class TokenStore {
  private encryption = false

  constructor(private readonly file: string) {}

  async init(): Promise<void> {
    try {
      this.encryption = await safeStorage.isAsyncEncryptionAvailable()
    } catch {
      this.encryption = false
    }
  }

  backend(): string {
    if (process.platform === 'darwin') return 'keychain'
    try {
      return safeStorage.getSelectedStorageBackend?.() ?? 'unknown'
    } catch {
      return 'unknown'
    }
  }

  isSecure(): boolean {
    return this.encryption && this.backend() !== 'basic_text'
  }

  async load(): Promise<StoredToken | null> {
    let raw: string
    try {
      raw = readFileSync(this.file, 'utf8')
    } catch {
      return null
    }
    try {
      let json: string
      if (raw.startsWith(ENC_PREFIX)) {
        const decrypted = await safeStorage.decryptStringAsync(
          Buffer.from(raw.slice(ENC_PREFIX.length), 'base64')
        )
        json = decrypted.result
        if (decrypted.shouldReEncrypt) await this.write(json)
      } else if (raw.startsWith(PLAIN_PREFIX)) {
        json = Buffer.from(raw.slice(PLAIN_PREFIX.length), 'base64').toString('utf8')
      } else {
        return null
      }
      const token = JSON.parse(json) as StoredToken
      if (!token.accessToken) return null
      if (token.expiresAt && token.expiresAt < Date.now()) {
        log.info('stored token expired')
        this.clear()
        return null
      }
      return token
    } catch (err) {
      log.warn('token decrypt failed', err)
      return null
    }
  }

  async save(token: StoredToken): Promise<void> {
    await this.write(JSON.stringify(token))
  }

  clear(): void {
    rmSync(this.file, { force: true })
  }

  private async write(json: string): Promise<void> {
    const payload = this.encryption
      ? ENC_PREFIX + (await safeStorage.encryptStringAsync(json)).toString('base64')
      : PLAIN_PREFIX + Buffer.from(json, 'utf8').toString('base64')
    mkdirSync(dirname(this.file), { recursive: true })
    writeFileSync(this.file, payload, { mode: 0o600 })
  }
}
