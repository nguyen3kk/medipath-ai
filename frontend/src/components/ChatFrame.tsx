"use client";

import { useRef, useState } from "react";
import { formatApiError, sendTriageMessage } from "../services/api";
import {
  SIMULATION_SCENARIOS,
  type SimulationScenarioId,
  advanceSimulatedConversation,
  startSimulatedConversation,
} from "../services/fixtures";
import {
  ApiClientError,
  CARE_LEVEL_LABELS,
  type ConversationMessage,
  type ConversationTurnState,
  MAX_CONVERSATION_TURNS,
  OBSERVATION_LABELS,
  type ObservationState,
  SCENARIO_LABELS,
  type Scenario,
  type TriageResponse,
} from "../types/triage";
import Observations from "./Observations";
import { LoadingState, SimulationBadge } from "./StatusViews";

const API_CONVERSATION_CASES: Array<{
  caseId: Scenario;
  tag: string;
  title: string;
  summary: string;
  sampleText: string;
}> = [
  {
    caseId: "home",
    tag: "API · TC01",
    title: "Ca nhẹ (home)",
    summary: "Đau họng nhẹ, sổ mũi trong, không sốt rõ → phân luồng qua adapter.",
    sampleText: "Em bị đau họng nhẹ, sổ mũi trong, không sốt từ sáng nay.",
  },
  {
    caseId: "pharmacy",
    tag: "API · TC03",
    title: "Tư vấn dược sĩ (pharmacy)",
    summary: "Ho khan, ngạt mũi nhẹ → không trả danh mục thuốc OTC.",
    sampleText: "Tôi bị ho khan, ngạt mũi nhẹ 2 ngày, muốn hỏi mua thuốc hỗ trợ.",
  },
  {
    caseId: "handoff",
    tag: "API · TC02 (nhiều lượt)",
    title: "Sốt cao giao thoa (handoff)",
    summary:
      "Hỏi tối đa 5 lượt Có/Không/Chưa rõ (chấm xuất huyết), lưu phiên trên DB thật.",
    sampleText: "Tôi bị sốt 39 độ 2 ngày nay, đau đầu và nhức mỏi người.",
  },
  {
    caseId: "alert",
    tag: "API · TC04 (Cờ đỏ)",
    title: "Cảnh báo tim mạch (alert)",
    summary:
      "Ưu tiên cắt ngang RF_CHEST_PAIN_CARDIAC ngay lượt 1, kể cả khi adapter lỗi.",
    sampleText:
      "Tôi đang đau tức ngực dữ dội lan lên tay trái, khó thở và vã mồ hôi.",
  },
];

export default function ChatFrame({
  apiOnline,
  hasConversationApi = false,
  hasActiveShare = false,
  busy,
  onSyncToApi,
  onApiEpisodeCreated,
  onEmergencyChange,
  onUnavailableChange,
}: {
  apiOnline: boolean;
  hasConversationApi?: boolean;
  hasActiveShare?: boolean;
  busy: boolean;
  onSyncToApi: (scenario: Scenario) => void;
  onApiEpisodeCreated?: (episode: TriageResponse) => void;
  onEmergencyChange: (
    payload: { redFlags: string[]; messages: string[]; trigger: string } | null,
  ) => void;
  onUnavailableChange: (active: boolean) => void;
}) {
  const [mode, setMode] = useState<"auto" | "fixture">("auto");
  const useLiveApi = hasConversationApi && apiOnline && mode === "auto";

  const [selectedId, setSelectedId] = useState<SimulationScenarioId | null>(
    null,
  );
  const [activeApiCase, setActiveApiCase] = useState<Scenario | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [lastPendingAnswer, setLastPendingAnswer] =
    useState<ObservationState | null>(null);
  const [turnState, setTurnState] = useState<ConversationTurnState | null>(
    null,
  );
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const chatInFlightRef = useRef(false);

  function resetChat() {
    setSelectedId(null);
    setActiveApiCase(null);
    setActiveSessionId(null);
    setLastPendingAnswer(null);
    setTurnState(null);
    setMessages([]);
    setChatError("");
    onEmergencyChange(null);
    onUnavailableChange(false);
  }

  async function startLiveApiCase(scenario: Scenario) {
    if (chatInFlightRef.current) return;
    const meta =
      API_CONVERSATION_CASES.find((c) => c.caseId === scenario) ??
      API_CONVERSATION_CASES[0];

    chatInFlightRef.current = true;
    setChatBusy(true);
    setChatError("");
    setSelectedId(null);
    setActiveApiCase(scenario);
    setActiveSessionId(null);
    setLastPendingAnswer(null);
    onEmergencyChange(null);
    onUnavailableChange(false);

    const initMsg: ConversationMessage = {
      id: `user-api-init-${Date.now()}`,
      sender: "user",
      text: `[Ca mẫu ${scenario}] ${meta.sampleText}`,
      turn: 0,
    };
    setMessages([initMsg]);

    try {
      const res = await sendTriageMessage({ case: scenario });
      if (!res.ok) {
        const failTurn = res.unavailableTurn;
        setTurnState({
          ...failTurn,
          isFixture: false,
          clusterLabel: `API POST /triage/message (${scenario})`,
          note: "Adapter trả HTTP 503 unavailable — không ghi đợt bệnh hay đánh giá lỗi vào DB.",
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-503-${Date.now()}`,
            sender: "system",
            text: failTurn.action_messages[0],
            stage: "unavailable",
            turn: 0,
          },
        ]);
        onUnavailableChange(true);
        return;
      }

      const d = res.data;
      setActiveSessionId(d.session_id ?? null);
      const nextState: ConversationTurnState = {
        ...d,
        isFixture: false,
        clusterLabel: `API trực tiếp · ${SCENARIO_LABELS[scenario]}`,
        suggestedScenario: scenario,
        note:
          d.stage === "questioning"
            ? "Phiên đang thu thập thông tin trên backend (chưa tạo assessment)."
            : "Đã lưu phiên và đánh giá vào cơ sở dữ liệu API.",
      };
      setTurnState(nextState);

      const replyText =
        d.stage === "questioning"
          ? d.questions.join(" ")
          : d.stage === "emergency"
            ? d.action_messages[0] ||
              "Phát hiện cờ đỏ mô phỏng — đã dừng toàn bộ câu hỏi tiếp theo."
            : `Hoàn tất phân luồng API: ${d.level ? CARE_LEVEL_LABELS[d.level] : ""} (${d.level ?? "—"}).`;

      setMessages((prev) => [
        ...prev,
        {
          id: `asst-api-${Date.now()}`,
          sender: "assistant",
          text: replyText,
          stage: d.stage,
          turn: d.turn_count,
        },
      ]);

      if (d.stage === "emergency") {
        onEmergencyChange({
          redFlags: d.red_flags,
          messages: d.action_messages,
          trigger: `live-chat-${d.session_id ?? Date.now()}`,
        });
      }

      if (d.level && d.episode_id && d.assessment_id) {
        onApiEpisodeCreated?.({
          episode_id: d.episode_id,
          session_id: d.session_id,
          assessment_id: d.assessment_id,
          seq: 1,
          red_flags: d.red_flags,
          level: d.level,
          observations: d.observations,
          sbar: d.sbar,
          source: "api",
        });
      }
    } catch (err) {
      setTurnState(null);
      setChatError(formatApiError(err));
      onUnavailableChange(true);
    } finally {
      chatInFlightRef.current = false;
      setChatBusy(false);
    }
  }

  async function replyLiveApi(answer: ObservationState) {
    if (
      !activeApiCase ||
      !activeSessionId ||
      chatInFlightRef.current ||
      !turnState
    ) {
      return;
    }

    chatInFlightRef.current = true;
    setChatBusy(true);
    setChatError("");
    setLastPendingAnswer(answer);

    const stamp = Date.now();
    setMessages((prev) => [
      ...prev,
      {
        id: `user-api-${stamp}`,
        sender: "user",
        text: `${OBSERVATION_LABELS[answer]} (${answer})`,
        answerState: answer,
        turn: turnState.turn_count,
      },
    ]);

    try {
      const res = await sendTriageMessage({
        case: activeApiCase,
        session_id: activeSessionId,
        answer,
      });

      if (!res.ok) {
        // HTTP 503: giữ nguyên session_id để người dùng có thể thử gửi lại lượt vừa lỗi
        setTurnState((prev) => ({
          ...res.unavailableTurn,
          isFixture: false,
          clusterLabel: prev?.clusterLabel ?? `API (${activeApiCase})`,
          session_id: activeSessionId,
          turn_count: prev?.turn_count ?? 0,
          max_turns: prev?.max_turns ?? MAX_CONVERSATION_TURNS,
          note: "HTTP 503: phiên trước vẫn được giữ nguyên trên backend, không ghi nhận lượt thất bại.",
        }));
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-503-${Date.now()}`,
            sender: "system",
            text: res.unavailableTurn.action_messages[0],
            stage: "unavailable",
            turn: turnState.turn_count,
          },
        ]);
        onUnavailableChange(true);
        return;
      }

      setLastPendingAnswer(null);
      const d = res.data;
      const nextState: ConversationTurnState = {
        ...d,
        isFixture: false,
        clusterLabel: `API trực tiếp · ${SCENARIO_LABELS[activeApiCase]}`,
        suggestedScenario: activeApiCase,
      };
      setTurnState(nextState);
      onUnavailableChange(false);

      const replyText =
        d.stage === "questioning"
          ? d.questions.join(" ")
          : d.stage === "emergency"
            ? d.action_messages[0] ||
              "Phát hiện cờ đỏ mô phỏng — đã dừng hỏi."
            : `Hoàn tất phân luồng API: ${d.level ? CARE_LEVEL_LABELS[d.level] : ""} (${d.level ?? "—"}).`;

      setMessages((prev) => [
        ...prev,
        {
          id: `asst-api-${Date.now()}`,
          sender: "assistant",
          text: replyText,
          stage: d.stage,
          turn: d.turn_count,
        },
      ]);

      if (d.stage === "emergency") {
        onEmergencyChange({
          redFlags: d.red_flags,
          messages: d.action_messages,
          trigger: `live-chat-mid-${Date.now()}`,
        });
      }

      if (d.level && d.episode_id && d.assessment_id) {
        onApiEpisodeCreated?.({
          episode_id: d.episode_id,
          session_id: d.session_id,
          assessment_id: d.assessment_id,
          seq: 1,
          red_flags: d.red_flags,
          level: d.level,
          observations: d.observations,
          sbar: d.sbar,
          source: "api",
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setChatError(
          "Phiên hội thoại đã chốt hoặc đã đạt giới hạn 5 lượt (HTTP 409). Hãy đặt lại để bắt đầu phiên mới.",
        );
      } else {
        setChatError(formatApiError(err));
      }
    } finally {
      chatInFlightRef.current = false;
      setChatBusy(false);
    }
  }

  function startScenario(id: SimulationScenarioId) {
    const def =
      SIMULATION_SCENARIOS.find((s) => s.id === id) ?? SIMULATION_SCENARIOS[0];
    const next = startSimulatedConversation(id);
    setSelectedId(id);
    setActiveApiCase(null);
    setActiveSessionId(null);
    setLastPendingAnswer(null);
    setChatError("");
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

  function replyFixture(
    answer: ObservationState,
    forceRedFlagInterrupt = false,
  ) {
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
            {useLiveApi ? (
              <>
                Đang kết nối trực tiếp{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                  POST /triage/message
                </code>{" "}
                (backend lưu phiên &amp; triệu chứng vào DB; vẫn dùng câu mẫu
                giả lập, không gọi LLM thật).
              </>
            ) : (
              <>
                Đồng bộ schema <code>TriageTurnOutput</code> (P1) và{" "}
                <code>Message</code> (P3). Chưa gọi LLM thật;{" "}
                {hasConversationApi
                  ? "bạn đang chọn xem bộ fixture cục bộ."
                  : "backend hiện tại chưa mở POST /triage/message nên tự động dùng fixture."}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SimulationBadge
            mode={useLiveApi ? "api" : "fixture"}
            label={
              useLiveApi
                ? "API trực tiếp • POST /triage/message"
                : "Hội thoại Fixture mô phỏng"
            }
          />
          {hasConversationApi && apiOnline && (
            <button
              type="button"
              disabled={chatBusy}
              onClick={() => {
                resetChat();
                setMode((m) => (m === "auto" ? "fixture" : "auto"));
              }}
              className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-950 hover:bg-teal-100"
            >
              {mode === "auto"
                ? "Chuyển thử Fixture cục bộ"
                : "Dùng API POST /triage/message"}
            </button>
          )}
          {turnState && (
            <button
              type="button"
              disabled={chatBusy}
              onClick={resetChat}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              Đặt lại hội thoại
            </button>
          )}
        </div>
      </div>

      {/* Bộ nút khởi tạo */}
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
          {useLiveApi
            ? "Chọn ca mẫu gửi trực tiếp POST /triage/message"
            : "Chọn cụm tình huống fixture để bắt đầu"}
        </p>

        {useLiveApi ? (
          <>
            {hasActiveShare && (
              <p
                role="status"
                className="mb-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
              >
                Đang có liên kết chia sẻ chưa thu hồi ở đợt phía trên. Hãy thu
                hồi liên kết trước khi mở đợt hội thoại API mới.
              </p>
            )}
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {API_CONVERSATION_CASES.map((item) => {
                const active = activeApiCase === item.caseId;
                const isDanger = item.caseId === "alert";
                return (
                  <button
                    key={item.caseId}
                    type="button"
                    disabled={chatBusy || busy || hasActiveShare}
                    onClick={() => startLiveApiCase(item.caseId)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? isDanger
                        ? "border-red-600 bg-red-50 ring-1 ring-red-400"
                        : "border-teal-700 bg-teal-50 ring-1 ring-teal-500"
                      : isDanger
                        ? "border-red-200 bg-red-50/40 hover:bg-red-50"
                        : "border-slate-200 bg-white hover:bg-teal-50/50"
                  }`}
                >
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      isDanger
                        ? "bg-red-100 text-red-800"
                        : "bg-teal-100 text-teal-900"
                    }`}
                  >
                    {item.tag}
                  </span>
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
          </>
        ) : (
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
        )}
      </div>

      {chatBusy && (
        <div className="mt-4">
          <LoadingState label="Đang gửi lượt hội thoại tới POST /triage/message…" />
        </div>
      )}

      {chatError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-slate-300 bg-slate-100 p-3.5 text-sm text-slate-900"
        >
          <p className="font-bold">Không thể xử lý lượt hội thoại</p>
          <p className="mt-1 text-xs text-slate-700">{chatError}</p>
        </div>
      )}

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
              {turnState.session_id && (
                <>
                  {" "}
                  · Phiên{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-900">
                    {turnState.session_id.slice(0, 8)}
                  </code>
                </>
              )}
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
            {useLiveApi
              ? "Chọn một ca mẫu phía trên để mở phiên hội thoại trực tiếp trên FastAPI (tách biệt Có / Không / Chưa rõ, tối đa 5 lượt, cắt ngang cờ đỏ)."
              : "Chọn một cụm tình huống mẫu ở trên để xem quy trình hỏi đáp 1 câu mỗi lượt, tách biệt Có / Không / Chưa rõ, cắt ngang cờ đỏ và xử lý unavailable."}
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
                        : useLiveApi
                          ? "MediPath API (mô phỏng)"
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
              disabled={chatBusy}
              onClick={() =>
                useLiveApi && !turnState.isFixture
                  ? replyLiveApi("present")
                  : replyFixture("present")
              }
              className="rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              ✓ Có (present)
            </button>
            <button
              type="button"
              disabled={chatBusy}
              onClick={() =>
                useLiveApi && !turnState.isFixture
                  ? replyLiveApi("absent")
                  : replyFixture("absent")
              }
              className="rounded-xl border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            >
              ✕ Không (absent)
            </button>
            <button
              type="button"
              disabled={chatBusy}
              onClick={() =>
                useLiveApi && !turnState.isFixture
                  ? replyLiveApi("unknown")
                  : replyFixture("unknown")
              }
              className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
            >
              ? Chưa rõ (unknown)
            </button>
            {turnState.isFixture && (
              <button
                type="button"
                onClick={() => replyFixture("present", true)}
                className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
              >
                ⚠ Thử cờ đỏ giữa phiên
              </button>
            )}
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
            Đã xóa kết quả phân luồng cũ (không mặc định màu xanh).
            {turnState.note ? ` ${turnState.note}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {!turnState.isFixture &&
              activeApiCase &&
              activeSessionId &&
              lastPendingAnswer && (
                <button
                  type="button"
                  disabled={chatBusy}
                  onClick={() => replyLiveApi(lastPendingAnswer)}
                  className="rounded-lg border border-teal-600 bg-teal-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-900"
                >
                  Thử gửi lại lượt vừa rồi ({OBSERVATION_LABELS[lastPendingAnswer]})
                </button>
              )}
            <button
              type="button"
              disabled={chatBusy}
              onClick={() =>
                useLiveApi
                  ? startLiveApiCase("home")
                  : startScenario("cold_mild")
              }
              className="rounded-lg border border-slate-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-200"
            >
              Thử lại với kịch bản mẫu khác
            </button>
          </div>
        </div>
      )}

      {/* Tóm tắt quan sát & nút đồng bộ (khi dùng fixture) */}
      {turnState && turnState.stage !== "unavailable" && (
        <div className="mt-4">
          <Observations values={turnState.observations} />
          {turnState.isFixture &&
            (turnState.stage === "classified" ||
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
          {!turnState.isFixture &&
            turnState.episode_id &&
            (turnState.stage === "classified" ||
              turnState.stage === "emergency") && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                ✓ Đã ghi đợt bệnh{" "}
                <code className="font-mono">
                  {turnState.episode_id.slice(0, 8)}
                </code>{" "}
                lên API và đồng bộ vào khu vực Kết quả / Timeline phía trên.
              </p>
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
