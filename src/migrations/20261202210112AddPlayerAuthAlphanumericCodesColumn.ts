import { Migration } from '@mikro-orm/migrations'

export class AddPlayerAuthAlphanumericCodesColumn extends Migration {
  override up(): void | Promise<void> {
    this.addSql(
      `alter table \`game\` add \`player_auth_alphanumeric_codes\` tinyint(1) not null default true;`,
    )

    // existing games keep sending numeric codes
    this.addSql(`update \`game\` set \`player_auth_alphanumeric_codes\` = false;`)
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`game\` drop column \`player_auth_alphanumeric_codes\`;`)
  }
}
