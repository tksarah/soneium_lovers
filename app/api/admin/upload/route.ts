import { requireAdminApi } from "@/lib/admin-auth";
import { validateImageUpload } from "@/lib/image-upload.mjs";
import { getMediaBucket } from "@/lib/platform";

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Image file is required" }, { status: 400 });
  const validation = validateImageUpload(file);
  if (!validation.ok) return Response.json({ error: validation.error }, { status: validation.status });
  const key = `nft-images/${crypto.randomUUID()}.${validation.extension}`;
  await getMediaBucket().put(key, file.stream(), { httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" } });
  return Response.json({ key, url: `/api/media/${encodeURIComponent(key)}` }, { status: 201 });
}
