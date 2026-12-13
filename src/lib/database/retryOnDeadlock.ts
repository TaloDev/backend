import { DeadlockException, LockWaitTimeoutException } from '@mikro-orm/mysql'
import pRetry from 'p-retry'

const MAX_ATTEMPTS = 3
const RETRY_MIN_DELAY_MS = 50
const RETRY_MAX_DELAY_MS = 200

function isLockConflict(err: unknown) {
  return err instanceof DeadlockException || err instanceof LockWaitTimeoutException
}

export function retryOnDeadlock<T>(unitOfWork: () => Promise<T>): Promise<T> {
  return pRetry(unitOfWork, {
    retries: MAX_ATTEMPTS - 1,
    minTimeout: RETRY_MIN_DELAY_MS,
    maxTimeout: RETRY_MAX_DELAY_MS,
    randomize: true,
    shouldRetry: ({ error }) => isLockConflict(error),
    onFailedAttempt: ({ error, attemptNumber, retriesLeft }) => {
      if (retriesLeft > 0 && isLockConflict(error)) {
        console.info(
          `Database lock conflict (attempt ${attemptNumber}/${MAX_ATTEMPTS}), retrying: ${error.message}`,
        )
      }
    },
  })
}
