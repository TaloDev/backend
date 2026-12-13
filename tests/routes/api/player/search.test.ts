import { Collection } from '@mikro-orm/mysql'
import request from 'supertest'
import { APIKeyScope } from '../../../../src/entities/api-key.js'
import PlayerGroupRule, {
  PlayerGroupRuleCastType,
  PlayerGroupRuleName,
} from '../../../../src/entities/player-group-rule.js'
import PlayerProp from '../../../../src/entities/player-prop.js'
import GameChannelFactory from '../../../fixtures/GameChannelFactory.js'
import PlayerFactory from '../../../fixtures/PlayerFactory.js'
import PlayerGroupFactory from '../../../fixtures/PlayerGroupFactory.js'
import createAPIKeyAndToken from '../../../utils/createAPIKeyAndToken.js'

describe('Player API - search', () => {
  it('should search for a player by ID', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: player.id })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.players).toHaveLength(1)
    expect(res.body.players[0].id).toBe(player.id)
  })

  it('should not search by channels', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    const channel = await new GameChannelFactory(apiKey.game).one()
    const player = await new PlayerFactory([apiKey.game]).one()
    channel.members.add(player.aliases[0])
    await em.persist([channel, player]).flush()

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: `channel:${channel.id}` })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.players).toHaveLength(0)
  })

  it('should not search by groups', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    const rule = new PlayerGroupRule(PlayerGroupRuleName.GTE, 'props.currentLevel')
    rule.castType = PlayerGroupRuleCastType.DOUBLE
    rule.operands = ['60']

    const group = await new PlayerGroupFactory()
      .construct(apiKey.game)
      .state(() => ({ rules: [rule] }))
      .one()

    const player = await new PlayerFactory([apiKey.game])
      .state((player) => ({
        props: new Collection<PlayerProp>(player, [new PlayerProp(player, 'currentLevel', '60')]),
      }))
      .one()
    await em.persist([group, player]).flush()

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: `group:${group.id}` })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.players).toHaveLength(0)
  })

  it('should not search for players if the query is missing', async () => {
    const [, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])

    const res = await request(app)
      .get('/v1/players/search')
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({
      errors: {
        query: ['query is missing from the request query'],
      },
    })
  })

  it('should not search for players if the query is empty', async () => {
    const [, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: '' })
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({
      errors: {
        query: ['Query must be a non-empty string'],
      },
    })
  })

  it('should not search for players if the query is a single -', async () => {
    // it would match all UUIDs
    const [, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: '-' })
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({
      errors: {
        query: ['Query must be a non-empty string'],
      },
    })
  })

  it('should not search for players if the scope is missing', async () => {
    const [, token] = await createAPIKeyAndToken([])

    await request(app)
      .get('/v1/players/search')
      .query({ query: 'identifier' })
      .auth(token, { type: 'bearer' })
      .expect(403)
  })

  it('should not search for players if the search:players scope is missing', async () => {
    const [, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: 'identifier' })
      .auth(token, { type: 'bearer' })
      .expect(403)

    expect(res.body).toStrictEqual({
      message: 'Missing API key scope(s): search:players',
    })
  })

  it('should not search for players if the read:players scope is missing', async () => {
    const [, token] = await createAPIKeyAndToken([APIKeyScope.SEARCH_PLAYERS])

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: 'identifier' })
      .auth(token, { type: 'bearer' })
      .expect(403)

    expect(res.body).toStrictEqual({
      message: 'Missing API key scope(s): read:players',
    })
  })

  it('should search for players by their displayName prop value when the game has a displayNamePropKey', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    apiKey.game.displayNamePropKey = 'playerChosenName'
    const player = await new PlayerFactory([apiKey.game])
      .state((p) => ({
        props: new Collection<PlayerProp>(p, [new PlayerProp(p, 'playerChosenName', 'TheGuy')]),
      }))
      .one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: 'TheGuy' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.players).toHaveLength(1)
    expect(res.body.players[0].id).toBe(player.id)
  })

  it('should search for players by alias identifier when the game has a displayNamePropKey but the player has no matching prop', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    apiKey.game.displayNamePropKey = 'playerChosenName'
    const player = await new PlayerFactory([apiKey.game])
      .state((p) => ({
        props: new Collection<PlayerProp>(p, [new PlayerProp(p, 'currentLevel', '10')]),
      }))
      .one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.players).toHaveLength(1)
    expect(res.body.players[0].id).toBe(player.id)
  })

  it('should not search for players by a partial id', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    const player = await new PlayerFactory([apiKey.game])
      .state(() => ({ id: 'abcdef12-3456-7890-abcd-ef1234567890' }))
      .one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: 'abcdef12' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.players).toHaveLength(0)
  })

  it('should treat % and _ as literal characters', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    const player = await new PlayerFactory([apiKey.game])
      .state((p) => ({
        props: new Collection<PlayerProp>(p, [new PlayerProp(p, 'level', '7')]),
      }))
      .one()
    player.aliases.getItems().forEach((alias, index) => {
      alias.identifier = `alice${index}`
    })
    await em.persist(player).flush()

    for (const query of ['%', '_']) {
      const res = await request(app)
        .get('/v1/players/search')
        .query({ query })
        .auth(token, { type: 'bearer' })
        .expect(200)

      expect(res.body.players).toHaveLength(0)
    }
  })

  it('should return the number of players in the page as the count', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    const players = await new PlayerFactory([apiKey.game])
      .state((p) => ({
        props: new Collection<PlayerProp>(p, [new PlayerProp(p, 'squad', 'redsquad')]),
      }))
      .many(3)
    await em.persist(players).flush()

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: 'redsquad' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.players).toHaveLength(3)
    expect(res.body.count).toBe(3)
    expect(res.body.isLastPage).toBe(true)
  })

  it('should not return the total number of matches as the count', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.SEARCH_PLAYERS,
    ])
    const players = await new PlayerFactory([apiKey.game])
      .state((p) => ({
        props: new Collection<PlayerProp>(p, [new PlayerProp(p, 'squad', 'bluesquad')]),
      }))
      .many(30)
    await em.persist(players).flush()

    const res = await request(app)
      .get('/v1/players/search')
      .query({ query: 'bluesquad' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.players).toHaveLength(25)
    expect(res.body.count).toBe(25)
    expect(res.body.isLastPage).toBe(false)
  })
})
