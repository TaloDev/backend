import bcrypt from 'bcrypt'
import assert from 'node:assert'
import type { PlayerAuthErrorCode } from '../../../entities/player-auth.js'
import type { APIRouteContext } from '../../../lib/routing/context.js'
import { APIKeyScope } from '../../../entities/api-key.js'
import { PlayerAuthActivityType } from '../../../entities/player-auth-activity.js'
import { throwPlayerAuthError } from '../../../lib/errors/throwPlayerAuthError.js'
import { apiRoute, withMiddleware } from '../../../lib/routing/router.js'
import {
  playerAliasHeaderSchema,
  playerHeaderSchema,
} from '../../../lib/validation/playerHeadersSchema.js'
import { sessionHeaderSchema } from '../../../lib/validation/sessionHeaderSchema.js'
import { requireScopes } from '../../../middleware/policy-middleware.js'
import { createPlayerAuthActivity, loadAliasWithAuth, withAliasAuth } from './common.js'
import { changePasswordDocs } from './docs.js'

async function recordFailedPasswordChange({
  ctx,
  aliasId,
  errorCode,
}: {
  ctx: APIRouteContext
  aliasId: number
  errorCode: PlayerAuthErrorCode
}) {
  return withAliasAuth({
    em: ctx.em,
    aliasId,
    unitOfWork: async (em, alias) => {
      createPlayerAuthActivity(
        ctx,
        alias.player,
        { type: PlayerAuthActivityType.CHANGE_PASSWORD_FAILED, extra: { errorCode } },
        em,
      )
    },
  })
}

export const changePasswordRoute = apiRoute({
  method: 'post',
  path: '/change_password',
  docs: changePasswordDocs,
  schema: (z) => ({
    headers: z.looseObject({
      'x-talo-player': playerHeaderSchema,
      'x-talo-alias': playerAliasHeaderSchema,
      'x-talo-session': sessionHeaderSchema,
    }),
    body: z.object({
      currentPassword: z.string().meta({ description: 'The current password of the player' }),
      newPassword: z.string().meta({ description: 'The new password for the player' }),
    }),
  }),
  middleware: withMiddleware(
    requireScopes([APIKeyScope.READ_PLAYERS, APIKeyScope.WRITE_PLAYERS]),
    loadAliasWithAuth,
  ),
  handler: async (ctx) => {
    const { currentPassword, newPassword } = ctx.state.validated.body
    const em = ctx.em

    const alias = ctx.state.alias
    if (!alias.player.auth) {
      return ctx.throw(400, 'Player does not have authentication')
    }

    const passwordMatches = await bcrypt.compare(currentPassword, alias.player.auth.password)
    if (!passwordMatches) {
      await recordFailedPasswordChange({ ctx, aliasId: alias.id, errorCode: 'INVALID_CREDENTIALS' })

      return throwPlayerAuthError({
        ctx,
        status: 403,
        message: 'Current password is incorrect',
        errorCode: 'INVALID_CREDENTIALS',
      })
    }

    const isSamePassword = await bcrypt.compare(newPassword, alias.player.auth.password)
    if (isSamePassword) {
      await recordFailedPasswordChange({
        ctx,
        aliasId: alias.id,
        errorCode: 'NEW_PASSWORD_MATCHES_CURRENT_PASSWORD',
      })

      return throwPlayerAuthError({
        ctx,
        status: 400,
        message: 'Please choose a different password',
        errorCode: 'NEW_PASSWORD_MATCHES_CURRENT_PASSWORD',
      })
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10)

    await withAliasAuth({
      em,
      aliasId: alias.id,
      unitOfWork: async (em, alias) => {
        assert(alias.player.auth)
        alias.player.auth.password = hashedPassword

        createPlayerAuthActivity(
          ctx,
          alias.player,
          { type: PlayerAuthActivityType.CHANGED_PASSWORD },
          em,
        )
      },
    })

    return {
      status: 204,
    }
  },
})
