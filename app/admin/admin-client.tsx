"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import type { SeriesConfig, SyncStatus } from "@/lib/types";

export function AdminClient({ initialConfig, initialSync, adminEmail }: { initialConfig: SeriesConfig; initialSync: SyncStatus | null; adminEmail: string }) {
  const [config, setConfig] = useState(initialConfig);
  const [sync, setSync] = useState(initialSync);
  const [saving, setSaving] = useState(false);
  const [heroSaving, setHeroSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (sync?.status !== "running") return;
    const timer = window.setTimeout(async () => {
      const response = await fetch("/api/admin/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "step", jobId: sync.id }) });
      const payload = await response.json() as { sync?: SyncStatus; error?: string };
      if (payload.sync) setSync(payload.sync);
      if (payload.error) setMessage(payload.error);
    }, 160);
    return () => window.clearTimeout(timer);
  }, [sync]);

  function patchNft(index: number, patch: Partial<SeriesConfig["nfts"][number]>) {
    setConfig((current) => ({ ...current, nfts: current.nfts.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) }));
  }

  async function save() {
    setSaving(true); setMessage("");
    const response = await fetch("/api/admin/config", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(config) });
    const payload = await response.json() as { config?: SeriesConfig; error?: string };
    setSaving(false);
    if (!response.ok || !payload.config) { setMessage(payload.error ?? "保存できませんでした。"); return; }
    setConfig(payload.config); setMessage("設定を保存しました。公開データへ反映するには手動集計を実行してください。");
  }

  async function upload(index: number, file: File) {
    const form = new FormData(); form.append("file", file);
    const response = await fetch("/api/admin/upload", { method: "POST", body: form });
    const payload = await response.json() as { key?: string; error?: string };
    if (payload.key) patchNft(index, { imageKey: payload.key });
    else setMessage(payload.error ?? "画像をアップロードできませんでした。");
  }

  async function uploadHero(file: File) {
    setHeroSaving(true); setMessage("");
    const form = new FormData(); form.append("file", file);
    const response = await fetch("/api/admin/hero-image", { method: "POST", body: form });
    const payload = await response.json() as { key?: string; error?: string };
    setHeroSaving(false);
    if (!response.ok || !payload.key) { setMessage(payload.error ?? "HERO画像をアップロードできませんでした。"); return; }
    setConfig((current) => ({ ...current, heroImageKey: payload.key! }));
    setMessage("HERO画像を更新しました。公開ページへ自動的に反映されます。");
  }

  async function removeHero() {
    if (!config.heroImageKey || !window.confirm("HERO画像を削除しますか？")) return;
    setHeroSaving(true); setMessage("");
    const response = await fetch("/api/admin/hero-image", { method: "DELETE" });
    const payload = await response.json() as { error?: string };
    setHeroSaving(false);
    if (!response.ok) { setMessage(payload.error ?? "HERO画像を削除できませんでした。"); return; }
    setConfig((current) => ({ ...current, heroImageKey: null }));
    setMessage("HERO画像を削除しました。公開ページでは標準ビジュアルを表示します。");
  }

  async function startSync() {
    setMessage("");
    const response = await fetch("/api/admin/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "start" }) });
    const payload = await response.json() as { sync?: SyncStatus; error?: string };
    if (payload.sync) setSync(payload.sync); else setMessage(payload.error ?? "集計を開始できませんでした。");
  }

  async function resumeSync() {
    if (!sync) return;
    const response = await fetch("/api/admin/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "resume", jobId: sync.id }) });
    const payload = await response.json() as { sync?: SyncStatus; error?: string };
    if (payload.sync) setSync(payload.sync); else setMessage(payload.error ?? "再開できませんでした。");
  }

  const progress = sync ? sync.stage === "aggregate" ? 72 + Math.round((sync.aggregationBucket / 256) * 27) : sync.stage === "complete" ? 100 : Math.min(70, Math.round((sync.nftIndex / Math.max(sync.totalNfts, 1)) * 70)) : 0;

  return <main className="admin-shell">
    <header className="admin-header"><Link className="brand" href="/"><span className="brand-mark">S</span><span>COLLECTION<br />LENS</span></Link><div><span>{adminEmail}</span><a href="/signout-with-chatgpt?return_to=/">Sign out</a></div></header>
    <div className="admin-title"><div><span className="mini-label">COLLECTION CONTROL</span><h1>シリーズ管理</h1><p>公開情報、NFTコントラクト、除外アドレス、手動集計を管理します。</p></div><a href="/" target="_blank">公開ページ ↗</a></div>
    {message && <div className="admin-message">{message}</div>}
    <section className="admin-panel"><div className="admin-section-title"><div><span>01</span><h2>表示設定</h2></div><small>CONFIG VERSION {config.configVersion}</small></div><div className="form-grid"><label>サイト名（日本語）<input value={config.titleJa} onChange={(event) => setConfig({ ...config, titleJa: event.target.value })} /></label><label>Site title (English)<input value={config.titleEn} onChange={(event) => setConfig({ ...config, titleEn: event.target.value })} /></label><label>説明（日本語）<textarea value={config.descriptionJa} onChange={(event) => setConfig({ ...config, descriptionJa: event.target.value })} /></label><label>Description (English)<textarea value={config.descriptionEn} onChange={(event) => setConfig({ ...config, descriptionEn: event.target.value })} /></label></div><div className="hero-setting"><div className="hero-preview">{config.heroImageKey ? <Image src={`/api/media/${encodeURIComponent(config.heroImageKey)}`} alt="" fill sizes="280px" unoptimized /> : <span>HERO IMAGE</span>}</div><div><h3>HERO画像</h3><p>公開ページ右側のキービジュアルです。正方形の1200×1200px以上を推奨します。PNG・JPEG・WebP・GIF、最大8MB。</p><div className="hero-setting-actions"><label className="ghost-button"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={heroSaving} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadHero(file); event.target.value = ""; }} />{heroSaving ? "処理中…" : config.heroImageKey ? "画像を変更" : "画像を選択"}</label>{config.heroImageKey && <button className="ghost-button danger-button" disabled={heroSaving} onClick={removeHero}>画像を削除</button>}</div></div></div></section>
    <section className="admin-panel"><div className="admin-section-title"><div><span>02</span><h2>NFTコントラクト</h2></div><button className="ghost-button" onClick={() => setConfig({ ...config, nfts: [...config.nfts, { id: crypto.randomUUID(), nameJa: "", nameEn: "", contractAddress: "", imageKey: null, sortOrder: config.nfts.length, active: true }] })}>＋ NFTを追加</button></div><div className="admin-nft-list">{config.nfts.map((nft, index) => <article key={nft.id} className="admin-nft-row"><div className="admin-nft-index">{String(index + 1).padStart(2, "0")}</div><div className="admin-image"><span>{nft.imageKey ? "✓" : "IMG"}</span><label><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => event.target.files?.[0] && upload(index, event.target.files[0])} />変更</label></div><div className="admin-nft-fields"><input placeholder="NFT名" value={nft.nameJa} onChange={(event) => patchNft(index, { nameJa: event.target.value })} /><input placeholder="NFT name" value={nft.nameEn} onChange={(event) => patchNft(index, { nameEn: event.target.value })} /><input className="contract-input" placeholder="0x contract address" value={nft.contractAddress} onChange={(event) => patchNft(index, { contractAddress: event.target.value })} /></div><label className="toggle"><input type="checkbox" checked={nft.active} onChange={(event) => patchNft(index, { active: event.target.checked })} /><span />公開</label><div className="row-actions"><button disabled={index === 0} onClick={() => setConfig((current) => { const items = [...current.nfts]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; return { ...current, nfts: items }; })}>↑</button><button disabled={index === config.nfts.length - 1} onClick={() => setConfig((current) => { const items = [...current.nfts]; [items[index + 1], items[index]] = [items[index], items[index + 1]]; return { ...current, nfts: items }; })}>↓</button><button className="danger" onClick={() => setConfig({ ...config, nfts: config.nfts.filter((_, itemIndex) => itemIndex !== index) })}>×</button></div></article>)}</div></section>
    <section className="admin-grid"><div className="admin-panel"><div className="admin-section-title"><div><span>03</span><h2>除外アドレス</h2></div><button className="ghost-button" onClick={() => setConfig({ ...config, exclusions: [...config.exclusions, { id: crypto.randomUUID(), address: "", label: "" }] })}>＋ 追加</button></div><p className="admin-help">運営ウォレットや取引所など、ランキングから除外したいアドレスを登録します。</p>{config.exclusions.map((item, index) => <div className="exclusion-row" key={item.id}><input placeholder="ラベル" value={item.label} onChange={(event) => setConfig({ ...config, exclusions: config.exclusions.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row) })} /><input placeholder="0x..." value={item.address} onChange={(event) => setConfig({ ...config, exclusions: config.exclusions.map((row, rowIndex) => rowIndex === index ? { ...row, address: event.target.value } : row) })} /><button onClick={() => setConfig({ ...config, exclusions: config.exclusions.filter((_, rowIndex) => rowIndex !== index) })}>×</button></div>)}</div>
      <div className="admin-panel sync-panel"><div className="admin-section-title"><div><span>04</span><h2>手動集計</h2></div><span className={`sync-status ${sync?.status ?? "idle"}`}>{sync?.status ?? "未実行"}</span></div>{sync ? <><div className="sync-progress"><i><b style={{ width: `${progress}%` }} /></i><strong>{progress}%</strong></div><dl><div><dt>対象ブロック</dt><dd>{sync.targetBlock}</dd></div><div><dt>進行段階</dt><dd>{sync.stage}</dd></div><div><dt>NFT取得</dt><dd>{sync.nftIndex} / {sync.totalNfts}</dd></div><div><dt>APIページ</dt><dd>{sync.pagesFetched}</dd></div><div><dt>処理済み保有関係</dt><dd>{sync.processedWallets.toLocaleString()}</dd></div></dl>{sync.error && <div className="sync-error">{sync.error}</div>}{sync.status === "running" ? <button className="primary-admin-button" disabled>集計中…</button> : sync.status === "paused" || sync.status === "failed" ? <button className="primary-admin-button" onClick={resumeSync}>続きから再開</button> : <button className="primary-admin-button" onClick={startSync}>新しい集計を開始</button>}</> : <><p className="admin-help">Alchemyから確定ブロック時点のホルダーを取得し、公開スナップショットを作成します。</p><button className="primary-admin-button" onClick={startSync}>集計を開始</button></>}</div></section>
    <div className="admin-savebar"><span>HERO画像は即時反映され、集計に関係する設定は次回の手動集計で公開数値へ反映されます。</span><button onClick={save} disabled={saving || sync?.status === "running" || sync?.status === "paused"}>{saving ? "保存中…" : "設定を保存"}</button></div>
  </main>;
}
