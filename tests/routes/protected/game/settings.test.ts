import request from 'supertest'
import { UserType } from '../../../../src/entities/user.js'
import createOrganisationAndGame from '../../../utils/createOrganisationAndGame.js'
import createUserAndToken from '../../../utils/createUserAndToken.js'
import userPermissionProvider from '../../../utils/userPermissionProvider.js'

describe('Game - settings', () => {
  it.each(userPermissionProvider())(
    'should return settings for a %s user',
    async (statusCode, _, type) => {
      const [organisation, game] = await createOrganisationAndGame()
      const [token] = await createUserAndToken({ type }, organisation)

      game.purgeDevPlayers = true
      game.purgeLivePlayers = false
      game.purgeDevPlayersRetention = 30
      game.purgeLivePlayersRetention = 60
      game.website = 'https://example.com'
      game.logoUrl = 'https://example.com/logo.png'
      game.displayNamePropKey = 'playerChosenName'
      await em.flush()

      const res = await request(app)
        .get(`/games/${game.id}/settings`)
        .auth(token, { type: 'bearer' })
        .expect(statusCode)

      if (statusCode === 200) {
        expect(res.body.settings).toStrictEqual({
          purgeDevPlayers: true,
          purgeLivePlayers: false,
          purgeDevPlayersRetention: 30,
          purgeLivePlayersRetention: 60,
          blockAliasIdentifierProfanity: false,
          blockPropsProfanity: false,
          verifyRequests: false,
          website: 'https://example.com',
          logoUrl: 'https://example.com/logo.png',
          displayNamePropKey: 'playerChosenName',
          playerAuthActivityEnrichment: false,
          playerAuthAlphanumericCodes: true,
          gameToken: expect.any(String),
        })
      }
    },
  )

  it('should not return settings for a non-existent game', async () => {
    const [organisation] = await createOrganisationAndGame()
    const [token] = await createUserAndToken({ type: UserType.OWNER }, organisation)

    const res = await request(app)
      .get('/games/2313/settings')
      .auth(token, { type: 'bearer' })
      .expect(404)

    expect(res.body).toStrictEqual({ message: 'Game not found' })
  })

  it('should not return settings for a game the user has no access to', async () => {
    const [, otherGame] = await createOrganisationAndGame()
    const [token] = await createUserAndToken({ type: UserType.OWNER })

    const res = await request(app)
      .get(`/games/${otherGame.id}/settings`)
      .auth(token, { type: 'bearer' })
      .expect(403)

    expect(res.body).toStrictEqual({ message: 'Forbidden' })
  })
})
