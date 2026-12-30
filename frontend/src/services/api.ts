import {
  ApiClientError,
  type ApiErrorKind,
  type DoctorReviewResponse,
  type EpisodeSummary,
  type HealthResponse,
  type KnowledgeSummaryResponse,
  type ProviderItem,
  type Scenario,
  type ShareLinkCreated,
  type SharedRecordResponse,
  type TriageResponse,
} from "../types/triage";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

/**
 * Bảng trạng thái tích hợp endpoint để giao diện và tài liệu luôn minh bạch.
 */
export const ENDPOINT_STATUS = {
  live: [
    "GET /health",
    "GET /knowledge/summary",
    "GET /providers",
    "GET /episodes",
    "POST /triage/start",
    "POST /triage/{eid}/reassess",
    "POST /episodes/{eid}/review",
    "POST /episodes/{eid}/shares",
    "DELETE /shares/{key}",
    "GET /share/{token}",
  ],
  fixtureOnly: [
    "POST /triage/message (chờ P3/P1 mở route hội thoại 4 stage trên main)",
    "GET /episodes/{eid} (chưa có API chi tiết đợt; timeline tích lũy các phiên trong phiên trình duyệt hiện tại)",
    "GET /episodes/{eid}/shares (chưa có API liệt kê link; mất id thu hồi khi tải lại trang)",
    "PUT /health-profile & GET /me (dùng hồ sơ demo cố định Nguyễn Văn An)",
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
      return "Không tìm thấy đợt bệnh hoặc không thuộc tài khoản mẫu (HTTP 404). Hãy tải lại danh sách.";
    case 409:
      return "Chưa có phiếu bàn giao SBAR cho phiên hiện tại nên chưa thể mô phỏng tiếp nhận (HTTP 409).";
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

export function fetchEpisodes(signal?: AbortSignal): Promise<EpisodeSummary[]> {
  return requestJson<EpisodeSummary[]>("/episodes", {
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
 * Tái đánh giá "Chưa đỡ" trong cùng episode_id.
 * TUYỆT ĐỐI không gọi cho luồng "Đã đỡ" vì API hiện luôn ghi improved=false.
 */
export async function reassessTriage(
  episodeId: string,
  scenario: Scenario = "home",
): Promise<TriageResponse> {
  const data = await requestJson<TriageResponse>(
    `/triage/${encodeURIComponent(episodeId)}/reassess`,
    {
      method: "POST",
      jsonBody: { case: scenario },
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
