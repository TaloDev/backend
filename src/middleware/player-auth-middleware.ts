import { FilterQuery, Loaded } from '@mikro-orm/mysql'
import { Context, Next } from 'koa'
import PlayerAlias, { PlayerAliasService } from '../entities/player-alias.js'
import { validateSessionTokenJWT } from '../lib/auth/session-token.js'
import { throwPlayerAuthError } from '../lib/errors/throwPlayerAuthError.js'
import { APIRouteContext } from '../lib/routing/context.js'
import { isAPIRoute } from '../lib/routing/route-info.js'

type PlayerAliasPartial = Loaded<PlayerAlias, 'player.auth', 'id' | 'player.auth' | 'player.id'>

// routes that don't require a player identity
const PLAYER_AUTH_EXEMPT_PATHS = ['/v1/players/auth/refresh', '/v1/socket-tickets']

function isPlayerAuthExemptRoute(ctx: APIRouteContext) {
  return PLAYER_AUTH_EXEMPT_PATHS.includes(ctx.path)
}

export async function playerAuthMiddleware(ctx: APIRouteContext, next: Next) {
  if (
    isAPIRoute(ctx) &&
    (ctx.state.currentPlayerId || ctx.state.currentAliasId) &&
    !isPlayerAuthExemptRoute(ctx)
  ) {
    const conditions: FilterQuery<PlayerAlias>[] = [
      ctx.state.currentAliasId
        ? {
            id: ctx.state.currentAliasId as number,
          }
        : {},
      ctx.state.currentPlayerId
        ? {
            player: {
              id: ctx.state.currentPlayerId as string,
            },
          }
        : {},
    ].filter((x) => Object.keys(x).length > 0)

    const alias = await ctx.em
      .fork()
      .repo(PlayerAlias)
      .findOne(
        {
          $and: [
            {
              $or: conditions,
            },
            {
              service: PlayerAliasService.TALO,
              player: {
                game: ctx.state.game,
              },
            },
          ],
        },
        {
          populate: ['player.auth'],
          fields: ['id', 'player.id', 'player.auth'],
        },
      )

    if (alias) {
      await validateAuthSessionToken(ctx, alias)
    }
  }

  await next()
}

export async function validateAuthSessionToken(ctx: Context, alias: PlayerAliasPartial) {
  const sessionToken = ctx.headers['x-talo-session']
  if (!sessionToken) {
    return throwPlayerAuthError({
      ctx,
      status: 401,
      message: 'The x-talo-session header is required for this player',
      errorCode: 'MISSING_SESSION',
    })
  }

  const valid = await validateSessionTokenJWT({
    sessionToken: sessionToken as string,
    player: alias.player,
    playerId: ctx.state.currentPlayerId,
    aliasId: ctx.state.currentAliasId,
  })
  if (!valid) {
    return throwInvalidSessionError(ctx)
  }

  ctx.state.sessionPlayerId = alias.player.id
}

export function throwInvalidSessionError(ctx: Context): never {
  return throwPlayerAuthError({
    ctx,
    status: 401,
    message: 'The x-talo-session header is invalid',
    errorCode: 'INVALID_SESSION',
  })
}
