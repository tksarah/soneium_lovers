const ADDRESS_RE = /^0x[0-9a-f]{40}$/;

export const BUILTIN_EXCLUSIONS = new Set([
  "0x0000000000000000000000000000000000000000",
  "0x000000000000000000000000000000000000dead",
]);

export function normalizeAddress(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return ADDRESS_RE.test(normalized) ? normalized : null;
}

export function addressBucket(address) {
  const normalized = normalizeAddress(address);
  return normalized ? Number.parseInt(normalized.slice(2, 4), 16) : 0;
}

export function combinationKey(ids) {
  return [...new Set(ids)].sort().join("|");
}

export function buildAnalytics(memberships, nftIds, excluded = []) {
  const known = new Set(nftIds);
  const excludedSet = new Set([
    ...BUILTIN_EXCLUSIONS,
    ...excluded.map(normalizeAddress).filter(Boolean),
  ]);
  const wallets = new Map();

  for (const item of memberships) {
    const address = normalizeAddress(item.address);
    if (!address || excludedSet.has(address) || !known.has(item.nftId)) continue;
    const set = wallets.get(address) ?? new Set();
    set.add(item.nftId);
    wallets.set(address, set);
  }

  const distribution = Array.from({ length: nftIds.length }, (_, index) => ({
    count: index + 1,
    wallets: 0,
  }));
  const holderCounts = Object.fromEntries(nftIds.map((id) => [id, 0]));
  const exactPairs = new Map();
  const exactTriples = new Map();
  const overlaps = new Map();
  const missingOne = Object.fromEntries(nftIds.map((id) => [id, 0]));

  for (const set of wallets.values()) {
    const ids = [...set].sort();
    distribution[ids.length - 1].wallets += 1;
    for (const id of ids) holderCounts[id] += 1;
    if (ids.length === 2) exactPairs.set(combinationKey(ids), (exactPairs.get(combinationKey(ids)) ?? 0) + 1);
    if (ids.length === 3) exactTriples.set(combinationKey(ids), (exactTriples.get(combinationKey(ids)) ?? 0) + 1);
    for (let left = 0; left < ids.length; left += 1) {
      for (let right = left + 1; right < ids.length; right += 1) {
        const key = combinationKey([ids[left], ids[right]]);
        overlaps.set(key, (overlaps.get(key) ?? 0) + 1);
      }
    }
    if (ids.length === nftIds.length - 1) {
      const owned = new Set(ids);
      const missing = nftIds.find((id) => !owned.has(id));
      if (missing) missingOne[missing] += 1;
    }
  }

  const list = (map) => [...map.entries()]
    .map(([key, count]) => ({ nftIds: key.split("|"), wallets: count }))
    .sort((a, b) => b.wallets - a.wallets || a.nftIds.join().localeCompare(b.nftIds.join()));

  return {
    totalWallets: wallets.size,
    fullSetWallets: distribution.at(-1)?.wallets ?? 0,
    distribution,
    holderCounts,
    pairCombinations: list(exactPairs),
    tripleCombinations: list(exactTriples),
    overlaps: list(overlaps).map((entry) => ({
      left: entry.nftIds[0], right: entry.nftIds[1], wallets: entry.wallets,
    })),
    missingOne: Object.entries(missingOne).map(([nftId, count]) => ({ nftId, wallets: count })),
    wallets: [...wallets.entries()].map(([address, set]) => ({
      address,
      nftIds: [...set].sort(),
      typeCount: set.size,
      rank: Math.max(1, nftIds.length - set.size + 1),
    })).sort((a, b) => b.typeCount - a.typeCount || a.address.localeCompare(b.address)),
  };
}
