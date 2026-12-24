export function createConcurrencyGate(limit: number) {
  let active = 0
  const waiters: Array<() => void> = []

  const acquire = () => {
    if (active < limit) {
      active++
      return Promise.resolve()
    }

    return new Promise<void>((resolve) => waiters.push(resolve))
  }

  const release = () => {
    const next = waiters.shift()
    if (next) {
      next()
      return
    }

    active--
  }

  return {
    async run<T>(fn: () => Promise<T>): Promise<T> {
      await acquire()

      try {
        return await fn()
      } finally {
        release()
      }
    },
  }
}
