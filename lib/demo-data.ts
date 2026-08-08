import type { DashboardData, WalletRow } from "./types";

const colors = ["#7c5cff", "#15c7d3", "#ff9d5c", "#e96fa5", "#3fd59c", "#5c8cff"];
const counts = [55214, 48920, 43841, 39205, 33772, 28801, 23948, 19641, 15302, 11770, 8341, 5108];
const names = ["Genesis", "Pulse", "Orbit", "Bloom", "Signal", "Drift", "Halo", "Nova", "Echo", "Prism", "Zenith", "Finale"];

export const demoDashboard: DashboardData = {
  mode: "demo",
  titleJa: "Soneium Collection Lens",
  titleEn: "Soneium Collection Lens",
  descriptionJa: "12のNFTが描く、コレクターコミュニティの現在地。",
  descriptionEn: "A clear view of the collector community across twelve NFTs.",
  heroImageUrl: null,
  targetBlock: "12,845,901",
  updatedAt: "2026-08-08T01:00:00.000Z",
  configVersion: 1,
  snapshotConfigVersion: 1,
  totalWallets: 68420,
  fullSetWallets: 1284,
  completionRate: 1.88,
  nftCount: 12,
  distribution: [
    23418, 14172, 9731, 6540, 4618, 3190, 2290, 1588, 1046, 682, 361, 1284,
  ].map((wallets, index) => ({ count: index + 1, wallets })),
  nfts: names.map((name, index) => ({
    id: `nft-${index + 1}`,
    nameJa: name,
    nameEn: name,
    contractAddress: `0x${String(index + 1).padStart(40, String((index + 3) % 10))}`.slice(0, 42),
    imageUrl: null,
    color: colors[index % colors.length],
    holderCount: counts[index],
    rarityRank: names.length - index,
  })),
  pairCombinations: [
    { nftIds: ["nft-1", "nft-2"], wallets: 4218 },
    { nftIds: ["nft-2", "nft-3"], wallets: 3640 },
    { nftIds: ["nft-1", "nft-4"], wallets: 3012 },
    { nftIds: ["nft-5", "nft-6"], wallets: 2771 },
  ],
  tripleCombinations: [
    { nftIds: ["nft-1", "nft-2", "nft-3"], wallets: 1882 },
    { nftIds: ["nft-2", "nft-3", "nft-4"], wallets: 1456 },
    { nftIds: ["nft-4", "nft-5", "nft-6"], wallets: 1088 },
  ],
  overlaps: names.flatMap((_, left) => names.slice(left + 1).map((__, offset) => ({
    left: `nft-${left + 1}`,
    right: `nft-${left + offset + 2}`,
    wallets: Math.max(420, Math.round(21800 / (left + offset + 2))),
  }))),
  missingOne: names.map((_, index) => ({ nftId: `nft-${index + 1}`, wallets: 74 + index * 23 })),
};

export const demoWallets: WalletRow[] = Array.from({ length: 180 }, (_, index) => {
  const typeCount = Math.max(1, 12 - Math.floor(index / 15));
  return {
    address: `0x${(index + 7001).toString(16).padStart(40, "0")}`,
    typeCount,
    rank: 13 - typeCount,
    nftIds: Array.from({ length: typeCount }, (__, nft) => `nft-${nft + 1}`),
  };
});
