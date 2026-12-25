import { ClickHouseClient, ClickHouseError } from '@clickhouse/client'
import { addHours } from 'date-fns'
import { readEventProps, readEventPropsJson } from '../../../src/lib/clickhouse/readEventProps.js'
import {
  CLICKHOUSE_QUERY_SETTINGS,
  QueryLimitError,
} from '../../../src/lib/clickhouse/runLimitedQuery.js'
import EventFactory from '../../fixtures/EventFactory.js'
import PlayerFactory from '../../fixtures/PlayerFactory.js'
import createOrganisationAndGame from '../../utils/createOrganisationAndGame.js'

const START = new Date('2026-01-01T00:00:00.000Z')

describe('readEventProps', () => {
  it('should return an empty map without querying when there are no events', async () => {
    const query = vi.fn()
    const clickhouse = { query } as unknown as ClickHouseClient

    await expect(readEventProps({ clickhouse, events: [] })).resolves.toStrictEqual(new Map())
    expect(query).not.toHaveBeenCalled()
  })
})

describe('readEventPropsJson', () => {
  it('should return an empty map without querying when there are no events', async () => {
    const query = vi.fn()
    const clickhouse = { query } as unknown as ClickHouseClient

    await expect(readEventPropsJson({ clickhouse, events: [] })).resolves.toStrictEqual(new Map())
    expect(query).not.toHaveBeenCalled()
  })

  it('should read tab separated rows with the resource limits applied', async () => {
    const text = vi
      .fn()
      .mockResolvedValue(
        'event-1\t[{"key":"level","value":"3"}]\n\nmalformed-row-without-tab\nevent-2\t[{"key":"score","value":"100"}]\n',
      )
    const query = vi.fn().mockResolvedValue({ text })
    const clickhouse = { query } as unknown as ClickHouseClient

    const propsByEventId = await readEventPropsJson({
      clickhouse,
      events: [{ id: 'event-1', game_id: 1, created_at: '2026-01-01 00:00:00.000' }],
    })

    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        clickhouse_settings: CLICKHOUSE_QUERY_SETTINGS,
        format: 'TabSeparatedRaw',
      }),
    )
    expect(propsByEventId).toStrictEqual(
      new Map([
        ['event-1', '[{"key":"level","value":"3"}]'],
        ['event-2', '[{"key":"score","value":"100"}]'],
      ]),
    )
  })

  it('should turn a resource limit breach into a clear error', async () => {
    const error = new ClickHouseError({
      message: 'Timeout exceeded: elapsed 30 seconds',
      code: '159',
      type: 'TIMEOUT_EXCEEDED',
    })
    const query = vi.fn().mockResolvedValue({
      text: vi.fn().mockRejectedValue(error),
    })
    const clickhouse = { query } as unknown as ClickHouseClient

    await expect(
      readEventPropsJson({
        clickhouse,
        events: [{ id: 'event-1', game_id: 1, created_at: '2026-01-01 00:00:00.000' }],
      }),
    ).rejects.toBeInstanceOf(QueryLimitError)
  })

  it('should decode to the same prop values as readEventProps for tricky keys and values', async () => {
    const [, game] = await createOrganisationAndGame()
    const player = await new PlayerFactory([game]).one()
    await em.persist(player).flush()

    const events = await new EventFactory([player])
      .state((_event, idx) => ({ createdAt: addHours(START, idx) }))
      .many(3)

    const insertableEvents = events.map((event) => event.toInsertable())
    await clickhouse.insert({
      table: 'events',
      values: insertableEvents,
      format: 'JSONEachRow',
    })

    const trickyValues: [string, string][] = [
      ['quote"key', 'say "hello"'],
      ['slash', 'a/b/c'],
      ['back\\slash', 'C:\\temp\\file.txt'],
      ['controls', 'line1\nline2\tindented\rcarriage'],
      ['unicode', 'café 日本語 😀'],
      ['separators', 'before\u2028middle\u2029after'],
      ['control codes', '\u0000\u0001\u000b\u001f'],
    ]

    const rows = [
      ...trickyValues.map(([key, value]) => ({
        event_id: events[0].id,
        prop_key: key,
        prop_value: value,
        game_id: game.id,
        dev_build: false,
        created_at: insertableEvents[0].created_at,
      })),
      ...trickyValues.slice(0, 5).map(([key, value]) => ({
        event_id: events[1].id,
        prop_key: `second-${key}`,
        prop_value: `${value}-second`,
        game_id: game.id,
        dev_build: false,
        created_at: insertableEvents[1].created_at,
      })),
    ]

    await clickhouse.insert({
      table: 'event_props',
      values: rows,
      format: 'JSONEachRow',
    })

    const propsJsonByEventId = await readEventPropsJson({
      clickhouse,
      events: insertableEvents,
    })
    const propObjectsByEventId = await readEventProps({
      clickhouse,
      events: insertableEvents,
    })

    for (const event of events) {
      const actual = JSON.parse(propsJsonByEventId.get(event.id) ?? '[]')
      const expected = JSON.parse(JSON.stringify(propObjectsByEventId.get(event.id) ?? []))
      expect(actual).toStrictEqual(expected)
    }

    const event0Props = JSON.parse(propsJsonByEventId.get(events[0].id) ?? '[]') as {
      key: string
      value: string
    }[]
    expect(Object.keys(event0Props[0])).toStrictEqual(['key', 'value'])
    expect(event0Props.find((prop) => prop.key === 'control codes')?.value).toBe(
      '\u0000\u0001\u000b\u001f',
    )
    expect(propsJsonByEventId.has(events[2].id)).toBe(false)
  })
})
