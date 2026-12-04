import { t } from "elysia"
import { okSchema } from "../../common/response"
import { UserSchema } from "../users/schema"

export const RegisterBody = t.Object({
  username: t.String({
    minLength: 3,
    maxLength: 64,
    pattern: "^[A-Za-z0-9_-]+$",
    description: "3-64 位字母、数字、下划线或连字符，存储时自动转小写",
  }),
  email: t.String({ format: "email", maxLength: 255 }),
  password: t.String({ minLength: 8, maxLength: 128 }),
  displayName: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
})

export const LoginBody = t.Object({
  account: t.String({ minLength: 1, maxLength: 255, description: "用户名或邮箱" }),
  password: t.String({ minLength: 1, maxLength: 128 }),
})

export const LoginData = t.Object({
  token: t.String({ description: "后续请求通过 Authorization: Bearer <token> 携带" }),
  tokenType: t.Literal("Bearer"),
  expiresAt: t.String({ format: "date-time", description: "令牌过期时间，默认 7 天" }),
  user: UserSchema,
})

export const LoginResponse = okSchema(LoginData)

export const ApiTokenScopeSchema = t.Union([t.Literal("read"), t.Literal("write")], {
  description: "read 只读：可用于查询；write 可写：允许创建和修改",
})

export const CreateApiTokenBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 64, description: "便于识别的名称，例如「Claude Desktop」" }),
  scope: t.Optional(ApiTokenScopeSchema),
  expiresInDays: t.Optional(
    t.Integer({ minimum: 1, maximum: 3650, description: "有效天数，不传表示永不过期" }),
  ),
})

export const ApiTokenSchema = t.Object({
  id: t.String({ format: "uuid" }),
  name: t.String(),
  scope: ApiTokenScopeSchema,
  lastUsedAt: t.Union([t.String({ format: "date-time" }), t.Null()]),
  expiresAt: t.Union([t.String({ format: "date-time" }), t.Null()]),
  createdAt: t.String({ format: "date-time" }),
})

export const CreatedApiTokenSchema = t.Object({
  token: t.String({ description: "明文令牌，仅此一次返回，请立即保存" }),
  tokenType: t.Literal("Bearer"),
  apiToken: ApiTokenSchema,
})

export const ApiTokenIdParam = t.Object({ id: t.String({ format: "uuid" }) })

export const ApiTokenResponse = okSchema(CreatedApiTokenSchema)

export const ListApiTokensResponse = okSchema(t.Object({ items: t.Array(ApiTokenSchema) }))
