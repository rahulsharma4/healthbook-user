import { api } from "./api.js";

export async function fetchCarePlan({ subjectType = "self", dependentId = "" } = {}) {
  const { data } = await api.get("/patient/care-plan", {
    params: {
      subjectType,
      ...(subjectType === "dependent" && dependentId ? { dependentId } : {}),
    },
  });
  return data.carePlan;
}

export async function upsertCarePlan(body) {
  const { data } = await api.put("/patient/care-plan", body);
  return data.carePlan;
}

export async function createVital(body) {
  const { data } = await api.post("/patient/vitals", body);
  return data.vital;
}

export async function fetchVitals({ subjectType = "self", dependentId = "", type = "", limit = 50 } = {}) {
  const { data } = await api.get("/patient/vitals", {
    params: {
      limit,
      subjectType,
      ...(subjectType === "dependent" && dependentId ? { dependentId } : {}),
      ...(type ? { type } : {}),
    },
  });
  return data.items ?? [];
}

export async function fetchVitalTrends({ subjectType = "self", dependentId = "", type, days = 30 } = {}) {
  const { data } = await api.get("/patient/vitals/trends", {
    params: {
      type,
      days,
      subjectType,
      ...(subjectType === "dependent" && dependentId ? { dependentId } : {}),
    },
  });
  return data;
}

export async function fetchCarePlanInsights({ subjectType = "self", dependentId = "" } = {}) {
  const { data } = await api.get("/patient/care-plan/insights", {
    params: {
      subjectType,
      ...(subjectType === "dependent" && dependentId ? { dependentId } : {}),
    },
  });
  return data;
}

