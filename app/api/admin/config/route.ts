import { normalizeAddress } from "@/lib/analytics.mjs";
import { requireAdminApi } from "@/lib/admin-auth";
import { ensureSchema, getD1, getSeriesConfig } from "@/lib/platform";

type ConfigPayload = {
  titleJa?: string; titleEn?: string; descriptionJa?: string; descriptionEn?: string;
  nfts?: Array<{ id?: string; nameJa?: string; nameEn?: string; contractAddress?: string; imageKey?: string | null; active?: boolean }>;
  exclusions?: Array<{ id?: string; address?: string; label?: string }>;
};

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;
  return Response.json({ config: await getSeriesConfig() });
}

export async function PUT(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  await ensureSchema();
  const db = getD1();
  const active = await db.prepare("SELECT id FROM sync_jobs WHERE series_id = 'main' AND status IN ('running','paused') LIMIT 1").first();
  if (active) return Response.json({ error: "Finish or discard the current sync before changing configuration" }, { status: 409 });
  const payload = await request.json() as ConfigPayload;
  const titleJa = payload.titleJa?.trim() || "Soneium Collection Lens";
  const titleEn = payload.titleEn?.trim() || titleJa;
  const nfts = (payload.nfts ?? []).map((nft, index) => ({
    id: nft.id || crypto.randomUUID(), nameJa: nft.nameJa?.trim() || `NFT ${index + 1}`,
    nameEn: nft.nameEn?.trim() || nft.nameJa?.trim() || `NFT ${index + 1}`,
    contractAddress: normalizeAddress(nft.contractAddress), imageKey: nft.imageKey ?? null,
    active: nft.active !== false, sortOrder: index,
  }));
  if (nfts.some((nft) => !nft.contractAddress)) return Response.json({ error: "Every NFT needs a valid 0x contract address" }, { status: 400 });
  if (new Set(nfts.map((nft) => nft.contractAddress)).size !== nfts.length) return Response.json({ error: "Contract addresses must be unique" }, { status: 400 });
  const exclusions = (payload.exclusions ?? []).map((item) => ({ id: item.id || crypto.randomUUID(), address: normalizeAddress(item.address), label: item.label?.trim() || "" }));
  if (exclusions.some((item) => !item.address)) return Response.json({ error: "An exclusion address is invalid" }, { status: 400 });
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db.prepare("UPDATE series SET title_ja = ?, title_en = ?, description_ja = ?, description_en = ?, config_version = config_version + 1, updated_at = ? WHERE id = 'main'")
      .bind(titleJa, titleEn, payload.descriptionJa?.trim() ?? "", payload.descriptionEn?.trim() ?? "", now),
    db.prepare("DELETE FROM nft_items WHERE series_id = 'main'"),
    db.prepare("DELETE FROM excluded_addresses WHERE series_id = 'main'"),
  ];
  for (const nft of nfts) statements.push(db.prepare("INSERT INTO nft_items (id, series_id, name_ja, name_en, contract_address, image_key, sort_order, active, updated_at) VALUES (?, 'main', ?, ?, ?, ?, ?, ?, ?)")
    .bind(nft.id, nft.nameJa, nft.nameEn, nft.contractAddress, nft.imageKey, nft.sortOrder, nft.active ? 1 : 0, now));
  for (const item of exclusions) statements.push(db.prepare("INSERT INTO excluded_addresses (id, series_id, address, label) VALUES (?, 'main', ?, ?)")
    .bind(item.id, item.address, item.label));
  await db.batch(statements);
  return Response.json({ config: await getSeriesConfig() });
}
