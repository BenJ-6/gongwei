import { Elysia } from "elysia"
import { ok } from "../../common/response"
import {
  AuthHeaders,
  errorResponses,
  SuccessResponse,
  UserResponse,
} from "../users/schema"
import { toPublicUser } from "../users/service"
import { createApiToken, listApiTokens, revokeApiToken } from "./api-tokens"
import {
  ApiTokenIdParam,
  ApiTokenResponse,
  CreateApiTokenBody,
  ListApiTokensResponse,
  LoginBody,
  LoginResponse,
  RegisterBody,
} from "./schema"
import { getCurrentUser, login, logout, register } from "./service"

export const authController = new Elysia({ prefix: "/api/auth", tags: ["认证"] })
  .post(
    "/register",
    async ({ body, set }) => {
      set.status = 201
      return ok(await register(body))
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
    async ({ body }) => ok(await login(body)),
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
    async ({ headers }) =>
      ok(toPublicUser(await getCurrentUser(headers.authorization))),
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
      return ok(null)
    },
    {
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: { summary: "登出并使当前令牌失效" },
    },
  )
  .get(
    "/tokens",
    async ({ headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return ok({ items: await listApiTokens(actor) })
    },
    {
      headers: AuthHeaders,
      response: { 200: ListApiTokensResponse, ...errorResponses },
      detail: {
        summary: "查询我的 API 令牌",
        description: "只返回令牌元信息，不包含明文和哈希。",
      },
    },
  )
  .post(
    "/tokens",
    async ({ body, headers, set }) => {
      const actor = await getCurrentUser(headers.authorization)
      set.status = 201
      return ok(await createApiToken(actor, body))
    },
    {
      body: CreateApiTokenBody,
      headers: AuthHeaders,
      response: { 201: ApiTokenResponse, ...errorResponses },
      detail: {
        summary: "创建 API 令牌",
        description:
          "用于 MCP、脚本等长期运行的客户端。明文只在创建响应中返回一次；scope=read 时所有写操作返回 403。",
      },
    },
  )
  .delete(
    "/tokens/:id",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      await revokeApiToken(actor, params.id)
      return ok(null)
    },
    {
      params: ApiTokenIdParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: { summary: "撤销我的 API 令牌", description: "撤销后该令牌立即失效。" },
    },
  )

export type AuthController = typeof authController
