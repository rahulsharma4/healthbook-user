import { api } from "./api.js";

export async function fetchOnboarding() {
  const { data } = await api.get("/onboarding");
  return data;
}

export async function patchOnboarding(payload) {
  const { data } = await api.patch("/onboarding", payload || {});
  return data;
}

