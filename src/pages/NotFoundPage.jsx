import { useNavigate } from "react-router-dom";
import { getNextjsLoginUrl } from "../utils/nextjsAuth.js";
import { PageContainer } from "../components/PageContainer.jsx";
import { SectionHeader } from "../components/SectionHeader.jsx";
import { Card, CardBody } from "../components/Card.jsx";
import { Button } from "../components/Button.jsx";

export default function NotFoundPage() {
  const signInHref = getNextjsLoginUrl();
  const navigate = useNavigate();
  return (
    <div className="hb-app-root px-4 py-10 sm:px-6">
      <PageContainer size="md" className="space-y-4">
        <Card className="rounded-3xl">
          <CardBody>
            <SectionHeader
              eyebrow="Error"
              title="Page not found"
              subtitle="That address is not valid, or you followed an outdated link."
            />

            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" fullWidth={false} onClick={() => navigate("/dashboard")}>
                Go to dashboard
              </Button>
              <a
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 h-10 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                href={signInHref}
              >
                Sign in
              </a>
            </div>
          </CardBody>
        </Card>
      </PageContainer>
    </div>
  );
}

