import type { EntityManager } from '@mikro-orm/mysql'
import { MAX_KEY_LENGTH, MAX_VALUE_LENGTH } from '../../../src/entities/prop.js'
import {
  maxArrayLength,
  maxLiveConfigValueLength,
  MAX_LIVE_CONFIG_VALUE_LENGTH,
  PropScope,
  propLimits,
  resolvePropLimits,
} from '../../../src/lib/props/propLimits.js'

// arbitrary, just so that it is different from the fallback resolved values
const FAKE_COLUMN_WIDTH = 77

// gives fake column widths to each table
function fakeEntityManager(width: number | null = FAKE_COLUMN_WIDTH) {
  return {
    getConnection: () => ({
      execute: async (_sql: string, tables: string[]) =>
        tables.flatMap((tbl) => [
          { tbl, col: 'key', width },
          { tbl, col: 'value', width },
        ]),
    }),
  } as unknown as EntityManager
}

beforeEach(() => {
  vi.unstubAllEnvs()
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await resolvePropLimits(global.em)
})

describe('maxArrayLength', () => {
  it.each([
    [undefined, 1000],
    ['', 1000],
    ['0', 1000],
    ['-5', 1000],
    ['1.5', 1000],
    ['wide', 1000],
    ['40', 40],
  ])('reads %s as %i', (value, expected) => {
    vi.stubEnv('PROP_MAX_ARRAY_LENGTH', value)
    expect(maxArrayLength()).toBe(expected)
  })
})

describe('maxLiveConfigValueLength', () => {
  it.each([
    [undefined, MAX_LIVE_CONFIG_VALUE_LENGTH],
    ['', MAX_LIVE_CONFIG_VALUE_LENGTH],
    ['0', MAX_LIVE_CONFIG_VALUE_LENGTH],
    ['-5', MAX_LIVE_CONFIG_VALUE_LENGTH],
    ['1.5', MAX_LIVE_CONFIG_VALUE_LENGTH],
    ['wide', MAX_LIVE_CONFIG_VALUE_LENGTH],
    ['8000', 8000],
    ['99999', 16383],
  ])('reads %s as %i', (value, expected) => {
    vi.stubEnv('PROP_MAX_LIVE_CONFIG_VALUE_LENGTH', value)
    expect(maxLiveConfigValueLength()).toBe(expected)
  })
})

describe('propLimits', () => {
  it('reads the limit of a prop table from its column widths', async () => {
    await resolvePropLimits(fakeEntityManager())

    expect(propLimits(PropScope.PlayerProp)).toEqual({
      key: FAKE_COLUMN_WIDTH,
      value: FAKE_COLUMN_WIDTH,
    })
  })

  it('gives event props the player prop limit', async () => {
    await resolvePropLimits(fakeEntityManager())

    expect(propLimits(PropScope.EventProp)).toEqual(propLimits(PropScope.PlayerProp))
  })

  it('reads the live config key limit from the scheduled change column', async () => {
    await resolvePropLimits(fakeEntityManager())

    expect(propLimits(PropScope.GameConfig).key).toBe(FAKE_COLUMN_WIDTH)
  })

  it('keeps the live config value limit out of the schema', async () => {
    await resolvePropLimits(fakeEntityManager())

    expect(propLimits(PropScope.GameConfig).value).toBe(MAX_LIVE_CONFIG_VALUE_LENGTH)
  })

  it('falls back to the prop constants when the column has no width', async () => {
    // text columns report no character maximum length
    await resolvePropLimits(fakeEntityManager(null))

    expect(propLimits(PropScope.PlayerProp)).toEqual({
      key: MAX_KEY_LENGTH,
      value: MAX_VALUE_LENGTH,
    })
    expect(propLimits(PropScope.GameConfig).key).toBe(MAX_KEY_LENGTH)
  })

  it('throws when a prop table has no columns', async () => {
    const empty = {
      getConnection: () => ({ execute: async () => [] }),
    } as unknown as EntityManager

    await expect(resolvePropLimits(empty)).rejects.toThrow(/No key\/value columns found/)
  })

  it('resolves every prop table of the test schema', async () => {
    await expect(resolvePropLimits(global.em)).resolves.toBeUndefined()
  })
})
