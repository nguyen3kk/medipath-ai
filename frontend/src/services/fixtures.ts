import {
  type CareLevel,
  type ConversationTurnState,
  type DemoProfileSummary,
  MAX_CONVERSATION_TURNS,
  type ObservationState,
  type ProviderItem,
  type Scenario,
  type TriageResponse,
} from "../types/triage";

/**
 * Hồ sơ giả lập đang dùng mặc định ở backend (USER = 1111... trong db/seed.sql).
 * Lưu ý: Tài khoản Bình (2222...) chỉ có trong seed để kiểm thử tách chủ sở hữu phía API.
 * UI KHÔNG gửi user_id hoặc doctor_id lên máy chủ.
 */
export const ACTIVE_DEMO_PROFILE: DemoProfileSummary = {
  displayName: "Nguyễn Văn An (Hồ sơ Demo)",
  chronicConditions: ["Viêm dạ dày (dữ liệu giả)"],
  allergies: ["Ibuprofen (dữ liệu giả)"],
  currentMedications: [],
  isPregnant: false,
  note: "Hồ sơ mẫu cố định từ seed.sql. Snapshot được chụp lại tại từng lần đánh giá và không bị sửa đổi ngược về quá khứ.",
};

export const SYNTHETIC_TURN_DISCLAIMER =
  "Dữ liệu mô phỏng, chưa thẩm định lâm sàng; không chẩn đoán hoặc gợi ý thuốc.";

export type SimulationScenarioId =
  | "cold_mild"
  | "cough_pharmacy"
  | "fever_overlap_dengue"
  | "chest_pain_alert"
  | "service_unavailable"
  | "max_turns_unclear";

export interface SimulationStep {
  question: string;
  observationCode: string;
  /** Thông báo khi trả lời `present` ở câu hỏi cảnh báo giữa phiên */
  presentTriggersRedFlag?: {
    id: string;
    message: string;
  };
}

export interface SimulationScenarioDef {
  id: SimulationScenarioId;
  title: string;
  shortTag: string;
  summary: string;
  clusterLabel: string;
  mappedCase: Scenario;
  initialPromptText: string;
  initialObservations: Record<string, ObservationState>;
  steps: SimulationStep[];
  defaultOutcomeLevel: CareLevel;
  defaultReason: string;
  forceUnavailable?: boolean;
  immediateRedFlags?: Array<{ id: string; message: string }>;
  forceExhaustTurns?: boolean;
}

/**
 * Bộ kịch bản hội thoại mô phỏng đồng bộ với `data/knowledge/conditions.json`
 * và `data/knowledge/red_flags.json`. KHÔNG gọi LLM thật, KHÔNG gợi ý thuốc OTC.
 */
export const SIMULATION_SCENARIOS: SimulationScenarioDef[] = [
  {
    id: "cold_mild",
    title: "Đau họng nhẹ, sổ mũi trong",
    shortTag: "Ca nhẹ (TC01)",
    summary: "Cụm hô hấp trên: phân biệt cảm lạnh thông thường với cúm mùa.",
    clusterLabel: "Cụm sốt & hô hấp trên (mô phỏng)",
    mappedCase: "home",
    initialPromptText:
      "Tình huống giả lập: Em bị đau họng nhẹ, sổ mũi trong, không sốt rõ từ sáng nay.",
    initialObservations: {
      sore_throat: "present",
      runny_nose: "present",
      fever_high: "unknown",
    },
    steps: [
      {
        question:
          "Trong ca mô phỏng này, có ghi nhận sốt cao đột ngột >= 38.5°C không?",
        observationCode: "fever_high",
      },
      {
        question:
          "Có xuất hiện dấu hiệu đau tức ngực hoặc khó thở cần cảnh báo khẩn không?",
        observationCode: "dyspnea",
        presentTriggersRedFlag: {
          id: "RF_SEVERE_DYSPNEA",
          message:
            "Dấu hiệu suy hô hấp cấp mô phỏng. Cần liên hệ cấp cứu địa phương ngay lập tức.",
        },
      },
    ],
    defaultOutcomeLevel: "self_care",
    defaultReason: "mild_upper_respiratory_pattern",
  },
  {
    id: "cough_pharmacy",
    title: "Ho khan, ngạt mũi nhẹ",
    shortTag: "Tư vấn dược sĩ (TC03)",
    summary:
      "Cụm hô hấp trên: phân luồng gặp dược sĩ mà không hiển thị danh mục thuốc OTC.",
    clusterLabel: "Cụm sốt & hô hấp trên (mô phỏng)",
    mappedCase: "pharmacy",
    initialPromptText:
      "Tình huống giả lập: Tôi ho khan, ngạt mũi nhẹ 2 ngày, muốn hỏi hướng hỗ trợ ban đầu.",
    initialObservations: {
      dry_cough: "present",
      nasal_congestion: "present",
      fever_high: "unknown",
    },
    steps: [
      {
        question:
          "Trong ca mô phỏng, người bệnh có sốt cao đột ngột kèm đau nhức mình mẩy không?",
        observationCode: "fever_high",
      },
      {
        question:
          "Có dấu hiệu khó thở dữ dội hoặc đau ngực đột ngột nào không?",
        observationCode: "chest_pain",
        presentTriggersRedFlag: {
          id: "RF_CHEST_PAIN_CARDIAC",
          message:
            "Có dấu hiệu cảnh báo tim mạch cấp tính (mô phỏng). Hãy liên hệ cấp cứu địa phương ngay.",
        },
      },
    ],
    defaultOutcomeLevel: "pharmacist",
    defaultReason: "pharmacist_guidance_requested_no_otc_returned",
  },
  {
    id: "fever_overlap_dengue",
    title: "Sốt cao giao thoa cúm / nghi sốt xuất huyết",
    shortTag: "Trùng triệu chứng (TC02)",
    summary:
      "Phân biệt phủ định và chưa rõ khi có triệu chứng chồng lấp; luôn dừng khi có cờ đỏ.",
    clusterLabel: "Cụm sốt & hô hấp trên · Phân biệt biến thể",
    mappedCase: "handoff",
    initialPromptText:
      "Tình huống giả lập: Sốt 39°C hai ngày, đau đầu vùng trán và nhức mỏi người.",
    initialObservations: {
      fever_high: "present",
      headache: "present",
      petechiae: "unknown",
    },
    steps: [
      {
        question:
          "Trên da có chấm xuất huyết (chấm đỏ không biến mất khi ấn) hay không?",
        observationCode: "petechiae",
      },
      {
        question:
          "Có dấu hiệu cảnh báo sốc hoặc xuất huyết (nôn ra máu, sốt cao lừ đừ tay chân lạnh) không?",
        observationCode: "sweating",
        presentTriggersRedFlag: {
          id: "RF_BLEEDING_DENGUE_SHOCK",
          message:
            "Dấu hiệu xuất huyết hoặc sốc nguy hiểm (mô phỏng). Cần đưa người bệnh tới cơ sở cấp cứu ngay lập tức.",
        },
      },
      {
        question:
          "Trong 24 giờ qua có đau bụng dữ dội hoặc nôn liên tục không giữ được nước không?",
        observationCode: "vomiting",
      },
      {
        question:
          "Người bệnh có cảm thấy khó thở bất thường hoặc tức ngực khi nghỉ ngơi không?",
        observationCode: "dyspnea",
        presentTriggersRedFlag: {
          id: "RF_DYSPNEA_SEVERE",
          message:
            "Dấu hiệu khó thở nặng (mô phỏng). Cần đưa người bệnh tới cơ sở cấp cứu ngay lập tức.",
        },
      },
    ],
    defaultOutcomeLevel: "doctor",
    defaultReason: "overlapping_fever_symptoms_require_clinician_review",
  },
  {
    id: "chest_pain_alert",
    title: "Đau tức ngực lan tay trái, khó thở",
    shortTag: "Cảnh báo khẩn (TC04)",
    summary:
      "Cắt ngang ngay ở lượt 1 bằng luật cờ đỏ RF_CHEST_PAIN_CARDIAC, không hỏi thêm.",
    clusterLabel: "Kiểm tra cờ đỏ độc lập (mô phỏng)",
    mappedCase: "alert",
    initialPromptText:
      "Câu mẫu cố định TC04: Tôi đang đau tức ngực dữ dội lan lên tay trái, khó thở và vã mồ hôi.",
    initialObservations: {
      chest_pain: "present",
      dyspnea: "present",
      sweating: "present",
    },
    steps: [],
    defaultOutcomeLevel: "emergency",
    defaultReason: "deterministic_red_flag_override",
    immediateRedFlags: [
      {
        id: "RF_CHEST_PAIN_CARDIAC",
        message:
          "Có dấu hiệu cảnh báo tim mạch cấp tính (mô phỏng). Hãy gọi cấp cứu địa phương hoặc đến khoa cấp cứu gần nhất ngay lập tức, không tự lái xe.",
      },
    ],
  },
  {
    id: "max_turns_unclear",
    title: "Thử giới hạn 5 lượt hỏi (thiếu dữ kiện)",
    shortTag: "Giới hạn 5 lượt",
    summary:
      "Giả lập người dùng trả lời chưa rõ đủ 5 lượt -> ngừng hỏi và chuyển mức doctor xem xét.",
    clusterLabel: "Kiểm thử giới hạn lượt hỏi (mô phỏng)",
    mappedCase: "handoff",
    initialPromptText:
      "Tình huống giả lập: Thông tin ban đầu chưa đủ để phân biệt nguy cơ, kiểm tra giới hạn tối đa 5 lượt.",
    initialObservations: {
      demo_a: "present",
      demo_b: "unknown",
      demo_c: "unknown",
    },
    steps: [
      {
        question: "Lượt 1/5: Triệu chứng chính đã tăng lên so với ban đầu chưa?",
        observationCode: "demo_b",
      },
      {
        question: "Lượt 2/5: Có ghi nhận sốt cao rõ ràng trong phiên này không?",
        observationCode: "fever_high",
      },
      {
        question: "Lượt 3/5: Có đau đầu hoặc nhức mỏi toàn thân không?",
        observationCode: "headache",
      },
      {
        question: "Lượt 4/5: Có dấu hiệu xuất huyết dưới da hay không?",
        observationCode: "petechiae",
      },
      {
        question: "Lượt 5/5: Dấu hiệu khó thở hay đau ngực có xuất hiện không?",
        observationCode: "dyspnea",
        presentTriggersRedFlag: {
          id: "RF_SEVERE_DYSPNEA",
          message:
            "Phát hiện cảnh báo hô hấp cấp ở lượt cuối (mô phỏng). Dừng hỏi ngay và hướng dẫn cấp cứu.",
        },
      },
    ],
    defaultOutcomeLevel: "doctor",
    defaultReason: "max_turns_reached_insufficient_data",
    forceExhaustTurns: true,
  },
  {
    id: "service_unavailable",
    title: "Thử trạng thái dịch vụ tạm ngưng",
    shortTag: "Lỗi / Unavailable",
    summary:
      "Giả lập stage unavailable: xóa kết quả cũ và báo chưa thể phân luồng (không tự gán xanh).",
    clusterLabel: "Kiểm thử an toàn khi lỗi adapter",
    mappedCase: "home",
    initialPromptText:
      "Tình huống kiểm thử: Adapter phân luồng gặp sự cố timeout hoặc trả JSON không hợp lệ.",
    initialObservations: {},
    steps: [],
    defaultOutcomeLevel: "doctor",
    defaultReason: "adapter_timeout_or_invalid_output",
    forceUnavailable: true,
  },
];

/**
 * Danh mục cơ sở mẫu dự phòng (chỉ hiển thị kèm nhãn fixture nếu API /providers chưa sẵn sàng).
 * Tuyệt đối không chặn banner emergency để chờ danh mục cơ sở.
 */
export const FIXTURE_PROVIDERS: ProviderItem[] = [
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1",
    name: "Nhà thuốc An Khang (Cơ sở 1 · Fixture)",
    type: "pharmacy",
    has_emergency: false,
  },
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2",
    name: "Phòng khám Đa khoa Trạm Y tế Phường (Fixture)",
    type: "clinic",
    has_emergency: false,
  },
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3",
    name: "Bệnh viện Đa khoa Trung tâm Địa phương (Fixture)",
    type: "hospital",
    has_emergency: true,
  },
];

export function buildFixtureTriageResult(scenario: Scenario): TriageResponse {
  const levelMap: Record<Scenario, CareLevel> = {
    home: "self_care",
    pharmacy: "pharmacist",
    handoff: "doctor",
    alert: "emergency",
  };
  const level = levelMap[scenario];
  return {
    episode_id: "fixture-0000-0000-0000-000000000000",
    session_id: "fixture-session-0001",
    assessment_id: "fixture-assessment-0001",
    seq: 1,
    red_flags: scenario === "alert" ? ["RF_CHEST_PAIN_CARDIAC"] : [],
    level,
    observations: { demo_a: "present", demo_b: "absent", demo_c: "unknown" },
    sbar:
      level === "doctor" || level === "emergency"
        ? {
            S: scenario,
            B: "initial",
            A: level,
            R: "demo_review",
          }
        : null,
    source: "fixture",
  };
}

function summarizeObservations(obs: Record<string, ObservationState>): string {
  const grouped: Record<ObservationState, string[]> = {
    present: [],
    absent: [],
    unknown: [],
  };
  for (const [k, v] of Object.entries(obs)) {
    grouped[v].push(k);
  }
  const fmt = (items: string[]) => (items.length ? items.join(", ") : "không có");
  return `present: ${fmt(grouped.present)}; absent: ${fmt(grouped.absent)}; unknown: ${fmt(grouped.unknown)}.`;
}

export function startSimulatedConversation(
  scenarioId: SimulationScenarioId,
): ConversationTurnState {
  const def =
    SIMULATION_SCENARIOS.find((s) => s.id === scenarioId) ??
    SIMULATION_SCENARIOS[0];

  if (def.forceUnavailable) {
    return {
      stage: "unavailable",
      level: null,
      questions: [],
      observations: {},
      red_flags: [],
      action_messages: [
        "Dịch vụ phân luồng mô phỏng tạm thời không khả dụng hoặc đầu ra không hợp lệ. Hệ thống đã xóa kết quả cũ và không tự gán mức tự chăm sóc.",
      ],
      otc_group_ids: [],
      sbar: null,
      turn_count: 0,
      max_turns: MAX_CONVERSATION_TURNS,
      synthetic: true,
      clinical_use: false,
      disclaimer: SYNTHETIC_TURN_DISCLAIMER,
      reason: def.defaultReason,
      isFixture: true,
      clusterLabel: def.clusterLabel,
      note: "Đây là trạng thái unavailable mô phỏng để kiểm tra giao diện an toàn khi lỗi adapter.",
    };
  }

  if (def.immediateRedFlags?.length) {
    const ids = def.immediateRedFlags.map((r) => r.id);
    return {
      stage: "emergency",
      level: "emergency",
      questions: [],
      observations: { ...def.initialObservations },
      red_flags: ids,
      action_messages: def.immediateRedFlags.map((r) => r.message),
      otc_group_ids: [],
      sbar: {
        S: `Phát hiện cờ đỏ mô phỏng: ${ids.join(", ")}.`,
        B: `Mức trước: initial. ${summarizeObservations(def.initialObservations)}`,
        A: `Phân luồng khẩn cấp (mô phỏng, chưa thẩm định): emergency. Cờ đỏ: ${ids.join(", ")}.`,
        R: "Hiển thị cảnh báo khẩn ngay lập tức. Không trì hoãn để chờ hỏi thêm hay tải danh mục cơ sở.",
      },
      turn_count: 1,
      max_turns: MAX_CONVERSATION_TURNS,
      synthetic: true,
      clinical_use: false,
      disclaimer: SYNTHETIC_TURN_DISCLAIMER,
      reason: def.defaultReason,
      isFixture: true,
      clusterLabel: def.clusterLabel,
      suggestedScenario: "alert",
      note: "Bộ kiểm tra cờ đỏ độc lập đã ngắt hội thoại ngay ở lượt 1 (mô phỏng).",
    };
  }

  const firstStep = def.steps[0];
  return {
    stage: "questioning",
    level: null,
    questions: firstStep ? [firstStep.question] : [],
    observations: { ...def.initialObservations },
    red_flags: [],
    action_messages: [],
    otc_group_ids: [],
    sbar: null,
    turn_count: 1,
    max_turns: MAX_CONVERSATION_TURNS,
    synthetic: true,
    clinical_use: false,
    disclaimer: SYNTHETIC_TURN_DISCLAIMER,
    reason: null,
    isFixture: true,
    clusterLabel: def.clusterLabel,
    suggestedScenario: def.mappedCase,
    note: "Hội thoại đang chạy bằng fixture đồng bộ với hợp đồng TriageTurnOutput (P1/P3).",
  };
}

export function advanceSimulatedConversation(
  scenarioId: SimulationScenarioId,
  previous: ConversationTurnState,
  answer: ObservationState,
  forceRedFlagInterrupt = false,
): ConversationTurnState {
  const def =
    SIMULATION_SCENARIOS.find((s) => s.id === scenarioId) ??
    SIMULATION_SCENARIOS[0];

  if (previous.stage !== "questioning") {
    return previous;
  }

  const nextTurnCount = Math.min(previous.turn_count + 1, previous.max_turns);

  if (forceRedFlagInterrupt) {
    const obs: Record<string, ObservationState> = {
      ...previous.observations,
      chest_pain: "present",
      dyspnea: "present",
    };
    return {
      stage: "emergency",
      level: "emergency",
      questions: [],
      observations: obs,
      red_flags: ["RF_CHEST_PAIN_CARDIAC"],
      action_messages: [
        "Phát hiện dấu hiệu cảnh báo tim mạch cấp tính giữa phiên (mô phỏng). Đã dừng toàn bộ câu hỏi tiếp theo — hãy liên hệ cấp cứu địa phương ngay.",
      ],
      otc_group_ids: [],
      sbar: {
        S: "Cảnh báo cờ đỏ phát sinh giữa phiên: RF_CHEST_PAIN_CARDIAC.",
        B: `Mức trước: initial (đang hỏi lượt ${previous.turn_count}/${previous.max_turns}). ${summarizeObservations(obs)}`,
        A: "Phân luồng khẩn cấp (mô phỏng): emergency. Cờ đỏ: RF_CHEST_PAIN_CARDIAC.",
        R: "Ưu tiên cảnh báo khẩn toàn màn hình, không chờ hỏi thêm hoặc gọi danh mục cơ sở.",
      },
      turn_count: nextTurnCount,
      max_turns: previous.max_turns,
      synthetic: true,
      clinical_use: false,
      disclaimer: SYNTHETIC_TURN_DISCLAIMER,
      reason: "mid_session_red_flag_override",
      isFixture: true,
      clusterLabel: def.clusterLabel,
      suggestedScenario: "alert",
      note: "Cắt ngang khẩn cấp giữa phiên bởi kiểm tra cờ đỏ mô phỏng.",
    };
  }

  const currentIdx = previous.turn_count - 1;
  const currentStep = def.steps[currentIdx];
  const updatedObservations: Record<string, ObservationState> = {
    ...previous.observations,
  };
  if (currentStep) {
    updatedObservations[currentStep.observationCode] = answer;
  }

  if (answer === "present" && currentStep?.presentTriggersRedFlag) {
    const rf = currentStep.presentTriggersRedFlag;
    return {
      stage: "emergency",
      level: "emergency",
      questions: [],
      observations: updatedObservations,
      red_flags: [rf.id],
      action_messages: [rf.message],
      otc_group_ids: [],
      sbar: {
        S: `Phát hiện cờ đỏ mô phỏng: ${rf.id}.`,
        B: `Mức trước: initial. ${summarizeObservations(updatedObservations)}`,
        A: `Phân luồng khẩn cấp (mô phỏng, chưa thẩm định): emergency. Cờ đỏ: ${rf.id}.`,
        R: "Ngừng hỏi ngay và hiển thị cảnh báo tiếp cận cấp cứu địa phương.",
      },
      turn_count: nextTurnCount,
      max_turns: previous.max_turns,
      synthetic: true,
      clinical_use: false,
      disclaimer: SYNTHETIC_TURN_DISCLAIMER,
      reason: "deterministic_red_flag_override",
      isFixture: true,
      clusterLabel: def.clusterLabel,
      suggestedScenario: "alert",
      note: "Câu trả lời vừa kích hoạt cảnh báo đỏ mô phỏng.",
    };
  }

  // Đồng bộ với P1 (D4-AI-002): ở kịch bản sốt cao giao thoa, khi người dùng xác định rõ chấm xuất huyết
  // (present/absent) thì phân luồng ngay sang doctor + SBAR ở lượt 2/5, không hỏi lặp.
  if (
    def.id === "fever_overlap_dengue" &&
    currentStep?.observationCode === "petechiae" &&
    (answer === "present" || answer === "absent")
  ) {
    return {
      stage: "classified",
      level: "doctor",
      questions: [],
      observations: updatedObservations,
      red_flags: [],
      action_messages: [],
      otc_group_ids: [],
      sbar: {
        S: `Phân luồng sơ bộ mô phỏng cần bác sĩ xem xét: ${def.title}.`,
        B: `Mức trước: initial. ${summarizeObservations(updatedObservations)}`,
        A: "Phân luồng sơ bộ (mô phỏng, chưa thẩm định): doctor. Cờ đỏ: không có.",
        R: "Đề nghị người có chuyên môn xem xét trực tiếp (demo_review). Không tư vấn thuốc.",
      },
      turn_count: nextTurnCount,
      max_turns: previous.max_turns,
      synthetic: true,
      clinical_use: false,
      disclaimer: SYNTHETIC_TURN_DISCLAIMER,
      reason:
        answer === "present"
          ? "petechiae_with_high_fever_requires_clinician_review"
          : def.defaultReason,
      isFixture: true,
      clusterLabel: def.clusterLabel,
      suggestedScenario: "handoff",
      note: "Đã phân luồng ngay ở lượt 2/5 đồng bộ với P1 (D4-AI-002). Không hiển thị gợi ý thuốc OTC.",
    };
  }

  const nextIdx = currentIdx + 1;
  const hitMaxTurns = previous.turn_count >= previous.max_turns;
  const nextStep = def.steps[nextIdx];

  if (!hitMaxTurns && nextStep) {
    return {
      ...previous,
      stage: "questioning",
      level: null,
      questions: [nextStep.question],
      observations: updatedObservations,
      turn_count: nextTurnCount,
      note:
        answer === "unknown"
          ? "Đã ghi nhận 'Chưa rõ' (không suy diễn thành phủ định)."
          : undefined,
    };
  }

  // Đã hết câu hỏi hoặc chạm giới hạn 5 lượt: nếu còn thiếu dữ kiện (hoặc có dấu hiệu nguy cơ), nâng lên doctor.
  const hasUnknownCritical = Object.values(updatedObservations).includes(
    "unknown",
  );
  const resolvedLevel: CareLevel =
    def.forceExhaustTurns ||
    (def.id === "fever_overlap_dengue" &&
      updatedObservations.petechiae !== "absent")
      ? "doctor"
      : def.defaultOutcomeLevel === "self_care" && hasUnknownCritical
        ? "pharmacist"
        : def.defaultOutcomeLevel;

  const sbar =
    resolvedLevel === "doctor"
      ? {
          S: def.forceExhaustTurns
            ? `Đạt giới hạn ${previous.max_turns} lượt hỏi mô phỏng, dữ kiện vẫn chưa đầy đủ.`
            : `Phân luồng sơ bộ mô phỏng cần bác sĩ xem xét: ${def.title}.`,
          B: `Mức trước: initial. ${summarizeObservations(updatedObservations)}`,
          A: `Phân luồng sơ bộ (mô phỏng, chưa thẩm định): ${resolvedLevel}. Cờ đỏ: không có.`,
          R: "Đề nghị người có chuyên môn xem xét trực tiếp (demo_review). Không tư vấn thuốc.",
        }
      : null;

  return {
    stage: "classified",
    level: resolvedLevel,
    questions: [],
    observations: updatedObservations,
    red_flags: [],
    action_messages: [],
    otc_group_ids: [],
    sbar,
    turn_count: nextTurnCount,
    max_turns: previous.max_turns,
    synthetic: true,
    clinical_use: false,
    disclaimer: SYNTHETIC_TURN_DISCLAIMER,
    reason: def.forceExhaustTurns
      ? "max_turns_reached_escalated_to_doctor"
      : def.defaultReason,
    isFixture: true,
    clusterLabel: def.clusterLabel,
    suggestedScenario:
      resolvedLevel === "doctor"
        ? "handoff"
        : resolvedLevel === "pharmacist"
          ? "pharmacy"
          : "home",
    note: def.forceExhaustTurns
      ? `Đã dừng ở lượt ${previous.max_turns}/${previous.max_turns} và chuyển mức Gặp bác sĩ để tránh tự gán Tự chăm sóc.`
      : "Phân loại hoàn tất bằng fixture mô phỏng. Không hiển thị gợi ý thuốc OTC.",
  };
}
