import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MAX_BYTES, validateImageUpload } from "../lib/image-upload.mjs";

test("accepts supported hero image formats within 8 MB", () => {
  for (const [type, extension] of [["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"], ["image/gif", "gif"]]) {
    assert.deepEqual(validateImageUpload({ type, size: IMAGE_MAX_BYTES }), { ok: true, extension });
  }
});

test("rejects unsupported and oversized hero images", () => {
  assert.deepEqual(validateImageUpload({ type: "image/svg+xml", size: 100 }), { ok: false, error: "Use PNG, JPEG, WebP, or GIF", status: 415 });
  assert.deepEqual(validateImageUpload({ type: "image/png", size: IMAGE_MAX_BYTES + 1 }), { ok: false, error: "Image must be 8 MB or smaller", status: 413 });
});
