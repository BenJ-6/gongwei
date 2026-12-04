import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import { Elysia } from "elysia"
import { HttpError } from "../common/http-error"
import { resolveAuth } from "../modules/auth/service"
import { InternalClient, type InternalFetchHandler } from "./client"
import { createMcpServer } from "./server"

/**
 * 把 MCP 挂到现有后端的 `/mcp`。
 *
 * - 无状态：每个请求创建一个传输和 Server 实例，不保存会话，便于多实例部署
 * - 凭据：请求头 Authorization: Bearer <gw_pat_...>，与 REST 接口同一套解析
 * - 回访：工具通过进程内 handle 调用同一套 REST 路由，不复制业务逻辑
 */
export function createMcpController(app: InternalFetchHandler) {
  return new Elysia({ tags: ["AI 接入"] }).all("/mcp", async ({ request }) => {
    const authorization = request.headers.get("authorization") ?? undefined
    try {
      await resolveAuth(authorization)
    } catch (error) {
      if (error instanceof HttpError) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: error.code, message: error.message },
          }),
          {
            status: error.status,
            headers: {
              "content-type": "application/json",
              "www-authenticate": 'Bearer realm="gongwei-mcp"',
            },
          },
        )
      }
      throw error
    }

    const transport = new WebStandardStreamableHTTPServerTransport({
      // 不生成 sessionId 即为无状态模式
      sessionIdGenerator: undefined,
      // 工具都是请求/响应，直接返回 JSON，避免每个调用维持 SSE 连接
      enableJsonResponse: true,
    })
    const server = createMcpServer(new InternalClient(app, authorization!))

    await server.connect(transport)
    try {
      return await transport.handleRequest(request)
    } finally {
      await server.close()
    }
  })
}
