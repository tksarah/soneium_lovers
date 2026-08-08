"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { demoDashboard, demoWallets } from "@/lib/demo-data";
import type { DashboardData, LeaderboardResponse, Locale, WalletRow } from "@/lib/types";

const copy = {
  ja: {
    overview: "概要", collection: "コレクション", combinations: "組み合わせ", ranking: "ランキング",
    connect: "ウォレットを確認", total: "ユニーク保有ウォレット", complete: "コンプリート", rate: "達成率",
    block: "集計ブロック", updated: "最終手動集計", distribution: "何種類持っている？",
    distributionSub: "シリーズ内で保有しているNFT種類数ごとのウォレット分布",
    kinds: "種類", wallets: "ウォレット", holders: "ホルダー", rare: "希少順位",
    pair: "2種類だけの人気ペア", triple: "3種類だけの人気セット", overlap: "保有の重なり",
    missing: "あと1つでコンプリート", missingSub: "そのNFTが不足しているウォレット数",
    leaderboard: "コレクターランキング", search: "アドレスを検索", all: "すべて",
    prev: "前へ", next: "次へ", walletTitle: "あなたのコレクション", address: "ウォレットアドレス",
    check: "確認する", browserWallet: "ウォレット接続", held: "保有中", notHeld: "未保有",
    noWallet: "このスナップショットでは対象NFTの保有が見つかりませんでした。",
    demo: "プレビュー用データ", demoNote: "管理画面からNFTを登録して初回集計を完了すると、実データに切り替わります。",
    stale: "設定更新待ち", staleNote: "NFT設定が変更されています。次の手動集計が完了するまで、数値は以前の構成に基づきます。",
    disclosure: "表示するのは人数ではなくウォレットアドレス数です。数値は最終手動集計時点のスナップショットです。",
    admin: "管理画面", viewExplorer: "Blockscoutで表示", completion: "コレクション達成度",
  },
  en: {
    overview: "Overview", collection: "Collection", combinations: "Combinations", ranking: "Leaderboard",
    connect: "Check wallet", total: "Unique holder wallets", complete: "Complete sets", rate: "Completion rate",
    block: "Snapshot block", updated: "Last manual sync", distribution: "How many types?",
    distributionSub: "Wallet distribution by the number of distinct NFTs held in this series",
    kinds: "types", wallets: "wallets", holders: "holders", rare: "rarity rank",
    pair: "Popular exact pairs", triple: "Popular exact trios", overlap: "Co-ownership overlap",
    missing: "One away from complete", missingSub: "Wallets missing this final NFT",
    leaderboard: "Collector leaderboard", search: "Search address", all: "All",
    prev: "Previous", next: "Next", walletTitle: "Your collection", address: "Wallet address",
    check: "Check", browserWallet: "Connect wallet", held: "Held", notHeld: "Missing",
    noWallet: "No qualifying NFT holdings were found in this snapshot.",
    demo: "Preview data", demoNote: "Add NFTs in the admin and complete the first sync to replace this preview with live data.",
    stale: "Sync required", staleNote: "NFT configuration has changed. Values remain based on the previous configuration until the next manual sync completes.",
    disclosure: "These are wallet address counts, not people. Values reflect the most recent manual snapshot.",
    admin: "Admin", viewExplorer: "View on Blockscout", completion: "Collection completion",
  },
} as const;

const number = new Intl.NumberFormat("en-US");

export function DashboardClient() {
  const [locale, setLocale] = useState<Locale>("ja");
  const [data, setData] = useState<DashboardData>(demoDashboard);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse>({ rows: demoWallets.slice(0, 20), page: 1, pageSize: 20, total: demoWallets.length, demo: true });
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState(0);
  const [query, setQuery] = useState("");
  const [walletInput, setWalletInput] = useState("");
  const [wallet, setWallet] = useState<WalletRow | null | undefined>(undefined);
  const [walletError, setWalletError] = useState("");
  const t = copy[locale];

  useEffect(() => {
    const saved = window.localStorage.getItem("collection-lens-locale");
    if (saved === "en" || saved === "ja") window.setTimeout(() => setLocale(saved), 0);
    fetch("/api/dashboard").then((response) => response.json()).then(setData).catch(() => undefined);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (typeFilter) params.set("typeCount", String(typeFilter));
    if (query.trim()) params.set("q", query.trim());
    const timer = window.setTimeout(() => {
      fetch(`/api/leaderboard?${params}`).then((response) => response.json()).then(setLeaderboard).catch(() => undefined);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [page, typeFilter, query]);

  const name = (id: string) => {
    const nft = data.nfts.find((item) => item.id === id);
    return nft ? (locale === "ja" ? nft.nameJa : nft.nameEn) : id;
  };
  const maxDistribution = Math.max(...data.distribution.map((point) => point.wallets), 1);
  const maxOverlap = Math.max(...data.overlaps.map((point) => point.wallets), 1);
  const overlapMap = useMemo(() => new Map(data.overlaps.flatMap((point) => [
    [`${point.left}|${point.right}`, point.wallets], [`${point.right}|${point.left}`, point.wallets],
  ])), [data.overlaps]);

  function changeLocale(next: Locale) {
    setLocale(next);
    window.localStorage.setItem("collection-lens-locale", next);
    document.documentElement.lang = next;
  }

  async function checkWallet(address = walletInput) {
    const normalized = address.trim().toLowerCase();
    setWalletError("");
    if (!/^0x[0-9a-f]{40}$/.test(normalized)) { setWalletError(locale === "ja" ? "有効な0xアドレスを入力してください。" : "Enter a valid 0x address."); return; }
    const response = await fetch(`/api/wallet/${normalized}`);
    const payload = await response.json() as { wallet?: WalletRow | null; error?: string };
    if (!response.ok) { setWalletError(payload.error ?? "Lookup failed"); return; }
    setWalletInput(normalized);
    setWallet(payload.wallet ?? null);
  }

  async function connectWallet() {
    const ethereum = (window as typeof window & { ethereum?: { request(args: { method: string }): Promise<string[]> } }).ethereum;
    if (!ethereum) { setWalletError(locale === "ja" ? "ブラウザウォレットが見つかりません。" : "No browser wallet was found."); return; }
    try {
      const accounts = await ethereum.request({ method: "eth_requestAccounts" });
      if (accounts[0]) await checkWallet(accounts[0]);
    } catch { setWalletError(locale === "ja" ? "ウォレット接続がキャンセルされました。" : "Wallet connection was cancelled."); }
  }

  return (
    <main>
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Soneium Collection Lens home"><span className="brand-mark">S</span><span>COLLECTION<br />LENS</span></a>
        <nav aria-label="Primary"><a href="#overview">{t.overview}</a><a href="#collection">{t.collection}</a><a href="#combinations">{t.combinations}</a><a href="#ranking">{t.ranking}</a></nav>
        <div className="header-actions"><div className="locale-switch" aria-label="Language"><button className={locale === "ja" ? "active" : ""} onClick={() => changeLocale("ja")}>JP</button><button className={locale === "en" ? "active" : ""} onClick={() => changeLocale("en")}>EN</button></div><a className="admin-link" href="/admin">{t.admin}</a></div>
      </header>

      <section className="hero" id="top">
        <div className="eyebrow"><span className="status-dot" /> SONEIUM MAINNET · COLLECTION INTELLIGENCE</div>
        <h1>{locale === "ja" ? data.titleJa : data.titleEn}</h1>
        <p>{locale === "ja" ? data.descriptionJa : data.descriptionEn}</p>
        <div className="hero-actions"><a className="primary-button" href="#wallet-check">{t.connect}<span>↗</span></a><span className="snapshot-note">BLOCK {data.targetBlock} · {new Date(data.updatedAt).toLocaleDateString(locale === "ja" ? "ja-JP" : "en-US")}</span></div>
        <div className="hero-orbits" aria-hidden="true"><i /><i /><i /><span>{data.nftCount}<small>NFTs</small></span></div>
      </section>

      {data.mode === "demo" && <div className="demo-banner"><strong>{t.demo}</strong><span>{t.demoNote}</span></div>}
      {data.mode === "live" && data.configVersion !== data.snapshotConfigVersion && <div className="demo-banner"><strong>{t.stale}</strong><span>{t.staleNote}</span></div>}

      <section className="metric-grid" id="overview">
        <Metric label={t.total} value={number.format(data.totalWallets)} accent="violet" />
        <Metric label={t.complete} value={number.format(data.fullSetWallets)} suffix={`/ ${data.nftCount}`} accent="cyan" />
        <Metric label={t.rate} value={data.completionRate.toFixed(2)} suffix="%" accent="orange" />
        <Metric label={t.block} value={data.targetBlock} small accent="pink" />
      </section>

      <section className="panel distribution-panel">
        <SectionHeading index="01" title={t.distribution} description={t.distributionSub} />
        <div className="distribution-chart">
          {data.distribution.map((point) => <div className="distribution-column" key={point.count} title={`${point.count}: ${number.format(point.wallets)}`}><strong>{number.format(point.wallets)}</strong><div className="bar-track"><div className="bar-fill" style={{ height: `${Math.max(4, (point.wallets / maxDistribution) * 100)}%` }} /></div><span>{point.count}</span></div>)}
        </div>
        <div className="axis-label">{locale === "ja" ? "保有しているNFTの種類数" : "Number of distinct NFT types held"} →</div>
      </section>

      <section className="content-section" id="collection">
        <SectionHeading index="02" title={t.collection} description={locale === "ja" ? "各NFTの現在のリーチと、シリーズ内での希少性" : "Current reach and relative scarcity across the series"} />
        <div className="nft-grid">{data.nfts.map((nft) => <NftCard key={nft.id} nft={nft} locale={locale} holdersLabel={t.holders} rareLabel={t.rare} />)}</div>
      </section>

      <section className="content-section" id="combinations">
        <SectionHeading index="03" title={t.combinations} description={locale === "ja" ? "コレクターの選び方に現れる、シリーズ内のつながり" : "The relationships revealed by collector choices"} />
        <div className="combination-grid"><CombinationList title={t.pair} items={data.pairCombinations} name={name} /><CombinationList title={t.triple} items={data.tripleCombinations} name={name} /></div>
        <div className="panel heatmap-panel"><div className="panel-title"><span>{t.overlap}</span><small>{locale === "ja" ? "他のNFTも保有するウォレットを含む" : "Includes wallets holding additional NFTs"}</small></div><div className="heatmap-wrap"><table className="heatmap"><thead><tr><th /><th>{locale === "ja" ? "NFT" : "NFT"}</th>{data.nfts.map((nft, index) => <th key={nft.id}>{String(index + 1).padStart(2, "0")}</th>)}</tr></thead><tbody>{data.nfts.map((row, rowIndex) => <tr key={row.id}><th>{String(rowIndex + 1).padStart(2, "0")}</th><td>{locale === "ja" ? row.nameJa : row.nameEn}</td>{data.nfts.map((column) => { const value = row.id === column.id ? row.holderCount : overlapMap.get(`${row.id}|${column.id}`) ?? 0; return <td key={column.id} style={{ "--heat": String(Math.max(.06, value / maxOverlap)) } as React.CSSProperties}><span>{value ? compact(value) : "—"}</span></td>; })}</tr>)}</tbody></table></div></div>
        <div className="panel missing-panel"><div><span className="mini-label">ALMOST THERE</span><h3>{t.missing}</h3><p>{t.missingSub}</p></div><div className="missing-list">{[...data.missingOne].sort((a, b) => b.wallets - a.wallets).slice(0, 6).map((item, index) => <div key={item.nftId}><span>{String(index + 1).padStart(2, "0")}</span><strong>{name(item.nftId)}</strong><b>{number.format(item.wallets)}</b></div>)}</div></div>
      </section>

      <section className="content-section" id="ranking">
        <SectionHeading index="04" title={t.leaderboard} description={locale === "ja" ? "保有種類数の多いウォレットを同順位で掲載" : "Wallets ranked by distinct NFT types held"} />
        <div className="ranking-toolbar"><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={t.search} aria-label={t.search} /><select value={typeFilter} onChange={(event) => { setTypeFilter(Number(event.target.value)); setPage(1); }} aria-label={t.kinds}><option value="0">{t.all}</option>{Array.from({ length: data.nftCount }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} {t.kinds}</option>)}</select></div>
        <div className="leaderboard-table"><div className="leaderboard-head"><span>RANK</span><span>WALLET</span><span>NFTs</span><span>{t.kinds.toUpperCase()}</span></div>{leaderboard.rows.map((row) => <div className="leaderboard-row" key={row.address}><strong>#{String(row.rank).padStart(2, "0")}</strong><a href={`https://soneium.blockscout.com/address/${row.address}`} target="_blank" rel="noreferrer">{shortAddress(row.address)} ↗</a><div className="tiny-nfts">{row.nftIds.slice(0, 6).map((id) => { const nft = data.nfts.find((item) => item.id === id); return <span key={id} style={{ background: nft?.color }} title={name(id)}>{name(id).slice(0, 1)}</span>; })}{row.nftIds.length > 6 && <i>+{row.nftIds.length - 6}</i>}</div><b>{row.typeCount}<small>/{data.nftCount}</small></b></div>)}</div>
        <div className="pager"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>← {t.prev}</button><span>{page} / {Math.max(1, Math.ceil(leaderboard.total / leaderboard.pageSize))}</span><button disabled={page * leaderboard.pageSize >= leaderboard.total} onClick={() => setPage((value) => value + 1)}>{t.next} →</button></div>
      </section>

      <section className="wallet-check" id="wallet-check"><div className="wallet-check-copy"><span className="mini-label">READ ONLY · NO SIGNATURE</span><h2>{t.walletTitle}</h2><p>{locale === "ja" ? "アドレスを入力するか、ブラウザウォレットを接続してください。署名や取引は発生しません。" : "Enter an address or connect a browser wallet. No signature or transaction is requested."}</p><div className="wallet-form"><input value={walletInput} onChange={(event) => setWalletInput(event.target.value)} placeholder="0x..." aria-label={t.address} /><button onClick={() => checkWallet()}>{t.check}</button><button className="secondary-button" onClick={connectWallet}>{t.browserWallet}</button></div>{walletError && <div className="form-error">{walletError}</div>}</div>{wallet !== undefined && <WalletResult wallet={wallet} data={data} locale={locale} labels={t} />}</section>

      <footer><div className="brand"><span className="brand-mark">S</span><span>COLLECTION<br />LENS</span></div><p>{t.disclosure}</p><a href="/admin">{t.admin} →</a></footer>
    </main>
  );
}

function Metric({ label, value, suffix, accent, small = false }: { label: string; value: string; suffix?: string; accent: string; small?: boolean }) { return <article className={`metric-card ${accent}`}><div className="metric-top"><span>{label}</span><i>↗</i></div><strong className={small ? "small-value" : ""}>{value}<small>{suffix}</small></strong><div className="metric-line" /></article>; }
function SectionHeading({ index, title, description }: { index: string; title: string; description: string }) { return <div className="section-heading"><span>{index}</span><div><h2>{title}</h2><p>{description}</p></div></div>; }
function NftCard({ nft, locale, holdersLabel, rareLabel }: { nft: DashboardData["nfts"][number]; locale: Locale; holdersLabel: string; rareLabel: string }) { const label = locale === "ja" ? nft.nameJa : nft.nameEn; return <article className="nft-card"><div className="nft-image" style={{ "--nft-color": nft.color } as React.CSSProperties}>{nft.imageUrl ? <Image src={nft.imageUrl} alt={label} fill sizes="(max-width: 680px) 50vw, (max-width: 980px) 33vw, 25vw" unoptimized /> : <><span>{label.slice(0, 2).toUpperCase()}</span><i /></>}</div><div className="nft-card-body"><small>#{String(nft.rarityRank).padStart(2, "0")} {rareLabel}</small><h3>{label}</h3><p>{shortAddress(nft.contractAddress)}</p><div><strong>{number.format(nft.holderCount)}</strong><span>{holdersLabel}</span></div></div></article>; }
function CombinationList({ title, items, name }: { title: string; items: DashboardData["pairCombinations"]; name(id: string): string }) { const max = Math.max(...items.map((item) => item.wallets), 1); return <div className="panel combination-panel"><div className="panel-title"><span>{title}</span><small>EXACT COMBINATION</small></div>{items.slice(0, 6).map((item, index) => <div className="combo-row" key={item.nftIds.join("-")}><b>{String(index + 1).padStart(2, "0")}</b><div><strong>{item.nftIds.map(name).join(" + ")}</strong><i style={{ width: `${(item.wallets / max) * 100}%` }} /></div><span>{number.format(item.wallets)}</span></div>)}</div>; }
function WalletResult({ wallet, data, locale, labels }: { wallet: WalletRow | null; data: DashboardData; locale: Locale; labels: typeof copy.ja | typeof copy.en }) { if (!wallet) return <div className="wallet-result empty-result">{labels.noWallet}</div>; const held = new Set(wallet.nftIds); return <div className="wallet-result"><div className="result-score"><span>{labels.completion}</span><strong>{wallet.typeCount}<small>/{data.nftCount}</small></strong><i><b style={{ width: `${(wallet.typeCount / data.nftCount) * 100}%` }} /></i><em>RANK #{wallet.rank}</em></div><div className="result-nfts">{data.nfts.map((nft) => <div className={held.has(nft.id) ? "held" : "missing"} key={nft.id}><span style={{ background: nft.color }}>{(locale === "ja" ? nft.nameJa : nft.nameEn).slice(0, 1)}</span><small>{locale === "ja" ? nft.nameJa : nft.nameEn}</small><b>{held.has(nft.id) ? "✓" : "—"}</b></div>)}</div></div>; }
function shortAddress(address: string) { return address.length > 14 ? `${address.slice(0, 7)}…${address.slice(-5)}` : address; }
function compact(value: number) { return value > 999 ? `${(value / 1000).toFixed(value > 9999 ? 0 : 1)}k` : String(value); }
