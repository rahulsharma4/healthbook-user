import { api } from "./api.js";

export async function enableMfa(password) {
  const { data } = await api.post("/auth/mfa/enable", { password });
  return data;
}

export async function disableMfa(password) {
  const { data } = await api.post("/auth/mfa/disable", { password });
  return data;
}

