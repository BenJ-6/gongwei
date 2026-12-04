import { t } from "elysia"
import { okSchema } from "../../common/response"

export const RoleSchema = t.Union([t.Literal("admin"), t.Literal("user")], {
  description: "角色：admin 管理员 / user 普通用户",
})
export const StatusSchema = t.Union([t.Literal("active"), t.Literal("disabled")], {
  description: "状态：active 启用 / disabled 停用",
})

const UsernameSchema = t.String({
  minLength: 3,
  maxLength: 64,
  pattern: "^[A-Za-z0-9_-]+$",
  description: "3-64 位字母、数字、下划线或连字符，存储时自动转小写",
})
const EmailSchema = t.String({
  format: "email",
  maxLength: 255,
  description: "邮箱，存储时自动转小写，全局唯一",
})
const PasswordSchema = t.String({
  minLength: 8,
  maxLength: 128,
  description: "明文密码，8-128 位，服务端使用 argon2id 哈希后存储",
})

export const UserSchema = t.Object(
  {
    id: t.String({ format: "uuid" }),
    username: t.String(),
    email: t.String({ format: "email" }),
    displayName: t.Union([t.String(), t.Null()]),
    role: RoleSchema,
    status: StatusSchema,
    createdAt: t.String({ format: "date-time" }),
    updatedAt: t.String({ format: "date-time" }),
  },
  { description: "用户公开信息，永不包含密码哈希" },
)

export const ListUsersQuery = t.Object({
  page: t.Optional(t.String({ pattern: "^[1-9][0-9]*$", default: "1", description: "页码，从 1 开始" })),
  pageSize: t.Optional(
    t.String({ pattern: "^[1-9][0-9]*$", default: "20", description: "每页条数，最大 100" }),
  ),
  keyword: t.Optional(t.String({ maxLength: 100, description: "按用户名、邮箱或昵称模糊搜索" })),
  role: t.Optional(RoleSchema),
  status: t.Optional(StatusSchema),
})

export const IdParam = t.Object({
  id: t.String({ format: "uuid", description: "用户 UUID" }),
})

export const CreateUserBody = t.Object({
  username: UsernameSchema,
  email: EmailSchema,
  password: PasswordSchema,
  displayName: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  role: t.Optional(RoleSchema),
})

export const UpdateUserBody = t.Object({
  username: t.Optional(UsernameSchema),
  email: t.Optional(EmailSchema),
  displayName: t.Optional(t.Union([t.String({ minLength: 1, maxLength: 128 }), t.Null()])),
  role: t.Optional(RoleSchema),
  status: t.Optional(StatusSchema),
})

export const ChangePasswordBody = t.Object({
  newPassword: PasswordSchema,
})

export const SetStatusBody = t.Object({
  status: StatusSchema,
})

export const AuthHeaders = t.Object({
  authorization: t.Optional(t.String({ description: "Bearer <token>" })),
})

export const LookupUsersQuery = t.Object({
  keyword: t.String({ minLength: 1, maxLength: 100, description: "按用户名、邮箱或昵称模糊匹配" }),
})

export const UserLookupSchema = t.Object({
  id: t.String({ format: "uuid" }),
  username: t.String(),
  displayName: t.Union([t.String(), t.Null()]),
})

export const LookupUsersResponse = okSchema(t.Object({ items: t.Array(UserLookupSchema) }))

export const UserResponse = okSchema(UserSchema)

export const ListUsersResponse = okSchema(
  t.Object({
    items: t.Array(UserSchema),
    total: t.Number({ description: "符合条件的总记录数" }),
    page: t.Number(),
    pageSize: t.Number(),
  }),
)

export const SuccessResponse = okSchema(t.Null())

export const ErrorResponse = t.Object({
  success: t.Literal(false),
  error: t.Object({
    code: t.String(),
    message: t.String(),
  }),
})

/** 各接口共用的错误响应声明，保证 OpenAPI 文档完整。 */
export const errorResponses = {
  400: ErrorResponse,
  401: ErrorResponse,
  403: ErrorResponse,
  404: ErrorResponse,
  409: ErrorResponse,
  422: ErrorResponse,
  500: ErrorResponse,
  503: ErrorResponse,
}
