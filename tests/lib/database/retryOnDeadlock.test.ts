import { retryOnDeadlock } from '../../../src/lib/database/retryOnDeadlock.js'

function lockConflictError(errno: number) {
  return Object.assign(
    new Error('Deadlock found when trying to get lock; try restarting transaction'),
    { errno },
  )
}

describe('retryOnDeadlock', () => {
  it('should retry a unit of work that hits a deadlock', async () => {
    let attempts = 0

    const result = await retryOnDeadlock(async () => {
      attempts++
      if (attempts === 1) {
        throw lockConflictError(1213)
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
        throw lockConflictError(1205)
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

  it('should give up after three attempts', async () => {
    let attempts = 0

    await expect(
      retryOnDeadlock(async () => {
        attempts++
        throw lockConflictError(1213)
      }),
    ).rejects.toThrow('Deadlock found')

    expect(attempts).toBe(3)
  })
})
