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
