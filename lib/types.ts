export type Locale = "ja" | "en";

export type NftDisplay = {
  id: string;
  nameJa: string;
  nameEn: string;
  contractAddress: string;
  imageUrl: string | null;
  color: string;
  holderCount: number;
  rarityRank: number;
};

export type DistributionPoint = { count: number; wallets: number };
export type CombinationPoint = { nftIds: string[]; wallets: number };
export type PairPoint = { left: string; right: string; wallets: number };
export type MissingPoint = { nftId: string; wallets: number };

export type DashboardData = {
  mode: "live" | "demo" | "empty";
  titleJa: string;
  titleEn: string;
  descriptionJa: string;
  descriptionEn: string;
  heroImageUrl: string | null;
  targetBlock: string;
  updatedAt: string;
  configVersion: number;
  snapshotConfigVersion: number;
  totalWallets: number;
  fullSetWallets: number;
  completionRate: number;
  nftCount: number;
  distribution: DistributionPoint[];
  nfts: NftDisplay[];
  pairCombinations: CombinationPoint[];
  tripleCombinations: CombinationPoint[];
  overlaps: PairPoint[];
  missingOne: MissingPoint[];
};

export type WalletRow = {
  address: string;
  typeCount: number;
  rank: number;
  nftIds: string[];
};

export type LeaderboardResponse = {
  rows: WalletRow[];
  page: number;
  pageSize: number;
  total: number;
  demo: boolean;
};

export type SyncStatus = {
  id: string;
  status: "running" | "paused" | "complete" | "failed";
  stage: "fetch" | "import" | "aggregate" | "finalize" | "complete";
  targetBlock: string;
  nftIndex: number;
  totalNfts: number;
  pagesFetched: number;
  processedWallets: number;
  aggregationBucket: number;
  error: string | null;
  updatedAt: string;
};

export type SeriesConfig = {
  id: string;
  titleJa: string;
  titleEn: string;
  descriptionJa: string;
  descriptionEn: string;
  heroImageKey: string | null;
  configVersion: number;
  currentSnapshotId: string | null;
  nfts: Array<{
    id: string;
    nameJa: string;
    nameEn: string;
    contractAddress: string;
    imageKey: string | null;
    sortOrder: number;
    active: boolean;
  }>;
  exclusions: Array<{ id: string; address: string; label: string }>;
};
