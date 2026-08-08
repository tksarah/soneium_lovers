import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const series = sqliteTable("series", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull(),
  titleJa: text("title_ja").notNull(),
  titleEn: text("title_en").notNull(),
  descriptionJa: text("description_ja").notNull().default(""),
  descriptionEn: text("description_en").notNull().default(""),
  heroImageKey: text("hero_image_key"),
  configVersion: integer("config_version").notNull().default(1),
  currentSnapshotId: text("current_snapshot_id"),
  updatedAt: text("updated_at").notNull(),
}, (table) => [uniqueIndex("idx_series_slug").on(table.slug)]);

export const nftItems = sqliteTable("nft_items", {
  id: text("id").primaryKey(),
  seriesId: text("series_id").notNull(),
  nameJa: text("name_ja").notNull(),
  nameEn: text("name_en").notNull(),
  contractAddress: text("contract_address").notNull(),
  imageKey: text("image_key"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  updatedAt: text("updated_at").notNull(),
}, (table) => [
  uniqueIndex("idx_nft_series_contract").on(table.seriesId, table.contractAddress),
  index("idx_nft_series_order").on(table.seriesId, table.active, table.sortOrder),
]);

export const excludedAddresses = sqliteTable("excluded_addresses", {
  id: text("id").primaryKey(),
  seriesId: text("series_id").notNull(),
  address: text("address").notNull(),
  label: text("label").notNull().default(""),
}, (table) => [uniqueIndex("idx_excluded_series_address").on(table.seriesId, table.address)]);

export const snapshots = sqliteTable("snapshots", {
  id: text("id").primaryKey(),
  seriesId: text("series_id").notNull(),
  configVersion: integer("config_version").notNull(),
  targetBlock: text("target_block").notNull(),
  status: text("status").notNull(),
  dashboardJson: text("dashboard_json").notNull().default("{}"),
  totalWallets: integer("total_wallets").notNull().default(0),
  createdAt: text("created_at").notNull(),
}, (table) => [index("idx_snapshot_series_status").on(table.seriesId, table.status, table.createdAt)]);

export const snapshotWallets = sqliteTable("snapshot_wallets", {
  snapshotId: text("snapshot_id").notNull(),
  address: text("address").notNull(),
  typeCount: integer("type_count").notNull(),
  nftIdsJson: text("nft_ids_json").notNull(),
}, (table) => [
  primaryKey({ columns: [table.snapshotId, table.address] }),
  index("idx_wallet_leaderboard").on(table.snapshotId, table.typeCount, table.address),
]);

export const syncJobs = sqliteTable("sync_jobs", {
  id: text("id").primaryKey(),
  seriesId: text("series_id").notNull(),
  snapshotId: text("snapshot_id").notNull(),
  status: text("status").notNull(),
  stage: text("stage").notNull(),
  targetBlock: text("target_block").notNull(),
  configVersion: integer("config_version").notNull(),
  nftIndex: integer("nft_index").notNull().default(0),
  pageKey: text("page_key"),
  pagesFetched: integer("pages_fetched").notNull().default(0),
  processedWallets: integer("processed_wallets").notNull().default(0),
  totalNfts: integer("total_nfts").notNull().default(0),
  aggregationBucket: integer("aggregation_bucket").notNull().default(0),
  retryCount: integer("retry_count").notNull().default(0),
  error: text("error"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("idx_sync_active").on(table.seriesId, table.status, table.updatedAt)]);

export const syncChunks = sqliteTable("sync_chunks", {
  id: text("id").primaryKey(),
  jobId: text("job_id").notNull(),
  nftId: text("nft_id").notNull(),
  objectKey: text("object_key").notNull(),
  ownerCount: integer("owner_count").notNull(),
  status: text("status").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("idx_sync_chunks_pending").on(table.jobId, table.status, table.createdAt)]);

export const stagingMemberships = sqliteTable("staging_memberships", {
  jobId: text("job_id").notNull(),
  nftId: text("nft_id").notNull(),
  address: text("address").notNull(),
  bucket: integer("bucket").notNull(),
}, (table) => [
  primaryKey({ columns: [table.jobId, table.nftId, table.address] }),
  uniqueIndex("idx_membership_bucket").on(table.jobId, table.bucket, table.address, table.nftId),
]);

export const syncMetrics = sqliteTable("sync_metrics", {
  jobId: text("job_id").notNull(),
  metricKey: text("metric_key").notNull(),
  value: integer("value").notNull().default(0),
}, (table) => [primaryKey({ columns: [table.jobId, table.metricKey] })]);
