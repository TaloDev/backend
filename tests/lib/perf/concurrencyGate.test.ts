import { createConcurrencyGate } from '../../../src/lib/perf/concurrencyGate.js'

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  let reject: (reason?: unknown) => void = () => {}
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })

  return { promise, resolve, reject }
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

describe('createConcurrencyGate', () => {
  it('should run at most limit callbacks at once under 5 concurrent callers', async () => {
    const gate = createConcurrencyGate(2)
    const deferreds = Array.from({ length: 5 }, () => deferred<number>())
    const started: number[] = []
    let active = 0
    let maxActive = 0

    const runs = deferreds.map((item, index) =>
      gate.run(async () => {
        active++
        maxActive = Math.max(maxActive, active)
        started.push(index)

        try {
          await item.promise
          return index
        } finally {
          active--
        }
      }),
    )

    await flushMicrotasks()
    expect(started).toEqual([0, 1])
    expect(active).toBe(2)

    for (let index = 0; index < deferreds.length; index++) {
      deferreds[index].resolve(index)
      await flushMicrotasks()
    }

    await expect(Promise.all(runs)).resolves.toEqual([0, 1, 2, 3, 4])
    expect(maxActive).toBe(2)
    expect(active).toBe(0)
  })

  it('should start and finish callers in FIFO order', async () => {
    const gate = createConcurrencyGate(1)
    const deferreds = Array.from({ length: 4 }, () => deferred<void>())
    const started: number[] = []
    const finished: number[] = []

    const runs = deferreds.map((item, index) =>
      gate.run(async () => {
        started.push(index)
        await item.promise
        finished.push(index)
      }),
    )

    await flushMicrotasks()
    expect(started).toEqual([0])

    for (const item of deferreds) {
      item.resolve()
      await flushMicrotasks()
    }

    await Promise.all(runs)
    expect(started).toEqual([0, 1, 2, 3])
    expect(finished).toEqual([0, 1, 2, 3])
  })

  it('should release the slot and propagate the error when a callback rejects', async () => {
    const gate = createConcurrencyGate(1)
    const firstDeferred = deferred<void>()
    let active = 0
    let maxActive = 0

    const first = gate.run(async () => {
      active++
      maxActive = Math.max(maxActive, active)

      try {
        await firstDeferred.promise
      } finally {
        active--
      }
    })

    const second = gate.run(async () => {
      active++
      maxActive = Math.max(maxActive, active)

      try {
        return 'second'
      } finally {
        active--
      }
    })

    await flushMicrotasks()
    expect(active).toBe(1)

    firstDeferred.reject(new Error('boom'))
    await expect(first).rejects.toThrow('boom')
    await expect(second).resolves.toBe('second')
    expect(maxActive).toBe(1)
    expect(active).toBe(0)
  })

  it('should not exceed limit when a new run arrives between release and waiter resume', async () => {
    const gate = createConcurrencyGate(1)
    const firstDeferred = deferred<void>()
    const secondDeferred = deferred<void>()
    const thirdDeferred = deferred<void>()
    let active = 0
    let maxActive = 0

    const track = async (item: Promise<void>, label: string) => {
      active++
      maxActive = Math.max(maxActive, active)

      try {
        await item
        return label
      } finally {
        active--
      }
    }

    const first = gate.run(() => track(firstDeferred.promise, 'first'))
    const second = gate.run(() => track(secondDeferred.promise, 'second'))

    await flushMicrotasks()
    firstDeferred.resolve()

    // Resume after the first callback's finally releases and wakes the second waiter.
    await Promise.resolve()
    await Promise.resolve()
    const third = gate.run(() => track(thirdDeferred.promise, 'third'))

    await flushMicrotasks()
    secondDeferred.resolve()
    await flushMicrotasks()
    thirdDeferred.resolve()

    await expect(Promise.all([first, second, third])).resolves.toEqual(['first', 'second', 'third'])
    expect(maxActive).toBe(1)
    expect(active).toBe(0)
  })
})
