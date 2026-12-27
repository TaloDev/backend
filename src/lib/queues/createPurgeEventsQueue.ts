import { EntityManager } from '@mikro-orm/mysql'
import { getMikroORM } from '../../config/mikro-orm.config.js'
import Event from '../../entities/event.js'
import { GameActivityType } from '../../entities/game-activity.js'
import Game from '../../entities/game.js'
import User from '../../entities/user.js'
import createClickHouseClient from '../clickhouse/createClient.js'
import { purgeEvents } from '../clickhouse/purgeEvents.js'
import createGameActivity from '../logging/createGameActivity.js'
import createQueue from './createQueue.js'

export type PurgeEventsConfig = {
  gameId: number
  eventName: string
  userId: number
  cutoff: string
}

export async function processPurgeEventsJob({
  gameId,
  eventName,
  userId,
  cutoff,
}: PurgeEventsConfig) {
  const orm = await getMikroORM()
  const em = orm.em.fork() as EntityManager

  const game = await em.repo(Game).findOneOrFail({ id: gameId })
  const user = await em.repo(User).findOneOrFail({ id: userId }, { filters: false })

  const clickhouse = createClickHouseClient()
  try {
    const purged = await purgeEvents({ clickhouse, gameId, eventName, cutoff: new Date(cutoff) })

    if (purged === 0) {
      return
    }

    await Event.clearCatalogueCache(game)

    createGameActivity(em, {
      actor: user,
      game,
      type: GameActivityType.EVENTS_PURGED,
      extra: {
        eventName,
        count: purged,
        display: {
          'Event name': eventName,
          'Events deleted': purged,
        },
      },
    })

    await em.flush()
  } finally {
    await clickhouse.close()
  }
}

export function createPurgeEventsQueue() {
  return createQueue<PurgeEventsConfig>(
    'purge-events',
    async (job) => {
      await processPurgeEventsJob(job.data)
    },
    { workerOptions: { concurrency: 1 } },
  )
}
