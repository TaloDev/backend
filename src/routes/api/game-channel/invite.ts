import { APIKeyScope } from '../../../entities/api-key.js'
import PlayerAlias from '../../../entities/player-alias.js'
import { apiRoute, withMiddleware } from '../../../lib/routing/router.js'
import { numericStringSchema } from '../../../lib/validation/numericStringSchema.js'
import { playerAliasHeaders } from '../../../lib/validation/playerHeadersSchema.js'
import { loadAlias } from '../../../middleware/player-alias-middleware.js'
import { requireScopes } from '../../../middleware/policy-middleware.js'
import { loadChannel, canModifyChannel, joinChannel } from './common.js'
import { inviteDocs } from './docs.js'

export const inviteRoute = apiRoute({
  method: 'post',
  path: '/:id/invite',
  docs: inviteDocs,
  schema: (z) => ({
    route: z.object({
      id: numericStringSchema.meta({ description: 'The ID of the channel' }),
    }),
    headers: playerAliasHeaders,
    body: z.object({
      inviteeAliasId: z.number().meta({ description: 'The ID of the player alias to invite' }),
    }),
  }),
  middleware: withMiddleware(
    requireScopes([APIKeyScope.WRITE_GAME_CHANNELS]),
    loadAlias,
    loadChannel,
  ),
  handler: async (ctx) => {
    const { inviteeAliasId } = ctx.state.validated.body
    const em = ctx.em
    const channel = ctx.state.channel

    if (!canModifyChannel(channel, ctx.state.alias)) {
      return ctx.throw(403, 'This player is not the owner of the channel')
    }

    const inviteeAlias = await em.repo(PlayerAlias).findOne({
      id: inviteeAliasId,
      player: {
        game: ctx.state.game,
      },
    })

    if (!inviteeAlias) {
      return ctx.throw(404, 'Invitee not found')
    }

    if (inviteeAlias.id === ctx.state.alias.id) {
      return ctx.throw(400, 'Players cannot invite themselves')
    }

    const joined = await joinChannel({
      em,
      wss: ctx.wss,
      channel,
      playerAlias: inviteeAlias,
    })

    if (!joined) {
      return ctx.throw(404, 'Channel not found')
    }

    return {
      status: 204,
    }
  },
})
