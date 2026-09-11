import { addressBucket, BUILTIN_EXCLUSIONS, combinationKey, normalizeAddress } from "./analytics.mjs";
import { AlchemyOwnershipProvider, type OwnershipProvider } from "./alchemy";
import { ensureSchema, getD1, getMediaBucket, getSeriesConfig, runtimeEnv } from "./platform";
import type { DashboardData, SyncStatus } from "./types";

const OWNER_CHUNK_SIZE = 2_000;
const SQL_ROWS_PER_INSERT = 25;
const COLORS = ["#7c5cff", "#15c7d3", "#ff9d5c", "#e96fa5", "#3fd59c", "#5c8cff"];

type JobRow = {
  id: string; series_id: string; snapshot_id: string; status: string; stage: string;
  target_block: string; config_version: number; nft_index: number; page_key: string | null;
  pages_fetched: number; processed_wallets: number; total_nfts: number;
  aggregation_bucket: number; retry_count: number; error: string | null; updated_at: string;
};

function providerFromEnv(): OwnershipProvider {
  const key = runtimeEnv().ALCHEMY_API_KEY;
  if (!key) throw new Error("ALCHEMY_API_KEY is not configured");
  return new AlchemyOwnershipProvider(key);
}

export async function startSync(provider: OwnershipProvider = providerFromEnv()): Promise<SyncStatus> {
  await ensureSchema();
  const db = getD1();
  const active = await db.prepare("SELECT id FROM sync_jobs WHERE series_id = ? AND status IN ('running','paused') ORDER BY created_at DESC LIMIT 1")
    .bind("main").first<{ id: string }>();
  if (active) throw new Error("An unfinished sync already exists");
  const config = await getSeriesConfig();
  const nfts = config.nfts.filter((nft) => nft.active);
  if (!nfts.length) throw new Error("Add at least one active NFT before syncing");
  const targetBlock = await provider.getFinalizedBlock();
  const now = new Date().toISOString();
  const jobId = crypto.randomUUID();
  const snapshotId = crypto.randomUUID();
  await db.batch([
    db.prepare("INSERT INTO snapshots (id, series_id, config_version, target_block, status, dashboard_json, total_wallets, created_at) VALUES (?, ?, ?, ?, 'building', '{}', 0, ?)")
      .bind(snapshotId, "main", config.configVersion, targetBlock, now),
    db.prepare("INSERT INTO sync_jobs (id, series_id, snapshot_id, status, stage, target_block, config_version, nft_index, pages_fetched, processed_wallets, total_nfts, aggregation_bucket, retry_count, created_at, updated_at) VALUES (?, ?, ?, 'running', 'fetch', ?, ?, 0, 0, 0, ?, 0, 0, ?, ?)")
      .bind(jobId, "main", snapshotId, targetBlock, config.configVersion, nfts.length, now, now),
  ]);
  return (await getSyncStatus(jobId))!;
}

export async function getLatestSyncStatus(): Promise<SyncStatus | null> {
  await ensureSchema();
  const row = await getD1().prepare("SELECT * FROM sync_jobs WHERE series_id = ? ORDER BY created_at DESC LIMIT 1").bind("main").first<JobRow>();
  return row ? mapStatus(row) : null;
}

export async function getSyncStatus(jobId: string): Promise<SyncStatus | null> {
  await ensureSchema();
  const row = await getD1().prepare("SELECT * FROM sync_jobs WHERE id = ?").bind(jobId).first<JobRow>();
  return row ? mapStatus(row) : null;
}

export async function resumeSync(jobId: string): Promise<SyncStatus> {
  await ensureSchema();
  await getD1().prepare("UPDATE sync_jobs SET status = 'running', error = NULL, updated_at = ? WHERE id = ? AND status IN ('paused','failed')")
    .bind(new Date().toISOString(), jobId).run();
  const status = await getSyncStatus(jobId);
  if (!status) throw new Error("Sync job not found");
  return status;
}

export async function stepSync(jobId: string, provider: OwnershipProvider = providerFromEnv()): Promise<SyncStatus> {
  await ensureSchema();
  const db = getD1();
  const job = await db.prepare("SELECT * FROM sync_jobs WHERE id = ?").bind(jobId).first<JobRow>();
  if (!job) throw new Error("Sync job not found");
  if (job.status === "complete") return mapStatus(job);
  if (job.status !== "running") throw new Error("Resume the sync before continuing");
  try {
    if (job.stage === "fetch") await fetchStep(job, provider);
    else if (job.stage === "import") await importStep(job);
    else if (job.stage === "aggregate") await aggregateStep(job);
    else if (job.stage === "finalize") await finalizeStep(job);
    else throw new Error(`Unknown sync stage: ${job.stage}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected sync error";
    await db.prepare("UPDATE sync_jobs SET status = 'paused', error = ?, retry_count = retry_count + 1, updated_at = ? WHERE id = ?")
      .bind(message.slice(0, 600), new Date().toISOString(), jobId).run();
  }
  return (await getSyncStatus(jobId))!;
}

async function fetchStep(job: JobRow, provider: OwnershipProvider) {
  const db = getD1();
  const config = await getSeriesConfig();
  if (config.configVersion !== job.config_version) throw new Error("Configuration changed during sync");
  const nfts = config.nfts.filter((nft) => nft.active);
  if (job.nft_index >= nfts.length) {
    await db.prepare("UPDATE sync_jobs SET stage = 'aggregate', aggregation_bucket = 0, updated_at = ? WHERE id = ?")
      .bind(new Date().toISOString(), job.id).run();
    return;
  }
  const nft = nfts[job.nft_index];
  const page = await provider.getOwnersPage(nft.contractAddress, job.target_block, job.page_key);
  const exclusionRows = await db.prepare("SELECT address FROM excluded_addresses WHERE series_id = ?").bind(job.series_id).all<{ address: string }>();
  const exclusions = new Set([...BUILTIN_EXCLUSIONS, ...exclusionRows.results.map((row) => normalizeAddress(row.address)).filter((value): value is string => Boolean(value))]);
  const normalizedOwners = page.owners.map(normalizeAddress).filter((value): value is string => Boolean(value));
  const owners = [...new Set(normalizedOwners.filter((value) => !exclusions.has(value)))];
  const bucket = getMediaBucket();
  const statements: D1PreparedStatement[] = [];
  for (let offset = 0; offset < owners.length; offset += OWNER_CHUNK_SIZE) {
    const chunk = owners.slice(offset, offset + OWNER_CHUNK_SIZE);
    const chunkId = crypto.randomUUID();
    const key = `sync/${job.id}/${nft.id}/${chunkId}.json`;
    await bucket.put(key, JSON.stringify(chunk), { httpMetadata: { contentType: "application/json" } });
    statements.push(db.prepare("INSERT INTO sync_chunks (id, job_id, nft_id, object_key, owner_count, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)")
      .bind(chunkId, job.id, nft.id, key, chunk.length, new Date().toISOString()));
  }
  const nextNftIndex = page.pageKey ? job.nft_index : job.nft_index + 1;
  statements.push(db.prepare("UPDATE sync_jobs SET stage = ?, nft_index = ?, page_key = ?, pages_fetched = pages_fetched + 1, error = NULL, updated_at = ? WHERE id = ?")
    .bind(statements.length ? "import" : (nextNftIndex >= nfts.length ? "aggregate" : "fetch"), nextNftIndex, page.pageKey, new Date().toISOString(), job.id));
  await db.batch(statements);
}

async function importStep(job: JobRow) {
  const db = getD1();
  const chunk = await db.prepare("SELECT * FROM sync_chunks WHERE job_id = ? AND status = 'pending' ORDER BY created_at, id LIMIT 1")
    .bind(job.id).first<{ id: string; nft_id: string; object_key: string; owner_count: number }>();
  if (!chunk) {
    const nextStage = job.nft_index >= job.total_nfts ? "aggregate" : "fetch";
    await db.prepare("UPDATE sync_jobs SET stage = ?, updated_at = ? WHERE id = ?").bind(nextStage, new Date().toISOString(), job.id).run();
    return;
  }
  const object = await getMediaBucket().get(chunk.object_key);
  if (!object) {
    // Another request may have committed and cleaned up this chunk meanwhile.
    const current = await db.prepare("SELECT status FROM sync_chunks WHERE id = ?").bind(chunk.id).first<{ status: string }>();
    if (!current || current.status !== "pending") return;
    // Legacy jobs can have lost their R2 object before the import checkpoint.
    // Re-fetch the same block rather than silently omitting unknown owners.
    await db.batch([
      db.prepare("DELETE FROM staging_memberships WHERE job_id = ?").bind(job.id),
      db.prepare("DELETE FROM sync_chunks WHERE job_id = ?").bind(job.id),
      db.prepare("DELETE FROM sync_metrics WHERE job_id = ?").bind(job.id),
      db.prepare("DELETE FROM snapshot_wallets WHERE snapshot_id = ?").bind(job.snapshot_id),
      db.prepare("UPDATE sync_jobs SET stage = 'fetch', nft_index = 0, page_key = NULL, pages_fetched = 0, processed_wallets = 0, aggregation_bucket = 0, error = NULL, updated_at = ? WHERE id = ?")
        .bind(new Date().toISOString(), job.id),
    ]);
    return;
  }
  const owners = JSON.parse(await object.text()) as string[];
  const statements: D1PreparedStatement[] = [];
  for (let offset = 0; offset < owners.length; offset += SQL_ROWS_PER_INSERT) {
    const rows = owners.slice(offset, offset + SQL_ROWS_PER_INSERT);
    const placeholders = rows.map(() => "(?, ?, ?, ?)").join(",");
    const bindings = rows.flatMap((address) => [job.id, chunk.nft_id, address, addressBucket(address)]);
    statements.push(db.prepare(`INSERT OR IGNORE INTO staging_memberships (job_id, nft_id, address, bucket) VALUES ${placeholders}`).bind(...bindings));
  }
  // Memberships and their checkpoint must commit together before R2 cleanup.
  // The pending predicate also prevents retries from counting a chunk twice.
  statements.push(
    db.prepare("UPDATE sync_jobs SET processed_wallets = processed_wallets + ?, updated_at = ? WHERE id = ? AND EXISTS (SELECT 1 FROM sync_chunks WHERE id = ? AND status = 'pending')")
      .bind(chunk.owner_count, new Date().toISOString(), job.id, chunk.id),
    db.prepare("UPDATE sync_chunks SET status = 'imported' WHERE id = ?").bind(chunk.id),
  );
  await db.batch(statements);
  // A cleanup failure must not pause an already committed import.
  await getMediaBucket().delete(chunk.object_key).catch(() => {});
}

async function aggregateStep(job: JobRow) {
  if (job.aggregation_bucket > 255) {
    await getD1().prepare("UPDATE sync_jobs SET stage = 'finalize', updated_at = ? WHERE id = ?")
      .bind(new Date().toISOString(), job.id).run();
    return;
  }
  const db = getD1();
  if (!awaitActiveNftIdsCache.has(job.id)) {
    const config = await getSeriesConfig();
    awaitActiveNftIdsCache.set(job.id, config.nfts.filter((nft) => nft.active).sort((a, b) => a.sortOrder - b.sortOrder).map((nft) => nft.id));
  }
  const { results } = await db.prepare("SELECT address, nft_id FROM staging_memberships WHERE job_id = ? AND bucket = ? ORDER BY address, nft_id")
    .bind(job.id, job.aggregation_bucket).all<{ address: string; nft_id: string }>();
  const grouped = new Map<string, string[]>();
  for (const row of results) {
    const list = grouped.get(row.address) ?? [];
    if (list.at(-1) !== row.nft_id) list.push(row.nft_id);
    grouped.set(row.address, list);
  }
  const walletStatements: D1PreparedStatement[] = [];
  const walletRows = [...grouped.entries()];
  for (let offset = 0; offset < walletRows.length; offset += SQL_ROWS_PER_INSERT) {
    const rows = walletRows.slice(offset, offset + SQL_ROWS_PER_INSERT);
    const placeholders = rows.map(() => "(?, ?, ?, ?)").join(",");
    const bindings = rows.flatMap(([address, ids]) => [job.snapshot_id, address, ids.length, JSON.stringify(ids)]);
    walletStatements.push(db.prepare(`INSERT OR REPLACE INTO snapshot_wallets (snapshot_id, address, type_count, nft_ids_json) VALUES ${placeholders}`).bind(...bindings));
  }
  if (walletStatements.length) await db.batch(walletStatements);

  const metrics = new Map<string, number>();
  const add = (key: string, value = 1) => metrics.set(key, (metrics.get(key) ?? 0) + value);
  for (const ids of grouped.values()) {
    add("total");
    add(`distribution:${ids.length}`);
    for (const id of ids) add(`holder:${id}`);
    if (ids.length === 2 || ids.length === 3) add(`exact:${ids.length}:${combinationKey(ids)}`);
    for (let left = 0; left < ids.length; left += 1) {
      for (let right = left + 1; right < ids.length; right += 1) add(`overlap:${ids[left]}|${ids[right]}`);
    }
    if (ids.length === job.total_nfts - 1) {
      const activeIds = awaitActiveNftIdsCache.get(job.id) ?? [];
      const missing = activeIds.find((id) => !ids.includes(id));
      if (missing) add(`missing:${missing}`);
    }
  }
  await upsertMetrics(job.id, metrics);
  await db.prepare("UPDATE sync_jobs SET aggregation_bucket = aggregation_bucket + 1, updated_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), job.id).run();
}

const awaitActiveNftIdsCache = new Map<string, string[]>();

async function upsertMetrics(jobId: string, metrics: Map<string, number>) {
  if (!metrics.size) return;
  const db = getD1();
  const entries = [...metrics.entries()];
  const statements: D1PreparedStatement[] = [];
  for (let offset = 0; offset < entries.length; offset += 33) {
    const rows = entries.slice(offset, offset + 33);
    const placeholders = rows.map(() => "(?, ?, ?)").join(",");
    const bindings = rows.flatMap(([key, value]) => [jobId, key, value]);
    statements.push(db.prepare(`INSERT INTO sync_metrics (job_id, metric_key, value) VALUES ${placeholders} ON CONFLICT(job_id, metric_key) DO UPDATE SET value = value + excluded.value`).bind(...bindings));
  }
  await db.batch(statements);
}

async function finalizeStep(job: JobRow) {
  const db = getD1();
  const config = await getSeriesConfig();
  const nfts = config.nfts.filter((nft) => nft.active).sort((a, b) => a.sortOrder - b.sortOrder);
  const { results } = await db.prepare("SELECT metric_key, value FROM sync_metrics WHERE job_id = ?").bind(job.id).all<{ metric_key: string; value: number }>();
  const metrics = new Map(results.map((row) => [row.metric_key, Number(row.value)]));
  const holderCounts = new Map(nfts.map((nft) => [nft.id, metrics.get(`holder:${nft.id}`) ?? 0]));
  const rarity = [...nfts].sort((a, b) => (holderCounts.get(a.id) ?? 0) - (holderCounts.get(b.id) ?? 0));
  const exact = (size: number) => results.filter((row) => row.metric_key.startsWith(`exact:${size}:`)).map((row) => ({
    nftIds: row.metric_key.slice(`exact:${size}:`.length).split("|"), wallets: Number(row.value),
  })).sort((a, b) => b.wallets - a.wallets).slice(0, 20);
  const totalWallets = metrics.get("total") ?? 0;
  const fullSetWallets = metrics.get(`distribution:${nfts.length}`) ?? 0;
  const dashboard: DashboardData = {
    mode: "live",
    titleJa: config.titleJa,
    titleEn: config.titleEn,
    descriptionJa: config.descriptionJa,
    descriptionEn: config.descriptionEn,
    heroImageUrl: config.heroImageKey ? `/api/media/${encodeURIComponent(config.heroImageKey)}` : null,
    targetBlock: job.target_block,
    updatedAt: new Date().toISOString(),
    configVersion: config.configVersion,
    snapshotConfigVersion: job.config_version,
    totalWallets,
    fullSetWallets,
    completionRate: totalWallets ? Number(((fullSetWallets / totalWallets) * 100).toFixed(2)) : 0,
    nftCount: nfts.length,
    distribution: nfts.map((_, index) => ({ count: index + 1, wallets: metrics.get(`distribution:${index + 1}`) ?? 0 })),
    nfts: nfts.map((nft, index) => ({
      id: nft.id, nameJa: nft.nameJa, nameEn: nft.nameEn, contractAddress: nft.contractAddress,
      imageUrl: nft.imageKey ? `/api/media/${encodeURIComponent(nft.imageKey)}` : null,
      color: COLORS[index % COLORS.length], holderCount: holderCounts.get(nft.id) ?? 0,
      rarityRank: rarity.findIndex((item) => item.id === nft.id) + 1,
    })),
    pairCombinations: exact(2),
    tripleCombinations: exact(3),
    overlaps: results.filter((row) => row.metric_key.startsWith("overlap:")).map((row) => {
      const [left, right] = row.metric_key.slice(8).split("|");
      return { left, right, wallets: Number(row.value) };
    }),
    missingOne: nfts.map((nft) => ({ nftId: nft.id, wallets: metrics.get(`missing:${nft.id}`) ?? 0 })),
  };
  const oldSnapshot = config.currentSnapshotId;
  const statements = [
    db.prepare("UPDATE snapshots SET status = 'ready', dashboard_json = ?, total_wallets = ? WHERE id = ?")
      .bind(JSON.stringify(dashboard), totalWallets, job.snapshot_id),
    db.prepare("UPDATE series SET current_snapshot_id = ?, updated_at = ? WHERE id = ?")
      .bind(job.snapshot_id, new Date().toISOString(), job.series_id),
    db.prepare("UPDATE sync_jobs SET status = 'complete', stage = 'complete', error = NULL, updated_at = ? WHERE id = ?")
      .bind(new Date().toISOString(), job.id),
    db.prepare("DELETE FROM staging_memberships WHERE job_id = ?").bind(job.id),
    db.prepare("DELETE FROM sync_metrics WHERE job_id = ?").bind(job.id),
    db.prepare("DELETE FROM sync_chunks WHERE job_id = ?").bind(job.id),
  ];
  if (oldSnapshot && oldSnapshot !== job.snapshot_id) {
    statements.push(db.prepare("DELETE FROM snapshot_wallets WHERE snapshot_id = ?").bind(oldSnapshot));
    statements.push(db.prepare("DELETE FROM snapshots WHERE id = ?").bind(oldSnapshot));
  }
  await db.batch(statements);
  awaitActiveNftIdsCache.delete(job.id);
}

function mapStatus(row: JobRow): SyncStatus {
  return {
    id: row.id,
    status: row.status as SyncStatus["status"],
    stage: row.stage as SyncStatus["stage"],
    targetBlock: row.target_block,
    nftIndex: row.nft_index,
    totalNfts: row.total_nfts,
    pagesFetched: row.pages_fetched,
    processedWallets: row.processed_wallets,
    aggregationBucket: row.aggregation_bucket,
    error: row.error,
    updatedAt: row.updated_at,
  };
}
