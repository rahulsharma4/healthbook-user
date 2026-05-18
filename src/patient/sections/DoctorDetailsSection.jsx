import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { DateTime } from "luxon";
import { Card, CardBody, CardHeader } from "../../components/Card.jsx";
import { Button } from "../../components/Button.jsx";
import { Loader } from "../../components/Loader.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { fetchDoctorAvailability, fetchDoctorPublicProfile, fetchDoctorReviews, createDoctorReview } from "../../services/patientApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";

function VerifiedPill() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-hb-success-border bg-hb-success-subtle px-2 py-0.5 text-[10px] font-extrabold uppercase text-hb-success">
      Verified
    </span>
  );
}

function slotsForSelectedDate(availability, bookDate) {
  if (!availability) return [];
  const overrides = Array.isArray(availability.dateOverrides) ? availability.dateOverrides : [];
  const o = overrides.find((x) => String(x?.date || "") === String(bookDate)) || null;
  if (o) {
    if (o.isOff) return [];
    return Array.isArray(o.slots) ? o.slots : [];
  }
  return Array.isArray(availability.slots) ? availability.slots : [];
}

function formatSlotLabel(slot) {
  const start = String(slot?.startTime ?? slot?.start ?? "");
  const end = String(slot?.endTime ?? slot?.end ?? "");
  const startDt = DateTime.fromFormat(start, "HH:mm");
  const endDt = DateTime.fromFormat(end, "HH:mm");
  if (!startDt.isValid) return start || "-";
  if (!endDt.isValid) return startDt.toFormat("hh:mm a");
  return `${startDt.toFormat("hh:mm a")}–${endDt.toFormat("hh:mm a")}`;
}

export function DoctorDetailsSection() {
  const { id } = useParams();
  const navigate = useNavigate();
  const doctorId = String(id ?? "").trim();
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: "" });
  const [reviewState, setReviewState] = useState({ saving: false, error: "", ok: "" });

  const profileQuery = useQuery({
    queryKey: ["doctorPublicProfile", doctorId],
    queryFn: () => fetchDoctorPublicProfile(doctorId),
    enabled: Boolean(doctorId),
    staleTime: 60 * 1000,
  });

  const availabilityQuery = useQuery({
    queryKey: ["doctorAvailability", doctorId],
    queryFn: () => fetchDoctorAvailability(doctorId),
    enabled: Boolean(doctorId),
    staleTime: 30 * 1000,
  });

  const reviewsQuery = useQuery({
    queryKey: ["doctorReviews", doctorId],
    queryFn: () => fetchDoctorReviews(doctorId),
    enabled: Boolean(doctorId),
    staleTime: 20 * 1000,
  });

  const p = profileQuery.data || null;
  const a = availabilityQuery.data || null;
  const reviewsData = reviewsQuery.data || { items: [], ratingAvg: 0, ratingCount: 0 };

  const bookDate = DateTime.now().toISODate();
  const todaySlots = useMemo(() => slotsForSelectedDate(a, bookDate).slice(0, 8), [a, bookDate]);

  const error =
    profileQuery.error ? parseApiError(profileQuery.error, "Failed to load doctor") :
    availabilityQuery.error ? parseApiError(availabilityQuery.error, "Failed to load availability") :
    reviewsQuery.error ? parseApiError(reviewsQuery.error, "Failed to load reviews") :
    "";

  const goBook = ({ date, slot } = {}) => {
    if (!p) return;
    navigate("/patient/appointments", {
      state: {
        preselectedDoctor: {
          userId: p.userId,
          name: p.name,
          specialization: p.specialization,
          hospitalName: p.hospitalName,
          city: p.city,
          experienceYears: p.experienceYears,
          consultationFee: p.consultationFee,
          profileImageUrl: p.profileImageUrl,
        },
        preselectedBookDate: date || undefined,
        preselectedSlot: slot || undefined,
      },
    });
  };

  if (profileQuery.isLoading) return <div className="py-16"><Loader label="Loading doctor..." /></div>;

  if (!p && !profileQuery.isLoading) {
    return <EmptyState title="Doctor not found" description="This profile may be unavailable." />;
  }

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Doctors"
        title={p?.name || "Doctor"}
        subtitle={`${p?.specialization || "Specialist"}${p?.city ? ` • ${p.city}` : ""}`}
        actions={(
          <div className="flex gap-2">
            <Button variant="outline" size="md" fullWidth={false} onClick={() => navigate(-1)}>
              Back
            </Button>
            <Button variant="secondary" size="md" fullWidth={false} onClick={() => goBook()}>
              Book appointment
            </Button>
          </div>
        )}
      />

      {error ? (
        <div className="rounded-lg border border-hb-danger-border bg-hb-danger-subtle p-3 text-sm font-medium text-hb-danger">{error}</div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <Card className="rounded-3xl lg:col-span-2">
          <CardHeader title="Profile" subtitle="Approved and verified doctor profile." />
          <CardBody>
            <div className="flex items-start gap-4">
              <div className="h-16 w-16 rounded-3xl bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                {p?.profileImageUrl ? (
                  <img src={p.profileImageUrl} alt={p.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="text-slate-600 font-extrabold text-xl">{p?.name?.[0]?.toUpperCase?.() || "D"}</div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <div className="text-lg font-extrabold text-slate-900 truncate">{p?.name || "-"}</div>
                  <VerifiedPill />
                </div>
                <div className="mt-1 text-sm text-slate-600">
                  {p?.qualification ? <span className="font-semibold text-slate-800">{p.qualification}</span> : null}
                  {p?.hospitalName ? <span> {p.qualification ? "• " : ""}{p.hospitalName}</span> : null}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="inline-flex items-center rounded-full bg-slate-50 border border-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                    Experience: {Number(p?.experienceYears ?? 0)}y
                  </span>
                  <span className="inline-flex items-center rounded-full bg-slate-50 border border-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                    Fee: {Number(p?.consultationFee ?? 0) ? `₹${Number(p.consultationFee)}` : "—"}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-hb-warning-border bg-hb-warning-subtle px-3 py-1 text-xs font-extrabold text-hb-warning">
                    {Number(p?.ratingCount ?? 0)
                      ? `${Number(p?.ratingAvg ?? 0).toFixed(1)} ★ (${Number(p?.ratingCount ?? 0)})`
                      : "New (no ratings)"}
                  </span>
                  {p?.registrationNumber ? (
                    <span className="inline-flex items-center rounded-full border border-hb-success-border bg-hb-success-subtle px-3 py-1 text-xs font-bold text-hb-success">
                      Reg#: {p.registrationNumber}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {p?.about ? (
              <div className="mt-6">
                <div className="text-xs font-bold text-slate-500 uppercase">About</div>
                <div className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{p.about}</div>
              </div>
            ) : null}

            {(p?.languages || []).length ? (
              <div className="mt-6">
                <div className="text-xs font-bold text-slate-500 uppercase">Languages</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(p.languages || []).map((x) => (
                    <span key={x} className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700">
                      {x}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </CardBody>
        </Card>

        <Card className="rounded-3xl lg:sticky lg:top-24">
          <CardHeader title="Availability" subtitle={`Slots for today (${bookDate})`} />
          <CardBody>
            {availabilityQuery.isLoading ? <Loader label="Loading slots..." /> : null}
            {!availabilityQuery.isLoading && todaySlots.length === 0 ? (
              <div className="text-sm text-slate-500">No slots today. Try booking to see other dates.</div>
            ) : null}
            <div className="mt-2 grid grid-cols-2 gap-2">
              {todaySlots.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    goBook({
                      date: bookDate,
                      slot: {
                        startTime: s?.startTime ?? s?.start ?? "",
                        endTime: s?.endTime ?? s?.end ?? "",
                      },
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-extrabold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 transition"
                  title="Book this slot"
                >
                  {formatSlotLabel(s)}
                </button>
              ))}
            </div>

            <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
              <div className="text-xs font-bold text-slate-500 uppercase">Quick booking</div>
              <div className="mt-1 text-xs text-slate-600 leading-relaxed">
                Tap a slot above to prefill your booking. You can also pick another date and add pre‑visit notes.
              </div>
              <div className="mt-3 flex gap-2">
                <Button variant="primary" size="md" fullWidth onClick={() => goBook()}>
                  View all slots
                </Button>
              </div>
            </div>

            {p?.clinic?.name || p?.clinic?.address || p?.clinic?.phone ? (
              <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
                <div className="text-xs font-bold text-slate-500 uppercase">Clinic</div>
                <div className="mt-1 text-sm font-bold text-slate-900">{p?.clinic?.name || p?.hospitalName || "—"}</div>
                {p?.clinic?.address ? <div className="text-xs text-slate-600 mt-1">{p.clinic.address}</div> : null}
                {p?.clinic?.phone ? <div className="text-xs text-slate-600 mt-1">Phone: {p.clinic.phone}</div> : null}
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="rounded-3xl lg:col-span-2">
          <CardHeader
            title="Reviews"
            subtitle={Number(reviewsData.ratingCount ?? 0) ? `${Number(reviewsData.ratingAvg ?? 0).toFixed(1)} ★ • ${Number(reviewsData.ratingCount)} reviews` : "No reviews yet"}
          />
          <CardBody>
            {reviewsQuery.isLoading ? <Loader label="Loading reviews..." /> : null}
            {(reviewsData.items || []).length ? (
              <div className="space-y-3">
                {(reviewsData.items || []).map((r) => (
                  <div key={r.id} className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-extrabold text-slate-900 truncate">{r.patientDisplayName || "Patient"}</div>
                      <div className="text-xs font-extrabold text-hb-warning">{Number(r.rating)} ★</div>
                    </div>
                    {r.isVerifiedVisit ? (
                      <div className="mt-1 text-[10px] font-extrabold uppercase text-hb-success">Verified visit</div>
                    ) : null}
                    {r.comment ? <div className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{r.comment}</div> : null}
                    <div className="mt-2 text-[11px] text-slate-500">{r.createdAt ? new Date(r.createdAt).toLocaleString() : ""}</div>
                  </div>
                ))}
              </div>
            ) : (!reviewsQuery.isLoading ? (
              <div className="text-sm text-slate-500">No approved reviews yet.</div>
            ) : null)}
          </CardBody>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader title="Write a review" subtitle="Reviews are moderated before appearing publicly." />
          <CardBody>
            {reviewState.error ? (
              <div className="rounded-lg border border-hb-danger-border bg-hb-danger-subtle p-3 text-sm font-medium text-hb-danger">{reviewState.error}</div>
            ) : null}
            {reviewState.ok ? (
              <div className="rounded-lg border border-hb-success-border bg-hb-success-subtle p-3 text-sm font-medium text-hb-success">{reviewState.ok}</div>
            ) : null}

            <div className="space-y-3">
              <label className="block">
                <div className="text-xs font-bold text-slate-700 uppercase">Rating</div>
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm((s) => ({ ...s, rating: Number(e.target.value) }))}
                  disabled={reviewState.saving}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-semibold text-slate-800 focus:ring-4 focus:ring-indigo-100 outline-none focus:border-indigo-400 transition-all"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} ★</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <div className="text-xs font-bold text-slate-700 uppercase">Comment</div>
                <textarea
                  rows={4}
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm((s) => ({ ...s, comment: e.target.value }))}
                  disabled={reviewState.saving}
                  placeholder="Share your experience (optional)..."
                  className="mt-1 w-full rounded-2xl border border-slate-200 bg-white p-3 text-sm focus:ring-4 focus:ring-indigo-100 outline-none focus:border-indigo-400 transition-all"
                />
              </label>

              <Button
                variant="secondary"
                size="md"
                fullWidth
                loading={reviewState.saving}
                onClick={async () => {
                  setReviewState({ saving: true, error: "", ok: "" });
                  try {
                    await createDoctorReview(doctorId, { rating: reviewForm.rating, comment: reviewForm.comment });
                    setReviewForm({ rating: 5, comment: "" });
                    setReviewState({ saving: false, error: "", ok: "Review submitted for approval." });
                    reviewsQuery.refetch();
                  } catch (e) {
                    setReviewState({ saving: false, error: parseApiError(e, "Failed to submit review"), ok: "" });
                  }
                }}
              >
                Submit review
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    </PageContainer>
  );
}

