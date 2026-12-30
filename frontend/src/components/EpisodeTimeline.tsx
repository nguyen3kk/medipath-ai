"use client";

import {
  CARE_LEVEL_LABELS,
  type CareLevel,
  type SbarSummary,
  type TriageResponse,
} from "../types/triage";
import Observations from "./Observations";

const LEVEL_BADGE: Record<CareLevel, string> = {
  self_care: "border-emerald-300 bg-emerald-50 text-emerald-800",
  pharmacist: "border-amber-300 bg-amber-50 text-amber-900",
  doctor: "border-orange-300 bg-orange-50 text-orange-900",
  emergency: "border-red-300 bg-red-50 text-red-800",
};

const SBAR_LABELS: Record<string, string> = {
  S: "S — Tình huống (Situation)",
  B: "B — Bối cảnh (Background)",
  A: "A — Đánh giá sơ bộ (Assessment)",
  R: "R — Đề nghị xem xét (Recommendation)",
};

export function SbarCard({ sbar }: { sbar: SbarSummary }) {
  return (
    <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 text-sm text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-orange-950">
          Phiếu bàn giao SBAR (dữ liệu giả lập)
        </p>
        <span className="rounded-full border border-orange-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-orange-900">
          Không phải kết luận y khoa
        </span>
      </div>
      <dl className="mt-2.5 space-y-2">
        {Object.entries(sbar).map(([k, v]) => (
          <div
            key={k}
            className="rounded-lg border border-orange-100 bg-white/90 px-3 py-2"
          >
            <dt className="text-xs font-bold text-orange-900">
              {SBAR_LABELS[k] ?? k}
            </dt>
            <dd className="mt-0.5 text-sm leading-relaxed text-slate-800 break-words">
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function EpisodeTimeline({
  sessions,
  busy,
  reviewState,
  hasEnhancedReassess = false,
  showDetailLink = true,
  onReassessHome,
  onReassessImproved,
  onReassessAlert,
  onSimulateReview,
}: {
  sessions: TriageResponse[];
  busy: boolean;
  reviewState: "idle" | "done" | "conflict";
  hasEnhancedReassess?: boolean;
  showDetailLink?: boolean;
  onReassessHome: () => void;
  onReassessImproved?: () => void;
  onReassessAlert: () => void;
  onSimulateReview: () => void;
}) {
  if (!sessions.length) return null;

  const sorted = [...sessions].sort((a, b) => a.seq - b.seq);
  const latest = sorted[sorted.length - 1];
  const episodeId = latest.episode_id;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-teal-950">
              Diễn tiến cùng đợt bệnh (Timeline theo seq)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Mã đợt:{" "}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-900">
                {episodeId.slice(0, 8)}
              </code>{" "}
              · {sorted.length} phiên ·{" "}
              {hasEnhancedReassess
                ? "có expected_seq chặn gửi lặp (HTTP 409)."
                : "chưa có API chi tiết đợt / expected_seq trên backend này."}
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            {showDetailLink && (
              <a
                href={`/episodes/${episodeId}`}
                className="rounded-lg border border-teal-300 bg-white px-3 py-1 text-xs font-semibold text-teal-950 hover:bg-teal-50"
              >
                Mở trang chi tiết đợt →
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              In tóm tắt
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
          {sorted.map((s, idx) => (
            <span
              key={`${s.episode_id}-${s.seq}`}
              className="inline-flex items-center gap-1.5"
            >
              {idx > 0 && (
                <span aria-hidden="true" className="font-bold text-slate-400">
                  →
                </span>
              )}
              <span
                className={`rounded-full border px-2.5 py-0.5 font-semibold ${LEVEL_BADGE[s.level]}`}
              >
                P{s.seq}: {CARE_LEVEL_LABELS[s.level]}
                {s.seq > 1 && s.improved === true
                  ? " (Đã đỡ)"
                  : s.seq > 1 && s.improved === false
                    ? " (Chưa đỡ)"
                    : ""}
              </span>
            </span>
          ))}
        </div>

        <ol className="mt-4 space-y-3">
          {sorted.map((s, idx) => {
            const prev = idx > 0 ? sorted[idx - 1] : null;
            return (
              <li
                key={`${s.episode_id}-step-${s.seq}`}
                className="rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 items-center rounded-md bg-teal-900 px-2 font-mono text-xs font-bold text-white">
                      PHIÊN {s.seq}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${LEVEL_BADGE[s.level]}`}
                    >
                      {CARE_LEVEL_LABELS[s.level]} ({s.level})
                    </span>
                    {s.seq > 1 && s.improved === true && (
                      <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                        ✓ Đã đỡ (giữ mức theo dõi)
                      </span>
                    )}
                    {s.seq > 1 && s.improved === false && (
                      <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                        Chưa đỡ (tái đánh giá)
                      </span>
                    )}
                    {prev && prev.level !== s.level && (
                      <span className="text-xs font-semibold text-slate-700">
                        Chuyển mức: {CARE_LEVEL_LABELS[prev.level]} →{" "}
                        {CARE_LEVEL_LABELS[s.level]}
                      </span>
                    )}
                  </div>
                  {s.assessment_id && (
                    <span className="font-mono text-[11px] text-slate-500">
                      A: {s.assessment_id.slice(0, 8)}
                    </span>
                  )}
                </div>

                {s.red_flags && s.red_flags.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-red-800">
                      Cờ đỏ:
                    </span>
                    {s.red_flags.map((rf) => (
                      <code
                        key={rf}
                        className="rounded border border-red-300 bg-red-50 px-2 py-0.5 font-mono text-[11px] font-bold text-red-800 break-all"
                      >
                        {rf}
                      </code>
                    ))}
                  </div>
                )}

                {Object.keys(s.observations ?? {}).length > 0 && (
                  <div className="mt-3">
                    <Observations values={s.observations} />
                  </div>
                )}

                {s.sbar && <SbarCard sbar={s.sbar} />}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Thanh hành động tái đánh giá & tiếp nhận giả lập */}
      <div className="no-print space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2.5">
          {latest.level !== "emergency" && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={onReassessHome}
                className="rounded-xl border border-teal-700 bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900"
              >
                Chưa đỡ · Tái đánh giá
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onReassessAlert}
                className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-900 hover:bg-red-100"
              >
                Chưa đỡ + Cờ đỏ mô phỏng
              </button>
            </>
          )}

          {hasEnhancedReassess && onReassessImproved ? (
            latest.level !== "emergency" && (
              <button
                type="button"
                disabled={busy}
                onClick={onReassessImproved}
                className="rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                ✓ Đã đỡ · Ghi nhận thuyên giảm
              </button>
            )
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              title="Chưa hỗ trợ: endpoint /reassess hiện luôn ghi improved=false"
              className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-500 disabled:cursor-not-allowed"
            >
              Đã đỡ (chưa mở API)
            </button>
          )}

          {latest.sbar && reviewState !== "conflict" && (
            <button
              type="button"
              disabled={busy || reviewState === "done"}
              onClick={onSimulateReview}
              className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-2.5 text-sm font-semibold text-orange-900 hover:bg-orange-100"
            >
              {reviewState === "done"
                ? "✓ Đã mô phỏng tiếp nhận (demo_received)"
                : "Mô phỏng bác sĩ tiếp nhận"}
            </button>
          )}
        </div>

        <p className="text-xs leading-relaxed text-slate-600">
          {hasEnhancedReassess ? (
            <>
              Backend hỗ trợ <code>improved=true</code> (giữ nguyên mức cũ,
              không hạ <code>emergency</code>) và <code>expected_seq</code>{" "}
              (chặn gửi lặp bằng HTTP <code>409</code>).
            </>
          ) : (
            <>
              Lưu ý hợp đồng: Nút <strong>“Đã đỡ”</strong> bị khóa vì{" "}
              <code>POST /triage/&#123;eid&#125;/reassess</code> trên backend
              hiện tại luôn ghi <code>improved = false</code>.
            </>
          )}{" "}
          Nút <strong>“Mô phỏng bác sĩ tiếp nhận”</strong> chỉ ghi nhận giả lập,
          không cấp quyền bác sĩ thật và không tự tạo ngày khám.
        </p>

        {reviewState === "done" && (
          <p
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900"
          >
            Đã ghi nhận phản hồi bác sĩ giả lập (<code>demo_received</code>).
            Đây không phải xác nhận chuyên môn từ bác sĩ thật.
          </p>
        )}
      </div>
    </div>
  );
}
