import type { ErrorCode, EventChannel, EventMap, InvokeArgs, InvokeChannel, InvokeResult } from '@shared/ipc'

export class YbError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'YbError'
  }
}

export async function call<C extends InvokeChannel>(
  channel: C,
  ...args: InvokeArgs<C>
): Promise<InvokeResult<C>> {
  const res = await window.yb.invoke(channel, ...args)
  if (!res.ok) throw new YbError(res.error.code, res.error.message, res.error.status)
  return res.data
}

export function on<C extends EventChannel>(channel: C, listener: (payload: EventMap[C]) => void): () => void {
  return window.yb.on(channel, listener)
}

export const platform = window.yb.platform
export const isMac = platform === 'darwin'

export function errorMessage(err: unknown): string {
  if (err instanceof YbError || err instanceof Error) return err.message
  return String(err)
}
