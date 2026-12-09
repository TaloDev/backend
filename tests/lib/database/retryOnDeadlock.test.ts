import { DeadlockException, LockWaitTimeoutException } from '@mikro-orm/mysql'
import { retryOnDeadlock } from '../../../src/lib/database/retryOnDeadlock.js'

describe('retryOnDeadlock', () => {
  it('should retry a unit of work that hits a deadlock', async () => {
    let attempts = 0

    const result = await retryOnDeadlock(async () => {
      attempts++
      if (attempts === 1) {
        throw new DeadlockException(Object.assign(new Error('Deadlock found'), { errno: 1213 }))
      }
      return 'done'
    })

    expect(result).toBe('done')
    expect(attempts).toBe(2)
  })

  it('should retry a unit of work that hits a lock wait timeout', async () => {
    let attempts = 0

    const result = await retryOnDeadlock(async () => {
      attempts++
      if (attempts === 1) {
        throw new LockWaitTimeoutException(
          Object.assign(new Error('Lock wait timeout exceeded'), { errno: 1205 }),
        )
      }
      return 'done'
    })

    expect(result).toBe('done')
    expect(attempts).toBe(2)
  })

  it('should not retry any other error', async () => {
    let attempts = 0

    await expect(
      retryOnDeadlock(async () => {
        attempts++
        throw new Error('Something else went wrong')
      }),
    ).rejects.toThrow('Something else went wrong')

    expect(attempts).toBe(1)
  })

  it('should not retry a thrown value that is not an Error', async () => {
    let attempts = 0

    await expect(
      retryOnDeadlock(async () => {
        attempts++
        throw 'not an error'
      }),
    ).rejects.toThrow('not an error')

    expect(attempts).toBe(1)
  })

  it('should give up after three attempts', async () => {
    let attempts = 0

    await expect(
      retryOnDeadlock(async () => {
        attempts++
        throw new DeadlockException(Object.assign(new Error('Deadlock found'), { errno: 1213 }))
      }),
    ).rejects.toThrow('Deadlock found')

    expect(attempts).toBe(3)
  })
})
