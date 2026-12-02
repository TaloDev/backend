import {
  Embedded,
  Entity,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryKey,
  Property,
} from '@mikro-orm/decorators/es'
import { Collection, EntityManager } from '@mikro-orm/mysql'
import Sqids from 'sqids'
import type Socket from '../socket/index.js'
import { isReservedPropKey } from '../lib/props/sanitiseProps.js'
import { sendMessages } from '../socket/messages/socketMessage.js'
import { APIKeyScope } from './api-key.js'
import GameSecret from './game-secret.js'
import Organisation from './organisation.js'
import Player from './player.js'
import Prop from './prop.js'

@Entity()
export default class Game {
  @PrimaryKey()
  id!: number

  @Property()
  name: string

  @ManyToOne(() => Organisation)
  organisation: Organisation

  @Embedded(() => Prop, { array: true })
  props: Prop[] = []

  @OneToMany(() => Player, (player) => player.game)
  players: Collection<Player> = new Collection<Player>(this)

  @OneToOne({ orphanRemoval: true })
  apiSecret!: GameSecret

  @Property()
  purgeDevPlayers: boolean = false

  @Property()
  purgeLivePlayers: boolean = false

  @Property({ nullable: true })
  website: string | null = null

  @Property()
  purgeDevPlayersRetention: number = 60

  @Property()
  purgeLivePlayersRetention: number = 90

  @Property()
  blockAliasIdentifierProfanity: boolean = false

  @Property()
  blockPropsProfanity: boolean = false

  @Property()
  verifyRequests: boolean = false

  @Property({ nullable: true })
  displayNamePropKey: string | null = null

  @Property({ nullable: true })
  logoUrl: string | null = null

  @Property()
  playerAuthActivityEnrichment: boolean = false

  @Property()
  playerAuthAlphanumericCodes: boolean = true

  @Property()
  switcherOrder: number = 0

  @Property()
  switcherHidden: boolean = false

  @Property()
  createdAt: Date = new Date()

  @Property({ onUpdate: () => new Date() })
  updatedAt: Date = new Date()

  constructor(name: string, organisation: Organisation) {
    this.name = name
    this.organisation = organisation
  }

  getToken() {
    return new Sqids({ minLength: 8 }).encode([this.id])
  }

  static async fromToken(token: string, em: EntityManager) {
    const ids = new Sqids({ minLength: 8 }).decode(token)

    if (ids.length !== 1) {
      return null
    }

    return em.repo(Game).findOne({ id: ids[0] })
  }

  static getLiveConfigCacheKey(game: Game) {
    return `live-config-${game.id}`
  }

  getLiveConfig() {
    return this.props.filter((prop) => !isReservedPropKey(prop.key))
  }

  notifyLiveConfigUpdated(socket: Socket) {
    const conns = socket.findConnections((conn) => {
      return conn.gameId === this.id && conn.hasScope(APIKeyScope.READ_GAME_CONFIG)
    })

    sendMessages(conns, 'v1.live-config.updated', {
      config: this.getLiveConfig(),
    })
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      props: this.props,
      switcherOrder: this.switcherOrder,
      switcherHidden: this.switcherHidden,
      createdAt: this.createdAt,
    }
  }
}
