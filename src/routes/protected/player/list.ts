import { EntityManager, FilterQuery, QueryOrder } from '@mikro-orm/mysql'
import Game from '../../../entities/game.js'
import Player from '../../../entities/player.js'
import { SMALL_PAGE_SIZE } from '../../../lib/pagination/itemsPerPage.js'
import { withResponseCache } from '../../../lib/perf/responseCache.js'
import { protectedRoute, withMiddleware } from '../../../lib/routing/router.js'
import { pageSchema } from '../../../lib/validation/pageSchema.js'
import { loadGame } from '../../../middleware/game-middleware.js'

type SearchPlayersParams = {
  em: EntityManager
  game: Game
  search?: string
  page: number
  includeDevData: boolean
  forwarded?: boolean
}

const GROUP_FILTER_PREFIX = 'group:'
const CHANNEL_FILTER_PREFIX = 'channel:'

function isGroupFilter(part: string) {
  return part.startsWith(GROUP_FILTER_PREFIX) && part.length > GROUP_FILTER_PREFIX.length
}

function isChannelFilter(part: string) {
  return (
    part.startsWith(CHANNEL_FILTER_PREFIX) && Number(part.slice(CHANNEL_FILTER_PREFIX.length)) > 0
  )
}

const itemsPerPage = SMALL_PAGE_SIZE

function escapeLikePattern(value: string) {
  return value.replaceAll(/[\\%_]/g, (char) => `\\${char}`)
}

export async function listPlayersHandler({
  em,
  game,
  search,
  page,
  includeDevData,
  forwarded,
}: SearchPlayersParams) {
  const searchComponent = search ? encodeURIComponent(search) : 'no-search'
  const devDataComponent = includeDevData ? 'dev' : 'no-dev'
  const forwardedComponent = Boolean(forwarded)
  const cacheKey = `${Player.getSearchCacheKey(game)}-${searchComponent}-${page}-${devDataComponent}-${forwardedComponent}`

  return withResponseCache({ key: cacheKey, ttl: 5 }, async () => {
    const where: FilterQuery<Player> = { game }

    if (!includeDevData) {
      where.devBuild = false
    }

    if (search) {
      const splitSearch = search.split(' ')

      const textSearch = forwarded
        ? search
        : splitSearch.filter((part) => !isGroupFilter(part) && !isChannelFilter(part)).join(' ')

      const searchConditions: FilterQuery<Player>[] = []

      if (textSearch) {
        const likeSearch = `%${escapeLikePattern(textSearch)}%`

        searchConditions.push(
          {
            props: {
              $some: {
                value: {
                  $like: likeSearch,
                },
              },
            },
          },
          {
            aliases: {
              identifier: {
                $like: likeSearch,
              },
            },
          },
          {
            id: forwarded ? textSearch : { $like: likeSearch },
          },
        )

        if (game.displayNamePropKey) {
          searchConditions.push({
            props: {
              $some: {
                key: game.displayNamePropKey,
                value: {
                  $like: likeSearch,
                },
              },
            },
          })
        }
      }

      if (!forwarded) {
        const groupFilters = splitSearch.filter(isGroupFilter)
        const channelFilters = splitSearch.filter(isChannelFilter)

        for (const filter of groupFilters) {
          const groupId = filter.split(':')[1]
          if (groupId) {
            searchConditions.push({
              groups: {
                $some: groupId,
              },
            })
          }
        }

        for (const filter of channelFilters) {
          const channelId = Number(filter.split(':')[1])
          if (channelId && !isNaN(channelId)) {
            searchConditions.push({
              aliases: {
                channels: {
                  $some: channelId,
                },
              },
            })
          }
        }
      }

      where.$or = searchConditions
    }

    const options = {
      orderBy: { lastSeenAt: QueryOrder.DESC },
      limit: itemsPerPage + 1,
      offset: page * itemsPerPage,
    }

    let allPlayers: Player[]
    let total: number | null = null

    if (forwarded) {
      allPlayers = await em.repo(Player).find(where, options)
    } else {
      const [found, foundTotal] = await em.repo(Player).findAndCount(where, options)
      allPlayers = found
      total = foundTotal
    }

    const players = allPlayers.slice(0, itemsPerPage)
    const isLastPage = allPlayers.length <= itemsPerPage
    const count = total ?? players.length

    await em.populate(players, ['aliases'])

    return {
      status: 200,
      body: {
        players,
        count,
        itemsPerPage,
        isLastPage,
      },
    }
  })
}

export const listRoute = protectedRoute({
  method: 'get',
  schema: (z) => ({
    query: z.object({
      search: z.string().optional(),
      page: pageSchema,
    }),
  }),
  middleware: withMiddleware(loadGame),
  handler: async (ctx) => {
    const { search, page } = ctx.state.validated.query

    return listPlayersHandler({
      em: ctx.em,
      game: ctx.state.game,
      search,
      page,
      includeDevData: ctx.state.includeDevData,
    })
  },
})
