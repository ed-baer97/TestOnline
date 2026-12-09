// Ограниченный по размеру и времени жизни in-memory кэш с обновлением LRU при чтении.
export function createTtlCache({ max = 2000, ttlMs = 15_000 } = {}) {
  const store = new Map()

  return {
    get(key, now = Date.now()) {
      const entry = store.get(key)
      if (!entry) return undefined
      if (now >= entry.expiresAt) {
        store.delete(key)
        return undefined
      }
      store.delete(key)
      store.set(key, entry)
      return entry.value
    },
    set(key, value, now = Date.now()) {
      if (store.has(key)) store.delete(key)
      while (store.size >= max) {
        const oldest = store.keys().next().value
        if (oldest === undefined) break
        store.delete(oldest)
      }
      store.set(key, { value, expiresAt: now + ttlMs })
    },
    delete(key) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
    get size() {
      return store.size
    },
  }
}
