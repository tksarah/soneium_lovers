import assert from "node:assert/strict";
import test from "node:test";
import { addressBucket, buildAnalytics, normalizeAddress } from "../lib/analytics.mjs";

const address = (index) => `0x${(index + 1000).toString(16).padStart(40, "0")}`;

test("normalizes addresses and creates stable 256-way buckets", () => {
  assert.equal(normalizeAddress("  0xABCDEFabcdefABCDEFabcdefABCDEFabcdefABCD  "), "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd");
  assert.equal(normalizeAddress("not-an-address"), null);
  assert.equal(addressBucket("0xff00000000000000000000000000000000000000"), 255);
});

test("aggregates a 55,000-holder contract with overlaps and exclusions", () => {
  const nftIds = Array.from({ length: 12 }, (_, index) => `nft-${index + 1}`);
  const memberships = [];
  for (let wallet = 0; wallet < 55_000; wallet += 1) {
    memberships.push({ address: address(wallet), nftId: "nft-1" });
    if (wallet < 10_000) {
      for (let nft = 2; nft <= 12; nft += 1) memberships.push({ address: address(wallet), nftId: `nft-${nft}` });
    }
  }
  memberships.push({ address: address(0).toUpperCase(), nftId: "nft-1" });
  memberships.push({ address: "0x000000000000000000000000000000000000dead", nftId: "nft-1" });
  const result = buildAnalytics(memberships, nftIds);
  assert.equal(result.totalWallets, 55_000);
  assert.equal(result.holderCounts["nft-1"], 55_000);
  assert.equal(result.holderCounts["nft-12"], 10_000);
  assert.equal(result.distribution[0].wallets, 45_000);
  assert.equal(result.distribution[11].wallets, 10_000);
  assert.equal(result.fullSetWallets, 10_000);
  assert.equal(result.overlaps.find((item) => item.left === "nft-1" && item.right === "nft-12")?.wallets, 10_000);
});

test("keeps exact combinations distinct from inclusive overlaps", () => {
  const result = buildAnalytics([
    { address: address(1), nftId: "a" }, { address: address(1), nftId: "b" },
    { address: address(2), nftId: "a" }, { address: address(2), nftId: "b" }, { address: address(2), nftId: "c" },
  ], ["a", "b", "c"]);
  assert.equal(result.pairCombinations.find((item) => item.nftIds.join("|") === "a|b")?.wallets, 1);
  assert.equal(result.overlaps.find((item) => item.left === "a" && item.right === "b")?.wallets, 2);
  assert.equal(result.missingOne.find((item) => item.nftId === "c")?.wallets, 1);
});
