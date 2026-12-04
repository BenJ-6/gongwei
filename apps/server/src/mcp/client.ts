/**
 * 进程内 REST 调用。
 *
 * MCP 与桌面端走同一套 HTTP 契约：MCP 的每次工具调用都会带着请求头里的令牌，
 * 重新进入 Elysia 路由，因此参数校验、权限判断和错误码完全一致，
 * 不需要在本进程里再实现一套业务逻辑。没有网络跳转，也不依赖端口。
 */

export class GongweiApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = "GongweiApiError"
  }
}

export type QueryValue = string | number | boolean | null | undefined
export type Query = Record<string, QueryValue>

/** 工具层只依赖这个最小接口，方便测试和后续替换实现。 */
export interface McpApi {
  get<T>(path: string, query?: Query): Promise<T>
  post<T>(path: string, body?: unknown): Promise<T>
  patch<T>(path: string, body?: unknown): Promise<T>
  delete<T = null>(path: string): Promise<T>
}

/** Elysia 实例的 handle 方法即可满足该结构。 */
export interface InternalFetchHandler {
  handle(request: Request): Promise<Response>
}

interface ApiEnvelope<T> {
  success: boolean
  data?: T
  error?: { code: string; message: string }
}

export class InternalClient implements McpApi {
  constructor(
    private readonly app: InternalFetchHandler,
    private readonly authorization: string,
  ) {}

  get<T>(path: string, query?: Query): Promise<T> {
    return this.request<T>("GET", path, query)
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("POST", path, undefined, body)
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PATCH", path, undefined, body)
  }

  delete<T = null>(path: string): Promise<T> {
    return this.request<T>("DELETE", path)
  }

  private async request<T>(
    method: string,
    path: string,
    query?: Query,
    body?: unknown,
  ): Promise<T> {
    const url = new URL(`http://mcp.internal${path}`)
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined || value === null || value === "") continue
      url.searchParams.set(key, String(value))
    }

    const headers: Record<string, string> = {
      authorization: this.authorization,
      accept: "application/json",
    }
    if (body !== undefined) headers["content-type"] = "application/json"

    let response: Response
    try {
      response = await this.app.handle(
        new Request(url, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      )
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      throw new GongweiApiError(0, "INTERNAL_ERROR", `内部接口调用失败：${reason}`)
    }

    const raw = await response.text()
    let payload: ApiEnvelope<T> | null = null
    if (raw) {
      try {
        payload = JSON.parse(raw) as ApiEnvelope<T>
      } catch {
        payload = null
      }
    }

    if (!response.ok || payload?.success === false) {
      throw new GongweiApiError(
        response.status,
        payload?.error?.code ?? `HTTP_${response.status}`,
        payload?.error?.message ?? raw.slice(0, 300) ?? response.statusText,
      )
    }

    return (payload?.data ?? null) as T
  }
}
