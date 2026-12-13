import bcrypt from 'bcrypt'
import request from 'supertest'
import { getGlobalRedis } from '../../../../src/config/redis.config.js'
import { APIKeyScope } from '../../../../src/entities/api-key.js'
import PlayerAuthActivity, {
  PlayerAuthActivityType,
} from '../../../../src/entities/player-auth-activity.js'
import PlayerAuthFactory from '../../../fixtures/PlayerAuthFactory.js'
import PlayerFactory from '../../../fixtures/PlayerFactory.js'
import createAPIKeyAndToken from '../../../utils/createAPIKeyAndToken.js'

describe('Player auth API - verify', () => {
  it('should login a player if the verification code is correct and if the api key has the correct scopes', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const player = await new PlayerFactory([apiKey.game])
      .withTaloAlias()
      .state(async () => ({
        auth: await new PlayerAuthFactory()
          .state(async () => ({
            password: await bcrypt.hash('password', 10),
            email: 'boz@mail.com',
            verificationEnabled: true,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    await redis.set(`player-auth:${apiKey.game.id}:verification:${alias.id}`, 'AB12CD')

    const res = await request(app)
      .post('/v1/players/auth/verify')
      .send({ aliasId: alias.id, code: ' ab12cd ' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.identifier).toBe(alias.identifier)
    expect(res.body.alias.player.auth).toStrictEqual({
      email: 'boz@mail.com',
      sessionCreatedAt: expect.any(String),
      verificationEnabled: true,
    })

    expect(res.body.sessionToken).toBeTruthy()

    expect(await redis.get(`player-auth:${apiKey.game.id}:verification:${alias.id}`)).toBeNull()
  })

  it('should not login a player if the verification code is correct but the api key does not have the correct scopes', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([])

    const player = await new PlayerFactory([apiKey.game]).withTaloAlias().one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    await request(app)
      .post('/v1/players/auth/verify')
      .send({ aliasId: alias.id, code: '123456' })
      .auth(token, { type: 'bearer' })
      .expect(403)
  })

  it('should not login a player if the alias does not exist', async () => {
    const [, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const res = await request(app)
      .post('/v1/players/auth/verify')
      .send({ aliasId: Number.MAX_SAFE_INTEGER, code: '123456' })
      .auth(token, { type: 'bearer' })
      .expect(403)

    expect(res.body).toStrictEqual({
      message: 'Player alias not found',
      errorCode: 'VERIFICATION_ALIAS_NOT_FOUND',
    })
  })

  it('should not login a player if the verification code is incorrect', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const player = await new PlayerFactory([apiKey.game]).withTaloAlias().one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    await redis.set(`player-auth:${apiKey.game.id}:verification:${alias.id}`, '123456')

    const res = await request(app)
      .post('/v1/players/auth/verify')
      .send({ aliasId: alias.id, code: '111111' })
      .auth(token, { type: 'bearer' })
      .expect(403)

    expect(res.body).toStrictEqual({
      message: 'Invalid code',
      errorCode: 'VERIFICATION_CODE_INVALID',
    })

    expect(await redis.get(`player-auth:${apiKey.game.id}:verification:${alias.id}`)).toBe('123456')

    const activity = await em.repo(PlayerAuthActivity).findOne({
      type: PlayerAuthActivityType.VERIFICATION_FAILED,
      player: player.id,
    })
    expect(activity).not.toBeNull()
  })

  it('should not issue a session if another request removed the code', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const player = await new PlayerFactory([apiKey.game])
      .withTaloAlias()
      .state(async () => ({
        auth: await new PlayerAuthFactory()
          .state(async () => ({
            password: await bcrypt.hash('password', 10),
            email: 'boz@mail.com',
            verificationEnabled: true,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()
    await redis.set(`player-auth:${apiKey.game.id}:verification:${alias.id}`, '123456')

    const delSpy = vi.spyOn(getGlobalRedis(), 'del').mockResolvedValueOnce(0)

    try {
      const res = await request(app)
        .post('/v1/players/auth/verify')
        .send({ aliasId: alias.id, code: '123456' })
        .auth(token, { type: 'bearer' })
        .expect(403)

      expect(res.body).toStrictEqual({
        message: 'Invalid code',
        errorCode: 'VERIFICATION_CODE_INVALID',
      })

      await em.refresh(player.auth!)
      expect(player.auth!.sessionKey).toBeNull()
    } finally {
      delSpy.mockRestore()
    }
  })

  it('should return a 400 if the player does not have authentication', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const player = await new PlayerFactory([apiKey.game]).one()
    await em.persist(player).flush()

    const alias = player.aliases[0]

    const res = await request(app)
      .post('/v1/players/auth/verify')
      .send({ aliasId: alias.id, code: '123456' })
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({ message: 'Player does not have authentication' })
  })

  it('should return a refreshToken when withRefresh is true', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    const player = await new PlayerFactory([apiKey.game])
      .withTaloAlias()
      .state(async () => ({
        auth: await new PlayerAuthFactory()
          .state(async () => ({
            password: await bcrypt.hash('password', 10),
            email: 'boz@mail.com',
            verificationEnabled: true,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()
    await redis.set(`player-auth:${apiKey.game.id}:verification:${alias.id}`, '123456')

    const res = await request(app)
      .post('/v1/players/auth/verify')
      .send({ aliasId: alias.id, code: '123456', withRefresh: true })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.sessionToken).toBeTruthy()
    expect(res.body.refreshToken).toBeTruthy()
  })
})
