import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Skeleton } from "../../components/Skeleton.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { useAuth } from "../../context/useAuth.js";
import { fetchPatientProfile, updatePatientProfile } from "../../services/patientApi.js";
import { disableMfa, enableMfa } from "../../services/authApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { validateIndiaMobileError } from "../../utils/indiaPhone.js";
import {
  BLOOD_GROUP_OPTIONS,
  PATIENT_HEIGHT_CM_SOFT,
  PATIENT_WEIGHT_KG_SOFT,
  bloodGroupLabel,
  computeAgeYearsFromDobInput,
  normalizeBloodGroupForForm,
  validateDobInputError,
} from "../../constants/patientProfileConstants.js";
import { User, Activity, AlertCircle, Phone, Lock, Edit3, X } from "lucide-react";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Tabs } from "../../components/Tabs.jsx";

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
    quietHoursEnabled: false,
    quietHoursStart: "22:00",
    quietHoursEnd: "07:00",
    reminderMissedAfterHours: 3,
    appointmentReminder24hEnabled: true,
    appointmentReminder2hEnabled: true,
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
    quietHoursEnabled: Boolean(p.quietHoursEnabled),
    quietHoursStart: p.quietHoursStart ?? "22:00",
    quietHoursEnd: p.quietHoursEnd ?? "07:00",
    reminderMissedAfterHours: Number(p.reminderMissedAfterHours ?? 3) || 3,
    appointmentReminder24hEnabled: p.appointmentReminder24hEnabled !== undefined ? Boolean(p.appointmentReminder24hEnabled) : true,
    appointmentReminder2hEnabled: p.appointmentReminder2hEnabled !== undefined ? Boolean(p.appointmentReminder2hEnabled) : true,
  };
}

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

export function ProfileSection() {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileForm, setProfileForm] = useState(() => profileToFormFields(null));
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaState, setMfaState] = useState({ saving: false, error: "", ok: "" });
  const [activeTab, setActiveTab] = useState("overview"); // overview | medical | security

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const p = await fetchPatientProfile();
      setProfile(p);
      setProfileForm(profileToFormFields(p));
    } catch (e) {
      setError(parseApiError(e, "Failed to load profile"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const openProfileEdit = () => {
    setProfileSaveError("");
    setProfileSuccess("");
    setProfileForm(profileToFormFields(profile));
    setProfileEditOpen(true);
  };

  const closeProfileEdit = () => {
    if (profileSaving) return;
    setProfileEditOpen(false);
  };

  const dobError = useMemo(() => validateDobInputError(profileForm.dateOfBirth), [profileForm.dateOfBirth]);
  const phoneError = useMemo(() => validateIndiaMobileError(profileForm.phone), [profileForm.phone]);

  const submitProfile = async (e) => {
    e.preventDefault();
    setProfileSaveError("");
    setProfileSuccess("");

    if (dobError) {
      setProfileSaveError(dobError);
      return;
    }
    if (phoneError) {
      setProfileSaveError(phoneError);
      return;
    }

    const ageFromDob = computeAgeYearsFromDobInput(profileForm.dateOfBirth);

    const payload = {
      ...(profileForm.dateOfBirth ? { dateOfBirth: profileForm.dateOfBirth, age: null } : {}),
      ...(!profileForm.dateOfBirth ? { age: profileForm.age ? Number(profileForm.age) : null, dateOfBirth: null } : {}),
      gender: profileForm.gender,
      phone: profileForm.phone?.trim() || "",
      city: profileForm.city?.trim() || "",
      state: profileForm.state?.trim() || "",
      address: profileForm.address?.trim() || "",
      bloodGroup: profileForm.bloodGroup?.trim() || "",
      allergies: profileForm.allergies
        ? profileForm.allergies
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
        : [],
      chronicDiseases: profileForm.chronicDiseases
        ? profileForm.chronicDiseases
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
        : [],
      currentMedications: profileForm.currentMedications
        ? profileForm.currentMedications
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
        : [],
      height: profileForm.height ? Number(profileForm.height) : null,
      weight: profileForm.weight ? Number(profileForm.weight) : null,
      emergencyContactName: profileForm.emergencyContactName?.trim() || "",
      emergencyContactPhone: profileForm.emergencyContactPhone?.trim() || "",
      quietHoursEnabled: Boolean(profileForm.quietHoursEnabled),
      quietHoursStart: String(profileForm.quietHoursStart || "").trim(),
      quietHoursEnd: String(profileForm.quietHoursEnd || "").trim(),
      reminderMissedAfterHours: profileForm.reminderMissedAfterHours ? Number(profileForm.reminderMissedAfterHours) : 3,
      appointmentReminder24hEnabled: Boolean(profileForm.appointmentReminder24hEnabled),
      appointmentReminder2hEnabled: Boolean(profileForm.appointmentReminder2hEnabled),
    };

    setProfileSaving(true);
    try {
      const updated = await updatePatientProfile(payload);
      setProfile(updated);
      setProfileEditOpen(false);
      setProfileSuccess(
        ageFromDob != null ? "Profile updated. Age computed successfully." : "Profile updated successfully."
      );
      setTimeout(() => setProfileSuccess(""), 3000);
    } catch (err) {
      setProfileSaveError(parseApiError(err, "Failed to update profile"));
    } finally {
      setProfileSaving(false);
    }
  };

  const submitMfaToggle = async (e) => {
    e.preventDefault();
    const pwd = mfaPassword;
    if (!pwd) {
      setMfaState({ saving: false, error: "Enter your current password.", ok: "" });
      return;
    }
    setMfaState({ saving: true, error: "", ok: "" });
    try {
      if (user?.mfaEnabled) {
        const res = await disableMfa(pwd);
        updateUser?.((u) => (u ? { ...u, mfaEnabled: Boolean(res?.user?.mfaEnabled) } : u));
        setMfaPassword("");
        setMfaState({ saving: false, error: "", ok: "MFA disabled." });
      } else {
        const res = await enableMfa(pwd);
        updateUser?.((u) => (u ? { ...u, mfaEnabled: Boolean(res?.user?.mfaEnabled) } : u));
        setMfaPassword("");
        setMfaState({ saving: false, error: "", ok: "MFA enabled." });
      }
      setTimeout(() => setMfaState((s) => ({ ...s, ok: "" })), 3000);
    } catch (err) {
      setMfaState({ saving: false, error: parseApiError(err), ok: "" });
    }
  };

  return (
    <PageContainer className="space-y-6 animate-fade-in pb-10">
      <SectionHeader
        eyebrow="Profile"
        title="Your Profile"
        subtitle="Keep your personal, medical, and security details up to date."
        actions={(
          <Button variant="secondary" size="md" fullWidth={false} onClick={openProfileEdit}>
            Edit profile
          </Button>
        )}
      />

      <Tabs
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { key: "overview", label: "Overview", badge: 0 },
          { key: "medical", label: "Medical", badge: 0 },
          { key: "security", label: "Security", badge: 0 },
        ]}
      />

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <Skeleton className="h-12 w-12 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-4 w-64" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-full" />
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        </div>
      ) : null}

      {error && !loading ? (
        <EmptyState
          variant="error"
          icon={AlertCircle}
          title="Couldn't load profile"
          description={error}
          action={<Button onClick={() => void loadProfile()}>Retry</Button>}
        />
      ) : null}

      {profileSuccess ? (
        <div className="rounded-xl border border-hb-success-border bg-hb-success-subtle p-3 text-sm font-medium text-hb-success">{profileSuccess}</div>
      ) : null}

      {!loading && !error && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            
            {/* Basic Info */}
            {activeTab === "overview" ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-6">
                <button 
                  onClick={openProfileEdit}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-indigo-600 transition-all duration-300 shadow-sm"
                >
                  <Edit3 className="w-4 h-4" /> Edit Profile
                </button>
              </div>

              <div className="flex items-center gap-3 mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-700 text-xl font-bold uppercase text-white shadow-lg">
                  {user?.name?.[0] || "P"}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{user?.name || "-"}</h3>
                  <p className="text-sm text-slate-500">{user?.email}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-4 pt-4 border-t border-slate-100">
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Age</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {displayProfileAgeYears(profile) != null ? `${displayProfileAgeYears(profile)} years` : "-"}
                    {profile?.dateOfBirth && (
                      <span className="text-xs text-slate-400 font-normal ml-2">
                        (DOB: {new Date(profile.dateOfBirth).toLocaleDateString()})
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Gender</div>
                  <div className="text-sm font-semibold text-slate-900 capitalize">{profile ? formatGenderLabel(profile.gender) : "-"}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Phone</div>
                  <div className="text-sm font-semibold text-slate-900">{profile?.phone || "-"}</div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-xs font-medium text-slate-500 mb-1">Address</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {profile?.address ? `${profile.address}, ${profile.city || ''}, ${profile.state || ''}` : "-"}
                  </div>
                </div>
              </div>
            </div>
            ) : null}

            {/* Medical Info */}
            {activeTab === "medical" ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
                <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Medical Information</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Physical attributes and conditions</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-4">
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Blood Group</div>
                  <div className="text-sm font-semibold text-rose-600">
                    {profile?.bloodGroup ? bloodGroupLabel(profile.bloodGroup) : "-"}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Height / Weight</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {profile?.height ? `${profile.height} cm` : "-"} <span className="text-slate-300 mx-2">|</span> {profile?.weight ? `${profile.weight} kg` : "-"}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-xs font-medium text-slate-500 mb-1">Allergies</div>
                  <div className="text-sm font-medium text-slate-900">
                    {profile?.allergies?.length ? (
                      <div className="flex flex-wrap gap-2 mt-1">
                        {profile.allergies.map((a, i) => <span key={i} className="px-2.5 py-1 bg-amber-50 text-amber-700 text-xs rounded-md border border-amber-100">{a}</span>)}
                      </div>
                    ) : "-"}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-xs font-medium text-slate-500 mb-1">Chronic Conditions</div>
                  <div className="text-sm font-medium text-slate-900">
                    {profile?.chronicDiseases?.length ? (
                      <div className="flex flex-wrap gap-2 mt-1">
                        {profile.chronicDiseases.map((c, i) => <span key={i} className="px-2.5 py-1 bg-rose-50 text-rose-700 text-xs rounded-md border border-rose-100">{c}</span>)}
                      </div>
                    ) : "-"}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-xs font-medium text-slate-500 mb-1">Current Medications</div>
                  <div className="text-sm font-medium text-slate-900">
                    {profile?.currentMedications?.length ? (
                      <div className="flex flex-wrap gap-2 mt-1">
                        {profile.currentMedications.map((m, i) => <span key={i} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 text-xs rounded-md border border-indigo-100">{m}</span>)}
                      </div>
                    ) : "-"}
                  </div>
                </div>
              </div>
            </div>
            ) : null}
          </div>

          <div className="space-y-6">
            {/* Emergency Contact */}
            {activeTab === "overview" ? (
            <div className="hb-premium-panel rounded-3xl p-6 text-white">
              <div className="flex items-center gap-3 mb-5 pb-4 border-b border-white/10">
                <div className="p-2.5 rounded-lg bg-rose-500/20 text-rose-400">
                  <Phone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Emergency Contact</h3>
                  <p className="text-xs text-white/50 mt-0.5">In case of emergency</p>
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-medium text-white/50 mb-1">Full Name</div>
                  <div className="text-sm font-semibold">{profile?.emergencyContactName || "-"}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-white/50 mb-1">Phone Number</div>
                  <div className="text-sm font-semibold">{profile?.emergencyContactPhone || "-"}</div>
                </div>
              </div>
            </div>
            ) : null}

            {/* MFA Security */}
            {activeTab === "security" ? (
            <div className="hb-premium-panel rounded-3xl p-6 transition-all duration-300 hover:shadow-xl hover:shadow-violet-900/25">
              <div className="flex items-center gap-3 mb-5">
                <div className="p-2.5 rounded-lg bg-white/10 text-white">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Security (MFA)</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <div className={`w-2 h-2 rounded-full ${user?.mfaEnabled ? 'bg-emerald-400' : 'bg-white/40'}`} />
                    <span className="text-xs hb-premium-muted">{user?.mfaEnabled ? "Status: Enabled" : "Status: Disabled"}</span>
                  </div>
                </div>
              </div>

              {mfaState.error ? (
                <div className="mb-3 rounded-lg border border-hb-danger-border bg-hb-danger-subtle p-2.5 text-xs font-medium text-hb-danger">{mfaState.error}</div>
              ) : null}
              {mfaState.ok && <div className="mb-3 p-2.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs border border-emerald-200">{mfaState.ok}</div>}

              <form onSubmit={submitMfaToggle} className="space-y-3">
                <input
                  type="password"
                  placeholder="Enter current password..."
                  value={mfaPassword}
                  onChange={(e) => {
                    setMfaPassword(e.target.value);
                    setMfaState((s) => ({ ...s, error: "", ok: "" }));
                  }}
                  disabled={mfaState.saving}
                  className="hb-premium-input text-sm"
                />
                <button 
                  type="submit" 
                  disabled={mfaState.saving}
                  className="hb-premium-btn disabled:opacity-50"
                >
                  {mfaState.saving ? "Processing..." : user?.mfaEnabled ? "Disable MFA" : "Enable MFA"}
                </button>
              </form>
            </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {profileEditOpen ? createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-hidden">
          <div className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white shadow-2xl max-h-[90vh] flex flex-col overflow-hidden min-h-0">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-slate-100 shrink-0 bg-white z-10">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Edit Profile</h3>
                <p className="text-xs text-slate-500 mt-0.5">Update your details. Optional fields can be skipped.</p>
              </div>
              <button type="button" onClick={closeProfileEdit} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain sidebar-scroll bg-slate-50/50 flex-1 min-h-0">
              <form id="profile-form" onSubmit={submitProfile} className="space-y-5">
                {profileSaveError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{profileSaveError}</div>
                )}

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-slate-100 pb-2">Basic Details</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <TextInput
                      label="Date of birth"
                      name="dateOfBirth"
                      type="date"
                      value={profileForm.dateOfBirth}
                      onChange={(e) => setProfileForm((s) => ({ ...s, dateOfBirth: e.target.value, age: "" }))}
                      disabled={profileSaving}
                      helperText="If set, age is computed automatically."
                    />
                    <TextInput
                      label="Age (years)"
                      name="age"
                      type="number"
                      value={profileForm.age}
                      onChange={(e) => setProfileForm((s) => ({ ...s, age: e.target.value, dateOfBirth: "" }))}
                      disabled={profileSaving || Boolean(profileForm.dateOfBirth)}
                      helperText="Use only if DOB is not available."
                    />
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700">Gender</label>
                      <select
                        value={profileForm.gender}
                        onChange={(e) => setProfileForm((s) => ({ ...s, gender: e.target.value }))}
                        disabled={profileSaving}
                        className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-500 shadow-sm"
                      >
                        {GENDER_OPTIONS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                      </select>
                    </div>
                    <TextInput
                      label="Phone (India)"
                      name="phone"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm((s) => ({ ...s, phone: e.target.value }))}
                      disabled={profileSaving}
                      helperText={phoneError || "Optional; for reminders."}
                      error={Boolean(phoneError)}
                    />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-slate-100 pb-2">Location</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <TextInput label="City" name="city" value={profileForm.city} onChange={e => setProfileForm(s => ({ ...s, city: e.target.value }))} disabled={profileSaving} />
                    <TextInput label="State" name="state" value={profileForm.state} onChange={e => setProfileForm(s => ({ ...s, state: e.target.value }))} disabled={profileSaving} />
                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="text-xs font-medium text-slate-700">Street Address</label>
                      <textarea
                        value={profileForm.address}
                        onChange={(e) => setProfileForm((s) => ({ ...s, address: e.target.value }))}
                        rows={2}
                        disabled={profileSaving}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500 shadow-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-slate-100 pb-2">Medical Profile</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700">Blood Group</label>
                      <select
                        value={profileForm.bloodGroup}
                        onChange={(e) => setProfileForm((s) => ({ ...s, bloodGroup: e.target.value }))}
                        disabled={profileSaving}
                        className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-500 shadow-sm"
                      >
                        <option value="">—</option>
                        {BLOOD_GROUP_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <TextInput label="Height (cm)" type="number" value={profileForm.height} onChange={e => setProfileForm(s => ({ ...s, height: e.target.value }))} disabled={profileSaving} />
                      <TextInput label="Weight (kg)" type="number" value={profileForm.weight} onChange={e => setProfileForm(s => ({ ...s, weight: e.target.value }))} disabled={profileSaving} />
                    </div>
                    <div className="sm:col-span-2">
                       <TextInput label="Allergies (comma-separated)" value={profileForm.allergies} onChange={e => setProfileForm(s => ({ ...s, allergies: e.target.value }))} disabled={profileSaving} />
                    </div>
                    <div className="sm:col-span-2">
                       <TextInput label="Chronic conditions (comma-separated)" value={profileForm.chronicDiseases} onChange={e => setProfileForm(s => ({ ...s, chronicDiseases: e.target.value }))} disabled={profileSaving} />
                    </div>
                    <div className="sm:col-span-2">
                       <TextInput label="Current medications (comma-separated)" value={profileForm.currentMedications} onChange={e => setProfileForm(s => ({ ...s, currentMedications: e.target.value }))} disabled={profileSaving} />
                    </div>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-slate-100 pb-2">Emergency Contact</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <TextInput label="Name" value={profileForm.emergencyContactName} onChange={e => setProfileForm(s => ({ ...s, emergencyContactName: e.target.value }))} disabled={profileSaving} />
                    <TextInput label="Phone" value={profileForm.emergencyContactPhone} onChange={e => setProfileForm(s => ({ ...s, emergencyContactPhone: e.target.value }))} disabled={profileSaving} />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-slate-100 pb-2">Medicine Reminders</h4>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                    Timing note: reminders and quiet hours are currently evaluated in <span className="font-semibold">IST (Asia/Kolkata)</span>.
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Quiet hours</div>
                      <div className="text-xs text-slate-500">Suppress reminders during your sleep time (IST).</div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(profileForm.quietHoursEnabled)}
                        onChange={(e) => setProfileForm((s) => ({ ...s, quietHoursEnabled: e.target.checked }))}
                        disabled={profileSaving}
                      />
                      Enabled
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <TextInput
                      label="Quiet hours start (HH:mm)"
                      value={profileForm.quietHoursStart}
                      onChange={(e) => setProfileForm((s) => ({ ...s, quietHoursStart: e.target.value }))}
                      disabled={profileSaving || !profileForm.quietHoursEnabled}
                      placeholder="22:00"
                    />
                    <TextInput
                      label="Quiet hours end (HH:mm)"
                      value={profileForm.quietHoursEnd}
                      onChange={(e) => setProfileForm((s) => ({ ...s, quietHoursEnd: e.target.value }))}
                      disabled={profileSaving || !profileForm.quietHoursEnabled}
                      placeholder="07:00"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <TextInput
                      label="Mark missed after (hours)"
                      type="number"
                      value={profileForm.reminderMissedAfterHours}
                      onChange={(e) => setProfileForm((s) => ({ ...s, reminderMissedAfterHours: e.target.value }))}
                      disabled={profileSaving}
                      placeholder="3"
                    />
                    <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                      <div className="text-xs font-semibold text-slate-700">How it works</div>
                      <div className="text-xs text-slate-500 mt-1">
                        If a reminder is sent and you don’t mark it taken/skipped, it will auto become missed after this time.
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-slate-100 pb-2">Appointment Reminders</h4>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                    Choose whether you want appointment reminders (in-app/push/email best-effort).
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">24 hours before</div>
                        <div className="text-xs text-slate-500">Reminder a day before appointment.</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(profileForm.appointmentReminder24hEnabled)}
                        onChange={(e) => setProfileForm((s) => ({ ...s, appointmentReminder24hEnabled: e.target.checked }))}
                        disabled={profileSaving}
                      />
                    </label>
                    <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">2 hours before</div>
                        <div className="text-xs text-slate-500">Reminder near appointment time.</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(profileForm.appointmentReminder2hEnabled)}
                        onChange={(e) => setProfileForm((s) => ({ ...s, appointmentReminder2hEnabled: e.target.checked }))}
                        disabled={profileSaving}
                      />
                    </label>
                  </div>
                </div>

              </form>
            </div>

            <div className="p-4 sm:p-6 border-t border-slate-100 bg-white flex justify-end gap-3 shrink-0 z-10">
              <button 
                type="button" 
                onClick={closeProfileEdit} 
                disabled={profileSaving}
                className="px-5 py-2.5 rounded-lg bg-slate-100 text-slate-600 text-sm font-semibold hover:bg-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                form="profile-form"
                disabled={profileSaving}
                className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-indigo-600 transition-all duration-300 shadow-sm disabled:opacity-50"
              >
                {profileSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>, document.body) : null}
    </PageContainer>
  );
}
