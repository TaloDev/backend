import type { EntityManager } from '@mikro-orm/mysql'
import type { Redis } from 'ioredis'
import { APIKeyScope } from '../../../entities/api-key.js'
import PlayerAlias from '../../../entities/player-alias.js'
import { PlayerAuthActivityType } from '../../../entities/player-auth-activity.js'
import { normaliseCode } from '../../../lib/auth/code.js'
import { buildPlayerAuthActivity } from '../../../lib/logging/buildPlayerAuthActivity.js'
import { apiRoute, withMiddleware } from '../../../lib/routing/router.js'
import { requireScopes } from '../../../middleware/policy-middleware.js'
import {
  applySession,
  getRedisAuthKey,
  readSession,
  withAliasAuth,
  sessionBuilder as defaultSessionBuilder,
} from './common.js'
import { verifyDocs } from './docs.js'

export async function verifyHandler({
  em,
  alias,
  code,
  redis,
  ip,
  userAgent,
  sessionBuilder = defaultSessionBuilder,
  selfService,
  withRefresh,
}: {
  em: EntityManager
  alias: PlayerAlias | null
  code: string
  redis: Redis
  ip: string
  userAgent?: string
  sessionBuilder?: (
    alias: PlayerAlias,
    withRefresh?: boolean,
  ) => Promise<{ sessionToken: string; refreshToken?: string }>
  selfService?: boolean
  withRefresh?: boolean
}) {
  if (!alias) {
    return {
      status: 403,
      body: { message: 'Player alias not found', errorCode: 'VERIFICATION_ALIAS_NOT_FOUND' },
    }
  }

  if (!alias.player.auth) {
    return { status: 400, body: { message: 'Player does not have authentication' } }
  }

  const redisCode = await redis.get(getRedisAuthKey(alias))

  if (!redisCode || normaliseCode(code) !== redisCode) {
    await withAliasAuth({
      em,
      aliasId: alias.id,
      unitOfWork: async (em, alias) => {
        buildPlayerAuthActivity({
          em,
          player: alias.player,
          type: PlayerAuthActivityType.VERIFICATION_FAILED,
          ip,
          userAgent,
          selfService,
        })
      },
    })

    return {
      status: 403,
      body: { message: 'Invalid code', errorCode: 'VERIFICATION_CODE_INVALID' },
    }
  }

  // if two verifies race, only the winner creates a session
  const deleted = await redis.del(getRedisAuthKey(alias))
  if (deleted !== 1) {
    return {
      status: 403,
      body: { message: 'Invalid code', errorCode: 'VERIFICATION_CODE_INVALID' },
    }
  }

  // the token is signed with the key, so the key is committed alongside it
  const { sessionToken, refreshToken } = await sessionBuilder(alias, withRefresh)
  const session = readSession(alias)

  await withAliasAuth({
    em,
    aliasId: alias.id,
    unitOfWork: async (em, alias) => {
      applySession(alias, session)

      buildPlayerAuthActivity({
        em,
        player: alias.player,
        type: PlayerAuthActivityType.LOGGED_IN,
        ip,
        userAgent,
        selfService,
      })
    },
  })

  const socketToken = selfService ? undefined : await alias.createSocketToken(redis)

  return {
    status: 200,
    body: { alias, sessionToken, refreshToken, socketToken },
  }
}

export const verifyRoute = apiRoute({
  method: 'post',
  path: '/verify',
  docs: verifyDocs,
  schema: (z) => ({
    body: z.object({
      aliasId: z.number().meta({ description: 'The ID of the alias to verify' }),
      code: z.string().meta({
        description: 'The verification code sent to the player (must be a string)',
      }),
      withRefresh: z.boolean().optional().meta({
        description:
          'When true, the response will include a refreshToken alongside a short-lived sessionToken',
      }),
    }),
  }),
  middleware: withMiddleware(requireScopes([APIKeyScope.READ_PLAYERS, APIKeyScope.WRITE_PLAYERS])),
  handler: async (ctx) => {
    const { aliasId, code, withRefresh } = ctx.state.validated.body
    const em = ctx.em

    const alias = await em.repo(PlayerAlias).findOne(
      {
        id: aliasId,
        player: { game: ctx.state.game },
      },
      { populate: ['player.auth'] },
    )

    return verifyHandler({
      em,
      alias,
      code,
      redis: ctx.redis,
      ip: ctx.request.ip,
      userAgent: ctx.request.headers['user-agent'],
      withRefresh,
    })
  },
})
