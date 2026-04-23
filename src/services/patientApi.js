import { api } from "./api.js";

export async function fetchPatientProfile() {
  try {
    const { data } = await api.get("/patient/profile");
    return data.profile;
  } catch (e) {
    if (e?.response?.status === 404) return null;
    throw e;
  }
}

export async function updatePatientProfile(body) {
  const { data } = await api.put("/patient/profile", body);
  return data.profile;
}

/** GET /patients/:patientId/me — JWT user must match patientId (or admin). Returns core User fields from DB session. */
export async function fetchPatientIdentity(patientId) {
  const { data } = await api.get(`/patients/${encodeURIComponent(patientId)}/me`);
  return data.user;
}

export async function fetchPatientRecords({ page = 1, limit = 10 } = {}) {
  const { data } = await api.get("/patient/records", { params: { page, limit } });
  return data;
}

export async function fetchMyAppointments({ page = 1, limit = 10 } = {}) {
  const { data } = await api.get("/appointments/my", { params: { page, limit } });
  return data;
}

export async function bookAppointment({ doctorId, date, timeSlot, notes }) {
  const { data } = await api.post("/appointments", {
    doctorId,
    date,
    timeSlot,
    ...(notes != null && String(notes).trim() !== "" ? { notes: String(notes).trim() } : {}),
  });
  return data.appointment;
}

export async function fetchDoctorAvailability(doctorId) {
  const { data } = await api.get(`/doctor/availability/${encodeURIComponent(doctorId)}`);
  return data.availability;
}

/** GET /doctors/facets — distinct filter values from approved doctors. */
export async function fetchDoctorDirectoryFacets() {
  const { data } = await api.get("/doctors/facets");
  return {
    specializations: data.specializations ?? [],
    cities: data.cities ?? [],
    hospitals: data.hospitals ?? [],
  };
}

/** GET /doctors/search — approved doctors only (patient/admin). */
export async function searchDoctors({ search, specialization, city, hospital, sort, order, limit } = {}) {
  const { data } = await api.get("/doctors/search", {
    params: {
      ...(search != null && String(search).trim() !== "" ? { search: String(search).trim() } : {}),
      ...(specialization != null && String(specialization).trim() !== ""
        ? { specialization: String(specialization).trim() }
        : {}),
      ...(city != null && String(city).trim() !== "" ? { city: String(city).trim() } : {}),
      ...(hospital != null && String(hospital).trim() !== "" ? { hospital: String(hospital).trim() } : {}),
      ...(sort ? { sort: String(sort) } : {}),
      ...(order ? { order: String(order) } : {}),
      ...(limit != null ? { limit } : {}),
    },
  });
  return data.items ?? [];
}

export async function cancelAppointment(id, reason) {
  const { data } = await api.patch(`/appointments/${id}/status`, { status: "cancelled", reason });
  return data.appointment;
}

export async function fetchNotifications({ page = 1, limit = 10 } = {}) {
  const { data } = await api.get("/notifications", { params: { page, limit } });
  return {
    items: data.data ?? data.items ?? [],
    page: data.page ?? page,
    totalPages: data.totalPages ?? 1,
    totalCount: data.totalCount ?? (data.total ?? 0),
    unreadCount: data.unreadCount ?? 0,
  };
}

export async function markNotificationRead(id) {
  const { data } = await api.patch(`/notifications/${id}/read`);
  return data.notification;
}

export async function fetchMyGrants() {
  const { data } = await api.get("/permissions");
  return data.grants ?? [];
}

export async function grantDoctorAccess(doctorUserId, note) {
  const { data } = await api.post(`/permissions/doctors/${encodeURIComponent(doctorUserId)}/allow`, note ? { note } : {});
  return data.grant;
}

export async function revokeDoctorAccess(doctorUserId, note) {
  const { data } = await api.delete(`/permissions/doctors/${encodeURIComponent(doctorUserId)}/revoke`, {
    data: note ? { note } : {},
  });
  return data.grant;
}

/** One-time share link token for a specific doctor. Server returns raw token only in this response. */
export async function createShareToken({ doctorUserId, ttlMinutes }) {
  const { data } = await api.post("/permissions/share-token", { doctorUserId, ttlMinutes });
  return { token: data.token, expiresAt: data.expiresAt };
}

