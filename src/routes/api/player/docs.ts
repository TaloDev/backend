import { RouteDocs } from '../../../lib/docs/docs-registry.js'

export const identifyDocs = {
  description:
    'Identify a player\n⚠️ Deprecated: use `[POST] /v1/players/identify` instead.\nYou must provide the `write:players` scope to create a new player if one does not already exist for the provided service and identifier.',
  samples: [
    {
      title: 'Sample response',
      sample: {
        alias: {
          id: 1,
          service: 'username',
          identifier: 'jimbo',
          displayName: 'jimbo',
          player: {
            id: '7a4e70ec-6ee6-418e-923d-b3a45051b7f9',
            props: [
              { key: 'currentLevel', value: '58' },
              { key: 'xPos', value: '13.29' },
              { key: 'yPos', value: '26.44' },
              { key: 'zoneId', value: '3' },
            ],
            aliases: [
              {
                id: 1,
                service: 'username',
                identifier: 'tud0r',
                displayName: 'tud0r',
                player: '/* [Circular] */',
              },
              {
                id: 2,
                service: 'steam',
                identifier: '11133645',
                displayName: '11133645',
                player: '/* [Circular] */',
              },
              {
                id: 8,
                service: 'epic',
                identifier: '55534821',
                displayName: '55534821',
                player: '/* [Circular] */',
              },
            ],
            devBuild: false,
            createdAt: '2022-01-15T13:20:32.133Z',
            lastSeenAt: '2022-04-12T15:09:43.066Z',
            groups: [{ id: '5826ca71-1964-4a1b-abcb-a61ffbe003be', name: 'Winners' }],
          },
        },
      },
    },
    {
      title: 'Steam authentication with identity (identifier format is <identity>:<ticket>)',
      sample: {
        service: 'steam',
        identifier:
          'talo:14000000bc9f006804c54b4032b27d0502002002cbfdcf771800000002000000060000004f0957cde6f88aecb090245624000000d8000000480000000500000033b19c0602002002fab015006438f58d8001b9d0000000008c57ef77fce61b780200551002000200f1cf060000000000d4dff043aed3c37739e65db7bc83d0196ecabeed867436df9cafa957ba08e29fe20739e47a3142ef1181e1fae857105545049f2bb6a6e86594fbf675246b5618b297d6535b605160f51650e61f516f05ed62163f5a0616c56c4fcbed3c049d7eedd65e69f23b843d8f92939b6987f9fc6980107079710',
      },
    },
    {
      title: 'Steam authentication without identity',
      sample: {
        service: 'steam',
        identifier:
          '14000000bc9f006804c54b4032b27d0502002002cbfdcf771800000002000000060000004f0957cde6f88aecb090245624000000d8000000480000000500000033b19c0602002002fab015006438f58d8001b9d0000000008c57ef77fce61b780200551002000200f1cf060000000000d4dff043aed3c37739e65db7bc83d0196ecabeed867436df9cafa957ba08e29fe20739e47a3142ef1181e1fae857105545049f2bb6a6e86594fbf675246b5618b297d6535b605160f51650e61f516f05ed62163f5a0616c56c4fcbed3c049d7eedd65e69f23b843d8f92939b6987f9fc6980107079710',
      },
    },
    {
      title: 'Google Play Games authentication (identifier is the auth code)',
      sample: {
        service: 'google_play_games',
        identifier: '4/0AeanS0Z…',
      },
    },
    {
      title: 'Game Center authentication (identifier is a JSON string)',
      sample: {
        service: 'game_center',
        identifier: JSON.stringify({
          publicKeyUrl: 'https://static.gc.apple.com/public-key/gc-prod-12.cer',
          signature: 'MEUCIQDtAjaY0HlGQ+S3Bizls4G+3Ft6eQ4xhxd8coDMQQI… (base64 encoded)',
          salt: 'cmFuZG9tLXNhbHQ= (base64 encoded)',
          timestamp: 1715606400000,
          playerId: 'T:_fffbbbddd',
          bundleId: 'com.example.game',
        }),
      },
    },
  ],
} satisfies RouteDocs

export const claimableIdentifyDocs = {
  description:
    "Identify a player with a claim key\nYou must provide the `write:players` scope to create a new player if one does not already exist for the provided service and identifier.\nThe `x-talo-claim-key` header is optional: it isn't needed for integration services (e.g. Steamworks) or Talo Player Authentication. Once a player has a claim key, it's required on requests that act as them.",
  samples: [
    {
      title: 'Sample request',
      sample: {
        service: 'username',
        identifier: 'jimbo',
      },
    },
    {
      title: 'Sample response',
      sample: {
        alias: {
          id: 1,
          service: 'username',
          identifier: 'jimbo',
          displayName: 'jimbo',
          player: {
            id: '7a4e70ec-6ee6-418e-923d-b3a45051b7f9',
            props: [],
            aliases: [],
            devBuild: false,
            createdAt: '2022-01-15T13:20:32.133Z',
            lastSeenAt: '2022-04-12T15:09:43.066Z',
            groups: [],
          },
        },
        socketToken: '15b49ed6-1a7b-40c3-a8c2-e79f7983b478',
      },
    },
  ],
} satisfies RouteDocs

export const searchDocs = {
  description:
    'Search for players\nThe count returned is the number of players on this page, not the total number of matches',
  samples: [
    {
      title: 'Filter by player ID',
      sample: {
        url: '/v1/players/search?query=550e8400-e29b-41d4-a716-446655440000',
        query: {
          query: '550e8400-e29b-41d4-a716-446655440000',
        },
      },
    },
    {
      title: 'Filter by identifier',
      sample: {
        url: '/v1/players/search?query=tud0r',
        query: {
          query: 'tud0r',
        },
      },
    },
    {
      title: 'Filter by prop value',
      sample: {
        url: '/v1/players/search?query=Zone3-Stage2',
        query: {
          query: 'Zone3-Stage2',
        },
      },
    },
    {
      title: 'Sample response',
      sample: {
        players: [
          {
            id: '550e8400-e29b-41d4-a716-446655440000',
            props: [{ key: 'currentLevel', value: 'Zone3-Stage2' }],
            aliases: [
              {
                id: 1,
                service: 'username',
                identifier: 'tud0r',
                displayName: 'tud0r',
                player: '/* [Circular] */',
              },
            ],
            devBuild: false,
            createdAt: '2025-08-14T13:20:32.133Z',
            lastSeenAt: '2025-08-14T15:09:43.066Z',
            groups: [{ id: '5826ca71-1964-4a1b-abcb-a61ffbe003be', name: 'Winners' }],
          },
        ],
        count: 1,
        itemsPerPage: 50,
        isLastPage: true,
      },
    },
  ],
} satisfies RouteDocs

export const getDocs = {
  description: 'Find a player',
  samples: [
    {
      title: 'Sample response',
      sample: {
        player: {
          id: '9dd68e65-a583-493e-9b5e-b11db5da8860',
          props: [
            { key: 'currentLevel', value: '58' },
            { key: 'xPos', value: '13.29' },
            { key: 'yPos', value: '26.44' },
            { key: 'zoneId', value: '3' },
          ],
          aliases: [
            {
              id: 1,
              service: 'username',
              identifier: 'tud0r',
              displayName: 'tud0r',
              player: '/* [Circular] */',
            },
            {
              id: 2,
              service: 'steam',
              identifier: '11133645',
              displayName: '11133645',
              player: '/* [Circular] */',
            },
            {
              id: 8,
              service: 'epic',
              identifier: '55534821',
              displayName: '55534821',
              player: '/* [Circular] */',
            },
          ],
          devBuild: false,
          createdAt: '2022-01-15T13:20:32.133Z',
          lastSeenAt: '2022-04-12T15:09:43.066Z',
          groups: [{ id: '5826ca71-1964-4a1b-abcb-a61ffbe003be', name: 'Winners' }],
        },
      },
    },
  ],
} satisfies RouteDocs

export const patchDocs = {
  description: "Update a player's props",
  samples: [
    {
      title: 'Sample request',
      sample: {
        props: [
          { key: 'currentLevel', value: '72' },
          { key: 'alive', value: null },
          { key: 'zoneId', value: '4' },
        ],
      },
    },
    {
      title: 'Sample response',
      sample: {
        player: {
          id: '7a4e70ec-6ee6-418e-923d-b3a45051b7f9',
          props: [
            { key: 'currentLevel', value: '72' },
            { key: 'zoneId', value: '4' },
          ],
          aliases: [
            {
              id: 1,
              service: 'username',
              identifier: 'tud0r',
              displayName: 'tud0r',
              player: '/* [Circular] */',
            },
            {
              id: 2,
              service: 'steam',
              identifier: '11133645',
              displayName: '11133645',
              player: '/* [Circular] */',
            },
            {
              id: 8,
              service: 'epic',
              identifier: '55534821',
              displayName: '55534821',
              player: '/* [Circular] */',
            },
          ],
          devBuild: false,
          createdAt: '2022-01-15T13:20:32.133Z',
          lastSeenAt: '2022-04-12T15:09:43.066Z',
          groups: [{ id: '5826ca71-1964-4a1b-abcb-a61ffbe003be', name: 'Winners' }],
        },
        rejectedProps: [
          {
            key: 'nickname',
            error: 'PROP_CONTAINS_PROFANITY',
            message: 'Prop value contains profanity',
          },
        ],
      },
    },
  ],
} satisfies RouteDocs

export const mergeDocs = {
  description:
    "Merge two players\nThe `x-talo-alias` header must belong to the first player.\nIf the second player has a claim key, it must be sent in the body as `player2ClaimKey`. If the first player doesn't have a claim key, it will take on the second player's key.",
  samples: [
    {
      title: 'Sample request',
      sample: {
        playerId1: '9dd68e65-a583-493e-9b5e-b11db5da8860',
        playerId2: 'c71bbc7c-cda8-4d0f-a869-ad608c73d43b',
      },
    },
    {
      title: 'Sample request with a claim key',
      sample: {
        playerId1: '9dd68e65-a583-493e-9b5e-b11db5da8860',
        playerId2: 'c71bbc7c-cda8-4d0f-a869-ad608c73d43b',
        player2ClaimKey: 'c1a5b8e0-2f4d-4c2b-9a63-0d1f6e2b7c94',
      },
    },
    {
      title: 'Sample response',
      sample: {
        player: {
          id: '9dd68e65-a583-493e-9b5e-b11db5da8860',
          props: [
            { key: 'currentLevel', value: '58' },
            { key: 'xPos', value: '13.29' },
            { key: 'yPos', value: '26.44' },
            { key: 'zoneId', value: '3' },
          ],
          aliases: [
            {
              id: 1,
              service: 'username',
              identifier: 'tud0r',
              displayName: 'tud0r',
              player: '/* [Circular] */',
            },
            {
              id: 2,
              service: 'steam',
              identifier: '11133645',
              displayName: '11133645',
              player: '/* [Circular] */',
            },
            {
              id: 8,
              service: 'epic',
              identifier: '55534821',
              displayName: '55534821',
              player: '/* [Circular] */',
            },
          ],
          devBuild: false,
          createdAt: '2022-01-15T13:20:32.133Z',
          lastSeenAt: '2022-04-12T15:09:43.066Z',
          groups: [{ id: '5826ca71-1964-4a1b-abcb-a61ffbe003be', name: 'Winners' }],
        },
      },
    },
  ],
} satisfies RouteDocs

export const socketTokenDocs = {
  description: 'Create a socket token for a player',
  samples: [
    {
      title: 'Sample response',
      sample: {
        socketToken: '15b49ed6-1a7b-40c3-a8c2-e79f7983b478',
      },
    },
  ],
} satisfies RouteDocs
