"use client";

import { useState } from "react";
import {
  API_BASE_URL,
  formatApiError,
  maskSharePath,
  readSharedRecord,
} from "../services/api";
import {
  ApiClientError,
  CARE_LEVEL_LABELS,
  type EpisodeShareMeta,
  type ShareLinkCreated,
  type SharedRecordResponse,
} from "../types/triage";
import { SbarCard } from "./EpisodeTimeline";
import { LoadingState, SimulationBadge } from "./StatusViews";

export default function SharePanel({
  episodeId,
  link,
  revokedPath,
  persistedShares = [],
  busy,
  onCreateShare,
  onRevokeShare,
  onRevokePersistedShare,
}: {
  episodeId: string;
  link: ShareLinkCreated | null;
  revokedPath: string | null;
  persistedShares?: EpisodeShareMeta[];
  busy: boolean;
  onCreateShare: () => void;
  onRevokeShare: () => void;
  onRevokePersistedShare?: (shareId: string) => void;
}) {
  const [previewState, setPreviewState] = useState<
    "idle" | "loading" | "ok" | "gone" | "error"
  >("idle");
  const [previewData, setPreviewData] = useState<SharedRecordResponse | null>(
    null,
  );
  const [previewMessage, setPreviewMessage] = useState("");
  const [checkedPath, setCheckedPath] = useState<string | null>(null);

  async function inspectShare(path: string) {
    setPreviewState("loading");
    setPreviewMessage("");
    setCheckedPath(maskSharePath(path));
    try {
      const data = await readSharedRecord(path);
      setPreviewData(data);
      setPreviewState("ok");
      setPreviewMessage(
        `Đã đọc bản chia sẻ hợp lệ (${data.history.length} phiên · synthetic=${String(data.synthetic)}).`,
      );
    } catch (err) {
      // Quan trọng: xóa sạch dữ liệu cũ khi HTTP 410 hoặc lỗi đọc link
      setPreviewData(null);
      if (err instanceof ApiClientError && err.status === 410) {
        setPreviewState("gone");
        setPreviewMessage("Liên kết đã hết hạn hoặc đã bị thu hồi (HTTP 410).");
      } else {
        setPreviewState("error");
        setPreviewMessage(formatApiError(err));
      }
    }
  }

  const currentLinkMeta = link
    ? persistedShares.find((s) => s.id === link.id) ?? null
    : null;
  const activePersisted = persistedShares.filter(
    (s) => !s.revoked_at && (!link || s.id !== link.id),
  );
  const revokedPersisted = persistedShares.filter((s) => Boolean(s.revoked_at));

  return (
    <div className="no-print rounded-xl border border-slate-200 bg-slate-50/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-teal-950">
            Chia sẻ tạm thời 24 giờ & Thu hồi (HTTP 410)
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            Liên kết chỉ chia sẻ dữ liệu giả lập của đợt{" "}
            <code className="rounded bg-white px-1 py-0.5 font-mono">
              {episodeId.slice(0, 8)}
            </code>
            , phản ánh cả các phiên được thêm sau khi tạo.{" "}
            {persistedShares.length > 0
              ? "Backend hỗ trợ trả danh sách id/hạn (không trả token thô) nên có thể thu hồi sau khi tải lại trang."
              : "Tải lại trang trên bản API cũ sẽ mất mã thu hồi trong bộ nhớ — hãy thu hồi trước khi rời trang khi demo."}
          </p>
        </div>
        <SimulationBadge mode="api" label="API /shares & /share/{token}" />
      </div>

      <div className="mt-3 flex flex-wrap gap-2.5">
        {link ? (
          <>
            <button
              type="button"
              disabled={busy || previewState === "loading"}
              onClick={() => inspectShare(link.path)}
              className="rounded-xl border border-teal-400 bg-white px-3.5 py-2 text-xs font-semibold text-teal-950 hover:bg-teal-50 sm:text-sm"
            >
              Đọc thử dữ liệu chia sẻ
            </button>
            <a
              href={link.path}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-950 hover:bg-teal-100 sm:text-sm"
            >
              Mở trang chia sẻ ({maskSharePath(link.path)})
            </a>
            <a
              href={API_BASE_URL + link.path}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 sm:text-sm"
            >
              Xem JSON cổng API
            </a>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPreviewData(null);
                setPreviewState("idle");
                setPreviewMessage("");
                onRevokeShare();
              }}
              className="rounded-xl border border-red-400 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-900 hover:bg-red-100 sm:text-sm"
            >
              Thu hồi liên kết để mở đợt mới
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPreviewData(null);
              setPreviewState("idle");
              setPreviewMessage("");
              onCreateShare();
            }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
          >
            Tạo link chia sẻ 24 giờ
          </button>
        )}

        {!link && revokedPath && (
          <button
            type="button"
            disabled={busy || previewState === "loading"}
            onClick={() => inspectShare(revokedPath)}
            className="rounded-xl border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-900 hover:bg-red-50 sm:text-sm"
          >
            Kiểm tra lại link vừa thu hồi (xác minh HTTP 410)
          </button>
        )}
      </div>

      {link && currentLinkMeta && (
        <p className="mt-2 text-xs font-medium text-teal-900">
          Liên kết đang mở (ID: <code>{link.id.slice(0, 8)}</code>) · Hết hạn:{" "}
          <code>{currentLinkMeta.expires_at.slice(0, 19).replace("T", " ")} UTC</code>
        </p>
      )}

      {/* Danh sách link khôi phục từ GET /episodes?include_details=true (không có token thô) */}
      {(activePersisted.length > 0 || revokedPersisted.length > 0) && (
        <div className="mt-3.5 rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-xs font-bold text-slate-800">
            Liên kết đã lưu trên máy chủ (không hiển thị token thô)
          </p>
          <ul className="mt-2 space-y-2 text-xs">
            {activePersisted.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/50 px-3 py-2"
              >
                <div className="min-w-0">
                  <code className="font-mono font-semibold text-slate-900">
                    ID: {s.id.slice(0, 8)}
                  </code>
                  <span className="ml-2 text-emerald-800 font-semibold">
                    Đang hiệu lực
                  </span>
                  <span className="ml-2 text-slate-600">
                    Hết hạn: {s.expires_at.slice(0, 19).replace("T", " ")} UTC
                  </span>
                </div>
                {onRevokePersistedShare && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRevokePersistedShare(s.id)}
                    className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
                  >
                    Thu hồi (DELETE /shares/{s.id.slice(0, 8)})
                  </button>
                )}
              </li>
            ))}
            {revokedPersisted.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-600"
              >
                <code className="font-mono">ID: {s.id.slice(0, 8)}</code>
                <span>
                  Đã thu hồi:{" "}
                  {s.revoked_at?.slice(0, 19).replace("T", " ")} UTC
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-2 text-[11px] text-slate-500">
        Ghi chú: Giao diện che token trên màn hình và{" "}
        <strong>không prefetch</strong> để tránh cộng thêm lượt xem (
        <code>view_count</code>). In tóm tắt dùng chế độ in trình duyệt (chưa
        có mã QR riêng).
      </p>

      {previewState === "loading" && (
        <div className="mt-3">
          <LoadingState label="Đang đọc dữ liệu từ /share/<redacted>…" />
        </div>
      )}

      {previewState === "gone" && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900"
        >
          <p className="font-bold">
            Liên kết đã hết hạn hoặc đã bị thu hồi (HTTP 410).
          </p>
          <p className="mt-1 text-xs text-red-800">
            Đường dẫn kiểm tra: <code>{checkedPath ?? "/share/<redacted>"}</code>{" "}
            · Dữ liệu xem trước cũ đã bị xóa khỏi giao diện.
          </p>
        </div>
      )}

      {previewState === "error" && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-slate-300 bg-slate-100 p-3.5 text-sm text-slate-900"
        >
          <p className="font-bold">Không đọc được liên kết chia sẻ</p>
          <p className="mt-1 text-xs text-slate-700">{previewMessage}</p>
        </div>
      )}

      {previewState === "ok" && previewData && (
        <div className="mt-3 space-y-2.5 rounded-xl border border-teal-200 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-teal-950">{previewMessage}</span>
            <code className="text-slate-500">{checkedPath}</code>
          </div>
          <ol className="space-y-2">
            {previewData.history.map((item) => (
              <li
                key={item.assessment_id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    Phiên {item.seq} ·{" "}
                    {CARE_LEVEL_LABELS[item.level] ?? item.level}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {item.assessment_id.slice(0, 8)}
                  </span>
                </div>
                {item.sbar && (
                  <div className="mt-2">
                    <SbarCard sbar={item.sbar} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
