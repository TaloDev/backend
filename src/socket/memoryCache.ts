type CacheEntry = {
  value: unknown
  expiresAt: number
}

const cache = new Map<string, CacheEntry>()
const maxEntries = 10_000

const defaultTtlMs = 5_000

export async function withMemoryCache<T>(
  { key, ttl = defaultTtlMs }: { key: string; ttl?: number },
  load: () => Promise<T>,
): Promise<T> {
  const hit = cache.get(key)
  if (hit) {
    if (hit.expiresAt > Date.now()) {
      return hit.value as T
    }

    cache.delete(key)
  }

  const value = await load()

  if (cache.size >= maxEntries) {
    const now = Date.now()
    for (const [entryKey, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(entryKey)
    }

    if (cache.size >= maxEntries) {
      const oldest = cache.keys().next()
      if (!oldest.done) {
        cache.delete(oldest.value)
      }
    }
  }

  cache.set(key, { value, expiresAt: Date.now() + ttl })

  return value
}

export function clearMemoryCache(key: string) {
  cache.delete(key)
}
