import { api } from "./api.js";
import { getApiErrorMessage } from "../utils/apiError.js";

/** Matches Backend `middleware/upload.js` */
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

export function parseUploadApiError(e) {
  return getApiErrorMessage(e, "Upload failed");
}

/**
 * @returns {string | null} Error message, or null if OK
 */
export function validateClientFile(file) {
  if (!file) return "No file selected.";
  if (!ALLOWED_MIME.has(file.type)) {
    return `Unsupported type (${file.type || "unknown"}). Use JPEG, PNG, WebP, GIF, or PDF.`;
  }
  if (file.size > UPLOAD_MAX_BYTES) {
    return `File too large (max 10 MB). This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB.`;
  }
  return null;
}

/**
 * POST /upload — one file per request, field name `file` (multer.single).
 * @param {File} file
 * @param {(percent: number) => void} [onProgress] 0–100 for this file
 */
export async function uploadReportFile(file, onProgress) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post("/upload", fd, {
    timeout: 120000,
    onUploadProgress: (ev) => {
      if (onProgress && ev.total) {
        onProgress(Math.round((ev.loaded * 100) / ev.total));
      }
    },
  });
  return data.attachment;
}
