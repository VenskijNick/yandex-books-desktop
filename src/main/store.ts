import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { log } from './log'

export class JsonStore<T extends object> {
  private data: T
  private timer: NodeJS.Timeout | null = null

  constructor(
    private readonly file: string,
    private readonly defaults: T,
    private readonly delayMs = 400
  ) {
    this.data = this.read()
  }

  get(): T {
    return this.data
  }

  set(next: T): void {
    this.data = next
    this.schedule()
  }

  update(patch: Partial<T>): T {
    this.set({ ...this.data, ...patch })
    return this.data
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const tmp = `${this.file}.tmp`
      writeFileSync(tmp, JSON.stringify(this.data, null, 2))
      renameSync(tmp, this.file)
    } catch (err) {
      log.error('store write failed', this.file, err)
    }
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), this.delayMs)
  }

  private read(): T {
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<T>
      return { ...this.defaults, ...parsed }
    } catch {
      return { ...this.defaults }
    }
  }
}
