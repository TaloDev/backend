import { Redis } from 'ioredis'
import { RateLimiterAbstract, RateLimiterMemory, RateLimiterRedis } from 'rate-limiter-flexible'

type RateLimitStore = 'redis' | 'memory'

const limiters = new Map<string, RateLimiterAbstract>()

function getRateLimiter(
  redis: Redis,
  maxRequests: number,
  duration: number,
  store: RateLimitStore,
): RateLimiterAbstract {
  const limiterKey = `${store}_${maxRequests}_${duration}`
  const cached = limiters.get(limiterKey)
  if (cached) {
    return cached
  }

  const options = {
    keyPrefix: `rl_${maxRequests}_${duration}`,
    points: maxRequests,
    duration: duration,
    blockDuration: duration,
  }

  const rateLimiter =
    store === 'memory'
      ? new RateLimiterMemory(options)
      : new RateLimiterRedis({ ...options, storeClient: redis })

  limiters.set(limiterKey, rateLimiter)
  return rateLimiter
}

export default async function checkRateLimitExceeded(
  redis: Redis,
  key: string,
  maxRequests: number,
  duration = 60,
  store: RateLimitStore = 'redis',
): Promise<boolean> {
  const rateLimiter = getRateLimiter(redis, maxRequests, duration, store)

  try {
    await rateLimiter.consume(key)
    return false
  } catch (err) {
    if (err && typeof err === 'object' && 'remainingPoints' in err) {
      return true
    }
    // re-throw actual errors
    throw err
  }
}
