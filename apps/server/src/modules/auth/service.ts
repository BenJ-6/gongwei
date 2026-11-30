import { createHash, randomBytes } from "node:crypto"
import { and, eq, gt } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import { sessions, users, type UserRow } from "../../db/schema"
import {
  countUsers,
  createUser,
  findUserByEmail,
  findUserByUsername,
  toPublicUser,
  type PublicUser,
} from "../users/service"

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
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

export async function getCurrentUser(authorization?: string): Promise<UserRow> {
  const tokenHash = hashToken(extractToken(authorization))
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

export async function requireAdmin(authorization?: string): Promise<UserRow> {
  const user = await getCurrentUser(authorization)
  if (user.role !== "admin") throw new HttpError(403, "FORBIDDEN", "需要管理员权限")
  return user
}

export async function logout(authorization?: string): Promise<void> {
  const tokenHash = hashToken(extractToken(authorization))
  await getDb().delete(sessions).where(eq(sessions.tokenHash, tokenHash))
}
