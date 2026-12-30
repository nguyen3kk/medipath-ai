"use client";

import { useState } from "react";
import {
  SIMULATION_SCENARIOS,
  type SimulationScenarioId,
  advanceSimulatedConversation,
  startSimulatedConversation,
} from "../services/fixtures";
import {
  CARE_LEVEL_LABELS,
  type ConversationMessage,
  type ConversationTurnState,
  MAX_CONVERSATION_TURNS,
  OBSERVATION_LABELS,
  type ObservationState,
  type Scenario,
} from "../types/triage";
import Observations from "./Observations";
import { SimulationBadge } from "./StatusViews";

export default function ChatFrame({
  apiOnline,
  busy,
  onSyncToApi,
  onEmergencyChange,
  onUnavailableChange,
}: {
  apiOnline: boolean;
  busy: boolean;
  onSyncToApi: (scenario: Scenario) => void;
  onEmergencyChange: (
    payload: { redFlags: string[]; messages: string[]; trigger: string } | null,
  ) => void;
  onUnavailableChange: (active: boolean) => void;
}) {
  const [selectedId, setSelectedId] = useState<SimulationScenarioId | null>(
    null,
  );
  const [turnState, setTurnState] = useState<ConversationTurnState | null>(
    null,
  );
  const [messages, setMessages] = useState<ConversationMessage[]>([]);

  function resetChat() {
    setSelectedId(null);
    setTurnState(null);
    setMessages([]);
    onEmergencyChange(null);
    onUnavailableChange(false);
  }

  function startScenario(id: SimulationScenarioId) {
    const def =
      SIMULATION_SCENARIOS.find((s) => s.id === id) ?? SIMULATION_SCENARIOS[0];
    const next = startSimulatedConversation(id);
    setSelectedId(id);
    setTurnState(next);

    const log: ConversationMessage[] = [
      {
        id: `user-init-${Date.now()}`,
        sender: "user",
        text: def.initialPromptText,
        turn: 0,
      },
    ];

    if (next.stage === "questioning" && next.questions[0]) {
      log.push({
        id: `asst-q1-${Date.now()}`,
        sender: "assistant",
        text: next.questions[0],
        stage: "questioning",
        turn: next.turn_count,
      });
      onEmergencyChange(null);
      onUnavailableChange(false);
    } else if (next.stage === "emergency") {
      log.push({
        id: `asst-emg-${Date.now()}`,
        sender: "assistant",
        text: next.action_messages[0] ?? "Phát hiện cảnh báo khẩn cấp mô phỏng.",
        stage: "emergency",
        turn: next.turn_count,
      });
      onUnavailableChange(false);
      onEmergencyChange({
        redFlags: next.red_flags,
        messages: next.action_messages,
        trigger: `chat-${id}-${Date.now()}`,
      });
    } else if (next.stage === "unavailable") {
      log.push({
        id: `asst-unavail-${Date.now()}`,
        sender: "system",
        text:
          next.action_messages[0] ??
          "Dịch vụ tạm thời không khả dụng. Đã xóa kết quả phân luồng cũ.",
        stage: "unavailable",
        turn: 0,
      });
      onEmergencyChange(null);
      onUnavailableChange(true);
    }

    setMessages(log);
  }

  function reply(answer: ObservationState, forceRedFlagInterrupt = false) {
    if (!selectedId || !turnState || turnState.stage !== "questioning") return;
    const next = advanceSimulatedConversation(
      selectedId,
      turnState,
      answer,
      forceRedFlagInterrupt,
    );
    const stamp = Date.now();
    const userMsg: ConversationMessage = {
      id: `user-${stamp}`,
      sender: "user",
      text: forceRedFlagInterrupt
        ? "Giả lập xuất hiện triệu chứng cảnh báo giữa phiên: đau tức ngực dữ dội, khó thở."
        : OBSERVATION_LABELS[answer],
      answerState: forceRedFlagInterrupt ? "present" : answer,
      turn: turnState.turn_count,
    };

    const followUp: ConversationMessage[] = [userMsg];
    if (next.stage === "questioning" && next.questions[0]) {
      followUp.push({
        id: `asst-${stamp}`,
        sender: "assistant",
        text: next.questions[0],
        stage: "questioning",
        turn: next.turn_count,
      });
      onEmergencyChange(null);
      onUnavailableChange(false);
    } else if (next.stage === "classified" && next.level) {
      followUp.push({
        id: `asst-${stamp}`,
        sender: "assistant",
        text: `Hoàn tất phân luồng mô phỏng: ${CARE_LEVEL_LABELS[next.level]} (${next.level}). ${next.note ?? ""}`,
        stage: "classified",
        turn: next.turn_count,
      });
      onEmergencyChange(null);
      onUnavailableChange(false);
    } else if (next.stage === "emergency") {
      followUp.push({
        id: `asst-${stamp}`,
        sender: "assistant",
        text:
          next.action_messages[0] ??
          "Đã dừng hội thoại do phát hiện cờ đỏ mô phỏng.",
        stage: "emergency",
        turn: next.turn_count,
      });
      onUnavailableChange(false);
      onEmergencyChange({
        redFlags: next.red_flags,
        messages: next.action_messages,
        trigger: `chat-mid-${stamp}`,
      });
    }

    setTurnState(next);
    setMessages((prev) => [...prev, ...followUp]);
  }

  const maxTurns = turnState?.max_turns ?? MAX_CONVERSATION_TURNS;
  const currentTurn = turnState?.turn_count ?? 0;
  const progressPct = Math.min(100, Math.round((currentTurn / maxTurns) * 100));

  return (
    <section
      aria-labelledby="chat-frame-heading"
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="chat-frame-heading"
            className="text-lg font-bold text-teal-950"
          >
            Hội thoại sàng lọc mô phỏng (4 stage · tối đa 5 lượt)
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            Đồng bộ schema <code>TriageTurnOutput</code> (P1) và{" "}
            <code>Message</code> (P3). Chưa gọi LLM thật, chưa có route{" "}
            <code>POST /triage/message</code> trên <code>main</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SimulationBadge
            mode="fixture"
            label="Hội thoại Fixture mô phỏng"
          />
          {turnState && (
            <button
              type="button"
              onClick={resetChat}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Đặt lại hội thoại
            </button>
          )}
        </div>
      </div>

      {/* Chọn kịch bản hội thoại mô phỏng */}
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
          Chọn cụm tình huống mẫu để bắt đầu
        </p>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {SIMULATION_SCENARIOS.map((item) => {
            const active = selectedId === item.id;
            const isDanger = item.id === "chest_pain_alert";
            const isUnavail = item.id === "service_unavailable";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => startScenario(item.id)}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? isDanger
                      ? "border-red-600 bg-red-50 ring-1 ring-red-400"
                      : isUnavail
                        ? "border-slate-600 bg-slate-100 ring-1 ring-slate-400"
                        : "border-teal-700 bg-teal-50 ring-1 ring-teal-500"
                    : isDanger
                      ? "border-red-200 bg-red-50/40 hover:bg-red-50"
                      : isUnavail
                        ? "border-slate-300 bg-slate-50 hover:bg-slate-100"
                        : "border-slate-200 bg-white hover:bg-teal-50/50"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      isDanger
                        ? "bg-red-100 text-red-800"
                        : isUnavail
                          ? "bg-slate-200 text-slate-800"
                          : "bg-teal-100 text-teal-900"
                    }`}
                  >
                    {item.shortTag}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900">
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  {item.summary}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Thanh tiến độ lượt hỏi */}
      {turnState && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
            <span>
              Trạng thái:{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-slate-900">
                {turnState.stage}
              </code>{" "}
              · {turnState.clusterLabel}
            </span>
            <span>
              Lượt hỏi {currentTurn}/{maxTurns}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Tiến độ lượt hỏi mô phỏng"
            aria-valuemin={0}
            aria-valuemax={maxTurns}
            aria-valuenow={currentTurn}
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200"
          >
            <div
              className={`h-full transition-all ${
                turnState.stage === "emergency"
                  ? "bg-red-600"
                  : turnState.stage === "unavailable"
                    ? "bg-slate-500"
                    : "bg-teal-700"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Nội dung hội thoại */}
      <div
        aria-live="polite"
        className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
      >
        {messages.length === 0 ? (
          <p className="text-sm text-slate-600">
            Chọn một cụm tình huống mẫu ở trên để xem quy trình hỏi đáp 1 câu
            mỗi lượt, tách biệt <strong>Có / Không / Chưa rõ</strong>, cắt ngang
            cờ đỏ và xử lý <code>unavailable</code>.
          </p>
        ) : (
          messages.map((m) => {
            const isUser = m.sender === "user";
            const isSys = m.sender === "system";
            return (
              <div
                key={m.id}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words sm:max-w-[80%] ${
                    isUser
                      ? "bg-teal-800 text-white"
                      : isSys
                        ? "border border-slate-300 bg-slate-200 text-slate-900"
                        : m.stage === "emergency"
                          ? "border border-red-300 bg-red-50 font-semibold text-red-900"
                          : "border border-slate-200 bg-white text-slate-900"
                  }`}
                >
                  <p className="mb-0.5 text-[11px] font-semibold opacity-80">
                    {isUser
                      ? "Bạn (mô phỏng)"
                      : isSys
                        ? "Hệ thống"
                        : "MediPath (mô phỏng)"}
                  </p>
                  <p>{m.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Lựa chọn nhanh khi questioning */}
      {turnState?.stage === "questioning" && (
        <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-teal-900">
            Trả lời nhanh cho câu hỏi lượt {turnState.turn_count}/
            {turnState.max_turns}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => reply("present")}
              className="rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              ✓ Có (present)
            </button>
            <button
              type="button"
              onClick={() => reply("absent")}
              className="rounded-xl border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            >
              ✕ Không (absent)
            </button>
            <button
              type="button"
              onClick={() => reply("unknown")}
              className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
            >
              ? Chưa rõ (unknown)
            </button>
            <button
              type="button"
              onClick={() => reply("present", true)}
              className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              ⚠ Thử cờ đỏ giữa phiên
            </button>
          </div>
          {turnState.note && (
            <p className="mt-2 text-xs text-slate-700">{turnState.note}</p>
          )}
        </div>
      )}

      {/* Trạng thái unavailable — màu trung tính, không gán mức thấp */}
      {turnState?.stage === "unavailable" && (
        <div
          role="alert"
          className="mt-4 rounded-xl border-2 border-slate-400 bg-slate-100 p-4 text-slate-900"
        >
          <p className="text-base font-extrabold">
            Chưa thể phân luồng (stage: unavailable)
          </p>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">
            {turnState.action_messages[0]}
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Đã xóa kết quả phân luồng cũ (không mặc định màu xanh). Hãy thử lại
            hoặc liên hệ cơ sở y tế nếu cần kiểm tra.
          </p>
          <button
            type="button"
            onClick={() => startScenario("cold_mild")}
            className="mt-3 rounded-lg border border-slate-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-200"
          >
            Thử lại với kịch bản mẫu khác
          </button>
        </div>
      )}

      {/* Tóm tắt quan sát & nút đồng bộ sang API đợt bệnh thật */}
      {turnState && turnState.stage !== "unavailable" && (
        <div className="mt-4">
          <Observations values={turnState.observations} />
          {(turnState.stage === "classified" ||
            turnState.stage === "emergency") &&
            turnState.suggestedScenario && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <span className="text-xs text-slate-700">
                  Kết quả hội thoại hiện là{" "}
                  <strong>fixture mô phỏng</strong>.
                  {turnState.stage === "classified" && turnState.level
                    ? ` Mức dự kiến: ${CARE_LEVEL_LABELS[turnState.level]}.`
                    : " Cờ đỏ đã ngắt hội thoại."}
                </span>
                <button
                  type="button"
                  disabled={!apiOnline || busy}
                  onClick={() =>
                    turnState.suggestedScenario &&
                    onSyncToApi(turnState.suggestedScenario)
                  }
                  className="rounded-xl border border-teal-800 bg-teal-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-900"
                >
                  {apiOnline
                    ? `Ghi đợt bệnh mẫu vào API (case: ${turnState.suggestedScenario})`
                    : "API chưa kết nối — chưa thể ghi đợt"}
                </button>
              </div>
            )}
        </div>
      )}

      {/* Ô nhập tự do luôn bị khóa */}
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
          placeholder="Chỉ dùng các nút lựa chọn có cấu trúc ở trên — không nhập dữ liệu bệnh nhân thật."
          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 placeholder:text-slate-500 disabled:cursor-not-allowed"
        />
      </div>
    </section>
  );
}
