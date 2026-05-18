import { useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";

import { HomeSection } from "./sections/HomeSection.jsx";
import { StatsSection } from "./sections/StatsSection.jsx";
import { AnalyticsSection } from "./sections/AnalyticsSection.jsx";
import { ProfileSection } from "./sections/ProfileSection.jsx";
import { AvailabilitySection } from "./sections/AvailabilitySection.jsx";
import { PatientsSection } from "./sections/PatientsSection.jsx";
import { AppointmentsSection } from "./sections/AppointmentsSection.jsx";
import { RecordsSection } from "./sections/RecordsSection.jsx";
import { MessagingSection } from "./sections/MessagingSection.jsx";
import TelemedicineTestPage from "../pages/TelemedicineTestPage.jsx";
import JoinCallPage from "../pages/JoinCallPage.jsx";
import { QueueBoardSection } from "./sections/QueueBoardSection.jsx";

export default function DoctorDashboard() {
  const [targetChatUser, setTargetChatUser] = useState(null);
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleOpenChat = (u) => {
    setTargetChatUser(u);
    navigate("messaging");
  };

  return (
    <Routes>
      <Route index element={<Navigate to="home" replace />} />
      <Route path="home" element={<HomeSection />} />
      <Route path="stats" element={<StatsSection />} />
      <Route path="analytics" element={<AnalyticsSection />} />
      <Route path="profile" element={<ProfileSection />} />
      <Route path="availability" element={<AvailabilitySection />} />
      <Route path="patients" element={<PatientsSection onMessage={handleOpenChat} />} />
      <Route path="appointments" element={<AppointmentsSection onMessage={handleOpenChat} />} />
      <Route path="queue" element={<QueueBoardSection />} />
      <Route path="appointments/:id/join" element={<JoinCallPage role="doctor" />} />
      <Route path="records" element={<RecordsSection />} />
      <Route path="telemedicine/test" element={<TelemedicineTestPage />} />
      <Route path="messaging" element={
        <MessagingSection 
          initialUser={targetChatUser} 
          onClearInitial={() => setTargetChatUser(null)} 
        />
      } />
      <Route path="*" element={<Navigate to="/doctor/stats" replace />} />
    </Routes>
  );
}
