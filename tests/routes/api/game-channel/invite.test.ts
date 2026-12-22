import request from 'supertest'
import { APIKeyScope } from '../../../../src/entities/api-key.js'
import GameChannel from '../../../../src/entities/game-channel.js'
import GameChannelFactory from '../../../fixtures/GameChannelFactory.js'
import PlayerFactory from '../../../fixtures/PlayerFactory.js'
import createAPIKeyAndToken from '../../../utils/createAPIKeyAndToken.js'
import createSocketIdentifyMessage from '../../../utils/createSocketIdentifyMessage.js'
import createTestSocket from '../../../utils/createTestSocket.js'

describe('Game channel API - invite', () => {
  it('should invite a player to a channel if the inviter is the owner', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const owner = await new PlayerFactory([apiKey.game]).one()
    const invitee = await new PlayerFactory([apiKey.game]).one()

    channel.owner = owner.aliases[0]
    await em.persist([channel, owner, invitee]).flush()

    await request(app)
      .post(`/v1/game-channels/${channel.id}/invite`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(owner.aliases[0].id))
      .send({ inviteeAliasId: invitee.aliases[0].id })
      .expect(204)
  })

  it('should not invite a player if the inviter is not the owner', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const nonOwner = await new PlayerFactory([apiKey.game]).one()
    const invitee = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, nonOwner, invitee]).flush()

    const res = await request(app)
      .post(`/v1/game-channels/${channel.id}/invite`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(nonOwner.aliases[0].id))
      .send({ inviteeAliasId: invitee.aliases[0].id })
      .expect(403)

    expect(res.body).toStrictEqual({
      message: 'This player is not the owner of the channel',
    })
  })

  it('should not invite if the scope is not valid', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const owner = await new PlayerFactory([apiKey.game]).one()
    const invitee = await new PlayerFactory([apiKey.game]).one()

    channel.owner = owner.aliases[0]
    await em.persist([channel, owner, invitee]).flush()

    await request(app)
      .post(`/v1/game-channels/${channel.id}/invite`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(owner.aliases[0].id))
      .send({ inviteeAliasId: invitee.aliases[0].id })
      .expect(403)
  })

  it('should not create an invite with an invalid alias', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    await em.persist(channel).flush()

    const res = await request(app)
      .post(`/v1/game-channels/${channel.id}/invite`)
      .send({ inviteeAliasId: 32144 })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', '32144')
      .expect(404)

    expect(res.body).toStrictEqual({
      message: 'Player not found',
    })
  })

  it('should not create an invite for a channel that does not exist', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const res = await request(app)
      .post('/v1/game-channels/54252/invite')
      .send({ inviteeAliasId: 32144 })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(404)

    expect(res.body).toStrictEqual({
      message: 'Channel not found',
    })
  })

  it('should not invite a player that does not exist', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const owner = await new PlayerFactory([apiKey.game]).one()

    channel.owner = owner.aliases[0]
    await em.persist([channel, owner]).flush()

    const res = await request(app)
      .post(`/v1/game-channels/${channel.id}/invite`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(owner.aliases[0].id))
      .send({ inviteeAliasId: 99999 })
      .expect(404)

    expect(res.body).toStrictEqual({
      message: 'Invitee not found',
    })
  })

  it('should not allow self-invites', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const owner = await new PlayerFactory([apiKey.game]).one()

    channel.owner = owner.aliases[0]
    await em.persist([channel, owner]).flush()

    const res = await request(app)
      .post(`/v1/game-channels/${channel.id}/invite`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(owner.aliases[0].id))
      .send({ inviteeAliasId: owner.aliases[0].id })
      .expect(400)

    expect(res.body).toStrictEqual({
      message: 'Players cannot invite themselves',
    })
  })

  it('should return 404 when the channel is deleted before the invitee insert', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const owner = await new PlayerFactory([apiKey.game]).one()
    const invitee = await new PlayerFactory([apiKey.game]).one()

    channel.owner = owner.aliases[0]
    await em.persist([channel, owner, invitee]).flush()

    const spy = vi
      .spyOn(GameChannel.prototype, 'addMember')
      .mockImplementationOnce(async function (this: GameChannel, args) {
        await em.getConnection().execute('delete from game_channel where id = ?', [channel.id])
        spy.mockRestore()
        return this.addMember(args)
      })

    try {
      const res = await request(app)
        .post(`/v1/game-channels/${channel.id}/invite`)
        .auth(token, { type: 'bearer' })
        .set('x-talo-alias', String(owner.aliases[0].id))
        .send({ inviteeAliasId: invitee.aliases[0].id })
        .expect(404)

      expect(res.body).toStrictEqual({
        message: 'Channel not found',
      })
    } finally {
      spy.mockRestore()
    }
  })

  it('should notify players in the channel when a new player is invited', async () => {
    const { identifyMessage, ticket, player, token } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()
    channel.owner = player.aliases[0]
    channel.members.add(player.aliases[0])

    const invitee = await new PlayerFactory([player.game]).one()
    await em.persist([channel, player, invitee]).flush()

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)
      await request(app)
        .post(`/v1/game-channels/${channel.id}/invite`)
        .auth(token, { type: 'bearer' })
        .set('x-talo-alias', String(player.aliases[0].id))
        .send({ inviteeAliasId: invitee.aliases[0].id })
        .expect(204)
      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.player-joined')
        expect(actual.data.channel.id).toBe(channel.id)
        expect(actual.data.playerAlias.id).toBe(invitee.aliases[0].id)
      })
    })
  })
})
