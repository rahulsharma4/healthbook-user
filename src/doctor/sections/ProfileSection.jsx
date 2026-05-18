import { useEffect, useState } from "react";
import { useAuth } from "../../context/useAuth.js";
import { disableMfa, enableMfa } from "../../services/authApi.js";
import { Loader } from "../../components/Loader.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { Modal } from "../../components/Modal.jsx";
import { UploadReportsSection } from "../../components/UploadReportsSection.jsx";
import {
  fetchDoctorProfile,
  updateDoctorProfile,
  uploadDoctorProfileImage,
  uploadDoctorSignature,
  uploadDoctorClinicStamp,
  fetchDoctorVerification,
  uploadDoctorVerificationDoc,
  submitDoctorVerification,
} from "../../services/doctorApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { User, Image as ImageIcon, FileSignature, Shield, Key, MapPin, Building, Phone, Briefcase, Zap, Plus } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext.jsx";
import { Card, CardHeader, CardBody } from "../../components/Card.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Tabs } from "../../components/Tabs.jsx";

export function ProfileSection() {
  const { t } = useLanguage();
  const [profile, setProfile] = useState(null);
  const [verification, setVerification] = useState(null);
  const [verificationState, setVerificationState] = useState({ loading: true, busy: false, error: "", ok: "" });
  const [profileForm, setProfileForm] = useState({
    specialization: "",
    experienceYears: "",
    qualification: "",
    hospitalName: "",
    city: "",
    consultationFee: "",
    languages: "",
    about: "",
    clinicName: "",
    clinicPhone: "",
    clinicAddress: "",
    registrationNumber: "",
  });
  const [profileState, setProfileState] = useState({ loading: true, saving: false, error: "", ok: "" });
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [signatureFile, setSignatureFile] = useState(null);

  const { user, updateUser } = useAuth();
  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaState, setMfaState] = useState({ saving: false, error: "", ok: "" });
  const [activeTab, setActiveTab] = useState("profile"); // profile | clinic | documents | security | reports

  useEffect(() => {
    let alive = true;
    (async () => {
      setProfileState((s) => ({ ...s, loading: true, error: "" }));
      try {
        const p = await fetchDoctorProfile();
        if (!alive) return;
        setProfile(p);
        try {
          const v = await fetchDoctorVerification();
          if (alive) setVerification(v);
        } catch {
          // ignore; not critical to render profile
        } finally {
          if (alive) setVerificationState((s) => ({ ...s, loading: false }));
        }
        setProfileForm({
          specialization: p?.specialization ?? "",
          experienceYears: p?.experienceYears != null ? String(p.experienceYears) : "",
          qualification: p?.qualification ?? "",
          hospitalName: p?.hospitalName ?? "",
          city: p?.city ?? "",
          consultationFee: p?.consultationFee != null ? String(p.consultationFee) : "",
          languages: Array.isArray(p?.languages) ? p.languages.join(", ") : p?.languages ?? "",
          about: p?.about ?? "",
          clinicName: p?.clinicName ?? "",
          clinicPhone: p?.clinicPhone ?? "",
          clinicAddress: p?.clinicAddress ?? "",
          registrationNumber: p?.registrationNumber ?? "",
        });
        setProfileState({ loading: false, saving: false, error: "", ok: "" });
      } catch (e) {
        if (!alive) return;
        setProfile(null);
        setProfileState({ loading: false, saving: false, error: parseApiError(e, "Failed to load profile"), ok: "" });
      }
    })();
    return () => { alive = false; };
  }, []);

  const uploadVerification = async (file) => {
    if (!file) return;
    setVerificationState({ loading: false, busy: true, error: "", ok: "" });
    try {
      const v = await uploadDoctorVerificationDoc(file);
      setVerification(v);
      setVerificationState({ loading: false, busy: false, error: "", ok: "Document uploaded." });
      setTimeout(() => setVerificationState((s) => ({ ...s, ok: "" })), 2500);
    } catch (e) {
      setVerificationState({ loading: false, busy: false, error: parseApiError(e, "Upload failed"), ok: "" });
    }
  };

  const submitVerification = async () => {
    setVerificationState({ loading: false, busy: true, error: "", ok: "" });
    try {
      const v = await submitDoctorVerification();
      setVerification(v);
      setVerificationState({ loading: false, busy: false, error: "", ok: "Submitted for review." });
      setTimeout(() => setVerificationState((s) => ({ ...s, ok: "" })), 2500);
    } catch (e) {
      setVerificationState({ loading: false, busy: false, error: parseApiError(e, "Submit failed"), ok: "" });
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileState({ loading: false, saving: true, error: "", ok: "" });
    try {
      const updated = await updateDoctorProfile({
        ...profileForm,
        experienceYears: profileForm.experienceYears ? Number(profileForm.experienceYears) : null,
        consultationFee: profileForm.consultationFee ? Number(profileForm.consultationFee) : null,
        languages: profileForm.languages.split(",").map(x => x.trim()).filter(Boolean),
      });
      setProfile(updated);
      setProfileState({ loading: false, saving: false, error: "", ok: "Profile saved successfully!" });
      setTimeout(() => setProfileState(s => ({...s, ok: ""})), 3000);
    } catch (e2) {
      setProfileState({ loading: false, saving: false, error: parseApiError(e2, "Update failed"), ok: "" });
    }
  };

  const uploadPhoto = async (file) => {
    try {
        const { profileImageUrl } = await uploadDoctorProfileImage(file);
        setProfile(p => ({ ...p, profileImageUrl }));
    } catch {}
  };

  const uploadSig = async (file) => {
    try {
        const { signatureUrl } = await uploadDoctorSignature(file);
        setProfile(p => ({ ...p, signatureUrl }));
    } catch {}
  };

  const uploadStamp = async (file) => {
    try {
      const { clinicStampUrl } = await uploadDoctorClinicStamp(file);
      setProfile((p) => ({ ...p, clinicStampUrl }));
    } catch {}
  };

  const submitMfaToggle = async (e) => {
    e.preventDefault();
    if (!mfaPassword) return;
    setMfaState({ saving: true, error: "", ok: "" });
    try {
      if (user?.mfaEnabled) {
        const res = await disableMfa(mfaPassword);
        updateUser?.((u) => ({ ...u, mfaEnabled: Boolean(res?.user?.mfaEnabled) }));
        setMfaPassword("");
        setMfaState({ saving: false, error: "", ok: "MFA Deactivated" });
      } else {
        const res = await enableMfa(mfaPassword);
        updateUser?.((u) => ({ ...u, mfaEnabled: Boolean(res?.user?.mfaEnabled) }));
        setMfaPassword("");
        setMfaState({ saving: false, error: "", ok: "MFA Activated" });
      }
    } catch (err) {
      setMfaState({ saving: false, error: parseApiError(err), ok: "" });
    }
  };

  if (profileState.loading) return <div className="py-20 flex justify-center"><Loader label="Loading profile..." /></div>;

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Profile"
        title="Professional Information"
        subtitle="Keep your clinic details up to date for patients."
        actions={(
          <Button
            onClick={saveProfile}
            disabled={profileState.saving}
            loading={profileState.saving}
            fullWidth={false}
          >
            Save Profile
          </Button>
        )}
      />

      <Tabs
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { key: "profile", label: "Profile", badge: 0 },
          { key: "clinic", label: "Clinic", badge: 0 },
          { key: "documents", label: "Documents", badge: 0 },
          { key: "security", label: "Security", badge: 0 },
          { key: "reports", label: "Reports", badge: 0 },
        ]}
      />

       {profileState.error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{profileState.error}</div>}
       {profileState.ok && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">{profileState.ok}</div>}

       <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
             {/* Professional Details */}
             {activeTab === "profile" ? (
             <Card>
                <CardHeader
                  title="Professional Details"
                  subtitle="Your public directory information"
                  actions={<div className="rounded-xl border border-violet-100 bg-violet-50 p-2 text-violet-800"><User className="h-4 w-4" /></div>}
                />
                <CardBody>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                   <TextInput label="Specialization" value={profileForm.specialization} onChange={e => setProfileForm({...profileForm, specialization: e.target.value})} placeholder="e.g. Cardiologist" />
                   <TextInput label="Experience (Years)" type="number" value={profileForm.experienceYears} onChange={e => setProfileForm({...profileForm, experienceYears: e.target.value})} />
                   <TextInput label="Qualification" value={profileForm.qualification} onChange={e => setProfileForm({...profileForm, qualification: e.target.value})} />
                   <TextInput label="Hospital Name" value={profileForm.hospitalName} onChange={e => setProfileForm({...profileForm, hospitalName: e.target.value})} />
                   <TextInput label="Consultation Fee (₹)" type="number" value={profileForm.consultationFee} onChange={e => setProfileForm({...profileForm, consultationFee: e.target.value})} />
                   <TextInput label="City" value={profileForm.city} onChange={e => setProfileForm({...profileForm, city: e.target.value})} />
                </div>

                <div className="mt-4">
                  <TextInput
                    label="Registration number"
                    value={profileForm.registrationNumber}
                    onChange={(e) => setProfileForm({ ...profileForm, registrationNumber: e.target.value })}
                    placeholder="e.g. MCI-12345 / DMC-xxxx"
                  />
                </div>
                
                <div className="mt-4">
                   <TextInput label="Languages" value={profileForm.languages} onChange={e => setProfileForm({...profileForm, languages: e.target.value})} placeholder="English, Hindi, etc." />
                </div>

                <div className="mt-4 space-y-1.5">
                   <label className="text-sm font-medium text-slate-700">About</label>
                   <textarea 
                     value={profileForm.about} 
                     onChange={e => setProfileForm({...profileForm, about: e.target.value})}
                     className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm text-slate-800 focus:border-violet-500 focus:bg-white outline-none transition-all duration-300 min-h-[120px] placeholder:text-slate-400"
                     placeholder="Tell about your experience..."
                   />
                </div>
                </CardBody>
             </Card>
             ) : null}

             {/* Clinic Details */}
             {activeTab === "clinic" ? (
             <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm">
                <div className="flex items-center gap-3 mb-5">
                   <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                      <Building className="w-4 h-4" />
                   </div>
                   <div>
                      <h4 className="text-sm font-semibold text-slate-900">Clinic Information</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Your practice location details</p>
                   </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                   <TextInput label="Clinic Name" value={profileForm.clinicName} onChange={e => setProfileForm({...profileForm, clinicName: e.target.value})} />
                   <TextInput label="Phone Number" value={profileForm.clinicPhone} onChange={e => setProfileForm({...profileForm, clinicPhone: e.target.value})} />
                </div>
                <div className="mt-4">
                   <TextInput label="Full Address" value={profileForm.clinicAddress} onChange={e => setProfileForm({...profileForm, clinicAddress: e.target.value})} />
                </div>
             </div>
             ) : null}
          </div>

          <div className="space-y-5">
             {/* Photo & Signature Upload */}
             {activeTab === "documents" ? (
             <div className="hb-premium-panel rounded-3xl p-5 text-white space-y-5">
                <h4 className="text-xs font-semibold uppercase tracking-wide pb-3 border-b border-white/10 text-white">Documents</h4>
                
                {/* Profile Photo */}
                <div className="space-y-2">
                   <span className="text-xs font-medium text-white/60">Profile Photo</span>
                   <div 
                     className="h-40 w-full rounded-xl bg-white/5 border-2 border-dashed border-white/20 flex flex-col items-center justify-center relative overflow-hidden group cursor-pointer hover:border-indigo-400 hover:bg-white/10 transition-all duration-300"
                     onClick={() => document.getElementById('photo-up').click()}
                   >
                      {profile?.profileImageUrl ? (
                         <img src={profile.profileImageUrl} className="h-full w-full object-cover transition-all duration-500 group-hover:scale-105 group-hover:opacity-50" />
                      ) : (
                         <div className="text-center">
                            <ImageIcon className="w-8 h-8 text-white/20 mx-auto mb-2" />
                            <span className="text-xs text-white/30">Upload photo</span>
                         </div>
                      )}
                      <input id="photo-up" type="file" hidden accept="image/*" onChange={e => uploadPhoto(e.target.files?.[0])} />
                      <div className="absolute inset-0 bg-indigo-600/80 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-300">
                         <Plus className="w-8 h-8 text-white" />
                      </div>
                   </div>
                </div>

                {/* Signature */}
                <div className="space-y-2">
                   <span className="text-xs font-medium text-white/60">Digital Signature</span>
                   <div 
                     className="h-28 w-full rounded-xl bg-white border border-slate-200 flex items-center justify-center group cursor-pointer relative overflow-hidden hover:shadow-md transition-all duration-300"
                     onClick={() => document.getElementById('sig-up').click()}
                   >
                      {profile?.signatureUrl ? (
                         <img src={profile.signatureUrl} className="h-full object-contain p-4 transition-all duration-300 group-hover:blur-sm" />
                      ) : (
                         <div className="text-center">
                            <FileSignature className="w-7 h-7 text-slate-200 mx-auto" />
                            <span className="text-[10px] text-slate-400 mt-1 block">Upload Signature</span>
                         </div>
                      )}
                      <input id="sig-up" type="file" hidden onChange={e => uploadSig(e.target.files?.[0])} />
                      <div className="absolute inset-0 bg-indigo-50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-300">
                         <Zap className="w-6 h-6 text-indigo-700" />
                      </div>
                   </div>
                </div>

                {/* Clinic Stamp */}
                <div className="space-y-2">
                   <span className="text-xs font-medium text-white/60">Clinic Stamp</span>
                   <div
                     className="h-28 w-full rounded-xl bg-white border border-slate-200 flex items-center justify-center group cursor-pointer relative overflow-hidden hover:shadow-md transition-all duration-300"
                     onClick={() => document.getElementById("stamp-up").click()}
                   >
                      {profile?.clinicStampUrl ? (
                         <img src={profile.clinicStampUrl} className="h-full object-contain p-4 transition-all duration-300 group-hover:blur-sm" />
                      ) : (
                         <div className="text-center">
                            <FileSignature className="w-7 h-7 text-slate-200 mx-auto" />
                            <span className="text-[10px] text-slate-400 mt-1 block">Upload Stamp</span>
                         </div>
                      )}
                      <input id="stamp-up" type="file" hidden accept="image/*" onChange={(e) => uploadStamp(e.target.files?.[0])} />
                      <div className="absolute inset-0 bg-indigo-50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-300">
                         <Zap className="w-6 h-6 text-indigo-700" />
                      </div>
                   </div>
                </div>

                {/* Verification documents */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-white/80 uppercase tracking-wide">Verification</div>
                      <div className="mt-1 text-[11px] text-white/60">
                        Status: <span className="font-bold text-white/90">{verification?.status || profile?.status || "draft"}</span>
                      </div>
                      {verification?.rejectionReason ? (
                        <div className="mt-1 text-[11px] text-rose-200">
                          Rejected: {verification.rejectionReason}
                        </div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => document.getElementById("verify-up").click()}
                      className="rounded-xl border border-white/20 bg-white/10 px-3 h-9 inline-flex items-center text-[11px] font-black uppercase tracking-widest text-white hover:bg-white/15 disabled:opacity-60"
                      disabled={verificationState.busy}
                    >
                      Upload
                    </button>
                    <input
                      id="verify-up"
                      type="file"
                      hidden
                      accept="image/*,application/pdf"
                      onChange={(e) => uploadVerification(e.target.files?.[0])}
                    />
                  </div>

                  {verificationState.error ? (
                    <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-200">
                      {verificationState.error}
                    </div>
                  ) : null}
                  {verificationState.ok ? (
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-200">
                      {verificationState.ok}
                    </div>
                  ) : null}

                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <div className="text-[11px] font-black uppercase tracking-widest text-white/60">Uploaded documents</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(verification?.documents || []).slice(0, 6).map((d) => (
                        <a
                          key={d.publicId || d.url}
                          href={d.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-white/90 hover:bg-white/15"
                          title={d.originalName || ""}
                        >
                          {d.originalName ? String(d.originalName).slice(0, 18) : "Document"}
                        </a>
                      ))}
                      {Array.isArray(verification?.documents) && verification.documents.length === 0 ? (
                        <div className="text-[11px] text-white/40">No documents yet.</div>
                      ) : null}
                    </div>
                    <div className="mt-3 flex justify-end">
                      <Button
                        variant="primary"
                        fullWidth={false}
                        disabled={verificationState.busy || !(verification?.documents?.length > 0) || verification?.status === "submitted"}
                        loading={verificationState.busy}
                        onClick={submitVerification}
                      >
                        Submit for review
                      </Button>
                    </div>
                  </div>
                </div>

             </div>
             ) : null}

             {activeTab === "security" ? (
               <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm">
                 <div className="text-[11px] font-black uppercase tracking-widest text-slate-400">Security</div>
                 <div className="mt-2 text-sm font-semibold text-slate-900">Multi‑Factor Auth</div>
                 <div className="mt-1 text-xs text-slate-500">Add an extra layer of protection to your account.</div>

                 <div className="mt-4 space-y-2">
                   <TextInput
                     label="Password"
                     type="password"
                     value={mfaPassword}
                     onChange={(e) => setMfaPassword(e.target.value)}
                     placeholder="Enter password..."
                   />
                   <Button
                     variant={user?.mfaEnabled ? "danger" : "primary"}
                     onClick={submitMfaToggle}
                     disabled={mfaState.saving}
                     loading={mfaState.saving}
                   >
                     {user?.mfaEnabled ? "Disable MFA" : "Enable MFA"}
                   </Button>
                   {mfaState.ok ? <div className="text-xs text-emerald-700 font-semibold">{mfaState.ok}</div> : null}
                   {mfaState.error ? <div className="text-xs text-rose-700 font-semibold">{mfaState.error}</div> : null}
                 </div>
               </div>
             ) : null}

             {activeTab === "reports" ? <UploadReportsSection roleTitle="Clinician" /> : null}
          </div>
       </div>
    </PageContainer>
  );
}
