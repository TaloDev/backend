import { clearMemoryCache, withMemoryCache } from '../../src/socket/memoryCache.js'

describe('memoryCache', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should load once and serve the next call from memory', async () => {
    const load = vi.fn().mockResolvedValue('value')

    expect(await withMemoryCache({ key: 'hit' }, load)).toBe('value')
    expect(await withMemoryCache({ key: 'hit' }, load)).toBe('value')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('should load again once the entry expires', async () => {
    const load = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second')

    expect(await withMemoryCache({ key: 'expiry', ttl: 1_000 }, load)).toBe('first')

    vi.advanceTimersByTime(1_000)

    expect(await withMemoryCache({ key: 'expiry', ttl: 1_000 }, load)).toBe('second')
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('should load again after the key is cleared', async () => {
    const load = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second')

    expect(await withMemoryCache({ key: 'cleared' }, load)).toBe('first')

    clearMemoryCache('cleared')

    expect(await withMemoryCache({ key: 'cleared' }, load)).toBe('second')
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('should evict the oldest entry when the cache is full', async () => {
    const load = vi.fn((key: string) => Promise.resolve(key))

    for (let i = 0; i < 10_001; i++) {
      await withMemoryCache({ key: `key-${i}` }, () => load(`key-${i}`))
    }

    load.mockClear()

    await withMemoryCache({ key: 'key-10000' }, () => load('key-10000'))
    expect(load).not.toHaveBeenCalled()

    await withMemoryCache({ key: 'key-0' }, () => load('key-0'))
    expect(load).toHaveBeenCalledWith('key-0')
  })

  it('should prune expired entries before evicting a live one', async () => {
    const load = vi.fn((key: string) => Promise.resolve(key))

    await withMemoryCache({ key: 'live', ttl: 60_000 }, () => load('live'))

    for (let i = 0; i < 9_999; i++) {
      await withMemoryCache({ key: `stale-${i}`, ttl: 1_000 }, () => load(`stale-${i}`))
    }

    vi.advanceTimersByTime(2_000)

    await withMemoryCache({ key: 'extra', ttl: 60_000 }, () => load('extra'))

    load.mockClear()

    await withMemoryCache({ key: 'live', ttl: 60_000 }, () => load('live'))
    expect(load).not.toHaveBeenCalled()
  })
})
