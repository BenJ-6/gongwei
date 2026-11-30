import { Elysia } from "elysia"
import {
  AuthHeaders,
  errorResponses,
  SuccessResponse,
  UserResponse,
} from "../users/schema"
import { toPublicUser } from "../users/service"
import { LoginBody, LoginResponse, RegisterBody } from "./schema"
import { getCurrentUser, login, logout, register } from "./service"

export const authController = new Elysia({ prefix: "/api/auth", tags: ["认证"] })
  .post(
    "/register",
    async ({ body, set }) => {
      set.status = 201
      return { success: true as const, data: await register(body) }
    },
    {
      body: RegisterBody,
      response: { 201: UserResponse, ...errorResponses },
      detail: {
        summary: "注册首个管理员账号",
        description: "数据库中还没有用户时才会成功；第一个账号自动获得 admin 角色。",
        security: [],
      },
    },
  )
  .post(
    "/login",
    async ({ body }) => ({ success: true as const, data: await login(body) }),
    {
      body: LoginBody,
      response: { 200: LoginResponse, ...errorResponses },
      detail: {
        summary: "登录并返回访问令牌",
        description: "令牌有效期 7 天，仅存储哈希值。",
        security: [],
      },
    },
  )
  .get(
    "/me",
    async ({ headers }) => ({
      success: true as const,
      data: toPublicUser(await getCurrentUser(headers.authorization)),
    }),
    {
      headers: AuthHeaders,
      response: { 200: UserResponse, ...errorResponses },
      detail: { summary: "获取当前登录用户" },
    },
  )
  .post(
    "/logout",
    async ({ headers }) => {
      await logout(headers.authorization)
      return { success: true as const, data: null }
    },
    {
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: { summary: "登出并使当前令牌失效" },
    },
  )

export type AuthController = typeof authController
