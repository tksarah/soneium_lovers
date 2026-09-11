import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import ts from "typescript";

// Run the real sync implementation against transactional SQLite and faulting R2.
const source = await readFile(new URL("../lib/sync.ts", import.meta.url), "utf8");
const platform = await readFile(new URL("../lib/platform.ts", import.meta.url), "utf8");
const analyticsUrl = new URL("../lib/analytics.mjs", import.meta.url).href;
const compiled = ts.transpileModule(source
  .replace('"./analytics.mjs"', JSON.stringify(analyticsUrl))
  .replace(/import .* from "\.\/alchemy";/, "")
  .replace(/import .* from "\.\/platform";/, "const { ensureSchema, getD1, getMediaBucket, getSeriesConfig, runtimeEnv } = globalThis.syncTestPlatform;"),
{ compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;

async function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  for (const [, statement] of platform.matchAll(/`(CREATE [^`]+)`/g)) sql.exec(statement);
  sql.exec(`INSERT INTO sync_jobs (id,series_id,snapshot_id,status,stage,target_block,config_version,nft_index,pages_fetched,total_nfts,created_at,updated_at)
    VALUES ('job','main','building','running','import','27816812',1,1,2,12,'now','now');
    INSERT INTO sync_chunks VALUES ('chunk','job','nft','owners.json',2,'pending','now');
    INSERT INTO series (id,slug,title_ja,title_en,current_snapshot_id,updated_at) VALUES ('main','main','','','published','now');`);
  const objects = new Map([["owners.json", JSON.stringify(["0x" + "1".repeat(40), "0x" + "2".repeat(40)])]]);
  const faults = { commit: false, cleanup: false };
  const db = {
    prepare(query) {
      let args = [];
      return { bind(...values) { args = values; return this; },
        async first() { return sql.prepare(query).get(...args) ?? null; },
        async all() { return { results: sql.prepare(query).all(...args) }; },
        async run() { return sql.prepare(query).run(...args); },
      };
    },
    async batch(statements) {
      sql.exec("BEGIN");
      try {
        for (const statement of statements) await statement.run();
        if (faults.commit) { faults.commit = false; throw new Error("Injected commit failure"); }
        sql.exec("COMMIT");
      } catch (error) { sql.exec("ROLLBACK"); throw error; }
    },
  };
  globalThis.syncTestPlatform = {
    ensureSchema: async () => {}, getD1: () => db, runtimeEnv: () => ({}),
    getSeriesConfig: async () => ({ configVersion: 1, nfts: [{ id: "nft", active: true, contractAddress: "contract" }] }),
    getMediaBucket: () => ({
      get: async (key) => objects.has(key) ? { text: async () => objects.get(key) } : null,
      put: async (key, body) => objects.set(key, body),
      delete: async (key) => {
        assert.equal(sql.prepare("SELECT status FROM sync_chunks WHERE id='chunk'").get()?.status, "imported");
        if (faults.cleanup) throw new Error("Injected R2 failure");
        objects.delete(key);
      },
    }),
  };
  const sync = await import(`data:text/javascript;base64,${Buffer.from(compiled + `\n// ${crypto.randomUUID()}`).toString("base64")}`);
  return { sql, objects, faults, sync };
}

test("failed import commit retains R2 and retry imports every owner exactly once", async (t) => {
  const { sync, faults, objects, sql } = await fixture(t);
  faults.commit = true;
  assert.equal((await sync.stepSync("job", {})).status, "paused");
  assert.equal(objects.size, 1);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM staging_memberships").get().n, 0);
  await sync.resumeSync("job");
  assert.equal((await sync.stepSync("job", {})).processedWallets, 2);
  assert.equal(objects.size, 0);
  assert.equal((await sync.stepSync("job", {})).processedWallets, 2);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM staging_memberships").get().n, 2);
});

test("R2 cleanup failure does not pause or repeat a committed import", async (t) => {
  const { sync, faults } = await fixture(t);
  faults.cleanup = true;
  assert.equal((await sync.stepSync("job", {})).status, "running");
  assert.equal((await sync.stepSync("job", {})).processedWallets, 2);
});

test("legacy missing chunk restarts at the same block without replacing published data", async (t) => {
  const { sync, objects, sql } = await fixture(t);
  objects.clear();
  const status = await sync.stepSync("job", {});
  assert.equal(status.stage, "fetch");
  assert.equal(status.status, "running");
  assert.equal(status.targetBlock, "27816812");
  assert.equal(status.nftIndex, 0);
  assert.equal(status.pagesFetched, 0);
  assert.equal(sql.prepare("SELECT current_snapshot_id FROM series").get().current_snapshot_id, "published");
  let block;
  await sync.stepSync("job", { getOwnersPage: async (_contract, target) => { block = target; return { owners: ["0x" + "3".repeat(40)], pageKey: null }; } });
  assert.equal(block, "27816812");
  assert.equal((await sync.getSyncStatus("job")).stage, "import");
});
