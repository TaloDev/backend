import { Collection } from '@mikro-orm/mysql'
import { randNumber } from '@ngneat/falso'
import { isToday, subDays } from 'date-fns'
import request from 'supertest'
import { vi } from 'vitest'
import { APIKeyScope } from '../../../../src/entities/api-key.js'
import PlayerAlias from '../../../../src/entities/player-alias.js'
import PlayerGroupRule, {
  PlayerGroupRuleName,
  PlayerGroupRuleCastType,
} from '../../../../src/entities/player-group-rule.js'
import { RuleMode } from '../../../../src/entities/player-group.js'
import PlayerProp from '../../../../src/entities/player-prop.js'
import { PlayerCreationError } from '../../../../src/lib/players/createPlayer.js'
import * as createPlayerModule from '../../../../src/lib/players/createPlayer.js'
import * as findAliasModule from '../../../../src/lib/players/findAlias.js'
import PlayerAliasFactory from '../../../fixtures/PlayerAliasFactory.js'
import PlayerFactory from '../../../fixtures/PlayerFactory.js'
import PlayerGroupFactory from '../../../fixtures/PlayerGroupFactory.js'
import createAPIKeyAndToken from '../../../utils/createAPIKeyAndToken.js'

describe('Player API - identify', () => {
  it('should identify a player', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.identifier).toBe(player.aliases[0].identifier)
    expect(res.body.alias.player.id).toBe(player.id)
  })

  it('should update the lastSeenAt when a player identifies', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game])
      .notSeenToday()
      .state(async (player) => {
        const alias = await new PlayerAliasFactory(player)
          .state(() => ({
            lastSeenAt: subDays(new Date(), randNumber({ min: 1, max: 99 })),
          }))
          .one()

        return {
          aliases: new Collection<PlayerAlias>(player, [alias]),
        }
      })
      .one()
    await em.persist(player).flush()

    await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(200)

    await em.refresh(player, { populate: ['aliases'] })
    expect(isToday(new Date(player.lastSeenAt))).toBe(true)
    expect(isToday(new Date(player.aliases[0].lastSeenAt))).toBe(true)
  })

  it('should not identify a player if the scope is missing', async () => {
    const [, token] = await createAPIKeyAndToken([])

    await request(app)
      .get('/v1/players/identify')
      .query({ service: 'steam', identifier: '2131231' })
      .auth(token, { type: 'bearer' })
      .expect(403)
  })

  it('should not identify a non-existent player without the write scope', async () => {
    const [, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: 'steam', identifier: '2131231' })
      .auth(token, { type: 'bearer' })
      .expect(404)

    expect(res.body).toStrictEqual({
      message:
        'Player not found. Use an API key with the write:players scope to automatically create players',
    })
  })

  it('should identify a non-existent player by creating a new player with the write scope', async () => {
    const [, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: 'steam', identifier: '2131231' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.identifier).toBe('2131231')
    expect(res.body.alias.player.id).toBeTruthy()
  })

  it('should update group memberships based on the updated lastSeenAt', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])

    const dateRule = new PlayerGroupRule(PlayerGroupRuleName.GT, 'lastSeenAt')
    dateRule.castType = PlayerGroupRuleCastType.DATETIME
    dateRule.operands = ['2022-01-02']

    const propRule = new PlayerGroupRule(PlayerGroupRuleName.EQUALS, 'props.lastSeenAtTesting')
    propRule.castType = PlayerGroupRuleCastType.CHAR
    propRule.operands = ['yes']

    const group = await new PlayerGroupFactory()
      .construct(apiKey.game)
      .state(() => ({
        rules: [dateRule, propRule],
        ruleMode: RuleMode.AND,
      }))
      .one()
    const player = await new PlayerFactory([apiKey.game])
      .state((player) => ({
        lastSeenAt: new Date(2022, 0, 0),
        props: new Collection<PlayerProp>(player, [
          new PlayerProp(player, 'lastSeenAtTesting', 'yes'),
        ]),
      }))
      .one()
    await em.persist([group, player]).flush()

    await group.checkMembership(em)
    expect(group.members.count()).toBe(0)

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.player.groups).toStrictEqual([
      {
        id: group.id,
        name: group.name,
      },
    ])
  })

  it('should not create a talo alias', async () => {
    const [, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: 'talo', identifier: 'whatever' })
      .auth(token, { type: 'bearer' })
      .expect(404)

    expect(res.body).toStrictEqual({
      message: 'Player not found: Talo aliases must be created using the /v1/players/auth API',
    })
  })

  it('should require the service to be set', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({
      errors: {
        service: ['service is missing from the request query'],
      },
    })
  })

  it('should require the service to be a non-empty string', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: '', identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({
      errors: {
        service: ['Invalid service, must be a non-empty string'],
      },
    })
  })

  it('should require the identifier to be set', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service })
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({
      errors: {
        identifier: ['identifier is missing from the request query'],
      },
    })
  })

  it('should require the identifier to be a non-empty string', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: '' })
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({
      errors: {
        identifier: ['Invalid identifier, must be a non-empty string'],
      },
    })
  })

  it('should identify a Talo player alias with a valid session token', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])
    const player = await new PlayerFactory([apiKey.game]).withTaloAlias().one()

    await em.persist(player).flush()
    const { sessionToken } = await player.auth!.createSession(player.aliases[0])
    await em.flush()

    await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .set('x-talo-session', sessionToken)
      .expect(200)
  })

  it('should not identify a Talo player alias with a missing session token', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])
    const player = await new PlayerFactory([apiKey.game]).withTaloAlias().one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(401)

    expect(res.body).toStrictEqual({
      message: 'The x-talo-session header is required for this player',
      errorCode: 'MISSING_SESSION',
    })
  })

  it('should not identify a Talo player alias with an invalid session token', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])
    const player = await new PlayerFactory([apiKey.game]).withTaloAlias().one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .set('x-talo-session', 'blah')
      .expect(401)

    expect(res.body).toStrictEqual({
      message: 'The x-talo-session header is invalid',
      errorCode: 'INVALID_SESSION',
    })
  })

  it('should reject a profane identifier when the filter is enabled', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])
    apiKey.game.blockAliasIdentifierProfanity = true
    await em.flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: 'username', identifier: 'fuck' })
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({
      message: 'Alias identifier contains inappropriate language',
      errorCode: 'IDENTIFIER_PROFANITY',
    })
  })

  it('should allow a clean identifier when the filter is enabled', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])
    apiKey.game.blockAliasIdentifierProfanity = true
    await em.flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: 'username', identifier: 'cleanplayer' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.identifier).toBe('cleanplayer')
  })

  it('should allow a profane identifier when the filter is disabled', async () => {
    const [, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: 'username', identifier: 'fuck' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.identifier).toBe('fuck')
  })

  it('should resolve displayName to the matching prop value when the game has a displayNamePropKey', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    apiKey.game.displayNamePropKey = 'playerChosenName'
    const player = await new PlayerFactory([apiKey.game])
      .state((p) => ({
        props: new Collection<PlayerProp>(p, [new PlayerProp(p, 'playerChosenName', 'TheGuy')]),
      }))
      .one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.displayName).toBe('TheGuy')
  })

  it('should fall back to the alias identifier when the game has a displayNamePropKey but the player has no matching prop', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    apiKey.game.displayNamePropKey = 'playerChosenName'
    const player = await new PlayerFactory([apiKey.game])
      .state((p) => ({
        props: new Collection<PlayerProp>(p, [new PlayerProp(p, 'currentLevel', '10')]),
      }))
      .one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.displayName).toBe(player.aliases[0].identifier)
  })

  it('should fall back to the alias identifier when the game has no displayNamePropKey set', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game])
      .state((p) => ({
        props: new Collection<PlayerProp>(p, [new PlayerProp(p, 'playerChosenName', 'TheGuy')]),
      }))
      .one()
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.displayName).toBe(player.aliases[0].identifier)
  })

  it('should not identify a player without their claim key', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game]).withUsernameAlias().one()
    player.claimKey = 'the-claim-key'
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .auth(token, { type: 'bearer' })
      .expect(401)

    expect(res.body).toStrictEqual({
      message: 'The x-talo-claim-key header is missing or invalid',
      errorCode: 'INVALID_CLAIM_KEY',
    })
  })

  it('should identify a player with their claim key', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game]).withUsernameAlias().one()
    player.claimKey = 'the-claim-key'
    await em.persist(player).flush()

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .set('x-talo-claim-key', 'the-claim-key')
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.player.id).toBe(player.id)
  })

  it('should identify the winning player when a concurrent request creates the alias first', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])
    const winner = await new PlayerFactory([apiKey.game]).withUsernameAlias().one()
    await em.persist(winner).flush()

    const { service, identifier } = winner.aliases[0]

    vi.spyOn(findAliasModule, 'findAliasFromIdentifyRequest').mockResolvedValueOnce(null)
    vi.spyOn(createPlayerModule, 'createPlayerFromIdentifyRequest').mockRejectedValueOnce(
      new PlayerCreationError({
        statusCode: 400,
        message: `Player with identifier '${identifier}' already exists`,
        errorCode: 'IDENTIFIER_TAKEN',
        field: 'aliases',
      }),
    )

    const res = await request(app)
      .get('/v1/players/identify')
      .query({ service, identifier })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.id).toBe(winner.aliases[0].id)
    expect(res.body.alias.identifier).toBe(identifier)
    expect(res.body.alias.player.id).toBe(winner.id)
    expect(res.body.socketToken).toBeTruthy()
  })

  it('should not adopt a claim key for a player created without one', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([APIKeyScope.READ_PLAYERS])
    const player = await new PlayerFactory([apiKey.game]).withUsernameAlias().one()
    await em.persist(player).flush()

    await request(app)
      .get('/v1/players/identify')
      .query({ service: player.aliases[0].service, identifier: player.aliases[0].identifier })
      .set('x-talo-claim-key', 'the-claim-key')
      .auth(token, { type: 'bearer' })
      .expect(200)

    await em.refresh(player)
    expect(player.claimKey).toBeNull()
  })
})
