import { sub } from 'date-fns'
import EventRetention from '../../../src/entities/event-retention.js'
import Event from '../../../src/entities/event.js'
import GameActivity, { GameActivityType } from '../../../src/entities/game-activity.js'
import { UserType } from '../../../src/entities/user.js'
import { processPurgeEventsJob } from '../../../src/lib/queues/createPurgeEventsQueue.js'
import EventFactory from '../../fixtures/EventFactory.js'
import PlayerFactory from '../../fixtures/PlayerFactory.js'
import createOrganisationAndGame from '../../utils/createOrganisationAndGame.js'
import createUserAndToken from '../../utils/createUserAndToken.js'

async function countRows(table: 'events' | 'event_props') {
  const rows = await clickhouse
    .query({ query: `SELECT count() AS count FROM ${table}`, format: 'JSONEachRow' })
    .then((res) => res.json<{ count: string }>())

  return Number(rows[0].count)
}

describe('Purge events queue', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should purge events and props, clear the cache and write an activity', async () => {
    const [organisation, game] = await createOrganisationAndGame()
    const [, user] = await createUserAndToken({ type: UserType.ADMIN }, organisation)

    const player = await new PlayerFactory([game]).one()
    await em.persist(player).flush()

    const events = await new EventFactory([player])
      .state(() => ({ name: 'Open inventory', createdAt: sub(new Date(), { minutes: 30 }) }))
      .many(2)

    await em.persist(player).flush()
    await clickhouse.insert({
      table: 'events',
      values: events.map((event) => event.toInsertable()),
      format: 'JSONEachRow',
    })
    await clickhouse.insert({
      table: 'event_props',
      values: events.flatMap((event) => event.getInsertableProps()),
      format: 'JSONEachRow',
    })

    const clearCacheSpy = vi.spyOn(Event, 'clearCatalogueCache').mockResolvedValue()

    await processPurgeEventsJob({
      gameId: game.id,
      eventName: 'Open inventory',
      userId: user.id,
      cutoff: new Date().toISOString(),
    })

    expect(clearCacheSpy).toHaveBeenCalledTimes(1)
    expect(clearCacheSpy.mock.calls[0][0].id).toBe(game.id)

    const activity = await em.repo(GameActivity).findOne({
      type: GameActivityType.EVENTS_PURGED,
      game,
    })
    expect(activity?.extra).toMatchObject({
      eventName: 'Open inventory',
      count: 2,
      display: {
        'Event name': 'Open inventory',
        'Events deleted': 2,
      },
    })

    await vi.waitUntil(async () => (await countRows('events')) === 0)
    await vi.waitUntil(async () => (await countRows('event_props')) === 0)
  })

  it('should not purge events created after the cutoff', async () => {
    const [organisation, game] = await createOrganisationAndGame()
    const [, user] = await createUserAndToken({ type: UserType.ADMIN }, organisation)

    const player = await new PlayerFactory([game]).one()
    await em.persist(player).flush()

    const cutoff = sub(new Date(), { minutes: 10 })
    const beforeCutoff = await new EventFactory([player])
      .state(() => ({ name: 'Open inventory', createdAt: sub(cutoff, { minutes: 20 }) }))
      .many(2)
    const afterCutoff = await new EventFactory([player])
      .state(() => ({ name: 'Open inventory', createdAt: sub(new Date(), { minutes: 5 }) }))
      .many(1)

    await clickhouse.insert({
      table: 'events',
      values: [...beforeCutoff, ...afterCutoff].map((event) => event.toInsertable()),
      format: 'JSONEachRow',
    })

    await processPurgeEventsJob({
      gameId: game.id,
      eventName: 'Open inventory',
      userId: user.id,
      cutoff: cutoff.toISOString(),
    })

    await vi.waitUntil(() => countRows('events'))

    const remaining = await clickhouse
      .query({ query: 'SELECT id FROM events', format: 'JSONEachRow' })
      .then((res) => res.json<{ id: string }>())
    expect(remaining.map((row) => row.id)).toStrictEqual([afterCutoff[0].id])
  })

  it('should write an activity for a soft-deleted admin', async () => {
    const [organisation, game] = await createOrganisationAndGame()
    const [, user] = await createUserAndToken({ type: UserType.ADMIN }, organisation)

    const player = await new PlayerFactory([game]).one()
    await em.persist(player).flush()

    const events = await new EventFactory([player])
      .state(() => ({ name: 'Open inventory', createdAt: sub(new Date(), { minutes: 30 }) }))
      .many(1)

    await clickhouse.insert({
      table: 'events',
      values: events.map((event) => event.toInsertable()),
      format: 'JSONEachRow',
    })

    user.deletedAt = new Date()
    await em.flush()

    await processPurgeEventsJob({
      gameId: game.id,
      eventName: 'Open inventory',
      userId: user.id,
      cutoff: new Date().toISOString(),
    })

    const activity = await em.repo(GameActivity).findOne(
      {
        type: GameActivityType.EVENTS_PURGED,
        game,
      },
      { populate: ['user'], filters: false },
    )
    expect(activity?.user?.id).toBe(user.id)

    await vi.waitUntil(async () => (await countRows('events')) === 0)
  })

  it('should not write an activity or clear the cache when nothing is purged', async () => {
    const [organisation, game] = await createOrganisationAndGame()
    const [, user] = await createUserAndToken({ type: UserType.ADMIN }, organisation)

    await em.persist(new EventRetention(game, 'Open inventory', 30)).flush()

    const clearCacheSpy = vi.spyOn(Event, 'clearCatalogueCache').mockResolvedValue()

    await processPurgeEventsJob({
      gameId: game.id,
      eventName: 'Open inventory',
      userId: user.id,
      cutoff: new Date().toISOString(),
    })

    expect(clearCacheSpy).not.toHaveBeenCalled()

    const activity = await em.repo(GameActivity).findOne({
      type: GameActivityType.EVENTS_PURGED,
      game,
    })
    expect(activity).toBeNull()
    expect(await em.repo(EventRetention).count({ game })).toBe(1)
  })
})
