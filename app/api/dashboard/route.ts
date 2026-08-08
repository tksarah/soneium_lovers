import { demoDashboard } from "@/lib/demo-data";
import { getLiveDashboard, getSeriesConfig } from "@/lib/platform";

export async function GET() {
  try {
    const dashboard = await getLiveDashboard();
    if (dashboard) return Response.json(dashboard, { headers: { "cache-control": "public, max-age=60" } });
    const config = await getSeriesConfig();
    return Response.json({
      ...demoDashboard,
      titleJa: config.titleJa,
      titleEn: config.titleEn,
      descriptionJa: config.descriptionJa,
      descriptionEn: config.descriptionEn,
      heroImageUrl: config.heroImageKey ? `/api/media/${encodeURIComponent(config.heroImageKey)}` : null,
      configVersion: config.configVersion,
    }, { headers: { "cache-control": "public, max-age=60" } });
  } catch {
    return Response.json(demoDashboard, { headers: { "cache-control": "no-store" } });
  }
}
