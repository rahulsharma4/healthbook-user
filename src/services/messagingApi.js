import { api } from "./api.js";

export async function fetchConversations() {
  const { data } = await api.get("/conversations");
  return data.items ?? [];
}

export async function fetchMessages(conversationId, { cursor, limit = 50 } = {}) {
  const { data } = await api.get("/messages", {
    params: { conversationId, cursor, limit },
  });
  return data;
}

export async function sendMessage({ receiverId, text, uploadedReportIds, messageType }) {
  const { data } = await api.post("/messages", {
    receiverId,
    text,
    uploadedReportIds,
    messageType
  });
  return data.message;
}

export async function uploadChatFile(file) {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await api.post("/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" }
  });
  return data; // Returns { success, attachment, uploadedReportId }
}

export async function fetchDashboardStats() {
  const { data } = await api.get("/user/stats");
  return data.stats;
}

export async function markConversationRead(conversationId) {
  const { data } = await api.patch(`/messages/${encodeURIComponent(conversationId)}/read`);
  return data;
}

export async function getTypingIndicator(conversationId) {
  const { data } = await api.get("/typing", { params: { conversationId } });
  return data.otherTyping;
}

export async function setTypingIndicator(conversationId, isTyping) {
  const { data } = await api.post("/typing", { conversationId, isTyping });
  return data;
}
