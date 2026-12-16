// Minimal in-memory stand-in for @upstash/redis (only what the webhooks use).
type Entry = { value: string; expiresAt?: number }
const store = new Map<string, Entry>()

const alive = (e: Entry | undefined) =>
  !!e && (!e.expiresAt || e.expiresAt > Date.now())

export const fakeRedis = {
  async set(key: string, value: unknown, opts?: { nx?: boolean; ex?: number }) {
    if (opts?.nx && alive(store.get(key))) return null
    store.set(key, {
      value: String(value),
      expiresAt: opts?.ex ? Date.now() + opts.ex * 1000 : undefined,
    })
    return "OK"
  },
  async get(key: string) {
    const e = store.get(key)
    return alive(e) ? e!.value : null
  },
  async del(...keys: string[]) {
    let n = 0
    for (const k of keys) if (store.delete(k)) n++
    return n
  },
  __reset() {
    store.clear()
  },
  __has(key: string) {
    return alive(store.get(key))
  },
}
