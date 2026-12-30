"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import CareLevelCard from "../../../components/CareLevelCard";
import EmergencyBanner from "../../../components/EmergencyBanner";
import EpisodeTimeline from "../../../components/EpisodeTimeline";
import SharePanel from "../../../components/SharePanel";
import {
  DisclaimerBanner,
  EmptyState,
  ErrorState,
  LoadingState,
  SimulationBadge,
} from "../../../components/StatusViews";
import {
  createEpisodeShare,
  fetchBackendCapabilities,
  fetchEpisodes,
  fetchProviders,
  formatApiError,
  isAbortError,
  reassessTriage,
  revokeEpisodeShare,
  simulateDoctorReview,
} from "../../../services/api";
import { FIXTURE_PROVIDERS } from "../../../services/fixtures";
import {
  ApiClientError,
  type BackendCapabilities,
  CARE_LEVEL_LABELS,
  DEFAULT_OFFLINE_CAPABILITIES,
  type EpisodeShareMeta,
  type EpisodeSummary,
  type ProviderItem,
  type Scenario,
  type ShareLinkCreated,
  type TriageResponse,
} from "../../../types/triage";

function toSessionsFromEpisode(ep: EpisodeSummary): TriageResponse[] {
  if (!ep.history?.length) return [];
  return ep.history.map((h) => ({
    episode_id: ep.episode_id,
    assessment_id: h.assessment_id,
    seq: h.seq,
    level: h.level,
    observations: {},
    sbar: h.sbar,
    improved: h.improved ?? null,
    source: "api",
  }));
}

export default function EpisodeDetailPage() {
  const params = useParams<{ id: string }>();
  const episodeId = typeof params?.id === "string" ? params.id : "";

  const [capabilities, setCapabilities] = useState<BackendCapabilities>(
    DEFAULT_OFFLINE_CAPABILITIES,
  );
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">(
    "checking",
  );
  const [loadState, setLoadState] = useState<
    "loading" | "ok" | "not_found" | "no_details" | "error"
  >("loading");
  const [sessions, setSessions] = useState<TriageResponse[]>([]);
  const [persistedShares, setPersistedShares] = useState<EpisodeShareMeta[]>(
    [],
  );
  const [summaryMeta, setSummaryMeta] = useState<EpisodeSummary | null>(null);
  const [link, setLink] = useState<ShareLinkCreated | null>(null);
  const [revokedPath, setRevokedPath] = useState<string | null>(null);
  const [reviewState, setReviewState] = useState<"idle" | "done" | "conflict">(
    "idle",
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [emergencyTrigger, setEmergencyTrigger] = useState("");
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [providersStatus, setProvidersStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >("idle");
  const [providersSource, setProvidersSource] = useState<"api" | "fixture">(
    "api",
  );
  const [reloadTick, setReloadTick] = useState(0);
  const inFlightRef = useRef(false);

  const loadEpisode = useCallback(
    async (signal?: AbortSignal) => {
      if (!episodeId) {
        setLoadState("not_found");
        return;
      }
      setLoadState("loading");
      setErrorMsg("");
      try {
        const caps = await fetchBackendCapabilities(signal);
        if (signal?.aborted) return;
        setCapabilities(caps);
        if (!caps.online) {
          setApiStatus("offline");
          setLoadState("error");
          setErrorMsg(
            "Không kết nối được tới API. Kiểm tra máy chủ FastAPI đang chạy rồi thử tải lại.",
          );
          return;
        }
        setApiStatus("online");

        const rows = await fetchEpisodes({
          includeDetails: caps.hasEpisodeDetails,
          signal,
        });
        if (signal?.aborted) return;

        const found = rows.find((r) => r.episode_id === episodeId);
        if (!found) {
          setSummaryMeta(null);
          setSessions([]);
          setPersistedShares([]);
          setLoadState("not_found");
          return;
        }

        setSummaryMeta(found);
        if (caps.hasEpisodeDetails && found.history) {
          setSessions(toSessionsFromEpisode(found));
          setPersistedShares(found.shares ?? []);
          setLoadState("ok");
        } else {
          setSessions([]);
          setPersistedShares([]);
          setLoadState("no_details");
        }
      } catch (err) {
        if (!isAbortError(err) && !signal?.aborted) {
          setLoadState("error");
          setErrorMsg(formatApiError(err));
        }
      }
    },
    [episodeId],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadEpisode(controller.signal);
    return () => controller.abort();
  }, [loadEpisode, reloadTick]);

  const latest = sessions.length ? sessions[sessions.length - 1] : null;

  useEffect(() => {
    if (
      !latest ||
      (latest.level !== "pharmacist" &&
        latest.level !== "doctor" &&
        latest.level !== "emergency")
    ) {
      return;
    }
    const controller = new AbortController();
    setProvidersStatus("loading");
    fetchProviders(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) {
          setProviders(rows);
          setProvidersSource("api");
          setProvidersStatus("ok");
        }
      })
      .catch((err) => {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setProviders(FIXTURE_PROVIDERS);
          setProvidersSource("fixture");
          setProvidersStatus("error");
        }
      });
    return () => controller.abort();
  }, [latest?.episode_id, latest?.seq, latest?.level]);

  async function handleReassess(scenario: Scenario, improved: boolean) {
    if (!episodeId || !latest || inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMsg("");
    try {
      const data = await reassessTriage(episodeId, scenario, {
        enhanced: capabilities.hasEnhancedReassess,
        improved,
        expectedSeq: latest.seq,
      });
      if (data.episode_id !== episodeId || data.seq <= latest.seq) {
        throw new ApiClientError(
          null,
          "server",
          "Phản hồi tái đánh giá không khớp mã đợt hoặc seq chưa tăng.",
        );
      }
      setSessions((prev) => [
        ...prev,
        {
          ...data,
          improved: capabilities.hasEnhancedReassess ? improved : false,
        },
      ]);
      setReviewState("idle");
      if (data.level === "emergency") {
        setEmergencyTrigger(`ep-${episodeId}-${data.seq}-${Date.now()}`);
      }
      setNotice(
        improved
          ? `Đã ghi nhận “Đã đỡ” ở phiên ${data.seq} (giữ mức ${CARE_LEVEL_LABELS[data.level]}).`
          : `Đã tái đánh giá “Chưa đỡ” → phiên ${data.seq} (${CARE_LEVEL_LABELS[data.level]}).`,
      );
    } catch (err) {
      setErrorMsg(formatApiError(err));
      if (err instanceof ApiClientError && err.status === 409) {
        setReloadTick((n) => n + 1);
      }
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  async function handleReview() {
    if (!episodeId || inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMsg("");
    try {
      await simulateDoctorReview(episodeId);
      setReviewState("done");
      setNotice("Đã lưu phản hồi bác sĩ giả lập (demo_received).");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setReviewState("conflict");
      }
      setErrorMsg(formatApiError(err));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  async function handleCreateShare() {
    if (!episodeId || inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMsg("");
    try {
      const created = await createEpisodeShare(episodeId);
      setLink(created);
      setRevokedPath(null);
      setNotice("Đã tạo liên kết chia sẻ 24 giờ (token đã che).");
      if (capabilities.hasEpisodeDetails) {
        setReloadTick((n) => n + 1);
      }
    } catch (err) {
      setErrorMsg(formatApiError(err));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  async function handleRevokeShare(targetId: string, oldPath?: string) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMsg("");
    try {
      await revokeEpisodeShare(targetId);
      if (link?.id === targetId) {
        setLink(null);
        if (oldPath) setRevokedPath(oldPath);
      }
      setPersistedShares((prev) =>
        prev.map((s) =>
          s.id === targetId
            ? { ...s, revoked_at: new Date().toISOString() }
            : s,
        ),
      );
      setNotice(`Đã thu hồi liên kết ${targetId.slice(0, 8)} (HTTP 204).`);
    } catch (err) {
      setErrorMsg(formatApiError(err));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f0f6f5] pb-14 text-[#103c40]">
      <DisclaimerBanner apiStatus={apiStatus} capabilities={capabilities} />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
          <a
            href="/records"
            className="rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-xs font-semibold text-teal-950 hover:bg-teal-50 sm:text-sm"
          >
            ← Quay lại Hồ sơ đợt
          </a>
          <button
            type="button"
            disabled={loadState === "loading" || busy}
            onClick={() => setReloadTick((n) => n + 1)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 sm:text-sm"
          >
            Tải lại đợt từ API
          </button>
        </div>

        {latest?.level === "emergency" && (
          <div className="mb-5">
            <EmergencyBanner
              redFlags={latest.red_flags ?? []}
              sourceLabel="API trực tiếp • Chi tiết đợt bệnh"
              focusTrigger={emergencyTrigger || `${episodeId}-${latest.seq}`}
            />
          </div>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-teal-950 sm:text-2xl">
                Chi tiết diễn tiến đợt bệnh
              </h1>
              <p className="mt-0.5 text-xs text-slate-600">
                Mã đợt:{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-900">
                  {episodeId ? episodeId.slice(0, 8) : "—"}
                </code>{" "}
                · Không tự tạo ngày khám hay tên bác sĩ chưa có trong API.
              </p>
            </div>
            <SimulationBadge
              mode={capabilities.hasEpisodeDetails ? "api" : "fixture"}
              label={
                capabilities.hasEpisodeDetails
                  ? "Khôi phục từ include_details=true"
                  : "Cần API PR #16 để khôi phục timeline"
              }
            />
          </div>

          <div className="mt-5 space-y-4">
            {loadState === "loading" && (
              <LoadingState label="Đang tải chi tiết đợt bệnh từ API…" />
            )}

            {loadState === "not_found" && (
              <ErrorState
                title="Không tìm thấy đợt bệnh (HTTP 404)"
                message="Mã đợt này không tồn tại hoặc không thuộc tài khoản mẫu."
                onRetry={() => setReloadTick((n) => n + 1)}
                retryLabel="Thử kiểm tra lại"
              />
            )}

            {loadState === "error" && (
              <ErrorState
                title="Không thể tải chi tiết đợt bệnh"
                message={errorMsg}
                onRetry={() => setReloadTick((n) => n + 1)}
                retryLabel="Thử lại"
              />
            )}

            {loadState === "no_details" && summaryMeta && (
              <EmptyState
                title={`Đợt ${summaryMeta.episode_id.slice(0, 8)} · ${summaryMeta.session_count} phiên · Mức cuối: ${summaryMeta.latest_level ? CARE_LEVEL_LABELS[summaryMeta.latest_level] : "Chưa có đánh giá"}`}
                description="Backend hiện tại (main 10 paths) chưa bật GET /episodes?include_details=true. Hãy chạy tích hợp PR #16 để khôi phục đầy đủ timeline và danh sách link chia sẻ sau khi tải lại trang."
              />
            )}

            {loadState === "ok" && latest && (
              <>
                {errorMsg && (
                  <ErrorState
                    title="Thao tác chưa hoàn tất"
                    message={errorMsg}
                    onRetry={() => setReloadTick((n) => n + 1)}
                    retryLabel="Tải lại đợt từ API"
                  />
                )}

                <CareLevelCard
                  level={latest.level}
                  source="api"
                  providers={providers}
                  providersStatus={providersStatus}
                  providersSource={providersSource}
                />

                <EpisodeTimeline
                  sessions={sessions}
                  busy={busy}
                  reviewState={reviewState}
                  hasEnhancedReassess={capabilities.hasEnhancedReassess}
                  showDetailLink={false}
                  onReassessHome={() => handleReassess("home", false)}
                  onReassessImproved={() => handleReassess("home", true)}
                  onReassessAlert={() => handleReassess("alert", false)}
                  onSimulateReview={handleReview}
                />

                <SharePanel
                  episodeId={episodeId}
                  link={link}
                  revokedPath={revokedPath}
                  persistedShares={persistedShares}
                  busy={busy}
                  onCreateShare={handleCreateShare}
                  onRevokeShare={() => link && handleRevokeShare(link.id, link.path)}
                  onRevokePersistedShare={(sid) => handleRevokeShare(sid)}
                />
              </>
            )}

            {notice && (
              <p role="status" className="text-sm font-medium text-teal-900">
                {notice}
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
