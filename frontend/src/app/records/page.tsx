"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DisclaimerBanner,
  EmptyState,
  ErrorState,
  LoadingState,
  SimulationBadge,
} from "../../components/StatusViews";
import {
  fetchBackendCapabilities,
  fetchEpisodes,
  formatApiError,
  isAbortError,
  revokeEpisodeShare,
} from "../../services/api";
import {
  type BackendCapabilities,
  CARE_LEVEL_LABELS,
  type CareLevel,
  DEFAULT_OFFLINE_CAPABILITIES,
  type EpisodeSummary,
} from "../../types/triage";

const FILTER_OPTIONS: Array<{ value: "all" | CareLevel; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "self_care", label: "Tự chăm sóc" },
  { value: "pharmacist", label: "Gặp dược sĩ" },
  { value: "doctor", label: "Gặp bác sĩ" },
  { value: "emergency", label: "Cấp cứu" },
];

const LEVEL_PILL: Record<CareLevel, string> = {
  self_care: "border-emerald-300 bg-emerald-50 text-emerald-800",
  pharmacist: "border-amber-300 bg-amber-50 text-amber-900",
  doctor: "border-orange-300 bg-orange-50 text-orange-900",
  emergency: "border-red-300 bg-red-50 text-red-800",
};

export default function RecordsPage() {
  const [capabilities, setCapabilities] = useState<BackendCapabilities>(
    DEFAULT_OFFLINE_CAPABILITIES,
  );
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">(
    "checking",
  );
  const [rows, setRows] = useState<EpisodeSummary[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<"all" | CareLevel>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback(async (signal?: AbortSignal) => {
    setStatus("loading");
    setErrMsg("");
    try {
      const caps = await fetchBackendCapabilities(signal);
      if (signal?.aborted) return;
      setCapabilities(caps);
      if (!caps.online) {
        setApiStatus("offline");
        setStatus("error");
        setErrMsg(
          "Không kết nối được tới API. Kiểm tra máy chủ FastAPI đang chạy.",
        );
        return;
      }
      setApiStatus("online");
      const data = await fetchEpisodes({
        includeDetails: caps.hasEpisodeDetails,
        signal,
      });
      if (signal?.aborted) return;
      setRows(data);
      setStatus("ok");
    } catch (err) {
      if (!isAbortError(err) && !signal?.aborted) {
        setErrMsg(formatApiError(err));
        setStatus("error");
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, tick]);

  async function quickRevoke(shareId: string) {
    setBusyId(shareId);
    setNotice("");
    setErrMsg("");
    try {
      await revokeEpisodeShare(shareId);
      setNotice(`Đã thu hồi liên kết ${shareId.slice(0, 8)} (HTTP 204).`);
      setTick((t) => t + 1);
    } catch (err) {
      setErrMsg(formatApiError(err));
    } finally {
      setBusyId(null);
    }
  }

  const filtered =
    filter === "all" ? rows : rows.filter((r) => r.latest_level === filter);

  const totalOpenShares = rows.reduce(
    (sum, r) => sum + (r.shares?.filter((s) => !s.revoked_at).length ?? 0),
    0,
  );

  return (
    <div className="min-h-screen bg-[#f0f6f5] pb-14 text-[#103c40]">
      <DisclaimerBanner apiStatus={apiStatus} capabilities={capabilities} />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-teal-950">
                Hồ sơ sức khỏe theo đợt bệnh
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Tổng hợp đợt sàng lọc của tài khoản demo từ API. Không tự tạo
                ngày khám hay tên bác sĩ chưa có trong dữ liệu trả về.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SimulationBadge
                mode={capabilities.hasEpisodeDetails ? "api" : "fixture"}
                label={
                  capabilities.hasEpisodeDetails
                    ? "include_details=true"
                    : "Chế độ cơ bản GET /episodes"
                }
              />
              <button
                type="button"
                disabled={status === "loading"}
                onClick={() => setTick((t) => t + 1)}
                className="rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-xs font-semibold text-teal-950 hover:bg-teal-50 sm:text-sm"
              >
                Tải lại
              </button>
            </div>
          </div>

          {/* Thống kê ngắn */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-slate-600">Tổng số đợt</p>
              <p className="mt-0.5 text-2xl font-bold text-teal-950">
                {rows.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-slate-600">Cần bác sĩ / cấp cứu</p>
              <p className="mt-0.5 text-2xl font-bold text-orange-900">
                {
                  rows.filter(
                    (r) =>
                      r.latest_level === "doctor" ||
                      r.latest_level === "emergency",
                  ).length
                }
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-slate-600">Link chia sẻ đang mở</p>
              <p className="mt-0.5 text-2xl font-bold text-amber-900">
                {capabilities.hasEpisodeDetails ? totalOpenShares : "—"}
              </p>
            </div>
          </div>

          {/* Bộ lọc */}
          <div className="mt-4 flex flex-wrap gap-2">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFilter(opt.value)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  filter === opt.value
                    ? "border-teal-800 bg-teal-800 text-white"
                    : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {notice && (
            <p
              role="status"
              className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900"
            >
              {notice}
            </p>
          )}

          <div className="mt-4">
            {status === "loading" && (
              <LoadingState label="Đang tải danh sách hồ sơ đợt…" />
            )}
            {status === "error" && (
              <ErrorState
                title="Không thể tải hồ sơ đợt"
                message={errMsg}
                onRetry={() => setTick((t) => t + 1)}
                retryLabel="Thử lại"
              />
            )}
            {status === "ok" && filtered.length === 0 && (
              <EmptyState
                title="Chưa có đợt bệnh phù hợp bộ lọc."
                description="Quay lại trang Sàng lọc để tạo đợt mới hoặc đổi bộ lọc về Tất cả."
              />
            )}
            {status === "ok" && filtered.length > 0 && (
              <ul className="space-y-3">
                {filtered.map((ep) => {
                  const openShares =
                    ep.shares?.filter((s) => !s.revoked_at) ?? [];
                  const pill = ep.latest_level
                    ? LEVEL_PILL[ep.latest_level]
                    : "border-slate-300 bg-slate-100 text-slate-700";
                  return (
                    <li
                      key={ep.episode_id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-900">
                            {ep.episode_id.slice(0, 8)}
                          </code>
                          <span className="text-xs text-slate-600">
                            {ep.session_count} phiên
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${pill}`}
                          >
                            {ep.latest_level
                              ? CARE_LEVEL_LABELS[ep.latest_level]
                              : "Chưa có đánh giá"}
                          </span>
                        </div>
                        <a
                          href={`/episodes/${ep.episode_id}`}
                          className="rounded-xl border border-teal-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-950 hover:bg-teal-50"
                        >
                          Xem diễn tiến &amp; SBAR →
                        </a>
                      </div>

                      {openShares.length > 0 && (
                        <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5">
                          <p className="text-[11px] font-bold text-amber-900">
                            Liên kết chia sẻ đang hiệu lực (chỉ hiện id &amp;
                            hạn, không trả token thô):
                          </p>
                          {openShares.map((s) => (
                            <div
                              key={s.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-1.5 text-xs"
                            >
                              <span>
                                <code className="font-mono font-semibold">
                                  {s.id.slice(0, 8)}
                                </code>{" "}
                                · hết hạn{" "}
                                {s.expires_at.slice(0, 19).replace("T", " ")}{" "}
                                UTC
                              </span>
                              <button
                                type="button"
                                disabled={busyId === s.id}
                                onClick={() => quickRevoke(s.id)}
                                className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-900 hover:bg-red-100"
                              >
                                {busyId === s.id
                                  ? "Đang thu hồi…"
                                  : "Thu hồi ngay"}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
