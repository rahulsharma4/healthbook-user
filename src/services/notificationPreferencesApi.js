import { api } from "./api.js";

export async function fetchNotificationPreferences() {
  const { data } = await api.get("/notification-preferences");
  return data.preferences;
}

export async function patchNotificationPreferences(payload) {
  const { data } = await api.patch("/notification-preferences", payload || {});
  return data.preferences;
}

