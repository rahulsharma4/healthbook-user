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
  return { attachment: data.attachment, uploadedReportId: data.uploadedReportId ?? null };
}

export async function updateMyUpload(id, { title, reportType, tags, reportDate, note } = {}) {
  const { data } = await api.patch(`/upload/mine/${encodeURIComponent(String(id))}`, {
    ...(title != null ? { title } : {}),
    ...(reportType != null ? { reportType } : {}),
    ...(Array.isArray(tags) ? { tags } : {}),
    ...(reportDate !== undefined ? { reportDate } : {}),
    ...(note != null ? { note } : {}),
  });
  return data.item;
}

/**
 * GET /upload/mine — list uploads for current account (persisted across refresh).
 */
export async function fetchMyUploads({ page = 1, limit = 20, q, tag, reportType, from, to } = {}) {
  const { data } = await api.get("/upload/mine", { params: { page, limit, q, tag, reportType, from, to } });
  return data;
}

export async function deleteMyUpload(id) {
  const { data } = await api.delete(`/upload/mine/${encodeURIComponent(String(id))}`);
  return data;
}

export async function createUploadShareLink({ reportIds, ttlMinutes = 60, packName } = {}) {
  const { data } = await api.post("/upload/share", { reportIds, ttlMinutes, ...(packName ? { packName } : {}) });
  return { token: data.token, expiresAt: data.expiresAt };
}

export async function fetchUploadShareLink(token) {
  const { data } = await api.get(`/upload/share/${encodeURIComponent(String(token))}`);
  return data;
}

export async function listMyUploadSharePacks({ limit = 50 } = {}) {
  const { data } = await api.get("/upload/share/mine", { params: { limit } });
  return data.items ?? [];
}

export async function revokeMyUploadSharePack(id) {
  const { data } = await api.patch(`/upload/share/${encodeURIComponent(String(id))}/revoke`);
  return data.item;
}
