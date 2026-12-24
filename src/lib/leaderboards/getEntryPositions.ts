import { EntityManager, raw } from '@mikro-orm/mysql'
import LeaderboardEntry from '../../entities/leaderboard-entry.js'
import Leaderboard, { LeaderboardSortMode } from '../../entities/leaderboard.js'

type ScoreGroup = {
  score: number
  createdAt: number
  count: number
}

type ScoreBlock = {
  start: number
  end: number
}

// positions for a batch of entries in one grouped query
// entries sharing their exact score and createdAt with other entries
// need one extra count for the id tie-break
export async function getEntryPositions({
  em,
  leaderboard,
  entries,
  includeDevData,
}: {
  em: EntityManager
  leaderboard: Leaderboard
  entries: LeaderboardEntry[]
  includeDevData: boolean
}): Promise<number[]> {
  if (entries.length === 0) {
    return []
  }

  const filters = leaderboard.getBaseEntryFilters(includeDevData)

  // entry counts per (score, createdAt) across the leaderboard
  const rows = await em
    .qb(LeaderboardEntry)
    .select(['score', 'createdAt', raw('count(*)').as('count')])
    .where(filters)
    .groupBy(['score', 'createdAt'])
    .execute<{ score: number; createdAt: Date; count: number }[]>('all')

  // ascending by (score, createdAt); the id tie-break is resolved per entry below
  const groups: ScoreGroup[] = rows
    .map((row) => ({
      score: Number(row.score),
      createdAt: new Date(row.createdAt).getTime(),
      count: Number(row.count),
    }))
    .sort((a, b) => a.score - b.score || a.createdAt - b.createdAt)

  // cumulative count of entries up to (but excluding) each group
  const totals = [0]
  groups.forEach((group, idx) => totals.push(totals[idx] + group.count))
  const total = totals[groups.length]

  const scoreBlocks = new Map<number, ScoreBlock>()
  const groupIndexes = new Map<string, number>()
  groups.forEach((group, idx) => {
    const block = scoreBlocks.get(group.score)
    if (block) {
      block.end = idx + 1
    } else {
      scoreBlocks.set(group.score, { start: idx, end: idx + 1 })
    }

    groupIndexes.set(`${group.score}:${group.createdAt}`, idx)
  })

  const asc = leaderboard.sortMode === LeaderboardSortMode.ASC

  return Promise.all(
    entries.map(async (entry) => {
      const score = entry.score
      const createdAt = entry.createdAt.getTime()
      const block = scoreBlocks.get(score)
      const groupIdx = groupIndexes.get(`${score}:${createdAt}`)

      let betterScore: number
      let sameScoreEarlier = 0

      if (block) {
        // lower scores rank first on asc leaderboards, last on desc ones
        betterScore = asc ? totals[block.start] : total - totals[block.end]

        // same-score groups with an earlier createdAt rank first on both sort modes
        let earlier = block.start
        while (earlier < block.end && groups[earlier].createdAt < createdAt) {
          earlier++
        }
        sameScoreEarlier = totals[earlier] - totals[block.start]
      } else {
        // the entry was deleted or changed between the fetch and the histogram query
        let lo = 0
        let hi = groups.length
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (groups[mid].score < score) {
            lo = mid + 1
          } else {
            hi = mid
          }
        }
        betterScore = asc ? totals[lo] : total - totals[lo]
      }

      let position = betterScore + sameScoreEarlier

      // entries sharing the exact score and createdAt need the id tie-break
      if (groupIdx !== undefined && groups[groupIdx].count > 1) {
        // populate false keeps the count on leaderboard_entry,
        // the eager playerAlias -> player chain would inner join
        position += await em.repo(LeaderboardEntry).count(
          {
            ...filters,
            score,
            createdAt: entry.createdAt,
            id: { $lt: entry.id },
          },
          { populate: false },
        )
      }

      return position
    }),
  )
}
