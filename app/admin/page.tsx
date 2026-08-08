import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-auth";
import { getSeriesConfig } from "@/lib/platform";
import { getLatestSyncStatus } from "@/lib/sync";
import { AdminClient } from "./admin-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Collection admin" };

export default async function AdminPage() {
  const user = await requireAdminPage();
  const [config, sync] = await Promise.all([getSeriesConfig(), getLatestSyncStatus()]);
  return <AdminClient initialConfig={config} initialSync={sync} adminEmail={user.email} />;
}
