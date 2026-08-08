import { requireAdminApi } from "@/lib/admin-auth";
import { validateImageUpload } from "@/lib/image-upload.mjs";
import { ensureSchema, getD1, getMediaBucket } from "@/lib/platform";

const HERO_PREFIX = "hero-images/";

function mediaUrl(key: string) {
  return `/api/media/${encodeURIComponent(key)}`;
}

async function removeStoredHero(key: string | null) {
  if (!key?.startsWith(HERO_PREFIX)) return;
  try {
    await getMediaBucket().delete(key);
  } catch {
    // The new setting is already durable; a failed cleanup must not undo it.
  }
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  await ensureSchema();

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Image file is required" }, { status: 400 });
  const validation = validateImageUpload(file);
  if (!validation.ok) return Response.json({ error: validation.error }, { status: validation.status });

  const db = getD1();
  const previous = await db.prepare("SELECT hero_image_key FROM series WHERE id = ?").bind("main").first<{ hero_image_key: string | null }>();
  const key = `${HERO_PREFIX}${crypto.randomUUID()}.${validation.extension}`;
  const bucket = getMediaBucket();
  await bucket.put(key, file.stream(), { httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" } });

  try {
    await db.prepare("UPDATE series SET hero_image_key = ?, updated_at = ? WHERE id = ?")
      .bind(key, new Date().toISOString(), "main").run();
  } catch (error) {
    await bucket.delete(key);
    throw error;
  }

  await removeStoredHero(previous?.hero_image_key ?? null);
  return Response.json({ key, url: mediaUrl(key) }, { status: 201 });
}

export async function DELETE() {
  const denied = await requireAdminApi();
  if (denied) return denied;
  await ensureSchema();

  const db = getD1();
  const previous = await db.prepare("SELECT hero_image_key FROM series WHERE id = ?").bind("main").first<{ hero_image_key: string | null }>();
  await db.prepare("UPDATE series SET hero_image_key = NULL, updated_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), "main").run();
  await removeStoredHero(previous?.hero_image_key ?? null);
  return Response.json({ key: null, url: null });
}
