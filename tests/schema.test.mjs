import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

test("leaderboard lookup uses its snapshot/type/address index", async () => {
  const sql = await readFile(new URL("../drizzle/0000_lazy_doctor_octopus.sql", import.meta.url), "utf8");
  const followup = await readFile(new URL("../drizzle/0001_late_silvermane.sql", import.meta.url), "utf8");
  const db = new DatabaseSync(":memory:");
  for (const statement of `${sql}\n${followup}`.split("--> statement-breakpoint").map((value) => value.trim()).filter(Boolean)) db.exec(statement);
  const plan = db.prepare("EXPLAIN QUERY PLAN SELECT address, type_count, nft_ids_json FROM snapshot_wallets WHERE snapshot_id = ? AND type_count = ? ORDER BY type_count DESC, address ASC LIMIT ? OFFSET ?")
    .all("snapshot-a", 12, 20, 0);
  assert.match(plan.map((row) => String(row.detail)).join("\n"), /idx_wallet_leaderboard/);
  db.close();
});
