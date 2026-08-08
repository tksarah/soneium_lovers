import { demoWallets } from "@/lib/demo-data";
import { getLeaderboard } from "@/lib/platform";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const pageSize = Math.min(100, Math.max(10, Number(url.searchParams.get("pageSize") ?? 20)));
  const typeCount = Number(url.searchParams.get("typeCount") ?? 0) || undefined;
  const query = url.searchParams.get("q")?.trim().toLowerCase() || undefined;
  try {
    const live = await getLeaderboard(page, pageSize, typeCount, query);
    if (live) return Response.json(live);
  } catch { /* local preview uses the honest demo dataset */ }
  const filtered = demoWallets.filter((row) => (!typeCount || row.typeCount === typeCount) && (!query || row.address.includes(query)));
  return Response.json({ rows: filtered.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: filtered.length, demo: true });
}
