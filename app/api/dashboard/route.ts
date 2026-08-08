import { demoDashboard } from "@/lib/demo-data";
import { getLiveDashboard } from "@/lib/platform";

export async function GET() {
  try {
    const dashboard = await getLiveDashboard();
    return Response.json(dashboard ?? demoDashboard, { headers: { "cache-control": "public, max-age=60" } });
  } catch {
    return Response.json(demoDashboard, { headers: { "cache-control": "no-store" } });
  }
}
