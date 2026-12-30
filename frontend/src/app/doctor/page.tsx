"use client";

import { useEffect, useState } from "react";
import {
  DisclaimerBanner,
  EmptyState,
  SimulationBadge,
} from "../../components/StatusViews";
import { fetchBackendCapabilities, isAbortError } from "../../services/api";
import {
  type BackendCapabilities,
  DEFAULT_OFFLINE_CAPABILITIES,
} from "../../types/triage";

export default function DoctorPortalPage() {
  const [capabilities, setCapabilities] = useState<BackendCapabilities>(
    DEFAULT_OFFLINE_CAPABILITIES,
  );
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">(
    "checking",
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchBackendCapabilities(controller.signal)
      .then((caps) => {
        if (!controller.signal.aborted) {
          setCapabilities(caps);
          setApiStatus(caps.online ? "online" : "offline");
        }
      })
      .catch((err) => {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setApiStatus("offline");
        }
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="min-h-screen bg-[#f0f6f5] pb-14 text-[#103c40]">
      <DisclaimerBanner apiStatus={apiStatus} capabilities={capabilities} />

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold text-teal-950">
                Bảng duyệt ca bác sĩ (/doctor)
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Cổng kiểm soát phân quyền theo đặc tả màn hình 06 trong{" "}
                <code>docs/ui-screens.md</code>.
              </p>
            </div>
            <SimulationBadge
              mode="fixture"
              label="Đã khóa quyền • Chờ GET /me & /doctor-reviews"
            />
          </div>

          <div
            role="alert"
            className="mt-5 rounded-xl border border-slate-300 bg-slate-100 p-4 text-sm text-slate-900"
          >
            <p className="font-bold">
              Chưa mở quyền truy cập bác sĩ trên bản demo hiện tại
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-700">
              <li>
                Backend hiện dùng một tài khoản người bệnh mẫu duy nhất, chưa có
                phiên xác thực bác sĩ (<code>GET /me</code>) hay hàng đợi phân
                công (<code>GET /doctor-reviews</code>).
              </li>
              <li>
                Theo quy tắc an toàn, giao diện{" "}
                <strong>không cho nhập <code>doctor_id</code> bằng tay</strong>,
                không tự cấp quyền và không hiển thị dữ liệu ca bệnh nào ở trang
                này.
              </li>
              <li>
                Để chạy demo quy trình tiếp nhận phiếu bàn giao SBAR, hãy dùng
                nút <strong>“Mô phỏng bác sĩ tiếp nhận”</strong> ngay trong
                trang chi tiết đợt bệnh.
              </li>
            </ul>
          </div>

          <div className="mt-4">
            <EmptyState
              title="Chưa có hồ sơ nào chờ duyệt"
              description="Khi API xác thực đa vai trò được triển khai ở giai đoạn sau, hàng đợi pending, phiếu SBAR và snapshot bất biến sẽ hiển thị tại đây."
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <a
              href="/records"
              className="rounded-xl border border-teal-400 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-950 hover:bg-teal-100 sm:text-sm"
            >
              Mở Hồ sơ đợt bệnh
            </a>
            <a
              href="/"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 sm:text-sm"
            >
              ← Quay lại trang Sàng lọc
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
