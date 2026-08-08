"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { demoDashboard, demoWallets } from "@/lib/demo-data";
import type { DashboardData, LeaderboardResponse, Locale, WalletRow } from "@/lib/types";

const copy = {
  ja: {
    overview: "概要", collection: "コレクション", ranking: "ランキング",
    connect: "ウォレットを確認", total: "ユニーク保有ウォレット", complete: "コンプリート", rate: "達成率",
    block: "集計ブロック", updated: "最終更新", distribution: "何種類持っている？",
    distributionSub: "シリーズ内で保有しているNFT種類数ごとのウォレット分布",
    kinds: "種類", wallets: "ウォレット", holders: "ホルダー", rare: "希少順位",
    leaderboard: "コレクターランキング", search: "アドレスを検索", all: "すべて",
    prev: "前へ", next: "次へ", walletTitle: "あなたのコレクション", address: "ウォレットアドレス",
    check: "確認する", browserWallet: "ウォレット接続", held: "保有中", notHeld: "未保有",
    noWallet: "このスナップショットでは対象NFTの保有が見つかりませんでした。", you: "あなた",
    demo: "プレビュー用データ", demoNote: "管理画面からNFTを登録して初回集計を完了すると、実データに切り替わります。",
    disclosure: "数値は集計時点のスナップショットです。",
    admin: "管理画面", viewExplorer: "Blockscoutで表示", completion: "コレクション達成度",
  },
  en: {
    overview: "Overview", collection: "Collection", ranking: "Leaderboard",
    connect: "Check wallet", total: "Unique holder wallets", complete: "Complete sets", rate: "Completion rate",
    block: "Snapshot block", updated: "Last updated", distribution: "How many types?",
    distributionSub: "Wallet distribution by the number of distinct NFTs held in this series",
    kinds: "types", wallets: "wallets", holders: "holders", rare: "rarity rank",
    leaderboard: "Collector leaderboard", search: "Search address", all: "All",
    prev: "Previous", next: "Next", walletTitle: "Your collection", address: "Wallet address",
    check: "Check", browserWallet: "Connect wallet", held: "Held", notHeld: "Missing",
    noWallet: "No qualifying NFT holdings were found in this snapshot.", you: "YOU",
    demo: "Preview data", demoNote: "Add NFTs in the admin and complete the first sync to replace this preview with live data.",
    disclosure: "Values are a snapshot as of the aggregation time.",
    admin: "Admin", viewExplorer: "View on Blockscout", completion: "Collection completion",
  },
} as const;

const number = new Intl.NumberFormat("en-US");
const LEADERBOARD_PAGE_SIZE = 10;

export function DashboardClient() {
  const [locale, setLocale] = useState<Locale>("ja");
  const [data, setData] = useState<DashboardData>(demoDashboard);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse>({ rows: demoWallets.slice(0, LEADERBOARD_PAGE_SIZE), page: 1, pageSize: LEADERBOARD_PAGE_SIZE, total: demoWallets.length, demo: true });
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
    const params = new URLSearchParams({ page: String(page), pageSize: String(LEADERBOARD_PAGE_SIZE) });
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

  function changeLocale(next: Locale) {
    setLocale(next);
    window.localStorage.setItem("collection-lens-locale", next);
    document.documentElement.lang = next;
  }

  async function checkWallet(address = walletInput) {
    const normalized = address.trim().toLowerCase();
    setWalletError("");
    setWallet(undefined);
    if (!/^0x[0-9a-f]{40}$/.test(normalized)) { setWalletError(locale === "ja" ? "有効な0xアドレスを入力してください。" : "Enter a valid 0x address."); return; }
    try {
      const response = await fetch(`/api/wallet/${normalized}`);
      const payload = await response.json() as { wallet?: WalletRow | null; error?: string };
      if (!response.ok) { setWalletError(payload.error ?? "Lookup failed"); return; }
      setWalletInput(normalized);
      setWallet(payload.wallet ?? null);
    } catch {
      setWalletError(locale === "ja" ? "ウォレット情報を取得できませんでした。" : "Wallet lookup failed.");
    }
  }

  async function connectWallet() {
    setWalletError("");
    setWallet(undefined);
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
        <nav aria-label="Primary"><a href="#overview">{t.overview}</a><a href="#collection">{t.collection}</a><a href="#ranking">{t.ranking}</a></nav>
        <div className="header-actions"><div className="locale-switch" aria-label="Language"><button className={locale === "ja" ? "active" : ""} onClick={() => changeLocale("ja")}>JP</button><button className={locale === "en" ? "active" : ""} onClick={() => changeLocale("en")}>EN</button></div><a className="admin-link" href="/admin">{t.admin}</a></div>
      </header>

      <section className="hero" id="top">
        <div className="hero-content">
          <div className="eyebrow"><span className="status-dot" /> SONEIUM MAINNET · COLLECTION INTELLIGENCE</div>
          <h1>{locale === "ja" ? data.titleJa : data.titleEn}</h1>
          <p>{locale === "ja" ? data.descriptionJa : data.descriptionEn}</p>
          <div className="hero-actions"><a className="primary-button" href="#wallet-check">{t.connect}<span>↗</span></a><span className="snapshot-note">{t.updated}: {formatUpdatedAt(data.updatedAt, locale)} JST</span></div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          {data.heroImageUrl ? <div className="hero-image"><Image src={data.heroImageUrl} alt="" fill sizes="(max-width: 980px) 100vw, 42vw" priority unoptimized /></div> : <div className="hero-orbits"><i /><i /><i /><span>{data.nftCount}<small>NFTs</small></span></div>}
        </div>
      </section>

      <section className={`wallet-check${wallet === undefined ? " is-idle" : ""}`} id="wallet-check"><div className="wallet-check-copy"><span className="mini-label">READ ONLY · NO SIGNATURE</span><h2>{t.walletTitle}</h2><p>{locale === "ja" ? "アドレスを入力するか、ブラウザウォレットを接続してください。署名や取引は発生しません。" : "Enter an address or connect a browser wallet. No signature or transaction is requested."}</p><div className="wallet-form"><input value={walletInput} onChange={(event) => setWalletInput(event.target.value)} placeholder="0x..." aria-label={t.address} /><button onClick={() => checkWallet()}>{t.check}</button><button className="secondary-button" onClick={connectWallet}>{t.browserWallet}</button></div>{walletError && <div className="form-error">{walletError}</div>}</div>{wallet !== undefined && <WalletResult wallet={wallet} data={data} locale={locale} labels={t} />}</section>

      {data.mode === "demo" && <div className="demo-banner"><strong>{t.demo}</strong><span>{t.demoNote}</span></div>}

      <section className="metric-grid" id="overview">
        <Metric label={t.total} value={number.format(data.totalWallets)} accent="violet" />
        <Metric label={t.complete} value={number.format(data.fullSetWallets)} suffix={`/ ${data.nftCount}`} accent="cyan" />
        <Metric label={t.rate} value={data.completionRate.toFixed(2)} suffix="%" accent="orange" />
        <Metric label={t.block} value={data.targetBlock} small accent="pink" />
      </section>

      <section className="panel distribution-panel">
        <SectionHeading index="01" title={t.distribution} description={t.distributionSub} />
        <div className="distribution-chart">
          {data.distribution.map((point) => {
            const isCurrentWallet = wallet?.typeCount === point.count;
            return <div className={`distribution-column${isCurrentWallet ? " is-current-wallet" : ""}`} key={point.count} title={`${point.count}: ${number.format(point.wallets)}`}><strong>{number.format(point.wallets)}</strong><div className="bar-track"><div className="bar-fill" style={{ height: `${Math.max(4, (point.wallets / maxDistribution) * 100)}%` }} /></div><span>{point.count}{isCurrentWallet && <b>{t.you}</b>}</span></div>;
          })}
        </div>
        <div className="axis-label">{locale === "ja" ? "保有しているNFTの種類数" : "Number of distinct NFT types held"} →</div>
      </section>

      <section className="content-section" id="collection">
        <SectionHeading index="02" title={t.collection} description={locale === "ja" ? "各NFTの現在のリーチと、シリーズ内での希少性" : "Current reach and relative scarcity across the series"} />
        <div className="nft-grid">{data.nfts.map((nft) => <NftCard key={nft.id} nft={nft} locale={locale} holdersLabel={t.holders} rareLabel={t.rare} />)}</div>
      </section>

      <section className="content-section" id="ranking">
        <SectionHeading index="03" title={t.leaderboard} description={locale === "ja" ? "保有種類数の多いウォレットを同順位で掲載" : "Wallets ranked by distinct NFT types held"} />
        <div className="ranking-toolbar"><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={t.search} aria-label={t.search} /><select value={typeFilter} onChange={(event) => { setTypeFilter(Number(event.target.value)); setPage(1); }} aria-label={t.kinds}><option value="0">{t.all}</option>{Array.from({ length: data.nftCount }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} {t.kinds}</option>)}</select></div>
        <div className="leaderboard-table"><div className="leaderboard-head"><span>RANK</span><span>WALLET</span><span>NFTs</span><span>{t.kinds.toUpperCase()}</span></div>{leaderboard.rows.map((row) => <div className="leaderboard-row" key={row.address}><strong>#{String(row.rank).padStart(2, "0")}</strong><span className="leaderboard-wallet">{shortAddress(row.address)}</span><div className="tiny-nfts">{row.nftIds.slice(0, 6).map((id) => { const nft = data.nfts.find((item) => item.id === id); return <span key={id} style={{ background: nft?.color }} title={name(id)}>{name(id).slice(0, 1)}</span>; })}{row.nftIds.length > 6 && <i>+{row.nftIds.length - 6}</i>}</div><b>{row.typeCount}<small>/{data.nftCount}</small></b></div>)}</div>
        <div className="pager"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>← {t.prev}</button><span>{page} / {Math.max(1, Math.ceil(leaderboard.total / leaderboard.pageSize))}</span><button disabled={page * leaderboard.pageSize >= leaderboard.total} onClick={() => setPage((value) => value + 1)}>{t.next} →</button></div>
      </section>

      <footer><div className="brand"><span className="brand-mark">S</span><span>COLLECTION<br />LENS</span></div><p>{t.disclosure}</p><a href="/admin">{t.admin} →</a></footer>
    </main>
  );
}

function Metric({ label, value, suffix, accent, small = false }: { label: string; value: string; suffix?: string; accent: string; small?: boolean }) { return <article className={`metric-card ${accent}`}><div className="metric-top"><span>{label}</span><i>↗</i></div><strong className={small ? "small-value" : ""}>{value}<small>{suffix}</small></strong><div className="metric-line" /></article>; }
function SectionHeading({ index, title, description }: { index: string; title: string; description: string }) { return <div className="section-heading"><span>{index}</span><div><h2>{title}</h2><p>{description}</p></div></div>; }
function NftCard({ nft, locale, holdersLabel, rareLabel }: { nft: DashboardData["nfts"][number]; locale: Locale; holdersLabel: string; rareLabel: string }) { const label = locale === "ja" ? nft.nameJa : nft.nameEn; return <article className="nft-card"><div className="nft-image" style={{ "--nft-color": nft.color } as React.CSSProperties}>{nft.imageUrl ? <Image src={nft.imageUrl} alt={label} fill sizes="(max-width: 680px) 50vw, (max-width: 980px) 33vw, 25vw" unoptimized /> : <><span>{label.slice(0, 2).toUpperCase()}</span><i /></>}</div><div className="nft-card-body"><small>#{String(nft.rarityRank).padStart(2, "0")} {rareLabel}</small><h3>{label}</h3><p>{shortAddress(nft.contractAddress)}</p><div><strong>{number.format(nft.holderCount)}</strong><span>{holdersLabel}</span></div></div></article>; }
function WalletResult({ wallet, data, locale, labels }: { wallet: WalletRow | null; data: DashboardData; locale: Locale; labels: typeof copy.ja | typeof copy.en }) { if (!wallet) return <div className="wallet-result empty-result">{labels.noWallet}</div>; const held = new Set(wallet.nftIds); return <div className="wallet-result"><div className="result-score"><span>{labels.completion}</span><strong>{wallet.typeCount}<small>/{data.nftCount}</small></strong><i><b style={{ width: `${(wallet.typeCount / data.nftCount) * 100}%` }} /></i><em>RANK #{wallet.rank}</em></div><div className="result-nfts">{data.nfts.map((nft) => <div className={held.has(nft.id) ? "held" : "missing"} key={nft.id}><span style={{ background: nft.color }}>{(locale === "ja" ? nft.nameJa : nft.nameEn).slice(0, 1)}</span><small>{locale === "ja" ? nft.nameJa : nft.nameEn}</small><b>{held.has(nft.id) ? "✓" : "—"}</b></div>)}</div></div>; }
function shortAddress(address: string) { return address.length > 14 ? `${address.slice(0, 7)}…${address.slice(-5)}` : address; }
function formatUpdatedAt(value: string, locale: Locale) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const options: Intl.DateTimeFormatOptions = { timeZone: "Asia/Tokyo", year: "numeric", month: locale === "ja" ? "numeric" : "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: locale === "ja" ? "h23" : "h12" };
  return new Intl.DateTimeFormat(locale === "ja" ? "ja-JP" : "en-US", options).format(date);
}
