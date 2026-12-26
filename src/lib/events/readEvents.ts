import { ClickHouseClient } from '@clickhouse/client'
import { z } from 'zod'
import type { ClickHouseEvent } from '../../entities/event.js'
import type Prop from '../../entities/prop.js'
import { eventCursorClause } from '../clickhouse/eventCursor.js'
import { eventRangeParams, eventRangeWhere } from '../clickhouse/eventRange.js'
import { readEventPropsJson } from '../clickhouse/readEventProps.js'
import { runLimitedQuery } from '../clickhouse/runLimitedQuery.js'
import { isValidDateString } from '../validation/dateRangeSchema.js'

// opaque keyset cursor over the (created_at, id) primary key order of `events`
type EventCursor = {
  createdAt: string
  id: string
}

export type RawEvent = {
  id: string
  name: string
  playerAliasId: number
  devBuild: boolean
  createdAt: string
  props?: Prop[]
}

type EventPage = {
  body: string
  nextCursor: string | null
}

// 2000 events with many props can serialise to tens of MB, which can
// easily bloat the response size and memory use.
export const MAX_PAGE_BYTES = 5 * 1024 * 1024

const cursorPayloadSchema = z.tuple([z.string().refine(isValidDateString), z.string().min(1)])

export function encodeEventCursor(cursor: EventCursor): string {
  return Buffer.from(JSON.stringify([cursor.createdAt, cursor.id])).toString('base64url')
}

export function decodeEventCursor(value: string): EventCursor | null {
  try {
    const decoded = Buffer.from(value, 'base64url').toString('utf8')
    const parsed = cursorPayloadSchema.safeParse(JSON.parse(decoded))
    if (!parsed.success) {
      return null
    }

    const [createdAt, id] = parsed.data
    return { createdAt, id }
  } catch {
    return null
  }
}

// One page of the raw event feed, oldest first. Keyset paginated on
// (created_at, id) so a page never re-reads the rows before it.
export async function readEventPage({
  clickhouse,
  gameId,
  from,
  to,
  includeDevData,
  includeProps,
  limit,
  cursor,
}: {
  clickhouse: ClickHouseClient
  gameId: number
  from: Date
  to: Date
  includeDevData: boolean
  includeProps: boolean
  limit: number
  cursor?: EventCursor | null
}): Promise<EventPage> {
  const params = {
    ...eventRangeParams({ gameId, from, to }),
    limit,
    ...(cursor ? { cursorCreatedAt: cursor.createdAt, cursorId: cursor.id } : {}),
  }

  let query = `
    SELECT id, name, game_id, player_alias_id, dev_build, created_at, updated_at
    FROM events
    WHERE ${eventRangeWhere(includeDevData)}
  `

  if (cursor) {
    query += ` AND ${eventCursorClause('{cursorCreatedAt:DateTime64(3)}', '{cursorId:String}')}`
  }

  query += `
    ORDER BY created_at ASC, id ASC
    LIMIT {limit:UInt32}
  `

  const rows = await runLimitedQuery<ClickHouseEvent>({ clickhouse, query, params })
  const cursors = rows.map((row) => ({ createdAt: row.created_at, id: row.id }))

  if (includeProps) {
    const propsJsonByEventId = await readEventPropsJson({ clickhouse, events: rows })
    const fragments = rows.map((row) => toEventFragment(row, propsJsonByEventId.get(row.id)))

    return capEventFragmentPage(fragments, cursors, limit)
  }

  const events = rows.map((row) => toRawEvent(row))
  const page = capEventPage(events, cursors, limit)

  return {
    body: JSON.stringify({ events: page.events, nextCursor: page.nextCursor }),
    nextCursor: page.nextCursor,
  }
}

function eventFields(row: ClickHouseEvent) {
  return {
    id: row.id,
    name: row.name,
    playerAliasId: Number(row.player_alias_id),
    devBuild: Boolean(row.dev_build),
    createdAt: new Date(row.created_at).toISOString(),
  }
}

function toRawEvent(row: ClickHouseEvent): RawEvent {
  return eventFields(row)
}

function toEventFragment(row: ClickHouseEvent, propsJson?: string): string {
  const base = JSON.stringify(eventFields(row))

  return `${base.slice(0, -1)},"props":${propsJson ?? '[]'}}`
}

function capItems<T>(
  items: T[],
  cursors: EventCursor[],
  limit: number,
  toFragment: (item: T) => string,
): { included: T[]; nextCursor: string | null } {
  const included: T[] = []
  let bytes = 0
  let truncated = false

  for (const item of items) {
    // + 1 for the separating comma, close enough for a soft cap
    const size = Buffer.byteLength(toFragment(item)) + 1

    // always include the first event, otherwise the cursor can't advance
    if (included.length > 0 && bytes + size > MAX_PAGE_BYTES) {
      truncated = true
      break
    }

    included.push(item)
    bytes += size
  }

  // fewer rows than the limit (with nothing dropped) means there are no more rows.
  // otherwise the next page starts after the last row we kept.
  const isLastPage = !truncated && items.length < limit
  const lastCursor = cursors[included.length - 1]
  const hasMore = !isLastPage && Boolean(lastCursor)
  const nextCursor = hasMore ? encodeEventCursor(lastCursor) : null

  return { included, nextCursor }
}

// Stop adding events once the next one would pass MAX_PAGE_BYTES.
// `nextCursor` points at the last kept event, so the next page starts after it.
export function capEventPage(
  events: RawEvent[],
  cursors: EventCursor[],
  limit: number,
): { events: RawEvent[]; nextCursor: string | null } {
  const { included, nextCursor } = capItems(events, cursors, limit, (event) =>
    JSON.stringify(event),
  )

  return {
    events: included,
    nextCursor,
  }
}

function capEventFragmentPage(
  fragments: string[],
  cursors: EventCursor[],
  limit: number,
): EventPage {
  const { included, nextCursor } = capItems(fragments, cursors, limit, (fragment) => fragment)
  const body = `{"events":[${included.join(',')}],"nextCursor":${JSON.stringify(nextCursor)}}`

  return {
    body,
    nextCursor,
  }
}
