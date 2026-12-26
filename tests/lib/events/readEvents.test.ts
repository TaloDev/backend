import { ClickHouseClient, ClickHouseError } from '@clickhouse/client'
import { addHours } from 'date-fns'
import Prop from '../../../src/entities/prop.js'
import { readEventProps } from '../../../src/lib/clickhouse/readEventProps.js'
import {
  CLICKHOUSE_QUERY_SETTINGS,
  QueryLimitError,
} from '../../../src/lib/clickhouse/runLimitedQuery.js'
import {
  capEventPage,
  decodeEventCursor,
  encodeEventCursor,
  MAX_PAGE_BYTES,
  RawEvent,
  readEventPage,
} from '../../../src/lib/events/readEvents.js'
import EventFactory from '../../fixtures/EventFactory.js'
import PlayerFactory from '../../fixtures/PlayerFactory.js'
import createOrganisationAndGame from '../../utils/createOrganisationAndGame.js'

const from = new Date('2026-01-01T00:00:00.000Z')
const to = new Date('2026-01-31T00:00:00.000Z')

function fakeClickhouse(query: ReturnType<typeof vi.fn>) {
  return { query } as unknown as ClickHouseClient
}

function readPage(clickhouse: ClickHouseClient) {
  return readEventPage({
    clickhouse,
    gameId: 1,
    from,
    to,
    includeDevData: false,
    includeProps: false,
    limit: 10,
  })
}

function base64(value: string) {
  return Buffer.from(value).toString('base64url')
}

describe('Event cursor', () => {
  it('should round-trip a cursor', () => {
    const cursor = { createdAt: '2026-01-01 00:00:00.000', id: 'abc-123' }
    expect(decodeEventCursor(encodeEventCursor(cursor))).toStrictEqual(cursor)
  })

  it('should reject malformed cursors', () => {
    expect(decodeEventCursor('not-a-cursor')).toBeNull()
    expect(decodeEventCursor(base64('{"id":1}'))).toBeNull()
    expect(decodeEventCursor(base64('["only-one"]'))).toBeNull()
    expect(decodeEventCursor(base64('[1,2]'))).toBeNull()
    expect(decodeEventCursor(base64('["2026-01-01 00:00:00.000",""]'))).toBeNull()
    expect(decodeEventCursor(base64('["not-a-date","abc"]'))).toBeNull()
  })
})

function buildEvent(id: string, propBytes: number): RawEvent {
  return {
    id,
    name: 'Level completed',
    playerAliasId: 1,
    devBuild: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    props: [{ key: 'data', value: 'x'.repeat(propBytes) }],
  }
}

function buildCursor(id: string) {
  return { createdAt: '2026-01-01 00:00:00.000', id }
}

describe('capEventPage', () => {
  it('should trim a page that would exceed the byte cap', () => {
    const events = Array.from({ length: 8 }, (_, idx) => buildEvent(`event-${idx}`, 1_000_000))
    const cursors = events.map((event) => buildCursor(event.id))

    const page = capEventPage(events, cursors, 8)

    expect(page.events.length).toBeGreaterThan(1)
    expect(page.events.length).toBeLessThan(events.length)
    expect(Buffer.byteLength(JSON.stringify(page.events))).toBeLessThanOrEqual(MAX_PAGE_BYTES)
    expect(page.nextCursor).not.toBeNull()
    expect(decodeEventCursor(page.nextCursor!)?.id).toBe(page.events.at(-1)!.id)
  })

  it('should always return at least one event, even when it alone breaks the cap', () => {
    const events = [buildEvent('huge', MAX_PAGE_BYTES)]
    const cursors = [buildCursor('huge')]

    const page = capEventPage(events, cursors, 8)

    expect(page.events).toHaveLength(1)
    // nothing was trimmed, so the caller is at the end of the feed
    expect(page.nextCursor).toBeNull()
  })

  it('should hand out a cursor only when the page is full', () => {
    const events = [buildEvent('a', 10), buildEvent('b', 10)]
    const cursors = events.map((event) => buildCursor(event.id))

    expect(capEventPage(events, cursors, 10).nextCursor).toBeNull()

    const fullPage = capEventPage(events, cursors, 2)
    expect(decodeEventCursor(fullPage.nextCursor!)?.id).toBe('b')
  })
})

describe('readEventPage', () => {
  it('should run a query with the resource limits applied', async () => {
    const json = vi.fn().mockResolvedValue([])
    const query = vi.fn().mockResolvedValue({ json })

    await readPage(fakeClickhouse(query))

    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        clickhouse_settings: CLICKHOUSE_QUERY_SETTINGS,
        format: 'JSONEachRow',
      }),
    )
  })

  it('should turn a resource limit breach into a clear error', async () => {
    const error = new ClickHouseError({
      message: 'Timeout exceeded: elapsed 30 seconds',
      code: '159',
      type: 'TIMEOUT_EXCEEDED',
    })
    const query = vi.fn().mockRejectedValue(error)

    await expect(readPage(fakeClickhouse(query))).rejects.toBeInstanceOf(QueryLimitError)
  })

  it('should pass through other ClickHouse errors untouched', async () => {
    const error = new ClickHouseError({
      message: 'Unknown table',
      code: '60',
      type: 'UNKNOWN_TABLE',
    })
    const query = vi.fn().mockRejectedValue(error)

    await expect(readPage(fakeClickhouse(query))).rejects.toBe(error)
  })

  it('should append event props and paginate when includeProps is true', async () => {
    const [, game] = await createOrganisationAndGame()
    const player = await new PlayerFactory([game]).one()
    await em.persist(player).flush()

    const start = new Date('2026-01-01T00:00:00.000Z')
    const events = await new EventFactory([player])
      .state((_event, idx) => ({ name: 'Level "completed"', createdAt: addHours(start, idx) }))
      .many(3)

    events[0].setProps([new Prop('level', '3'), new Prop('name', 'hero')])
    events[1].setProps([new Prop('score', '100')])
    events[2].setProps([])

    const insertableEvents = events.map((event) => event.toInsertable())
    await clickhouse.insert({
      table: 'events',
      values: insertableEvents,
      format: 'JSONEachRow',
    })
    await clickhouse.insert({
      table: 'event_props',
      values: events.flatMap((event) => event.getInsertableProps()),
      format: 'JSONEachRow',
    })

    const propObjectsByEventId = await readEventProps({
      clickhouse,
      events: insertableEvents,
    })
    const expectedEvents = events.map((event) => ({
      id: event.id,
      name: event.name,
      playerAliasId: event.playerAlias.id,
      devBuild: false,
      createdAt: event.createdAt.toISOString(),
      props: (propObjectsByEventId.get(event.id) ?? []).map((prop) => ({
        key: prop.key,
        value: prop.value,
      })),
    }))

    const page = await readEventPage({
      clickhouse,
      gameId: game.id,
      from: new Date('2025-12-31T00:00:00.000Z'),
      to: new Date('2026-01-31T00:00:00.000Z'),
      includeDevData: false,
      includeProps: true,
      limit: 10,
    })

    // full page: no next cursor, and each event keeps props as its last field.
    expect(page.nextCursor).toBeNull()
    expect(page.body).toBeTypeOf('string')
    const parsedBody = JSON.parse(page.body)
    expect(Object.keys(parsedBody)).toStrictEqual(['events', 'nextCursor'])
    expect(Object.keys(parsedBody.events[0])).toStrictEqual([
      'id',
      'name',
      'playerAliasId',
      'devBuild',
      'createdAt',
      'props',
    ])
    // parsed body equals the same events read as objects, with their prop order preserved.
    expect(parsedBody).toStrictEqual({ events: expectedEvents, nextCursor: page.nextCursor })

    const firstPage = await readEventPage({
      clickhouse,
      gameId: game.id,
      from: new Date('2025-12-31T00:00:00.000Z'),
      to: new Date('2026-01-31T00:00:00.000Z'),
      includeDevData: false,
      includeProps: true,
      limit: 2,
    })

    // limit 2 keeps the first two events and points nextCursor at the second.
    expect(firstPage.nextCursor).not.toBeNull()
    expect(decodeEventCursor(firstPage.nextCursor!)?.id).toBe(events[1].id)
    expect(JSON.parse(firstPage.body)).toStrictEqual({
      events: expectedEvents.slice(0, 2),
      nextCursor: firstPage.nextCursor,
    })
  })
})
