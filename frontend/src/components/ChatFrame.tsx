"use client";

import { SimulationBadge } from "./StatusViews";

export default function ChatFrame() {
  return (
    <section
      aria-labelledby="chat-frame-heading"
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="chat-frame-heading"
          className="text-lg font-bold text-teal-950"
        >
          Khung hội thoại sàng lọc (chuẩn bị hợp đồng 4 stage)
        </h2>
        <SimulationBadge
          mode="fixture"
          label="Fixture cục bộ · Chờ POST /triage/message"
        />
      </div>

      <p className="mt-2 text-sm text-slate-600">
        Khung trò chuyện theo 4 trạng thái{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
          questioning
        </code>
        ,{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
          classified
        </code>
        ,{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
          emergency
        </code>
        ,{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
          unavailable
        </code>
        . Tương tác lựa chọn nhanh và thanh tiến độ 5 lượt sẽ được hoàn thiện ở
        bước tiếp theo.
      </p>

      <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">Trợ lý MediPath (mô phỏng)</p>
        <p>
          Chưa có phiên hội thoại nhiều lượt nào đang mở. Trong lúc chờ P3 mở
          route <code>POST /triage/message</code> trên <code>main</code>, bạn có
          thể chạy ngay 4 kịch bản dự phòng phía trên để gọi trực tiếp API thật.
        </p>
      </div>

      <div className="mt-4">
        <label
          htmlFor="locked-symptom-input"
          className="block text-xs font-semibold text-slate-700"
        >
          Ô nhập triệu chứng tự do (đã khóa an toàn trong bản mô phỏng)
        </label>
        <input
          id="locked-symptom-input"
          type="text"
          disabled
          value=""
          placeholder="Đã khóa nhập tự do để ngăn đưa dữ liệu bệnh nhân thật và tư vấn ngoài kịch bản."
          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 placeholder:text-slate-500 disabled:cursor-not-allowed"
        />
      </div>
    </section>
  );
}
