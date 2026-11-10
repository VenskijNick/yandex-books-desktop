import { EventEmitter } from 'node:events'
import type { BrowserWindow, Session } from 'electron'
import type { AuthState } from '@shared/ipc'
import type { Profile } from '@shared/models'
import { ApiError } from '../api/errors'
import { log } from '../log'
import { runOAuthFlow } from './oauth'
import type { TokenStore } from './tokenStore'

export interface AuthServiceDeps {
  store: TokenStore
  siteSession: () => Session
  fetchProfile: () => Promise<Profile>
}

export class AuthService extends EventEmitter<{ changed: [AuthState] }> {
  private token: string | null = null
  private profile: Profile | undefined
  private loginInFlight: Promise<AuthState> | null = null

  constructor(private readonly deps: AuthServiceDeps) {
    super()
  }

  private readyPromise: Promise<void> = Promise.resolve()

  init(): Promise<void> {
    this.readyPromise = (async () => {
      await this.deps.store.init()
      this.token = (await this.deps.store.load())?.accessToken ?? null
      if (this.token) void this.refreshProfile()
    })().catch((err) => log.error('auth init failed', err))
    return this.readyPromise
  }

  whenReady(): Promise<void> {
    return this.readyPromise
  }

  getToken(): string | null {
    return this.token
  }

  state(): AuthState {
    return {
      status: this.token ? 'authorized' : 'anonymous',
      profile: this.token ? this.profile : undefined,
      storageBackend: this.deps.store.backend(),
      secureStorage: this.deps.store.isSecure()
    }
  }

  login(parent: BrowserWindow | null): Promise<AuthState> {
    this.loginInFlight ??= this.doLogin(parent).finally(() => {
      this.loginInFlight = null
    })
    return this.loginInFlight
  }

  private async doLogin(parent: BrowserWindow | null): Promise<AuthState> {
    const result = await runOAuthFlow(parent, this.deps.siteSession())
    this.token = result.accessToken
    await this.deps.store.save({
      accessToken: result.accessToken,
      obtainedAt: Date.now(),
      expiresAt: result.expiresInSec ? Date.now() + result.expiresInSec * 1000 : undefined
    })
    log.info('login ok', { secureStorage: this.deps.store.isSecure() })
    await this.refreshProfile()
    return this.state()
  }

  async logout(): Promise<AuthState> {
    this.token = null
    this.profile = undefined
    this.deps.store.clear()
    try {
      await this.deps.siteSession().clearStorageData()
    } catch (err) {
      log.warn('clear site session failed', err)
    }
    this.emitChanged()
    return this.state()
  }

  handleUnauthorized(): void {
    if (!this.token) return
    log.warn('token rejected by API (401), signing out')
    this.token = null
    this.profile = undefined
    this.deps.store.clear()
    this.emitChanged()
  }

  private async refreshProfile(): Promise<void> {
    try {
      this.profile = await this.deps.fetchProfile()
    } catch (err) {
      if (!(err instanceof ApiError && err.code === 'unauthorized')) log.warn('profile fetch failed', err)
    }
    this.emitChanged()
  }

  private emitChanged(): void {
    this.emit('changed', this.state())
  }
}
