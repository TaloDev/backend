import { randText, randWord } from '@ngneat/falso'
import assert from 'node:assert'
import request from 'supertest'
import { APIKeyScope } from '../../../../src/entities/api-key.js'
import GameChannelStorageProp from '../../../../src/entities/game-channel-storage-prop.js'
import { maxArrayLength } from '../../../../src/lib/props/propLimits.js'
import GameChannelFactory from '../../../fixtures/GameChannelFactory.js'
import GameChannelStoragePropFactory from '../../../fixtures/GameChannelStoragePropFactory.js'
import PlayerFactory from '../../../fixtures/PlayerFactory.js'
import createAPIKeyAndToken from '../../../utils/createAPIKeyAndToken.js'
import createSocketIdentifyMessage from '../../../utils/createSocketIdentifyMessage.js'
import createTestSocket from '../../../utils/createTestSocket.js'

describe('Game channel API - update storage', () => {
  it('should create new storage props', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'score', value: '100' },
          { key: 'level', value: '5' },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(2)
    expect(res.body.deletedProps).toHaveLength(0)
    expect(res.body.failedProps).toHaveLength(0)

    const props = await em.repo(GameChannelStorageProp).find({ gameChannel: channel })
    expect(props).toHaveLength(2)

    const scoreProp = props.find((p) => p.key === 'score')
    assert(scoreProp)
    expect(scoreProp.value).toBe('100')
    expect(scoreProp.createdBy.id).toBe(player.aliases[0].id)
    expect(scoreProp.lastUpdatedBy.id).toBe(player.aliases[0].id)
  })

  it('should update existing storage props', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])

    const existingProp = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: 'score',
        value: '50',
        createdBy: player.aliases[0],
        lastUpdatedBy: player.aliases[0],
      }))
      .one()

    await em.persist([channel, existingProp]).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [{ key: 'score', value: '100' }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(1)
    expect(res.body.deletedProps).toHaveLength(0)
    expect(res.body.failedProps).toHaveLength(0)

    await em.refresh(existingProp)
    expect(existingProp.value).toBe('100')
    expect(existingProp.lastUpdatedBy.id).toBe(player.aliases[0].id)
  })

  it('should delete props when value is null', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])

    const existingProp = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: 'score',
        value: '50',
        createdBy: player.aliases[0],
        lastUpdatedBy: player.aliases[0],
      }))
      .one()

    await em.persist([channel, existingProp]).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [{ key: 'score', value: null }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(0)
    expect(res.body.deletedProps).toHaveLength(1)
    expect(res.body.failedProps).toHaveLength(0)

    const props = await em.repo(GameChannelStorageProp).find({
      key: 'score',
      gameChannel: channel,
    })
    expect(props).toHaveLength(0)
  })

  it('should reject props where the key is greater than 128 characters', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          {
            key: randText({ charCount: 129 }),
            value: '100',
          },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.failedProps).toHaveLength(1)
    expect(res.body.failedProps[0].error).toBe('PROP_KEY_TOO_LONG')
  })

  it('should reject props with reserved keys', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({ props: [{ key: 'META_internal', value: '1' }] })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(0)
    expect(res.body.failedProps).toHaveLength(1)
    expect(res.body.failedProps[0].error).toBe('PROP_KEY_RESERVED')

    const props = await em.repo(GameChannelStorageProp).find({ gameChannel: channel })
    expect(props).toHaveLength(0)
  })

  it('should reject props where the value is greater than 512 characters', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          {
            key: 'description',
            value: randText({ charCount: 513 }),
          },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.failedProps).toHaveLength(1)
    expect(res.body.failedProps[0].error).toBe('PROP_VALUE_TOO_LONG')
  })

  it('should require props to be an array', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: {
          score: '100',
        },
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(400)

    expect(res.body).toStrictEqual({ errors: { props: ['Props must be an array'] } })
  })

  it('should verify props are cached in redis', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [{ key: 'score', value: '100' }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    const cachedValue = await redis.get(GameChannelStorageProp.getRedisKey(channel.id, 'score'))
    assert(cachedValue)
    const parsedValue = JSON.parse(cachedValue)
    expect(parsedValue.value).toBe('100')
  })

  it('should require the player to be a member of the channel', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist([channel, player]).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [{ key: 'score', value: '100' }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(403)

    expect(res.body).toStrictEqual({ message: 'This player is not a member of the channel' })
  })

  it('should notify players in the channel when storage props are updated', async () => {
    const { identifyMessage, ticket, player, token } = await createSocketIdentifyMessage([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.READ_GAME_CHANNELS,
      APIKeyScope.WRITE_GAME_CHANNELS,
    ])

    const channel = await new GameChannelFactory(player.game).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    await createTestSocket(`/?ticket=${ticket}`, async (client) => {
      await client.identify(identifyMessage)
      await request(app)
        .put(`/v1/game-channels/${channel.id}/storage`)
        .send({
          props: [{ key: 'score', value: '100' }],
        })
        .auth(token, { type: 'bearer' })
        .set('x-talo-alias', String(player.aliases[0].id))
        .expect(200)
      await client.expectJson((actual) => {
        expect(actual.res).toBe('v1.channels.storage.updated')
        expect(actual.data.channel.id).toBe(channel.id)
        expect(actual.data.upsertedProps).toHaveLength(1)
        expect(actual.data.deletedProps).toHaveLength(0)
      })
    })
  })

  it('should not update storage props if the scope is not valid', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [{ key: 'score', value: '100' }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(403)
  })

  it('should return a 404 if the channel does not exist', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const res = await request(app)
      .put('/v1/game-channels/999999/storage')
      .send({
        props: [{ key: 'score', value: '100' }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(404)

    expect(res.body).toStrictEqual({ message: 'Channel not found' })
  })

  it('should return a 404 if the player does not exist', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])
    const channel = await new GameChannelFactory(apiKey.game).one()
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [{ key: 'score', value: '100' }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', '999999')
      .expect(404)

    expect(res.body).toStrictEqual({ message: 'Player not found' })
  })

  it('should deduplicate prop array values', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'items[]', value: 'sword' },
          { key: 'items[]', value: 'sword' },
          { key: 'items[]', value: 'shield' },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(2)
    expect(res.body.failedProps).toHaveLength(0)

    const props = await em.repo(GameChannelStorageProp).find({ gameChannel: channel })
    expect(props).toHaveLength(2)
    expect(props.map((p) => p.value).sort()).toStrictEqual(['shield', 'sword'])
  })

  it('should create new array storage props', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'items[]', value: 'sword' },
          { key: 'items[]', value: 'shield' },
          { key: 'items[]', value: 'potion' },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(3)
    expect(res.body.deletedProps).toHaveLength(0)
    expect(res.body.failedProps).toHaveLength(0)

    const props = await em.repo(GameChannelStorageProp).find({ gameChannel: channel })
    expect(props).toHaveLength(3)
    expect(props.map((p) => p.value).sort()).toStrictEqual(['potion', 'shield', 'sword'])

    const cachedValue = await redis.get(GameChannelStorageProp.getRedisKey(channel.id, 'items[]'))
    assert(cachedValue)
    const parsed = JSON.parse(cachedValue)
    expect(parsed.key).toBe('items[]')
    expect(JSON.parse(parsed.value).sort()).toStrictEqual(['potion', 'shield', 'sword'])
  })

  it('should replace existing array props entirely when new values are provided', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])

    const existingProp1 = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: 'items[]',
        value: 'sword',
        createdBy: player.aliases[0],
        lastUpdatedBy: player.aliases[0],
      }))
      .one()
    const existingProp2 = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: 'items[]',
        value: 'shield',
        createdBy: player.aliases[0],
        lastUpdatedBy: player.aliases[0],
      }))
      .one()

    await em.persist([channel, existingProp1, existingProp2]).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'items[]', value: 'bow' },
          { key: 'items[]', value: 'arrow' },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(2)
    expect(res.body.deletedProps).toHaveLength(2)
    expect(res.body.failedProps).toHaveLength(0)

    const props = await em.repo(GameChannelStorageProp).find({ gameChannel: channel })
    expect(props).toHaveLength(2)
    expect(props.map((p) => p.value).sort()).toStrictEqual(['arrow', 'bow'])

    const cachedValue = await redis.get(GameChannelStorageProp.getRedisKey(channel.id, 'items[]'))
    assert(cachedValue)
    const parsed = JSON.parse(cachedValue)
    expect(parsed.key).toBe('items[]')
    expect(JSON.parse(parsed.value).sort()).toStrictEqual(['arrow', 'bow'])
  })

  it('should include all array prop items in upsertedProps and only removed items in deletedProps', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const firstRes = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'items[]', value: 'sword' },
          { key: 'items[]', value: 'shield' },
          { key: 'items[]', value: 'potion' },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(firstRes.body.upsertedProps).toHaveLength(3)
    expect(firstRes.body.upsertedProps.map((p: { value: string }) => p.value).sort()).toStrictEqual(
      ['potion', 'shield', 'sword'],
    )
    expect(firstRes.body.deletedProps).toHaveLength(0)

    const secondRes = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'items[]', value: 'sword' },
          { key: 'items[]', value: 'shield' },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(secondRes.body.upsertedProps).toHaveLength(2)
    expect(
      secondRes.body.upsertedProps.map((p: { value: string }) => p.value).sort(),
    ).toStrictEqual(['shield', 'sword'])
    expect(secondRes.body.deletedProps).toHaveLength(1)
    expect(secondRes.body.deletedProps[0].value).toBe('potion')
  })

  it('should preserve createdBy and createdAt for retained array prop values', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    const otherPlayer = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])

    const existingProp = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: 'items[]',
        value: 'sword',
        createdBy: otherPlayer.aliases[0],
        lastUpdatedBy: otherPlayer.aliases[0],
      }))
      .one()

    await em.persist([channel, existingProp]).flush()
    const originalCreatedAt = existingProp.createdAt

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'items[]', value: 'sword' }, // existing value — should be preserved
          { key: 'items[]', value: 'shield' }, // new value
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(2)
    expect(res.body.deletedProps).toHaveLength(0)
    expect(res.body.failedProps).toHaveLength(0)

    await em.refresh(existingProp)
    expect(existingProp.createdBy.id).toBe(otherPlayer.aliases[0].id)
    expect(existingProp.createdAt.getTime()).toBeCloseTo(originalCreatedAt.getTime(), -3)
    expect(existingProp.lastUpdatedBy.id).toBe(player.aliases[0].id)
  })

  it('should use the original creator for new values added to an existing array', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    const originalCreator = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])

    const existingProp = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: 'items[]',
        value: 'sword',
        createdBy: originalCreator.aliases[0],
        lastUpdatedBy: originalCreator.aliases[0],
      }))
      .one()
    await em.persist([channel, existingProp]).flush()

    await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'items[]', value: 'sword' },
          { key: 'items[]', value: 'shield' }, // new value
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    const newProp = await em
      .repo(GameChannelStorageProp)
      .findOne({ gameChannel: channel, key: 'items[]', value: 'shield' })

    assert(newProp)
    expect(newProp.createdBy.id).toBe(originalCreator.aliases[0].id)
    expect(newProp.lastUpdatedBy.id).toBe(player.aliases[0].id)
  })

  it('should delete all array prop rows when all values are null', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])

    const existingProp1 = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: 'items[]',
        value: 'sword',
        createdBy: player.aliases[0],
        lastUpdatedBy: player.aliases[0],
      }))
      .one()
    const existingProp2 = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: 'items[]',
        value: 'shield',
        createdBy: player.aliases[0],
        lastUpdatedBy: player.aliases[0],
      }))
      .one()

    await em.persist([channel, existingProp1, existingProp2]).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [{ key: 'items[]', value: null }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(0)
    expect(res.body.deletedProps).toHaveLength(2)
    expect(res.body.failedProps).toHaveLength(0)

    const props = await em
      .repo(GameChannelStorageProp)
      .find({ gameChannel: channel, key: 'items[]' })
    expect(props).toHaveLength(0)

    const cachedValue = await redis.get(GameChannelStorageProp.getRedisKey(channel.id, 'items[]'))
    assert(cachedValue)
    expect(JSON.parse(cachedValue)).toBeNull()
  })

  it('should reject array props where the key exceeds the max length', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [{ key: `${randText({ charCount: 127 })}[]`, value: 'value' }],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.failedProps).toHaveLength(1)
    expect(res.body.failedProps[0].error).toMatch(/PROP_KEY_TOO_LONG/)
  })

  it('should reject array props where the array length exceeds the maximum', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: Array.from({ length: maxArrayLength() + 1 }, (_, i) => ({
          key: 'items[]',
          value: String(i),
        })),
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.failedProps).toHaveLength(1)
    expect(res.body.failedProps[0].key).toBe('items[]')
    expect(res.body.failedProps[0].error).toBe(`PROP_ARRAY_TOO_LONG`)
  })

  it('should reject array props where a value exceeds the max length', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'items[]', value: 'valid' },
          { key: 'items[]', value: randText({ charCount: 513 }) },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.failedProps).toHaveLength(1)
    expect(res.body.failedProps[0].key).toBe('items[]')
    expect(res.body.failedProps[0].error).toBe('PROP_VALUE_TOO_LONG')
    // no rows should have been created since the whole key failed
    const props = await em
      .repo(GameChannelStorageProp)
      .find({ gameChannel: channel, key: 'items[]' })
    expect(props).toHaveLength(0)
  })

  it('should accept an empty array of props', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])
    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(0)
    expect(res.body.deletedProps).toHaveLength(0)
    expect(res.body.failedProps).toHaveLength(0)
  })

  it('should reject profane storage props when blockPropsProfanity is enabled', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])
    apiKey.game.blockPropsProfanity = true
    await em.flush()

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'nickname', value: 'fuck' },
          { key: 'level', value: '5' },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(1)
    expect(res.body.upsertedProps[0].key).toBe('level')
    expect(res.body.failedProps).toEqual([
      {
        key: 'nickname',
        error: 'PROP_CONTAINS_PROFANITY',
        message: 'Prop value contains profanity',
      },
    ])
  })

  it('should allow profane storage props when blockPropsProfanity is disabled', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist(channel).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: 'nickname', value: 'fuck' },
          { key: 'level', value: '5' },
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(2)
    expect(res.body.failedProps).toHaveLength(0)
  })

  it('should handle mixed successes and failures when updating props', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.WRITE_GAME_CHANNELS])

    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])

    const existingProp = await new GameChannelStoragePropFactory(channel)
      .state(() => ({
        key: randWord(),
        value: '50',
        createdBy: player.aliases[0],
        lastUpdatedBy: player.aliases[0],
      }))
      .one()

    await em.persist([channel, existingProp]).flush()

    const res = await request(app)
      .put(`/v1/game-channels/${channel.id}/storage`)
      .send({
        props: [
          { key: existingProp.key, value: randText({ charCount: 513 }) }, // will fail - value too long
          { key: 'score', value: '100' }, // will succeed
          { key: randText({ charCount: 129 }), value: '200' }, // will fail - key too long
          { key: 'description', value: randText({ charCount: 513 }) }, // will fail - value too long
        ],
      })
      .auth(token, { type: 'bearer' })
      .set('x-talo-alias', String(player.aliases[0].id))
      .expect(200)

    expect(res.body.upsertedProps).toHaveLength(1)
    expect(res.body.deletedProps).toHaveLength(0)

    expect(res.body.failedProps).toHaveLength(3)
    expect(res.body.failedProps[0].error).toBe('PROP_VALUE_TOO_LONG')
    expect(res.body.failedProps[1].error).toBe('PROP_KEY_TOO_LONG')
    expect(res.body.failedProps[2].error).toBe('PROP_VALUE_TOO_LONG')

    await em.refresh(existingProp)
    expect(existingProp.value).toBe('50') // should remain unchanged
  })
})
