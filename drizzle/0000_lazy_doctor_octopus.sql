CREATE TABLE `excluded_addresses` (
	`id` text PRIMARY KEY NOT NULL,
	`series_id` text NOT NULL,
	`address` text NOT NULL,
	`label` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_excluded_series_address` ON `excluded_addresses` (`series_id`,`address`);--> statement-breakpoint
CREATE TABLE `nft_items` (
	`id` text PRIMARY KEY NOT NULL,
	`series_id` text NOT NULL,
	`name_ja` text NOT NULL,
	`name_en` text NOT NULL,
	`contract_address` text NOT NULL,
	`image_key` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_nft_series_contract` ON `nft_items` (`series_id`,`contract_address`);--> statement-breakpoint
CREATE TABLE `series` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title_ja` text NOT NULL,
	`title_en` text NOT NULL,
	`description_ja` text DEFAULT '' NOT NULL,
	`description_en` text DEFAULT '' NOT NULL,
	`config_version` integer DEFAULT 1 NOT NULL,
	`current_snapshot_id` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_series_slug` ON `series` (`slug`);--> statement-breakpoint
CREATE TABLE `snapshot_wallets` (
	`snapshot_id` text NOT NULL,
	`address` text NOT NULL,
	`type_count` integer NOT NULL,
	`nft_ids_json` text NOT NULL,
	PRIMARY KEY(`snapshot_id`, `address`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_wallet_leaderboard` ON `snapshot_wallets` (`snapshot_id`,`type_count`,`address`);--> statement-breakpoint
CREATE TABLE `snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`series_id` text NOT NULL,
	`config_version` integer NOT NULL,
	`target_block` text NOT NULL,
	`status` text NOT NULL,
	`dashboard_json` text DEFAULT '{}' NOT NULL,
	`total_wallets` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `staging_memberships` (
	`job_id` text NOT NULL,
	`nft_id` text NOT NULL,
	`address` text NOT NULL,
	`bucket` integer NOT NULL,
	PRIMARY KEY(`job_id`, `nft_id`, `address`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_membership_bucket` ON `staging_memberships` (`job_id`,`bucket`,`address`,`nft_id`);--> statement-breakpoint
CREATE TABLE `sync_chunks` (
	`id` text PRIMARY KEY NOT NULL,
	`job_id` text NOT NULL,
	`nft_id` text NOT NULL,
	`object_key` text NOT NULL,
	`owner_count` integer NOT NULL,
	`status` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`series_id` text NOT NULL,
	`snapshot_id` text NOT NULL,
	`status` text NOT NULL,
	`stage` text NOT NULL,
	`target_block` text NOT NULL,
	`config_version` integer NOT NULL,
	`nft_index` integer DEFAULT 0 NOT NULL,
	`page_key` text,
	`pages_fetched` integer DEFAULT 0 NOT NULL,
	`processed_wallets` integer DEFAULT 0 NOT NULL,
	`total_nfts` integer DEFAULT 0 NOT NULL,
	`aggregation_bucket` integer DEFAULT 0 NOT NULL,
	`retry_count` integer DEFAULT 0 NOT NULL,
	`error` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_metrics` (
	`job_id` text NOT NULL,
	`metric_key` text NOT NULL,
	`value` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`job_id`, `metric_key`)
);
