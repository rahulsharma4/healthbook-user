import { api } from "./api.js";

export async function fetchMyDependents({ includeInactive = false } = {}) {
  const { data } = await api.get("/patient/dependents", {
    params: includeInactive ? { includeInactive: 1 } : {},
  });
  return Array.isArray(data?.items) ? data.items : [];
}

export async function createDependent(payload) {
  const { data } = await api.post("/patient/dependents", payload);
  return data.dependent;
}

export async function updateDependent(id, patch) {
  const { data } = await api.patch(`/patient/dependents/${encodeURIComponent(id)}`, patch);
  return data.dependent;
}

export async function deleteDependent(id) {
  const { data } = await api.delete(`/patient/dependents/${encodeURIComponent(id)}`);
  return data;
}

