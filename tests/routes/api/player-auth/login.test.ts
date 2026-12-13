import { DeadlockException, EntityManager } from '@mikro-orm/mysql'
import bcrypt from 'bcrypt'
import assert from 'node:assert'
import request from 'supertest'
import type { SessionPayload } from '../../../../src/lib/auth/session-token.js'
import { APIKeyScope } from '../../../../src/entities/api-key.js'
import PlayerAuthActivity, {
  PlayerAuthActivityType,
} from '../../../../src/entities/player-auth-activity.js'
import { verify } from '../../../../src/lib/auth/jwt.js'
import * as sendEmail from '../../../../src/lib/messaging/sendEmail.js'
import PlayerAuthFactory from '../../../fixtures/PlayerAuthFactory.js'
import PlayerFactory from '../../../fixtures/PlayerFactory.js'
import createAPIKeyAndToken from '../../../utils/createAPIKeyAndToken.js'

describe('Player auth API - login', () => {
  const sendMock = vi.spyOn(sendEmail, 'default')

  afterEach(() => {
    sendMock.mockClear()
  })

  it('should login a player if the api key has the correct scopes', async () => {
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
            verificationEnabled: false,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    const res = await request(app)
      .post('/v1/players/auth/login')
      .send({ identifier: alias.identifier, password: 'password' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.identifier).toBe(alias.identifier)
    expect(res.body.alias.player.auth).toStrictEqual({
      email: 'boz@mail.com',
      sessionCreatedAt: expect.any(String),
      verificationEnabled: false,
    })

    expect(res.body.sessionToken).toBeTruthy()

    const activity = await em.repo(PlayerAuthActivity).findOne({
      type: PlayerAuthActivityType.LOGGED_IN,
      player: player.id,
    })
    expect(activity).not.toBeNull()
  })

  it('should not login a player if the api key does not have the correct scopes', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([])

    const player = await new PlayerFactory([apiKey.game])
      .withTaloAlias()
      .state(async () => ({
        auth: await new PlayerAuthFactory()
          .state(async () => ({
            password: await bcrypt.hash('password', 10),
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    await request(app)
      .post('/v1/players/auth/login')
      .send({ identifier: alias.identifier, password: 'password' })
      .auth(token, { type: 'bearer' })
      .expect(403)
  })

  it('should not login a player if the password is incorrect', async () => {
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
            verificationEnabled: false,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    const res = await request(app)
      .post('/v1/players/auth/login')
      .send({ identifier: alias.identifier, password: 'passw0rd' })
      .auth(token, { type: 'bearer' })
      .expect(401)

    expect(res.body).toStrictEqual({
      message: 'Incorrect identifier or password',
      errorCode: 'INVALID_CREDENTIALS',
    })
  })

  it('should not login a player if the identifier does not exist', async () => {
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
            verificationEnabled: false,
          }))
          .one(),
      }))
      .one()

    await em.persist(player).flush()

    const res = await request(app)
      .post('/v1/players/auth/login')
      .send({ identifier: 'blah', password: 'password' })
      .auth(token, { type: 'bearer' })
      .expect(401)

    expect(res.body).toStrictEqual({
      message: 'Incorrect identifier or password',
      errorCode: 'INVALID_CREDENTIALS',
    })
  })

  it('should send a verification code if verification is enabled', async () => {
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

    const res = await request(app)
      .post('/v1/players/auth/login')
      .send({ identifier: alias.identifier, password: 'password' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body).toStrictEqual({
      aliasId: alias.id,
      verificationRequired: true,
    })

    expect(await redis.get(`player-auth:${apiKey.game.id}:verification:${alias.id}`)).toMatch(
      /^[0-9ABCDEFGHJKMNPQRTUVWXY]{6}$/,
    )
    expect(sendMock).toHaveBeenCalledOnce()

    const activity = await em.repo(PlayerAuthActivity).findOne({
      type: PlayerAuthActivityType.VERIFICATION_STARTED,
      player: player.id,
    })
    expect(activity).not.toBeNull()
  })

  it('should send a numeric verification code when alphanumeric codes are disabled', async () => {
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

    apiKey.game.playerAuthAlphanumericCodes = false
    await em.persist(player).flush()

    await request(app)
      .post('/v1/players/auth/login')
      .send({ identifier: alias.identifier, password: 'password' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(await redis.get(`player-auth:${apiKey.game.id}:verification:${alias.id}`)).toMatch(
      /^\d{6}$/,
    )
  })

  it('should enrich the login activity with the ip and user agent when the game enables it', async () => {
    const [apiKey, token] = await createAPIKeyAndToken([
      APIKeyScope.READ_PLAYERS,
      APIKeyScope.WRITE_PLAYERS,
    ])

    apiKey.game.playerAuthActivityEnrichment = true

    const player = await new PlayerFactory([apiKey.game])
      .withTaloAlias()
      .state(async () => ({
        auth: await new PlayerAuthFactory()
          .state(async () => ({
            password: await bcrypt.hash('password', 10),
            email: 'boz@mail.com',
            verificationEnabled: false,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    await request(app)
      .post('/v1/players/auth/login')
      .set('user-agent', 'testybrowser')
      .send({ identifier: alias.identifier, password: 'password' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    const activity = await em.repo(PlayerAuthActivity).findOneOrFail({
      player,
      type: PlayerAuthActivityType.LOGGED_IN,
    })

    expect(activity.extra.ip).toEqual(expect.any(String))
    expect(activity.extra.userAgent).toBe('testybrowser')
  })

  it('should login successfully when identifier has whitespace', async () => {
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
            verificationEnabled: false,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    const res = await request(app)
      .post('/v1/players/auth/login')
      .send({ identifier: `  ${alias.identifier}  `, password: 'password' })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.alias.identifier).toBe(alias.identifier)
    expect(res.body.sessionToken).toBeTruthy()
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
            verificationEnabled: false,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]

    await em.persist(player).flush()

    const res = await request(app)
      .post('/v1/players/auth/login')
      .send({ identifier: alias.identifier, password: 'password', withRefresh: true })
      .auth(token, { type: 'bearer' })
      .expect(200)

    expect(res.body.sessionToken).toBeTruthy()
    expect(res.body.refreshToken).toBeTruthy()
  })

  it('should commit one session key when the login is retried after a deadlock', async () => {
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
            verificationEnabled: false,
          }))
          .one(),
      }))
      .one()
    const alias = player.aliases[0]
    await em.persist(player).flush()

    const flushSpy = vi.spyOn(EntityManager.prototype, 'flush').mockImplementationOnce(async () => {
      throw new DeadlockException(
        Object.assign(new Error('Deadlock found when trying to get lock'), { errno: 1213 }),
      )
    })

    let res

    try {
      res = await request(app)
        .post('/v1/players/auth/login')
        .send({ identifier: alias.identifier, password: 'password' })
        .auth(token, { type: 'bearer' })
        .expect(200)

      expect(flushSpy).toHaveBeenCalledTimes(2)
      // each attempt flushes a new fork
      expect(flushSpy.mock.contexts[0]).not.toBe(flushSpy.mock.contexts[1])
    } finally {
      flushSpy.mockRestore()
    }

    const auth = player.auth
    assert(auth)
    await em.refresh(auth)

    // the token the client got is signed with the key that was committed
    assert(auth.sessionKey)
    const payload = await verify<SessionPayload>(res.body.sessionToken, auth.sessionKey)
    expect(payload).toMatchObject({ playerId: player.id, aliasId: alias.id })

    const activityCount = await em.repo(PlayerAuthActivity).count({
      type: PlayerAuthActivityType.LOGGED_IN,
      player: player.id,
    })
    expect(activityCount).toBe(1)
  })
})
