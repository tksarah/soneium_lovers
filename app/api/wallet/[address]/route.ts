import { demoWallets } from "@/lib/demo-data";
import { getLiveDashboard, getWallet } from "@/lib/platform";
import { normalizeAddress } from "@/lib/analytics.mjs";

export async function GET(_request: Request, context: { params: Promise<{ address: string }> }) {
  const { address: raw } = await context.params;
  const address = normalizeAddress(raw);
  if (!address) return Response.json({ error: "Invalid wallet address" }, { status: 400 });
  try {
    const live = await getLiveDashboard();
    if (live) return Response.json({ wallet: await getWallet(address), demo: false });
  } catch { /* fall through */ }
  const wallet = demoWallets.find((row) => row.address === address) ?? null;
  return Response.json({ wallet, demo: true });
}
