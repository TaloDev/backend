import { z } from 'zod'
import { getGlobalQueue } from '../../../config/global-queues.js'
import { UserType } from '../../../entities/user.js'
import { countEventsToPurge } from '../../../lib/clickhouse/purgeEvents.js'
import { protectedRoute, withMiddleware } from '../../../lib/routing/router.js'
import { loadGame } from '../../../middleware/game-middleware.js'
import { userTypeGate } from '../../../middleware/policy-middleware.js'

export const purgeRoute = protectedRoute({
  method: 'delete',
  path: '/purge',
  schema: () => ({
    query: z.object({
      eventName: z.string().min(1),
    }),
  }),
  middleware: withMiddleware(userTypeGate([UserType.ADMIN], 'purge events'), loadGame),
  handler: async (ctx) => {
    const { eventName } = ctx.state.validated.query
    const cutoff = new Date()
    const count = await countEventsToPurge({
      clickhouse: ctx.clickhouse,
      gameId: ctx.state.game.id,
      eventName,
      cutoff,
    })

    await getGlobalQueue('purge-events').add('purge-events', {
      gameId: ctx.state.game.id,
      eventName,
      userId: ctx.state.user.id,
      cutoff: cutoff.toISOString(),
    })

    return {
      status: 200,
      body: {
        queued: true,
        count,
      },
    }
  },
})
