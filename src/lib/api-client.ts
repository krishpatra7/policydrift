import type {
  ClassifyRegressionsRequest,
  ClassifyRegressionsResponse,
  ExecuteTestsRequest,
  ExecuteTestsResponse,
  PolicyDiffRequest,
  PolicyDiffResponse,
  RunCreateRequest,
  RunCreateResponse,
  RunDetail,
  RunSummary,
  TestCaseGenerationRequest,
  TestCaseGenerationResponse,
} from "@/types/api";

/** Configurable via VITE_API_BASE_URL; defaults to the local backend. */
export const API_BASE_URL: string =
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined)?.replace(/\/+$/, "") ||
  "http://127.0.0.1:8000";

/** Thrown for any non-2xx response or a malformed/unreachable backend. */
export class ApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** FastAPI's default error body shapes: {"detail": "..."} or, for 422
 * validation errors, {"detail": [{"loc": [...], "msg": "...", ...}, ...]}. */
function extractDetailMessage(body: unknown): string | null {
  if (body == null || typeof body !== "object" || !("detail" in body)) return null;
  const detail = (body as { detail: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((entry) =>
        entry && typeof entry === "object" && "msg" in entry ? String(entry.msg) : null,
      )
      .filter((m): m is string => m !== null);
    if (messages.length > 0) return messages.join("; ");
  }
  return null;
}

async function request<TResponse>(
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<TResponse> {
  let response: Response;
  try {
    const requestInit: RequestInit = { method: init?.method ?? "GET" };
    if (init?.body !== undefined) {
      requestInit.headers = { "Content-Type": "application/json" };
      requestInit.body = JSON.stringify(init.body);
    }
    response = await fetch(`${API_BASE_URL}${path}`, requestInit);
  } catch {
    throw new ApiError(
      `Could not reach the PolicyDrift backend at ${API_BASE_URL}. Is it running?`,
      null,
    );
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  const rawText = await response.text();
  let parsed: unknown = undefined;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      // Non-JSON body (e.g. an HTML error page from a proxy) — fall through
      // to the generic status-based error message below.
    }
  }

  if (!response.ok) {
    const detail = extractDetailMessage(parsed);
    throw new ApiError(detail ?? `Request failed with status ${response.status}`, response.status);
  }

  return parsed as TResponse;
}

export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export const apiClient = {
  policyDiff: (payload: PolicyDiffRequest) =>
    request<PolicyDiffResponse>("/api/policy-diff", { method: "POST", body: payload }),

  generateTestCases: (payload: TestCaseGenerationRequest) =>
    request<TestCaseGenerationResponse>("/api/test-cases", { method: "POST", body: payload }),

  executeTests: (payload: ExecuteTestsRequest) =>
    request<ExecuteTestsResponse>("/api/execute-tests", { method: "POST", body: payload }),

  classifyRegressions: (payload: ClassifyRegressionsRequest) =>
    request<ClassifyRegressionsResponse>("/api/classify-regressions", {
      method: "POST",
      body: payload,
    }),

  createRun: (payload: RunCreateRequest) =>
    request<RunCreateResponse>("/api/runs", { method: "POST", body: payload }),

  listRuns: () => request<RunSummary[]>("/api/runs"),

  getRun: (runId: string) => request<RunDetail>(`/api/runs/${runId}`),

  deleteRun: (runId: string) => request<void>(`/api/runs/${runId}`, { method: "DELETE" }),
};
