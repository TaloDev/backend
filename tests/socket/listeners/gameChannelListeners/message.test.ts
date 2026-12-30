import { APIKeyScope } from '../../../../src/entities/api-key.js'
import GameChannel from '../../../../src/entities/game-channel.js'
import PlayerAlias from '../../../../src/entities/player-alias.js'
import { clearMemoryCache } from '../../../../src/socket/memoryCache.js'
import GameChannelFactory from '../../../fixtures/GameChannelFactory.js'
import PlayerFactory from '../../../fixtures/PlayerFactory.js'
import createAPIKeyAndToken from '../../../utils/createAPIKeyAndToken.js'
import createSocketIdentifyMessage, {
  persistTestSocketTicket,
} from '../../../utils/createSocketIdentifyMessage.js'
import createTestSocket, { createTestClient } from '../../../utils/createTestSocket.js'

describe('Game channel listeners - message', () => {
  it('should successfully send a message', async () => {
    const { identifyMessage, ticket, player } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()
    channel.members.add(player.aliases[0])

    await em.persist(channel).flush()

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)
      client.sendJson({
        req: 'v1.channels.message',
        data: {
          channel: {
            id: channel.id,
          },
          message: 'Hello world',
        },
      })
      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.message')
        expect(actual.data.channel.id).toBe(channel.id)
        expect(actual.data.message).toBe('Hello world')
        expect(actual.data.playerAlias.id).toBe(player.aliases[0].id)
      })
    })
  })

  it('should receive an error if the player is not in the channel', async () => {
    const { identifyMessage, ticket, player } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()

    await em.persist(channel).flush()

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)
      client.sendJson({
        req: 'v1.channels.message',
        data: {
          channel: {
            id: channel.id,
          },
          message: 'Hello world',
        },
      })
      await client.expectJsonToStrictEqual({
        res: 'v1.error',
        data: {
          req: 'v1.channels.message',
          message: 'An error occurred while processing the message',
          errorCode: 'LISTENER_ERROR',
          cause: 'Player not in channel',
        },
      })
    })
  })

  it('should correctly use the cached empty members list', async () => {
    const { identifyMessage, ticket, player } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()

    await em.persist(channel).flush()

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)

      const messagePayload = {
        req: 'v1.channels.message',
        data: { channel: { id: channel.id }, message: 'Hello world' },
      }
      const expectedError = {
        res: 'v1.error',
        data: {
          req: 'v1.channels.message',
          message: 'An error occurred while processing the message',
          errorCode: 'LISTENER_ERROR',
          cause: 'Player not in channel',
        },
      }

      // first request populates the empty members cache
      client.sendJson(messagePayload)
      await client.expectJsonToStrictEqual(expectedError)

      // second request hits the cached empty members list
      client.sendJson(messagePayload)
      await client.expectJsonToStrictEqual(expectedError)
    })
  })

  it('should successfully send a message using cached channel data', async () => {
    const { identifyMessage, ticket, player } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()
    channel.members.add(player.aliases[0])

    await em.persist(channel).flush()

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)

      // first message populates the existence, members, and data caches
      client.sendJson({
        req: 'v1.channels.message',
        data: { channel: { id: channel.id }, message: 'first' },
      })
      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.message')
      })

      // second message hits all three cached paths
      client.sendJson({
        req: 'v1.channels.message',
        data: { channel: { id: channel.id }, message: 'second' },
      })
      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.message')
        expect(actual.data.channel.id).toBe(channel.id)
        expect(actual.data.message).toBe('second')
        expect(actual.data.playerAlias.id).toBe(player.aliases[0].id)
      })
    })
  })

  it('should serve repeat messages from the memory cache', async () => {
    const { identifyMessage, ticket, player } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()
    channel.members.add(player.aliases[0])

    await em.persist(channel).flush()

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)

      // first message populates the memory cache
      client.sendJson({
        req: 'v1.channels.message',
        data: { channel: { id: channel.id }, message: 'first' },
      })
      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.message')
      })

      // the second message is served from the memory cache
      client.sendJson({
        req: 'v1.channels.message',
        data: { channel: { id: channel.id }, message: 'second' },
      })
      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.message')
        expect(actual.data.channel).toMatchObject({ id: channel.id, name: channel.name })
        expect(actual.data.message).toBe('second')
        expect(actual.data.playerAlias.id).toBe(player.aliases[0].id)
      })
    })
  })

  it('should read the channel and alias from redis when the keys are already cached', async () => {
    const { identifyMessage, ticket, player } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    // the loaders read redis first and fall back to the db, so seeding these keys puts the
    // message through the redis path instead of a query
    const keys = {
      existence: GameChannel.getSocketExistenceKey(channel.id),
      members: GameChannel.getSocketMembersKey(channel.id),
      data: GameChannel.getSocketDataKey(channel.id),
      alias: PlayerAlias.getSocketDataKey(player.aliases[0].id),
    }

    await redis.set(keys.existence, '1', 'EX', 600)
    await redis.set(keys.members, String(player.aliases[0].id), 'EX', 600)
    await redis.set(keys.data, JSON.stringify(channel.toJSON()), 'EX', 600)
    await redis.set(keys.alias, JSON.stringify(player.aliases[0].toJSON()), 'EX', 600)

    // the memory cache sits in front of redis, so clear it to make the loaders read those keys
    for (const key of Object.values(keys)) {
      clearMemoryCache(key)
    }

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)

      client.sendJson({
        req: 'v1.channels.message',
        data: { channel: { id: channel.id }, message: 'Hello world' },
      })

      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.message')
        expect(actual.data.channel.id).toBe(channel.id)
        expect(actual.data.message).toBe('Hello world')
        expect(actual.data.playerAlias.id).toBe(player.aliases[0].id)
      })
    })
  })

  it('should reject a message when the cached member list is empty', async () => {
    const { identifyMessage, ticket, player } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const existenceKey = GameChannel.getSocketExistenceKey(channel.id)
    const membersKey = GameChannel.getSocketMembersKey(channel.id)

    await redis.set(existenceKey, '1', 'EX', 600)
    // a channel with no members is stored as an empty string
    await redis.set(membersKey, '', 'EX', 600)

    clearMemoryCache(existenceKey)
    clearMemoryCache(membersKey)

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)

      client.sendJson({
        req: 'v1.channels.message',
        data: { channel: { id: channel.id }, message: 'Hello world' },
      })

      await client.expectJsonToStrictEqual({
        res: 'v1.error',
        data: {
          req: 'v1.channels.message',
          message: 'An error occurred while processing the message',
          errorCode: 'LISTENER_ERROR',
          cause: 'Player not in channel',
        },
      })
    })
  })

  it('should pick up a new member after the members cache is cleared', async () => {
    const [apiKey] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])
    const playerA = await new PlayerFactory([apiKey.game]).one()
    const playerB = await new PlayerFactory([apiKey.game]).one()
    await em.persist([playerA, playerB]).flush()

    const channel = await new GameChannelFactory(apiKey.game).one()
    channel.members.add(playerA.aliases[0])
    await em.persist(channel).flush()

    const ticketA = await persistTestSocketTicket(apiKey, playerA)
    const ticketB = await persistTestSocketTicket(apiKey, playerB)

    await createTestSocket(`/?ticket=${ticketA.ticket}`, async (clientA, wss, port) => {
      await clientA.identify(ticketA.identifyMessage)
      const clientB = await createTestClient(port, `/?ticket=${ticketB.ticket}`)
      await clientB.identify(ticketB.identifyMessage)

      const messagePayload = {
        req: 'v1.channels.message',
        data: { channel: { id: channel.id }, message: 'Hello world' },
      }

      // A's message populates the members cache without B
      clientA.sendJson(messagePayload)
      await clientA.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.message')
      })

      // B joins the channel
      await channel.addMember({ socket: wss, playerAlias: playerB.aliases[0] })
      await em.flush()

      // the listener rejects anyone missing from the members it reads,
      // so this reply proves B is in the refreshed cache
      clientB.sendJson(messagePayload)
      await clientB.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.message')
        expect(actual.data.playerAlias.id).toBe(playerB.aliases[0].id)
      })
    })
  })

  it('should receive an error if the channel does not exist', async () => {
    const { identifyMessage, ticket } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)
      client.sendJson({
        req: 'v1.channels.message',
        data: {
          channel: {
            id: 999,
          },
          message: 'Hello world',
        },
      })
      await client.expectJsonToStrictEqual({
        res: 'v1.error',
        data: {
          req: 'v1.channels.message',
          message: 'An error occurred while processing the message',
          errorCode: 'LISTENER_ERROR',
          cause: 'Channel not found',
        },
      })
    })
  })
})
