import LeaderboardEntry from '../../../src/entities/leaderboard-entry.js'
import { LeaderboardSortMode } from '../../../src/entities/leaderboard.js'
import { getEntryPositions } from '../../../src/lib/leaderboards/getEntryPositions.js'
import LeaderboardEntryFactory from '../../fixtures/LeaderboardEntryFactory.js'
import LeaderboardFactory from '../../fixtures/LeaderboardFactory.js'
import PlayerFactory from '../../fixtures/PlayerFactory.js'
import createOrganisationAndGame from '../../utils/createOrganisationAndGame.js'

describe('getEntryPositions', () => {
  it('should keep positions correct when a player entry is deleted before the histogram query', async () => {
    const [, game] = await createOrganisationAndGame()
    const leaderboard = await new LeaderboardFactory([game])
      .notUnique()
      .state(() => ({ sortMode: LeaderboardSortMode.DESC }))
      .one()

    const player = await new PlayerFactory([game]).one()
    const otherPlayer = await new PlayerFactory([game]).one()
    const entries = await new LeaderboardEntryFactory(leaderboard, [player, otherPlayer]).many(3)
    entries[0].playerAlias = player.aliases[0]
    entries[0].score = 300
    entries[1].playerAlias = player.aliases[0]
    entries[1].score = 150
    entries[2].playerAlias = otherPlayer.aliases[0]
    entries[2].score = 200

    await em.persist([player, otherPlayer, ...entries]).flush()

    const stalePlayerEntries = await em.repo(LeaderboardEntry).find(
      {
        leaderboard,
        playerAlias: { id: player.aliases[0].id },
      },
      { orderBy: leaderboard.getEntryOrder() },
    )

    await em
      .getConnection()
      .execute('update leaderboard_entry set deleted_at = ? where id = ?', [
        new Date(),
        stalePlayerEntries[0].id,
      ])

    const positions = await getEntryPositions({
      em,
      leaderboard,
      entries: stalePlayerEntries,
      includeDevData: false,
    })

    expect(positions[1]).toBe(1)
  })

  it('should keep positions correct when a player entry score changes before the histogram query', async () => {
    const [, game] = await createOrganisationAndGame()
    const leaderboard = await new LeaderboardFactory([game])
      .notUnique()
      .state(() => ({ sortMode: LeaderboardSortMode.DESC }))
      .one()

    const player = await new PlayerFactory([game]).one()
    const otherPlayer = await new PlayerFactory([game]).one()
    const entries = await new LeaderboardEntryFactory(leaderboard, [player, otherPlayer]).many(3)
    entries[0].playerAlias = player.aliases[0]
    entries[0].score = 300
    entries[1].playerAlias = player.aliases[0]
    entries[1].score = 150
    entries[2].playerAlias = otherPlayer.aliases[0]
    entries[2].score = 200

    await em.persist([player, otherPlayer, ...entries]).flush()

    const stalePlayerEntries = await em.repo(LeaderboardEntry).find(
      {
        leaderboard,
        playerAlias: { id: player.aliases[0].id },
      },
      { orderBy: leaderboard.getEntryOrder() },
    )

    await em
      .getConnection()
      .execute('update leaderboard_entry set score = ? where id = ?', [
        50,
        stalePlayerEntries[0].id,
      ])

    const positions = await getEntryPositions({
      em,
      leaderboard,
      entries: stalePlayerEntries,
      includeDevData: false,
    })

    expect(positions[1]).toBe(1)
  })

  it('should keep positions correct when a player entry createdAt changes before the histogram query', async () => {
    const [, game] = await createOrganisationAndGame()
    const leaderboard = await new LeaderboardFactory([game])
      .notUnique()
      .state(() => ({ sortMode: LeaderboardSortMode.DESC }))
      .one()

    const player = await new PlayerFactory([game]).one()
    const otherPlayers = await new PlayerFactory([game]).many(2)
    const entries = await new LeaderboardEntryFactory(leaderboard, [player, ...otherPlayers]).many(
      4,
    )
    entries[0].playerAlias = player.aliases[0]
    entries[0].score = 300
    entries[0].createdAt = new Date(Date.UTC(2022, 0, 1, 0, 0, 2))
    entries[1].playerAlias = player.aliases[0]
    entries[1].score = 150
    entries[2].playerAlias = otherPlayers[0].aliases[0]
    entries[2].score = 300
    entries[2].createdAt = new Date(Date.UTC(2022, 0, 1, 0, 0, 1))
    entries[3].playerAlias = otherPlayers[1].aliases[0]
    entries[3].score = 200

    await em.persist([player, ...otherPlayers, ...entries]).flush()

    const stalePlayerEntries = await em.repo(LeaderboardEntry).find(
      {
        leaderboard,
        playerAlias: { id: player.aliases[0].id },
      },
      { orderBy: leaderboard.getEntryOrder() },
    )

    await em
      .getConnection()
      .execute('update leaderboard_entry set created_at = ? where id = ?', [
        new Date(Date.UTC(2022, 0, 1, 0, 0, 3)),
        stalePlayerEntries[0].id,
      ])

    const positions = await getEntryPositions({
      em,
      leaderboard,
      entries: stalePlayerEntries,
      includeDevData: false,
    })

    expect(positions[1]).toBe(3)
  })

  it('should rank an asc player entry whose stale score is missing between existing scores', async () => {
    const [, game] = await createOrganisationAndGame()
    const leaderboard = await new LeaderboardFactory([game])
      .notUnique()
      .state(() => ({ sortMode: LeaderboardSortMode.ASC }))
      .one()

    const player = await new PlayerFactory([game]).one()
    const otherPlayers = await new PlayerFactory([game]).many(2)
    const entries = await new LeaderboardEntryFactory(leaderboard, [player, ...otherPlayers]).many(
      5,
    )
    entries[0].playerAlias = player.aliases[0]
    entries[0].score = 150
    entries[1].playerAlias = player.aliases[0]
    entries[1].score = 250
    entries[2].playerAlias = otherPlayers[0].aliases[0]
    entries[2].score = 100
    entries[3].playerAlias = otherPlayers[1].aliases[0]
    entries[3].score = 200
    entries[4].playerAlias = otherPlayers[0].aliases[0]
    entries[4].score = 300

    await em.persist([player, ...otherPlayers, ...entries]).flush()

    const stalePlayerEntries = await em.repo(LeaderboardEntry).find(
      {
        leaderboard,
        playerAlias: { id: player.aliases[0].id },
      },
      { orderBy: leaderboard.getEntryOrder() },
    )

    await em
      .getConnection()
      .execute('update leaderboard_entry set score = ? where id = ?', [
        400,
        stalePlayerEntries[0].id,
      ])

    const positions = await getEntryPositions({
      em,
      leaderboard,
      entries: stalePlayerEntries,
      includeDevData: false,
    })

    expect(positions).toEqual([1, 2])
  })
})
