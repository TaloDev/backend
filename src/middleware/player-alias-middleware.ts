import type { FindOptions } from '@mikro-orm/mysql'
import { Next } from 'koa'
import PlayerAlias from '../entities/player-alias.js'
import { verifyClaimKey } from '../lib/auth/claim-key.js'
import { APIRouteContext } from '../lib/routing/context.js'

export type PlayerAliasRouteState = {
  alias: PlayerAlias
}

export function loadAliasWith<Excludes extends string = never>(options: {
  exclude?: FindOptions<PlayerAlias, never, never, Excludes>['exclude']
} = {}) {
  return async function loadAlias(ctx: APIRouteContext<PlayerAliasRouteState>, next: Next) {
    const playerAlias = await ctx.em.repo(PlayerAlias).findOne(
      {
        id: ctx.state.currentAliasId,
        player: {
          game: ctx.state.game,
        },
      },
      options.exclude
        ? ({ exclude: options.exclude } as FindOptions<PlayerAlias>)
        : undefined,
    )

    if (!playerAlias) {
      return ctx.throw(404, 'Player not found')
    }

    ctx.state.alias = playerAlias

    verifyClaimKey(ctx, playerAlias)

    await next()
  }
}

export const loadAlias = loadAliasWith()
