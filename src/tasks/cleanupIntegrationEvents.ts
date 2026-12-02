import { EntityClass, EntityManager } from '@mikro-orm/mysql'
import { subDays } from 'date-fns'
import { getMikroORM } from '../config/mikro-orm.config.js'
import GameCenterIntegrationEvent from '../entities/game-center-integration-event.js'
import GooglePlayGamesIntegrationEvent from '../entities/google-play-games-integration-event.js'
import SteamworksIntegrationEvent from '../entities/steamworks-integration-event.js'

const RETENTION_DAYS = 30
export const BATCH_SIZE = 1_000

type CleanupTarget = {
  label: string
  entity: EntityClass<{ id: number; createdAt: Date }>
}

async function deleteExpiredEvents(em: EntityManager, target: CleanupTarget, cutoff: Date) {
  let deleted = 0

  for (;;) {
    const rows = await em
      .repo(target.entity)
      .find(
        { createdAt: { $lt: cutoff } },
        { fields: ['id'], limit: BATCH_SIZE, orderBy: { id: 'asc' } },
      )

    if (rows.length > 0) {
      deleted += await em
        .repo(target.entity)
        .nativeDelete({ id: { $in: rows.map((row) => row.id) } })
    }

    if (rows.length < BATCH_SIZE) {
      return deleted
    }
  }
}

export async function cleanupIntegrationEvents() {
  const startTime = performance.now()

  const orm = await getMikroORM()
  const em = orm.em.fork() as EntityManager
  const cutoff = subDays(new Date(), RETENTION_DAYS)

  const targets: CleanupTarget[] = [
    { label: 'Steamworks', entity: SteamworksIntegrationEvent },
    { label: 'Google Play Games', entity: GooglePlayGamesIntegrationEvent },
    { label: 'Game Center', entity: GameCenterIntegrationEvent },
  ]

  const counts: number[] = []
  for (const target of targets) {
    counts.push(await deleteExpiredEvents(em, target, cutoff))
  }

  const timeTakenSec = (performance.now() - startTime) / 1000

  const parts: string[] = []
  targets.forEach((target, index) => {
    const count = counts[index]
    if (count > 0) {
      const suffix = count === 1 ? 'event' : 'events'
      parts.push(`${count} ${target.label} ${suffix}`)
    }
  })

  if (parts.length > 0) {
    const formatter = new Intl.ListFormat('en', {
      style: 'long',
      type: 'conjunction',
    })

    const listString = formatter.format(parts)
    console.info(`Cleaned up ${listString} in ${timeTakenSec.toFixed(2)}s`)
  }
}
