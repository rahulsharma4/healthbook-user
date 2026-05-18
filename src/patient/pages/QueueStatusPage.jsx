import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { AlertCircle } from "lucide-react";

import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Card, CardBody, CardHeader } from "../../components/Card.jsx";
import { Button } from "../../components/Button.jsx";
import { Loader } from "../../components/Loader.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { fetchMyQueueStatus } from "../../services/patientApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";

export default function QueueStatusPage() {
  const { id } = useParams();
  const apptId = String(id ?? "").trim();
  const navigate = useNavigate();

  const q = useQuery({
    queryKey: ["myQueueStatus", apptId],
    queryFn: () => fetchMyQueueStatus(apptId),
    enabled: Boolean(apptId),
    refetchInterval: 10_000,
  });

  const error = q.error ? parseApiError(q.error, "Failed to load queue status") : "";
  const data = q.data || null;

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Clinic"
        title="Queue status"
        subtitle="Track your token and estimated waiting time."
        actions={(
          <div className="flex gap-2">
            <Button variant="outline" size="md" fullWidth={false} onClick={() => navigate(-1)}>
              Back
            </Button>
          </div>
        )}
      />

      {error ? (
        <EmptyState
          variant="error"
          icon={AlertCircle}
          title="Couldn't load queue"
          description={error}
          action={<Button onClick={() => window.location.reload()}>Retry</Button>}
        />
      ) : null}

      {q.isLoading ? <Loader label="Loading queue..." /> : null}

      {!q.isLoading && !error && !data ? <EmptyState title="No data" description="Queue status is unavailable." /> : null}

      {data ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="rounded-3xl lg:col-span-2">
            <CardHeader title="Your token" subtitle="Show this at the clinic reception if needed." />
            <CardBody>
              <div className="flex items-end justify-between gap-4">
                <div className="text-4xl font-black text-slate-900">{data.queueToken ?? "—"}</div>
                <div className="text-right">
                  <div className="text-xs font-bold text-slate-500 uppercase">ETA</div>
                  <div className="mt-1 text-lg font-extrabold text-emerald-700">
                    {typeof data.etaMinutes === "number" ? `~${data.etaMinutes} min` : "—"}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {data.position ? `Position: ${data.position}` : ""}
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card className="rounded-3xl">
            <CardHeader title="Clinic tips" subtitle="Realistic guidance for walk-ins." />
            <CardBody>
              <ul className="text-sm text-slate-700 space-y-2 list-disc pl-5">
                <li>Reach 10–15 minutes early (ID + any reports).</li>
                <li>Keep your phone reachable for “Call next”.</li>
                <li>If you already checked-in, wait near the clinic desk.</li>
              </ul>
            </CardBody>
          </Card>
        </div>
      ) : null}
    </PageContainer>
  );
}

