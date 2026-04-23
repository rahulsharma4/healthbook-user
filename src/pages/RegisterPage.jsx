import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AuthCard } from "../components/AuthCard.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { Button } from "../components/Button.jsx";
import { Alert } from "../components/Alert.jsx";
import { Loader } from "../components/Loader.jsx";
import { useAuth } from "../context/useAuth.js";
import { validateEmail, validateName, validatePassword } from "../utils/validation.js";
import {
  BLOOD_GROUP_OPTIONS,
  PATIENT_HEIGHT_CM_SOFT,
  PATIENT_WEIGHT_KG_SOFT,
  computeAgeYearsFromDobInput,
  validateDobInputError,
} from "../constants/patientProfileConstants.js";
import { validateIndiaMobileError } from "../utils/indiaPhone.js";

const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

const emptyPatientProfile = () => ({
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
});

export default function RegisterPage() {
  const { register, loading, error, user, sessionReady } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "patient",
  });
  const [doctorProfile, setDoctorProfile] = useState({
    specialization: "",
    hospitalName: "",
    city: "",
    experienceYears: "",
    qualification: "",
    consultationFee: "",
    about: "",
    languages: "",
    clinicName: "",
    clinicPhone: "",
    clinicAddress: "",
  });
  const [patientProfile, setPatientProfile] = useState(emptyPatientProfile);
  const [touched, setTouched] = useState({});

  const errors = useMemo(() => {
    const base = {
      name: validateName(form.name),
      email: validateEmail(form.email),
      password: validatePassword(form.password),
      role: form.role ? "" : "Role is required",
    };

    if (form.role === "patient") {
      const phone = String(patientProfile.phone ?? "").trim();
      const city = String(patientProfile.city ?? "").trim();
      const dobStr = String(patientProfile.dateOfBirth ?? "").trim();
      const ageStr = String(patientProfile.age ?? "").trim();

      let patHeight = "";
      const hRaw = String(patientProfile.height ?? "").trim();
      const wRaw = String(patientProfile.weight ?? "").trim();
      if (hRaw !== "") {
        const h = Number(hRaw);
        if (
          !Number.isFinite(h) ||
          h < PATIENT_HEIGHT_CM_SOFT.min ||
          h > PATIENT_HEIGHT_CM_SOFT.max
        ) {
          patHeight = `Height must be ${PATIENT_HEIGHT_CM_SOFT.min}–${PATIENT_HEIGHT_CM_SOFT.max} cm or empty.`;
        }
      }
      let patWeight = "";
      if (wRaw !== "") {
        const w = Number(wRaw);
        if (
          !Number.isFinite(w) ||
          w < PATIENT_WEIGHT_KG_SOFT.min ||
          w > PATIENT_WEIGHT_KG_SOFT.max
        ) {
          patWeight = `Weight must be ${PATIENT_WEIGHT_KG_SOFT.min}–${PATIENT_WEIGHT_KG_SOFT.max} kg or empty.`;
        }
      }

      let patientPhoneErr = "";
      if (!phone) patientPhoneErr = "Phone is required.";
      else patientPhoneErr = validateIndiaMobileError(phone);

      let patientEmergencyPhone = "";
      const ecPh = String(patientProfile.emergencyContactPhone ?? "").trim();
      if (ecPh) {
        const pe = validateIndiaMobileError(ecPh);
        if (pe) patientEmergencyPhone = pe;
      }

      let patDobAge = "";
      if (dobStr && ageStr) patDobAge = "Use either date of birth or age — clear one.";
      else if (dobStr) {
        const dobErr = validateDobInputError(dobStr);
        if (dobErr) patDobAge = dobErr;
      } else if (!dobStr && ageStr) {
        const n = Number(ageStr);
        if (Number.isNaN(n) || n < 0 || n > 130) patDobAge = "Age must be 0–130.";
      } else patDobAge = "Enter date of birth or age.";

      return {
        ...base,
        patientPhone: patientPhoneErr,
        patientCity: city ? "" : "City is required.",
        patientDobAge: patDobAge,
        patientHeight: patHeight,
        patientWeight: patWeight,
        patientEmergencyPhone,
      };
    }

    if (form.role !== "doctor") return base;

    const exp = String(doctorProfile.experienceYears ?? "").trim();
    const expNum = exp === "" ? NaN : Number(exp);
    return {
      ...base,
      docSpecialization: doctorProfile.specialization.trim() ? "" : "Specialization is required for doctors.",
      docHospital: doctorProfile.hospitalName.trim() ? "" : "Hospital or practice name is required.",
      docCity: doctorProfile.city.trim() ? "" : "City is required.",
      docExperience:
        exp && Number.isFinite(expNum) && expNum >= 0 && expNum <= 80
          ? ""
          : "Years of experience is required (0–80).",
    };
  }, [form.name, form.email, form.password, form.role, doctorProfile, patientProfile]);

  const canSubmit = Object.values(errors).every((e) => !e);

  const onChange = (e) => setForm((s) => ({ ...s, [e.target.name]: e.target.value }));

  const onDoctorProfileChange = (e) => {
    const { name, value } = e.target;
    setDoctorProfile((s) => ({ ...s, [name]: value }));
  };

  const onPatientProfileChange = (e) => {
    const { name, value } = e.target;
    setPatientProfile((s) => ({ ...s, [name]: value }));
  };

  const onPatientDobChange = (e) => {
    const v = e.target.value;
    setPatientProfile((s) => ({
      ...s,
      dateOfBirth: v,
      ...(v.trim() ? { age: "" } : {}),
    }));
  };

  const onPatientAgeChange = (e) => {
    const v = e.target.value;
    setPatientProfile((s) => ({
      ...s,
      age: v,
      ...(String(v).trim() ? { dateOfBirth: "" } : {}),
    }));
  };

  const buildPatientPayload = () => {
    const parseList = (s) =>
      String(s ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);

    const phone = String(patientProfile.phone ?? "").trim();
    const city = String(patientProfile.city ?? "").trim();
    const dobStr = String(patientProfile.dateOfBirth ?? "").trim();
    const ageStr = String(patientProfile.age ?? "").trim();

    const heightRaw = String(patientProfile.height ?? "").trim();
    const weightRaw = String(patientProfile.weight ?? "").trim();

    const body = {
      gender: patientProfile.gender,
      phone,
      city,
      state: String(patientProfile.state ?? "").trim(),
      address: String(patientProfile.address ?? "").trim(),
      bloodGroup: String(patientProfile.bloodGroup ?? "").trim(),
      allergies: parseList(patientProfile.allergies),
      chronicDiseases: parseList(patientProfile.chronicDiseases),
      currentMedications: parseList(patientProfile.currentMedications),
      emergencyContactName: String(patientProfile.emergencyContactName ?? "").trim(),
      emergencyContactPhone: String(patientProfile.emergencyContactPhone ?? "").trim(),
    };

    body.height = heightRaw === "" ? null : Number(heightRaw);
    body.weight = weightRaw === "" ? null : Number(weightRaw);

    if (dobStr) {
      body.dateOfBirth = dobStr;
    } else {
      body.dateOfBirth = null;
      body.age = Math.floor(Number(ageStr));
    }

    return body;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      name: true,
      email: true,
      password: true,
      role: true,
      doctor: form.role === "doctor",
      patient: form.role === "patient",
    });
    if (!canSubmit) return;

    try {
      const feeRaw = String(doctorProfile.consultationFee ?? "").trim();
      const feeNum = feeRaw === "" ? undefined : Number(feeRaw);
      const user = await register({
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
        ...(form.role === "patient" ? { patientProfile: buildPatientPayload() } : {}),
        ...(form.role === "doctor"
          ? {
              doctorProfile: {
                specialization: doctorProfile.specialization.trim(),
                hospitalName: doctorProfile.hospitalName.trim(),
                city: doctorProfile.city.trim(),
                experienceYears: Number(doctorProfile.experienceYears),
                ...(doctorProfile.qualification.trim()
                  ? { qualification: doctorProfile.qualification.trim() }
                  : {}),
                ...(feeRaw !== "" && Number.isFinite(feeNum) && feeNum >= 0 ? { consultationFee: feeNum } : {}),
                ...(doctorProfile.about.trim() ? { about: doctorProfile.about.trim() } : {}),
                ...(doctorProfile.languages.trim()
                  ? {
                      languages: doctorProfile.languages
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean),
                    }
                  : {}),
                ...(doctorProfile.clinicName.trim() || doctorProfile.clinicPhone.trim() || doctorProfile.clinicAddress.trim()
                  ? {
                      clinic: {
                        name: doctorProfile.clinicName.trim(),
                        phone: doctorProfile.clinicPhone.trim(),
                        address: doctorProfile.clinicAddress.trim(),
                      },
                    }
                  : {}),
              },
            }
          : {}),
      });
      navigate(user.role === "doctor" ? "/doctor/dashboard" : "/patient/dashboard", { replace: true });
    } catch {
      /* message shown via AuthContext */
    }
  };

  if (!sessionReady) {
    return (
      <AuthCard
        title="Create your account"
        subtitle="Choose your role and complete the details below. Patients enter health profile at signup."
        contentMaxClass="max-w-2xl"
      >
        <div className="flex justify-center py-8">
          <Loader label="Checking session…" />
        </div>
      </AuthCard>
    );
  }

  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <AuthCard
      title="Create your account"
      subtitle="Choose your role and complete the details below. Patients enter health profile at signup."
      contentMaxClass="max-w-2xl"
      footer={
        <p className="text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link className="font-semibold text-indigo-600 hover:text-indigo-700" to="/login">
            Login
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <TextInput
          label="Full name"
          name="name"
          value={form.name}
          onChange={onChange}
          autoComplete="name"
          placeholder="Your name"
          error={touched.name ? errors.name : ""}
          disabled={loading}
        />
        <TextInput
          label="Email"
          name="email"
          type="email"
          value={form.email}
          onChange={onChange}
          autoComplete="email"
          placeholder="you@example.com"
          error={touched.email ? errors.email : ""}
          disabled={loading}
        />
        <TextInput
          label="Password"
          name="password"
          type="password"
          value={form.password}
          onChange={onChange}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          error={touched.password ? errors.password : ""}
          disabled={loading}
        />

        <label className="block text-left">
          <span className="mb-1 block text-sm font-medium text-slate-700">Role</span>
          <select
            name="role"
            value={form.role}
            onChange={onChange}
            disabled={loading}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
          >
            <option value="patient">Patient</option>
            <option value="doctor">Doctor</option>
          </select>
          {touched.role && errors.role ? <span className="mt-1 block text-xs text-rose-600">{errors.role}</span> : null}
          {form.role === "doctor" ? (
            <p className="mt-2 text-xs text-slate-500">
              Doctor accounts require admin approval. Specialization, hospital, city, and experience are required before approval.
            </p>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              Patient signup includes your profile (contact, demographics, optional medical notes). Required: phone, city, gender,
              and date of birth or age.
            </p>
          )}
        </label>

        {form.role === "patient" ? (
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="text-sm font-semibold text-slate-900">Patient profile</div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Basic info</div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-left sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Date of birth</span>
                  <input
                    name="dateOfBirth"
                    type="date"
                    value={patientProfile.dateOfBirth}
                    onChange={onPatientDobChange}
                    disabled={loading}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                  />
                  <span className="mt-1 block text-xs text-slate-500">
                    If you enter DOB, age is calculated — do not fill age below.
                  </span>
                  {patientProfile.dateOfBirth.trim() ? (
                    <span className="mt-1 block text-xs font-medium text-indigo-700">
                      Age from DOB:{" "}
                      {(() => {
                        const y = computeAgeYearsFromDobInput(patientProfile.dateOfBirth);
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
                    value={patientProfile.age}
                    onChange={onPatientAgeChange}
                    placeholder="Only if no DOB above"
                    disabled={loading || Boolean(patientProfile.dateOfBirth?.trim())}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                  />
                </label>
                <label className="block text-left">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Gender *</span>
                  <select
                    name="gender"
                    value={patientProfile.gender}
                    onChange={onPatientProfileChange}
                    disabled={loading}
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
                  value={patientProfile.phone}
                  onChange={onPatientProfileChange}
                  placeholder="9876543210 or +91 9876543210"
                  disabled={loading}
                  autoComplete="tel"
                  error={touched.patient ? errors.patientPhone : ""}
                />
                <TextInput
                  label="City *"
                  name="city"
                  value={patientProfile.city}
                  onChange={onPatientProfileChange}
                  placeholder="City"
                  disabled={loading}
                  error={touched.patient ? errors.patientCity : ""}
                />
                <TextInput
                  label="State / region"
                  name="state"
                  value={patientProfile.state}
                  onChange={onPatientProfileChange}
                  disabled={loading}
                />
                <div className="sm:col-span-2">
                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Street address</span>
                    <textarea
                      name="address"
                      rows={2}
                      value={patientProfile.address}
                      onChange={onPatientProfileChange}
                      disabled={loading}
                      placeholder="Optional"
                      className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                    />
                  </label>
                </div>
              </div>
              {touched.patient && errors.patientDobAge ? (
                <span className="mt-2 block text-xs text-rose-600">{errors.patientDobAge}</span>
              ) : null}
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Medical info</div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-left">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Blood group</span>
                  <select
                    name="bloodGroup"
                    value={patientProfile.bloodGroup}
                    onChange={onPatientProfileChange}
                    disabled={loading}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                  >
                    {BLOOD_GROUP_OPTIONS.map((o) => (
                      <option key={o.value || "empty"} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="sm:col-span-2 text-xs text-slate-500">
                  Height / weight optional; typical range {PATIENT_HEIGHT_CM_SOFT.min}–{PATIENT_HEIGHT_CM_SOFT.max} cm,{" "}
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
                    value={patientProfile.height}
                    onChange={onPatientProfileChange}
                    placeholder={`${PATIENT_HEIGHT_CM_SOFT.min}–${PATIENT_HEIGHT_CM_SOFT.max}`}
                    disabled={loading}
                    error={touched.patient ? errors.patientHeight : ""}
                  />
                  <TextInput
                    label="Weight (kg)"
                    name="weight"
                    type="number"
                    min={PATIENT_WEIGHT_KG_SOFT.min}
                    max={PATIENT_WEIGHT_KG_SOFT.max}
                    step={0.1}
                    value={patientProfile.weight}
                    onChange={onPatientProfileChange}
                    placeholder={`${PATIENT_WEIGHT_KG_SOFT.min}–${PATIENT_WEIGHT_KG_SOFT.max}`}
                    disabled={loading}
                    error={touched.patient ? errors.patientWeight : ""}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-left">
                    <span className="mb-1 block text-sm font-medium text-slate-700">Allergies</span>
                    <textarea
                      name="allergies"
                      rows={2}
                      value={patientProfile.allergies}
                      onChange={onPatientProfileChange}
                      disabled={loading}
                      placeholder="Comma-separated"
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
                      value={patientProfile.chronicDiseases}
                      onChange={onPatientProfileChange}
                      disabled={loading}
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
                      value={patientProfile.currentMedications}
                      onChange={onPatientProfileChange}
                      disabled={loading}
                      placeholder="Comma-separated"
                      className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Emergency contact</div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextInput
                  label="Contact name"
                  name="emergencyContactName"
                  value={patientProfile.emergencyContactName}
                  onChange={onPatientProfileChange}
                  disabled={loading}
                />
                <TextInput
                  label="Contact phone (India, optional)"
                  name="emergencyContactPhone"
                  value={patientProfile.emergencyContactPhone}
                  onChange={onPatientProfileChange}
                  placeholder="+91 or 10-digit mobile"
                  disabled={loading}
                  autoComplete="tel"
                  error={touched.patient ? errors.patientEmergencyPhone : ""}
                />
              </div>
            </div>
          </div>
        ) : null}

        {form.role === "doctor" ? (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="text-sm font-semibold text-slate-900">Professional details</div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextInput
                label="Specialization *"
                name="specialization"
                value={doctorProfile.specialization}
                onChange={onDoctorProfileChange}
                placeholder="e.g. Cardiology"
                error={touched.doctor ? errors.docSpecialization : ""}
                disabled={loading}
              />
              <TextInput
                label="Years of experience *"
                name="experienceYears"
                type="number"
                min={0}
                max={80}
                value={doctorProfile.experienceYears}
                onChange={onDoctorProfileChange}
                placeholder="e.g. 5"
                error={touched.doctor ? errors.docExperience : ""}
                disabled={loading}
              />
              <TextInput
                label="Hospital / practice name *"
                name="hospitalName"
                value={doctorProfile.hospitalName}
                onChange={onDoctorProfileChange}
                placeholder="Where you primarily practice"
                error={touched.doctor ? errors.docHospital : ""}
                disabled={loading}
              />
              <TextInput
                label="City *"
                name="city"
                value={doctorProfile.city}
                onChange={onDoctorProfileChange}
                placeholder="City"
                error={touched.doctor ? errors.docCity : ""}
                disabled={loading}
              />
              <TextInput
                label="Qualifications"
                name="qualification"
                value={doctorProfile.qualification}
                onChange={onDoctorProfileChange}
                placeholder="e.g. MBBS, MD"
                disabled={loading}
              />
              <TextInput
                label="Consultation fee (optional)"
                name="consultationFee"
                type="number"
                min={0}
                value={doctorProfile.consultationFee}
                onChange={onDoctorProfileChange}
                placeholder="Amount in your local currency"
                disabled={loading}
              />
            </div>
            <TextInput
              label="Languages (optional)"
              name="languages"
              value={doctorProfile.languages}
              onChange={onDoctorProfileChange}
              placeholder="Comma-separated, e.g. English, Hindi"
              disabled={loading}
            />
            <label className="block text-left">
              <span className="mb-1 block text-sm font-medium text-slate-700">About you (optional)</span>
              <textarea
                name="about"
                value={doctorProfile.about}
                onChange={onDoctorProfileChange}
                rows={3}
                disabled={loading}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                placeholder="Short bio for patients"
              />
            </label>
            <div className="text-xs font-semibold text-slate-600">Clinic (optional)</div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <TextInput
                label="Clinic name"
                name="clinicName"
                value={doctorProfile.clinicName}
                onChange={onDoctorProfileChange}
                disabled={loading}
              />
              <TextInput
                label="Clinic phone"
                name="clinicPhone"
                value={doctorProfile.clinicPhone}
                onChange={onDoctorProfileChange}
                disabled={loading}
              />
              <TextInput
                label="Clinic address"
                name="clinicAddress"
                value={doctorProfile.clinicAddress}
                onChange={onDoctorProfileChange}
                disabled={loading}
              />
            </div>
          </div>
        ) : null}

        {error ? (
          <Alert tone="error">{error}</Alert>
        ) : null}

        <Button type="submit" loading={loading} disabled={!canSubmit}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
