"use client";

import { useCallback, useEffect, useState } from "react";
import ChatFrame from "../components/ChatFrame";
import History from "../components/History";
import Observations from "../components/Observations";
import OnboardingCard from "../components/OnboardingCard";
import {
  DisclaimerBanner,
  EmptyState,
  ErrorState,
  LoadingState,
  SimulationBadge,
} from "../components/StatusViews";
import {
  API_BASE_URL,
  checkHealth,
  createEpisodeShare,
  formatApiError,
  isAbortError,
  maskSharePath,
  reassessTriage,
  revokeEpisodeShare,
  simulateDoctorReview,
  startTriage,
} from "../services/api";
import {
  CARE_LEVEL_LABELS,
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
  const [acknowledged, setAcknowledged] = useState(false);
  const [result, setResult] = useState<TriageResponse | null>(null);
  const [link, setLink] = useState<ShareLinkCreated | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [historyRevision, setHistoryRevision] = useState("");

  const probeHealth = useCallback((signal?: AbortSignal) => {
    setApiStatus("checking");
    checkHealth(signal)
      .then(() => {
        if (!signal?.aborted) setApiStatus("online");
      })
      .catch((err) => {
        if (!isAbortError(err) && !signal?.aborted) {
          setApiStatus("offline");
        }
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    probeHealth(controller.signal);
    return () => controller.abort();
  }, [probeHealth]);

  const id = result?.episode_id;

  async function handleStart(scenario: Scenario) {
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    try {
      const data = await startTriage(scenario);
      setApiStatus("online");
      setResult(data);
      setHistoryRevision(`${data.episode_id}:${data.seq}`);
      setNotice("Đã tạo đợt mô phỏng mới trên API.");
    } catch (err) {
      setResult(null);
      setErrorMessage(formatApiError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleReassess() {
    if (!id) return;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    try {
      const data = await reassessTriage(id, "home");
      setApiStatus("online");
      setResult(data);
      setHistoryRevision(`${data.episode_id}:${data.seq}`);
      setNotice("Đã tái đánh giá “Chưa đỡ” trong cùng mã đợt.");
    } catch (err) {
      setErrorMessage(formatApiError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleReview() {
    if (!id) return;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    try {
      await simulateDoctorReview(id);
      setNotice("Đã lưu phản hồi bác sĩ giả lập.");
    } catch (err) {
      setErrorMessage(formatApiError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateShare() {
    if (!id) return;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    try {
      const data = await createEpisodeShare(id);
      setLink(data);
      setNotice("Đã tạo liên kết chia sẻ 24 giờ.");
    } catch (err) {
      setErrorMessage(formatApiError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeShare() {
    if (!link) return;
    setBusy(true);
    setNotice("");
    setErrorMessage("");
    try {
      await revokeEpisodeShare(link.id);
      setLink(null);
      setNotice("Đã thu hồi liên kết chia sẻ.");
    } catch (err) {
      setErrorMessage(formatApiError(err));
    } finally {
      setBusy(false);
    }
  }

  const levelColor = result
    ? {
        self_care: "text-emerald-700",
        pharmacist: "text-amber-800",
        doctor: "text-orange-800",
        emergency: "text-red-700",
      }[result.level]
    : "";

  return (
    <div className="min-h-screen bg-[#f0f6f5] pb-14 text-[#103c40]">
      <DisclaimerBanner apiStatus={apiStatus} />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <OnboardingCard
          acknowledged={acknowledged}
          onAcknowledge={() => setAcknowledged(true)}
          onResetAcknowledge={() => setAcknowledged(false)}
        />

        <section
          aria-labelledby="quick-scenarios-heading"
          className="mt-6 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm sm:p-6"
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
            Chọn kịch bản mẫu để tạo đợt bệnh mới trực tiếp trên backend cổng
            API. Nếu đang có link chia sẻ chưa thu hồi, hãy thu hồi trước khi mở
            đợt mới.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {SCENARIOS.map((key) => (
              <button
                key={key}
                type="button"
                disabled={busy || !!link}
                onClick={() => handleStart(key)}
                className="rounded-xl border border-teal-300 bg-teal-50/70 px-3 py-3 text-sm font-semibold text-teal-950 hover:bg-teal-100"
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
                title="Chưa thể hoàn tất thao tác phân luồng"
                message={errorMessage}
                onRetry={() => probeHealth()}
                retryLabel="Kiểm tra lại /health"
              />
            </div>
          )}

          {result ? (
            <div className={busy || errorMessage ? "mt-4" : ""}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <small className="font-mono text-xs font-semibold text-slate-600">
                  ĐỢT {id?.slice(0, 8)} · PHIÊN {result.seq}
                </small>
                <SimulationBadge mode={result.source ?? "api"} />
              </div>
              <h2 className={`my-3 text-3xl font-bold ${levelColor}`}>
                {CARE_LEVEL_LABELS[result.level]}
              </h2>
              {result.level === "emergency" && (
                <p
                  role="alert"
                  className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-bold text-red-800"
                >
                  Cảnh báo mô phỏng · Dừng hỏi thêm. Nếu đây là tình huống khẩn
                  cấp thực tế, hãy liên hệ cấp cứu địa phương ngay lập tức.
                </p>
              )}
              <Observations values={result.observations} />
              {result.sbar && (
                <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm break-words">
                  <p className="font-bold text-slate-900">SBAR giả lập</p>
                  {Object.entries(result.sbar).map(([k, v]) => (
                    <p key={k} className="mt-1">
                      <b>{k}</b> · {v}
                    </p>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2.5">
                {result.level !== "emergency" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReassess}
                    className="rounded-xl border border-teal-300 bg-white px-4 py-2.5 text-sm font-semibold text-teal-950 hover:bg-teal-50"
                  >
                    Chưa đỡ · Tái đánh giá
                  </button>
                )}
                {result.sbar && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReview}
                    className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-2.5 text-sm font-semibold text-orange-900 hover:bg-orange-100"
                  >
                    Mô phỏng bác sĩ tiếp nhận
                  </button>
                )}
                {link ? (
                  <>
                    <a
                      href={API_BASE_URL + link.path}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-950 hover:bg-teal-100"
                    >
                      Xem JSON chia sẻ ({maskSharePath(link.path)})
                    </a>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleRevokeShare}
                      className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-900 hover:bg-red-100"
                    >
                      Thu hồi để mở đợt mới
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCreateShare}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    Tạo link 24 giờ
                  </button>
                )}
              </div>
            </div>
          ) : !busy && !errorMessage ? (
            <EmptyState
              title="Chưa có phiên phân luồng nào đang mở"
              description="Thử bấm “Tự chăm sóc”, sau đó chọn “Chưa đỡ · Tái đánh giá” để xem phiếu bàn giao SBAR."
            />
          ) : null}

          {notice && (
            <p role="status" className="mt-3 text-sm font-medium text-teal-900">
              {notice}
            </p>
          )}
        </section>

        <ChatFrame />

        <History
          api={API_BASE_URL}
          labels={CARE_LEVEL_LABELS}
          revision={historyRevision}
        />
      </main>
    </div>
  );
}
