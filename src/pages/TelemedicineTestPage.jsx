import { useEffect, useMemo, useState } from "react";
import { Mic, Video, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";

import { PageContainer } from "../components/PageContainer.jsx";
import { SectionHeader } from "../components/SectionHeader.jsx";
import { Button } from "../components/Button.jsx";

async function listDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return {
    audioInputs: devices.filter((d) => d.kind === "audioinput"),
    videoInputs: devices.filter((d) => d.kind === "videoinput"),
    audioOutputs: devices.filter((d) => d.kind === "audiooutput"),
  };
}

export default function TelemedicineTestPage() {
  const [state, setState] = useState({ running: false, ok: false, error: "", details: null });
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const run = async () => {
    setState({ running: true, ok: false, error: "", details: null });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Your browser doesn't support camera/microphone access.");

      const start = performance.now();
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      const elapsedMs = Math.round(performance.now() - start);

      // stop tracks quickly (we just wanted a permission test)
      stream.getTracks().forEach((t) => t.stop());

      const dev = await listDevices();
      setState({
        running: false,
        ok: true,
        error: "",
        details: {
          elapsedMs,
          audioInputs: dev.audioInputs.length,
          videoInputs: dev.videoInputs.length,
          audioOutputs: dev.audioOutputs.length,
        },
      });
    } catch (e) {
      setState({ running: false, ok: false, error: String(e?.message || e), details: null });
    }
  };

  const badge = useMemo(() => {
    if (state.running) return { tone: "muted", label: "Testing..." };
    if (state.ok) return { tone: "good", label: "Ready" };
    if (state.error) return { tone: "bad", label: "Needs attention" };
    return { tone: "muted", label: "Not tested" };
  }, [state.running, state.ok, state.error]);

  const badgeCls =
    badge.tone === "good"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : badge.tone === "bad"
        ? "border-rose-200 bg-rose-50 text-rose-800"
        : "border-slate-200 bg-slate-50 text-slate-700";

  return (
    <PageContainer>
      <SectionHeader title="Pre‑call test" subtitle="Check camera, mic and device access before an online appointment." />

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-extrabold text-slate-900">Device check</div>
          <span className={["inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-black uppercase tracking-wide", badgeCls].join(" ")}>
            {badge.label}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-slate-700">
              <Video className="h-4 w-4" /> Camera
            </div>
            <div className="mt-2 text-xs text-slate-600">Permission + device presence</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-slate-700">
              <Mic className="h-4 w-4" /> Microphone
            </div>
            <div className="mt-2 text-xs text-slate-600">Permission + device presence</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-slate-700">
              <RefreshCw className="h-4 w-4" /> Latency
            </div>
            <div className="mt-2 text-xs text-slate-600">Quick permission round-trip time</div>
          </div>
        </div>

        {state.error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-extrabold">Test failed</div>
                <div className="mt-1 text-xs">{state.error}</div>
              </div>
            </div>
          </div>
        ) : null}

        {state.ok && state.details ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-extrabold">Looks good</div>
                <div className="mt-1 text-xs">
                  Camera devices: {state.details.videoInputs} • Mic devices: {state.details.audioInputs} • Check time:{" "}
                  {state.details.elapsedMs}ms
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex gap-3">
          <Button variant="secondary" loading={state.running} onClick={run}>
            Run test
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}

