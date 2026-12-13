import { Entity, Enum, ManyToOne, PrimaryKey, Property } from '@mikro-orm/decorators/es'
import Game from './game.js'
import User from './user.js'

export enum APIKeyScope {
  READ_PLAYER_PRESENCE = 'read:playerPresence',
  WRITE_PLAYER_PRESENCE = 'write:playerPresence',
  READ_GAME_CHANNELS = 'read:gameChannels',
  WRITE_GAME_CHANNELS = 'write:gameChannels',
  READ_PLAYER_GROUPS = 'read:playerGroups',
  WRITE_CONTINUITY_REQUESTS = 'write:continuityRequests',
  READ_GAME_FEEDBACK = 'read:gameFeedback',
  WRITE_GAME_FEEDBACK = 'write:gameFeedback',
  READ_GAME_CONFIG = 'read:gameConfig',
  WRITE_GAME_CONFIG = 'write:gameConfig',
  READ_GAME_STATS = 'read:gameStats',
  WRITE_GAME_STATS = 'write:gameStats',
  READ_GAME_SAVES = 'read:gameSaves',
  WRITE_GAME_SAVES = 'write:gameSaves',
  READ_LEADERBOARDS = 'read:leaderboards',
  WRITE_LEADERBOARDS = 'write:leaderboards',
  READ_PLAYERS = 'read:players',
  WRITE_PLAYERS = 'write:players',
  SEARCH_PLAYERS = 'search:players',
  READ_EVENTS = 'read:events',
  WRITE_EVENTS = 'write:events',
  READ_PLAYER_RELATIONSHIPS = 'read:playerRelationships',
  WRITE_PLAYER_RELATIONSHIPS = 'write:playerRelationships',
  READ_PLAYER_BROADCASTS = 'read:playerBroadcasts',
  WRITE_PLAYER_BROADCASTS = 'write:playerBroadcasts',
  FULL_ACCESS = '*',
}

@Entity()
export default class APIKey {
  @PrimaryKey()
  id!: number

  @Enum({ items: () => APIKeyScope, array: true })
  scopes: APIKeyScope[] = []

  @Property({ default: '' })
  name!: string

  @ManyToOne(() => Game)
  game: Game

  @ManyToOne(() => User)
  createdByUser: User

  @Property()
  createdAt: Date = new Date()

  @Property({ onUpdate: () => new Date() })
  updatedAt?: Date = new Date()

  @Property({ nullable: true })
  revokedAt?: Date

  @Property({ nullable: true })
  lastUsedAt?: Date

  constructor(game: Game, createdByUser: User) {
    this.game = game
    this.createdByUser = createdByUser
  }

  toJSON() {
    return {
      id: this.id,
      scopes: this.scopes,
      name: this.name,
      gameId: this.game.id,
      createdBy: this.createdByUser.username,
      createdAt: this.createdAt,
      lastUsedAt: this.lastUsedAt,
    }
  }
}
