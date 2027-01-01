"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CareLevelCard from "../components/CareLevelCard";
import ChatFrame from "../components/ChatFrame";
import EmergencyBanner from "../components/EmergencyBanner";
import EpisodeTimeline from "../components/EpisodeTimeline";
import History from "../components/History";
import OnboardingCard from "../components/OnboardingCard";
import SharePanel from "../components/SharePanel";
import {
  DisclaimerBanner,
  EmptyState,
  ErrorState,
  LoadingState,
  SimulationBadge,
} from "../components/StatusViews";
import {
  createEpisodeShare,
  fetchBackendCapabilities,
  fetchEpisodes,
  fetchKnowledgeSummary,
  fetchProviders,
  formatApiError,
  isAbortError,
  reassessTriage,
  revokeEpisodeShare,
  simulateDoctorReview,
  startTriage,
} from "../services/api";
import { FIXTURE_PROVIDERS } from "../services/fixtures";
import {
  ApiClientError,
  type BackendCapabilities,
  CARE_LEVEL_LABELS,
  DEFAULT_OFFLINE_CAPABILITIES,
  type EpisodeShareMeta,
  type EpisodeSummary,
  type KnowledgeSummaryResponse,
  type ProviderItem,
  SCENARIO_LABELS,
  type Scenario,
  type ShareLinkCreated,
  type TriageResponse,
} from "../types/triage";

const SCENARIOS: Scenario[] = ["home", "pharmacy", "handoff", "alert"];

export default function Page() {
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">(
    "checking",
  );
  const [capabilities, setCapabilities] = useState<BackendCapabilities>(
    DEFAULT_OFFLINE_CAPABILITIES,
  );
  const [knowledgeSummary, setKnowledgeSummary] =
    useState<KnowledgeSummaryResponse | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [sessions, setSessions] = useState<TriageResponse[]>([]);
  const [persistedShares, setPersistedShares] = useState<EpisodeShareMeta[]>(
    [],
  );
  const [link, setLink] = useState<ShareLinkCreated | null>(null);
  const [revokedPath, setRevokedPath] = useState<string | null>(null);
  const [reviewState, setReviewState] = useState<"idle" | "done" | "conflict">(
    "idle",
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [errorKind, setErrorKind] = useState<string | null>(null);
  const [historyRevision, setHistoryRevision] = useState("");
  const [historyRefreshTrigger, setHistoryRefreshTrigger] = useState(0);
  const [emergencyTrigger, setEmergencyTrigger] = useState("");
  const [chatEmergency, setChatEmergency] = useState<{
    redFlags: string[];
    messages: string[];
    trigger: string;
  } | null>(null);

  // Tải danh mục cơ sở độc lập, không bao giờ chặn banner cấp cứu
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [providersStatus, setProvidersStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >("idle");
  const [providersSource, setProvidersSource] = useState<"api" | "fixture">(
    "api",
  );
  const inFlightRef = useRef(false);

  const result = sessions.length ? sessions[sessions.length - 1] : null;
  const id = result?.episode_id;

  const probeHealth = useCallback((signal?: AbortSignal) => {
    setApiStatus("checking");
    fetchBackendCapabilities(signal)
      .then((caps) => {
        if (signal?.aborted) return;
        setCapabilities(caps);
        setApiStatus(caps.online ? "online" : "offline");
        if (caps.online) {
          fetchKnowledgeSummary(signal)
            .then((summary) => {
              if (!signal?.aborted) setKnowledgeSummary(summary);
            })
            .catch(() => {
              // Không chặn giao diện nếu /knowledge/summary lỗi
            });
        }
      })
      .catch((err) => {
        if (!isAbortError(err) && !signal?.aborted) {
          setCapabilities({ ...DEFAULT_OFFLINE_CAPABILITIES });
          setApiStatus("offline");
        }
      });
  }, []);

  const loadProviders = useCallback((signal?: AbortSignal) => {
    setProvidersStatus("loading");
    fetchProviders(signal)
      .then((rows) => {
        if (!signal?.aborted) {
          setProviders(rows);
          setProvidersSource("api");
          setProvidersStatus("ok");
        }
      })
      .catch((err) => {
        if (!isAbortError(err) && !signal?.aborted) {
          setProviders(FIXTURE_PROVIDERS);
          setProvidersSource("fixture");
          setProvidersStatus("error");
        }
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    probeHealth(controller.signal);
    return () => controller.abort();
  }, [probeHealth]);

  useEffect(() => {
    if (
      !result ||
      (result.level !== "pharmacist" &&
        result.level !== "doctor" &&
        result.level !== "emergency")
    ) {
      return;
    }
    const controller = new AbortController();
    loadProviders(controller.signal);
    return () => controller.abort();
  }, [result?.episode_id, result?.seq, result?.level, loadProviders]);

  const syncEpisodeSharesFromServer = useCallback(
    async (episodeId: string) => {
      if (!capabilities.hasEpisodeDetails) return;
      try {
        const rows = await fetchEpisodes({ includeDetails: true });
        const found = rows.find((r) => r.episode_id === episodeId);
        if (found) {
          setPersistedShares(found.shares ?? []);
        }
      } catch {
        // Không chặn thao tác chính
      }
    },
    [capabilities.hasEpisodeDetails],
  );

  function refreshHistoryAndJump() {
    setHistoryRefreshTrigger((n) => n + 1);
    document
      .getElementById("episode-history")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function loadEpisodeFromHistory(ep: EpisodeSummary) {
    if (!ep.history?.length) return;
    setChatEmergency(null);
    setLink(null);
    setRevokedPath(null);
    setReviewState("idle");
    setErrorMessage("");
    setErrorKind(null);
    setSessions(
      ep.history.map((h) => ({
        episode_id: ep.episode_id,
        assessment_id: h.assessment_id,
        seq: h.seq,
        level: h.level,
        observations: {},
        sbar: h.sbar,
        improved: h.improved ?? null,
        source: "api",
      })),
    );
    setPersistedShares(ep.shares ?? []);
    const last = ep.history[ep.history.length - 1];
    if (last.level === "emergency") {
      setEmergencyTrigger(`hist-${ep.episode_id}-${last.seq}-${Date.now()}`);
    }
    setNotice(
      `Đã khôi phục đợt ${ep.episode_id.slice(0, 8)} (${ep.history.length} phiên) từ GET /episodes?include_details=true.`,
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleStart(scenario: Scenario) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    setErrorKind(null);
    setChatEmergency(null);
    setPersistedShares([]);
    setRevokedPath(null);
    setReviewState("idle");
    try {
      const data = await startTriage(scenario);
      setApiStatus("online");
      setSessions([data]);
      setHistoryRevision(`${data.episode_id}:${data.seq}`);
      if (data.level === "emergency") {
        setEmergencyTrigger(`api-${data.episode_id}-${data.seq}-${Date.now()}`);
      }
      setNotice(`Đã tạo đợt ${data.episode_id.slice(0, 8)} · phiên ${data.seq}.`);
    } catch (err) {
      // Lỗi lượt mới: xóa kết quả cũ, không mặc định màu xanh
      setSessions([]);
      if (err instanceof ApiClientError) {
        setErrorKind(err.kind);
        if (err.kind === "network") setApiStatus("offline");
      } else {
        setErrorKind("server");
      }
      setErrorMessage(formatApiError(err));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  async function handleReassess(scenario: Scenario, improved: boolean) {
    if (!id || !result || inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    setErrorKind(null);
    try {
      const data = await reassessTriage(id, scenario, {
        enhanced: capabilities.hasEnhancedReassess,
        improved,
        expectedSeq: result.seq,
      });
      setApiStatus("online");
      if (data.episode_id !== id || data.seq <= result.seq) {
        throw new ApiClientError(
          null,
          "server",
          "Phản hồi tái đánh giá không khớp mã đợt hoặc số phiên seq chưa tăng. Hãy tải lại lịch sử đợt để kiểm tra.",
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
      setHistoryRevision(`${data.episode_id}:${data.seq}`);
      if (data.level === "emergency") {
        setEmergencyTrigger(`api-${data.episode_id}-${data.seq}-${Date.now()}`);
      }
      setNotice(
        improved
          ? `Đã ghi nhận “Đã đỡ” trong cùng đợt ${data.episode_id.slice(0, 8)} → phiên ${data.seq} (giữ mức ${CARE_LEVEL_LABELS[data.level]}).`
          : `Đã tái đánh giá “Chưa đỡ” trong cùng đợt ${data.episode_id.slice(0, 8)} → phiên ${data.seq} (${CARE_LEVEL_LABELS[data.level]}).`,
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorKind(err.kind);
        if (err.kind === "network") setApiStatus("offline");
        if (err.status === 409) {
          setHistoryRefreshTrigger((n) => n + 1);
          void syncEpisodeSharesFromServer(id);
        }
      }
      setErrorMessage(formatApiError(err));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  async function handleReview() {
    if (!id || inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    setErrorKind(null);
    try {
      await simulateDoctorReview(id);
      setReviewState("done");
      setNotice("Đã lưu phản hồi bác sĩ giả lập (demo_received).");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setReviewState("conflict");
      } else if (err instanceof ApiClientError && err.status === 404) {
        setHistoryRefreshTrigger((n) => n + 1);
      }
      setErrorMessage(formatApiError(err));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  async function handleCreateShare() {
    if (!id || inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    setErrorKind(null);
    try {
      const data = await createEpisodeShare(id);
      setLink(data);
      setRevokedPath(null);
      setNotice("Đã tạo liên kết chia sẻ 24 giờ (token đã được che trên giao diện).");
      setHistoryRefreshTrigger((n) => n + 1);
      void syncEpisodeSharesFromServer(id);
    } catch (err) {
      setErrorMessage(formatApiError(err));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  async function handleRevokeShare(shareId: string, oldPath?: string) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    setErrorKind(null);
    try {
      await revokeEpisodeShare(shareId);
      if (link?.id === shareId) {
        setLink(null);
        if (oldPath) setRevokedPath(oldPath);
      }
      setPersistedShares((prev) =>
        prev.map((s) =>
          s.id === shareId
            ? { ...s, revoked_at: new Date().toISOString() }
            : s,
        ),
      );
      setHistoryRefreshTrigger((n) => n + 1);
      setNotice(
        "Đã thu hồi liên kết chia sẻ. Bạn có thể bấm kiểm tra lại để xác minh HTTP 410 hoặc mở đợt mới.",
      );
    } catch (err) {
      setErrorMessage(formatApiError(err));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  const activeEmergency =
    result?.level === "emergency"
      ? {
          redFlags: result.red_flags ?? [],
          messages: [],
          sourceLabel: "API trực tiếp • Dữ liệu giả lập",
          trigger: emergencyTrigger || `${result.episode_id}-${result.seq}`,
        }
      : chatEmergency
        ? {
            redFlags: chatEmergency.redFlags,
            messages: chatEmergency.messages,
            sourceLabel: capabilities.hasConversationApi
              ? "API POST /triage/message • Dữ liệu giả lập"
              : "Hội thoại Fixture mô phỏng",
            trigger: chatEmergency.trigger,
          }
        : null;

  return (
    <div className="min-h-screen bg-[#f0f6f5] pb-14 text-[#103c40]">
      <DisclaimerBanner
        apiStatus={apiStatus}
        capabilities={capabilities}
        knowledgeSummary={knowledgeSummary}
      />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {activeEmergency && (
          <div className="mb-5">
            <EmergencyBanner
              redFlags={activeEmergency.redFlags}
              messages={activeEmergency.messages}
              sourceLabel={activeEmergency.sourceLabel}
              focusTrigger={activeEmergency.trigger}
            />
          </div>
        )}

        <OnboardingCard
          acknowledged={acknowledged}
          onAcknowledge={() => setAcknowledged(true)}
          onResetAcknowledge={() => setAcknowledged(false)}
        />

        <section
          aria-labelledby="quick-scenarios-heading"
          className="no-print mt-6 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="quick-scenarios-heading"
              className="text-lg font-bold text-teal-950"
            >
              Luồng chọn nhanh 4 ca dự phòng (POST /triage/start)
            </h2>
            <SimulationBadge mode="api" label="Gọi API trực tiếp" />
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            Chọn kịch bản mẫu để tạo đợt bệnh mới trực tiếp trên backend. Nếu
            đang có link chia sẻ chưa thu hồi, hãy thu hồi trước khi mở đợt mới.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {SCENARIOS.map((key) => (
              <button
                key={key}
                type="button"
                disabled={busy || !!link}
                onClick={() => handleStart(key)}
                className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${
                  key === "alert"
                    ? "border-red-300 bg-red-50/70 text-red-900 hover:bg-red-100"
                    : key === "handoff"
                      ? "border-orange-300 bg-orange-50/70 text-orange-900 hover:bg-orange-100"
                      : key === "pharmacy"
                        ? "border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100"
                        : "border-emerald-300 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100"
                }`}
              >
                {SCENARIO_LABELS[key]}
              </button>
            ))}
          </div>
        </section>

        <section
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          aria-live="polite"
        >
          {busy && <LoadingState label="Đang gửi yêu cầu tới API…" />}

          {errorMessage && (
            <div className={busy ? "mt-3" : ""}>
              <ErrorState
                title="Chưa thể hoàn tất phân luồng"
                message={errorMessage}
                onRetry={() => probeHealth()}
                retryLabel="Kiểm tra lại /health"
                extraAction={
                  errorKind === "network" ||
                  errorKind === "not_found" ||
                  errorKind === "conflict" ? (
                    <button
                      type="button"
                      onClick={refreshHistoryAndJump}
                      className="rounded-lg border border-teal-400 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-950 hover:bg-teal-100"
                    >
                      Kiểm tra lịch sử đợt (GET /episodes)
                    </button>
                  ) : undefined
                }
              />
            </div>
          )}

          {result ? (
            <div
              className={busy || errorMessage ? "mt-4 space-y-4" : "space-y-4"}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <small className="font-mono text-xs font-semibold text-slate-600">
                  ĐỢT {id?.slice(0, 8)} · PHIÊN {result.seq}
                </small>
                <span className="text-xs text-slate-500">
                  {capabilities.hasEpisodeDetails
                    ? "Đã bật khôi phục chi tiết đợt sau tải lại"
                    : "Trình tự phiên lưu cục bộ từ API thực"}
                </span>
              </div>

              <CareLevelCard
                level={result.level}
                source={result.source ?? "api"}
                providers={providers}
                providersStatus={providersStatus}
                providersSource={providersSource}
              />

              <EpisodeTimeline
                sessions={sessions}
                busy={busy}
                reviewState={reviewState}
                hasEnhancedReassess={capabilities.hasEnhancedReassess}
                onReassessHome={() => handleReassess("home", false)}
                onReassessImproved={() => handleReassess("home", true)}
                onReassessAlert={() => handleReassess("alert", false)}
                onSimulateReview={handleReview}
              />

              <SharePanel
                episodeId={result.episode_id}
                link={link}
                revokedPath={revokedPath}
                persistedShares={persistedShares}
                busy={busy}
                onCreateShare={handleCreateShare}
                onRevokeShare={() =>
                  link && handleRevokeShare(link.id, link.path)
                }
                onRevokePersistedShare={(sid) => handleRevokeShare(sid)}
              />
            </div>
          ) : !busy && !errorMessage ? (
            <EmptyState
              title="Chưa có phiên phân luồng nào đang mở"
              description="Thử bấm “Tự chăm sóc”, sau đó chọn “Chưa đỡ · Tái đánh giá” để xem timeline cùng mã đợt và phiếu bàn giao SBAR."
            />
          ) : null}

          {notice && (
            <p role="status" className="mt-3 text-sm font-medium text-teal-900">
              {notice}
            </p>
          )}
        </section>

        <div className="no-print">
          <ChatFrame
            apiOnline={apiStatus === "online"}
            hasConversationApi={capabilities.hasConversationApi}
            hasActiveShare={!!link}
            busy={busy}
            onSyncToApi={(scenario) => handleStart(scenario)}
            onApiEpisodeCreated={(episode) => {
              setSessions([episode]);
              setPersistedShares([]);
              setReviewState("idle");
              setLink(null);
              setRevokedPath(null);
              setErrorMessage("");
              setErrorKind(null);
              setHistoryRevision(`${episode.episode_id}:${episode.seq}`);
              if (episode.level === "emergency") {
                setEmergencyTrigger(
                  `api-chat-${episode.episode_id}-${episode.seq}-${Date.now()}`,
                );
              }
              setNotice(
                `Đã lưu đợt ${episode.episode_id.slice(0, 8)} từ POST /triage/message.`,
              );
            }}
            onEmergencyChange={(payload) => setChatEmergency(payload)}
            onUnavailableChange={(active) => {
              if (active) {
                // Yêu cầu an toàn: khi unavailable, xóa kết quả cũ
                setSessions([]);
                setPersistedShares([]);
                setErrorMessage("");
                setErrorKind(null);
                setNotice("");
              }
            }}
          />
        </div>

        <History
          labels={CARE_LEVEL_LABELS}
          revision={historyRevision}
          activeEpisodeId={id ?? null}
          refreshTrigger={historyRefreshTrigger}
          includeDetails={capabilities.hasEpisodeDetails}
          onSelectEpisode={
            capabilities.hasEpisodeDetails ? loadEpisodeFromHistory : undefined
          }
        />
      </main>
    </div>
  );
}
