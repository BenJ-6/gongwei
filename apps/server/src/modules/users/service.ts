import { and, count, desc, eq, ilike, or } from "drizzle-orm"
import { getDbErrorCode } from "../../common/db-error"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import { users, USER_ROLES, USER_STATUSES, type NewUserRow, type UserRow } from "../../db/schema"

export type Role = (typeof USER_ROLES)[number]
export type UserStatus = (typeof USER_STATUSES)[number]

export interface PublicUser {
  id: string
  username: string
  email: string
  displayName: string | null
  role: Role
  status: UserStatus
  createdAt: string
  updatedAt: string
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export interface ListUsersInput {
  page: number
  pageSize: number
  keyword?: string
  role?: Role
  status?: UserStatus
}

export async function listUsers(input: ListUsersInput): Promise<{
  data: PublicUser[]
  total: number
  page: number
  pageSize: number
}> {
  const filters: Array<ReturnType<typeof or> | undefined> = []
  if (input.keyword) {
    const pattern = `%${input.keyword}%`
    filters.push(
      or(
        ilike(users.username, pattern),
        ilike(users.email, pattern),
        ilike(users.displayName, pattern),
      ),
    )
  }
  if (input.role) filters.push(eq(users.role, input.role))
  if (input.status) filters.push(eq(users.status, input.status))

  const where = filters.length > 0 ? and(...filters) : undefined
  const db = getDb()
  const [rows, totals] = await Promise.all([
    db
      .select()
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    db.select({ value: count() }).from(users).where(where),
  ])

  return {
    data: rows.map(toPublicUser),
    total: totals[0]?.value ?? 0,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function findUserById(id: string): Promise<UserRow | null> {
  const rows = await getDb().select().from(users).where(eq(users.id, id)).limit(1)
  return rows[0] ?? null
}

export async function findUserByUsername(username: string): Promise<UserRow | null> {
  const rows = await getDb()
    .select()
    .from(users)
    .where(eq(users.username, username.trim().toLowerCase()))
    .limit(1)
  return rows[0] ?? null
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const rows = await getDb()
    .select()
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()))
    .limit(1)
  return rows[0] ?? null
}

export async function countUsers(): Promise<number> {
  const rows = await getDb().select({ value: count() }).from(users)
  return rows[0]?.value ?? 0
}

function isUniqueViolation(error: unknown): boolean {
  return getDbErrorCode(error) === "23505"
}

export interface CreateUserInput {
  username: string
  email: string
  password: string
  displayName?: string
  role?: Role
}

/** 第一个被创建的账号自动成为管理员，用于首次引导。 */
export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  const username = input.username.trim().toLowerCase()
  const email = input.email.trim().toLowerCase()

  if (await findUserByUsername(username)) {
    throw new HttpError(409, "USERNAME_EXISTS", "用户名已被使用")
  }
  if (await findUserByEmail(email)) {
    throw new HttpError(409, "EMAIL_EXISTS", "邮箱已被使用")
  }

  const role: Role = (await countUsers()) === 0 ? "admin" : (input.role ?? "user")

  try {
    const rows = await getDb()
      .insert(users)
      .values({
        username,
        email,
        role,
        passwordHash: await Bun.password.hash(input.password),
        displayName: input.displayName?.trim() || null,
      })
      .returning()
    return toPublicUser(rows[0]!)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "USER_EXISTS", "用户名或邮箱已被使用")
    }
    throw error
  }
}

export interface UpdateUserInput {
  username?: string
  email?: string
  displayName?: string | null
  role?: Role
  status?: UserStatus
}

export async function updateUser(id: string, input: UpdateUserInput): Promise<PublicUser> {
  const existing = await findUserById(id)
  if (!existing) throw new HttpError(404, "USER_NOT_FOUND", "用户不存在")

  const patch: Partial<NewUserRow> = {}
  if (input.username !== undefined) {
    const username = input.username.trim().toLowerCase()
    if (username !== existing.username && (await findUserByUsername(username))) {
      throw new HttpError(409, "USERNAME_EXISTS", "用户名已被使用")
    }
    patch.username = username
  }
  if (input.email !== undefined) {
    const email = input.email.trim().toLowerCase()
    if (email !== existing.email && (await findUserByEmail(email))) {
      throw new HttpError(409, "EMAIL_EXISTS", "邮箱已被使用")
    }
    patch.email = email
  }
  if (input.displayName !== undefined) patch.displayName = input.displayName?.trim() || null
  if (input.role !== undefined) patch.role = input.role
  if (input.status !== undefined) patch.status = input.status

  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "没有需要更新的字段")
  }
  patch.updatedAt = new Date()

  try {
    const rows = await getDb().update(users).set(patch).where(eq(users.id, id)).returning()
    if (!rows[0]) throw new HttpError(404, "USER_NOT_FOUND", "用户不存在")
    return toPublicUser(rows[0])
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "USER_EXISTS", "用户名或邮箱已被使用")
    }
    throw error
  }
}

export async function deleteUser(id: string): Promise<void> {
  const rows = await getDb()
    .delete(users)
    .where(eq(users.id, id))
    .returning({ id: users.id })
  if (!rows[0]) throw new HttpError(404, "USER_NOT_FOUND", "用户不存在")
}

export async function changePassword(id: string, newPassword: string): Promise<void> {
  const rows = await getDb()
    .update(users)
    .set({ passwordHash: await Bun.password.hash(newPassword), updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning({ id: users.id })
  if (!rows[0]) throw new HttpError(404, "USER_NOT_FOUND", "用户不存在")
}

export interface UserLookupItem {
  id: string
  username: string
  displayName: string | null
}

/**
 * 按用户名、邮箱或昵称查找启用中的用户，用于选择负责人和添加项目成员。
 * 只对已登录用户开放，不返回邮箱等敏感字段。
 */
export async function lookupUsers(keyword: string): Promise<UserLookupItem[]> {
  const pattern = `%${keyword.trim()}%`
  return getDb()
    .select({ id: users.id, username: users.username, displayName: users.displayName })
    .from(users)
    .where(
      and(
        eq(users.status, "active"),
        or(
          ilike(users.username, pattern),
          ilike(users.email, pattern),
          ilike(users.displayName, pattern),
        ),
      ),
    )
    .orderBy(users.username)
    .limit(20)
}
