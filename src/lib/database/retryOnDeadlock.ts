import pRetry, { AbortError } from 'p-retry'

const DEADLOCK_ERRNO = 1213
const LOCK_WAIT_TIMEOUT_ERRNO = 1205
const MAX_ATTEMPTS = 3
const RETRY_MIN_DELAY_MS = 50
const RETRY_MAX_DELAY_MS = 200

function isLockConflict(err: unknown) {
  if (!(err instanceof Error) || !('errno' in err)) {
    return false
  }

  const errno = Number(err.errno)
  return errno === DEADLOCK_ERRNO || errno === LOCK_WAIT_TIMEOUT_ERRNO
}

export function retryOnDeadlock<T>(unitOfWork: () => Promise<T>): Promise<T> {
  return pRetry(
    async () => {
      try {
        return await unitOfWork()
      } catch (err) {
        if (!isLockConflict(err)) {
          throw new AbortError(err instanceof Error ? err : String(err))
        }
        throw err
      }
    },
    {
      retries: MAX_ATTEMPTS - 1,
      minTimeout: RETRY_MIN_DELAY_MS,
      maxTimeout: RETRY_MAX_DELAY_MS,
      randomize: true,
      onFailedAttempt: ({ error, attemptNumber }) => {
        console.info(
          `Database lock conflict (attempt ${attemptNumber}/${MAX_ATTEMPTS}), retrying: ${error.message}`,
        )
      },
    },
  )
}
