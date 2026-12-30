"use client";

import { useEffect, useRef } from "react";
import { EMERGENCY_NOTICE_TEXT } from "../types/triage";

export default function EmergencyBanner({
  redFlags = [],
  messages = [],
  sourceLabel,
  focusTrigger,
}: {
  redFlags?: string[];
  messages?: string[];
  sourceLabel: string;
  focusTrigger: string;
}) {
  const bannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bannerRef.current?.focus();
  }, [focusTrigger]);

  return (
    <div
      ref={bannerRef}
      tabIndex={-1}
      role="alert"
      aria-live="assertive"
      className="rounded-2xl border-2 border-red-600 bg-red-50 p-5 text-red-950 shadow-sm outline-none sm:p-6"
    >
      <div className="flex flex-wrap items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-700 text-white"
        >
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
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-extrabold tracking-tight text-red-800 sm:text-xl">
              CẢNH BÁO KHẨN CẤP (MÔ PHỎNG) · ĐÃ DỪNG HỎI THÊM
            </h2>
            <span className="inline-flex items-center rounded-full border border-red-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-red-800">
              {sourceLabel}
            </span>
          </div>

          <p className="mt-2 text-sm font-bold leading-relaxed text-red-900">
            {EMERGENCY_NOTICE_TEXT}
          </p>

          <p className="mt-1.5 text-xs leading-relaxed text-red-800">
            Ưu tiên hiển thị ngay lập tức — không chờ tải danh mục cơ sở y tế
            hay hoàn tất thêm câu hỏi. Đã ẩn nút “Chưa đỡ · Tái đánh giá” để
            tránh trì hoãn xử lý.
          </p>

          {redFlags.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-red-900">
                Mã cờ đỏ phát hiện:
              </span>
              {redFlags.map((flag) => (
                <code
                  key={flag}
                  className="rounded-lg border border-red-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-red-800 break-all"
                >
                  {flag}
                </code>
              ))}
            </div>
          )}

          {messages.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-900">
              {messages.map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
