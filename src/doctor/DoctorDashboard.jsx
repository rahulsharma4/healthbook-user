import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/useAuth.js";
import { AppShell } from "../components/AppShell.jsx";
import { Tabs } from "../components/Tabs.jsx";
import { Loader } from "../components/Loader.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { Button } from "../components/Button.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import {
  createMedicalRecord,
  createMedicalRecordVersion,
  fetchDoctorAppointments,
  fetchDoctorConnection,
  fetchDoctorAvailability,
  fetchDoctorPatientFullHistory,
  fetchDoctorPatientRecords,
  fetchDoctorProfile,
  fetchDoctorStats,
  fetchRecordVersions,
  fetchDoctorPatientCityFacets,
  uploadDoctorSignature,
  uploadDoctorProfileImage,
  searchPatientsForDoctor,
  redeemShareToken,
  upsertMyAvailability,
  updateAppointmentStatus,
  updateDoctorProfile,
} from "../services/doctorApi.js";
import { UploadReportsSection } from "../components/UploadReportsSection.jsx";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";
import { DateTime } from "luxon";
import { disableMfa, enableMfa } from "../services/authApi.js";
import { fetchNotifications, markNotificationRead } from "../services/patientApi.js";
import { Link } from "react-router-dom";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

function formatDateTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return String(iso || "-");
  }
}

function SectionCard({ title, subtitle, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4">
        <div className="text-sm font-semibold text-slate-900">{title}</div>
        {subtitle ? <div className="mt-1 text-xs text-slate-500">{subtitle}</div> : null}
      </div>
      {children}
    </div>
  );
}

function StatTile({ label, value, tone = "neutral" }) {
  const styles =
    tone === "indigo"
      ? "border-indigo-200 bg-indigo-50/70"
      : tone === "emerald"
        ? "border-emerald-200 bg-emerald-50/70"
        : tone === "amber"
          ? "border-amber-200 bg-amber-50/70"
          : "border-slate-200 bg-white";

  return (
    <div className={["rounded-2xl border p-4 shadow-sm", styles].join(" ")}>
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</div>
      <div className="mt-2 text-2xl font-bold text-slate-900">{value ?? "-"}</div>
    </div>
  );
}

function MedicineEditor({ items, onChange }) {
  const add = () => onChange([...items, { name: "", dosage: "", frequency: "", duration: "" }]);
  const remove = (idx) => onChange(items.filter((_, i) => i !== idx));
  const update = (idx, key, value) =>
    onChange(items.map((m, i) => (i === idx ? { ...m, [key]: value } : m)));

  return (
    <div className="space-y-3">
      {items.map((m, idx) => (
        <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <TextInput
              label="Medicine"
              name={`m-${idx}-name`}
              value={m.name}
              onChange={(e) => update(idx, "name", e.target.value)}
              placeholder="e.g. Paracetamol"
            />
            <TextInput
              label="Dosage"
              name={`m-${idx}-dosage`}
              value={m.dosage}
              onChange={(e) => update(idx, "dosage", e.target.value)}
              placeholder="e.g. 500mg"
            />
            <TextInput
              label="Frequency"
              name={`m-${idx}-freq`}
              value={m.frequency}
              onChange={(e) => update(idx, "frequency", e.target.value)}
              placeholder="e.g. 2x/day"
            />
            <TextInput
              label="Duration"
              name={`m-${idx}-dur`}
              value={m.duration}
              onChange={(e) => update(idx, "duration", e.target.value)}
              placeholder="e.g. 5 days"
            />
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              className="text-xs font-semibold text-rose-600 hover:text-rose-700"
              onClick={() => remove(idx)}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <div>
        <button
          type="button"
          onClick={add}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
        >
          + Add medicine
        </button>
      </div>
    </div>
  );
}

function RecordRow({ r, historyMode = "mine", currentDoctorId, onOpenVersions, onEdit }) {
  const meds = Array.isArray(r.medicines) ? r.medicines : [];
  const preview = meds.slice(0, 2).map((m) => m.name).filter(Boolean).join(", ");
  const isMine = currentDoctorId != null && String(r.doctor) === String(currentDoctorId);
  const full = historyMode === "full";
  const shellClass = full
    ? isMine
      ? "border-emerald-200 bg-emerald-50/40"
      : "border-amber-200 bg-amber-50/30"
    : "border-slate-200 bg-white";

  return (
    <div className={["rounded-2xl border p-4 shadow-sm", shellClass].join(" ")}>
      {full ? (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span
            className={[
              "inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold",
              isMine ? "border-emerald-300 bg-emerald-100 text-emerald-900" : "border-amber-300 bg-amber-100 text-amber-900",
            ].join(" ")}
          >
            {isMine ? "Your record" : "Another provider"}
          </span>
          <span className="text-xs text-slate-600">
            Clinician:{" "}
            <span className="font-medium text-slate-800">{r.doctorName || String(r.doctor || "—")}</span>
          </span>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs text-slate-500">{formatDateTime(r.createdAt)}</div>
        <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
          v{r.version ?? 1}
        </span>
      </div>
      <div className="mt-1 text-sm font-semibold text-slate-900">{r.diagnosis || "-"}</div>
      <div className="mt-1 text-sm text-slate-700">Medicines: {preview || "-"}</div>
      {r.prescriptionUrl ? (
        <div className="mt-3">
          <a
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            href={`${API_BASE_URL}/records/${r.id}/prescription`}
            target="_blank"
            rel="noreferrer"
          >
            View prescription
          </a>
        </div>
      ) : null}

      <div className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenVersions?.(r)}
            className="text-xs font-semibold text-slate-700 hover:text-slate-900"
          >
            View version history
          </button>
          {isMine ? (
            <button
              type="button"
              onClick={() => onEdit?.(r)}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Edit record
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function AppointmentRow({ a, onStatus, busy }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="text-sm font-semibold text-slate-900">{formatDateTime(a.slotStart)}</div>
          <div className="mt-1 text-sm text-slate-700">
            Patient: <span className="font-medium">{a.patientName || String(a.patient || "-")}</span>
          </div>
          <div className="mt-2">
            <StatusPill status={a.status} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 sm:justify-end">
          <button
            type="button"
            disabled={busy || ["cancelled", "completed"].includes(a.status)}
            onClick={() => onStatus(a, "confirmed")}
            className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            Confirm
          </button>
          <button
            type="button"
            disabled={busy || ["cancelled", "completed"].includes(a.status)}
            onClick={() => onStatus(a, "rejected")}
            className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            Reject
          </button>
          <button
            type="button"
            disabled={busy || a.status !== "confirmed"}
            onClick={() => onStatus(a, "completed")}
            className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            Complete
          </button>
        </div>
      </div>
      {a.cancelReason ? <div className="mt-2 text-xs text-slate-500">Reason: {a.cancelReason}</div> : null}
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

export default function DoctorDashboard() {
  const { user, updateUser } = useAuth();
  const [tab, setTab] = useState("profile");

  // Notifications (declare before `tabs` so label can use it safely)
  const [notifications, setNotifications] = useState([]);
  const [notifState, setNotifState] = useState({ loading: true, error: "" });
  const [notificationsPage, setNotificationsPage] = useState(1);
  const [notificationsTotalPages, setNotificationsTotalPages] = useState(1);
  const [notificationsTotalCount, setNotificationsTotalCount] = useState(0);
  const [notificationsUnreadCount, setNotificationsUnreadCount] = useState(0);

  const tabs = useMemo(
    () => [
      { key: "profile", label: "Profile" },
      { key: "create", label: "Create Record" },
      { key: "availability", label: "Manage Availability" },
      { key: "uploads", label: "Upload reports" },
      { key: "patients", label: "Patients" },
      { key: "appointments", label: "Appointments" },
      {
        key: "notifications",
        label: notificationsUnreadCount > 0 ? `Notifications (${notificationsUnreadCount})` : "Notifications",
      },
      { key: "redeem", label: "Redeem token" },
    ],
    [notificationsUnreadCount],
  );

  // Profile
  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({
    specialization: "",
    experienceYears: 0,
    qualification: "",
    hospitalName: "",
    city: "",
    consultationFee: "",
    about: "",
    languages: "",
    clinicName: "",
    clinicAddress: "",
    clinicPhone: "",
  });
  const [profileState, setProfileState] = useState({ loading: true, saving: false, error: "", ok: "" });
  const [profileImageState, setProfileImageState] = useState({ uploading: false, error: "", ok: "" });
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [devUploadHint, setDevUploadHint] = useState("");
  const [signatureState, setSignatureState] = useState({ uploading: false, error: "", ok: "" });
  const [signatureFile, setSignatureFile] = useState(null);

  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaState, setMfaState] = useState({ saving: false, error: "", ok: "" });

  // Availability
  const [availabilityState, setAvailabilityState] = useState({ loading: true, saving: false, error: "", ok: "" });
  const [availabilityForm, setAvailabilityForm] = useState(() => ({
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    availableDays: [],
    slots: [{ startTime: "09:00", endTime: "12:00" }],
  }));

  // Create record form
  const [recordForm, setRecordForm] = useState({
    patientId: "",
    symptoms: "",
    diagnosis: "",
    tests: "",
    notes: "",
  });
  const [medicines, setMedicines] = useState([{ name: "", dosage: "", frequency: "", duration: "" }]);
  const [files, setFiles] = useState([]);
  const [recordState, setRecordState] = useState({ submitting: false, error: "", ok: "", created: null });

  // Patient records
  const [patientQuery, setPatientQuery] = useState("");
  const [patientSearch, setPatientSearch] = useState("");
  const [patientCityFilter, setPatientCityFilter] = useState("");
  const [patientCityOptions, setPatientCityOptions] = useState([]);
  const [patientSearchState, setPatientSearchState] = useState({ loading: false, error: "", items: [] });
  const [patientRecords, setPatientRecords] = useState([]);
  const [patientsState, setPatientsState] = useState({ loading: false, error: "" });
  const [patientRecordsPage, setPatientRecordsPage] = useState(1);
  const [patientRecordsTotal, setPatientRecordsTotal] = useState(0);
  /** "mine" = only records authored by this doctor; "full" = all patient records if grant active */
  const [patientHistoryMode, setPatientHistoryMode] = useState("mine");

  // Version history
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState("");
  const [versionsFor, setVersionsFor] = useState(null);
  const [versionsRootId, setVersionsRootId] = useState("");
  const [versionsList, setVersionsList] = useState([]);

  // Edit record (versioning)
  const [editOpen, setEditOpen] = useState(false);
  const [editFor, setEditFor] = useState(null);
  const [editForm, setEditForm] = useState({ symptoms: "", diagnosis: "", tests: "", notes: "" });
  const [editMedicines, setEditMedicines] = useState([{ name: "", dosage: "", frequency: "", duration: "" }]);
  const [editState, setEditState] = useState({ saving: false, error: "", ok: "" });

  // Appointments
  const [appointments, setAppointments] = useState([]);
  const [apptState, setApptState] = useState({ loading: true, error: "", busyId: "" });
  const [appointmentsPage, setAppointmentsPage] = useState(1);
  const [appointmentsTotal, setAppointmentsTotal] = useState(0);

  const [redeemTokenInput, setRedeemTokenInput] = useState("");
  const [redeemState, setRedeemState] = useState({ submitting: false, error: "", ok: "", patientId: "" });

  const [connection, setConnection] = useState(null);
  const [connectionError, setConnectionError] = useState("");
  const [connectionLoading, setConnectionLoading] = useState(true);

  // Stats
  const [stats, setStats] = useState(null);
  const [statsState, setStatsState] = useState({ loading: true, error: "" });

  useEffect(() => {
    let alive = true;

    const load = async () => {
      // Stats overview
      try {
        const s = await fetchDoctorStats();
        if (!alive) return;
        setStats(s);
      } catch (e) {
        if (!alive) return;
        setStats(null);
        setStatsState({ loading: false, error: parseApiError(e, "Failed to load stats") });
      } finally {
        if (alive) setStatsState((x) => ({ ...x, loading: false }));
      }

      try {
        const p = await fetchDoctorProfile();
        if (!alive) return;
        setProfile(p);
        setProfileForm({
          specialization: p.specialization || "",
          experienceYears: p.experienceYears ?? 0,
          qualification: p.qualification || "",
          hospitalName: p.hospitalName || "",
          city: p.city || "",
          consultationFee: p.consultationFee != null && p.consultationFee !== "" ? String(p.consultationFee) : "",
          about: p.about || "",
          languages: Array.isArray(p.languages) ? p.languages.join(", ") : "",
          clinicName: p.clinic?.name || "",
          clinicAddress: p.clinic?.address || "",
          clinicPhone: p.clinic?.phone || "",
        });
      } catch (e) {
        if (!alive) return;
        setProfileState((s) => ({ ...s, error: parseApiError(e, "Failed to load profile") }));
      } finally {
        if (alive) setProfileState((s) => ({ ...s, loading: false }));
      }

      // Availability
      try {
        const a = await fetchDoctorAvailability(user.id);
        if (!alive) return;
        setAvailabilityForm({
          timezone: a?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          availableDays: Array.isArray(a?.availableDays) ? a.availableDays : [],
          slots: Array.isArray(a?.slots) && a.slots.length ? a.slots : [{ startTime: "09:00", endTime: "12:00" }],
        });
      } catch (e) {
        if (!alive) return;
        setAvailabilityState((s) => ({ ...s, error: parseApiError(e, "Failed to load availability") }));
      } finally {
        if (alive) setAvailabilityState((s) => ({ ...s, loading: false }));
      }

      try {
        const a = await fetchDoctorAppointments({ page: appointmentsPage, limit: 10 });
        if (!alive) return;
        setAppointments(a.items ?? []);
        setAppointmentsTotal(a.total ?? 0);
      } catch (e) {
        if (!alive) return;
        setApptState((s) => ({ ...s, error: parseApiError(e, "Failed to load appointments") }));
      } finally {
        if (alive) setApptState((s) => ({ ...s, loading: false }));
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
        setNotifState({ loading: false, error: parseApiError(e, "Failed to load notifications") });
      } finally {
        if (alive) setNotifState((s) => ({ ...s, loading: false }));
      }
    };

    load();
    return () => {
      alive = false;
    };
  }, [user?.id, appointmentsPage, notificationsPage]);

  useEffect(() => {
    let alive = true;
    setConnectionLoading(true);
    setConnectionError("");
    (async () => {
      try {
        const c = await fetchDoctorConnection();
        if (!alive) return;
        setConnection(c);
      } catch (e) {
        if (!alive) return;
        setConnectionError(parseApiError(e));
        setConnection(null);
      } finally {
        if (alive) setConnectionLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (tab !== "patients") return;
    let alive = true;
    (async () => {
      try {
        const cities = await fetchDoctorPatientCityFacets();
        if (!alive) return;
        setPatientCityOptions(Array.isArray(cities) ? cities : []);
      } catch {
        if (!alive) return;
        setPatientCityOptions([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [tab]);

  // Debounced patient search by name/phone + optional city (server-side; linked patients only)
  useEffect(() => {
    const q = patientSearch.trim();
    const c = patientCityFilter.trim();
    if (!q && !c) {
      setPatientSearchState({ loading: false, error: "", items: [] });
      return;
    }
    let alive = true;
    setPatientSearchState((s) => ({ ...s, loading: true, error: "" }));
    const t = window.setTimeout(() => {
      (async () => {
        try {
          const items = await searchPatientsForDoctor({
            search: q || undefined,
            city: c || undefined,
            limit: 15,
          });
          if (!alive) return;
          setPatientSearchState({ loading: false, error: "", items });
        } catch (e) {
          if (!alive) return;
          setPatientSearchState({ loading: false, error: parseApiError(e, "Search failed"), items: [] });
        }
      })();
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [patientSearch, patientCityFilter]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileState({ loading: false, saving: true, error: "", ok: "" });
    try {
      const feeRaw = String(profileForm.consultationFee ?? "").trim();
      const feeNum = feeRaw === "" ? 0 : Number(feeRaw);
      const langs = String(profileForm.languages || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      const updated = await updateDoctorProfile({
        specialization: profileForm.specialization,
        experienceYears: Number(profileForm.experienceYears),
        qualification: profileForm.qualification.trim(),
        hospitalName: profileForm.hospitalName.trim(),
        city: profileForm.city.trim(),
        consultationFee: Number.isFinite(feeNum) && feeNum >= 0 ? feeNum : 0,
        about: profileForm.about.trim(),
        languages: langs,
        clinic: {
          name: profileForm.clinicName,
          address: profileForm.clinicAddress,
          phone: profileForm.clinicPhone,
        },
      });
      setProfile(updated);
      setProfileState({ loading: false, saving: false, error: "", ok: "Profile updated" });
    } catch (e2) {
      setProfileState({ loading: false, saving: false, error: parseApiError(e2, "Update failed"), ok: "" });
    }
  };

  const uploadProfilePhoto = async (e) => {
    e.preventDefault();
    if (!profileImageFile) {
      setProfileImageState({ uploading: false, error: "Choose a profile photo first.", ok: "" });
      return;
    }
    setProfileImageState({ uploading: true, error: "", ok: "" });
    try {
      const { profileImageUrl, devUploadHint: hint } = await uploadDoctorProfileImage(profileImageFile);
      setProfile((p) => (p ? { ...p, profileImageUrl } : p));
      setProfileImageFile(null);
      setDevUploadHint(hint || "");
      setProfileImageState({ uploading: false, error: "", ok: "Profile photo uploaded" });
    } catch (err) {
      setProfileImageState({ uploading: false, error: parseApiError(err, "Photo upload failed"), ok: "" });
    }
  };

  const uploadSignature = async (e) => {
    e.preventDefault();
    if (!signatureFile) {
      setSignatureState({ uploading: false, error: "Choose a signature image first.", ok: "" });
      return;
    }
    setSignatureState({ uploading: true, error: "", ok: "" });
    try {
      const { signatureUrl: url, devUploadHint: hint } = await uploadDoctorSignature(signatureFile);
      setProfile((p) => (p ? { ...p, signatureUrl: url } : p));
      setSignatureFile(null);
      setDevUploadHint(hint || "");
      setSignatureState({ uploading: false, error: "", ok: "Signature uploaded" });
    } catch (err) {
      setSignatureState({ uploading: false, error: parseApiError(err, "Signature upload failed"), ok: "" });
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

  const toggleAvailDay = (day) => {
    setAvailabilityForm((s) => {
      const set = new Set(Array.isArray(s.availableDays) ? s.availableDays : []);
      if (set.has(day)) set.delete(day);
      else set.add(day);
      return { ...s, availableDays: Array.from(set) };
    });
  };

  const updateAvailSlot = (idx, key, value) => {
    setAvailabilityForm((s) => ({
      ...s,
      slots: (s.slots || []).map((row, i) => (i === idx ? { ...row, [key]: value } : row)),
    }));
  };

  const addAvailSlot = () => setAvailabilityForm((s) => ({ ...s, slots: [...(s.slots || []), { startTime: "13:00", endTime: "17:00" }] }));
  const removeAvailSlot = (idx) => setAvailabilityForm((s) => ({ ...s, slots: (s.slots || []).filter((_, i) => i !== idx) }));

  const saveAvailability = async (e) => {
    e.preventDefault();
    setAvailabilityState({ loading: false, saving: true, error: "", ok: "" });
    try {
      const saved = await upsertMyAvailability({
        timezone: availabilityForm.timezone,
        availableDays: availabilityForm.availableDays,
        slots: availabilityForm.slots,
      });
      setAvailabilityForm({
        timezone: saved.timezone,
        availableDays: saved.availableDays,
        slots: saved.slots,
      });
      setAvailabilityState({ loading: false, saving: false, error: "", ok: "Availability saved" });
    } catch (e2) {
      setAvailabilityState({ loading: false, saving: false, error: parseApiError(e2, "Failed to save availability"), ok: "" });
    }
  };

  const submitRecord = async (e) => {
    e.preventDefault();
    setRecordState({ submitting: true, error: "", ok: "", created: null });
    try {
      const fd = new FormData();
      fd.append("patientId", recordForm.patientId);
      fd.append("symptoms", recordForm.symptoms);
      fd.append("diagnosis", recordForm.diagnosis);
      fd.append("tests", recordForm.tests);
      fd.append("notes", recordForm.notes);
      fd.append("medicines", JSON.stringify(medicines.filter((m) => m.name.trim())));
      files.forEach((f) => fd.append("files", f));

      const created = await createMedicalRecord(fd);
      setRecordState({
        submitting: false,
        error: "",
        ok: "Record created successfully. Prescription generated.",
        created,
      });
      setRecordForm({ patientId: "", symptoms: "", diagnosis: "", tests: "", notes: "" });
      setMedicines([{ name: "", dosage: "", frequency: "", duration: "" }]);
      setFiles([]);
    } catch (e2) {
      setRecordState({ submitting: false, error: parseApiError(e2, "Create record failed"), ok: "", created: null });
    }
  };

  const runPatientSearch = async (mode) => {
    const patientId = patientQuery.trim();
    if (!patientId) return;
    setPatientsState({ loading: true, error: "" });
    try {
      const res =
        mode === "full"
          ? await fetchDoctorPatientFullHistory(patientId, { page: patientRecordsPage, limit: 10 })
          : await fetchDoctorPatientRecords(patientId, { page: patientRecordsPage, limit: 10 });
      setPatientRecords(res.records ?? []);
      setPatientRecordsTotal(res.total ?? 0);
    } catch (e) {
      setPatientsState({ loading: false, error: parseApiError(e) });
      setPatientRecords([]);
      setPatientRecordsTotal(0);
      return;
    }
    setPatientsState({ loading: false, error: "" });
  };

  const searchPatientRecords = () => runPatientSearch(patientHistoryMode);

  const switchPatientHistoryMode = (mode) => {
    setPatientHistoryMode(mode);
    setPatientRecordsPage(1);
    const patientId = patientQuery.trim();
    if (patientId) runPatientSearch(mode);
  };

  useEffect(() => {
    if (patientQuery.trim()) runPatientSearch(patientHistoryMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientRecordsPage]);

  const onUpdateAppointmentStatus = async (appt, status) => {
    setApptState((s) => ({ ...s, busyId: appt.id }));
    try {
      const updated = await updateAppointmentStatus(appt.id, status, `Updated by doctor: ${status}`);
      setAppointments((items) => items.map((x) => (x.id === updated.id ? updated : x)));
    } catch (e) {
      setApptState((s) => ({ ...s, error: parseApiError(e, "Update failed") }));
    } finally {
      setApptState((s) => ({ ...s, busyId: "" }));
    }
  };

  const onMarkRead = async (n) => {
    try {
      const updated = await markNotificationRead(n.id);
      setNotifications((items) => items.map((x) => (x.id === updated.id ? updated : x)));
      setNotificationsUnreadCount((c) => Math.max(0, c - (n.isRead ? 0 : 1)));
    } catch (e) {
      setNotifState((s) => ({ ...s, error: parseApiError(e, "Failed to mark read") }));
    }
  };

  const patientRecordsTotalPages = Math.max(1, Math.ceil((patientRecordsTotal || 0) / 10));
  const appointmentsTotalPages = Math.max(1, Math.ceil((appointmentsTotal || 0) / 10));

  const openVersions = async (record) => {
    setVersionsFor(record);
    setVersionsOpen(true);
    setVersionsLoading(true);
    setVersionsError("");
    setVersionsRootId("");
    setVersionsList([]);
    try {
      const res = await fetchRecordVersions(record.id);
      setVersionsRootId(String(res?.rootId ?? ""));
      setVersionsList(res?.versions ?? []);
    } catch (e) {
      setVersionsError(parseApiError(e, "Failed to load versions"));
    } finally {
      setVersionsLoading(false);
    }
  };

  const closeVersions = () => {
    setVersionsOpen(false);
    setVersionsFor(null);
    setVersionsRootId("");
    setVersionsList([]);
    setVersionsError("");
  };

  const openEditRecord = (record) => {
    setEditFor(record);
    setEditForm({
      symptoms: record?.symptoms ?? "",
      diagnosis: record?.diagnosis ?? "",
      tests: record?.tests ?? "",
      notes: record?.notes ?? "",
    });
    const meds = Array.isArray(record?.medicines) && record.medicines.length > 0 ? record.medicines : [{ name: "", dosage: "", frequency: "", duration: "" }];
    setEditMedicines(meds.map((m) => ({ name: m?.name ?? "", dosage: m?.dosage ?? "", frequency: m?.frequency ?? "", duration: m?.duration ?? "" })));
    setEditState({ saving: false, error: "", ok: "" });
    setEditOpen(true);
  };

  const closeEditRecord = () => {
    setEditOpen(false);
    setEditFor(null);
    setEditState({ saving: false, error: "", ok: "" });
  };

  const submitEditRecord = async (e) => {
    e.preventDefault();
    if (!editFor?.id) return;
    setEditState({ saving: true, error: "", ok: "" });
    try {
      const updated = await createMedicalRecordVersion(editFor.id, {
        symptoms: String(editForm.symptoms ?? ""),
        diagnosis: String(editForm.diagnosis ?? ""),
        medicines: editMedicines,
        tests: String(editForm.tests ?? ""),
        notes: String(editForm.notes ?? ""),
      });

      setEditState({ saving: false, error: "", ok: "New version created" });

      // Refresh patient records list (so latest version appears)
      await runPatientSearch(patientHistoryMode);

      // If version history modal is open for this chain, refresh it and highlight newest
      if (versionsOpen && versionsFor) {
        const res = await fetchRecordVersions(updated.id);
        setVersionsRootId(String(res?.rootId ?? ""));
        setVersionsList(res?.versions ?? []);
        setVersionsFor(updated);
      }
    } catch (err) {
      setEditState({ saving: false, error: parseApiError(err, "Failed to create new version"), ok: "" });
    }
  };

  const submitRedeemToken = async (e) => {
    e.preventDefault();
    const raw = redeemTokenInput.trim();
    if (!raw) {
      setRedeemState((s) => ({ ...s, error: "Paste the token from your patient.", ok: "", patientId: "" }));
      return;
    }
    setRedeemState({ submitting: true, error: "", ok: "", patientId: "" });
    try {
      const grant = await redeemShareToken(raw);
      const pid = grant?.patient != null ? String(grant.patient) : "";
      setRedeemTokenInput("");
      setRedeemState({
        submitting: false,
        error: "",
        ok: "Token redeemed. An active access grant was created for this patient.",
        patientId: pid,
      });
    } catch (err) {
      setRedeemState({ submitting: false, error: parseApiError(err), ok: "", patientId: "" });
    }
  };

  return (
    <AppShell title="Doctor Dashboard">
      <div className="flex flex-col gap-4">
        <Tabs tabs={tabs} active={tab} onChange={setTab} />

        <SectionCard title="Stats Overview" subtitle="Quick snapshot for your doctor account (calculated server-side).">
          {statsState.loading ? <Loader label="Loading stats..." /> : null}
          {statsState.error ? (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {statsState.error}
            </div>
          ) : null}
          {!statsState.loading && !statsState.error && stats ? (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <StatTile label="Total Patients" value={stats.totalPatients} tone="indigo" />
              <StatTile label="Today Appts" value={stats.todayAppointments} tone="amber" />
              <StatTile label="Completed" value={stats.completedAppointments} tone="emerald" />
              <StatTile label="Pending" value={stats.pendingAppointments} tone="amber" />
              <StatTile label="Records Created" value={stats.totalRecordsCreated} tone="indigo" />
            </div>
          ) : null}

          {!statsState.loading && !statsState.error && stats?.recentPatients?.length ? (
            <div className="mt-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recent patients</div>
              <div className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {stats.recentPatients.map((p) => (
                  <div key={p.userId} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">{p.name || "-"}</div>
                      <div className="truncate text-xs text-slate-600">{p.email || "-"}</div>
                    </div>
                    <Link
                      to={`/doctor/patient/${encodeURIComponent(String(p.userId))}`}
                      className="text-sm font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      View →
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </SectionCard>

        {connectionLoading ? (
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 shadow-sm">
            Checking API connection…
          </div>
        ) : null}

        {!connectionLoading && connectionError ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 shadow-sm">
            Connection check failed: {connectionError}
          </div>
        ) : null}

        {!connectionLoading && !connectionError && connection?.success ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 py-2.5 shadow-sm">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Connection status</div>
              <p className="mt-0.5 text-sm text-emerald-900">{connection.message}</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
              OK
            </span>
          </div>
        ) : null}

        {tab === "profile" ? (
          <SectionCard
            title="Doctor Profile"
            subtitle={profile?.status ? `Status: ${profile.status}` : "Update your details for patients."}
          >
            {profileState.loading ? <Loader label="Loading profile..." /> : null}
            {profileState.error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {profileState.error}
              </div>
            ) : null}
            {profileState.ok ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {profileState.ok}
              </div>
            ) : null}

            {!profileState.loading ? (
              <form className="mt-4 space-y-4" onSubmit={saveProfile}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextInput
                    label="Specialization"
                    name="specialization"
                    value={profileForm.specialization}
                    onChange={(e) => setProfileForm((s) => ({ ...s, specialization: e.target.value }))}
                    placeholder="e.g. General Physician"
                    disabled={profileState.saving}
                  />
                  <TextInput
                    label="Experience (years)"
                    name="experienceYears"
                    type="number"
                    value={profileForm.experienceYears}
                    onChange={(e) => setProfileForm((s) => ({ ...s, experienceYears: e.target.value }))}
                    disabled={profileState.saving}
                  />
                  <TextInput
                    label="Qualifications"
                    name="qualification"
                    value={profileForm.qualification}
                    onChange={(e) => setProfileForm((s) => ({ ...s, qualification: e.target.value }))}
                    disabled={profileState.saving}
                  />
                  <TextInput
                    label="Hospital / practice name"
                    name="hospitalName"
                    value={profileForm.hospitalName}
                    onChange={(e) => setProfileForm((s) => ({ ...s, hospitalName: e.target.value }))}
                    disabled={profileState.saving}
                  />
                  <TextInput
                    label="City"
                    name="city"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm((s) => ({ ...s, city: e.target.value }))}
                    disabled={profileState.saving}
                  />
                  <TextInput
                    label="Consultation fee"
                    name="consultationFee"
                    type="number"
                    min={0}
                    value={profileForm.consultationFee}
                    onChange={(e) => setProfileForm((s) => ({ ...s, consultationFee: e.target.value }))}
                    disabled={profileState.saving}
                  />
                </div>
                <TextInput
                  label="Languages (comma-separated)"
                  name="languages"
                  value={profileForm.languages}
                  onChange={(e) => setProfileForm((s) => ({ ...s, languages: e.target.value }))}
                  disabled={profileState.saving}
                />
                <label className="block text-left">
                  <span className="mb-1 block text-sm font-medium text-slate-700">About</span>
                  <textarea
                    name="about"
                    value={profileForm.about}
                    onChange={(e) => setProfileForm((s) => ({ ...s, about: e.target.value }))}
                    rows={3}
                    disabled={profileState.saving}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                    placeholder="Visible to patients in the directory when approved"
                  />
                </label>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <TextInput
                    label="Clinic name"
                    name="clinicName"
                    value={profileForm.clinicName}
                    onChange={(e) => setProfileForm((s) => ({ ...s, clinicName: e.target.value }))}
                    disabled={profileState.saving}
                  />
                  <TextInput
                    label="Clinic phone"
                    name="clinicPhone"
                    value={profileForm.clinicPhone}
                    onChange={(e) => setProfileForm((s) => ({ ...s, clinicPhone: e.target.value }))}
                    disabled={profileState.saving}
                  />
                  <TextInput
                    label="Clinic address"
                    name="clinicAddress"
                    value={profileForm.clinicAddress}
                    onChange={(e) => setProfileForm((s) => ({ ...s, clinicAddress: e.target.value }))}
                    disabled={profileState.saving}
                  />
                </div>

                <div className="max-w-xs">
                  <Button type="submit" loading={profileState.saving}>
                    Update profile
                  </Button>
                </div>
              </form>
            ) : null}

            {!profileState.loading ? (
              <div className="mt-6 border-t border-slate-100 pt-5">
                <div className="text-sm font-semibold text-slate-900">Profile photo (patient directory)</div>
                <p className="mt-1 text-xs text-slate-500">Optional headshot shown to patients when your profile is approved.</p>
                {profile?.profileImageUrl ? (
                  <div className="mt-3">
                    <img
                      src={profile.profileImageUrl}
                      alt=""
                      className="h-24 w-24 rounded-full border border-slate-200 object-cover"
                      loading="lazy"
                    />
                  </div>
                ) : (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
                    No profile photo yet.
                  </div>
                )}
                {profileImageState.error ? (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {profileImageState.error}
                  </div>
                ) : null}
                {profileImageState.ok ? (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                    {profileImageState.ok}
                  </div>
                ) : null}
                {import.meta.env.DEV && devUploadHint ? (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span className="font-semibold">Dev hint:</span> {devUploadHint}
                  </div>
                ) : null}
                <form className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={uploadProfilePhoto}>
                  <label className="block flex-1 text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Photo image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => setProfileImageFile(e.target.files?.[0] || null)}
                      disabled={profileImageState.uploading}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <div className="sm:w-52">
                    <Button type="submit" loading={profileImageState.uploading}>
                      Upload photo
                    </Button>
                  </div>
                </form>
              </div>
            ) : null}

            {!profileState.loading ? (
              <div className="mt-6 border-t border-slate-100 pt-5">
                <div className="text-sm font-semibold text-slate-900">Signature (for prescription PDF)</div>
                <p className="mt-1 text-xs text-slate-500">Upload a clear PNG/JPG of your signature. It will appear on prescriptions.</p>

                {profile?.signatureUrl ? (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                    <div className="text-xs font-semibold text-slate-700">Current signature</div>
                    <img
                      src={profile.signatureUrl}
                      alt="Doctor signature"
                      className="mt-2 max-h-24 w-auto rounded-md border border-slate-200 bg-white p-2"
                      loading="lazy"
                    />
                  </div>
                ) : (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
                    No signature uploaded yet.
                  </div>
                )}

                {signatureState.error ? (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {signatureState.error}
                  </div>
                ) : null}
                {signatureState.ok ? (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                    {signatureState.ok}
                  </div>
                ) : null}
                {import.meta.env.DEV && devUploadHint ? (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span className="font-semibold">Dev hint:</span> {devUploadHint}
                  </div>
                ) : null}

                <form className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={uploadSignature}>
                  <label className="block flex-1 text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Signature image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => setSignatureFile(e.target.files?.[0] || null)}
                      disabled={signatureState.uploading}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <div className="sm:w-52">
                    <Button type="submit" loading={signatureState.uploading}>
                      Upload signature
                    </Button>
                  </div>
                </form>
              </div>
            ) : null}

            {!profileState.loading ? (
              <div className="mt-6 border-t border-slate-100 pt-5">
                <div className="text-sm font-semibold text-slate-900">Security (MFA)</div>
                <p className="mt-1 text-xs text-slate-500">
                  Turn on Email OTP-based multi-factor authentication for your account. You&apos;ll need your current password
                  to change this setting.
                </p>

                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700">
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
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                    {mfaState.ok}
                  </div>
                ) : null}

                <form className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={submitMfaToggle}>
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
                  <div className="sm:w-56">
                    <Button type="submit" loading={mfaState.saving} variant={user?.mfaEnabled ? "secondary" : "primary"}>
                      {user?.mfaEnabled ? "Disable MFA" : "Enable MFA"}
                    </Button>
                  </div>
                </form>
              </div>
            ) : null}
          </SectionCard>
        ) : null}

        {tab === "create" ? (
          <SectionCard title="Create Medical Record" subtitle="Creates record + uploads reports + generates prescription PDF.">
            <form className="space-y-4" onSubmit={submitRecord}>
              <TextInput
                label="Patient ID"
                name="patientId"
                value={recordForm.patientId}
                onChange={(e) => setRecordForm((s) => ({ ...s, patientId: e.target.value }))}
                placeholder="Paste patient userId"
                disabled={recordState.submitting}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextInput
                  label="Symptoms"
                  name="symptoms"
                  value={recordForm.symptoms}
                  onChange={(e) => setRecordForm((s) => ({ ...s, symptoms: e.target.value }))}
                  placeholder="Short symptoms"
                  disabled={recordState.submitting}
                />
                <TextInput
                  label="Diagnosis"
                  name="diagnosis"
                  value={recordForm.diagnosis}
                  onChange={(e) => setRecordForm((s) => ({ ...s, diagnosis: e.target.value }))}
                  placeholder="Diagnosis"
                  disabled={recordState.submitting}
                />
              </div>

              <MedicineEditor items={medicines} onChange={setMedicines} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextInput
                  label="Tests"
                  name="tests"
                  value={recordForm.tests}
                  onChange={(e) => setRecordForm((s) => ({ ...s, tests: e.target.value }))}
                  placeholder="Recommended tests"
                  disabled={recordState.submitting}
                />
                <TextInput
                  label="Notes"
                  name="notes"
                  value={recordForm.notes}
                  onChange={(e) => setRecordForm((s) => ({ ...s, notes: e.target.value }))}
                  placeholder="Doctor notes"
                  disabled={recordState.submitting}
                />
              </div>

              <label className="block text-left">
                <span className="mb-1 block text-sm font-medium text-slate-700">Upload reports (PDF/images)</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  disabled={recordState.submitting}
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                  className="block w-full text-sm text-slate-700 file:mr-4 file:rounded-xl file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-indigo-700"
                />
                <p className="mt-1 text-xs text-slate-500">Max 5 files, 10MB each.</p>
              </label>

              {recordState.error ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {recordState.error}
                </div>
              ) : null}
              {recordState.ok ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  {recordState.ok}
                </div>
              ) : null}

              <div className="max-w-xs">
                <Button type="submit" loading={recordState.submitting} disabled={!recordForm.patientId}>
                  Create record
                </Button>
              </div>

              {recordState.created?.id ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="font-semibold text-slate-900">Created Record: {recordState.created.id}</div>
                  {recordState.created.prescriptionUrl ? (
                    <a
                      className="mt-2 inline-block font-semibold text-indigo-600 hover:text-indigo-700"
                      href={`${API_BASE_URL}/records/${recordState.created.id}/prescription`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open prescription
                    </a>
                  ) : null}
                </div>
              ) : null}
            </form>
          </SectionCard>
        ) : null}

        {tab === "availability" ? (
          <SectionCard
            title="Manage Availability"
            subtitle="Patients can only book slots you enable here. Times are saved in your timezone and stored in UTC on the server."
          >
            {availabilityState.loading ? <Loader label="Loading availability..." /> : null}
            {availabilityState.error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {availabilityState.error}
              </div>
            ) : null}
            {availabilityState.ok ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {availabilityState.ok}
              </div>
            ) : null}

            {!availabilityState.loading ? (
              <form className="mt-4 space-y-5" onSubmit={saveAvailability}>
                <div className="max-w-md">
                  <TextInput
                    label="Timezone (IANA)"
                    name="timezone"
                    value={availabilityForm.timezone}
                    onChange={(e) => setAvailabilityForm((s) => ({ ...s, timezone: e.target.value }))}
                    placeholder="e.g. Asia/Kolkata"
                    disabled={availabilityState.saving}
                  />
                  <div className="mt-1 text-xs text-slate-500">
                    Current time in this zone:{" "}
                    <span className="font-semibold text-slate-900">
                      {DateTime.local().setZone(availabilityForm.timezone).isValid
                        ? DateTime.local().setZone(availabilityForm.timezone).toFormat("ccc, dd LLL yyyy HH:mm")
                        : "Invalid timezone"}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-sm font-semibold text-slate-900">Available days</div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => (
                      <label key={d} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                        <input
                          type="checkbox"
                          checked={(availabilityForm.availableDays || []).includes(d)}
                          onChange={() => toggleAvailDay(d)}
                          disabled={availabilityState.saving}
                        />
                        <span className="font-semibold text-slate-800">{d.toUpperCase()}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Daily slots</div>
                      <div className="text-xs text-slate-500">Use 24-hour format. These slots repeat on selected days.</div>
                    </div>
                    <button
                      type="button"
                      onClick={addAvailSlot}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                      disabled={availabilityState.saving}
                    >
                      + Add slot
                    </button>
                  </div>

                  <div className="mt-3 space-y-2">
                    {(availabilityForm.slots || []).map((s, idx) => (
                      <div key={`${idx}-${s.startTime}-${s.endTime}`} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-end">
                        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <div className="mb-1 text-xs font-semibold text-slate-700">Start</div>
                            <input
                              type="time"
                              value={s.startTime}
                              onChange={(e) => updateAvailSlot(idx, "startTime", e.target.value)}
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                              disabled={availabilityState.saving}
                            />
                          </div>
                          <div>
                            <div className="mb-1 text-xs font-semibold text-slate-700">End</div>
                            <input
                              type="time"
                              value={s.endTime}
                              onChange={(e) => updateAvailSlot(idx, "endTime", e.target.value)}
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                              disabled={availabilityState.saving}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeAvailSlot(idx)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                          disabled={availabilityState.saving || (availabilityForm.slots || []).length <= 1}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="max-w-xs">
                  <Button type="submit" loading={availabilityState.saving}>
                    Save availability
                  </Button>
                </div>
              </form>
            ) : null}
          </SectionCard>
        ) : null}

        {tab === "uploads" ? <UploadReportsSection roleTitle="Doctor account" /> : null}

        {tab === "patients" ? (
          <div className="space-y-4">
            <SectionCard
              title="Patient Search"
              subtitle="Search by name or phone. City options only include linked patients who have a city on file. Only patients with an appointment with you or an active access grant are listed. Email and medical details are never shown here."
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="w-full flex-1">
                  <div className="relative">
                    <TextInput
                      label="Search (name or phone)"
                      name="patientSearch"
                      value={patientSearch}
                      onChange={(e) => setPatientSearch(e.target.value)}
                      placeholder="e.g. Rahul or 98xxxx"
                    />
                    {!patientSearchState.loading && patientSearch.trim() && patientSearchState.items.length > 0 ? (
                      <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                        <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Matches — tap to quick load records
                        </div>
                        <ul className="max-h-52 overflow-y-auto py-1">
                          {patientSearchState.items.slice(0, 8).map((p) => (
                            <li key={`s-${String(p.userId)}`}>
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setPatientQuery(String(p.userId));
                                  setPatientRecordsPage(1);
                                  runPatientSearch(patientHistoryMode);
                                }}
                                className="flex w-full gap-2 px-3 py-2 text-left text-sm hover:bg-indigo-50"
                              >
                                <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{p.name || "—"}</span>
                                <span className="shrink-0 text-xs text-slate-500">{p.city?.trim() || "—"}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="w-full flex-1">
                  <label className="block text-left text-sm">
                    <span className="mb-1 block font-medium text-slate-700">City</span>
                    <select
                      name="patientCity"
                      value={patientCityFilter}
                      onChange={(e) => setPatientCityFilter(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                    >
                      <option value="">All cities</option>
                      {patientCityOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {patientSearchState.loading ? <Loader label="Searching patients..." /> : null}
              {patientSearchState.error ? (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {patientSearchState.error}
                </div>
              ) : null}
              {!patientSearchState.loading &&
              !patientSearchState.error &&
              (patientSearch.trim() || patientCityFilter.trim()) &&
              patientSearchState.items.length === 0 ? (
                <div className="mt-3 text-sm text-slate-600">No results found.</div>
              ) : null}

              {patientSearchState.items.length ? (
                <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  {patientSearchState.items.map((p) => (
                    <div key={String(p.userId)} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">{p.name || "—"}</div>
                        <div className="mt-1 text-xs text-slate-600">
                          Age: <span className="font-medium text-slate-800">{p.age != null ? p.age : "—"}</span>
                          <span className="mx-2 text-slate-300">•</span>
                          City: <span className="font-medium text-slate-800">{p.city?.trim() ? p.city : "—"}</span>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-slate-500">Phone: {p.phone?.trim() ? p.phone : "—"}</div>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="sm:w-40">
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setPatientQuery(String(p.userId));
                              setPatientRecordsPage(1);
                              runPatientSearch(patientHistoryMode);
                            }}
                          >
                            Quick load
                          </Button>
                        </div>
                        <Link
                          to={`/doctor/patient/${encodeURIComponent(String(p.userId))}`}
                          className="inline-flex w-full items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-900 hover:bg-indigo-100 sm:w-auto"
                        >
                          View Records
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </SectionCard>

            <SectionCard title="Open by Patient ID" subtitle="Enter the patient user ID, choose a view, then search.">
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm font-medium text-slate-700">Record view</span>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                    <button
                      type="button"
                      onClick={() => switchPatientHistoryMode("mine")}
                      className={[
                        "rounded-lg px-4 py-2 text-sm font-semibold transition",
                        patientHistoryMode === "mine"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900",
                      ].join(" ")}
                    >
                      My records
                    </button>
                    <button
                      type="button"
                      onClick={() => switchPatientHistoryMode("full")}
                      className={[
                        "rounded-lg px-4 py-2 text-sm font-semibold transition",
                        patientHistoryMode === "full"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900",
                      ].join(" ")}
                    >
                      Full history
                    </button>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-500">
                  <span className="font-semibold text-slate-600">Access rule:</span>{" "}
                  <span className="font-mono">My records</span> lists only visits you documented (
                  <span className="font-mono">GET .../records</span>).{" "}
                  <span className="font-mono">Full history</span> loads every visit for that patient (
                  <span className="font-mono">GET .../records/all</span>) only if the patient has granted you{" "}
                  <span className="font-medium text-slate-700">active</span> access (Manage access, share token, or
                  admin flow). Otherwise the API returns 403.
                </p>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="w-full">
                    <TextInput
                      label="Patient user ID"
                      name="patientQuery"
                      value={patientQuery}
                      onChange={(e) => setPatientQuery(e.target.value)}
                      placeholder="Paste patient ObjectId"
                    />
                  </div>
                  <div className="sm:w-44">
                    <Button type="button" variant="primary" onClick={searchPatientRecords} loading={patientsState.loading}>
                      Search
                    </Button>
                  </div>
                </div>
              </div>
              {patientsState.error ? (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {patientsState.error}
                </div>
              ) : null}
            </SectionCard>

            <SectionCard
              title={patientHistoryMode === "full" ? "Full patient timeline" : "Records you created for this patient"}
              subtitle={
                patientHistoryMode === "full"
                  ? "Includes other doctors’ visits when access is granted. Cards are color-coded."
                  : "Visits authored by your account only (no grant required)."
              }
            >
              {patientsState.loading ? <Loader label="Loading records..." /> : null}
              {!patientsState.loading && patientRecords.length === 0 ? (
                <div className="text-sm text-slate-600">
                  {patientQuery.trim()
                    ? "No records returned. Check the patient ID or ensure you have access for Full history."
                    : "Enter a patient ID and click Search."}
                </div>
              ) : null}
              <div className="mt-3 grid grid-cols-1 gap-3">
                {patientRecords.map((r) => (
                  <RecordRow
                    key={r.id}
                    r={r}
                    historyMode={patientHistoryMode}
                    currentDoctorId={user?.id}
                    onOpenVersions={openVersions}
                    onEdit={openEditRecord}
                  />
                ))}
              </div>

              {!patientsState.loading && !patientsState.error && patientRecordsTotalPages > 1 ? (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
                  <div className="text-slate-600">
                    Page <span className="font-semibold text-slate-900">{patientRecordsPage}</span> of{" "}
                    <span className="font-semibold text-slate-900">{patientRecordsTotalPages}</span>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      disabled={patientRecordsPage <= 1}
                      onClick={() => setPatientRecordsPage((p) => Math.max(1, p - 1))}
                    >
                      Prev
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={patientRecordsPage >= patientRecordsTotalPages}
                      onClick={() => setPatientRecordsPage((p) => Math.min(patientRecordsTotalPages, p + 1))}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </SectionCard>
          </div>
        ) : null}

        {versionsOpen ? (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center">
            <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Record version history</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {versionsFor ? (
                      <>
                        Showing versions for record <span className="font-mono">{String(versionsFor.id)}</span>
                      </>
                    ) : null}
                    {versionsRootId ? (
                      <>
                        {" "}
                        <span className="text-slate-300">•</span> Chain <span className="font-mono">{versionsRootId}</span>
                      </>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeVersions}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>

              <div className="p-4">
                {versionsLoading ? <Loader label="Loading versions..." /> : null}
                {versionsError ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {versionsError}
                  </div>
                ) : null}
                {!versionsLoading && !versionsError && versionsList.length === 0 ? (
                  <div className="text-sm text-slate-600">No versions found.</div>
                ) : null}

                <div className="space-y-3">
                  {versionsList.map((v, idx) => {
                    const isLatest = idx === 0;
                    return (
                      <div
                        key={v.id}
                        className={[
                          "rounded-2xl border p-4 shadow-sm",
                          isLatest ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-white",
                        ].join(" ")}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-xs text-slate-600">
                            <span className="font-semibold text-slate-900">Version {v.version ?? 1}</span>
                            <span className="ml-2 text-slate-500">{formatDateTime(v.createdAt)}</span>
                          </div>
                          {isLatest ? (
                            <span className="rounded-full border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              Latest
                            </span>
                          ) : (
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              v{v.version ?? 1}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 text-sm font-semibold text-slate-900">{v.diagnosis || "-"}</div>
                        <div className="mt-1 text-sm text-slate-700 line-clamp-2">Symptoms: {v.symptoms || "-"}</div>
                        {v.prescriptionUrl ? (
                          <a
                            className="mt-2 inline-block text-sm font-semibold text-indigo-600 hover:text-indigo-700"
                            href={`${API_BASE_URL}/records/${v.id}/prescription`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            View prescription (v{v.version ?? 1})
                          </a>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {editOpen ? (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center">
            <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Edit record (creates a new version)</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {editFor ? (
                      <>
                        Editing record <span className="font-mono">{String(editFor.id)}</span> (current v{editFor.version ?? 1})
                      </>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeEditRecord}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                  disabled={editState.saving}
                >
                  Close
                </button>
              </div>

              <div className="p-4">
                {editState.error ? (
                  <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {editState.error}
                  </div>
                ) : null}
                {editState.ok ? (
                  <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    {editState.ok}
                  </div>
                ) : null}

                <form className="space-y-4" onSubmit={submitEditRecord}>
                  <TextInput
                    label="Symptoms"
                    name="editSymptoms"
                    value={editForm.symptoms}
                    onChange={(e) => setEditForm((s) => ({ ...s, symptoms: e.target.value }))}
                    disabled={editState.saving}
                  />

                  <TextInput
                    label="Diagnosis"
                    name="editDiagnosis"
                    value={editForm.diagnosis}
                    onChange={(e) => setEditForm((s) => ({ ...s, diagnosis: e.target.value }))}
                    disabled={editState.saving}
                  />

                  <MedicineEditor items={editMedicines} onChange={setEditMedicines} />

                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Tests</span>
                    <textarea
                      value={editForm.tests}
                      onChange={(e) => setEditForm((s) => ({ ...s, tests: e.target.value }))}
                      disabled={editState.saving}
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                      placeholder="e.g. CBC, Thyroid profile"
                    />
                  </label>

                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Notes</span>
                    <textarea
                      value={editForm.notes}
                      onChange={(e) => setEditForm((s) => ({ ...s, notes: e.target.value }))}
                      disabled={editState.saving}
                      rows={4}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                      placeholder="Additional instructions / observations"
                    />
                  </label>

                  <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                    <div className="sm:w-36">
                      <Button type="button" variant="secondary" onClick={closeEditRecord} disabled={editState.saving}>
                        Cancel
                      </Button>
                    </div>
                    <div className="sm:w-44">
                      <Button type="submit" loading={editState.saving}>
                        Save new version
                      </Button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "appointments" ? (
          <SectionCard title="Appointments" subtitle="View and manage your appointments">
            {apptState.loading ? <Loader label="Loading appointments..." /> : null}
            {apptState.error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {apptState.error}
              </div>
            ) : null}
            {!apptState.loading && appointments.length === 0 ? (
              <div className="text-sm text-slate-600">No appointments.</div>
            ) : null}
            <div className="mt-3 grid grid-cols-1 gap-3">
              {appointments.map((a) => (
                <AppointmentRow
                  key={a.id}
                  a={a}
                  busy={apptState.busyId === a.id}
                  onStatus={onUpdateAppointmentStatus}
                />
              ))}
            </div>

            {!apptState.loading && !apptState.error && appointmentsTotalPages > 1 ? (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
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
          </SectionCard>
        ) : null}

        {tab === "notifications" ? (
          <SectionCard title="Notifications" subtitle="Appointment requests and status updates for your account.">
            <div className="text-sm text-slate-600">
              Unread: <span className="font-semibold text-slate-900">{notificationsUnreadCount}</span>
              <span className="mx-2 text-slate-300">•</span>
              Total: <span className="font-semibold text-slate-900">{notificationsTotalCount}</span>
            </div>

            {notifState.loading ? <Loader label="Loading notifications..." /> : null}
            {notifState.error ? (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {notifState.error}
              </div>
            ) : null}
            {!notifState.loading && !notifState.error && notifications.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
                No notifications yet.
              </div>
            ) : null}

            <div className="mt-3 space-y-3">
              {notifications.map((n) => (
                <NotificationRow key={n.id} n={n} onRead={onMarkRead} />
              ))}
            </div>

            {!notifState.loading && !notifState.error && notificationsTotalPages > 1 ? (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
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
          </SectionCard>
        ) : null}

        {tab === "redeem" ? (
          <SectionCard
            title="Redeem share token"
            subtitle="Paste a one-time token from a patient. It must be issued for your doctor account."
          >
            <form className="space-y-4" onSubmit={submitRedeemToken}>
              <label className="block text-left">
                <span className="mb-1 block text-sm font-medium text-slate-700">Token</span>
                <textarea
                  name="redeemToken"
                  rows={4}
                  value={redeemTokenInput}
                  onChange={(e) => {
                    setRedeemTokenInput(e.target.value);
                    setRedeemState((s) => ({ ...s, error: "", ok: "", patientId: "" }));
                  }}
                  placeholder="Paste the full token (base64url string)"
                  disabled={redeemState.submitting}
                  className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                />
              </label>

              {redeemState.error ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {redeemState.error}
                </div>
              ) : null}
              {redeemState.ok ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  {redeemState.ok}
                  {redeemState.patientId ? (
                    <div className="mt-2 text-xs text-emerald-900">
                      Patient user ID:{" "}
                      <span className="break-all font-mono font-semibold">{redeemState.patientId}</span> — use it in
                      Create Record or Patients to open their chart.
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="max-w-xs">
                <Button type="submit" loading={redeemState.submitting}>
                  Redeem token
                </Button>
              </div>

              <p className="text-xs leading-relaxed text-slate-500">
                The server checks the token hash, expiry, single use, and that it was minted for{" "}
                <span className="font-medium text-slate-700">your</span> account. Success activates the same access
                grant as &quot;Manage access&quot; on the patient side.
              </p>
            </form>
          </SectionCard>
        ) : null}
      </div>
    </AppShell>
  );
}

