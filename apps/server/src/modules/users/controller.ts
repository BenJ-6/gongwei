import { Elysia } from "elysia"
import { ok } from "../../common/response"
import { HttpError } from "../../common/http-error"
import { getCurrentUser, requireAdmin } from "../auth/service"
import {
  AuthHeaders,
  ChangePasswordBody,
  CreateUserBody,
  errorResponses,
  IdParam,
  ListUsersQuery,
  ListUsersResponse,
  LookupUsersQuery,
  LookupUsersResponse,
  SetStatusBody,
  SuccessResponse,
  UpdateUserBody,
  UserResponse,
} from "./schema"
import {
  changePassword,
  createUser,
  deleteUser,
  findUserById,
  listUsers,
  lookupUsers,
  toPublicUser,
  updateUser,
} from "./service"

export const usersController = new Elysia({ prefix: "/api", tags: ["用户管理"] })
  .get(
    "/users",
    async ({ query }) => {
      const result = await listUsers({
        page: Number(query.page ?? "1"),
        pageSize: Math.min(Number(query.pageSize ?? "20"), 100),
        keyword: query.keyword,
        role: query.role,
        status: query.status,
      })
      return ok({
        items: result.data,
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
      })
    },
    {
      query: ListUsersQuery,
      headers: AuthHeaders,
      response: { 200: ListUsersResponse, ...errorResponses },
      detail: { summary: "分页查询用户列表", description: "支持关键词、角色和状态筛选。" },
    },
  )
  .get(
    "/users/lookup",
    async ({ query, headers }) => {
      await getCurrentUser(headers.authorization)
      return ok({ items: await lookupUsers(query.keyword) })
    },
    {
      query: LookupUsersQuery,
      headers: AuthHeaders,
      response: { 200: LookupUsersResponse, ...errorResponses },
      detail: {
        summary: "查找用户（登录用户）",
        description:
          "按用户名、邮箱或昵称模糊匹配启用中的用户，最多 20 条。用于选择负责人或添加项目成员。",
      },
    },
  )
  .get(
    "/users/:id",
    async ({ params, headers }) => {
      await getCurrentUser(headers.authorization)
      const row = await findUserById(params.id)
      if (!row) throw new HttpError(404, "USER_NOT_FOUND", "用户不存在")
      return ok(toPublicUser(row))
    },
    {
      params: IdParam,
      headers: AuthHeaders,
      response: { 200: UserResponse, ...errorResponses },
      detail: { summary: "查询用户详情" },
    },
  )
  .post(
    "/users",
    async ({ body, headers, set }) => {
      await requireAdmin(headers.authorization)
      set.status = 201
      return ok(await createUser(body))
    },
    {
      body: CreateUserBody,
      headers: AuthHeaders,
      response: { 201: UserResponse, ...errorResponses },
      detail: { summary: "创建用户（管理员）", description: "第一个创建的账号自动成为管理员。" },
    },
  )
  .patch(
    "/users/:id",
    async ({ params, body, headers }) => {
      await requireAdmin(headers.authorization)
      return ok(await updateUser(params.id, body))
    },
    {
      params: IdParam,
      body: UpdateUserBody,
      headers: AuthHeaders,
      response: { 200: UserResponse, ...errorResponses },
      detail: { summary: "更新用户信息（管理员）" },
    },
  )
  .delete(
    "/users/:id",
    async ({ params, headers }) => {
      await requireAdmin(headers.authorization)
      await deleteUser(params.id)
      return ok(null)
    },
    {
      params: IdParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: { summary: "删除用户（管理员）", description: "该用户的会话会级联删除。" },
    },
  )
  .patch(
    "/users/:id/password",
    async ({ params, body, headers }) => {
      const current = await getCurrentUser(headers.authorization)
      if (current.id !== params.id && current.role !== "admin") {
        throw new HttpError(403, "FORBIDDEN", "只能修改自己的密码")
      }
      await changePassword(params.id, body.newPassword)
      return ok(null)
    },
    {
      params: IdParam,
      body: ChangePasswordBody,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: {
        summary: "修改密码",
        description: "本人或管理员可操作；修改密码不会自动使该用户的其他会话失效。",
      },
    },
  )
  .patch(
    "/users/:id/status",
    async ({ params, body, headers }) => {
      await requireAdmin(headers.authorization)
      return ok(await updateUser(params.id, { status: body.status }))
    },
    {
      params: IdParam,
      body: SetStatusBody,
      headers: AuthHeaders,
      response: { 200: UserResponse, ...errorResponses },
      detail: { summary: "启用或停用用户（管理员）", description: "停用后该用户的所有令牌立即失效。" },
    },
  )

export type UsersController = typeof usersController
