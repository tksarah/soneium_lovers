import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const base = new URL(`${protocol}://${host}`);
  const image = new URL("/og.png", base).toString();
  return {
    metadataBase: base,
    title: { default: "Soneium Collection Lens", template: "%s · Soneium Collection Lens" },
    description: "Soneium NFTシリーズの保有分布、コレクション、コンプリート状況を可視化するコレクター分析サイト。",
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: { title: "Soneium Collection Lens", description: "See how a twelve-piece NFT series comes together across the Soneium collector community.", type: "website", images: [{ url: image, width: 1728, height: 904 }] },
    twitter: { card: "summary_large_image", title: "Soneium Collection Lens", images: [image] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ja"><body>{children}</body></html>;
}
