import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../components/AppShell.jsx";
import { Tabs } from "../components/Tabs.jsx";
import { Loader } from "../components/Loader.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { Button } from "../components/Button.jsx";
import { useAuth } from "../context/useAuth.js";
import {
  bookAppointment,
  cancelAppointment,
  createShareToken,
  fetchDoctorAvailability,
  fetchMyAppointments,
  fetchMyGrants,
  fetchNotifications,
  fetchPatientIdentity,
  fetchPatientProfile,
  fetchDoctorDirectoryFacets,
  fetchPatientRecords,
  grantDoctorAccess,
  markNotificationRead,
  revokeDoctorAccess,
  searchDoctors,
  updatePatientProfile,
} from "../services/patientApi.js";
import { TextInput } from "../components/TextInput.jsx";
import { UploadReportsSection } from "../components/UploadReportsSection.jsx";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";
import { DateTime } from "luxon";
import { disableMfa, enableMfa } from "../services/authApi.js";
import {
  BLOOD_GROUP_OPTIONS,
  PATIENT_HEIGHT_CM_SOFT,
  PATIENT_WEIGHT_KG_SOFT,
  bloodGroupLabel,
  computeAgeYearsFromDobInput,
  normalizeBloodGroupForForm,
  validateDobInputError,
} from "../constants/patientProfileConstants.js";
import { validateIndiaMobileError } from "../utils/indiaPhone.js";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

function formatDateTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return String(iso || "-");
  }
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

function isoDateInput(isoOrDate) {
  if (!isoOrDate) return "";
  try {
    const d = new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

function arrJoinCsv(a) {
  return Array.isArray(a) && a.length ? a.join(", ") : "";
}

function profileToFormFields(p) {
  const empty = {
    dateOfBirth: "",
    age: "",
    gender: "prefer_not_to_say",
    phone: "",
    city: "",
    state: "",
    address: "",
    bloodGroup: "",
    allergies: "",
    chronicDiseases: "",
    currentMedications: "",
    height: "",
    weight: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
  };
  if (!p) return empty;
  return {
    dateOfBirth: isoDateInput(p.dateOfBirth),
    age: p.dateOfBirth ? "" : p.age != null && p.age !== "" ? String(p.age) : "",
    gender: GENDER_OPTIONS.some((g) => g.value === p.gender) ? p.gender : "prefer_not_to_say",
    phone: p.phone ?? "",
    city: p.city ?? "",
    state: p.state ?? "",
    address: p.address ?? "",
    bloodGroup: normalizeBloodGroupForForm(p.bloodGroup),
    allergies: arrJoinCsv(p.allergies),
    chronicDiseases: arrJoinCsv(p.chronicDiseases),
    currentMedications: arrJoinCsv(p.currentMedications),
    height: p.height != null && p.height !== "" ? String(p.height) : "",
    weight: p.weight != null && p.weight !== "" ? String(p.weight) : "",
    emergencyContactName: p.emergencyContactName ?? "",
    emergencyContactPhone: p.emergencyContactPhone ?? "",
  };
}

/** Shown on profile summary card */
function displayProfileAgeYears(p) {
  if (!p) return null;
  if (p.dateOfBirth) {
    const d = new Date(p.dateOfBirth);
    if (!Number.isNaN(d.getTime())) {
      return Math.max(0, Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
    }
  }
  if (p.age != null && p.age !== "" && Number.isFinite(Number(p.age))) return Number(p.age);
  return null;
}

function formatGenderLabel(v) {
  const o = GENDER_OPTIONS.find((g) => g.value === v);
  return o ? o.label : v || "-";
}

function doctorUserIdFromGrant(g) {
  const d = g?.doctor;
  if (d && typeof d === "object" && d._id != null) return String(d._id);
  return d != null ? String(d) : "";
}

function RecordCard({ record }) {
  const meds = Array.isArray(record.medicines) ? record.medicines : [];
  const topMeds = meds.slice(0, 3).map((m) => m.name).filter(Boolean);

  const onViewPrescription = () => {
    // Prefer secure backend endpoint (it redirects to Cloudinary after access checks)
    window.open(`${API_BASE_URL}/records/${record.id}/prescription`, "_blank", "noreferrer");
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">{formatDateTime(record.createdAt)}</div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            Diagnosis: <span className="font-normal">{record.diagnosis || "-"}</span>
          </div>
          <div className="mt-1 text-sm text-slate-700">
            Doctor: <span className="font-medium">{record.doctorName || String(record.doctor || "-")}</span>
          </div>
          <div className="mt-2 text-sm text-slate-700">
            Medicines:{" "}
            <span className="text-slate-600">
              {topMeds.length ? topMeds.join(", ") : "-"}
              {meds.length > 3 ? ` (+${meds.length - 3} more)` : ""}
            </span>
          </div>
        </div>
        <div className="shrink-0">
          <Button type="button" variant="secondary" onClick={onViewPrescription} disabled={!record.prescriptionUrl}>
            View Prescription
          </Button>
        </div>
      </div>
    </div>
  );
}

function AppointmentCard({ appt, onCancel, cancelling }) {
  const canCancel = !["cancelled", "completed"].includes(String(appt.status || "").toLowerCase());

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            {formatDateTime(appt.slotStart)} - {formatDateTime(appt.slotEnd)}
          </div>
          <div className="mt-1 text-sm text-slate-700">
            Doctor: <span className="font-medium">{appt.doctorName || String(appt.doctor || "-")}</span>
          </div>
          <div className="mt-2">
            <StatusPill status={appt.status} />
          </div>
        </div>
        <div className="shrink-0">
          <Button
            type="button"
            variant="secondary"
            disabled={!canCancel || cancelling}
            loading={cancelling}
            onClick={() => onCancel(appt)}
          >
            Cancel
          </Button>
        </div>
      </div>
      {appt.cancelReason ? <div className="mt-2 text-xs text-slate-500">Reason: {appt.cancelReason}</div> : null}
    </div>
  );
}

function NotificationRow({ n, onRead }) {
  return (
    <div
      className={[
        "flex items-start justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm",
        n.isRead ? "border-slate-200" : "border-indigo-200 bg-indigo-50/40",
      ].join(" ")}
    >
      <div>
        <div className="text-sm text-slate-900">{n.message}</div>
        <div className="mt-1 text-xs text-slate-500">{formatDateTime(n.createdAt)}</div>
      </div>
      {!n.isRead ? (
        <button
          type="button"
          className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          onClick={() => onRead(n)}
        >
          Mark read
        </button>
      ) : null}
    </div>
  );
}

export default function PatientDashboard() {
  const { user, updateUser } = useAuth();
  const [tab, setTab] = useState("profile");

  const [profile, setProfile] = useState(null);
  const [records, setRecords] = useState([]);
  const [recordsPage, setRecordsPage] = useState(1);
  const [recordsTotal, setRecordsTotal] = useState(0);
  const [appointments, setAppointments] = useState([]);
  const [appointmentsPage, setAppointmentsPage] = useState(1);
  const [appointmentsTotal, setAppointmentsTotal] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [notificationsPage, setNotificationsPage] = useState(1);
  const [notificationsTotalPages, setNotificationsTotalPages] = useState(1);
  const [notificationsTotalCount, setNotificationsTotalCount] = useState(0);
  const [notificationsUnreadCount, setNotificationsUnreadCount] = useState(0);
  const [grants, setGrants] = useState([]);

  const [loading, setLoading] = useState({
    profile: true,
    records: true,
    appointments: true,
    notifications: true,
    access: true,
    identity: true,
  });
  const [error, setError] = useState({
    profile: "",
    records: "",
    appointments: "",
    notifications: "",
    access: "",
    identity: "",
  });
  const [identityMe, setIdentityMe] = useState(null);
  const [cancellingId, setCancellingId] = useState("");

  const [bookDoctorId, setBookDoctorId] = useState("");
  const [dirSearch, setDirSearch] = useState("");
  const [filterSpec, setFilterSpec] = useState("");
  const [filterCity, setFilterCity] = useState("");
  const [filterHospital, setFilterHospital] = useState("");
  const [doctorFacets, setDoctorFacets] = useState({ specializations: [], cities: [], hospitals: [] });
  const [dirDebounced, setDirDebounced] = useState({
    search: "",
    specialization: "",
    city: "",
    hospital: "",
  });
  const [dirSort, setDirSort] = useState("experience");
  const [dirOrder, setDirOrder] = useState("desc");
  const [directoryResults, setDirectoryResults] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [bookDate, setBookDate] = useState("");
  const [doctorAvailability, setDoctorAvailability] = useState(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState("");
  const [selectedSlot, setSelectedSlot] = useState(null); // { startTime, endTime }
  const [bookNotes, setBookNotes] = useState("");
  const [booking, setBooking] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState("");
  const [bookingError, setBookingError] = useState("");

  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileForm, setProfileForm] = useState(() => profileToFormFields(null));
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaState, setMfaState] = useState({ saving: false, error: "", ok: "" });

  const [accessDoctorId, setAccessDoctorId] = useState("");
  const [accessNote, setAccessNote] = useState("");
  const [accessGranting, setAccessGranting] = useState(false);
  const [accessRevokingId, setAccessRevokingId] = useState("");
  const [accessFlash, setAccessFlash] = useState("");
  const [accessActionError, setAccessActionError] = useState("");

  const [shareDoctorId, setShareDoctorId] = useState("");
  const [shareTtl, setShareTtl] = useState("60");
  const [shareGenerating, setShareGenerating] = useState(false);
  const [shareToken, setShareToken] = useState("");
  const [shareExpiresAt, setShareExpiresAt] = useState(null);
  const [shareError, setShareError] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  const tabs = useMemo(
    () => [
      { key: "profile", label: "Profile" },
      { key: "records", label: "Records" },
      { key: "uploads", label: "Upload reports" },
      { key: "appointments", label: "Appointments" },
      { key: "access", label: "Manage access" },
      { key: "share", label: "Share records" },
      {
        key: "notifications",
        label: notificationsUnreadCount > 0 ? `Notifications (${notificationsUnreadCount})` : "Notifications",
      },
    ],
    [notificationsUnreadCount],
  );

  useEffect(() => {
    let alive = true;

    const run = async () => {
      try {
        const p = await fetchPatientProfile();
        if (!alive) return;
        setProfile(p);
      } catch (e) {
        if (!alive) return;
        setError((s) => ({ ...s, profile: parseApiError(e, "Failed to load profile") }));
      } finally {
        if (alive) setLoading((s) => ({ ...s, profile: false }));
      }

      try {
        const r = await fetchPatientRecords({ page: recordsPage, limit: 10 });
        if (!alive) return;
        setRecords(r.records ?? []);
        setRecordsTotal(r.total ?? 0);
      } catch (e) {
        if (!alive) return;
        setError((s) => ({ ...s, records: parseApiError(e, "Failed to load records") }));
      } finally {
        if (alive) setLoading((s) => ({ ...s, records: false }));
      }

      try {
        const a = await fetchMyAppointments({ page: appointmentsPage, limit: 10 });
        if (!alive) return;
        setAppointments(a.items ?? []);
        setAppointmentsTotal(a.total ?? 0);
      } catch (e) {
        if (!alive) return;
        setError((s) => ({ ...s, appointments: parseApiError(e, "Failed to load appointments") }));
      } finally {
        if (alive) setLoading((s) => ({ ...s, appointments: false }));
      }

      try {
        const n = await fetchNotifications({ page: notificationsPage, limit: 10 });
        if (!alive) return;
        setNotifications(n.items ?? []);
        setNotificationsPage(n.page ?? notificationsPage);
        setNotificationsTotalPages(n.totalPages ?? 1);
        setNotificationsTotalCount(n.totalCount ?? 0);
        setNotificationsUnreadCount(n.unreadCount ?? 0);
      } catch (e) {
        if (!alive) return;
        setError((s) => ({ ...s, notifications: parseApiError(e, "Failed to load notifications") }));
      } finally {
        if (alive) setLoading((s) => ({ ...s, notifications: false }));
      }

      try {
        const g = await fetchMyGrants();
        if (!alive) return;
        setGrants(g);
      } catch (e) {
        if (!alive) return;
        setError((s) => ({ ...s, access: parseApiError(e) }));
      } finally {
        if (alive) setLoading((s) => ({ ...s, access: false }));
      }
    };

    run();
    return () => {
      alive = false;
    };
  }, [recordsPage, appointmentsPage, notificationsPage]);

  useEffect(() => {
    if (!user?.id) {
      setLoading((s) => ({ ...s, identity: false }));
      return;
    }
    let alive = true;
    setLoading((s) => ({ ...s, identity: true }));
    setError((s) => ({ ...s, identity: "" }));
    (async () => {
      try {
        const me = await fetchPatientIdentity(user.id);
        if (!alive) return;
        setIdentityMe(me);
      } catch (e) {
        if (!alive) return;
        setError((s) => ({ ...s, identity: parseApiError(e) }));
        setIdentityMe(null);
      } finally {
        if (alive) setLoading((s) => ({ ...s, identity: false }));
      }
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDirDebounced({
        search: dirSearch.trim(),
        specialization: filterSpec.trim(),
        city: filterCity.trim(),
        hospital: filterHospital.trim(),
      });
    }, 400);
    return () => window.clearTimeout(id);
  }, [dirSearch, filterSpec, filterCity, filterHospital]);

  useEffect(() => {
    let alive = true;
    setDirectoryLoading(true);
    setDirectoryError("");
    (async () => {
      try {
        const items = await searchDoctors({
          search: dirDebounced.search || undefined,
          specialization: dirDebounced.specialization || undefined,
          city: dirDebounced.city || undefined,
          hospital: dirDebounced.hospital || undefined,
          sort: dirSort,
          order: dirOrder,
          limit: 24,
        });
        if (!alive) return;
        setDirectoryResults(Array.isArray(items) ? items : []);
      } catch (e) {
        if (!alive) return;
        setDirectoryResults([]);
        setDirectoryError(parseApiError(e, "Failed to load doctors"));
      } finally {
        if (alive) setDirectoryLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [dirDebounced, dirSort, dirOrder]);

  useEffect(() => {
    if (tab !== "appointments") return;
    let alive = true;
    (async () => {
      try {
        const f = await fetchDoctorDirectoryFacets();
        if (!alive) return;
        setDoctorFacets(f);
      } catch {
        if (!alive) return;
        setDoctorFacets({ specializations: [], cities: [], hospitals: [] });
      }
    })();
    return () => {
      alive = false;
    };
  }, [tab]);

  const directorySelectClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60";

  // Load selected doctor's availability (for slot picker)
  useEffect(() => {
    const doctorId = bookDoctorId.trim();
    if (!doctorId) {
      setDoctorAvailability(null);
      setSlotsError("");
      setSelectedSlot(null);
      return;
    }
    let alive = true;
    setSlotsLoading(true);
    setSlotsError("");
    (async () => {
      try {
        const a = await fetchDoctorAvailability(doctorId);
        if (!alive) return;
        setDoctorAvailability(a);
      } catch (e) {
        if (!alive) return;
        setDoctorAvailability(null);
        setSlotsError(parseApiError(e, "Failed to load doctor availability"));
      } finally {
        if (alive) setSlotsLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [bookDoctorId]);

  useEffect(() => {
    setSelectedSlot(null);
  }, [bookDate]);

  const slotsForSelectedDate = useMemo(() => {
    const a = doctorAvailability;
    if (!a || !bookDate) return [];
    const tz = a.timezone || "UTC";
    const day = DateTime.fromISO(`${bookDate}T00:00`, { zone: tz });
    if (!day.isValid) return [];
    const dayKey = day.toFormat("ccc").toLowerCase().slice(0, 3);
    if (!Array.isArray(a.availableDays) || !a.availableDays.includes(dayKey)) return [];
    const slots = Array.isArray(a.slots) ? a.slots : [];
    return slots
      .map((s) => ({ startTime: s.startTime, endTime: s.endTime }))
      .filter((s) => s.startTime && s.endTime);
  }, [doctorAvailability, bookDate]);

  const submitBookAppointment = async (e) => {
    e.preventDefault();
    setBookingError("");
    setBookingSuccess("");

    const doctorId = bookDoctorId.trim();
    if (!doctorId) {
      setBookingError("Select a doctor from the directory or paste a doctor user ID under Advanced.");
      return;
    }
    if (!bookDate) {
      setBookingError("Please choose a date.");
      return;
    }
    if (!selectedSlot) {
      setBookingError("Please select an available slot.");
      return;
    }

    setBooking(true);
    try {
      await bookAppointment({
        doctorId,
        date: bookDate,
        timeSlot: { start: selectedSlot.startTime, end: selectedSlot.endTime },
        notes: bookNotes,
      });
      setBookingSuccess("Appointment booked. It is pending until the doctor confirms.");
      const refreshed = await fetchMyAppointments({ page: 1, limit: 10 });
      setAppointmentsPage(1);
      setAppointments(refreshed.items ?? []);
      setAppointmentsTotal(refreshed.total ?? 0);
    } catch (err) {
      setBookingError(parseApiError(err));
    } finally {
      setBooking(false);
    }
  };

  const onCancelAppointment = async (appt) => {
    const id = appt.id;
    setCancellingId(id);
    try {
      const updated = await cancelAppointment(id, "Cancelled from patient dashboard");
      setAppointments((items) => items.map((x) => (x.id === updated.id ? updated : x)));
    } catch (e) {
      setError((s) => ({ ...s, appointments: parseApiError(e, "Cancel failed") }));
    } finally {
      setCancellingId("");
    }
  };

  const onMarkRead = async (n) => {
    try {
      const updated = await markNotificationRead(n.id);
      setNotifications((items) => items.map((x) => (x.id === updated.id ? updated : x)));
      setNotificationsUnreadCount((c) => Math.max(0, c - (n.isRead ? 0 : 1)));
    } catch (e) {
      setError((s) => ({ ...s, notifications: parseApiError(e, "Failed to mark read") }));
    }
  };

  const openProfileEdit = () => {
    setProfileForm(profileToFormFields(profile));
    setProfileSaveError("");
    setProfileSuccess("");
    setProfileEditOpen(true);
  };

  const closeProfileEdit = () => {
    setProfileEditOpen(false);
    setProfileSaveError("");
  };

  const refreshGrants = async () => {
    setError((s) => ({ ...s, access: "" }));
    try {
      const list = await fetchMyGrants();
      setGrants(list);
    } catch (e) {
      setError((s) => ({ ...s, access: parseApiError(e) }));
    }
  };

  const submitGrantAccess = async (e) => {
    e.preventDefault();
    setAccessActionError("");
    setAccessFlash("");
    const id = accessDoctorId.trim();
    if (!id) {
      setAccessActionError("Enter a doctor user ID.");
      return;
    }
    setAccessGranting(true);
    try {
      await grantDoctorAccess(id, accessNote.trim() || "");
      setAccessDoctorId("");
      setAccessNote("");
      setAccessFlash("Access granted. This doctor can view your records (per backend rules).");
      await refreshGrants();
    } catch (err) {
      setAccessActionError(parseApiError(err));
    } finally {
      setAccessGranting(false);
    }
  };

  const onRevokeAccess = async (doctorUserId) => {
    setAccessActionError("");
    setAccessFlash("");
    setAccessRevokingId(doctorUserId);
    try {
      await revokeDoctorAccess(doctorUserId, "Revoked by patient");
      setAccessFlash("Access revoked for that doctor.");
      await refreshGrants();
    } catch (err) {
      setAccessActionError(parseApiError(err));
    } finally {
      setAccessRevokingId("");
    }
  };

  const submitGenerateShareToken = async (e) => {
    e.preventDefault();
    setShareError("");
    setShareCopied(false);
    setShareToken("");
    setShareExpiresAt(null);
    const id = shareDoctorId.trim();
    if (!id) {
      setShareError("Doctor user ID is required.");
      return;
    }
    const ttl = Number(String(shareTtl).trim());
    if (!Number.isFinite(ttl) || ttl < 5 || ttl > 1440) {
      setShareError("TTL must be between 5 and 1440 minutes.");
      return;
    }
    setShareGenerating(true);
    try {
      const { token, expiresAt } = await createShareToken({ doctorUserId: id, ttlMinutes: ttl });
      setShareToken(token);
      setShareExpiresAt(expiresAt);
    } catch (err) {
      setShareError(parseApiError(err));
    } finally {
      setShareGenerating(false);
    }
  };

  const copyShareToken = async () => {
    if (!shareToken) return;
    const ok = await copyToClipboard(shareToken);
    if (ok) {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    }
  };

  const submitProfileEdit = async (e) => {
    e.preventDefault();
    setProfileSaveError("");

    const phone = String(profileForm.phone ?? "").trim();
    const city = String(profileForm.city ?? "").trim();
    if (!phone) {
      setProfileSaveError("Phone is required.");
      return;
    }
    const phoneFmtErr = validateIndiaMobileError(phone);
    if (phoneFmtErr) {
      setProfileSaveError(phoneFmtErr);
      return;
    }
    if (!city) {
      setProfileSaveError("City is required.");
      return;
    }
    if (!profileForm.gender) {
      setProfileSaveError("Gender is required.");
      return;
    }

    const emergencyPhoneRaw = String(profileForm.emergencyContactPhone ?? "").trim();
    if (emergencyPhoneRaw) {
      const ecErr = validateIndiaMobileError(emergencyPhoneRaw);
      if (ecErr) {
        setProfileSaveError(`Emergency contact: ${ecErr}`);
        return;
      }
    }

    const dobStr = String(profileForm.dateOfBirth ?? "").trim();
    const ageStr = String(profileForm.age ?? "").trim();
    if (dobStr && ageStr) {
      setProfileSaveError("Use either date of birth or age — clear one of them.");
      return;
    }
    if (!dobStr && !ageStr) {
      setProfileSaveError("Enter either date of birth or age.");
      return;
    }
    const dobErr = validateDobInputError(dobStr);
    if (dobStr && dobErr) {
      setProfileSaveError(dobErr);
      return;
    }

    const parseList = (s) =>
      String(s ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);

    const heightRaw = String(profileForm.height ?? "").trim();
    const weightRaw = String(profileForm.weight ?? "").trim();
    let heightPayload = null;
    let weightPayload = null;
    if (heightRaw !== "") {
      heightPayload = Number(heightRaw);
      if (
        !Number.isFinite(heightPayload) ||
        heightPayload < PATIENT_HEIGHT_CM_SOFT.min ||
        heightPayload > PATIENT_HEIGHT_CM_SOFT.max
      ) {
        setProfileSaveError(
          `Height must be between ${PATIENT_HEIGHT_CM_SOFT.min} and ${PATIENT_HEIGHT_CM_SOFT.max} cm (or leave empty).`,
        );
        return;
      }
    }
    if (weightRaw !== "") {
      weightPayload = Number(weightRaw);
      if (
        !Number.isFinite(weightPayload) ||
        weightPayload < PATIENT_WEIGHT_KG_SOFT.min ||
        weightPayload > PATIENT_WEIGHT_KG_SOFT.max
      ) {
        setProfileSaveError(
          `Weight must be between ${PATIENT_WEIGHT_KG_SOFT.min} and ${PATIENT_WEIGHT_KG_SOFT.max} kg (or leave empty).`,
        );
        return;
      }
    }

    const body = {
      gender: profileForm.gender,
      phone,
      city,
      state: String(profileForm.state ?? "").trim(),
      address: String(profileForm.address ?? "").trim(),
      bloodGroup: String(profileForm.bloodGroup ?? "").trim(),
      allergies: parseList(profileForm.allergies),
      chronicDiseases: parseList(profileForm.chronicDiseases),
      currentMedications: parseList(profileForm.currentMedications),
      emergencyContactName: String(profileForm.emergencyContactName ?? "").trim(),
      emergencyContactPhone: String(profileForm.emergencyContactPhone ?? "").trim(),
    };

    if (heightRaw === "") body.height = null;
    else body.height = heightPayload;
    if (weightRaw === "") body.weight = null;
    else body.weight = weightPayload;

    if (dobStr) {
      body.dateOfBirth = dobStr;
    } else {
      body.dateOfBirth = null;
      const n = Number(ageStr);
      if (Number.isNaN(n) || n < 0 || n > 130) {
        setProfileSaveError("Age must be between 0 and 130.");
        return;
      }
      body.age = Math.floor(n);
    }

    setProfileSaving(true);
    try {
      const updated = await updatePatientProfile(body);
      setProfile(updated);
      setProfileSuccess("Profile saved successfully.");
      setProfileEditOpen(false);
    } catch (err) {
      setProfileSaveError(parseApiError(err));
    } finally {
      setProfileSaving(false);
    }
  };

  const submitMfaToggle = async (e) => {
    e.preventDefault();
    setMfaState({ saving: true, error: "", ok: "" });
    try {
      const pwd = String(mfaPassword || "");
      if (!pwd.trim()) {
        setMfaState({ saving: false, error: "Password is required to change MFA settings.", ok: "" });
        return;
      }
      const data = user?.mfaEnabled ? await disableMfa(pwd) : await enableMfa(pwd);
      updateUser({ mfaEnabled: Boolean(data?.mfaEnabled) });
      setMfaPassword("");
      setMfaState({ saving: false, error: "", ok: `MFA ${data?.mfaEnabled ? "enabled" : "disabled"} successfully.` });
    } catch (err) {
      setMfaState({ saving: false, error: parseApiError(err, "Failed to update MFA"), ok: "" });
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const recordsTotalPages = Math.max(1, Math.ceil((recordsTotal || 0) / 10));
  const appointmentsTotalPages = Math.max(1, Math.ceil((appointmentsTotal || 0) / 10));

  const accessGrantsSorted = useMemo(() => {
    const list = [...grants];
    list.sort((a, b) => {
      const aActive = String(a.status || "").toLowerCase() === "active";
      const bActive = String(b.status || "").toLowerCase() === "active";
      if (aActive !== bActive) return aActive ? -1 : 1;
      const ta = new Date(a.grantedAt || a.updatedAt || 0).getTime();
      const tb = new Date(b.grantedAt || b.updatedAt || 0).getTime();
      return tb - ta;
    });
    return list;
  }, [grants]);

  return (
    <AppShell title="Patient Dashboard">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <Tabs tabs={tabs} active={tab} onChange={setTab} />
          <div className="text-sm text-slate-600">
            Signed in as <span className="font-semibold text-slate-900">{user?.name}</span>
          </div>
        </div>

        {tab === "profile" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              {loading.profile ? <Loader label="Loading profile..." /> : null}
              {error.profile ? (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {error.profile}
                </div>
              ) : null}
              {!loading.profile && !error.profile ? (
                <>
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">Your profile</h2>
                      <p className="mt-0.5 text-sm text-slate-500">
                        Name and email come from your login. Everything below is your HealthBook patient profile — used so
                        care providers can coordinate visits and keep your chart accurate.
                      </p>
                    </div>
                    <div className="w-full shrink-0 sm:w-40">
                      <Button type="button" variant="secondary" onClick={openProfileEdit}>
                        Edit profile
                      </Button>
                    </div>
                  </div>

                  <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-3 text-xs leading-relaxed text-slate-700">
                    <span className="font-semibold text-indigo-900">Privacy:</span> Only you can edit this profile.
                    Doctors do not receive full medical history from search — they only see minimal contact fields for
                    patients who already booked with them or granted access. Sensitive items (allergies, medicines, etc.)
                    stay on your chart and flows you authorize.
                  </div>

                  {profileSuccess ? (
                    <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                      {profileSuccess}
                    </div>
                  ) : null}

                  <div className="space-y-6">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Basic info</h3>
                      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <div className="text-xs text-slate-500">Name</div>
                          <div className="text-sm font-semibold text-slate-900">{user?.name || "-"}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Age</div>
                          <div className="text-sm font-semibold text-slate-900">
                            {displayProfileAgeYears(profile) != null ? displayProfileAgeYears(profile) : "-"}
                            {profile?.dateOfBirth ? (
                              <span className="ml-1 font-normal text-slate-600">
                                (DOB{" "}
                                {(() => {
                                  try {
                                    const d = new Date(profile.dateOfBirth);
                                    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
                                  } catch {
                                    return "—";
                                  }
                                })()}
                                )
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Gender</div>
                          <div className="text-sm font-semibold text-slate-900">
                            {profile ? formatGenderLabel(profile.gender) : "-"}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Phone</div>
                          <div className="text-sm font-semibold text-slate-900">{profile?.phone?.trim() ? profile.phone : "-"}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">City</div>
                          <div className="text-sm font-semibold text-slate-900">{profile?.city?.trim() ? profile.city : "-"}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">State</div>
                          <div className="text-sm font-semibold text-slate-900">{profile?.state?.trim() ? profile.state : "-"}</div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="text-xs text-slate-500">Street address</div>
                          <div className="whitespace-pre-wrap text-sm font-semibold text-slate-900">
                            {profile?.address?.trim() ? profile.address : "-"}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Medical info</h3>
                      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <div className="text-xs text-slate-500">Blood group</div>
                          <div className="text-sm font-semibold text-slate-900">
                            {profile?.bloodGroup?.trim() ? bloodGroupLabel(profile.bloodGroup) : "-"}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Height / weight</div>
                          <div className="text-sm font-semibold text-slate-900">
                            {profile?.height != null && profile.height !== "" ? `${profile.height} cm` : "—"}
                            <span className="text-slate-400"> · </span>
                            {profile?.weight != null && profile.weight !== "" ? `${profile.weight} kg` : "—"}
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="text-xs text-slate-500">Allergies</div>
                          <div className="text-sm text-slate-900">
                            {Array.isArray(profile?.allergies) && profile.allergies.length ? profile.allergies.join(", ") : "-"}
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="text-xs text-slate-500">Chronic conditions</div>
                          <div className="text-sm text-slate-900">
                            {Array.isArray(profile?.chronicDiseases) && profile.chronicDiseases.length
                              ? profile.chronicDiseases.join(", ")
                              : "-"}
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="text-xs text-slate-500">Current medications</div>
                          <div className="text-sm text-slate-900">
                            {Array.isArray(profile?.currentMedications) && profile.currentMedications.length
                              ? profile.currentMedications.join(", ")
                              : "-"}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Emergency contact</h3>
                      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <div className="text-xs text-slate-500">Name</div>
                          <div className="text-sm font-semibold text-slate-900">
                            {profile?.emergencyContactName?.trim() ? profile.emergencyContactName : "-"}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Phone</div>
                          <div className="text-sm font-semibold text-slate-900">
                            {profile?.emergencyContactPhone?.trim() ? profile.emergencyContactPhone : "-"}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Security (MFA)</h2>
              <p className="mt-1 text-sm text-slate-500">
                Enable Email OTP-based multi-factor authentication. You&apos;ll need your current password to change this setting.
              </p>

              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700">
                Status:{" "}
                <span className={user?.mfaEnabled ? "font-semibold text-emerald-700" : "font-semibold text-slate-700"}>
                  {user?.mfaEnabled ? "Enabled" : "Disabled"}
                </span>
              </div>

              {mfaState.error ? (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {mfaState.error}
                </div>
              ) : null}
              {mfaState.ok ? (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  {mfaState.ok}
                </div>
              ) : null}

              <form onSubmit={submitMfaToggle} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <TextInput
                  label="Current password"
                  name="mfaPassword"
                  type="password"
                  value={mfaPassword}
                  onChange={(e) => {
                    setMfaPassword(e.target.value);
                    setMfaState((s) => ({ ...s, error: "", ok: "" }));
                  }}
                  disabled={mfaState.saving}
                  autoComplete="current-password"
                />
                <div className="w-full sm:w-56">
                  <Button type="submit" loading={mfaState.saving} variant={user?.mfaEnabled ? "secondary" : "primary"}>
                    {user?.mfaEnabled ? "Disable MFA" : "Enable MFA"}
                  </Button>
                </div>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">My identity info</h2>
              <p className="mt-1 text-xs text-slate-500">
                Server-confirmed account identity from <span className="font-mono">GET /patients/:patientId/me</span>{" "}
                (useful for debugging). This is not your medical profile document.
              </p>
              {loading.identity ? <div className="mt-3 text-sm text-slate-600">Loading identity…</div> : null}
              {error.identity ? (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {error.identity}
                </div>
              ) : null}
              {!loading.identity && !error.identity && identityMe ? (
                <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-slate-500">User ID</dt>
                    <dd className="mt-0.5 break-all font-mono text-sm text-slate-900">{identityMe.id ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Name</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-900">{identityMe.name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Email</dt>
                    <dd className="mt-0.5 break-all text-sm text-slate-900">{identityMe.email ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Role</dt>
                    <dd className="mt-0.5 text-sm font-semibold uppercase text-slate-900">{identityMe.role ?? "—"}</dd>
                  </div>
                </dl>
              ) : null}
              {!loading.identity && !error.identity && !identityMe ? (
                <p className="mt-2 text-sm text-slate-600">No identity data.</p>
              ) : null}
            </div>
          </div>
        ) : null}

        {tab === "records" ? (
          <div className="space-y-3">
            {loading.records ? <Loader label="Loading medical records..." /> : null}
            {error.records ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error.records}
              </div>
            ) : null}
            {!loading.records && !error.records && records.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
                No records found.
              </div>
            ) : null}
            {records.map((r) => (
              <RecordCard key={r.id} record={r} />
            ))}

            {!loading.records && !error.records && recordsTotalPages > 1 ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
                <div className="text-slate-600">
                  Page <span className="font-semibold text-slate-900">{recordsPage}</span> of{" "}
                  <span className="font-semibold text-slate-900">{recordsTotalPages}</span>
                </div>
                <div className="flex gap-2">
                  <Button variant="ghost" disabled={recordsPage <= 1} onClick={() => setRecordsPage((p) => Math.max(1, p - 1))}>
                    Prev
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={recordsPage >= recordsTotalPages}
                    onClick={() => setRecordsPage((p) => Math.min(recordsTotalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === "uploads" ? <UploadReportsSection roleTitle="Patient account" /> : null}

        {tab === "appointments" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5">
                <h2 className="text-base font-semibold text-slate-900">Book appointment</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Find an approved doctor, select them, then pick a date and slot. The doctor will see a pending request.
                </p>
              </div>

              <form onSubmit={submitBookAppointment} className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="text-sm font-semibold text-slate-900">Find a doctor</div>
                  <p className="mt-1 text-xs text-slate-500">
                    Filters list only values that exist in the directory. Type part of a name — “Dr.” is optional.
                  </p>
                  <div className="mt-3 space-y-3">
                    <div className="relative">
                      <TextInput
                        label="Search by doctor name"
                        name="dirSearch"
                        value={dirSearch}
                        onChange={(e) => {
                          setDirSearch(e.target.value);
                          setBookingSuccess("");
                        }}
                        placeholder="e.g. Anil or Dr. Anil Yadav"
                        disabled={booking}
                        autoComplete="off"
                      />
                      {!directoryLoading && dirSearch.trim() && directoryResults.length > 0 ? (
                        <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                          <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Suggestions — click to select
                          </div>
                          <ul className="max-h-52 overflow-y-auto py-1">
                            {directoryResults.slice(0, 8).map((d) => {
                              const id = String(d.userId ?? "");
                              return (
                                <li key={`s-${id || d.name}`}>
                                  <button
                                    type="button"
                                    disabled={booking || !id}
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      setBookDoctorId(id);
                                      setDirSearch(String(d.name ?? ""));
                                      setBookingSuccess("");
                                    }}
                                    className="flex w-full gap-2 px-3 py-2 text-left text-sm hover:bg-indigo-50 disabled:opacity-50"
                                  >
                                    <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{d.name || "Doctor"}</span>
                                    <span className="shrink-0 truncate text-xs text-slate-500">{d.specialization || "—"}</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <label className="block text-left text-sm">
                        <span className="mb-1 block font-medium text-slate-700">Specialization</span>
                        <select
                          name="filterSpec"
                          value={filterSpec}
                          onChange={(e) => {
                            setFilterSpec(e.target.value);
                            setBookingSuccess("");
                          }}
                          disabled={booking}
                          className={directorySelectClass}
                        >
                          <option value="">All specializations</option>
                          {doctorFacets.specializations.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-left text-sm">
                        <span className="mb-1 block font-medium text-slate-700">City</span>
                        <select
                          name="filterCity"
                          value={filterCity}
                          onChange={(e) => {
                            setFilterCity(e.target.value);
                            setBookingSuccess("");
                          }}
                          disabled={booking}
                          className={directorySelectClass}
                        >
                          <option value="">All cities</option>
                          {doctorFacets.cities.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-left text-sm">
                        <span className="mb-1 block font-medium text-slate-700">Hospital</span>
                        <select
                          name="filterHospital"
                          value={filterHospital}
                          onChange={(e) => {
                            setFilterHospital(e.target.value);
                            setBookingSuccess("");
                          }}
                          disabled={booking}
                          className={directorySelectClass}
                        >
                          <option value="">All hospitals</option>
                          {doctorFacets.hospitals.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    <label className="block text-left text-sm">
                      <span className="mb-1 block font-medium text-slate-700">Sort by</span>
                      <select
                        value={dirSort}
                        onChange={(e) => setDirSort(e.target.value)}
                        disabled={booking}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                      >
                        <option value="experience">Experience</option>
                        <option value="fee">Consultation fee</option>
                      </select>
                    </label>
                    <label className="block text-left text-sm">
                      <span className="mb-1 block font-medium text-slate-700">Order</span>
                      <select
                        value={dirOrder}
                        onChange={(e) => setDirOrder(e.target.value)}
                        disabled={booking}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                      >
                        <option value="desc">High → low</option>
                        <option value="asc">Low → high</option>
                      </select>
                    </label>
                    {directoryLoading ? <span className="text-xs font-semibold text-slate-600">Updating results…</span> : null}
                  </div>
                  {directoryError ? (
                    <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                      {directoryError}
                    </div>
                  ) : null}
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {directoryResults.map((d) => {
                      const id = String(d.userId ?? "");
                      const selected = id && id === bookDoctorId.trim();
                      return (
                        <button
                          key={id || d.name}
                          type="button"
                          disabled={booking || !id}
                          onClick={() => {
                            setBookDoctorId(id);
                            setBookingSuccess("");
                          }}
                          className={[
                            "flex gap-3 rounded-2xl border p-4 text-left text-sm shadow-sm transition",
                            selected
                              ? "border-indigo-400 bg-indigo-50/80 ring-2 ring-indigo-200"
                              : "border-slate-200 bg-white hover:bg-slate-50",
                            booking ? "opacity-60" : "",
                          ].join(" ")}
                        >
                          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                            {d.profileImageUrl ? (
                              <img src={d.profileImageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-slate-500">
                                {(d.name || "?").slice(0, 1).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-slate-900">{d.name || "Doctor"}</div>
                            <div className="mt-0.5 text-xs text-slate-600">{d.specialization || "—"}</div>
                            <div className="mt-1 text-xs text-slate-500">
                              {[d.hospitalName, d.city].filter(Boolean).join(" · ") || "—"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">
                              {d.experienceYears != null ? `${d.experienceYears} yrs exp` : ""}
                              {d.consultationFee != null && Number(d.consultationFee) > 0
                                ? ` · Fee ${Number(d.consultationFee).toLocaleString()}`
                                : ""}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {!directoryLoading && !directoryError && directoryResults.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-600">No matching approved doctors. Try different filters.</p>
                  ) : null}
                </div>

                {bookDoctorId.trim() ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm text-emerald-900">
                    Selected doctor ID: <span className="font-mono text-xs">{bookDoctorId.trim()}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Date</span>
                    <input
                      type="date"
                      name="apptDate"
                      value={bookDate}
                      onChange={(e) => {
                        setBookDate(e.target.value);
                        setBookingSuccess("");
                      }}
                      disabled={booking}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                    />
                  </label>
                </div>

                <details className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  <summary className="cursor-pointer font-medium text-slate-800">Advanced: paste doctor user ID</summary>
                  <div className="mt-3">
                    <TextInput
                      label="Doctor user ID"
                      name="doctorId"
                      value={bookDoctorId}
                      onChange={(e) => {
                        setBookDoctorId(e.target.value);
                        setBookingSuccess("");
                      }}
                      placeholder="MongoDB ObjectId of the doctor"
                      disabled={booking}
                      autoComplete="off"
                    />
                  </div>
                </details>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Available slots</div>
                      <div className="text-xs text-slate-500">
                        {doctorAvailability?.timezone ? (
                          <>
                            Doctor timezone: <span className="font-semibold text-slate-800">{doctorAvailability.timezone}</span> •
                            Displayed in your local time.
                          </>
                        ) : (
                          "Select a doctor to load slots."
                        )}
                      </div>
                    </div>
                    {slotsLoading ? <span className="text-xs font-semibold text-slate-600">Loading…</span> : null}
                  </div>

                  {slotsError ? (
                    <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                      {slotsError}
                    </div>
                  ) : null}

                  {!bookDoctorId.trim() || !bookDate ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
                      Select a doctor and choose a date to see available slots.
                    </div>
                  ) : slotsForSelectedDate.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
                      No slots available for the selected date.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {slotsForSelectedDate.map((s) => {
                        const tz = doctorAvailability?.timezone || "UTC";
                        const startLocal = DateTime.fromISO(`${bookDate}T${s.startTime}`, { zone: tz }).toLocal();
                        const endLocal = DateTime.fromISO(`${bookDate}T${s.endTime}`, { zone: tz }).toLocal();
                        const label =
                          startLocal.isValid && endLocal.isValid
                            ? `${startLocal.toFormat("HH:mm")} – ${endLocal.toFormat("HH:mm")}`
                            : `${s.startTime} – ${s.endTime}`;
                        const selected =
                          selectedSlot?.startTime === s.startTime && selectedSlot?.endTime === s.endTime;
                        return (
                          <button
                            key={`${s.startTime}-${s.endTime}`}
                            type="button"
                            onClick={() => {
                              setSelectedSlot(s);
                              setBookingSuccess("");
                            }}
                            disabled={booking}
                            className={[
                              "rounded-xl border px-3 py-3 text-left text-sm font-semibold shadow-sm transition",
                              selected
                                ? "border-indigo-300 bg-indigo-50 text-indigo-900"
                                : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50",
                              booking ? "opacity-60" : "",
                            ].join(" ")}
                          >
                            <div>{label}</div>
                            <div className="mt-1 text-xs font-normal text-slate-500">
                              Slot (doctor): {s.startTime} – {s.endTime}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <TextInput
                  label="Notes (optional)"
                  name="notes"
                  value={bookNotes}
                  onChange={(e) => {
                    setBookNotes(e.target.value);
                    setBookingSuccess("");
                  }}
                  placeholder="Symptoms or context for the doctor"
                  disabled={booking}
                />

                {bookingSuccess ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    {bookingSuccess}
                  </div>
                ) : null}
                {bookingError ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {bookingError}
                  </div>
                ) : null}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-slate-500">
                    Slots are validated against the doctor&apos;s availability. Server stores bookings in UTC.
                  </p>
                  <div className="w-full sm:w-52">
                    <Button type="submit" loading={booking}>
                      Book appointment
                    </Button>
                  </div>
                </div>
              </form>
            </div>

            {loading.appointments ? <Loader label="Loading appointments..." /> : null}
            {error.appointments ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error.appointments}
              </div>
            ) : null}
            {!loading.appointments && !error.appointments && appointments.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
                No appointments yet. Book one above.
              </div>
            ) : null}
            {appointments.map((a) => (
              <AppointmentCard
                key={a.id}
                appt={a}
                cancelling={cancellingId === a.id}
                onCancel={onCancelAppointment}
              />
            ))}

            {!loading.appointments && !error.appointments && appointmentsTotalPages > 1 ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
                <div className="text-slate-600">
                  Page <span className="font-semibold text-slate-900">{appointmentsPage}</span> of{" "}
                  <span className="font-semibold text-slate-900">{appointmentsTotalPages}</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    disabled={appointmentsPage <= 1}
                    onClick={() => setAppointmentsPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={appointmentsPage >= appointmentsTotalPages}
                    onClick={() => setAppointmentsPage((p) => Math.min(appointmentsTotalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === "access" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Grant access to a doctor</h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter the doctor&apos;s user ID (MongoDB ObjectId). Only that doctor account can use this permission to
                open your full record history when permitted by the server.
              </p>
              <form onSubmit={submitGrantAccess} className="mt-4 space-y-4">
                <TextInput
                  label="Doctor user ID"
                  name="accessDoctorId"
                  value={accessDoctorId}
                  onChange={(e) => {
                    setAccessDoctorId(e.target.value);
                    setAccessFlash("");
                    setAccessActionError("");
                  }}
                  placeholder="Doctor's ObjectId"
                  disabled={accessGranting}
                  autoComplete="off"
                />
                <TextInput
                  label="Consent note (optional)"
                  name="accessNote"
                  value={accessNote}
                  onChange={(e) => {
                    setAccessNote(e.target.value);
                    setAccessFlash("");
                    setAccessActionError("");
                  }}
                  placeholder="e.g. Allow full history for 30 days"
                  disabled={accessGranting}
                  autoComplete="off"
                />
                {accessFlash ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    {accessFlash}
                  </div>
                ) : null}
                {accessActionError ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {accessActionError}
                  </div>
                ) : null}
                <div className="flex justify-end sm:max-w-xs sm:justify-start">
                  <Button type="submit" loading={accessGranting}>
                    Grant access
                  </Button>
                </div>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Doctors with access</h2>
              <p className="mt-1 text-sm text-slate-500">
                Active rows can view your records under the app&apos;s access rules. Revoked history stays listed for
                transparency.
              </p>

              {loading.access ? <Loader label="Loading access list..." /> : null}
              {!loading.access && error.access ? (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {error.access}
                </div>
              ) : null}

              {!loading.access && !error.access && accessGrantsSorted.length === 0 ? (
                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-6 text-center text-sm text-slate-600">
                  No access grants yet. Add a doctor above.
                </div>
              ) : null}

              {!loading.access && !error.access && accessGrantsSorted.length > 0 ? (
                <ul className="mt-4 divide-y divide-slate-100">
                  {accessGrantsSorted.map((g) => {
                    const docId = doctorUserIdFromGrant(g);
                    const isActive = String(g.status || "").toLowerCase() === "active";
                    return (
                      <li key={g.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Doctor user ID</div>
                          <div className="mt-0.5 break-all font-mono text-sm text-slate-900">{docId || "—"}</div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                            {g.grantedAt ? <span>Granted {formatDateTime(g.grantedAt)}</span> : null}
                            {g.revokedAt ? <span>Revoked {formatDateTime(g.revokedAt)}</span> : null}
                            {g.grantedVia ? <span>Via {String(g.grantedVia)}</span> : null}
                          </div>
                          {g.grantedNote ? (
                            <div className="mt-2 text-xs text-slate-600">
                              <span className="font-semibold text-slate-700">Note:</span> {String(g.grantedNote)}
                            </div>
                          ) : null}
                          {g.revokedNote ? (
                            <div className="mt-1 text-xs text-slate-600">
                              <span className="font-semibold text-slate-700">Revoked note:</span> {String(g.revokedNote)}
                            </div>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <StatusPill status={g.status} />
                          {isActive ? (
                            <div className="w-full sm:w-28">
                              <Button
                                type="button"
                                variant="secondary"
                                loading={accessRevokingId === docId}
                                disabled={accessRevokingId !== "" && accessRevokingId !== docId}
                                onClick={() => onRevokeAccess(docId)}
                              >
                                Revoke
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>

            <p className="text-xs leading-relaxed text-slate-500">
              <span className="font-semibold text-slate-600">How it works:</span> HealthBook stores one grant per
              doctor–patient pair. Granting sets the row to <span className="font-mono">active</span> so the doctor can
              call protected APIs (for example viewing your full history). Revoking marks the grant{" "}
              <span className="font-mono">revoked</span> and clears the active permission; the doctor must be granted
              again to regain access. Audit logs record grant and revoke actions on the server.
            </p>
          </div>
        ) : null}

        {tab === "share" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Generate share token</h2>
              <p className="mt-1 text-sm text-slate-500">
                Create a one-time secret for a <span className="font-medium text-slate-700">specific doctor</span>. Only
                that doctor can redeem it while it is valid. Copy the token and send it through a channel you trust
                (email, message). The server never shows this token again.
              </p>

              <form onSubmit={submitGenerateShareToken} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextInput
                    label="Doctor user ID"
                    name="shareDoctorId"
                    value={shareDoctorId}
                    onChange={(e) => {
                      setShareDoctorId(e.target.value);
                      setShareError("");
                    }}
                    placeholder="Doctor's MongoDB ObjectId"
                    disabled={shareGenerating}
                    autoComplete="off"
                  />
                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Valid for (minutes)</span>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={shareTtl}
                      onChange={(e) => setShareTtl(e.target.value)}
                      disabled={shareGenerating}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                    />
                    <span className="mt-1 block text-xs text-slate-500">Between 5 and 1440 (default 60).</span>
                  </label>
                </div>

                {shareError ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {shareError}
                  </div>
                ) : null}

                <div className="flex justify-end sm:max-w-xs sm:justify-start">
                  <Button type="submit" loading={shareGenerating}>
                    Generate token
                  </Button>
                </div>
              </form>
            </div>

            {shareToken ? (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-6 shadow-sm">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Your token (copy now)</h3>
                    {shareExpiresAt ? (
                      <p className="mt-1 text-xs text-slate-600">
                        Expires: <span className="font-medium">{formatDateTime(shareExpiresAt)}</span>
                      </p>
                    ) : null}
                  </div>
                  <div className="w-full shrink-0 sm:w-auto">
                    <button
                      type="button"
                      onClick={copyShareToken}
                      className="w-full rounded-xl border border-indigo-300 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-800 shadow-sm hover:bg-indigo-50 sm:w-auto"
                    >
                      {shareCopied ? "Copied" : "Copy to clipboard"}
                    </button>
                  </div>
                </div>
                <div className="mt-4 break-all rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono text-sm leading-relaxed text-slate-900">
                  {shareToken}
                </div>
                <p className="mt-3 text-xs text-amber-800">
                  Store this token safely. If you leave this page, you may need to generate a new one.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 text-center text-sm text-slate-600">
                Generated token will appear here.
              </div>
            )}

            <p className="text-xs leading-relaxed text-slate-500">
              <span className="font-semibold text-slate-600">How sharing works:</span> The patient requests a token tied to
              one doctor account and a time limit. The API stores only a hash; the plain token is returned once. The
              doctor pastes it in their dashboard; the server verifies it matches, has not been used, has not expired,
              and that the logged-in doctor matches the token. Redeeming creates an <span className="font-mono">active</span>{" "}
              access grant for that patient—same as approving access manually—then the token cannot be reused.
            </p>
          </div>
        ) : null}

        {tab === "notifications" ? (
          <div className="space-y-3">
            <div className="text-sm text-slate-600">
              Unread: <span className="font-semibold text-slate-900">{notificationsUnreadCount}</span>
              <span className="mx-2 text-slate-300">•</span>
              Total: <span className="font-semibold text-slate-900">{notificationsTotalCount}</span>
            </div>
            {loading.notifications ? <Loader label="Loading notifications..." /> : null}
            {error.notifications ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error.notifications}
              </div>
            ) : null}
            {!loading.notifications && !error.notifications && notifications.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
                No notifications yet.
              </div>
            ) : null}
            {notifications.map((n) => (
              <NotificationRow key={n.id} n={n} onRead={onMarkRead} />
            ))}

            {!loading.notifications && !error.notifications && notificationsTotalPages > 1 ? (
              <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
                <div className="text-slate-600">
                  Page <span className="font-semibold text-slate-900">{notificationsPage}</span> of{" "}
                  <span className="font-semibold text-slate-900">{notificationsTotalPages}</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    disabled={notificationsPage <= 1}
                    onClick={() => setNotificationsPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={notificationsPage >= notificationsTotalPages}
                    onClick={() => setNotificationsPage((p) => Math.min(notificationsTotalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {profileEditOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-edit-title"
          onClick={(ev) => {
            if (ev.target === ev.currentTarget) closeProfileEdit();
          }}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="profile-edit-title" className="text-lg font-semibold text-slate-900">
              Edit profile
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Required: gender, phone, city, and either date of birth or age. Lists (allergies, conditions, medications)
              can be comma-separated.
            </p>

            <form onSubmit={submitProfileEdit} className="mt-5 space-y-6">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Basic info</h3>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block text-left sm:col-span-2">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Date of birth</span>
                    <input
                      name="dateOfBirth"
                      type="date"
                      value={profileForm.dateOfBirth}
                      onChange={(e) => {
                        const v = e.target.value;
                        setProfileForm((f) => ({
                          ...f,
                          dateOfBirth: v,
                          ...(v.trim() ? { age: "" } : {}),
                        }));
                      }}
                      disabled={profileSaving}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                    />
                    <span className="mt-1 block text-xs text-slate-500">
                      If you enter a date of birth, age is calculated for you — you don&apos;t type age separately.
                    </span>
                    {profileForm.dateOfBirth.trim() ? (
                      <span className="mt-1 block text-xs font-medium text-indigo-700">
                        Age from DOB:{" "}
                        {(() => {
                          const y = computeAgeYearsFromDobInput(profileForm.dateOfBirth);
                          return y != null ? `${y} years` : "—";
                        })()}
                      </span>
                    ) : null}
                  </label>
                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Age (years)</span>
                    <input
                      name="age"
                      type="number"
                      min={0}
                      max={130}
                      value={profileForm.age}
                      onChange={(e) => {
                        const v = e.target.value;
                        setProfileForm((f) => ({
                          ...f,
                          age: v,
                          ...(String(v).trim() ? { dateOfBirth: "" } : {}),
                        }));
                      }}
                      placeholder="Only if no DOB above"
                      disabled={profileSaving || Boolean(profileForm.dateOfBirth?.trim())}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                    />
                  </label>
                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Gender *</span>
                    <select
                      name="gender"
                      value={profileForm.gender}
                      onChange={(e) => setProfileForm((f) => ({ ...f, gender: e.target.value }))}
                      disabled={profileSaving}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                    >
                      {GENDER_OPTIONS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TextInput
                    label="Phone * (India)"
                    name="phone"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="9876543210 or +91 9876543210"
                    disabled={profileSaving}
                    autoComplete="tel"
                  />
                  <TextInput
                    label="City *"
                    name="city"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="City"
                    disabled={profileSaving}
                  />
                  <TextInput
                    label="State / region"
                    name="state"
                    value={profileForm.state}
                    onChange={(e) => setProfileForm((f) => ({ ...f, state: e.target.value }))}
                    disabled={profileSaving}
                  />
                  <div className="sm:col-span-2">
                    <label className="block text-left">
                      <span className="mb-1 block text-sm font-medium text-slate-700">Street address</span>
                      <textarea
                        name="address"
                        rows={2}
                        value={profileForm.address}
                        onChange={(e) => setProfileForm((f) => ({ ...f, address: e.target.value }))}
                        disabled={profileSaving}
                        placeholder="Optional"
                        className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Medical info</h3>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Blood group</span>
                    <select
                      name="bloodGroup"
                      value={profileForm.bloodGroup}
                      onChange={(e) => setProfileForm((f) => ({ ...f, bloodGroup: e.target.value }))}
                      disabled={profileSaving}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                    >
                      {BLOOD_GROUP_OPTIONS.map((o) => (
                        <option key={o.value || "empty"} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-xs text-slate-500 sm:col-span-2">
                    Optional. Typical range: {PATIENT_HEIGHT_CM_SOFT.min}–{PATIENT_HEIGHT_CM_SOFT.max} cm,{" "}
                    {PATIENT_WEIGHT_KG_SOFT.min}–{PATIENT_WEIGHT_KG_SOFT.max} kg.
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:col-span-2">
                    <TextInput
                      label="Height (cm)"
                      name="height"
                      type="number"
                      min={PATIENT_HEIGHT_CM_SOFT.min}
                      max={PATIENT_HEIGHT_CM_SOFT.max}
                      step={1}
                      value={profileForm.height}
                      onChange={(e) => setProfileForm((f) => ({ ...f, height: e.target.value }))}
                      placeholder={`${PATIENT_HEIGHT_CM_SOFT.min}–${PATIENT_HEIGHT_CM_SOFT.max}`}
                      disabled={profileSaving}
                    />
                    <TextInput
                      label="Weight (kg)"
                      name="weight"
                      type="number"
                      min={PATIENT_WEIGHT_KG_SOFT.min}
                      max={PATIENT_WEIGHT_KG_SOFT.max}
                      step={0.1}
                      value={profileForm.weight}
                      onChange={(e) => setProfileForm((f) => ({ ...f, weight: e.target.value }))}
                      placeholder={`${PATIENT_WEIGHT_KG_SOFT.min}–${PATIENT_WEIGHT_KG_SOFT.max}`}
                      disabled={profileSaving}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-left">
                      <span className="mb-1 block text-sm font-medium text-slate-700">Allergies</span>
                      <textarea
                        name="allergies"
                        rows={2}
                        value={profileForm.allergies}
                        onChange={(e) => setProfileForm((f) => ({ ...f, allergies: e.target.value }))}
                        disabled={profileSaving}
                        placeholder="Comma-separated, e.g. Penicillin, Peanuts"
                        className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-left">
                      <span className="mb-1 block text-sm font-medium text-slate-700">Chronic conditions</span>
                      <textarea
                        name="chronicDiseases"
                        rows={2}
                        value={profileForm.chronicDiseases}
                        onChange={(e) => setProfileForm((f) => ({ ...f, chronicDiseases: e.target.value }))}
                        disabled={profileSaving}
                        placeholder="Comma-separated"
                        className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-left">
                      <span className="mb-1 block text-sm font-medium text-slate-700">Current medications</span>
                      <textarea
                        name="currentMedications"
                        rows={2}
                        value={profileForm.currentMedications}
                        onChange={(e) => setProfileForm((f) => ({ ...f, currentMedications: e.target.value }))}
                        disabled={profileSaving}
                        placeholder="Comma-separated"
                        className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Emergency contact</h3>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextInput
                    label="Contact name"
                    name="emergencyContactName"
                    value={profileForm.emergencyContactName}
                    onChange={(e) => setProfileForm((f) => ({ ...f, emergencyContactName: e.target.value }))}
                    disabled={profileSaving}
                  />
                  <TextInput
                    label="Contact phone (India, optional)"
                    name="emergencyContactPhone"
                    value={profileForm.emergencyContactPhone}
                    onChange={(e) => setProfileForm((f) => ({ ...f, emergencyContactPhone: e.target.value }))}
                    placeholder="+91 or 10-digit mobile"
                    disabled={profileSaving}
                    autoComplete="tel"
                  />
                </div>
              </div>

              {profileSaveError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {profileSaveError}
                </div>
              ) : null}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <div className="w-full sm:w-36">
                  <Button type="button" variant="secondary" disabled={profileSaving} onClick={closeProfileEdit}>
                    Cancel
                  </Button>
                </div>
                <div className="w-full sm:w-36">
                  <Button type="submit" loading={profileSaving}>
                    Save
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

