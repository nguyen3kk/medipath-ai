"use client";

import { useEffect, useState } from "react";
import {
  DisclaimerBanner,
  SimulationBadge,
} from "../../components/StatusViews";
import { fetchBackendCapabilities, isAbortError } from "../../services/api";
import { ACTIVE_DEMO_PROFILE } from "../../services/fixtures";
import {
  type BackendCapabilities,
  DEFAULT_OFFLINE_CAPABILITIES,
} from "../../types/triage";

type TriState = "yes" | "no" | "unknown";

const TRI_OPTIONS: Array<{ value: TriState; label: string }> = [
  { value: "yes", label: "Có" },
  { value: "no", label: "Không" },
  { value: "unknown", label: "Chưa rõ" },
];

export default function ProfilePage() {
  const [capabilities, setCapabilities] = useState<BackendCapabilities>(
    DEFAULT_OFFLINE_CAPABILITIES,
  );
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">(
    "checking",
  );

  // Giữ rõ 3 trạng thái: không bao giờ biến ô bỏ trống thành "Không"
  const [gastritis, setGastritis] = useState<TriState>("yes");
  const [ibuprofenAllergy, setIbuprofenAllergy] = useState<TriState>("yes");
  const [pregnant, setPregnant] = useState<TriState>(
    ACTIVE_DEMO_PROFILE.isPregnant === true
      ? "yes"
      : ACTIVE_DEMO_PROFILE.isPregnant === false
        ? "no"
        : "unknown",
  );
  const [otherMeds, setOtherMeds] = useState<TriState>("unknown");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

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

  function handleSavePreview() {
    setSaving(true);
    setNotice("");
    setTimeout(() => {
      setSaving(false);
      setNotice(
        "Đã kiểm tra bản nháp cục bộ (chưa ghi DB vì backend chưa mở API PUT /health-profile). Mọi đánh giá cũ giữ nguyên health_profile_snapshot.",
      );
    }, 250);
  }

  const hasSafetyWarning =
    ibuprofenAllergy === "yes" ||
    pregnant === "yes" ||
    ibuprofenAllergy === "unknown" ||
    pregnant === "unknown";

  return (
    <div className="min-h-screen bg-[#f0f6f5] pb-14 text-[#103c40]">
      <DisclaimerBanner apiStatus={apiStatus} capabilities={capabilities} />

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold text-teal-950">
                Hồ sơ sức khỏe nền (Mô phỏng)
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Hiển thị cấu trúc dữ liệu tương ứng bảng{" "}
                <code>health_profiles</code> cho{" "}
                <strong>{ACTIVE_DEMO_PROFILE.displayName}</strong>.
              </p>
            </div>
            <SimulationBadge
              mode="fixture"
              label="Fixture cục bộ · Chờ PUT /health-profile"
            />
          </div>

          {hasSafetyWarning && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900"
            >
              <p className="font-bold">
                Lưu ý an toàn hồ sơ nền (mô phỏng)
              </p>
              <p className="mt-1 text-xs leading-relaxed">
                {ibuprofenAllergy === "yes" &&
                  "• Ghi nhận dị ứng Ibuprofen (dữ liệu giả) — chặn nhóm NSAID trong logic kiểm tra OTC. "}
                {pregnant === "yes" &&
                  "• Đang ghi nhận thai kỳ — cần thận trọng cao khi phân luồng. "}
                {(ibuprofenAllergy === "unknown" || pregnant === "unknown") &&
                  "• Có trường để ở trạng thái “Chưa rõ” — hệ thống tuyệt đối không tự suy diễn thành “Không”."}
              </p>
            </div>
          )}

          <div className="mt-5 space-y-4">
            {[
              {
                label: "Tiền sử bệnh nền: Viêm dạ dày (dữ liệu giả)",
                value: gastritis,
                onChange: setGastritis,
              },
              {
                label: "Dị ứng thuốc: Ibuprofen (dữ liệu giả)",
                value: ibuprofenAllergy,
                onChange: setIbuprofenAllergy,
              },
              {
                label: "Tình trạng thai kỳ",
                value: pregnant,
                onChange: setPregnant,
              },
              {
                label: "Thuốc đang sử dụng khác (chưa khai báo chi tiết)",
                value: otherMeds,
                onChange: setOtherMeds,
              },
            ].map((field) => (
              <fieldset
                key={field.label}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <legend className="px-1 text-sm font-semibold text-slate-900">
                  {field.label}
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TRI_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={saving}
                      aria-pressed={field.value === opt.value}
                      onClick={() => field.onChange(opt.value)}
                      className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                        field.value === opt.value
                          ? opt.value === "yes"
                            ? "border-teal-800 bg-teal-800 text-white"
                            : opt.value === "unknown"
                              ? "border-amber-600 bg-amber-600 text-white"
                              : "border-slate-700 bg-slate-700 text-white"
                          : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          <p className="mt-4 rounded-xl border border-teal-200 bg-teal-50/50 p-3 text-xs leading-relaxed text-slate-700">
            <strong>Bất biến snapshot:</strong> Theo <code>AGENTS.md</code>, mỗi
            lượt đánh giá trong <code>assessments</code> sao chép nguyên trạng{" "}
            <code>health_profiles</code> vào{" "}
            <code>health_profile_snapshot</code>. Cập nhật hồ sơ chỉ áp dụng cho
            lượt đánh giá mới, không sửa lại lịch sử cũ.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePreview}
              className="rounded-xl border border-teal-800 bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900"
            >
              {saving ? "Đang kiểm tra…" : "Lưu thử (bản nháp cục bộ)"}
            </button>
            <span className="text-xs text-slate-500">
              Chưa gửi dữ liệu lên server.
            </span>
          </div>

          {notice && (
            <p
              role="status"
              className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
            >
              {notice}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
