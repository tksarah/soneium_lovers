DROP INDEX `idx_wallet_leaderboard`;--> statement-breakpoint
CREATE INDEX `idx_wallet_leaderboard` ON `snapshot_wallets` (`snapshot_id`,`type_count`,`address`);--> statement-breakpoint
CREATE INDEX `idx_nft_series_order` ON `nft_items` (`series_id`,`active`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_snapshot_series_status` ON `snapshots` (`series_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_sync_chunks_pending` ON `sync_chunks` (`job_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_sync_active` ON `sync_jobs` (`series_id`,`status`,`updated_at`);