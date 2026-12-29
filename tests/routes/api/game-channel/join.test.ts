import { EntityManager, ForeignKeyConstraintViolationException } from '@mikro-orm/mysql'
import request from 'supertest'
import { APIKeyScope } from '../../../../src/entities/api-key.js'
import GameChannel from '../../../../src/entities/game-channel.js'
import GameChannelFactory from '../../../fixtures/GameChannelFactory.js'
import PlayerFactory from '../../../fixtures/PlayerFactory.js'
import createAPIKeyAndToken from '../../../utils/createAPIKeyAndToken.js'
import createSocketIdentifyMessage from '../../../utils/createSocketIdentifyMessage.js'
import createTestSocket from '../../../utils/createTestSocket.js'

describe('Game channel API - join', () => {
  it('should join a channel if the scope is valid', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const res = await request(app)
      .post(`/v1/game-channels/${channel.id}/join`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.channel.id).toBe(channel.id)
    expect(res.body.channel.memberCount).toBe(1)
  })

  it('should not join a channel if the scope is not valid', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    await request(app)
      .post(`/v1/game-channels/${channel.id}/join`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(403)
  })

  it('should join a channel even if the player is already subscribed to it', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .post(`/v1/game-channels/${channel.id}/join`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.channel.id).toBe(channel.id)
    expect(res.body.channel.memberCount).toBe(1)
  })

  it('should not join a channel with an invalid alias', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    await em.persist(channel).flush()

    const res = await request(app)
      .post(`/v1/game-channels/${channel.id}/join`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', '32144')
      .expect(404)

    expect(res.body).toStrictEqual({
      message: 'Player not found',
    })
  })

  it('should not join a channel that does not exist', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const res = await request(app)
      .post('/v1/game-channels/54252/join')
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(404)

    expect(res.body).toStrictEqual({
      message: 'Channel not found',
    })
  })

  it('should return 404 when the channel is deleted before the member insert', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const spy = vi
      .spyOn(GameChannel.prototype, 'addMember')
      .mockImplementationOnce(async function (this: GameChannel, args) {
        await em.getConnection().execute('delete from game_channel where id = ?', [channel.id])
        spy.mockRestore()
        return this.addMember(args)
      })

    try {
      const res = await request(app)
        .post(`/v1/game-channels/${channel.id}/join`)
        .auth(token, { type: 'bearer' })
        .set('x-talo-alias', String(player.aliases[0].id))
        .expect(404)

      expect(res.body).toStrictEqual({
        message: 'Channel not found',
      })
    } finally {
      spy.mockRestore()
    }
  })

  it('should rethrow the foreign key violation when the channel still exists', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const flushSpy = vi.spyOn(EntityManager.prototype, 'flush').mockImplementationOnce(async () => {
      throw new ForeignKeyConstraintViolationException(
        Object.assign(new Error('Foreign key constraint failed'), { errno: 1452 }),
      )
    })

    try {
      const res = await request(app)
        .post(`/v1/game-channels/${channel.id}/join`)
        .auth(token, { type: 'bearer' })
        .set('x-talo-alias', String(player.aliases[0].id))
        .expect(500)

      expect(res.body.message).toBe('Foreign key constraint failed')
    } finally {
      flushSpy.mockRestore()
    }

    expect(await em.refresh(channel)).not.toBeNull()
  })

  it('should return 200 when the membership row is inserted concurrently before the flush', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const spy = vi
      .spyOn(GameChannel.prototype, 'addMember')
      .mockImplementationOnce(async function (this: GameChannel, args) {
        const otherEm = em.fork()
        const otherChannel = await otherEm.repo(GameChannel).findOneOrFail(this.id)
        otherChannel.members.add(args.playerAlias)
        await otherEm.flush()

        spy.mockRestore()
        return this.addMember(args)
      })

    try {
      const res = await request(app)
        .post(`/v1/game-channels/${channel.id}/join`)
        .auth(token, { type: 'bearer' })
        .set('x-talo-alias', String(player.aliases[0].id))
        .expect(200)

      expect(res.body.channel.id).toBe(channel.id)
      expect(res.body.channel.memberCount).toBe(1)
    } finally {
      spy.mockRestore()
    }

    const joined = await em
      .fork()
      .repo(GameChannel)
      .findOneOrFail(channel.id, { populate: ['members'] })
    expect(joined.members.getIdentifiers()).toStrictEqual([player.aliases[0].id])
  })

  it('should notify players in the channel when a new player joins', async () => {
    const { identifyMessage, ticket, player, token } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()
    await em.persist([channel, player]).flush()

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)
      await request(app)
        .post(`/v1/game-channels/${channel.id}/join`)
        .auth(token, { type: 'bearer' })
        .set('x-talo-alias', String(player.aliases[0].id))
        .expect(200)
      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.player-joined')
        expect(actual.data.channel.id).toBe(channel.id)
        expect(actual.data.playerAlias.id).toBe(player.aliases[0].id)
      })
    })
  })

  it('should not join a private channel without authorization', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    channel.private = true
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const res = await request(app)
      .post(`/v1/game-channels/${channel.id}/join`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(403)

    expect(res.body).toStrictEqual({
      message: 'This channel is private',
    })
  })

  it('should clear the socket members key when a player joins', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const membersKey = GameChannel.getSocketMembersKey(channel.id)
    await redis.set(membersKey, String(player.aliases[0].id))

    await request(app)
      .post(`/v1/game-channels/${channel.id}/join`)
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(await redis.get(membersKey)).toBeNull()
  })

  it('should not join a channel if the id is not numeric', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const res = await request(app)
      .post('/v1/game-channels/abc/join')
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(400)

    expect(res.body).toStrictEqual({
      errors: {
        id: ['Invalid input: expected number, received NaN'],
      },
    })
  })
})
