export const MAX_PHOTOS = 10;
export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
export const MAX_ENCODED_BYTES = 3_300_000;
export const MAX_LONG_EDGE = 3000;
export const INITIAL_JPEG_QUALITY = 0.85;
export const MIN_JPEG_QUALITY = 0.66;

export const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);
