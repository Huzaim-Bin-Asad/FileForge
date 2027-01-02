/**
 * Vercel's serverless functions hard-cap the request body at 4.5 MB
 * regardless of plan or config — there is no way to raise it. We stay well
 * under that (multipart form-data adds overhead on top of the raw file) so
 * uploads fail with a clear message instead of a platform-level 413.
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_UPLOAD_LABEL = "4 MB";

/** A file plus the changes made to it in the preview, still under Vercel's cap. */
export const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 250 * 1024;

/** A profile picture has no reason to approach the conversion limit. */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const MAX_AVATAR_LABEL = "2 MB";
export const ACCEPTED_AVATAR_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
