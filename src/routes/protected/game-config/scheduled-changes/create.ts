import { EntityManager } from '@mikro-orm/mysql'
import AdminAPIKey from '../../../../entities/admin-api-key.js'
import { GameActivityType } from '../../../../entities/game-activity.js'
import Game from '../../../../entities/game.js'
import ScheduledGameConfigChange from '../../../../entities/scheduled-game-config-change.js'
import User, { UserType } from '../../../../entities/user.js'
import createGameActivity from '../../../../lib/logging/createGameActivity.js'
import { PropScope } from '../../../../lib/props/propLimits.js'
import { applyPropsInOrder } from '../../../../lib/props/sanitiseProps.js'
import { protectedRoute, withMiddleware } from '../../../../lib/routing/router.js'
import { loadGame } from '../../../../middleware/game-middleware.js'
import { userTypeGate } from '../../../../middleware/policy-middleware.js'
import {
  createScheduledGameConfigChangesBodySchema,
  ScheduledGameConfigChangesData,
} from '../../../schemas/game-config/createScheduledGameConfigChangesBodySchema.js'
import { buildPropsError } from '../common.js'

function validateChanges(game: Game, data: ScheduledGameConfigChangesData) {
  // mirror the scheduled task so changes that would be rejected at apply time fail here instead
  const orderedChanges = [...data.changes].sort(
    (a, b) => new Date(a.applyAt).getTime() - new Date(b.applyAt).getTime(),
  )

  const { rejected } = applyPropsInOrder({
    prevProps: game.props,
    changes: orderedChanges,
    scope: PropScope.GameConfig,
  })

  return buildPropsError(rejected.flatMap((result) => result.reasons))
}

export async function createScheduledGameConfigChangesHandler({
  em,
  game,
  actor,
  data,
}: {
  em: EntityManager
  game: Game
  actor: User | AdminAPIKey
  data: ScheduledGameConfigChangesData
}) {
  const error = validateChanges(game, data)
  if (error) {
    return error
  }

  const changes = data.changes.map(
    (change) =>
      new ScheduledGameConfigChange(
        game,
        actor,
        change.key,
        change.value,
        new Date(change.applyAt),
      ),
  )

  em.persist(changes)

  createGameActivity(em, {
    actor,
    game,
    type: GameActivityType.GAME_PROPS_SCHEDULED_CHANGE_CREATED,
    extra: {
      display: {
        'Scheduled props': changes
          .map(
            (change) =>
              `${change.key}: ${change.value ?? '[deleted]'} at ${change.applyAt.toUTCString()}`,
          )
          .join(', '),
      },
    },
  })

  await em.flush()

  return {
    status: 200,
    body: {
      changes,
    },
  }
}

export const createScheduledChangeRoute = protectedRoute({
  method: 'post',
  path: '/scheduled-changes',
  schema: (z) => ({
    body: createScheduledGameConfigChangesBodySchema(z),
  }),
  middleware: withMiddleware(
    userTypeGate([UserType.ADMIN], 'schedule game config changes'),
    loadGame,
  ),
  handler: (ctx) =>
    createScheduledGameConfigChangesHandler({
      em: ctx.em,
      game: ctx.state.game,
      actor: ctx.state.user,
      data: ctx.state.validated.body,
    }),
})
