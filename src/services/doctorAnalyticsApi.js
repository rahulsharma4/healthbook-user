import { api } from "./api.js";

export const fetchDoctorAnalytics = async (days = 30) => {
  const { data } = await api.get("/doctor/analytics", { params: { days } });
  return data;
};
