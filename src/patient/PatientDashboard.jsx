import { useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";

import { HomeSection } from "./sections/HomeSection.jsx";
import { ProfileSection } from "./sections/ProfileSection.jsx";
import { RecordsSection } from "./sections/RecordsSection.jsx";
import { AppointmentsSection } from "./sections/AppointmentsSection.jsx";
import { DoctorsSection } from "./sections/DoctorsSection.jsx";
import { DoctorDetailsSection } from "./sections/DoctorDetailsSection.jsx";
import { AccessSection } from "./sections/AccessSection.jsx";
import { AccessHistorySection } from "./sections/AccessHistorySection.jsx";
import { NotificationsSection } from "./sections/NotificationsSection.jsx";
import { MessagingSection } from "./sections/MessagingSection.jsx";
import { FamilySection } from "./sections/FamilySection.jsx";
import { CarePlansSection } from "./sections/CarePlansSection.jsx";
import TelemedicineTestPage from "../pages/TelemedicineTestPage.jsx";
import JoinCallPage from "../pages/JoinCallPage.jsx";
import QueueStatusPage from "./pages/QueueStatusPage.jsx";

export default function PatientDashboard() {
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
      <Route path="profile" element={<ProfileSection />} />
      <Route path="records" element={<RecordsSection />} />
      <Route path="appointments" element={<AppointmentsSection onMessage={handleOpenChat} />} />
      <Route path="queue/:id" element={<QueueStatusPage />} />
      <Route path="appointments/:id/join" element={<JoinCallPage role="patient" />} />
      <Route path="care-plans" element={<CarePlansSection />} />
      <Route path="family" element={<FamilySection />} />
      <Route path="telemedicine/test" element={<TelemedicineTestPage />} />
      <Route path="doctors" element={<DoctorsSection />} />
      <Route path="doctors/:id" element={<DoctorDetailsSection />} />
      <Route path="access" element={<AccessSection onMessage={handleOpenChat} />} />
      <Route path="access-history" element={<AccessHistorySection />} />
      <Route path="notifications" element={<NotificationsSection />} />
      <Route path="messaging" element={
        <MessagingSection 
          initialUser={targetChatUser} 
          onClearInitial={() => setTargetChatUser(null)} 
        />
      } />
    </Routes>
  );
}
