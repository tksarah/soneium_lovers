import { requireAdminApi } from "@/lib/admin-auth";
import { getMediaBucket } from "@/lib/platform";

const ALLOWED = new Map([["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"], ["image/gif", "gif"]]);
const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Image file is required" }, { status: 400 });
  const extension = ALLOWED.get(file.type);
  if (!extension) return Response.json({ error: "Use PNG, JPEG, WebP, or GIF" }, { status: 415 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Image must be 8 MB or smaller" }, { status: 413 });
  const key = `nft-images/${crypto.randomUUID()}.${extension}`;
  await getMediaBucket().put(key, file.stream(), { httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" } });
  return Response.json({ key, url: `/api/media/${encodeURIComponent(key)}` }, { status: 201 });
}
