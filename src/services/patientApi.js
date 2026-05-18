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

export async function fetchPatientRecords({
  cursor,
  limit = 10,
  doctorId,
  from,
  to,
  timeZone,
  diagnosis,
  search,
} = {}) {
  const { data } = await api.get("/patient/records", {
    params: {
      limit,
      ...(cursor ? { cursor } : {}),
      ...(doctorId ? { doctorId } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      ...((from || to) && timeZone ? { timeZone } : {}),
      ...(diagnosis ? { diagnosis } : {}),
      ...(search ? { search } : {}),
    },
  });
  return data;
}

export async function downloadPrescriptionBlob(recordId) {
  const { data } = await api.get(`/records/${encodeURIComponent(recordId)}/prescription`, {
    responseType: 'blob',
  });
  return data;
}

export async function fetchRecordVersions(recordId) {
  const { data } = await api.get(`/records/${encodeURIComponent(recordId)}/versions`);
  return { rootId: data.rootId, versions: data.versions ?? [] };
}

export async function fetchMyAppointments({ cursor, limit = 10 } = {}) {
  const { data } = await api.get("/appointments/my", { params: { limit, ...(cursor ? { cursor } : {}) } });
  return data;
}

export async function fetchAppointmentById(id) {
  const { data } = await api.get(`/appointments/${encodeURIComponent(id)}`);
  return data.appointment;
}

export async function bookAppointment({ doctorId, date, timeSlot, notes, visitType, subjectType, dependentId }) {
  const { data } = await api.post("/appointments", {
    doctorId,
    date,
    timeSlot,
    ...(visitType ? { visitType } : {}),
    ...(subjectType ? { subjectType } : {}),
    ...(dependentId ? { dependentId } : {}),
    ...(notes != null && String(notes).trim() !== "" ? { notes: String(notes).trim() } : {}),
  });
  return data.appointment;
}

export async function rescheduleAppointment(id, { date, timeSlot, notes, visitType, subjectType, dependentId }) {
  const { data } = await api.patch(`/appointments/${encodeURIComponent(id)}/reschedule`, {
    date,
    timeSlot,
    ...(visitType ? { visitType } : {}),
    ...(subjectType ? { subjectType } : {}),
    ...(dependentId ? { dependentId } : {}),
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
    languages: data.languages ?? [],
  };
}

/** GET /doctors/search — approved doctors only (patient/admin). */
export async function searchDoctors({ search, specialization, city, hospital, feeMin, feeMax, language, visitType, withNextAvailable, sort, order, limit } = {}) {
  const { data } = await api.get("/doctors/search", {
    params: {
      ...(search != null && String(search).trim() !== "" ? { search: String(search).trim() } : {}),
      ...(specialization != null && String(specialization).trim() !== ""
        ? { specialization: String(specialization).trim() }
        : {}),
      ...(city != null && String(city).trim() !== "" ? { city: String(city).trim() } : {}),
      ...(hospital != null && String(hospital).trim() !== "" ? { hospital: String(hospital).trim() } : {}),
      ...(feeMin != null && feeMin !== "" ? { feeMin } : {}),
      ...(feeMax != null && feeMax !== "" ? { feeMax } : {}),
      ...(language != null && String(language).trim() !== "" ? { language: String(language).trim() } : {}),
      ...(visitType != null && String(visitType).trim() !== "" ? { visitType: String(visitType).trim() } : {}),
      ...(withNextAvailable ? { withNextAvailable: 1 } : {}),
      ...(sort ? { sort: String(sort) } : {}),
      ...(order ? { order: String(order) } : {}),
      ...(limit != null ? { limit } : {}),
    },
  });
  return data.items ?? [];
}

/** GET /doctors/:doctorUserId — approved doctor public profile (patient/admin). */
export async function fetchDoctorPublicProfile(doctorUserId) {
  const id = String(doctorUserId ?? "").trim();
  const { data } = await api.get(`/doctors/${encodeURIComponent(id)}`);
  return data.doctor;
}

export async function fetchDoctorReviews(doctorUserId) {
  const id = String(doctorUserId ?? "").trim();
  const { data } = await api.get(`/doctors/${encodeURIComponent(id)}/reviews`);
  return data;
}

export async function createDoctorReview(doctorUserId, { rating, comment } = {}) {
  const id = String(doctorUserId ?? "").trim();
  const { data } = await api.post(`/doctors/${encodeURIComponent(id)}/reviews`, {
    rating,
    comment,
  });
  return data.review;
}

export async function cancelAppointment(id, reason) {
  const { data } = await api.patch(`/appointments/${id}/status`, { status: "cancelled", reason });
  return data.appointment;
}

export async function checkInAppointment(id) {
  const { data } = await api.patch(`/appointments/${encodeURIComponent(id)}/check-in`);
  return data.appointment;
}

export async function fetchMyQueueStatus(appointmentId) {
  const id = String(appointmentId ?? "").trim();
  const { data } = await api.get(`/queue/patient/${encodeURIComponent(id)}`);
  return data;
}

// Payments (simulator-first)
export async function createAppointmentCheckout(appointmentId) {
  const id = String(appointmentId ?? "").trim();
  const { data } = await api.post(`/payments/appointments/${encodeURIComponent(id)}/checkout`);
  return data.checkout;
}

export async function confirmAppointmentPayment(appointmentId, { paymentOrderId } = {}) {
  const id = String(appointmentId ?? "").trim();
  const { data } = await api.post(`/payments/appointments/${encodeURIComponent(id)}/confirm`, { paymentOrderId });
  return data;
}

export async function subscribePush(subscription) {
  const { data } = await api.post("/push/subscribe", { subscription });
  return data;
}

export async function unsubscribePush(endpoint) {
  const { data } = await api.post("/push/unsubscribe", { endpoint });
  return data;
}

export async function fetchMyMedicineReminders({ limit = 50 } = {}) {
  const { data } = await api.get("/medicine-reminders/my", { params: { limit } });
  return data.items ?? [];
}

export async function setMedicineReminderAction(id, action) {
  const { data } = await api.patch(`/medicine-reminders/${encodeURIComponent(id)}/action`, { action });
  return data.reminder;
}

export async function snoozeMedicineReminder(id, minutes) {
  const { data } = await api.patch(`/medicine-reminders/${encodeURIComponent(id)}/snooze`, { minutes });
  return data.reminder;
}

export async function fetchMyMedicineAdherenceStats({ days = 7 } = {}) {
  const { data } = await api.get("/medicine-reminders/stats", { params: { days } });
  return data;
}

export async function fetchMyGrants() {
  const { data } = await api.get("/permissions");
  return data.grants ?? [];
}

export async function grantDoctorAccess(doctorUserId, note) {
  const payload = note && typeof note === "object" ? note : note ? { note } : {};
  const { data } = await api.post(`/permissions/doctors/${encodeURIComponent(doctorUserId)}/allow`, payload);
  return data.grant;
}

export async function revokeDoctorAccess(doctorUserId, note) {
  const { data } = await api.delete(`/permissions/doctors/${encodeURIComponent(doctorUserId)}/revoke`, {
    data: note ? { note } : {},
  });
  return data.grant;
}

export async function updateGrant(doctorUserId, { scope, ttlDays } = {}) {
  const { data } = await api.patch(`/permissions/doctors/${encodeURIComponent(doctorUserId)}`, {
    ...(scope ? { scope } : {}),
    ...(ttlDays != null ? { ttlDays } : {}),
  });
  return data.grant;
}

/** One-time share link token for a specific doctor. Server returns raw token only in this response. */
export async function createShareToken({ doctorUserId, ttlMinutes }) {
  const { data } = await api.post("/permissions/share-token", { doctorUserId, ttlMinutes });
  return { token: data.token, expiresAt: data.expiresAt };
}

export async function fetchConversations() {
  const { data } = await api.get("/conversations");
  return data.items ?? [];
}

export async function fetchPatientDoctorsList() {
  const { data } = await api.get("/patient/doctors-list");
  return data.items ?? [];
}

export async function fetchPatientAccessLogs({ cursor, limit = 50 } = {}) {
  const { data } = await api.get("/patient/access-logs", { params: { limit, ...(cursor ? { cursor } : {}) } });
  return data;
}

export async function fetchMessages({ conversationId, cursor, limit = 30 } = {}) {
  const { data } = await api.get("/messages", {
    params: {
      conversationId,
      limit,
      ...(cursor ? { cursor } : {}),
    },
  });
  return data;
}

export async function sendMessage({ receiverId, text, uploadedReportIds } = {}) {
  const { data } = await api.post("/messages", { receiverId, text, uploadedReportIds });
  return data;
}

export async function markConversationRead(conversationId) {
  const { data } = await api.patch(`/messages/${encodeURIComponent(conversationId)}/read`);
  return data;
}

export async function fetchTypingIndicator(conversationId) {
  const { data } = await api.get("/typing", { params: { conversationId } });
  return Boolean(data.otherTyping);
}

export async function setTypingIndicator({ conversationId, isTyping }) {
  const { data } = await api.post("/typing", { conversationId, isTyping: Boolean(isTyping) });
  return data;
}

