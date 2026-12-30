"use client";

import { useEffect, useState } from "react";
import { fetchEpisodes, formatApiError, isAbortError } from "../services/api";
import type { CareLevel, EpisodeSummary } from "../types/triage";
import { EmptyState, ErrorState, LoadingState } from "./StatusViews";

const LEVEL_PILL: Record<CareLevel, string> = {
  self_care: "border-emerald-300 bg-emerald-50 text-emerald-800",
  pharmacist: "border-amber-300 bg-amber-50 text-amber-900",
  doctor: "border-orange-300 bg-orange-50 text-orange-900",
  emergency: "border-red-300 bg-red-50 text-red-800",
};

export default function History({
  labels,
  revision,
  activeEpisodeId,
  refreshTrigger = 0,
  includeDetails = false,
  onSelectEpisode,
}: {
  api?: string;
  labels: Record<string, string>;
  revision: string;
  activeEpisodeId?: string | null;
  refreshTrigger?: number;
  includeDetails?: boolean;
  onSelectEpisode?: (episode: EpisodeSummary) => void;
}) {
  const [rows, setRows] = useState<EpisodeSummary[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setErrMsg("");
    fetchEpisodes({ includeDetails, signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setRows(data);
          setStatus("ok");
        }
      })
      .catch((err) => {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setErrMsg(formatApiError(err));
          setStatus("error");
        }
      });
    return () => controller.abort();
  }, [tick, revision, refreshTrigger, includeDetails]);

  return (
    <section
      id="episode-history"
      aria-labelledby="history-heading"
      className="no-print mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="history-heading" className="text-lg font-bold text-teal-950">
            Lịch sử đợt mô phỏng (
            {includeDetails
              ? "GET /episodes?include_details=true"
              : "GET /episodes"}
            )
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Chỉ hiển thị đúng dữ liệu từ API (mã đợt rút gọn, số phiên, mức
            cuối{includeDetails ? ", số link chia sẻ đang mở" : ""}). Thứ tự theo
            UUID, không phải thời gian gần nhất.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/records"
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            Quản lý hồ sơ đợt →
          </a>
          <button
            type="button"
            onClick={() => setTick((t) => t + 1)}
            disabled={status === "loading"}
            className="rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-xs font-semibold text-teal-950 hover:bg-teal-50 sm:text-sm"
          >
            Tải lại
          </button>
        </div>
      </header>

      <div aria-live="polite" className="mt-4">
        {status === "loading" ? (
          <LoadingState label="Đang tải lịch sử đợt từ API…" />
        ) : status === "error" ? (
          <ErrorState
            title="Không thể tải lịch sử đợt"
            message={
              errMsg ||
              "Không thể tải lịch sử. Kiểm tra kết nối API trước khi thử lại."
            }
            onRetry={() => setTick((t) => t + 1)}
            retryLabel="Thử lại"
          />
        ) : !rows.length ? (
          <EmptyState
            title="Chưa có đợt nào."
            description="Chọn một kịch bản ở trên để tạo đợt bệnh mô phỏng đầu tiên."
          />
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {rows.map((r) => {
              const isCurrent =
                !!activeEpisodeId && r.episode_id === activeEpisodeId;
              const pill = r.latest_level
                ? LEVEL_PILL[r.latest_level]
                : "border-slate-300 bg-slate-100 text-slate-700";
              const openShares =
                r.shares?.filter((s) => !s.revoked_at).length ?? 0;
              return (
                <li
                  key={r.episode_id}
                  className={`flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 text-sm ${
                    isCurrent ? "bg-teal-50/70" : "bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-900">
                      {r.episode_id.slice(0, 8)}
                    </code>
                    {isCurrent && (
                      <span className="rounded-full border border-teal-300 bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-900">
                        Đang mở
                      </span>
                    )}
                    <span className="text-xs text-slate-600">
                      {r.session_count} phiên
                    </span>
                    {openShares > 0 && (
                      <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        {openShares} link mở
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${pill}`}
                    >
                      {r.latest_level
                        ? labels[r.latest_level] ?? r.latest_level
                        : "Chưa có đánh giá"}
                    </span>
                    {includeDetails && onSelectEpisode && r.history?.length ? (
                      <button
                        type="button"
                        onClick={() => onSelectEpisode(r)}
                        className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-semibold text-teal-950 hover:bg-teal-50"
                      >
                        Xem trên trang
                      </button>
                    ) : null}
                    <a
                      href={`/episodes/${r.episode_id}`}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Chi tiết
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
