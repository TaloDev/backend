import { InitialMigration } from './20210725211129InitialMigration.js'
import { CreateDataExportsTable } from './20210926160859CreateDataExportsTable.js'
import { CreateLeaderboardsTable } from './20211107233610CreateLeaderboardsTable.js'
import { CreateUserTwoFactorAuthTable } from './20211205171927CreateUserTwoFactorAuthTable.js'
import { CreateUserRecoveryCodeTable } from './20211209003017CreateUserRecoveryCodeTable.js'
import { AddLeaderboardEntryHiddenColumn } from './20211224154919AddLeaderboardEntryHiddenColumn.js'
import { CreateGameSavesTable } from './20220109144435CreateGameSavesTable.js'
import { CreateGameActivitiesTable } from './20220125220401CreateGameActivitiesTable.js'
import { SetUserTwoFactorAuthEnabledDefaultFalse } from './20220203130919SetUserTwoFactorAuthEnabledDefaultFalse.js'
import { CreateGameStatsTable } from './20220320171104CreateGameStatsTable.js'
import { AddUsernameColumn } from './20220402004932AddUsernameColumn.js'
import { CreateInvitesTable } from './20220420141136CreateInvitesTable.js'
import { MakeGameActivityUserNullable } from './20220505190243MakeGameActivityUserNullable.js'
import { CreatePricingPlansTable } from './20220603123117CreatePricingPlansTable.js'
import { CreateIntegrationsTable } from './20220717215205CreateIntegrationsTable.js'
import { CreateSteamIntegrationTables } from './20220723122554CreateSteamIntegrationTables.js'
import { PlayerAliasServiceUseEnum } from './20220730134520PlayerAliasServiceUseEnum.js'
import { CreatePlayerPropsTable } from './20220910200720CreatePlayerPropsTable.js'
import { CreatePlayerGroupsTables } from './20220914003848CreatePlayerGroupsTables.js'
import { AddFailedJobStackColumn } from './20221113222058AddFailedJobStackColumn.js'
import { DropSteamworksLeaderboardMappingUnique } from './20221113223142DropSteamworksLeaderboardMappingUnique.js'
import { UpdateTableDefaultValues } from './20230205220923UpdateTableDefaultValues.js'
import { CreateGameSecretsTable } from './20230205220924CreateGameSecretsTable.js'
import { AddAPIKeyLastUsedAtColumn } from './20230205220925AddAPIKeyLastUsedAtColumn.js'
import { CreateGameFeedbackAndCategoryTables } from './20240606165637CreateGameFeedbackAndCategoryTables.js'
import { AddAPIKeyUpdatedAtColumn } from './20240614122547AddAPIKeyUpdatedAtColumn.js'
import { CreatePlayerAuthTable } from './20240628155142CreatePlayerAuthTable.js'
import { CreatePlayerAuthActivityTable } from './20240725183402CreatePlayerAuthActivityTable.js'
import { UpdatePlayerAliasServiceColumn } from './20240916213402UpdatePlayerAliasServiceColumn.js'
import { AddPlayerAliasAnonymisedColumn } from './20240920121232AddPlayerAliasAnonymisedColumn.js'
import { AddLeaderboardEntryPropsColumn } from './20240922222426AddLeaderboardEntryPropsColumn.js'
import { CreateUserPinnedGroupsTable } from './20241001194252CreateUserPinnedGroupsTable.js'
import { AddPlayerGroupMembersVisibleColumn } from './20241014202844AddPlayerGroupMembersVisibleColumn.js'
import { AddPlayerPropCreatedAtColumn } from './20241101233908AddPlayerPropCreatedAtColumn.js'
import { AddPlayerAliasLastSeenAtColumn } from './20241102004938AddPlayerAliasLastSeenAtColumn.js'
import { CreateGameChannelTables } from './20241206233511CreateGameChannelTables.js'
import { IncreasePlayerAliasIdentifierLength } from './20241221210019IncreasePlayerAliasIdentifierLength.js'
import { DropPlanActionTablesAddPlayerLimit } from './20250126082032DropPlanActionTablesAddPlayerLimit.js'
import { AddLeaderboardRefreshIntervalAndEntryDeletedAt } from './20250212031914AddLeaderboardRefreshIntervalAndEntryDeletedAt.js'
import { CreatePlayerPresenceTable } from './20250213081652CreatePlayerPresenceTable.js'
import { DeletePlayerAliasAnonymisedColumn } from './20250217004535DeletePlayerAliasAnonymisedColumn.js'
import { CascadePlayerPresenceAlias } from './20250219233504CascadePlayerPresenceAlias.js'
import { ModifyPlayerPropLengths } from './20250402161623ModifyPlayerPropLengths.js'
import { AddGameChannelPrivateColumn } from './20250411180623AddGameChannelPrivateColumn.js'
import { CreateLeaderboardEntryPropTable } from './20250505131919CreateLeaderboardEntryPropTable.js'
import { AddCascadeDeleteRules } from './20250512220859AddCascadeDeleteRules.js'
import { AddPurgeAndWebsiteGameColumns } from './20250513222143AddPurgeAndWebsiteGameColumns.js'
import { CreateGameChannelPropTable } from './20250518214836CreateGameChannelPropTable.js'
import { AddGameChannelTemporaryMembershipColumn } from './20250522212229AddGameChannelTemporaryMembershipColumn.js'
import { CreateGameChannelStoragePropTable } from './20250531223353CreateGameChannelStoragePropTable.js'
import { AddPlayerGroupQueryIndexes } from './20250705074341AddPlayerGroupQueryIndexes.js'
import { AddPurgeRetentionDaysColumns } from './20250709083216AddPurgeRetentionDaysColumns.js'
import { CreateGameFeedbackPropTable } from './20250719225216CreateGameFeedbackPropTable.js'
import { AddPlayerDevBuildColumn } from './20250725144253AddPlayerDevBuildColumn.js'
import { PlayerAliasIdentifierServiceIndex } from './20250811004719PlayerAliasIdentifierServiceIndex.js'
import { InternalNameGameIndexes } from './20250811115700InternalNameGameIndexes.js'
import { CreateSteamworksLeaderboardEntryTable } from './20250912193820CreateSteamworksLeaderboardEntryTable.js'
import { CreateSteamworksPlayerStatTable } from './20250915220838CreateSteamworksPlayerStatTable.js'
import { AddGameChannelStoragePropKeyIndex } from './20250923194349AddGameChannelStoragePropKeyIndex.js'
import { AddLeaderboardUniqueByPropsColumn } from './20251015211635AddLeaderboardUniqueByPropsColumn.js'
import { AddLeaderboardEntryPropsDigestColumn } from './20251019231730AddLeaderboardEntryPropsDigestColumn.js'
import { CreatePlayersToDeleteTable } from './20251102174957CreatePlayersToDeleteTable.js'
import { CreatePlayerAliasSubscriptionTable } from './20251222221535CreatePlayerAliasSubscriptionTable.js'
import { AddPlayerGameStatUniqueConstraint } from './20260214224025AddPlayerGameStatUniqueConstraint.js'
import { AddGameFeedbackDeletedAtColumn } from './20260301000000AddGameFeedbackDeletedAtColumn.js'
import { CreateGooglePlayGamesIntegrationEventTable } from './20260306091456CreateGooglePlayGamesIntegrationEventTable.js'
import { AddLastUsageWarningThresholdColumn } from './20260327081802AddLastUsageWarningThresholdColumn.js'
import { SchemaSnapshotChanges } from './20260327224537SchemaSnapshotChanges.js'
import { AddFailedJobFailedAtIndex } from './20260327225535AddFailedJobFailedAtIndex.js'
import { CreateGameCenterIntegrationEventTable } from './20260404213749CreateGameCenterIntegrationEventTable.js'
import { MikroORMV7FKDecouple } from './20260509215853MikroORMV7FKDecouple.js'
import { AddBlockAliasIdentifierProfanityColumn } from './20260514072111AddBlockAliasIdentifierProfanityColumn.js'
import { AddBlockPropsProfanityColumn } from './20260515181220AddBlockPropsProfanityColumn.js'
import { CreateGameVerificationKeyTable } from './20260528190642CreateGameVerificationKeyTable.js'
import { AddVerifyRequestsColumn } from './20260529204749AddVerifyRequestsColumn.js'
import { AddGameDisplayNamePropKeyColumn } from './20260615220055AddGameDisplayNamePropKeyColumn.js'
import { AddGameLogoUrlColumn } from './20260618133542AddGameLogoUrlColumn.js'
import { CreateDeletedPlayerTable } from './20260626204938CreateDeletedPlayerTable.js'
import { CreateAdminAPIKeysTable } from './20260711094253CreateAdminAPIKeysTable.js'
import { AddOrganisationAndUserDeletedAtColumns } from './20260830202536AddOrganisationAndUserDeletedAtColumns.js'
import { AddPlayersToDeleteUniqueConstraint } from './20260831000000AddPlayersToDeleteUniqueConstraint.js'
import { CreateEventFunnelsTable } from './20260902191008CreateEventFunnelsTable.js'
import { RemoveIntegrationSoftDelete } from './20260905054226RemoveIntegrationSoftDelete.js'
import { LinkSteamworksEntitiesToIntegration } from './20260905070622LinkSteamworksEntitiesToIntegration.js'
import { WidenSteamworksLeaderboardMappingPk } from './20260905094358WidenSteamworksLeaderboardMappingPk.js'
import { CreateEventRetentionTable } from './20260905132019CreateEventRetentionTable.js'
import { AddLeaderboardEntryOrderIndexes } from './20260909210826AddLeaderboardEntryOrderIndexes.js'
import { DropRedundantLeaderboardEntryIndexes } from './20260909211348DropRedundantLeaderboardEntryIndexes.js'
import { AddLeaderboardEntryPropKeyValueIndex } from './20260911052057AddLeaderboardEntryPropKeyValueIndex.js'
import { AddPlayerAuthActivityEnrichmentColumn } from './20260913145315AddPlayerAuthActivityEnrichmentColumn.js'
import { CreateScheduledGameConfigChangesTable } from './20260914074716CreateScheduledGameConfigChangesTable.js'
import { AddAdminAPIKeyToScheduledGameConfigChanges } from './20261004085201AddAdminAPIKeyToScheduledGameConfigChanges.js'
import { AddDowngradeNoticeColumns } from './20261007190000AddDowngradeNoticeColumns.js'
import { AddDevBuildToLeaderboardEntry } from './20261009113941AddDevBuildToLeaderboardEntry.js'
import { AddPlayerAliasSubscriptionProps } from './20261012050921AddPlayerAliasSubscriptionProps.js'
import { AddExecutedAtToScheduledGameConfigChanges } from './20261019203413AddExecutedAtToScheduledGameConfigChanges.js'
import { PlayerGameIdDevBuildIndex } from './20261028192332PlayerGameIdDevBuildIndex.js'
import { AddPlayerClaimKey } from './20261101111557AddPlayerClaimKey.js'
import { AddNameToAPIKeys } from './20261104104321AddNameToAPIKeys.js'
import { AddGameSwitcherPreferences } from './20261104215250AddGameSwitcherPreferences.js'
import { AddPlayerAuthAlphanumericCodesColumn } from './20261202210112AddPlayerAuthAlphanumericCodesColumn.js'
import { AddPlayerSearchScope } from './20261213221633AddPlayerSearchScope.js'

export default [
  InitialMigration,
  CreateDataExportsTable,
  CreateLeaderboardsTable,
  CreateUserTwoFactorAuthTable,
  CreateUserRecoveryCodeTable,
  AddLeaderboardEntryHiddenColumn,
  CreateGameSavesTable,
  CreateGameActivitiesTable,
  SetUserTwoFactorAuthEnabledDefaultFalse,
  CreateGameStatsTable,
  AddUsernameColumn,
  CreateInvitesTable,
  MakeGameActivityUserNullable,
  CreatePricingPlansTable,
  CreateIntegrationsTable,
  CreateSteamIntegrationTables,
  PlayerAliasServiceUseEnum,
  CreatePlayerPropsTable,
  CreatePlayerGroupsTables,
  AddFailedJobStackColumn,
  DropSteamworksLeaderboardMappingUnique,
  UpdateTableDefaultValues,
  CreateGameSecretsTable,
  AddAPIKeyLastUsedAtColumn,
  CreateGameFeedbackAndCategoryTables,
  AddAPIKeyUpdatedAtColumn,
  CreatePlayerAuthTable,
  CreatePlayerAuthActivityTable,
  UpdatePlayerAliasServiceColumn,
  AddPlayerAliasAnonymisedColumn,
  AddLeaderboardEntryPropsColumn,
  CreateUserPinnedGroupsTable,
  AddPlayerGroupMembersVisibleColumn,
  AddPlayerPropCreatedAtColumn,
  AddPlayerAliasLastSeenAtColumn,
  CreateGameChannelTables,
  IncreasePlayerAliasIdentifierLength,
  DropPlanActionTablesAddPlayerLimit,
  AddLeaderboardRefreshIntervalAndEntryDeletedAt,
  CreatePlayerPresenceTable,
  DeletePlayerAliasAnonymisedColumn,
  CascadePlayerPresenceAlias,
  ModifyPlayerPropLengths,
  AddGameChannelPrivateColumn,
  CreateLeaderboardEntryPropTable,
  AddCascadeDeleteRules,
  AddPurgeAndWebsiteGameColumns,
  CreateGameChannelPropTable,
  AddGameChannelTemporaryMembershipColumn,
  CreateGameChannelStoragePropTable,
  AddPlayerGroupQueryIndexes,
  AddPurgeRetentionDaysColumns,
  CreateGameFeedbackPropTable,
  AddPlayerDevBuildColumn,
  PlayerAliasIdentifierServiceIndex,
  InternalNameGameIndexes,
  CreateSteamworksLeaderboardEntryTable,
  CreateSteamworksPlayerStatTable,
  AddGameChannelStoragePropKeyIndex,
  AddLeaderboardUniqueByPropsColumn,
  AddLeaderboardEntryPropsDigestColumn,
  CreatePlayersToDeleteTable,
  CreatePlayerAliasSubscriptionTable,
  AddPlayerGameStatUniqueConstraint,
  AddGameFeedbackDeletedAtColumn,
  CreateGooglePlayGamesIntegrationEventTable,
  AddLastUsageWarningThresholdColumn,
  SchemaSnapshotChanges,
  AddFailedJobFailedAtIndex,
  CreateGameCenterIntegrationEventTable,
  MikroORMV7FKDecouple,
  AddBlockAliasIdentifierProfanityColumn,
  AddBlockPropsProfanityColumn,
  CreateGameVerificationKeyTable,
  AddVerifyRequestsColumn,
  AddGameDisplayNamePropKeyColumn,
  AddGameLogoUrlColumn,
  CreateDeletedPlayerTable,
  CreateAdminAPIKeysTable,
  AddOrganisationAndUserDeletedAtColumns,
  AddPlayersToDeleteUniqueConstraint,
  CreateEventFunnelsTable,
  RemoveIntegrationSoftDelete,
  LinkSteamworksEntitiesToIntegration,
  WidenSteamworksLeaderboardMappingPk,
  CreateEventRetentionTable,
  AddLeaderboardEntryOrderIndexes,
  DropRedundantLeaderboardEntryIndexes,
  AddLeaderboardEntryPropKeyValueIndex,
  AddPlayerAuthActivityEnrichmentColumn,
  CreateScheduledGameConfigChangesTable,
  AddAdminAPIKeyToScheduledGameConfigChanges,
  AddDowngradeNoticeColumns,
  AddDevBuildToLeaderboardEntry,
  AddPlayerAliasSubscriptionProps,
  AddExecutedAtToScheduledGameConfigChanges,
  PlayerGameIdDevBuildIndex,
  AddPlayerClaimKey,
  AddNameToAPIKeys,
  AddGameSwitcherPreferences,
  AddPlayerAuthAlphanumericCodesColumn,
  AddPlayerSearchScope,
]
