import { and, count, desc, eq } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import { apiTokens, type ApiTokenRow, type UserRow } from "../../db/schema"
import { generateApiToken, hashToken, type ApiTokenScope } from "./service"

/** 单用户最多保留的令牌数，避免无限堆积。 */
const MAX_TOKENS_PER_USER = 20

export interface ApiTokenDto {
  id: string
  name: string
  scope: ApiTokenScope
  lastUsedAt: string | null
  expiresAt: string | null
  createdAt: string
}

export interface CreatedApiTokenDto {
  /** 明文令牌，仅创建时返回一次。 */
  token: string
  tokenType: "Bearer"
  apiToken: ApiTokenDto
}

function toApiTokenDto(row: ApiTokenRow): ApiTokenDto {
  return {
    id: row.id,
    name: row.name,
    scope: row.scope,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }
}

export interface CreateApiTokenInput {
  name: string
  scope?: ApiTokenScope
  /** 不传表示永不过期。 */
  expiresInDays?: number
}

export async function createApiToken(
  actor: UserRow,
  input: CreateApiTokenInput,
): Promise<CreatedApiTokenDto> {
  const name = input.name.trim()
  if (!name) throw new HttpError(422, "INVALID_TOKEN_NAME", "令牌名称不能为空")

  if (input.expiresInDays !== undefined) {
    if (!Number.isInteger(input.expiresInDays) || input.expiresInDays < 1 || input.expiresInDays > 3650) {
      throw new HttpError(422, "INVALID_TOKEN_EXPIRY", "有效期需为 1-3650 天")
    }
  }

  const total = await getDb()
    .select({ value: count() })
    .from(apiTokens)
    .where(eq(apiTokens.userId, actor.id))
  if ((total[0]?.value ?? 0) >= MAX_TOKENS_PER_USER) {
    throw new HttpError(409, "TOO_MANY_TOKENS", `每个账号最多创建 ${MAX_TOKENS_PER_USER} 个令牌`)
  }

  const token = generateApiToken()
  const expiresAt = input.expiresInDays
    ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
    : null

  const rows = await getDb()
    .insert(apiTokens)
    .values({
      userId: actor.id,
      name,
      tokenHash: hashToken(token),
      scope: input.scope ?? "write",
      expiresAt,
    })
    .returning()

  return { token, tokenType: "Bearer", apiToken: toApiTokenDto(rows[0]!) }
}

export async function listApiTokens(actor: UserRow): Promise<ApiTokenDto[]> {
  const rows = await getDb()
    .select()
    .from(apiTokens)
    .where(eq(apiTokens.userId, actor.id))
    .orderBy(desc(apiTokens.createdAt))
  return rows.map(toApiTokenDto)
}

export async function revokeApiToken(actor: UserRow, tokenId: string): Promise<void> {
  const rows = await getDb()
    .delete(apiTokens)
    .where(and(eq(apiTokens.id, tokenId), eq(apiTokens.userId, actor.id)))
    .returning({ id: apiTokens.id })
  if (rows.length === 0) throw new HttpError(404, "TOKEN_NOT_FOUND", "令牌不存在")
}
