import type { EntityManager } from '@mikro-orm/mysql'
import type { Redis } from 'ioredis'
import type { Next } from 'koa'
import assert from 'node:assert'
import type { APIRouteContext } from '../../../lib/routing/context.js'
import APIKey from '../../../entities/api-key.js'
import Game from '../../../entities/game.js'
import PlayerAlias from '../../../entities/player-alias.js'
import PlayerAuthActivity, {
  PlayerAuthActivityType,
} from '../../../entities/player-auth-activity.js'
import PlayerAuth from '../../../entities/player-auth.js'
import Player from '../../../entities/player.js'
import { retryOnDeadlock } from '../../../lib/database/retryOnDeadlock.js'
import { buildPlayerAuthActivity } from '../../../lib/logging/buildPlayerAuthActivity.js'

const PASSWORD_RESET_CODE_TTL_SECONDS = 900 // 15 mins, same as the email

export type PlayerAuthRouteState = {
  alias: PlayerAlias
}

type AliasSession = {
  sessionKey: string | null
  sessionCreatedAt: Date | null
  lastSeenAt: Date
}

export async function loadAliasWithAuth(ctx: APIRouteContext<PlayerAuthRouteState>, next: Next) {
  const alias = await ctx.em.repo(PlayerAlias).findOne(
    {
      id: ctx.state.currentAliasId,
      player: {
        game: ctx.state.game,
      },
    },
    {
      populate: ['player.auth'],
    },
  )

  if (!alias) {
    return ctx.throw(404, `Player alias ${ctx.state.currentAliasId} not found`)
  }

  ctx.state.alias = alias

  await next()
}

export function getRedisAuthKey(alias: PlayerAlias) {
  return `player-auth:${alias.player.game.id}:verification:${alias.id}`
}

export function getPasswordResetPrefix(key: APIKey) {
  return `player-auth:${key.game.id}:password-reset:`
}

export function getRedisPasswordResetKey(key: APIKey, code: string) {
  return `${getPasswordResetPrefix(key)}${code}`
}

export function getRedisPasswordResetAliasKey(key: APIKey, aliasId: number) {
  return `player-auth:${key.game.id}:password-reset-alias:${aliasId}`
}

// the alias key holds the code, so each request replaces the previous code
// returns false if another alias holds this code
export async function storePasswordResetCode({
  redis,
  key,
  alias,
  code,
}: {
  redis: Redis
  key: APIKey
  alias: PlayerAlias
  code: string
}): Promise<boolean> {
  const stored = await redis.set(
    getRedisPasswordResetKey(key, code),
    alias.id,
    'EX',
    PASSWORD_RESET_CODE_TTL_SECONDS,
    'NX',
  )

  if (!stored) {
    return false
  }

  await redis.set(
    getRedisPasswordResetAliasKey(key, alias.id),
    code,
    'EX',
    PASSWORD_RESET_CODE_TTL_SECONDS,
  )

  return true
}

export function createPlayerAuthActivity(
  ctx: APIRouteContext,
  player: Player,
  data: { type: PlayerAuthActivityType; extra?: Record<string, unknown> },
  em: EntityManager = ctx.em,
): PlayerAuthActivity {
  return buildPlayerAuthActivity({
    em,
    player,
    type: data.type,
    ip: ctx.request.ip,
    userAgent: ctx.request.headers['user-agent'],
    extra: data.extra,
  })
}

export function sessionBuilder(alias: PlayerAlias, withRefresh = false) {
  assert(alias.player.auth)
  return alias.player.auth.createSession(alias, withRefresh)
}

export function readSession(alias: PlayerAlias): AliasSession {
  assert(alias.player.auth)

  return {
    sessionKey: alias.player.auth.sessionKey,
    sessionCreatedAt: alias.player.auth.sessionCreatedAt,
    lastSeenAt: alias.player.lastSeenAt,
  }
}

export function applySession(alias: PlayerAlias, session: AliasSession) {
  assert(alias.player.auth)

  alias.player.auth.sessionKey = session.sessionKey
  alias.player.auth.sessionCreatedAt = session.sessionCreatedAt
  alias.player.lastSeenAt = session.lastSeenAt
}

export function withAliasAuth<T>({
  em,
  aliasId,
  unitOfWork,
}: {
  em: EntityManager
  aliasId: number
  unitOfWork: (em: EntityManager, alias: PlayerAlias) => Promise<T>
}): Promise<T> {
  return retryOnDeadlock(async () => {
    const forkedEm = em.fork()
    const forkedAlias = await forkedEm
      .repo(PlayerAlias)
      .findOneOrFail({ id: aliasId }, { populate: ['player.auth', 'player.game'] })

    const result = await unitOfWork(forkedEm, forkedAlias)
    await forkedEm.flush()

    return result
  })
}

export async function isEmailTakenForGame(
  em: EntityManager,
  { email, game, excludePlayer }: { email: string; game: Game; excludePlayer?: Player },
): Promise<boolean> {
  const where: Record<string, unknown> = {
    email,
    player: { game },
  }
  if (excludePlayer) {
    where.player = { game, id: { $ne: excludePlayer.id } }
  }
  const existing = await em.repo(PlayerAuth).findOne(where)
  return existing !== null
}
