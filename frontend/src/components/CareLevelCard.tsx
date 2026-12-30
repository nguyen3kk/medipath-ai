"use client";

import {
  CARE_LEVEL_LABELS,
  type CareLevel,
  type ProviderItem,
} from "../types/triage";
import { LoadingState, SimulationBadge } from "./StatusViews";

const CARD_THEME: Record<
  CareLevel,
  {
    border: string;
    bg: string;
    text: string;
    iconBg: string;
    actionHint: string;
    description: string;
  }
> = {
  self_care: {
    border: "border-emerald-300",
    bg: "bg-emerald-50/70",
    text: "text-emerald-800",
    iconBg: "bg-emerald-700 text-white",
    actionHint: "Theo dõi tại nhà (mô phỏng)",
    description:
      "Chưa ghi nhận cờ đỏ trong ca mẫu. Theo dõi thêm diễn tiến; nếu không thuyên giảm hãy dùng nút “Chưa đỡ · Tái đánh giá” để tạo phiên tiếp theo trong cùng đợt.",
  },
  pharmacist: {
    border: "border-amber-300",
    bg: "bg-amber-50/80",
    text: "text-amber-900",
    iconBg: "bg-amber-800 text-white",
    actionHint: "Xem cơ sở mẫu loại pharmacy",
    description:
      "Phân luồng trao đổi thêm với dược sĩ (dữ liệu mô phỏng). Hệ thống không hiển thị danh mục thuốc OTC hay kê đơn tự động.",
  },
  doctor: {
    border: "border-orange-300",
    bg: "bg-orange-50/80",
    text: "text-orange-900",
    iconBg: "bg-orange-800 text-white",
    actionHint: "Xem phiếu bàn giao SBAR",
    description:
      "Cần người có chuyên môn xem xét trực tiếp. Đã chuẩn bị phiếu bàn giao SBAR giả lập từ dữ kiện của phiên.",
  },
  emergency: {
    border: "border-red-400",
    bg: "bg-red-50/90",
    text: "text-red-800",
    iconBg: "bg-red-700 text-white",
    actionHint: "Ưu tiên cảnh báo khẩn toàn chiều ngang",
    description:
      "Đã ngắt toàn bộ câu hỏi bổ sung. Hãy xem banner cảnh báo khẩn ở trên cùng và không trì hoãn để chờ danh mục cơ sở.",
  },
};

function LevelIcon({ level }: { level: CareLevel }) {
  if (level === "self_care") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 10v10h14V10" />
        <path d="m9 15 2 2 4-4" />
      </svg>
    );
  }
  if (level === "pharmacist") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="M12 8v8" />
        <path d="M8 12h8" />
      </svg>
    );
  }
  if (level === "doctor") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        <path d="M8 3v5a4 4 0 0 0 8 0V3" />
        <path d="M12 12v4a4 4 0 0 0 8 0v-2" />
        <circle cx="20" cy="12" r="2" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
    </svg>
  );
}

export default function CareLevelCard({
  level,
  source = "api",
  providers,
  providersStatus,
  providersSource,
}: {
  level: CareLevel;
  source?: "api" | "fixture";
  providers: ProviderItem[];
  providersStatus: "idle" | "loading" | "ok" | "error";
  providersSource: "api" | "fixture";
}) {
  const theme = CARD_THEME[level];

  const filteredProviders =
    level === "pharmacist"
      ? providers.filter((p) => p.type === "pharmacy")
      : level === "doctor"
        ? providers.filter((p) => p.type === "clinic" || p.type === "hospital")
        : level === "emergency"
          ? providers.filter((p) => p.has_emergency)
          : [];

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 ${theme.border} ${theme.bg}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${theme.iconBg}`}
          >
            <LevelIcon level={level} />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {theme.actionHint}
            </p>
            <h3 className={`mt-0.5 text-2xl font-extrabold ${theme.text}`}>
              {CARE_LEVEL_LABELS[level]}
            </h3>
          </div>
        </div>
        <SimulationBadge mode={source} />
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-800">
        {theme.description}
      </p>

      {(level === "pharmacist" ||
        level === "doctor" ||
        level === "emergency") && (
        <div className="mt-4 rounded-xl border border-slate-200/80 bg-white/90 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
              {level === "pharmacist"
                ? "Cơ sở nhà thuốc mẫu (GET /providers)"
                : level === "doctor"
                  ? "Cơ sở phòng khám / bệnh viện mẫu (GET /providers)"
                  : "Cơ sở có tiếp nhận cấp cứu mẫu (GET /providers · tải độc lập, không chặn cảnh báo)"}
            </p>
            <SimulationBadge
              mode={providersSource}
              label={
                providersSource === "api"
                  ? "Seed API (dữ liệu giả)"
                  : "Fixture cơ sở dự phòng"
              }
            />
          </div>
          {providersStatus === "loading" ? (
            <div className="mt-2">
              <LoadingState label="Đang tải danh mục cơ sở mẫu…" />
            </div>
          ) : providersStatus === "error" && filteredProviders.length === 0 ? (
            <p className="mt-2 text-xs text-slate-600">
              Không tải được danh mục cơ sở từ API. Kết quả phân luồng vẫn giữ
              nguyên.
            </p>
          ) : filteredProviders.length === 0 ? (
            <p className="mt-2 text-xs text-slate-600">
              Chưa có cơ sở phù hợp trong dữ liệu mẫu.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm text-slate-800">
              {filteredProviders.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                >
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-xs text-slate-600">
                    Loại: <code>{p.type}</code>
                    {p.has_emergency ? " · Có cấp cứu" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Chưa hỗ trợ đặt lịch thật hoặc lọc khoảng cách. Không tự tạo ngày
            khám hay tên bác sĩ.
          </p>
        </div>
      )}
    </div>
  );
}
