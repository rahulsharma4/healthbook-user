import { useMemo, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Video, PhoneOff } from "lucide-react";

import { PageContainer } from "../components/PageContainer.jsx";
import { SectionHeader } from "../components/SectionHeader.jsx";
import { Button } from "../components/Button.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";
import { fetchAppointmentById as fetchPatientAppointmentById } from "../services/patientApi.js";
import { fetchAppointmentById as fetchDoctorAppointmentById } from "../services/doctorApi.js";

async function loadAppointmentForRole({ role, appointmentId }) {
  if (role === "doctor") return await fetchDoctorAppointmentById(appointmentId);
  return await fetchPatientAppointmentById(appointmentId);
}

export default function JoinCallPage({ role = "patient" }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const apptQuery = useQuery({
    queryKey: ["joinCallAppt", role, id],
    queryFn: () => loadAppointmentForRole({ role, appointmentId: id }),
  });

  const appt = apptQuery.data;
  const meetingLink = String(appt?.meetingLink || "").trim();
  const canJoinNow = Boolean(appt?.canJoinNow);

  const title = useMemo(() => {
    const name = String(appt?.doctorName || "Doctor").trim();
    return `Video call with Dr. ${name}`;
  }, [appt?.doctorName]);

  // Handle Jitsi Meet iframe postMessage events (e.g. when user clicks the Hangup / X button inside Jitsi)
  useEffect(() => {
    const handleMessage = (event) => {
      const data = event.data;
      if (!data) return;
      const type = String(data.type || data.event || data.messageType || "").trim();
      if (
        type === "readyToClose" ||
        type === "videoConferenceLeft" ||
        type === "hangup" ||
        type === "conference-left" ||
        type === "bye"
      ) {
        const back = location?.state?.from || (role === "doctor" ? "/doctor/appointments" : "/patient/appointments");
        navigate(back);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [navigate, location, role]);

  const onLeaveCall = () => {
    const back = location?.state?.from || (role === "doctor" ? "/doctor/appointments" : "/patient/appointments");
    navigate(back);
  };

  if (apptQuery.isLoading) {
    return (
      <PageContainer>
        <SectionHeader title="Joining call" subtitle="Loading appointment details..." />
      </PageContainer>
    );
  }

  if (apptQuery.error) {
    return (
      <PageContainer>
        <SectionHeader title="Join call" subtitle="Couldn’t load appointment." />
        <EmptyState variant="error" title="Error" description={parseApiError(apptQuery.error)} />
      </PageContainer>
    );
  }

  if (!appt) {
    return (
      <PageContainer>
        <SectionHeader title="Join call" subtitle="Appointment not found." />
        <EmptyState title="Not found" description="You may not have access to this appointment, or it no longer exists." />
      </PageContainer>
    );
  }

  if (!meetingLink) {
    return (
      <PageContainer>
        <SectionHeader title="Join call" subtitle="This appointment has no meeting link." />
        <EmptyState title="No meeting link" description="Ask the doctor to confirm the appointment (online) to get a link." />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <SectionHeader title={title} subtitle={canJoinNow ? "You can join now." : "Join opens near appointment time."} />

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-base font-black text-slate-900">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Video className="h-5 w-5" />
            </div>
            <span>In-app Consultation Call</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              fullWidth={false}
              className="h-10 px-4 text-xs font-black shadow-sm"
              onClick={() => window.open(meetingLink, "_blank", "noreferrer")}
            >
              <ExternalLink className="h-4 w-4 mr-1.5" /> Open in new tab
            </Button>
            <button
              type="button"
              onClick={onLeaveCall}
              className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-black text-white hover:bg-rose-700 shadow-sm hover:shadow transition-all"
            >
              <PhoneOff className="h-4 w-4" />
              <span>Leave / End Call</span>
            </button>
          </div>
        </div>

        {!canJoinNow ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900">
            ⚠️ Join is disabled until the allowed time window. If you need to test devices, open the pre-call test.
          </div>
        ) : null}

        <div className="aspect-video w-full overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 shadow-inner relative">
          <iframe
            title="HealthBook call"
            src={meetingLink}
            allow="camera; microphone; fullscreen; display-capture"
            className="h-full w-full absolute inset-0"
          />
        </div>
      </div>
    </PageContainer>
  );
}
