import { create } from 'zustand'
import { DEFAULT_SETTINGS, type AppInfo, type AuthState, type Settings } from '@shared/ipc'
import { call, on } from '@renderer/lib/yb'

interface AppStore {
  auth: AuthState | null
  settings: Settings
  info: AppInfo | null
  overlays: number
  loginPending: boolean
  init: () => Promise<void>
  login: () => Promise<void>
  logout: () => Promise<void>
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  pushOverlay: () => void
  popOverlay: () => void
}

let initialized = false

export const useApp = create<AppStore>((set, get) => ({
  auth: null,
  settings: DEFAULT_SETTINGS,
  info: null,
  overlays: 0,
  loginPending: false,

  async init() {
    if (initialized) return
    initialized = true
    on('auth:changed', (auth) => set({ auth }))
    on('settings:changed', (settings) => set({ settings }))
    const [auth, settings, info] = await Promise.all([
      call('auth:state'),
      call('settings:get'),
      call('app:info')
    ])
    set({ auth, settings, info })
  },

  async login() {
    if (get().loginPending) return
    set({ loginPending: true })
    try {
      set({ auth: await call('auth:login') })
    } finally {
      set({ loginPending: false })
    }
  },

  async logout() {
    set({ auth: await call('auth:logout') })
  },

  async updateSettings(patch) {
    set({ settings: { ...get().settings, ...patch } })
    set({ settings: await call('settings:set', patch) })
  },

  pushOverlay: () => set((s) => ({ overlays: s.overlays + 1 })),
  popOverlay: () => set((s) => ({ overlays: Math.max(0, s.overlays - 1) }))
}))

export const useIsAuthorized = (): boolean => useApp((s) => s.auth?.status === 'authorized')
