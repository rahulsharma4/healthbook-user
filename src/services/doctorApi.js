import { api } from "./api.js";

/** GET /doctor — smoke test: doctor role + JWT valid (returns success, message, user). */
export async function fetchDoctorConnection() {
  const { data } = await api.get("/doctor");
  return data;
}

export async function fetchDoctorProfile() {
  const { data } = await api.get("/doctor/profile");
  return data.profile;
}

export async function updateDoctorProfile(payload) {
  const { data } = await api.put("/doctor/profile", payload);
  return data.profile;
}

export async function uploadDoctorSignature(file) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post("/doctor/profile/signature", fd, { timeout: 120000 });
  return { signatureUrl: data.signatureUrl, devUploadHint: data.devUploadHint || "" };
}

export async function uploadDoctorProfileImage(file) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post("/doctor/profile/image", fd, { timeout: 120000 });
  return {
    profileImageUrl: data.profileImageUrl,
    profileImagePublicId: data.profileImagePublicId,
    devUploadHint: data.devUploadHint || "",
  };
}

export async function createMedicalRecord(formData) {
  const { data } = await api.post("/records", formData);
  return data.record;
}

export async function fetchRecordVersions(recordId) {
  const { data } = await api.get(`/records/${encodeURIComponent(recordId)}/versions`);
  return { rootId: data.rootId, versions: data.versions ?? [] };
}

/**
 * Doctor: update an existing record by creating a NEW version (server does not overwrite).
 * PUT /records/:id
 */
export async function createMedicalRecordVersion(recordId, payload) {
  const { data } = await api.put(`/records/${encodeURIComponent(recordId)}`, payload);
  return data.record;
}

export async function fetchDoctorPatientRecords(patientId, { page = 1, limit = 10 } = {}) {
  const { data } = await api.get(`/doctor/patients/${encodeURIComponent(patientId)}/records`, { params: { page, limit } });
  return data;
}

/** Full patient timeline; requires active RecordAccessGrant (403 otherwise). */
export async function fetchDoctorPatientFullHistory(patientId, { page = 1, limit = 10 } = {}) {
  const { data } = await api.get(`/doctor/patients/${encodeURIComponent(patientId)}/records/all`, { params: { page, limit } });
  return data;
}

export async function fetchDoctorAppointments({ page = 1, limit = 10 } = {}) {
  const { data } = await api.get("/appointments/doctor", { params: { page, limit } });
  return data;
}

export async function updateAppointmentStatus(id, status, reason) {
  const { data } = await api.patch(`/appointments/${id}/status`, { status, reason });
  return data.appointment;
}

export async function redeemShareToken(token) {
  const { data } = await api.post("/permissions/redeem-token", { token });
  return data.grant;
}

export async function upsertMyAvailability(payload) {
  const { data } = await api.post("/doctor/availability", payload);
  return data.availability;
}

export async function fetchDoctorAvailability(doctorId) {
  const { data } = await api.get(`/doctor/availability/${encodeURIComponent(doctorId)}`);
  return data.availability;
}

/** Distinct cities among patients linked to this doctor (appointments or active grant). */
export async function fetchDoctorPatientCityFacets() {
  const { data } = await api.get("/doctor/patients/facets");
  return data.cities ?? [];
}

export async function searchPatientsForDoctor({ search, city, limit = 15 } = {}) {
  const { data } = await api.get("/doctor/patients/search", {
    params: {
      ...(search != null && String(search).trim() !== "" ? { search: String(search).trim() } : {}),
      ...(city != null && String(city).trim() !== "" ? { city: String(city).trim() } : {}),
      limit,
    },
  });
  return Array.isArray(data) ? data : [];
}

export async function fetchDoctorStats() {
  const { data } = await api.get("/doctor/stats");
  return data.stats;
}

