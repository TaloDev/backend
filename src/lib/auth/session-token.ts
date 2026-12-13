import type Player from '../../entities/player.js'
import { verify } from './jwt.js'

export type SessionPayload = { playerId: string; aliasId: number }

export async function validateSessionTokenJWT({
  sessionToken,
  player,
  playerId,
  aliasId,
}: {
  sessionToken: string
  player: Pick<Player, 'auth'>
  playerId: string
  aliasId: number
}) {
  if (!player.auth?.sessionKey) {
    return false
  }

  try {
    const payload = await verify<SessionPayload>(sessionToken, player.auth.sessionKey)

    return payload.playerId === playerId && payload.aliasId === aliasId
  } catch {
    return false
  }
}
