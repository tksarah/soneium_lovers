import { normalizeAddress } from "./analytics.mjs";

export type OwnersPage = { owners: string[]; pageKey: string | null };

export interface OwnershipProvider {
  getFinalizedBlock(): Promise<string>;
  getOwnersPage(contractAddress: string, block: string, pageKey?: string | null): Promise<OwnersPage>;
}

export class AlchemyOwnershipProvider implements OwnershipProvider {
  constructor(private readonly apiKey: string, private readonly fetcher: typeof fetch = fetch) {}

  async getFinalizedBlock(): Promise<string> {
    const response = await this.fetcher(`https://soneium-mainnet.g.alchemy.com/v2/${this.apiKey}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBlockByNumber", params: ["finalized", false] }),
    });
    if (!response.ok) throw new Error(`Alchemy block request failed (${response.status})`);
    const payload = await response.json() as { result?: { number?: string }; error?: { message?: string } };
    if (!payload.result?.number) throw new Error(payload.error?.message ?? "Finalized block is unavailable");
    return String(BigInt(payload.result.number));
  }

  async getOwnersPage(contractAddress: string, block: string, pageKey?: string | null): Promise<OwnersPage> {
    const url = new URL(`https://soneium-mainnet.g.alchemy.com/nft/v3/${this.apiKey}/getOwnersForContract`);
    url.searchParams.set("contractAddress", contractAddress);
    url.searchParams.set("withTokenBalances", "false");
    url.searchParams.set("block", block);
    if (pageKey) url.searchParams.set("pageKey", pageKey);
    const response = await retryFetch(() => this.fetcher(url), 3);
    if (!response.ok) throw new Error(`Alchemy owner request failed (${response.status})`);
    const payload = await response.json() as { owners?: Array<string | { ownerAddress?: string }>; pageKey?: string | null };
    const owners = (payload.owners ?? []).map((owner) => normalizeAddress(typeof owner === "string" ? owner : owner.ownerAddress)).filter((owner): owner is string => Boolean(owner));
    return { owners, pageKey: payload.pageKey ?? null };
  }
}

async function retryFetch(request: () => Promise<Response>, attempts: number): Promise<Response> {
  let last: Response | null = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    last = await request();
    if (last.ok || ![429, 500, 502, 503, 504].includes(last.status)) return last;
    await new Promise((resolve) => setTimeout(resolve, 350 * (2 ** attempt)));
  }
  return last!;
}
