# Soneium Collection Lens

Soneium上のNFTシリーズについて、ウォレットごとの保有分布、組み合わせ、重なり、コンプリート状況を可視化するコレクター分析サイトです。

> A bilingual collector analytics dashboard for exploring NFT ownership and collection completion on Soneium.

## 主な機能

- 保有NFT種類数ごとのウォレット分布とランキング
- NFT別ホルダー数、希少順位、完全一致の組み合わせ集計
- NFT間の重なりヒートマップとコンプリート状況
- アドレス入力またはブラウザウォレット接続による保有状況確認
- 日本語・英語の表示切り替え
- NFT構成、除外アドレス、画像、サイト情報を管理する保護済み管理画面
- 最大55,000ホルダー規模を想定した再開可能な手動同期

## 技術構成

- React 19 / vinext / Vite
- Cloudflare Workers / D1 / R2
- Drizzle ORM
- Alchemy NFT API
- TypeScript / ESLint / Node.js Test Runner

## ローカル開発

Node.js 22.13以降が必要です。

```bash
npm ci
```

`.env.example` を `.env.local` にコピーし、必要な値を設定します。

| 変数 | 用途 |
| --- | --- |
| `ALCHEMY_API_KEY` | Soneium対応Alchemy APIキー |
| `ADMIN_EMAILS` | 管理画面を許可するメールアドレス（カンマ区切り） |
| `ADMIN_DEV_BYPASS` | ローカル確認用の認証回避。本番環境では必ず `false` |

開発サーバーを起動します。

```bash
npm run dev
```

環境変数を含む `.env*` は `.gitignore` の対象です。サンプルとして `.env.example` だけを管理します。

## 検証

```bash
npm run lint
npm test
```

`npm test` は本番ビルド後、集計、画像検証、サーバーレンダリング、D1スキーマのテストを実行します。

## 同期とデプロイ

NFTホルダーはAlchemy NFT APIから確定ブロック時点で取得します。レスポンスをR2へ分割保存し、D1への取り込みと集計を256バケットの短い処理単位で進めるため、中断後も再開できます。すべての処理が完了した場合にだけ公開スナップショットを切り替えます。

このリポジトリはOpenAI Sites向けの設定を含み、実行環境ではD1を `DB`、R2を `MEDIA` としてバインドします。デプロイ先には上記の環境変数を秘密情報として設定してください。

## データとプライバシー

集計対象は公開ブロックチェーン上のウォレットアドレスとNFT保有関係です。Token ID、総保有個数、ウォレット署名、取引、接続したウォレットアドレスの保存は行いません。表示値は人物数ではなくウォレットアドレス数で、最後に完了した手動同期時点の状態です。
