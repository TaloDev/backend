import { Migration } from '@mikro-orm/migrations'

export class AddPlayerSearchScope extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`alter table \`apikey\` modify \`scopes\` text not null;`)

    // backfill the scope to every key that could already search
    this.addSql(
      `update \`apikey\` set \`scopes\` = concat(\`scopes\`, ',search:players') where find_in_set('read:players', \`scopes\`) > 0 and find_in_set('search:players', \`scopes\`) = 0;`,
    )
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`apikey\` modify \`scopes\` text not null;`)

    // remove the search:players scope
    this.addSql(
      `update \`apikey\` set \`scopes\` = trim(both ',' from replace(concat(',', \`scopes\`, ','), ',search:players,', ',')) where find_in_set('search:players', \`scopes\`) > 0;`,
    )
  }
}
