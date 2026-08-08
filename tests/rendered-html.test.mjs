import assert from "node:assert/strict";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }), {
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the collection dashboard", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Soneium Collection Lens/i);
  assert.match(html, /ユニーク保有ウォレット/);
  assert.match(html, /コレクターランキング/);
  assert.match(html, /最終更新/);
  assert.match(html, /数値は集計時点のスナップショットです。/);
  assert.match(html, /READ ONLY/);
  assert.doesNotMatch(html, /組み合わせ|BLOCK 12,845,901/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});
