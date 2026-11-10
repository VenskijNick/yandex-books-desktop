import type { YbBridge } from '../shared/ipc'

declare global {
  interface Window {
    yb: YbBridge
  }
}

export {}
