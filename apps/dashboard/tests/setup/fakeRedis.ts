type Entry = { value: string; expiresAt?: number }
const store = new Map<string, Entry>()
const hashes = new Map<string, Map<string, number>>()
const sets = new Map<string, Set<string>>()

const alive = (e: Entry | undefined) =>
  !!e && (!e.expiresAt || e.expiresAt > Date.now())

const globToRegex = (pattern: string) =>
  new RegExp(
    "^" +
      pattern
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*")
        .replace(/\?/g, ".") +
      "$"
  )

export const fakeRedis = {
  async set(key: string, value: unknown, opts?: { nx?: boolean; ex?: number }) {
    if (opts?.nx && alive(store.get(key))) return null
    const serialized =
      typeof value === "object" && value !== null
        ? JSON.stringify(value)
        : String(value)
    store.set(key, {
      value: serialized,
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
    for (const k of keys) {
      if (store.delete(k)) n++
      if (hashes.delete(k)) n++
      if (sets.delete(k)) n++
    }
    return n
  },
  async exists(key: string) {
    return alive(store.get(key)) || hashes.has(key) || sets.has(key) ? 1 : 0
  },
  async incr(key: string) {
    const existing = store.get(key)
    const isAlive = alive(existing)
    const cur = isAlive ? Number(existing!.value) || 0 : 0
    const next = cur + 1
    store.set(key, {
      value: String(next),
      expiresAt: isAlive ? existing!.expiresAt : undefined,
    })
    return next
  },
  async expire(key: string, seconds: number) {
    const e = store.get(key)
    if (!alive(e)) return 0
    e!.expiresAt = Date.now() + seconds * 1000
    return 1
  },
  async hincrby(key: string, field: string, increment: number) {
    let h = hashes.get(key)
    if (!h) {
      h = new Map()
      hashes.set(key, h)
    }
    const next = (h.get(field) ?? 0) + increment
    h.set(field, next)
    return next
  },
  async hgetall(key: string) {
    const h = hashes.get(key)
    if (!h) return null
    return Object.fromEntries([...h.entries()].map(([k, v]) => [k, String(v)]))
  },
  async hscan(key: string, _cursor: string | number) {
    const h = hashes.get(key)
    if (!h) return ["0", []] as const
    const items: string[] = []
    for (const [f, v] of h.entries()) items.push(f, String(v))
    return ["0", items] as const
  },
  async renamenx(src: string, dst: string) {
    if (await this.exists(dst)) return 0
    if (hashes.has(src)) {
      hashes.set(dst, hashes.get(src)!)
      hashes.delete(src)
      return 1
    }
    if (sets.has(src)) {
      sets.set(dst, sets.get(src)!)
      sets.delete(src)
      return 1
    }
    if (alive(store.get(src))) {
      store.set(dst, store.get(src)!)
      store.delete(src)
      return 1
    }
    return 0
  },
  async sadd(key: string, ...members: string[]) {
    let s = sets.get(key)
    if (!s) {
      s = new Set()
      sets.set(key, s)
    }
    let added = 0
    for (const m of members) {
      if (!s.has(m)) {
        s.add(m)
        added++
      }
    }
    return added
  },
  async smembers(key: string) {
    return [...(sets.get(key) ?? [])]
  },
  async srem(key: string, ...members: string[]) {
    const s = sets.get(key)
    if (!s) return 0
    let removed = 0
    for (const m of members) if (s.delete(m)) removed++
    return removed
  },
  async scan(_cursor: number | string, opts?: { match?: string }) {
    const re = opts?.match ? globToRegex(opts.match) : null
    const allKeys = new Set<string>([
      ...[...store.keys()].filter((k) => alive(store.get(k))),
      ...hashes.keys(),
      ...sets.keys(),
    ])
    const matched = [...allKeys].filter((k) => !re || re.test(k))
    return ["0", matched] as const
  },
  pipeline() {
    const ops: Array<() => Promise<unknown>> = []
    const api = {
      set: (
        key: string,
        value: unknown,
        opts?: { nx?: boolean; ex?: number }
      ) => {
        ops.push(() => fakeRedis.set(key, value, opts))
        return api
      },
      del: (...keys: string[]) => {
        ops.push(() => fakeRedis.del(...keys))
        return api
      },
      srem: (key: string, ...members: string[]) => {
        ops.push(() => fakeRedis.srem(key, ...members))
        return api
      },
      exec: async () => Promise.all(ops.map((fn) => fn())),
    }
    return api
  },
  __reset() {
    store.clear()
    hashes.clear()
    sets.clear()
  },
  __has(key: string) {
    return alive(store.get(key)) || hashes.has(key) || sets.has(key)
  },
}
