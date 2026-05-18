import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle } from "lucide-react";

import { Button } from "../../components/Button.jsx";
import { Loader } from "../../components/Loader.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { useDebouncedValue } from "../../utils/useDebouncedValue.js";
import { filterAndRank } from "../../utils/searchRank.js";
import {
  createShareToken,
  fetchMyGrants,
  grantDoctorAccess,
  revokeDoctorAccess,
  searchDoctors,
  updateGrant,
} from "../../services/patientApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";

function doctorUserIdFromGrant(g) {
  const d = g?.doctor;
  if (d && typeof d === "object" && d._id != null) return String(d._id);
  return d != null ? String(d) : "";
}

export function AccessSection({ onMessage }) {
  const [grants, setGrants] = useState([]);

  const [state, setState] = useState({ loading: true, error: "" });

  // Manage access
  const [accessDoctorSearch, setAccessDoctorSearch] = useState("");
  const [accessDoctorResults, setAccessDoctorResults] = useState([]);
  const [accessDoctorLoading, setAccessDoctorLoading] = useState(false);
  const [accessDoctorSelected, setAccessDoctorSelected] = useState(null); // { userId, name, ... }
  const [accessDoctorOpen, setAccessDoctorOpen] = useState(false);
  const [accessNote, setAccessNote] = useState("");
  const [accessScope, setAccessScope] = useState({ records: true, uploads: true, messaging: true });
  const [accessTtlDays, setAccessTtlDays] = useState("7");
  const [accessGranting, setAccessGranting] = useState(false);
  const [accessRevokingId, setAccessRevokingId] = useState("");
  const [accessUpdatingId, setAccessUpdatingId] = useState("");
  const [accessFlash, setAccessFlash] = useState("");
  const [accessActionError, setAccessActionError] = useState("");

  // Share token
  const [shareDoctorSearch, setShareDoctorSearch] = useState("");
  const [shareDoctorResults, setShareDoctorResults] = useState([]);
  const [shareDoctorLoading, setShareDoctorLoading] = useState(false);
  const [shareDoctorSelected, setShareDoctorSelected] = useState(null);
  const [shareDoctorOpen, setShareDoctorOpen] = useState(false);
  const [shareTtl, setShareTtl] = useState("60");
  const [shareGenerating, setShareGenerating] = useState(false);
  const [shareToken, setShareToken] = useState("");
  const [shareExpiresAt, setShareExpiresAt] = useState(null);
  const [shareError, setShareError] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  const accessDebounced = useDebouncedValue(accessDoctorSearch, 300);
  const shareDebounced = useDebouncedValue(shareDoctorSearch, 300);

  const loadGrants = useCallback(async () => {
    setState({ loading: true, error: "" });
    try {
      const g = await fetchMyGrants();
      setGrants(Array.isArray(g) ? g : []);
      setState({ loading: false, error: "" });
    } catch (e) {
      setGrants([]);
      setState({ loading: false, error: parseApiError(e, "Failed to load access grants") });
    }
  }, []);

  useEffect(() => {
    void loadGrants();
  }, [loadGrants]);

  useEffect(() => {
    let alive = true;
    const query = String(accessDebounced || "").trim();
    if (!query) {
      setAccessDoctorLoading(false);
      setAccessDoctorResults([]);
      return () => {
        alive = false;
      };
    }
    setAccessDoctorLoading(true);
    (async () => {
      try {
        const items = await searchDoctors({ search: query, limit: 8 });
        const mapped = (items ?? []).map((d) => ({
          userId: String(d.userId ?? d._id ?? d.id ?? ""),
          name: d.name ?? d.user?.name ?? "",
          specialization: d.specialization ?? "",
          city: d.city ?? "",
          hospitalName: d.hospitalName ?? "",
        }));
        if (!alive) return;
        const ranked = filterAndRank(
          mapped,
          query,
          (d) => [d?.name, d?.specialization, d?.city, d?.hospitalName, d?.userId],
          { limit: 8 }
        );
        setAccessDoctorResults(ranked);
      } catch {
        if (!alive) return;
        setAccessDoctorResults([]);
      } finally {
        if (!alive) return;
        setAccessDoctorLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [accessDebounced]);

  useEffect(() => {
    let alive = true;
    const query = String(shareDebounced || "").trim();
    if (!query) {
      setShareDoctorLoading(false);
      setShareDoctorResults([]);
      return () => {
        alive = false;
      };
    }
    setShareDoctorLoading(true);
    (async () => {
      try {
        const items = await searchDoctors({ search: query, limit: 8 });
        const mapped = (items ?? []).map((d) => ({
          userId: String(d.userId ?? d._id ?? d.id ?? ""),
          name: d.name ?? d.user?.name ?? "",
          specialization: d.specialization ?? "",
          city: d.city ?? "",
          hospitalName: d.hospitalName ?? "",
        }));
        if (!alive) return;
        const ranked = filterAndRank(
          mapped,
          query,
          (d) => [d?.name, d?.specialization, d?.city, d?.hospitalName, d?.userId],
          { limit: 8 }
        );
        setShareDoctorResults(ranked);
      } catch {
        if (!alive) return;
        setShareDoctorResults([]);
      } finally {
        if (!alive) return;
        setShareDoctorLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [shareDebounced]);

  const accessGrantsSorted = useMemo(() => {
    const list = [...grants];
    list.sort((a, b) => {
      const aActive = String(a.status || "").toLowerCase() === "active";
      const bActive = String(b.status || "").toLowerCase() === "active";
      if (aActive !== bActive) return aActive ? -1 : 1;
      const ta = new Date(a.grantedAt || a.updatedAt || 0).getTime();
      const tb = new Date(b.grantedAt || b.updatedAt || 0).getTime();
      return tb - ta;
    });
    return list;
  }, [grants]);

  const submitGrantAccess = async (e) => {
    e.preventDefault();
    setAccessActionError("");
    setAccessFlash("");
    const id = accessDoctorSelected?.userId ? String(accessDoctorSelected.userId) : "";
    if (!id) {
      setAccessActionError("Select a doctor by name.");
      return;
    }
    setAccessGranting(true);
    try {
      const ttl = Math.min(365, Math.max(1, Number(accessTtlDays || 0) || 7));
      await grantDoctorAccess(id, { note: accessNote.trim() || "", scope: accessScope, ttlDays: ttl });
      const refreshed = await fetchMyGrants();
      setGrants(Array.isArray(refreshed) ? refreshed : []);
      setAccessDoctorSearch("");
      setAccessDoctorSelected(null);
      setAccessDoctorResults([]);
      setAccessNote("");
      setAccessFlash("Access granted with scope + expiry.");
    } catch (err) {
      setAccessActionError(parseApiError(err));
    } finally {
      setAccessGranting(false);
    }
  };

  const onUpdateGrant = async (g, patch) => {
    const docId = doctorUserIdFromGrant(g);
    if (!docId) return;
    setAccessActionError("");
    setAccessFlash("");
    setAccessUpdatingId(docId);
    try {
      await updateGrant(docId, patch);
      const refreshed = await fetchMyGrants();
      setGrants(Array.isArray(refreshed) ? refreshed : []);
      setAccessFlash("Access updated.");
    } catch (err) {
      setAccessActionError(parseApiError(err));
    } finally {
      setAccessUpdatingId("");
    }
  };

  const onRevokeAccess = async (doctorUserId) => {
    setAccessActionError("");
    setAccessFlash("");
    setAccessRevokingId(doctorUserId);
    try {
      await revokeDoctorAccess(doctorUserId, "Revoked by patient");
      const refreshed = await fetchMyGrants();
      setGrants(Array.isArray(refreshed) ? refreshed : []);
      setAccessFlash("Access revoked for that doctor.");
    } catch (err) {
      setAccessActionError(parseApiError(err));
    } finally {
      setAccessRevokingId("");
    }
  };

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  const submitShareToken = async (e) => {
    e.preventDefault();
    setShareError("");
    setShareCopied(false);
    setShareToken("");
    setShareExpiresAt(null);

    const id = shareDoctorSelected?.userId ? String(shareDoctorSelected.userId) : "";
    if (!id) {
      setShareError("Select a doctor first.");
      return;
    }
    const ttl = Math.max(5, Math.min(1440, Number(shareTtl || 0) || 60)); // clamp to backend limits (5..1440)
    setShareGenerating(true);
    try {
      const res = await createShareToken({ doctorUserId: id, ttlMinutes: ttl });
      setShareToken(res.token || "");
      setShareExpiresAt(res.expiresAt || null);
    } catch (err) {
      setShareError(parseApiError(err));
    } finally {
      setShareGenerating(false);
    }
  };

  const copyToken = async () => {
    if (!shareToken) return;
    const ok = await copyToClipboard(shareToken);
    setShareCopied(ok);
    window.setTimeout(() => setShareCopied(false), 1200);
  };

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Access Control"
        title="Manage Doctor Access"
        subtitle="Grant access so a doctor can view your records (subject to backend rules). You can revoke access any time."
      />

      <div className="rounded-2xl border border-hb-info-border bg-hb-info-subtle px-4 py-3 text-[15px] leading-relaxed text-slate-700">
        <span className="font-semibold text-slate-900">Privacy:</span> Only doctors you approve here can access your shared records—never the whole network.
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Manage doctor access</h2>
        <p className="mt-1 text-sm text-slate-500">
          Grant access so a doctor can view your records (subject to backend rules). You can revoke access any time.
        </p>

        {state.loading ? <Loader label="Loading access..." /> : null}
        {state.error ? (
          <div className="mt-3">
            <EmptyState
              variant="error"
              icon={AlertCircle}
              title="Couldn't load access list"
              description={state.error}
              action={<Button onClick={() => void loadGrants()}>Retry</Button>}
            />
          </div>
        ) : null}

        {!state.loading && !state.error ? (
          <>
            {accessFlash ? (
              <div className="mt-3 rounded-xl border border-hb-success-border bg-hb-success-subtle px-3 py-2 text-sm font-medium text-hb-success">{accessFlash}</div>
            ) : null}
            {accessActionError ? (
              <div className="mt-3 rounded-xl border border-hb-danger-border bg-hb-danger-subtle px-3 py-2 text-sm font-medium text-hb-danger">{accessActionError}</div>
            ) : null}

            <form onSubmit={submitGrantAccess} className="mt-4 space-y-4">
              <div className="relative">
                <TextInput
                  label="Doctor"
                  name="accessDoctorSearch"
                  value={accessDoctorSearch}
                  onChange={(e) => {
                    setAccessDoctorSearch(e.target.value);
                    setAccessFlash("");
                    setAccessActionError("");
                    setAccessDoctorSelected(null);
                    setAccessDoctorOpen(true);
                  }}
                  placeholder="Search by doctor name, specialization, city…"
                  onFocus={() => setAccessDoctorOpen(true)}
                  onBlur={() => window.setTimeout(() => setAccessDoctorOpen(false), 120)}
                />

                {accessDoctorOpen ? (
                  <div className="absolute left-0 right-0 top-full z-10 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
                    {accessDoctorLoading ? (
                      <div className="px-4 py-3 text-sm text-slate-600">Searching…</div>
                    ) : accessDoctorResults.length ? (
                      <div className="divide-y divide-slate-100">
                        {accessDoctorResults.map((d) => {
                          const id = String(d.userId || "");
                          return (
                            <button
                              type="button"
                              key={id}
                              className="w-full px-4 py-3 text-left hover:bg-slate-50"
                              onMouseDown={(ev) => ev.preventDefault()}
                              onClick={() => {
                                setAccessDoctorSelected(d);
                                setAccessDoctorSearch(String(d.name ?? ""));
                                setAccessDoctorOpen(false);
                                setAccessDoctorResults([]);
                              }}
                            >
                              <div className="text-sm font-semibold text-slate-900">{d.name || "Doctor"}</div>
                              <div className="mt-0.5 text-xs text-slate-500">
                                {d.specialization ? d.specialization : "—"}{" "}
                                <span className="text-slate-300">•</span> {d.city || "—"}{" "}
                                {d.hospitalName ? (
                                  <>
                                    <span className="text-slate-300">•</span> {d.hospitalName}
                                  </>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : accessDebounced.trim() ? (
                      <div className="px-4 py-3 text-sm text-slate-600">No results.</div>
                    ) : (
                      <div className="px-4 py-3 text-sm text-slate-600">Start typing to search.</div>
                    )}
                  </div>
                ) : null}
              </div>

              <TextInput
                label="Note (optional)"
                name="accessNote"
                value={accessNote}
                onChange={(e) => setAccessNote(e.target.value)}
                placeholder="e.g. For my cardiology follow-ups"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">Scope</div>
                  <div className="mt-2 grid grid-cols-1 gap-2 text-sm">
                    {[
                      ["records", "Records"],
                      ["uploads", "Uploads"],
                      ["messaging", "Messaging"],
                    ].map(([k, label]) => (
                      <label key={k} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(accessScope?.[k])}
                          onChange={(e) => setAccessScope((s) => ({ ...(s || {}), [k]: e.target.checked }))}
                        />
                        <span className="font-semibold text-slate-800">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <TextInput
                  label="Expires in (days)"
                  name="accessTtlDays"
                  type="number"
                  value={accessTtlDays}
                  onChange={(e) => setAccessTtlDays(e.target.value)}
                  placeholder="7"
                />
              </div>

              <div className="max-w-xs">
                <Button type="submit" loading={accessGranting}>
                  Grant access
                </Button>
              </div>
            </form>

            <div className="mt-8">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current grants</div>
              <div className="mt-2 space-y-2">
                {accessGrantsSorted.map((g) => {
                  const docId = doctorUserIdFromGrant(g);
                  const active = String(g.status || "").toLowerCase() === "active";
                  const exp = g?.expiresAt ? new Date(g.expiresAt).getTime() : null;
                  const expired = exp ? exp < Date.now() : false;
                  const scope = g?.scope && typeof g.scope === "object" ? g.scope : {};
                  return (
                    <div key={String(g._id ?? docId)} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {g?.doctor?.name || g?.doctorName || docId || "Doctor"}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          Status:{" "}
                          <span className={active ? "font-semibold text-hb-success" : "font-semibold text-slate-700"}>
                            {active ? "Active" : String(g.status || "—")}
                          </span>
                          {active ? (
                            <>
                              {" "}
                              <span className="text-slate-300">•</span>{" "}
                              <span className={expired ? "font-semibold text-rose-700" : "font-semibold text-slate-700"}>
                                {expired ? "Expired" : exp ? `Expires ${new Date(exp).toLocaleDateString()}` : "No expiry"}
                              </span>
                            </>
                          ) : null}
                        </div>
                        {active ? (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Scope:{" "}
                            <span className="font-semibold text-slate-800">
                              {[
                                scope.records ? "records" : null,
                                scope.uploads ? "uploads" : null,
                                scope.messaging ? "messaging" : null,
                              ]
                                .filter(Boolean)
                                .join(", ") || "none"}
                            </span>
                          </div>
                        ) : null}
                      </div>
                      <div className="shrink-0 flex gap-2">
                        {active && onMessage && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onMessage({ 
                              userId: docId, 
                              name: g?.doctor?.name || g?.doctorName || "Doctor",
                              role: "doctor"
                            })}
                          >
                            Message
                          </Button>
                        )}
                        {active ? (
                          <Button
                            type="button"
                            variant="ghost"
                            loading={accessUpdatingId === docId}
                            disabled={!docId || accessUpdatingId === docId}
                            onClick={() =>
                              onUpdateGrant(g, {
                                ttlDays: 7,
                              })
                            }
                          >
                            Renew 7d
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          className="border-hb-danger-border text-hb-danger hover:bg-hb-danger-subtle"
                          loading={accessRevokingId === docId}
                          disabled={!docId || accessRevokingId === docId || !active}
                          onClick={() => onRevokeAccess(docId)}
                        >
                          Revoke
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {accessGrantsSorted.length === 0 ? <div className="text-sm text-slate-600">No access grants yet.</div> : null}
              </div>
            </div>
          </>
        ) : null}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Share records (one-time token)</h2>
        <p className="mt-1 text-sm text-slate-500">
          Generate a token and send it to your doctor. They can redeem it to create a time-bound access grant.
        </p>

        {shareError ? (
          <div className="mt-3 rounded-xl border border-hb-danger-border bg-hb-danger-subtle px-3 py-2 text-sm font-medium text-hb-danger">{shareError}</div>
        ) : null}

        <form onSubmit={submitShareToken} className="mt-4 space-y-4">
          <div className="relative">
            <TextInput
              label="Doctor"
              name="shareDoctorSearch"
              value={shareDoctorSearch}
              onChange={(e) => {
                setShareDoctorSearch(e.target.value);
                setShareDoctorSelected(null);
                setShareDoctorOpen(true);
                setShareError("");
              }}
              placeholder="Search doctor to share with…"
              onFocus={() => setShareDoctorOpen(true)}
              onBlur={() => window.setTimeout(() => setShareDoctorOpen(false), 120)}
            />

            {shareDoctorOpen ? (
              <div className="absolute left-0 right-0 top-full z-10 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
                {shareDoctorLoading ? (
                  <div className="px-4 py-3 text-sm text-slate-600">Searching…</div>
                ) : shareDoctorResults.length ? (
                  <div className="divide-y divide-slate-100">
                    {shareDoctorResults.map((d) => {
                      const id = String(d.userId || "");
                      return (
                        <button
                          type="button"
                          key={id}
                          className="w-full px-4 py-3 text-left hover:bg-slate-50"
                          onMouseDown={(ev) => ev.preventDefault()}
                          onClick={() => {
                            setShareDoctorSelected(d);
                            setShareDoctorSearch(String(d.name ?? ""));
                            setShareDoctorOpen(false);
                            setShareDoctorResults([]);
                          }}
                        >
                          <div className="text-sm font-semibold text-slate-900">{d.name || "Doctor"}</div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {d.specialization ? d.specialization : "—"} <span className="text-slate-300">•</span> {d.city || "—"}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : shareDebounced.trim() ? (
                  <div className="px-4 py-3 text-sm text-slate-600">No results.</div>
                ) : (
                  <div className="px-4 py-3 text-sm text-slate-600">Start typing to search.</div>
                )}
              </div>
            ) : null}
          </div>

          <TextInput
            label="Expires in (minutes)"
            name="shareTtl"
            type="number"
            value={shareTtl}
            onChange={(e) => setShareTtl(e.target.value)}
            placeholder="60"
          />

          <div className="max-w-xs">
            <Button type="submit" loading={shareGenerating}>
              Generate token
            </Button>
          </div>
        </form>

        {shareToken ? (
          <div className="mt-4 rounded-2xl border border-hb-success-border bg-hb-success-subtle p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-hb-success">One-time token</div>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <code className="break-all rounded-xl border border-hb-success-border bg-white px-3 py-2 text-xs text-slate-900">
                {shareToken}
              </code>
              <Button type="button" variant="secondary" onClick={copyToken}>
                {shareCopied ? "Copied" : "Copy"}
              </Button>
            </div>
            {shareExpiresAt ? <div className="mt-2 text-xs text-hb-success">Expires at: {String(shareExpiresAt)}</div> : null}
          </div>
        ) : null}
      </div>
    </PageContainer>
  );
}

