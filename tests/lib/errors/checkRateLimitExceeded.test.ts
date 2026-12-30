import { RateLimiterMemory } from 'rate-limiter-flexible'
import checkRateLimitExceeded from '../../../src/lib/errors/checkRateLimitExceeded.js'

describe('checkRateLimitExceeded', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should enforce limits with the redis store by default', async () => {
    const key = `redis-limit-${Date.now()}-${Math.random()}`

    expect(await checkRateLimitExceeded(redis, key, 2)).toBe(false)
    expect(await checkRateLimitExceeded(redis, key, 2)).toBe(false)
    expect(await checkRateLimitExceeded(redis, key, 2)).toBe(true)
  })

  it('should allow requests up to the limit and reject above it with the memory store', async () => {
    const key = `memory-limit-${Date.now()}-${Math.random()}`

    expect(await checkRateLimitExceeded(redis, key, 2, 60, 'memory')).toBe(false)
    expect(await checkRateLimitExceeded(redis, key, 2, 60, 'memory')).toBe(false)
    expect(await checkRateLimitExceeded(redis, key, 2, 60, 'memory')).toBe(true)
  })

  it('should keep separate buckets per maxRequests', async () => {
    const key = `memory-buckets-${Date.now()}-${Math.random()}`

    expect(await checkRateLimitExceeded(redis, key, 2, 60, 'memory')).toBe(false)
    expect(await checkRateLimitExceeded(redis, key, 2, 60, 'memory')).toBe(false)
    expect(await checkRateLimitExceeded(redis, key, 2, 60, 'memory')).toBe(true)

    expect(await checkRateLimitExceeded(redis, key, 5, 60, 'memory')).toBe(false)
  })

  it('should re-throw a limiter failure that is not a limit', async () => {
    const key = `memory-error-${Date.now()}-${Math.random()}`
    const error = new Error('limiter unavailable')
    vi.spyOn(RateLimiterMemory.prototype, 'consume').mockRejectedValueOnce(error)

    await expect(checkRateLimitExceeded(redis, key, 2, 60, 'memory')).rejects.toBe(error)
  })
})
