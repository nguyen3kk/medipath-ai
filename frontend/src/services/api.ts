import {
  ApiClientError,
  type ApiErrorKind,
  type BackendCapabilities,
  DEFAULT_OFFLINE_CAPABILITIES,
  type DoctorReviewResponse,
  type EpisodeSummary,
  type HealthResponse,
  type KnowledgeSummaryResponse,
  type MessageApiReply,
  type MessageApiRequest,
  type ProviderItem,
  type Scenario,
  type SendMessageResult,
  type ShareLinkCreated,
  type SharedRecordResponse,
  type TriageResponse,
  type TriageTurnOutput,
} from "../types/triage";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

/**
 * Bảng trạng thái tích hợp endpoint để giao diện và tài liệu luôn minh bạch.
 */
export const ENDPOINT_STATUS = {
  liveOnMain: [
    "GET /health",
    "GET /knowledge/summary",
    "GET /providers",
    "GET /episodes",
    "POST /triage/start",
    "POST /triage/{eid}/reassess (chưa đỡ)",
    "POST /episodes/{eid}/review",
    "POST /episodes/{eid}/shares",
    "DELETE /shares/{key}",
    "GET /share/{token}",
  ],
  autoDetectedPr16: [
    "POST /triage/message (PR #16 + PR #8: tự bật khi backend expose trong /openapi.json, fallback fixture nếu main cũ)",
    "POST /triage/{eid}/reassess với improved + expected_seq (tự mở nút Đã đỡ & chặn lặp 409 khi backend hỗ trợ Reassessment)",
    "GET /episodes?include_details=true (tự khôi phục timeline & danh sách shares sau F5 tải lại trang)",
  ],
  fixtureOnly: [
    "GET /me & GET/PUT /health-profile (dùng hồ sơ demo cố định Nguyễn Văn An ở /profile)",
    "GET /doctor-reviews & POST /doctor-reviews/{assessment_id} (khóa cổng quyền ở /doctor)",
    "QR / xuất PDF chuyên dụng (dùng chế độ in trình duyệt sạch trên /episodes/[id] và /share/[token])",
  ],
} as const;

function classifyStatus(status: number): ApiErrorKind {
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 410) return "gone";
  if (status === 422) return "validation";
  if (status === 503) return "unavailable";
  return "server";
}

function defaultStatusMessage(status: number): string {
  switch (status) {
    case 404:
      return "Không tìm thấy đợt bệnh/phiên hoặc không thuộc tài khoản mẫu (HTTP 404). Hãy tải lại danh sách.";
    case 409:
      return "Thao tác bị xung đột trạng thái hoặc đã ghi trùng phiên (HTTP 409). Hãy tải lại dữ liệu đợt bệnh trước khi thử tiếp.";
    case 410:
      return "Liên kết đã hết hạn hoặc đã bị thu hồi (HTTP 410).";
    case 422:
      return "Dữ liệu gửi lên không đúng hợp đồng API (HTTP 422).";
    case 503:
      return "Dịch vụ phân luồng tạm thời không khả dụng (HTTP 503).";
    default:
      return `Yêu cầu thất bại với mã HTTP ${status}.`;
  }
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.detail === "string" && body.detail.trim()) {
      return `${defaultStatusMessage(res.status)} (${body.detail})`;
    }
    if (Array.isArray(body?.detail) && body.detail.length > 0) {
      const fields = body.detail
        .map((item: { loc?: unknown[]; msg?: string }) => {
          const loc = Array.isArray(item?.loc) ? item.loc.join(".") : "body";
          return `${loc}: ${item?.msg ?? "không hợp lệ"}`;
        })
        .join("; ");
      return `${defaultStatusMessage(res.status)} (${fields})`;
    }
  } catch {
    // Response không có JSON body
  }
  return defaultStatusMessage(res.status);
}

async function requestJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "DELETE";
    jsonBody?: unknown;
    signal?: AbortSignal;
    cache?: RequestCache;
  } = {},
): Promise<T> {
  const { method = "GET", jsonBody, signal, cache } = options;
  const headers: Record<string, string> = {};
  let body: string | undefined;
  if (jsonBody !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(jsonBody);
  }

  let res: Response;
  try {
    res = await fetch(API_BASE_URL + path, {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      body,
      signal,
      cache,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiClientError(
      null,
      "network",
      "Không kết nối được tới API. Kiểm tra máy chủ FastAPI đang chạy và đối chiếu lịch sử trước khi thử lại thao tác ghi.",
    );
  }

  if (!res.ok) {
    const detail = await parseErrorDetail(res);
    throw new ApiClientError(res.status, classifyStatus(res.status), detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health", {
    signal,
    cache: "no-store",
  });
}

/**
 * Tự động phát hiện năng lực API từ OpenAPI của backend đang chạy
 * (tương thích ngược giữa `main` 10 paths và bản tích hợp PR #16 + #8 11 paths).
 */
export async function fetchBackendCapabilities(
  signal?: AbortSignal,
): Promise<BackendCapabilities> {
  try {
    await checkHealth(signal);
  } catch (err) {
    if (isAbortError(err)) throw err;
    return { ...DEFAULT_OFFLINE_CAPABILITIES };
  }

  try {
    const spec = await requestJson<{
      paths?: Record<
        string,
        {
          get?: { parameters?: Array<{ name?: string }> };
        }
      >;
      components?: { schemas?: Record<string, unknown> };
    }>("/openapi.json", { signal, cache: "no-store" });

    const paths = spec?.paths ?? {};
    const schemas = spec?.components?.schemas ?? {};
    const episodeParams = paths["/episodes"]?.get?.parameters ?? [];

    return {
      online: true,
      hasConversationApi: Boolean(paths["/triage/message"]),
      hasEnhancedReassess: Boolean(schemas["Reassessment"]),
      hasEpisodeDetails: episodeParams.some(
        (p) => p?.name === "include_details",
      ),
      pathCount: Object.keys(paths).length,
    };
  } catch (err) {
    if (isAbortError(err)) throw err;
    return {
      online: true,
      hasConversationApi: false,
      hasEnhancedReassess: false,
      hasEpisodeDetails: false,
      pathCount: 10,
    };
  }
}

export function fetchKnowledgeSummary(
  signal?: AbortSignal,
): Promise<KnowledgeSummaryResponse> {
  return requestJson<KnowledgeSummaryResponse>("/knowledge/summary", {
    signal,
    cache: "no-store",
  });
}

export function fetchProviders(signal?: AbortSignal): Promise<ProviderItem[]> {
  return requestJson<ProviderItem[]>("/providers", {
    signal,
    cache: "no-store",
  });
}

export function fetchEpisodes(
  options?: AbortSignal | { includeDetails?: boolean; signal?: AbortSignal },
): Promise<EpisodeSummary[]> {
  const signal =
    options instanceof AbortSignal ? options : options?.signal;
  const includeDetails =
    options instanceof AbortSignal ? false : Boolean(options?.includeDetails);
  const path = includeDetails ? "/episodes?include_details=true" : "/episodes";
  return requestJson<EpisodeSummary[]>(path, {
    signal,
    cache: "no-store",
  });
}

/**
 * Mở một đợt bệnh mới. Không tự động retry khi mất mạng để tránh tạo trùng đợt.
 */
export async function startTriage(scenario: Scenario): Promise<TriageResponse> {
  const data = await requestJson<TriageResponse>("/triage/start", {
    method: "POST",
    jsonBody: { case: scenario },
  });
  return { ...data, source: "api" };
}

/**
 * Gửi một lượt hội thoại mô phỏng tới POST /triage/message (PR #16 + PR #8).
 * - Lượt đầu: chỉ gửi { case }.
 * - Lượt sau: bắt buộc gửi đồng thời { case, session_id, answer }.
 * - HTTP 503 trả kết quả có cấu trúc `stage: "unavailable"` để UI giữ session_id thử lại.
 */
export async function sendTriageMessage(
  payload: MessageApiRequest,
  signal?: AbortSignal,
): Promise<SendMessageResult> {
  const bodyObj: Record<string, string> = { case: payload.case };
  if (payload.session_id && payload.answer) {
    bodyObj.session_id = payload.session_id;
    bodyObj.answer = payload.answer;
  }

  let res: Response;
  try {
    res = await fetch(API_BASE_URL + "/triage/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyObj),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiClientError(
      null,
      "network",
      "Không kết nối được tới POST /triage/message. Kiểm tra máy chủ FastAPI và đối chiếu lịch sử trước khi thử lại.",
    );
  }

  if (res.status === 503) {
    let fallback: TriageTurnOutput = {
      stage: "unavailable",
      level: null,
      questions: [],
      observations: {},
      red_flags: [],
      action_messages: [
        "Dịch vụ phân luồng mô phỏng tạm thời không khả dụng (HTTP 503). Phiên trước được giữ nguyên và không ghi nhận lượt thất bại.",
      ],
      otc_group_ids: [],
      sbar: null,
      turn_count: 0,
      max_turns: 5,
      synthetic: true,
      clinical_use: false,
      disclaimer:
        "MediPath chỉ hỗ trợ sàng lọc sơ bộ, không thay thế chẩn đoán hay đơn thuốc của bác sĩ.",
      reason: "adapter_unavailable",
    };
    try {
      const parsed = (await res.json()) as Partial<TriageTurnOutput>;
      if (parsed && parsed.stage === "unavailable") {
        fallback = {
          ...fallback,
          ...parsed,
          stage: "unavailable",
          level: null,
          questions: [],
          sbar: null,
          action_messages:
            parsed.action_messages && parsed.action_messages.length > 0
              ? parsed.action_messages
              : fallback.action_messages,
        };
      }
    } catch {
      // Giữ thông điệp unavailable mặc định
    }
    return {
      ok: false,
      status: 503,
      unavailableTurn: fallback,
    };
  }

  if (!res.ok) {
    const detail = await parseErrorDetail(res);
    throw new ApiClientError(res.status, classifyStatus(res.status), detail);
  }

  const data = (await res.json()) as MessageApiReply;
  return {
    ok: true,
    status: 200,
    data,
  };
}

/**
 * Tái đánh giá trong cùng episode_id.
 * - Khi `enhanced === true` (backend PR #16): gửi kèm `improved` và `expected_seq` để chặn ghi trùng (HTTP 409).
 * - Khi `enhanced === false` (backend `main` cũ): chỉ gửi `{ case }` và không dùng cho luồng "Đã đỡ".
 */
export async function reassessTriage(
  episodeId: string,
  scenario: Scenario = "home",
  options?: {
    improved?: boolean;
    expectedSeq?: number;
    enhanced?: boolean;
  },
): Promise<TriageResponse> {
  const payload: Record<string, unknown> = { case: scenario };
  if (options?.enhanced) {
    payload.improved = Boolean(options.improved);
    if (typeof options.expectedSeq === "number") {
      payload.expected_seq = options.expectedSeq;
    }
  }
  const data = await requestJson<TriageResponse>(
    `/triage/${encodeURIComponent(episodeId)}/reassess`,
    {
      method: "POST",
      jsonBody: payload,
    },
  );
  return { ...data, source: "api" };
}

export function simulateDoctorReview(
  episodeId: string,
): Promise<DoctorReviewResponse> {
  return requestJson<DoctorReviewResponse>(
    `/episodes/${encodeURIComponent(episodeId)}/review`,
    {
      method: "POST",
    },
  );
}

export function createEpisodeShare(
  episodeId: string,
): Promise<ShareLinkCreated> {
  return requestJson<ShareLinkCreated>(
    `/episodes/${encodeURIComponent(episodeId)}/shares`,
    {
      method: "POST",
    },
  );
}

/**
 * Thu hồi link bằng share id (KHÔNG dùng token). HTTP 204 không có body.
 */
export async function revokeEpisodeShare(shareId: string): Promise<void> {
  await requestJson<void>(`/shares/${encodeURIComponent(shareId)}`, {
    method: "DELETE",
  });
}

export function extractShareToken(tokenOrPath: string): string {
  const trimmed = tokenOrPath.trim();
  if (trimmed.startsWith("/share/")) {
    return trimmed.slice("/share/".length).split("?")[0];
  }
  return trimmed;
}

/**
 * Che token chia sẻ khi hiển thị trên UI hoặc biên bản kiểm thử.
 */
export function maskSharePath(path: string): string {
  const token = extractShareToken(path);
  if (!token) return "/share/<redacted>";
  if (token.length <= 6) return "/share/***";
  return `/share/${token.slice(0, 3)}***${token.slice(-3)}`;
}

/**
 * Đọc bản chia sẻ (mỗi lần GET tăng view_count phía backend).
 * Chỉ gọi theo thao tác chủ động của người dùng, không prefetch.
 */
export function readSharedRecord(
  tokenOrPath: string,
  signal?: AbortSignal,
): Promise<SharedRecordResponse> {
  const token = extractShareToken(tokenOrPath);
  return requestJson<SharedRecordResponse>(
    `/share/${encodeURIComponent(token)}`,
    {
      signal,
      cache: "no-store",
    },
  );
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

export function formatApiError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.detail;
  }
  return "Yêu cầu thất bại. Kiểm tra kết nối API và trạng thái phiên.";
}
