const ALLOWED = new Map([["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"], ["image/gif", "gif"]]);

export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

/**
 * @param {{ type: string; size: number }} file
 * @returns {{ ok: true; extension: string } | { ok: false; error: string; status: number }}
 */
export function validateImageUpload(file) {
  const extension = ALLOWED.get(file.type);
  if (!extension) return { ok: false, error: "Use PNG, JPEG, WebP, or GIF", status: 415 };
  if (file.size > IMAGE_MAX_BYTES) return { ok: false, error: "Image must be 8 MB or smaller", status: 413 };
  return { ok: true, extension };
}
