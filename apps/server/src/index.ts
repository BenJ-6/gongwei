import { openapi } from "@elysiajs/openapi"
import { Elysia } from "elysia"
import logixlysia from 'logixlysia'
import { getDbErrorCode } from "./common/db-error"
import { HttpError } from "./common/http-error"
import { getConnectionString } from "./db"
import { migrate } from "./db/migrate"
import { createMcpController } from "./mcp/http"
import { authController } from "./modules/auth/controller"
import { resolveAuth } from "./modules/auth/service"
import { planningController } from "./modules/planning/controller"
import { projectsController } from "./modules/projects/controller"
import { usersController } from "./modules/users/controller"
import { workItemsController } from "./modules/work-items/controller"

const port = Number(process.env.PORT ?? 3000)

const app = new Elysia()
  // 桌面端（Tauri WebView）与后台是同源之外的前端，需要显式放行跨域请求。
  .onRequest(({ request, set }) => {
    const origin = request.headers.get("origin")
    if (origin) {
      set.headers["access-control-allow-origin"] = origin
      set.headers["access-control-allow-methods"] = "GET,POST,PATCH,DELETE,OPTIONS"
      set.headers["access-control-allow-headers"] = "Authorization, Content-Type"
      set.headers["access-control-max-age"] = "86400"
      set.headers.vary = "Origin"
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204 })
    }
  })
  .use(
    logixlysia({
      config: {
        showStartupMessage: true,
        startupMessageFormat: 'simple',
        timestamp: {
          translateTime: 'yyyy-mm-dd HH:MM:ss'
        }
      }
    })
  )
  .use(
    openapi({
      path: "/openapi",
      scalar: {
        showDeveloperTools: "never",
      },
      documentation: {
        info: {
          title: "Gongwei Server API",
          version: "1.0.0",
          description: [
            "用户认证、用户管理与项目管理接口，文档由路由定义自动生成。",
            "",
            "认证：首个注册账号自动成为 admin，之后注册关闭；登录返回 Bearer token（有效期 7 天），服务端只保存 token 哈希。",
            "长期客户端（MCP、脚本）可用 /api/auth/tokens 创建 gw_pat_ 令牌；scope=read 的令牌只允许查询，写操作返回 403。",
            "权限：用户管理接口的创建、更新、删除、启停需 admin；项目管理接口按项目角色（负责人/管理员/成员/只读）鉴权，全局 admin 不受限。",
            "业务接口成功响应统一为 { success: true, data }，失败响应统一为 { success: false, error: { code, message } }。",
            "HTTP 状态码保持不变：401 未认证，403 无权限，404 不存在，409 重复或存在关联数据，422 参数不合法，503 未配置 DATABASE_URL。",
          ].join("\n"),
        },
        servers: [{ url: `http://localhost:${port}` }],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              bearerFormat: "opaque",
              description: "登录接口返回的 token，格式：Authorization: Bearer <token>",
            },
          },
        },
        security: [{ bearerAuth: [] }],
        tags: [
          { name: "认证", description: "注册、登录、当前用户与登出" },
          { name: "用户管理", description: "用户增删改查与状态管理" },
          { name: "项目管理", description: "项目、成员与模块，创建项目时初始化默认类型和状态" },
          { name: "工作项", description: "工作项、标签与变更记录" },
          { name: "迭代与版本", description: "迭代规划、状态流转与版本发布" },
          { name: "AI 接入", description: "MCP 端点，供 AI 客户端浏览和创建项目、模块、需求" },
        ],
      },
    }),
  )
  .onError(({ code, error, set }) => {
    if (error instanceof HttpError) {
      set.status = error.status
      return {
        success: false,
        error: { code: error.code, message: error.message },
      }
    }

    if (code === "VALIDATION") {
      set.status = 422
      return {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "请求参数不合法" },
      }
    }

    if (code === "NOT_FOUND") {
      set.status = 404
      return {
        success: false,
        error: { code: "NOT_FOUND", message: "接口不存在" },
      }
    }

    const dbCode = getDbErrorCode(error)
    if (dbCode === "23505") {
      set.status = 409
      return {
        success: false,
        error: { code: "CONFLICT", message: "记录已存在" },
      }
    }

    if (dbCode === "23503") {
      set.status = 409
      return {
        success: false,
        error: { code: "CONFLICT", message: "存在关联数据，无法完成操作" },
      }
    }

    if (dbCode === "23514") {
      set.status = 422
      return {
        success: false,
        error: { code: "CONSTRAINT_VIOLATION", message: "数据不满足约束条件" },
      }
    }

    console.error(error)
    set.status = 500
    return {
      success: false,
      error: { code: "INTERNAL_ERROR", message: "服务器内部错误" },
    }
  })
  // 只读 API 令牌只允许查询类请求；会话令牌与 write 令牌不受影响。
  .onBeforeHandle({ as: "global" }, async ({ request }) => {
    if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return
    if (!new URL(request.url).pathname.startsWith("/api/")) return
    const authorization = request.headers.get("authorization")
    if (!authorization?.trim().toLowerCase().startsWith("bearer gw_pat_")) return
    const auth = await resolveAuth(authorization)
    if (auth.scope !== "write") {
      throw new HttpError(403, "TOKEN_READ_ONLY", "该 API 令牌只有只读权限")
    }
  })
  .get(
    "/",
    () => ({ name: "Gongwei Server API", docs: "/openapi", health: "/health" }),
    { detail: { summary: "服务信息", description: "不需要认证。", security: [] } },
  )
  .get("/health", () => ({ ok: true }), {
    detail: { summary: "健康检查", description: "不需要认证。", security: [] },
  })
  .use(authController)
  .use(usersController)
  .use(projectsController)
  .use(workItemsController)
  .use(planningController)

// MCP 工具通过进程内 handle 回访同一套 REST 路由，复用鉴权与参数校验。
app.use(createMcpController(app))

if (getConnectionString()) {
  try {
    await migrate()
  } catch (error) {
    console.error("数据库初始化失败，请检查 DATABASE_URL:", error)
  }
} else {
  console.warn("未设置 DATABASE_URL：健康检查可用，用户相关接口将返回 503")
}

export type App = typeof app

app.listen(port)

console.info(`接口文档: http://localhost:${port}/openapi`)
console.info(`OpenAPI JSON: http://localhost:${port}/openapi/json`)
console.info(`MCP 端点: http://localhost:${port}/mcp`)
