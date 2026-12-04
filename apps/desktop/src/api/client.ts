const TOKEN_KEY = "gongwei:desktop:token";
const BASE_URL_KEY = "gongwei:desktop:api-base-url";

/** 未配置时默认连接本机开发后端。 */
export const DEFAULT_API_BASE_URL = "http://localhost:3000";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function normalize(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  const stored = localStorage.getItem(BASE_URL_KEY);
  if (stored) return stored;
  return normalize(import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL);
}

export function saveApiBaseUrl(value: string): string {
  const next = normalize(value) || DEFAULT_API_BASE_URL;
  localStorage.setItem(BASE_URL_KEY, next);
  return next;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

let unauthorizedHandler: (() => void) | null = null;

/** 由认证 store 注册，令牌失效时统一回到登录页。 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export type QueryValue = string | number | boolean | null | undefined;

export interface RequestConfig {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, QueryValue>;
  /** 登录等接口的 401 表示凭证错误，不应按会话失效处理。 */
  handleUnauthorized?: boolean;
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = new URL(`${getApiBaseUrl()}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === "") continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

function toApiError(payload: unknown, status: number): ApiError {
  const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
  return new ApiError(
    status,
    error?.code ?? "UNKNOWN_ERROR",
    error?.message ?? (status ? `请求失败（${status}）` : "请求失败"),
  );
}

/** 调用后端接口并取出统一响应里的 data，失败时抛出 ApiError。 */
export async function request<T>(path: string, config: RequestConfig = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: string | undefined;
  if (config.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(config.body);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, config.query), {
      method: config.method ?? "GET",
      headers,
      body,
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      `无法连接服务器 ${getApiBaseUrl()}，请检查服务是否启动或到设置里修改服务器地址`,
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }

  const failed =
    !response.ok ||
    (typeof payload === "object" && payload !== null && "success" in payload && payload.success === false);

  if (failed) {
    if (
      config.handleUnauthorized !== false &&
      response.status === 401 &&
      token !== null &&
      token === getToken()
    ) {
      saveToken(null);
      unauthorizedHandler?.();
    }
    throw toApiError(payload, response.status);
  }

  return (payload as { data: T } | null)?.data as T;
}

export function errorMessage(error: unknown, fallback = "操作失败，请稍后重试"): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}
