import { subDays } from 'date-fns'
import GameCenterIntegrationEvent from '../../src/entities/game-center-integration-event.js'
import GooglePlayGamesIntegrationEvent from '../../src/entities/google-play-games-integration-event.js'
import { IntegrationType } from '../../src/entities/integration.js'
import SteamworksIntegrationEvent from '../../src/entities/steamworks-integration-event.js'
import { cleanupIntegrationEvents } from '../../src/tasks/cleanupIntegrationEvents.js'
import IntegrationConfigFactory from '../fixtures/IntegrationConfigFactory.js'
import IntegrationFactory from '../fixtures/IntegrationFactory.js'
import createOrganisationAndGame from '../utils/createOrganisationAndGame.js'

describe('cleanupIntegrationEvents', () => {
  beforeEach(async () => {
    await em.repo(SteamworksIntegrationEvent).nativeDelete({})
    await em.repo(GooglePlayGamesIntegrationEvent).nativeDelete({})
    await em.repo(GameCenterIntegrationEvent).nativeDelete({})
  })

  it('should delete steamworks integration events older than 30 days', async () => {
    const [, game] = await createOrganisationAndGame()
    const config = await new IntegrationConfigFactory().one()
    const integration = await new IntegrationFactory()
      .construct(IntegrationType.STEAMWORKS, game, config)
      .one()

    const oldEvent = new SteamworksIntegrationEvent(integration)
    oldEvent.request = { url: 'https://example.com', method: 'GET', body: '' }
    oldEvent.response = { status: 200, body: {}, timeTaken: 10 }
    oldEvent.createdAt = subDays(new Date(), 31)

    const recentEvent = new SteamworksIntegrationEvent(integration)
    recentEvent.request = { url: 'https://example.com', method: 'GET', body: '' }
    recentEvent.response = { status: 200, body: {}, timeTaken: 10 }

    await em.persist([integration, oldEvent, recentEvent]).flush()

    await cleanupIntegrationEvents()

    const remaining = await em.repo(SteamworksIntegrationEvent).count({ integration })
    expect(remaining).toBe(1)
  })

  it('should delete google play games integration events older than 30 days', async () => {
    const [, game] = await createOrganisationAndGame()
    const integration = await new IntegrationFactory()
      .construct(IntegrationType.GOOGLE_PLAY_GAMES, game, {
        clientId: 'test-client-id',
        clientSecret: 'test-client-secret',
      })
      .one()

    const oldEvent = new GooglePlayGamesIntegrationEvent(integration)
    oldEvent.request = { url: 'https://example.com', method: 'GET', body: '' }
    oldEvent.response = { status: 200, body: {}, timeTaken: 10 }
    oldEvent.createdAt = new Date('2020-01-01')

    const recentEvent = new GooglePlayGamesIntegrationEvent(integration)
    recentEvent.request = { url: 'https://example.com', method: 'GET', body: '' }
    recentEvent.response = { status: 200, body: {}, timeTaken: 10 }

    await em.persist([integration, oldEvent, recentEvent]).flush()

    await cleanupIntegrationEvents()

    const remaining = await em.repo(GooglePlayGamesIntegrationEvent).count({ integration })
    expect(remaining).toBe(1)
  })

  it('should delete game center integration events older than 30 days', async () => {
    const [, game] = await createOrganisationAndGame()
    const integration = await new IntegrationFactory()
      .construct(IntegrationType.GAME_CENTER, game, {
        bundleId: 'com.example.game',
      })
      .one()

    const oldEvent = new GameCenterIntegrationEvent(integration)
    oldEvent.request = { url: 'https://example.com', method: 'GET' }
    oldEvent.response = { status: 200, body: {}, timeTaken: 10 }
    oldEvent.createdAt = new Date('2020-01-01')

    const recentEvent = new GameCenterIntegrationEvent(integration)
    recentEvent.request = { url: 'https://example.com', method: 'GET' }
    recentEvent.response = { status: 200, body: {}, timeTaken: 10 }

    await em.persist([integration, oldEvent, recentEvent]).flush()

    await cleanupIntegrationEvents()

    const remaining = await em.repo(GameCenterIntegrationEvent).count({ integration })
    expect(remaining).toBe(1)
  })

  it('should keep an event inside the window when an expired event has a higher id', async () => {
    const [, game] = await createOrganisationAndGame()
    const config = await new IntegrationConfigFactory().one()
    const integration = await new IntegrationFactory()
      .construct(IntegrationType.STEAMWORKS, game, config)
      .one()

    const recentEvent = new SteamworksIntegrationEvent(integration)
    recentEvent.request = { url: 'https://example.com', method: 'GET', body: '' }
    recentEvent.response = { status: 200, body: {}, timeTaken: 10 }

    await em.persist([integration, recentEvent]).flush()

    const expiredEvent = new SteamworksIntegrationEvent(integration)
    expiredEvent.request = { url: 'https://example.com', method: 'GET', body: '' }
    expiredEvent.response = { status: 200, body: {}, timeTaken: 10 }
    expiredEvent.createdAt = subDays(new Date(), 31)

    await em.persist(expiredEvent).flush()

    await cleanupIntegrationEvents()

    const remaining = await em
      .repo(SteamworksIntegrationEvent)
      .find({ integration }, { orderBy: { id: 'asc' } })
    expect(remaining.map((event) => event.id)).toEqual([recentEvent.id, expiredEvent.id])
  })

  it('should delete every event when none is inside the window', async () => {
    const [, game] = await createOrganisationAndGame()
    const integration = await new IntegrationFactory()
      .construct(IntegrationType.GOOGLE_PLAY_GAMES, game, {
        clientId: 'test-client-id',
        clientSecret: 'test-client-secret',
      })
      .one()

    const firstEvent = new GooglePlayGamesIntegrationEvent(integration)
    firstEvent.request = { url: 'https://example.com', method: 'GET', body: '' }
    firstEvent.response = { status: 200, body: {}, timeTaken: 10 }
    firstEvent.createdAt = new Date('2020-01-01')

    const secondEvent = new GooglePlayGamesIntegrationEvent(integration)
    secondEvent.request = { url: 'https://example.com', method: 'GET', body: '' }
    secondEvent.response = { status: 200, body: {}, timeTaken: 10 }
    secondEvent.createdAt = subDays(new Date(), 31)

    await em.persist([integration, firstEvent, secondEvent]).flush()

    await cleanupIntegrationEvents()

    const remaining = await em.repo(GooglePlayGamesIntegrationEvent).count({ integration })
    expect(remaining).toBe(0)
  })

  it('should not delete recent integration events', async () => {
    const [, game] = await createOrganisationAndGame()
    const config = await new IntegrationConfigFactory().one()
    const integration = await new IntegrationFactory()
      .construct(IntegrationType.STEAMWORKS, game, config)
      .one()

    const event = new SteamworksIntegrationEvent(integration)
    event.request = { url: 'https://example.com', method: 'GET', body: '' }
    event.response = { status: 200, body: {}, timeTaken: 10 }

    await em.persist([integration, event]).flush()

    await cleanupIntegrationEvents()

    const remaining = await em.repo(SteamworksIntegrationEvent).count({ integration })
    expect(remaining).toBe(1)
  })
})
