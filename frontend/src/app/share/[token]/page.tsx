"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SbarCard } from "../../../components/EpisodeTimeline";
import {
  DisclaimerBanner,
  EmptyState,
  ErrorState,
  LoadingState,
  SimulationBadge,
} from "../../../components/StatusViews";
import {
  formatApiError,
  isAbortError,
  maskSharePath,
  readSharedRecord,
} from "../../../services/api";
import {
  ApiClientError,
  CARE_LEVEL_LABELS,
  type SharedRecordResponse,
} from "../../../types/triage";

export default function SharedRecordPage() {
  const params = useParams<{ token: string }>();
  const rawToken = typeof params?.token === "string" ? params.token : "";

  const [status, setStatus] = useState<"loading" | "ok" | "gone" | "error">(
    "loading",
  );
  const [data, setData] = useState<SharedRecordResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const load = useCallback(
    (signal?: AbortSignal) => {
      if (!rawToken) {
        setData(null);
        setStatus("gone");
        setErrorMsg("Liên kết đã hết hạn hoặc đã bị thu hồi (HTTP 410).");
        return;
      }
      setStatus("loading");
      setErrorMsg("");
      readSharedRecord(rawToken, signal)
        .then((res) => {
          if (signal?.aborted) return;
          setData(res);
          setStatus("ok");
        })
        .catch((err) => {
          if (isAbortError(err) || signal?.aborted) return;
          // Xóa dữ liệu cũ ngay lập tức khi hết hạn / thu hồi / lỗi
          setData(null);
          if (err instanceof ApiClientError && err.status === 410) {
            setStatus("gone");
            setErrorMsg("Liên kết đã hết hạn hoặc đã bị thu hồi (HTTP 410).");
          } else {
            setStatus("error");
            setErrorMsg(formatApiError(err));
          }
        });
    },
    [rawToken],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, reloadTick]);

  return (
    <div className="min-h-screen bg-[#f0f6f5] pb-14 text-[#103c40]">
      <DisclaimerBanner
        apiStatus={
          status === "ok" || status === "gone"
            ? "online"
            : status === "error"
              ? "offline"
              : "checking"
        }
      />

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
          <a
            href="/records"
            className="rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-xs font-semibold text-teal-950 hover:bg-teal-50 sm:text-sm"
          >
            ← Hồ sơ đợt bệnh
          </a>
          <div className="flex flex-wrap gap-2">
            {status === "ok" && data && (
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-950 hover:bg-teal-100 sm:text-sm"
              >
                In bản chia sẻ (mô phỏng)
              </button>
            )}
            <button
              type="button"
              disabled={status === "loading"}
              onClick={() => setReloadTick((n) => n + 1)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 sm:text-sm"
            >
              Kiểm tra lại hiệu lực link
            </button>
          </div>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-teal-950 sm:text-2xl">
                Bản chia sẻ đợt bệnh mô phỏng
              </h1>
              <p className="mt-1 text-xs text-slate-600">
                Đường dẫn (đã che token):{" "}
                <code>{maskSharePath("/share/" + rawToken)}</code>
              </p>
            </div>
            <SimulationBadge mode="api" label="Dữ liệu giả lập" />
          </div>

          <div className="mt-5">
            {status === "loading" && (
              <LoadingState label="Đang tải bản chia sẻ từ API…" />
            )}

            {status === "gone" && (
              <ErrorState
                title="Liên kết đã hết hạn hoặc đã bị thu hồi"
                message={errorMsg}
                onRetry={() => setReloadTick((n) => n + 1)}
                retryLabel="Thử kiểm tra lại"
              />
            )}

            {status === "error" && (
              <ErrorState
                title="Không thể tải bản chia sẻ"
                message={errorMsg}
                onRetry={() => setReloadTick((n) => n + 1)}
                retryLabel="Thử lại"
              />
            )}

            {status === "ok" && data && (
              <>
                {!data.history.length ? (
                  <EmptyState
                    title="Chưa có phiên nào trong đợt chia sẻ"
                    description="Bản ghi hợp lệ nhưng chưa có phiên đánh giá."
                  />
                ) : (
                  <ol className="space-y-3">
                    {data.history.map((item) => (
                      <li
                        key={item.assessment_id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            Phiên {item.seq} ·{" "}
                            {CARE_LEVEL_LABELS[item.level] ?? item.level}
                          </span>
                          <span className="font-mono text-xs text-slate-500">
                            A: {item.assessment_id.slice(0, 8)}
                          </span>
                        </div>
                        {item.sbar && (
                          <div className="mt-3">
                            <SbarCard sbar={item.sbar} />
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
