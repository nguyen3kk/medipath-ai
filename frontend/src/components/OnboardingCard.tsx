"use client";

import { useState } from "react";
import { ACTIVE_DEMO_PROFILE } from "../services/fixtures";
import { SimulationBadge } from "./StatusViews";

const FOUR_STEPS = [
  {
    step: "1",
    title: "Tiếp nhận mô phỏng",
    desc: "Chọn kịch bản hoặc trả lời câu hỏi có cấu trúc (đã khóa nhập tự do).",
  },
  {
    step: "2",
    title: "Sàng lọc & cảnh báo",
    desc: "Phân loại 4 mức độ chăm sóc; ưu tiên cắt ngang ngay khi có cờ đỏ.",
  },
  {
    step: "3",
    title: "Tái đánh giá & SBAR",
    desc: "Khi báo “Chưa đỡ” sẽ tạo phiên tiếp theo trong cùng đợt kèm phiếu bàn giao.",
  },
  {
    step: "4",
    title: "Lưu trữ & chia sẻ 24h",
    desc: "Theo dõi lịch sử đợt bệnh, tạo link chia sẻ tạm thời và thu hồi khi cần.",
  },
];

export default function OnboardingCard({
  acknowledged,
  onAcknowledge,
  onResetAcknowledge,
}: {
  acknowledged: boolean;
  onAcknowledge: () => void;
  onResetAcknowledge: () => void;
}) {
  const [checked, setChecked] = useState(acknowledged);
  const [showError, setShowError] = useState(false);

  function handleConfirm() {
    if (!checked) {
      setShowError(true);
      return;
    }
    setShowError(false);
    onAcknowledge();
  }

  if (acknowledged) {
    return (
      <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-teal-950">
              Hồ sơ demo: {ACTIVE_DEMO_PROFILE.displayName}
            </span>
            <SimulationBadge mode="api" label="Đã xác nhận chế độ mô phỏng" />
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Bệnh nền giả: {ACTIVE_DEMO_PROFILE.chronicConditions.join(", ")} ·
            Dị ứng giả: {ACTIVE_DEMO_PROFILE.allergies.join(", ")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setChecked(true);
            setShowError(false);
            onResetAcknowledge();
          }}
          className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
        >
          Xem lại giới thiệu
        </button>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="onboarding-heading"
      className="mt-5 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1
          id="onboarding-heading"
          className="text-2xl font-bold tracking-tight text-teal-950 sm:text-3xl"
        >
          Sàng lọc sơ bộ & phân luồng y tế (Mô phỏng)
        </h1>
        <SimulationBadge
          mode="fixture"
          label="Không dùng dữ liệu bệnh nhân thật"
        />
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
        MediPath thử nghiệm quy trình 4 bước khép kín để hỗ trợ phân luồng sơ
        bộ tại tuyến cơ sở. Phiên bản này dùng dữ liệu giả lập,{" "}
        <strong>không chẩn đoán khẳng định</strong>,{" "}
        <strong>không kê đơn hay tư vấn thuốc</strong> và không kết nối bệnh
        viện thật.
      </p>

      <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {FOUR_STEPS.map((item) => (
          <li
            key={item.step}
            className="rounded-xl border border-slate-200 bg-slate-50/80 p-3"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-800 text-xs font-bold text-white">
                {item.step}
              </span>
              <span className="text-sm font-bold text-slate-900">
                {item.title}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {item.desc}
            </p>
          </li>
        ))}
      </ol>

      <div className="mt-4 rounded-xl border border-slate-200 bg-teal-50/40 p-3.5 text-xs text-slate-700 sm:text-sm">
        <p className="font-semibold text-teal-950">
          Hồ sơ giả đang được gắn mặc định ở backend:{" "}
          {ACTIVE_DEMO_PROFILE.displayName}
        </p>
        <p className="mt-1">
          Bệnh nền giả:{" "}
          <strong>{ACTIVE_DEMO_PROFILE.chronicConditions.join(", ")}</strong> ·
          Dị ứng giả:{" "}
          <strong>{ACTIVE_DEMO_PROFILE.allergies.join(", ")}</strong>
        </p>
        <p className="mt-1 text-xs text-slate-600">{ACTIVE_DEMO_PROFILE.note}</p>
      </div>

      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => {
              setChecked(e.target.checked);
              if (e.target.checked) setShowError(false);
            }}
            className="mt-1 h-4 w-4 shrink-0 rounded border-slate-400 accent-teal-800"
          />
          <span>
            Tôi hiểu đây là bản mô phỏng dùng dữ liệu giả, không thay thế tư vấn
            hoặc quyết định của bác sĩ.
          </span>
        </label>

        {showError && (
          <p role="alert" className="text-xs font-semibold text-red-700">
            Vui lòng tích xác nhận hiểu phạm vi mô phỏng trước khi bấm bắt đầu
            (lưu ý khẩn cấp phía trên luôn mở sẵn).
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleConfirm}
            className="rounded-xl border border-teal-800 bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900"
          >
            Bắt đầu phiên sàng lọc mô phỏng
          </button>
          <span className="text-xs text-slate-600">
            Bạn vẫn có thể dùng ngay 4 nút kịch bản dự phòng ở bên dưới để demo
            nhanh.
          </span>
        </div>
      </div>
    </section>
  );
}
