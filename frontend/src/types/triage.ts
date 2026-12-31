/**
 * Kiểu dữ liệu hợp đồng Frontend cho MediPath (đồng bộ docs/api-contract.md,
 * đề xuất P1 ai/triage/schemas.py và PR #16 của P3 backend/app/api/conversation.py + main.py).
 * Lưu ý: API dùng `level`, DB ánh xạ sang `care_level`.
 */

export type Scenario = "home" | "pharmacy" | "handoff" | "alert";

export type CareLevel = "self_care" | "pharmacist" | "doctor" | "emergency";

export type TriageStage =
  | "questioning"
  | "classified"
  | "emergency"
  | "unavailable";

export type ObservationState = "present" | "absent" | "unknown";

export type ProviderType = "pharmacy" | "clinic" | "hospital";

export type DataSourceMode = "api" | "fixture";

export interface BackendCapabilities {
  online: boolean;
  hasConversationApi: boolean;
  hasEnhancedReassess: boolean;
  hasEpisodeDetails: boolean;
  pathCount: number;
}

export const DEFAULT_OFFLINE_CAPABILITIES: BackendCapabilities = {
  online: false,
  hasConversationApi: false,
  hasEnhancedReassess: false,
  hasEpisodeDetails: false,
  pathCount: 0,
};

export interface SbarSummary {
  S: string;
  B: string;
  A: string;
  R: string;
  [key: string]: string;
}

export interface ObservationRecord {
  presence: ObservationState;
  severity?: number | null;
  source_message_id?: string | null;
}

export interface TriageResponse {
  episode_id: string;
  session_id?: string;
  assessment_id?: string;
  seq: number;
  red_flags?: string[];
  level: CareLevel;
  observations: Record<string, ObservationState>;
  sbar: SbarSummary | null;
  improved?: boolean | null;
  source?: DataSourceMode;
}

/**
 * Hợp đồng lượt hội thoại nhiều bước (khớp TriageTurnOutput của P1 ở 563a987/96cf0f3
 * và Turn/Reply của P3 ở d76568b).
 */
export interface TriageTurnOutput {
  stage: TriageStage;
  level: CareLevel | null;
  questions: string[];
  observations: Record<string, ObservationState>;
  observation_details?: Record<string, ObservationRecord>;
  red_flags: string[];
  action_messages: string[];
  otc_group_ids: string[];
  sbar: SbarSummary | null;
  turn_count: number;
  max_turns: number;
  synthetic: boolean;
  clinical_use: boolean;
  disclaimer: string;
  reason?: string | null;
}

export interface MessageApiRequest {
  case: Scenario;
  session_id?: string;
  answer?: ObservationState;
}

export interface MessageApiReply extends TriageTurnOutput {
  episode_id?: string;
  session_id?: string;
  assessment_id?: string | null;
}

export type SendMessageResult =
  | {
      ok: true;
      status: 200;
      data: MessageApiReply;
    }
  | {
      ok: false;
      status: 503;
      unavailableTurn: TriageTurnOutput;
    };

export interface ConversationTurnState extends TriageTurnOutput {
  isFixture: boolean;
  clusterLabel: string;
  suggestedScenario?: Scenario;
  note?: string;
  episode_id?: string;
  session_id?: string;
  assessment_id?: string | null;
}

export interface ConversationMessage {
  id: string;
  sender: "system" | "user" | "assistant";
  text: string;
  answerState?: ObservationState;
  stage?: TriageStage;
  turn?: number;
}

export interface ConversationRequestDraft {
  case: Scenario;
  session_id?: string | null;
  answer?: ObservationState | null;
}

export interface HealthResponse {
  mode: string;
}

export interface KnowledgeSummaryResponse {
  conditions: number;
  rules: number;
  groups: number;
  clinical_use: boolean;
}

export interface ProviderItem {
  id: string;
  name: string;
  type: ProviderType | string;
  has_emergency: boolean;
}

export interface EpisodeHistoryEntry {
  seq: number;
  assessment_id: string;
  level: CareLevel;
  sbar: SbarSummary | null;
  improved?: boolean | null;
}

export interface EpisodeShareMeta {
  id: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface EpisodeSummary {
  episode_id: string;
  session_count: number;
  latest_level: CareLevel | null;
  history?: EpisodeHistoryEntry[];
  shares?: EpisodeShareMeta[];
}

export interface DoctorReviewResponse {
  decision: string;
}

export interface ShareLinkCreated {
  id: string;
  path: string;
}

export interface SharedHistoryItem {
  seq: number;
  assessment_id: string;
  level: CareLevel;
  sbar: SbarSummary | null;
}

export interface SharedRecordResponse {
  synthetic: boolean;
  history: SharedHistoryItem[];
}

export interface DemoProfileSummary {
  displayName: string;
  chronicConditions: string[];
  allergies: string[];
  currentMedications: string[];
  isPregnant: boolean | "unknown";
  note: string;
}

export type ApiErrorKind =
  | "network"
  | "not_found"
  | "conflict"
  | "gone"
  | "validation"
  | "unavailable"
  | "server";

export class ApiClientError extends Error {
  readonly status: number | null;
  readonly kind: ApiErrorKind;
  readonly detail: string;

  constructor(status: number | null, kind: ApiErrorKind, detail: string) {
    super(detail);
    this.name = "ApiClientError";
    this.status = status;
    this.kind = kind;
    this.detail = detail;
  }
}

export const CARE_LEVEL_LABELS: Record<CareLevel, string> = {
  self_care: "Tự chăm sóc",
  pharmacist: "Gặp dược sĩ",
  doctor: "Gặp bác sĩ",
  emergency: "Cấp cứu",
};

export const SCENARIO_LABELS: Record<Scenario, string> = {
  home: "Tự chăm sóc",
  pharmacy: "Gặp dược sĩ",
  handoff: "Gặp bác sĩ",
  alert: "Cấp cứu",
};

export const OBSERVATION_LABELS: Record<ObservationState, string> = {
  present: "Có",
  absent: "Không",
  unknown: "Chưa rõ",
};

export const OBSERVATION_CODE_LABELS: Record<string, string> = {
  demo_a: "Dấu hiệu mẫu A (demo_a)",
  demo_b: "Dấu hiệu mẫu B (demo_b)",
  demo_c: "Dấu hiệu mẫu C (demo_c)",
  sore_throat: "Đau họng nhẹ",
  runny_nose: "Sổ mũi trong",
  fever_high: "Sốt cao >= 38.5°C",
  dry_cough: "Ho khan",
  nasal_congestion: "Ngạt mũi",
  body_ache: "Đau nhức cơ / mỏi người",
  headache: "Đau đầu / đau sau hốc mắt",
  retro_orbital_pain: "Đau nhức sau hốc mắt",
  petechiae: "Chấm xuất huyết dưới da",
  epigastric_pain: "Đau âm ỉ thượng vị",
  rlq_pain: "Đau vùng hố chậu phải",
  nausea: "Buồn nôn",
  chest_pain: "Đau tức ngực dữ dội",
  dyspnea: "Khó thở",
  sweating: "Vã mồ hôi lạnh",
};

export const DISCLAIMER_TEXT =
  "MediPath chỉ hỗ trợ sàng lọc sơ bộ, không thay thế chẩn đoán hay đơn thuốc của bác sĩ.";

export const EMERGENCY_NOTICE_TEXT =
  "Nếu đây là tình huống cấp cứu thực tế, hãy liên hệ ngay dịch vụ hoặc cơ sở cấp cứu địa phương gần nhất — không chờ thao tác trên ứng dụng.";

export const MAX_CONVERSATION_TURNS = 5;
