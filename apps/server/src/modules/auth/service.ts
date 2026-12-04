import { createHash, randomBytes } from "node:crypto"
import { and, eq, gt, isNull, or } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import { apiTokens, sessions, users, type UserRow } from "../../db/schema"
import {
  countUsers,
  createUser,
  findUserByEmail,
  findUserByUsername,
  toPublicUser,
  type PublicUser,
} from "../users/service"

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** API 令牌固定前缀，便于识别、撤销与泄露扫描。 */
export const API_TOKEN_PREFIX = "gw_pat_"

/** 令牌明文只在创建时返回一次，数据库只存 SHA-256 哈希。 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

export function generateApiToken(): string {
  return `${API_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`
}

export type ApiTokenScope = "read" | "write"

export interface AuthContext {
  user: UserRow
  /** session 令牌视为可写；API 令牌按创建时选择的 scope 限制。 */
  scope: ApiTokenScope
  source: "session" | "api_token"
}

export interface RegisterInput {
  username: string
  email: string
  password: string
  displayName?: string
}

/** 仅允许注册第一个账号，之后由管理员通过用户管理接口创建账号。 */
export async function register(input: RegisterInput): Promise<PublicUser> {
  if ((await countUsers()) > 0) {
    throw new HttpError(403, "REGISTRATION_CLOSED", "注册已关闭，请联系管理员创建账号")
  }
  return createUser(input)
}

export interface LoginInput {
  account: string
  password: string
}

export interface LoginResult {
  token: string
  tokenType: "Bearer"
  expiresAt: string
  user: PublicUser
}

export async function login(input: LoginInput): Promise<LoginResult> {
  const account = input.account.trim().toLowerCase()
  const user = (await findUserByEmail(account)) ?? (await findUserByUsername(account))

  if (!user || !(await Bun.password.verify(input.password, user.passwordHash))) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "账号或密码错误")
  }
  if (user.status === "disabled") {
    throw new HttpError(403, "USER_DISABLED", "账号已被停用")
  }

  const token = randomBytes(32).toString("base64url")
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)
  await getDb()
    .insert(sessions)
    .values({ userId: user.id, tokenHash: hashToken(token), expiresAt })

  return {
    token,
    tokenType: "Bearer",
    expiresAt: expiresAt.toISOString(),
    user: toPublicUser(user),
  }
}

function extractToken(authorization?: string): string {
  const match = /^Bearer\s+(.+)$/i.exec(authorization?.trim() ?? "")
  const token = match?.[1]
  if (!token) throw new HttpError(401, "UNAUTHORIZED", "缺少或无效的 Authorization 请求头")
  return token
}

async function resolveSessionUser(token: string): Promise<UserRow> {
  const tokenHash = hashToken(token)
  const rows = await getDb()
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
    .limit(1)

  const user = rows[0]?.user
  if (!user || user.status === "disabled") {
    throw new HttpError(401, "UNAUTHORIZED", "登录已失效，请重新登录")
  }
  return user
}

async function resolveApiTokenUser(token: string): Promise<AuthContext> {
  const rows = await getDb()
    .select({ token: apiTokens, user: users })
    .from(apiTokens)
    .innerJoin(users, eq(apiTokens.userId, users.id))
    .where(
      and(
        eq(apiTokens.tokenHash, hashToken(token)),
        or(isNull(apiTokens.expiresAt), gt(apiTokens.expiresAt, new Date())),
      ),
    )
    .limit(1)

  const row = rows[0]
  if (!row || row.user.status === "disabled") {
    throw new HttpError(401, "UNAUTHORIZED", "API 令牌无效或已过期")
  }

  // 每次工具调用都写库代价偏高，超过一分钟才刷新最近使用时间。
  const lastUsedAt = row.token.lastUsedAt
  if (!lastUsedAt || Date.now() - lastUsedAt.getTime() > 60_000) {
    await getDb()
      .update(apiTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(apiTokens.id, row.token.id))
  }

  return { user: row.user, scope: row.token.scope, source: "api_token" }
}

/** 解析 Authorization：支持登录会话令牌和长期 API 令牌。 */
export async function resolveAuth(authorization?: string): Promise<AuthContext> {
  const token = extractToken(authorization)
  if (token.startsWith(API_TOKEN_PREFIX)) return resolveApiTokenUser(token)
  return { user: await resolveSessionUser(token), scope: "write", source: "session" }
}

export async function getCurrentUser(authorization?: string): Promise<UserRow> {
  return (await resolveAuth(authorization)).user
}

export async function requireAdmin(authorization?: string): Promise<UserRow> {
  const user = await getCurrentUser(authorization)
  if (user.role !== "admin") throw new HttpError(403, "FORBIDDEN", "需要管理员权限")
  return user
}

export async function logout(authorization?: string): Promise<void> {
  const tokenHash = hashToken(extractToken(authorization))
  await getDb().delete(sessions).where(eq(sessions.tokenHash, tokenHash))
}
