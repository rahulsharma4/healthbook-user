import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";

import { Loader } from "../../components/Loader.jsx";
import { Button } from "../../components/Button.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { fetchPatientAccessLogs } from "../../services/patientApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";

function formatTs(ts) {
  try {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? String(ts || "") : d.toLocaleString();
  } catch {
    return String(ts || "");
  }
}

function actionLabel(a) {
  const v = String(a || "").toLowerCase();
  if (v === "edit") return { text: "Edited/created record", tone: "amber" };
  return { text: "Viewed records", tone: "indigo" };
}

function TonePill({ tone, children }) {
  const cls =
    tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : "border-indigo-200 bg-indigo-50 text-indigo-900";
  return <span className={["inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold", cls].join(" ")}>{children}</span>;
}

export function AccessHistorySection() {
  const [limit] = useState(50);

  const logsQuery = useInfiniteQuery({
    queryKey: ["patientAccessLogs", { limit }],
    initialPageParam: null,
    queryFn: async ({ pageParam }) => fetchPatientAccessLogs({ cursor: pageParam || undefined, limit }),
    getNextPageParam: (last) => (last?.hasMore && last?.nextCursor ? last.nextCursor : undefined),
  });

  const items = useMemo(() => (logsQuery.data?.pages ?? []).flatMap((p) => p?.items ?? []), [logsQuery.data?.pages]);

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Access History"
        title="Doctor Access Logs"
        subtitle="See which doctors accessed your data."
      />

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Access History</h2>
          <p className="mt-0.5 text-sm text-slate-500">See which doctors accessed your data.</p>
        </div>
      </div>

      {logsQuery.isLoading && !logsQuery.data ? <Loader label="Loading access history..." /> : null}
      {logsQuery.error ? (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {parseApiError(logsQuery.error, "Failed to load access history")}
        </div>
      ) : null}

      {!logsQuery.error ? (
        <div className="mt-4 space-y-3">
          {items.map((x) => {
            const a = actionLabel(x.action);
            return (
              <div key={x.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{x.doctorName || "Doctor"}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{formatTs(x.timestamp)}</div>
                  </div>
                  <TonePill tone={a.tone}>{a.text}</TonePill>
                </div>
              </div>
            );
          })}
          {items.length === 0 && !logsQuery.isLoading ? <div className="text-sm text-slate-600">No access events yet.</div> : null}
          {logsQuery.hasNextPage ? (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="ghost"
                loading={logsQuery.isFetchingNextPage}
                onClick={() => logsQuery.fetchNextPage()}
              >
                Load more
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      </div>
    </PageContainer>
  );
}
