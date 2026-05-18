import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { Card, CardBody, CardHeader } from "../../components/Card.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { Loader } from "../../components/Loader.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { BottomSheet } from "../../components/BottomSheet.jsx";
import { fetchDoctorDirectoryFacets, searchDoctors } from "../../services/patientApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { useLanguage } from "../../context/LanguageContext.jsx";

function Select({ label, value, onChange, children }) {
  return (
    <label className="block">
      <div className="text-xs font-bold text-slate-700 uppercase">{label}</div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-semibold text-slate-800 focus:ring-4 focus:ring-indigo-100 outline-none focus:border-indigo-400 transition-all"
      >
        {children}
      </select>
    </label>
  );
}

function DoctorDirectoryFilters({ filters, setFilters, facets, t, includeSearch = true }) {
  return (
    <>
      {includeSearch ? (
        <TextInput
          label="Search"
          placeholder="Type doctor name..."
          value={filters.search}
          onChange={(e) => setFilters((s) => ({ ...s, search: e.target.value }))}
        />
      ) : null}

      <Select
        label={t("specialization")}
        value={filters.specialization}
        onChange={(v) => setFilters((s) => ({ ...s, specialization: v }))}
      >
        <option value="">All</option>
        {(facets.specializations || []).map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Select>

      <Select label={t("city")} value={filters.city} onChange={(v) => setFilters((s) => ({ ...s, city: v }))}>
        <option value="">All</option>
        {(facets.cities || []).map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Select>

      <Select label={t("hospital")} value={filters.hospital} onChange={(v) => setFilters((s) => ({ ...s, hospital: v }))}>
        <option value="">All</option>
        {(facets.hospitals || []).map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Select>

      <Select label="Language" value={filters.language} onChange={(v) => setFilters((s) => ({ ...s, language: v }))}>
        <option value="">All</option>
        {(facets.languages || []).map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Select>

      <Select label="Visit type" value={filters.visitType} onChange={(v) => setFilters((s) => ({ ...s, visitType: v }))}>
        <option value="">Any</option>
        <option value="online">Online</option>
        <option value="in_person">In-person</option>
      </Select>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput
          label="Fee min"
          placeholder="0"
          value={filters.feeMin}
          onChange={(e) => setFilters((s) => ({ ...s, feeMin: e.target.value }))}
        />
        <TextInput
          label="Fee max"
          placeholder="1000"
          value={filters.feeMax}
          onChange={(e) => setFilters((s) => ({ ...s, feeMax: e.target.value }))}
        />
      </div>

      <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        <input
          type="checkbox"
          checked={Boolean(filters.withNextAvailable)}
          onChange={(e) => setFilters((s) => ({ ...s, withNextAvailable: e.target.checked }))}
        />
        <span className="text-xs font-bold text-slate-700">Only show doctors with next available</span>
      </label>

      <Select label="Sort" value={filters.sort} onChange={(v) => setFilters((s) => ({ ...s, sort: v }))}>
        <option value="experience">Experience</option>
        <option value="fee">Fee</option>
      </Select>

      <div className="flex flex-wrap items-end gap-3">
        <Button variant="secondary" size="md" fullWidth={false} onClick={() => setFilters((s) => ({ ...s, order: s.order === "asc" ? "desc" : "asc" }))}>
          Order: {filters.order.toUpperCase()}
        </Button>
        <Button
          variant="outline"
          size="md"
          fullWidth={false}
          onClick={() =>
            setFilters({
              search: "",
              specialization: "",
              city: "",
              hospital: "",
              language: "",
              visitType: "",
              feeMin: "",
              feeMax: "",
              withNextAvailable: true,
              sort: "experience",
              order: "desc",
            })
          }
        >
          Reset
        </Button>
      </div>
    </>
  );
}

function DoctorCard({ d, onBook, onOpen }) {
  const name = d?.name || d?.user?.name || "Doctor";
  const spec = String(d?.specialization || "").trim();
  const hosp = String(d?.hospitalName || "").trim();
  const city = String(d?.city || "").trim();
  const exp = Number(d?.experienceYears ?? 0);
  const fee = Number(d?.consultationFee ?? 0);
  const ratingAvg = Number(d?.ratingAvg ?? 0);
  const ratingCount = Number(d?.ratingCount ?? 0);
  const img = String(d?.profileImageUrl || "").trim();
  const nextIso = String(d?.nextAvailable?.nextSlotStartIso || "").trim();
  const nextLabel = nextIso ? new Date(nextIso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
  const mapsQuery = String(d?.clinic?.address || d?.address || "").trim()
    ? encodeURIComponent(
        `${String(d?.clinic?.name || d?.hospitalName || name)} ${String(d?.clinic?.address || "")} ${String(d?.clinic?.city || d?.city || "")}`,
      )
    : "";

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-[transform,box-shadow] hover:shadow-md active:scale-[0.995] flex gap-4">
      <div className="h-14 w-14 shrink-0 rounded-2xl bg-slate-100 overflow-hidden flex items-center justify-center">
        {img ? (
          <img src={img} alt={name} className="h-full w-full object-cover" />
        ) : (
          <div className="text-slate-600 font-extrabold">{name?.[0]?.toUpperCase?.() || "D"}</div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => onOpen?.(d)}
                className="text-left text-sm font-extrabold text-slate-900 truncate hover:underline underline-offset-2"
                title="View profile"
              >
                {name}
              </button>
              <span className="inline-flex items-center gap-1 rounded-full border border-hb-success-border bg-hb-success-subtle px-2 py-0.5 text-[10px] font-extrabold uppercase text-hb-success">
                Verified
              </span>
            </div>
            <div className="mt-1 text-[10px] text-slate-500 uppercase font-semibold truncate">
              {spec || "Specialist"}{hosp ? ` • ${hosp}` : ""}{city ? ` • ${city}` : ""}
            </div>
            {nextLabel ? (
              <div className="mt-2 text-[11px] font-bold text-emerald-700">
                Next available: <span className="text-slate-700">{nextLabel}</span>
              </div>
            ) : null}
            {mapsQuery ? (
              <div className="mt-2">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-bold text-indigo-700 underline underline-offset-2 hover:text-indigo-800"
                >
                  Open in Google Maps
                </a>
              </div>
            ) : null}
          </div>
          <div className="shrink-0 text-right">
            <div className="text-xs font-bold text-slate-700">{exp}y exp</div>
            <div className="mt-1 text-[11px] font-extrabold text-slate-700">
              {ratingCount ? `${ratingAvg.toFixed(1)} ★` : "New"}
              {ratingCount ? <span className="text-slate-400 font-semibold"> ({ratingCount})</span> : null}
            </div>
            <div className="mt-1 inline-flex items-center rounded-full bg-slate-50 border border-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-700">
              {fee ? `₹${fee}` : "Fee —"}
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-end">
          <Button variant="secondary" size="md" fullWidth={false} onClick={() => onBook(d)}>
            Book appointment
          </Button>
        </div>
      </div>
    </div>
  );
}

export function DoctorsSection() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);

  const [filters, setFilters] = useState({
    search: "",
    specialization: "",
    city: "",
    hospital: "",
    language: "",
    visitType: "",
    feeMin: "",
    feeMax: "",
    withNextAvailable: true,
    sort: "experience",
    order: "desc",
  });
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(filters.search), 300);
    return () => clearTimeout(id);
  }, [filters.search]);

  const facetsQuery = useQuery({
    queryKey: ["doctorDirectoryFacets"],
    queryFn: fetchDoctorDirectoryFacets,
    staleTime: 5 * 60 * 1000,
  });

  const listQuery = useQuery({
    queryKey: ["doctorDirectory", { ...filters, search: debouncedSearch }],
    queryFn: () =>
      searchDoctors({
        search: debouncedSearch,
        specialization: filters.specialization || undefined,
        city: filters.city || undefined,
        hospital: filters.hospital || undefined,
        language: filters.language || undefined,
        visitType: filters.visitType || undefined,
        feeMin: filters.feeMin || undefined,
        feeMax: filters.feeMax || undefined,
        withNextAvailable: Boolean(filters.withNextAvailable),
        sort: filters.sort,
        order: filters.order,
        limit: 24,
      }),
    staleTime: 20 * 1000,
  });

  const items = useMemo(() => (Array.isArray(listQuery.data) ? listQuery.data : []), [listQuery.data]);
  const visibleItems = useMemo(() => {
    if (!filters.withNextAvailable) return items;
    return items.filter((d) => Boolean(d?.nextAvailable?.nextSlotStartIso));
  }, [items, filters.withNextAvailable]);
  const facets = facetsQuery.data || { specializations: [], cities: [], hospitals: [] };

  const onBook = (doctor) => {
    navigate("/patient/appointments", { state: { preselectedDoctor: doctor } });
  };
  const onOpen = (doctor) => {
    const id = doctor?.userId || doctor?.id || "";
    if (!id) return;
    navigate(`/patient/doctors/${encodeURIComponent(String(id))}`);
  };

  const loading = facetsQuery.isLoading || listQuery.isLoading;
  const error =
    facetsQuery.error ? parseApiError(facetsQuery.error, "Failed to load filters") :
    listQuery.error ? parseApiError(listQuery.error, "Failed to load doctors") :
    "";

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow={t("doctors")}
        title={t("topDoctors")}
        subtitle="Browse approved doctors (verified) and book appointments in one click."
      />

      {error ? (
        <EmptyState
          variant="error"
          icon={AlertCircle}
          title="Couldn't load doctors"
          description={error}
          action={
            <Button
              onClick={() => {
                void qc.invalidateQueries({ queryKey: ["doctorDirectoryFacets"] });
                void qc.invalidateQueries({ queryKey: ["doctorDirectory"] });
              }}
            >
              Retry
            </Button>
          }
        />
      ) : null}

      <Card className="rounded-3xl">
        <CardHeader title="Find a doctor" subtitle="Filter by specialization/city/hospital, or search by name." />
        <CardBody>
          <div className="space-y-4">
            <div className="flex gap-2 md:hidden">
              <div className="min-w-0 flex-1">
                <TextInput
                  label={null}
                  placeholder="Search doctors…"
                  value={filters.search}
                  onChange={(e) => setFilters((s) => ({ ...s, search: e.target.value }))}
                />
              </div>
              <div className="flex shrink-0 items-end">
                <Button variant="secondary" size="md" fullWidth={false} type="button" onClick={() => setFiltersSheetOpen(true)}>
                  Filters
                </Button>
              </div>
            </div>

            <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-4">
              <DoctorDirectoryFilters filters={filters} setFilters={setFilters} facets={facets} t={t} includeSearch />
            </div>
          </div>
        </CardBody>
      </Card>

      <BottomSheet
        isOpen={filtersSheetOpen}
        onClose={() => setFiltersSheetOpen(false)}
        title="Filters"
        footer={
          <div className="flex gap-2">
            <Button
              variant="outline"
              fullWidth={false}
              className="min-w-0 flex-1"
              type="button"
              onClick={() =>
                setFilters({
                  search: "",
                  specialization: "",
                  city: "",
                  hospital: "",
                  language: "",
                  visitType: "",
                  feeMin: "",
                  feeMax: "",
                  withNextAvailable: true,
                  sort: "experience",
                  order: "desc",
                })
              }
            >
              Reset
            </Button>
            <Button fullWidth={false} className="min-w-0 flex-1" type="button" onClick={() => setFiltersSheetOpen(false)}>
              Done
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <DoctorDirectoryFilters filters={filters} setFilters={setFilters} facets={facets} t={t} includeSearch={false} />
        </div>
      </BottomSheet>

      {loading ? <Loader label="Loading doctors..." /> : null}

      {!loading && visibleItems.length === 0 ? (
        <EmptyState title="No doctors found" description="Try adjusting filters or search." />
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleItems.map((d) => (
          <DoctorCard key={d.userId || d.id} d={d} onBook={onBook} onOpen={onOpen} />
        ))}
      </div>
    </PageContainer>
  );
}

