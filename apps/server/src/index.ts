import { openapi } from "@elysiajs/openapi"
import { Elysia } from "elysia"
import logixlysia from 'logixlysia'
import { HttpError } from "./common/http-error"
import { getConnectionString } from "./db"
import { migrate } from "./db/migrate"
import { authController } from "./modules/auth/controller"
import { usersController } from "./modules/users/controller"

const port = Number(process.env.PORT ?? 3000)

const app = new Elysia()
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
      documentation: {
        info: {
          title: "Gongwei Server API",
          version: "1.0.0",
          description: [
            "用户管理与认证接口，文档由路由定义自动生成。",
            "",
            "认证：首个注册账号自动成为 admin，之后注册关闭；登录返回 Bearer token（有效期 7 天），服务端只保存 token 哈希。",
            "权限：列表与详情需登录；创建、更新、删除、启停需 admin；改密限本人或 admin。",
            "业务接口成功响应统一为 { success: true, data }，失败响应统一为 { success: false, error: { code, message } }。",
            "HTTP 状态码保持不变：401 未认证，403 无权限，404 不存在，409 重复，422 参数不合法，503 未配置 DATABASE_URL。",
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

    const dbCode = (error as { code?: string }).code
    if (dbCode === "23505") {
      set.status = 409
      return {
        success: false,
        error: { code: "CONFLICT", message: "记录已存在" },
      }
    }

    console.error(error)
    set.status = 500
    return {
      success: false,
      error: { code: "INTERNAL_ERROR", message: "服务器内部错误" },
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

console.info(`服务已启动: http://localhost:${port}`)
console.info(`接口文档: http://localhost:${port}/openapi`)
console.info(`OpenAPI JSON: http://localhost:${port}/openapi/json`)
