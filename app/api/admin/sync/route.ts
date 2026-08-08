import { requireAdminApi } from "@/lib/admin-auth";
import { getLatestSyncStatus, resumeSync, startSync, stepSync } from "@/lib/sync";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;
  return Response.json({ sync: await getLatestSyncStatus() });
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  const payload = await request.json().catch(() => ({})) as { action?: string; jobId?: string };
  try {
    if (payload.action === "start") return Response.json({ sync: await startSync() }, { status: 201 });
    if (payload.action === "resume" && payload.jobId) return Response.json({ sync: await resumeSync(payload.jobId) });
    if (payload.action === "step" && payload.jobId) return Response.json({ sync: await stepSync(payload.jobId) });
    return Response.json({ error: "Unknown sync action" }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Sync request failed" }, { status: 400 });
  }
}
