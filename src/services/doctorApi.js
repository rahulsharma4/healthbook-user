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

export async function uploadDoctorClinicStamp(file) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post("/doctor/profile/stamp", fd, { timeout: 120000 });
  return {
    clinicStampUrl: data.clinicStampUrl,
    clinicStampPublicId: data.clinicStampPublicId,
    devUploadHint: data.devUploadHint || "",
  };
}

// Doctor verification workflow
export async function fetchDoctorVerification() {
  const { data } = await api.get("/doctor/verification");
  return data.verification;
}

export async function uploadDoctorVerificationDoc(file) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post("/doctor/verification/documents", fd, { timeout: 120000 });
  return data.verification;
}

export async function submitDoctorVerification() {
  const { data } = await api.post("/doctor/verification/submit");
  return data.verification;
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

export async function downloadPrescriptionBlob(recordId) {
  const { data } = await api.get(`/records/${encodeURIComponent(recordId)}/prescription`, {
    responseType: 'blob',
  });
  return data;
}

export async function fetchDoctorPatientRecords(patientId, { cursor, limit = 10 } = {}) {
  const { data } = await api.get(`/doctor/patients/${encodeURIComponent(patientId)}/records`, {
    params: { limit, ...(cursor ? { cursor } : {}) },
  });
  return data;
}

/** Full patient timeline; requires active RecordAccessGrant (403 otherwise). */
export async function fetchDoctorPatientFullHistory(patientId, { cursor, limit = 10 } = {}) {
  const { data } = await api.get(`/doctor/patients/${encodeURIComponent(patientId)}/records/all`, {
    params: { limit, ...(cursor ? { cursor } : {}) },
  });
  return data;
}

export async function fetchDoctorPatientMedicineAdherenceStats(patientId, { days = 7 } = {}) {
  const { data } = await api.get(
    `/doctor/patients/${encodeURIComponent(patientId)}/medicine-reminders/stats`,
    { params: { days } },
  );
  return data;
}

export async function fetchDoctorAppointments({ cursor, limit = 10, status } = {}) {
  const { data } = await api.get("/appointments/doctor", { params: { limit, ...(cursor ? { cursor } : {}), ...(status ? { status } : {}) } });
  return data;
}

export async function fetchDoctorTodayAppointments({ date } = {}) {
  const { data } = await api.get("/appointments/doctor/today", { params: { ...(date ? { date } : {}) } });
  return data;
}

// Queue board (in-person)
export async function fetchDoctorTodayQueue({ date } = {}) {
  const { data } = await api.get("/queue/doctor/today", { params: { ...(date ? { date } : {}) } });
  return data;
}

export async function callNextInQueue() {
  const { data } = await api.post("/queue/doctor/call-next");
  return data.appointment ?? null;
}

export async function markQueueArrived(appointmentId) {
  const { data } = await api.patch(`/queue/appointments/${encodeURIComponent(appointmentId)}/arrived`);
  return data.appointment;
}

export async function markQueueServed(appointmentId) {
  const { data } = await api.patch(`/queue/appointments/${encodeURIComponent(appointmentId)}/served`);
  return data.appointment;
}

export async function fetchAppointmentById(id) {
  const { data } = await api.get(`/appointments/${encodeURIComponent(id)}`);
  return data.appointment;
}

export async function updateAppointmentStatus(id, status, reason = "", meetingLink = "") {
  const { data } = await api.patch(`/appointments/${encodeURIComponent(id)}/status`, { 
    status, 
    reason,
    meetingLink 
  });
  return data.appointment;
}

export async function redeemShareToken(token) {
  const { data } = await api.post("/permissions/redeem-token", { token });
  return data.grant;
}

export async function fetchPatientUploads(patientId, { page = 1, limit = 20, q, tag, reportType, from, to } = {}) {
  const { data } = await api.get(`/upload/patient/${encodeURIComponent(String(patientId))}`, {
    params: {
      page,
      limit,
      ...(q ? { q } : {}),
      ...(tag ? { tag } : {}),
      ...(reportType ? { reportType } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    },
  });
  return data;
}

export async function fetchDoctorPatientAccessStatus(patientId) {
  const { data } = await api.get(`/doctor/patients/${encodeURIComponent(String(patientId))}/access-status`);
  return data;
}

export async function fetchDoctorPatientAccessLogs(patientId, { cursor, limit = 50 } = {}) {
  const { data } = await api.get(`/doctor/patients/${encodeURIComponent(String(patientId))}/access-logs`, {
    params: { limit, ...(cursor ? { cursor } : {}) },
  });
  return data;
}

export async function fetchDoctorPatientSummary(patientId) {
  const { data } = await api.get(`/doctor/patients/${encodeURIComponent(String(patientId))}/summary`);
  return data;
}

export async function upsertMyAvailability(payload) {
  const { data } = await api.post("/doctor/availability", payload);
  return data.availability;
}

export async function fetchDoctorAvailability(doctorId) {
  const id = String(doctorId ?? "");
  const path = id === "me" ? "/doctor/availability/me" : `/doctor/availability/${encodeURIComponent(id)}`;
  const { data } = await api.get(path);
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

export async function fetchDoctorAnalytics({ days = 14 } = {}) {
  const { data } = await api.get("/doctor/analytics", { params: { days } });
  return data;
}

