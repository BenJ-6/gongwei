import { treaty } from "@elysiajs/eden";
import type { App } from "@gongwei/server";

const TOKEN_KEY = "gongwei:admin:token";
// Eden 需要完整 origin，空字符串会被当成域名；未配置时走当前站点（开发环境由 Vite 代理 /api）。
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "") || window.location.origin;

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

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export const api = treaty<App>(API_BASE_URL, {
  headers: () => {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  },
});

interface EdenError {
  status?: number | string;
  message?: string;
  code?: string;
  value?: { error?: { code?: string; message?: string } };
}

function toApiError(error: unknown, status: number): ApiError {
  if (typeof error !== "object" || error === null) {
    return new ApiError(status, "UNKNOWN_ERROR", "请求失败");
  }

  const edenError = error as EdenError;
  const httpStatus = Number(edenError.status ?? status) || status;
  return new ApiError(
    httpStatus,
    edenError.value?.error?.code ?? edenError.code ?? "UNKNOWN_ERROR",
    edenError.value?.error?.message ?? edenError.message ?? "请求失败",
  );
}

/** 将 Eden 的 { data, error } 结果转换为后端 { success, data } 中的 data，失败则抛出业务错误。 */
export function unwrap<T>(result: {
  data: { data: T } | null;
  error: unknown;
  status: number;
}): T {
  if (result.error) throw toApiError(result.error, result.status);
  return (result.data as { data: T }).data;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : "操作失败，请稍后重试";
}
