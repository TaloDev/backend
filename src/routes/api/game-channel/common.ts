import type { Next } from 'koa'
import {
  EntityManager,
  ForeignKeyConstraintViolationException,
  UniqueConstraintViolationException,
} from '@mikro-orm/mysql'
import GameChannel from '../../../entities/game-channel.js'
import PlayerAlias from '../../../entities/player-alias.js'
import { APIRouteContext } from '../../../lib/routing/context.js'
import { PlayerAliasRouteState } from '../../../middleware/player-alias-middleware.js'

type GameChannelRouteState = PlayerAliasRouteState & {
  channel: GameChannel
}

export async function loadChannel(ctx: APIRouteContext<GameChannelRouteState>, next: Next) {
  const { id } = ctx.params as { id: string }
  const em = ctx.em

  const channel = await em.repo(GameChannel).findOne(
    {
      id: Number(id),
      game: ctx.state.game,
    },
    {
      populate: ['members:ref'],
    },
  )

  if (!channel) {
    return ctx.throw(404, 'Channel not found')
  }

  ctx.state.channel = channel
  await next()
}

export function canModifyChannel(channel: GameChannel, alias: PlayerAlias) {
  return channel.owner?.id === alias.id
}

export async function joinChannel({
  em,
  wss,
  channel,
  playerAlias,
}: {
  em: EntityManager
  wss: APIRouteContext['wss']
  channel: GameChannel
  playerAlias: PlayerAlias
}) {
  if (channel.hasMember(playerAlias.id)) {
    return true
  }

  await channel.addMember({ socket: wss, playerAlias })

  try {
    await em.flush()
  } catch (err) {
    // a null refresh means the channel was deleted mid-request
    if (err instanceof ForeignKeyConstraintViolationException && !(await em.refresh(channel))) {
      return false
    }

    if (err instanceof UniqueConstraintViolationException) {
      return true
    }

    throw err
  }

  return true
}
