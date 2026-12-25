import { ClickHouseClient } from '@clickhouse/client'
import Prop from '../../entities/prop.js'
import { formatDateForClickHouse } from './formatDateTime.js'
import { runLimitedQuery, runLimitedTextQuery } from './runLimitedQuery.js'

type EventPropRow = {
  event_id: string
  props: [string, string][]
}

type EventForProps = {
  id: string
  game_id: number
  created_at: string
}

// Props share their event's created_at, so bound the scan to the page's time
// range and id set instead of reading every prop for the game.
function eventPropsFilter(events: EventForProps[]) {
  const times = events.map((event) => new Date(event.created_at).getTime())

  return {
    where: `game_id IN {gameIds:Array(UInt32)}
        AND created_at >= {start:DateTime64(3)}
        AND created_at <= {end:DateTime64(3)}
        AND event_id IN {eventIds:Array(String)}`,
    params: {
      gameIds: Array.from(new Set(events.map((event) => event.game_id))),
      start: formatDateForClickHouse(new Date(Math.min(...times))),
      end: formatDateForClickHouse(new Date(Math.max(...times))),
      eventIds: events.map((event) => event.id),
    },
  }
}

export async function readEventProps({
  clickhouse,
  events,
}: {
  clickhouse: ClickHouseClient
  events: EventForProps[]
}): Promise<Map<string, Prop[]>> {
  if (events.length === 0) {
    return new Map()
  }

  const { where, params } = eventPropsFilter(events)

  const rows = await runLimitedQuery<EventPropRow>({
    clickhouse,
    query: `
      SELECT event_id, arraySort(groupArray((prop_key, prop_value))) AS props
      FROM event_props
      WHERE ${where}
      GROUP BY event_id
    `,
    params,
  })

  const propsByEventId = new Map<string, Prop[]>()
  for (const row of rows) {
    propsByEventId.set(
      row.event_id,
      row.props.map(([key, value]) => new Prop(key, value)),
    )
  }

  return propsByEventId
}

export async function readEventPropsJson({
  clickhouse,
  events,
}: {
  clickhouse: ClickHouseClient
  events: EventForProps[]
}): Promise<Map<string, string>> {
  if (events.length === 0) {
    return new Map()
  }

  const { where, params } = eventPropsFilter(events)

  const text = await runLimitedTextQuery({
    clickhouse,
    query: `
      SELECT
        event_id,
        toJSONString(
          arrayMap(
            p -> map('key', p.1, 'value', p.2),
            arraySort(groupArray((prop_key, prop_value)))
          )
        ) AS props_json
      FROM event_props
      WHERE ${where}
      GROUP BY event_id
    `,
    params,
  })

  const propsJsonByEventId = new Map<string, string>()
  for (const line of text.split('\n')) {
    if (!line) {
      continue
    }

    const tab = line.indexOf('\t')
    if (tab === -1) {
      continue
    }

    propsJsonByEventId.set(line.slice(0, tab), line.slice(tab + 1))
  }

  return propsJsonByEventId
}
