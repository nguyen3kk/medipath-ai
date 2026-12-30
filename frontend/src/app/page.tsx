"use client";
import History from "../components/History";
import Observations from "../components/Observations";
import { useState } from "react";
const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const choices = {
  home: "Tự chăm sóc",
  pharmacy: "Gặp dược sĩ",
  handoff: "Gặp bác sĩ",
  alert: "Cấp cứu",
};
const labels = {
  self_care: "Tự chăm sóc",
  pharmacist: "Gặp dược sĩ",
  doctor: "Gặp bác sĩ",
  emergency: "Cấp cứu",
};
type Result = {
  observations: Record<string, "present" | "absent" | "unknown">;
  episode_id: string;
  seq: number;
  level: keyof typeof labels;
  sbar: Record<string, string> | null;
};
export default function Page() {
  const [result, setResult] = useState<Result | null>(null);
  const [link, setLink] = useState<{ id: string; path: string } | null>(null);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const id = result?.episode_id;
  async function run(path: string, action: string, scenario?: string) {
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(api + path, {
        method: action === "revoke" ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: scenario ? JSON.stringify({ case: scenario }) : undefined,
      });
      if (!res.ok) throw Error();
      if (action === "revoke") {
        setLink(null);
        setNotice("Đã thu hồi liên kết.");
        return;
      }
      const data = await res.json();
      if (action === "share") setLink(data);
      else if (action === "review")
        setNotice("Đã lưu phản hồi bác sĩ giả lập.");
      else setResult(data);
    } catch {
      setNotice("Yêu cầu thất bại. Kiểm tra API và trạng thái phiên.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-4xl p-6 md:py-14">
      <header className="flex justify-between items-center">
        <strong className="text-2xl">✚ MediPath</strong>
        <span className="text-sm">DEMO • Dữ liệu giả lập</span>
      </header>
      <h1 className="mt-12 text-4xl font-bold">Thử luồng phân tuyến</h1>
      <p className="my-4">
        Chọn kịch bản để tạo đợt mới. Kết quả được lập trình sẵn, không dùng để
        chẩn đoán, kê đơn hay thay thế bác sĩ. Nếu có tình huống khẩn cấp, hãy
        liên hệ cấp cứu địa phương.
      </p>
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {Object.entries(choices).map(([key, label]) => (
          <button
            key={key}
            disabled={busy || !!link}
            onClick={() => run("/triage/start", "start", key)}
          >
            {label}
          </button>
        ))}
      </section>
      <section
        className="mt-6 rounded-2xl bg-white p-7 shadow-sm"
        aria-live="polite"
      >
        {result ? (
          <>
            <small>
              ĐỢT {id?.slice(0, 8)} · PHIÊN {result.seq}
            </small>
            <h2
              className={
                "text-3xl font-bold my-4 " +
                ({self_care:"text-emerald-700", pharmacist:"text-amber-800",doctor:"text-orange-800",emergency:"text-red-700"}[result.level])
              }
            >
              {labels[result.level]}
            </h2>
            {result.level==="emergency" && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 font-bold text-red-800">Cảnh báo mô phỏng · Dừng hỏi thêm. Nếu đây là tình huống khẩn cấp thực tế, hãy liên hệ cấp cứu địa phương.</p>}
            <Observations values={result.observations} />
            {result.sbar && (
              <div className="p-4 mb-5 bg-slate-50 rounded-xl">
                SBAR giả lập{" "}
                {Object.entries(result.sbar).map(([k, v]) => (
                  <p key={k}>
                    <b>{k}</b> · {v}
                  </p>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              {result.level !== "emergency" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run("/triage/" + id + "/reassess", "follow", "home")
                  }
                >
                  Chưa đỡ · Tái đánh giá
                </button>
              )}
              {result.sbar && (
                <button
                  disabled={busy}
                  onClick={() => run("/episodes/" + id + "/review", "review")}
                >
                  Mô phỏng bác sĩ tiếp nhận
                </button>
              )}
              {link ? (
                <>
                  <a href={api + link.path} target="_blank" rel="noreferrer">
                    Xem JSON chia sẻ
                  </a>
                  <button
                    disabled={busy}
                    onClick={() => run("/shares/" + link.id, "revoke")}
                  >
                    Thu hồi để mở đợt mới
                  </button>
                </>
              ) : (
                <button
                  disabled={busy}
                  onClick={() => run("/episodes/" + id + "/shares", "share")}
                >
                  Tạo link 24 giờ
                </button>
              )}
            </div>
          </>
        ) : (
          <p>
            Chưa có phiên. Thử “Tự chăm sóc”, sau đó chọn “Chưa đỡ” để xem phiếu
            bàn giao.
          </p>
        )}
        <p role="status" className="mt-3">
          {busy ? "Đang xử lý…" : notice}
        </p>
      </section>
      <History api={api} labels={labels} revision={result ? result.episode_id + ":" + result.seq : ""}/>
    </main>
  );
}
