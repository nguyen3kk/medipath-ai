"use client";

import { DISCLAIMER_TEXT, EMERGENCY_NOTICE_TEXT } from "../types/triage";

export function DisclaimerBanner({
  apiStatus,
}: {
  apiStatus: "checking" | "online" | "offline";
}) {
  const badgeStyle =
    apiStatus === "online"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : apiStatus === "offline"
        ? "bg-amber-50 text-amber-900 border-amber-300"
        : "bg-slate-100 text-slate-700 border-slate-200";
  const badgeText =
    apiStatus === "online"
      ? "API mô phỏng: Đã kết nối"
      : apiStatus === "offline"
        ? "API mô phỏng: Mất kết nối (chỉ dùng fixture cục bộ)"
        : "Đang kiểm tra kết nối API…";

  return (
    <div className="border-b border-teal-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-5xl px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-xl tracking-tight text-teal-950">
              ✚ MediPath
            </strong>
            <span className="inline-flex items-center rounded-full border border-teal-300 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
              DEMO • Dữ liệu giả lập
            </span>
          </div>
          <span
            role="status"
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeStyle}`}
          >
            {badgeText}
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
          {DISCLAIMER_TEXT}
        </p>
        <p className="mt-1 text-xs font-medium text-red-800">
          {EMERGENCY_NOTICE_TEXT}
        </p>
      </div>
    </div>
  );
}

export function SimulationBadge({
  mode,
  label,
}: {
  mode: "api" | "fixture";
  label?: string;
}) {
  if (mode === "api") {
    return (
      <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
        {label ?? "API trực tiếp • Dữ liệu giả lập"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
      {label ?? "Fixture mô phỏng cục bộ (chưa gọi LLM/route mới)"}
    </span>
  );
}

export function LoadingState({
  label = "Đang tải dữ liệu…",
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700"
    >
      <span
        aria-hidden="true"
        className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-teal-700 border-t-transparent"
      />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-4 text-sm text-slate-700">
      <p className="font-semibold text-slate-900">{title}</p>
      {description && <p className="mt-1 text-slate-600">{description}</p>}
    </div>
  );
}

export function ErrorState({
  title = "Chưa hoàn tất yêu cầu",
  message,
  onRetry,
  retryLabel = "Thử lại",
  extraAction,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  extraAction?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-3.5 text-sm text-slate-900"
    >
      <p className="font-bold">{title}</p>
      <p className="mt-1 leading-relaxed text-slate-700">{message}</p>
      {(onRetry || extraAction) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-200"
            >
              {retryLabel}
            </button>
          )}
          {extraAction}
        </div>
      )}
    </div>
  );
}
