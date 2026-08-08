import { env } from "cloudflare:workers";
import type { DashboardData, LeaderboardResponse, SeriesConfig, WalletRow } from "./types";

type RuntimeEnv = {
  DB?: D1Database;
  MEDIA?: R2Bucket;
  ALCHEMY_API_KEY?: string;
  ADMIN_EMAILS?: string;
  ADMIN_DEV_BYPASS?: string;
};

let schemaPromise: Promise<void> | null = null;

export function runtimeEnv(): RuntimeEnv {
  return env as unknown as RuntimeEnv;
}

export function getD1(): D1Database {
  const db = runtimeEnv().DB;
  if (!db) throw new Error("D1 binding DB is unavailable");
  return db;
}

export function getMediaBucket(): R2Bucket {
  const bucket = runtimeEnv().MEDIA;
  if (!bucket) throw new Error("R2 binding MEDIA is unavailable");
  return bucket;
}

const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS series (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title_ja TEXT NOT NULL, title_en TEXT NOT NULL, description_ja TEXT NOT NULL DEFAULT '', description_en TEXT NOT NULL DEFAULT '', hero_image_key TEXT, config_version INTEGER NOT NULL DEFAULT 1, current_snapshot_id TEXT, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS nft_items (id TEXT PRIMARY KEY, series_id TEXT NOT NULL, name_ja TEXT NOT NULL, name_en TEXT NOT NULL, contract_address TEXT NOT NULL, image_key TEXT, sort_order INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_nft_series_contract ON nft_items(series_id, contract_address)`,
  `CREATE INDEX IF NOT EXISTS idx_nft_series_order ON nft_items(series_id, active, sort_order)`,
  `CREATE TABLE IF NOT EXISTS excluded_addresses (id TEXT PRIMARY KEY, series_id TEXT NOT NULL, address TEXT NOT NULL, label TEXT NOT NULL DEFAULT '')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_excluded_series_address ON excluded_addresses(series_id, address)`,
  `CREATE TABLE IF NOT EXISTS snapshots (id TEXT PRIMARY KEY, series_id TEXT NOT NULL, config_version INTEGER NOT NULL, target_block TEXT NOT NULL, status TEXT NOT NULL, dashboard_json TEXT NOT NULL DEFAULT '{}', total_wallets INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_snapshot_series_status ON snapshots(series_id, status, created_at)`,
  `CREATE TABLE IF NOT EXISTS snapshot_wallets (snapshot_id TEXT NOT NULL, address TEXT NOT NULL, type_count INTEGER NOT NULL, nft_ids_json TEXT NOT NULL, PRIMARY KEY(snapshot_id, address))`,
  `CREATE INDEX IF NOT EXISTS idx_wallet_leaderboard ON snapshot_wallets(snapshot_id, type_count DESC, address ASC)`,
  `CREATE TABLE IF NOT EXISTS sync_jobs (id TEXT PRIMARY KEY, series_id TEXT NOT NULL, snapshot_id TEXT NOT NULL, status TEXT NOT NULL, stage TEXT NOT NULL, target_block TEXT NOT NULL, config_version INTEGER NOT NULL, nft_index INTEGER NOT NULL DEFAULT 0, page_key TEXT, pages_fetched INTEGER NOT NULL DEFAULT 0, processed_wallets INTEGER NOT NULL DEFAULT 0, total_nfts INTEGER NOT NULL DEFAULT 0, aggregation_bucket INTEGER NOT NULL DEFAULT 0, retry_count INTEGER NOT NULL DEFAULT 0, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sync_active ON sync_jobs(series_id, status, updated_at)`,
  `CREATE TABLE IF NOT EXISTS sync_chunks (id TEXT PRIMARY KEY, job_id TEXT NOT NULL, nft_id TEXT NOT NULL, object_key TEXT NOT NULL, owner_count INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sync_chunks_pending ON sync_chunks(job_id, status, created_at)`,
  `CREATE TABLE IF NOT EXISTS staging_memberships (job_id TEXT NOT NULL, nft_id TEXT NOT NULL, address TEXT NOT NULL, bucket INTEGER NOT NULL, PRIMARY KEY(job_id, nft_id, address))`,
  `CREATE INDEX IF NOT EXISTS idx_membership_bucket ON staging_memberships(job_id, bucket, address, nft_id)`,
  `CREATE TABLE IF NOT EXISTS sync_metrics (job_id TEXT NOT NULL, metric_key TEXT NOT NULL, value INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(job_id, metric_key))`,
];

export async function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const db = getD1();
      await db.batch(schemaStatements.map((statement) => db.prepare(statement)));
      const row = await db.prepare("SELECT id FROM series WHERE id = ?").bind("main").first();
      if (!row) {
        const now = new Date().toISOString();
        await db.prepare(`INSERT INTO series (id, slug, title_ja, title_en, description_ja, description_en, config_version, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`)
          .bind("main", "soneium-collection", "Soneium Collection Lens", "Soneium Collection Lens", "12のNFTが描く、コレクターコミュニティの現在地。", "A clear view of the collector community across twelve NFTs.", now)
          .run();
      }
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

export async function getSeriesConfig(): Promise<SeriesConfig> {
  await ensureSchema();
  const db = getD1();
  const seriesRow = await db.prepare("SELECT * FROM series WHERE id = ?").bind("main").first<Record<string, unknown>>();
  if (!seriesRow) throw new Error("Series configuration is missing");
  const [{ results: nftRows }, { results: exclusionRows }] = await Promise.all([
    db.prepare("SELECT * FROM nft_items WHERE series_id = ? ORDER BY sort_order, id").bind("main").all<Record<string, unknown>>(),
    db.prepare("SELECT * FROM excluded_addresses WHERE series_id = ? ORDER BY label, address").bind("main").all<Record<string, unknown>>(),
  ]);
  return {
    id: "main",
    titleJa: String(seriesRow.title_ja),
    titleEn: String(seriesRow.title_en),
    descriptionJa: String(seriesRow.description_ja ?? ""),
    descriptionEn: String(seriesRow.description_en ?? ""),
    heroImageKey: seriesRow.hero_image_key ? String(seriesRow.hero_image_key) : null,
    configVersion: Number(seriesRow.config_version),
    currentSnapshotId: seriesRow.current_snapshot_id ? String(seriesRow.current_snapshot_id) : null,
    nfts: nftRows.map((row) => ({
      id: String(row.id),
      nameJa: String(row.name_ja),
      nameEn: String(row.name_en),
      contractAddress: String(row.contract_address),
      imageKey: row.image_key ? String(row.image_key) : null,
      sortOrder: Number(row.sort_order),
      active: Boolean(row.active),
    })),
    exclusions: exclusionRows.map((row) => ({ id: String(row.id), address: String(row.address), label: String(row.label ?? "") })),
  };
}

export async function getLiveDashboard(): Promise<DashboardData | null> {
  const config = await getSeriesConfig();
  if (!config.currentSnapshotId) return null;
  const row = await getD1().prepare("SELECT dashboard_json FROM snapshots WHERE id = ? AND status = 'ready'")
    .bind(config.currentSnapshotId).first<{ dashboard_json: string }>();
  if (!row) return null;
  const dashboard = JSON.parse(row.dashboard_json) as DashboardData;
  return {
    ...dashboard,
    mode: "live",
    titleJa: config.titleJa,
    titleEn: config.titleEn,
    descriptionJa: config.descriptionJa,
    descriptionEn: config.descriptionEn,
    heroImageUrl: config.heroImageKey ? `/api/media/${encodeURIComponent(config.heroImageKey)}` : null,
    configVersion: config.configVersion,
  };
}

export async function getLeaderboard(page: number, pageSize: number, typeCount?: number, query?: string): Promise<LeaderboardResponse | null> {
  const config = await getSeriesConfig();
  if (!config.currentSnapshotId) return null;
  const clauses = ["snapshot_id = ?"];
  const bindings: Array<string | number> = [config.currentSnapshotId];
  if (typeCount) { clauses.push("type_count = ?"); bindings.push(typeCount); }
  if (query) { clauses.push("address LIKE ?"); bindings.push(`%${query.toLowerCase()}%`); }
  const where = clauses.join(" AND ");
  const db = getD1();
  const countRow = await db.prepare(`SELECT COUNT(*) AS total FROM snapshot_wallets WHERE ${where}`).bind(...bindings).first<{ total: number }>();
  const offset = (page - 1) * pageSize;
  const { results } = await db.prepare(`SELECT address, type_count, nft_ids_json FROM snapshot_wallets WHERE ${where} ORDER BY type_count DESC, address ASC LIMIT ? OFFSET ?`)
    .bind(...bindings, pageSize, offset).all<{ address: string; type_count: number; nft_ids_json: string }>();
  const nftCount = config.nfts.filter((nft) => nft.active).length;
  const rows: WalletRow[] = results.map((row) => ({
    address: row.address,
    typeCount: row.type_count,
    rank: Math.max(1, nftCount - row.type_count + 1),
    nftIds: JSON.parse(row.nft_ids_json) as string[],
  }));
  return { rows, page, pageSize, total: Number(countRow?.total ?? 0), demo: false };
}

export async function getWallet(address: string): Promise<WalletRow | null> {
  const config = await getSeriesConfig();
  if (!config.currentSnapshotId) return null;
  const row = await getD1().prepare("SELECT address, type_count, nft_ids_json FROM snapshot_wallets WHERE snapshot_id = ? AND address = ?")
    .bind(config.currentSnapshotId, address.toLowerCase()).first<{ address: string; type_count: number; nft_ids_json: string }>();
  if (!row) return null;
  const nftCount = config.nfts.filter((nft) => nft.active).length;
  return { address: row.address, typeCount: row.type_count, rank: Math.max(1, nftCount - row.type_count + 1), nftIds: JSON.parse(row.nft_ids_json) as string[] };
}
