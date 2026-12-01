import type { EntityManager } from '@mikro-orm/mysql'
import { MAX_KEY_LENGTH, MAX_VALUE_LENGTH } from '../../entities/prop.js'

export const MAX_LIVE_CONFIG_VALUE_LENGTH = 4096

// text holds 65535 bytes, utf8mb4 costs up to 4 per character
const TEXT_COLUMN_MAX_CHARS = Math.floor(65535 / 4)

const DEFAULT_MAX_ARRAY_LENGTH = 1000

// prop table names
export enum PropScope {
  PlayerProp = 'player_prop',
  LeaderboardEntryProp = 'leaderboard_entry_prop',
  GameFeedbackProp = 'game_feedback_prop',
  GameChannelProp = 'game_channel_prop',
  GameChannelStorageProp = 'game_channel_storage_prop',
  PlayerAliasSubscriptionProp = 'player_alias_subscription_prop',
  ScheduledGameConfigChange = 'scheduled_game_config_change',
  GameConfig = 'game_config',
  EventProp = 'event_prop',
}

// game config lives in a JSON column, event props in ClickHouse
const NO_COLUMN_SCOPES = new Set<PropScope>([PropScope.GameConfig, PropScope.EventProp])

type ColumnWidths = { key: number | null; value: number | null }

type PropLimit = { key: number; value: number }

const columnWidths = new Map<PropScope, ColumnWidths>()

export function maxArrayLength(): number {
  const limit = Number(process.env.PROP_MAX_ARRAY_LENGTH)
  return Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_MAX_ARRAY_LENGTH
}

// the scheduled change copies a config value into a text column, so that is the ceiling
export function maxLiveConfigValueLength(): number {
  const limit = Number(process.env.PROP_MAX_LIVE_CONFIG_VALUE_LENGTH)
  const valid = Number.isInteger(limit) && limit > 0 ? limit : MAX_LIVE_CONFIG_VALUE_LENGTH
  return Math.min(valid, TEXT_COLUMN_MAX_CHARS)
}

export async function resolvePropLimits(em: EntityManager) {
  const tables = Object.values(PropScope).filter((scope) => !NO_COLUMN_SCOPES.has(scope))
  const placeholders = tables.map(() => '?').join(', ')

  const rows = await em
    .getConnection()
    .execute<{ tbl: string; col: string; width: number | null }[]>(
      `select table_name as tbl, column_name as col, character_maximum_length as width
     from information_schema.columns
     where table_schema = database()
       and table_name in (${placeholders})
       and column_name in ('key', 'value')`,
      tables,
    )

  columnWidths.clear()

  for (const row of rows) {
    const scope = row.tbl as PropScope
    const widths = columnWidths.get(scope) ?? { key: null, value: null }
    widths[row.col as 'key' | 'value'] = row.width
    columnWidths.set(scope, widths)
  }

  const missing = tables.filter((scope) => !columnWidths.has(scope))
  if (missing.length > 0) {
    throw new Error(`No key/value columns found for ${missing.join(', ')}`)
  }
}

export function propLimits(scope: PropScope): PropLimit {
  if (scope === PropScope.GameConfig) {
    return {
      key: columnWidths.get(PropScope.ScheduledGameConfigChange)?.key ?? MAX_KEY_LENGTH,
      value: maxLiveConfigValueLength(),
    }
  }

  // event META_ props are copied onto player props, so they share that column
  const widths = columnWidths.get(scope === PropScope.EventProp ? PropScope.PlayerProp : scope)

  return {
    key: widths?.key ?? MAX_KEY_LENGTH,
    value: widths?.value ?? MAX_VALUE_LENGTH,
  }
}
