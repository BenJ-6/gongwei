import { and, asc, eq, ne } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import { RELEASE_STATUSES, releases, type ReleaseRow } from "../../db/schema"
import {
  isUniqueViolation,
  requireProject,
  requireProjectManage,
  requireProjectView,
  type ProjectActor,
} from "../projects/service"

export type ReleaseStatus = (typeof RELEASE_STATUSES)[number]

export interface ReleaseDto {
  id: string
  projectId: string
  name: string
  description: string | null
  status: ReleaseStatus
  releaseDate: string | null
  sortOrder: number
  createdAt: string
  updatedAt: string
}

function toReleaseDto(row: ReleaseRow): ReleaseDto {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    description: row.description,
    status: row.status,
    releaseDate: row.releaseDate,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function requireRelease(projectId: string, releaseId: string): Promise<ReleaseRow> {
  const rows = await getDb()
    .select()
    .from(releases)
    .where(and(eq(releases.id, releaseId), eq(releases.projectId, projectId)))
    .limit(1)
  if (!rows[0]) throw new HttpError(404, "RELEASE_NOT_FOUND", "版本不存在")
  return rows[0]
}

async function assertNameAvailable(
  projectId: string,
  name: string,
  excludeId?: string,
): Promise<void> {
  const conditions = [eq(releases.projectId, projectId), eq(releases.name, name)]
  if (excludeId) conditions.push(ne(releases.id, excludeId))
  const rows = await getDb()
    .select({ id: releases.id })
    .from(releases)
    .where(and(...conditions))
    .limit(1)
  if (rows[0]) throw new HttpError(409, "RELEASE_NAME_EXISTS", "项目内已存在同名版本")
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export async function listReleases(
  actor: ProjectActor,
  projectId: string,
  status?: ReleaseStatus,
): Promise<ReleaseDto[]> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)

  const conditions = [eq(releases.projectId, projectId)]
  if (status) conditions.push(eq(releases.status, status))

  const rows = await getDb()
    .select()
    .from(releases)
    .where(and(...conditions))
    .orderBy(asc(releases.sortOrder), asc(releases.name))
  return rows.map(toReleaseDto)
}

export interface CreateReleaseInput {
  name: string
  description?: string
  releaseDate?: string
  sortOrder?: number
}

export async function createRelease(
  actor: ProjectActor,
  projectId: string,
  input: CreateReleaseInput,
): Promise<ReleaseDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)

  const name = input.name.trim()
  if (!name) throw new HttpError(422, "INVALID_RELEASE_NAME", "版本名称不能为空")
  await assertNameAvailable(projectId, name)

  try {
    const rows = await getDb()
      .insert(releases)
      .values({
        projectId,
        name,
        description: input.description?.trim() || null,
        releaseDate: input.releaseDate ?? null,
        sortOrder: input.sortOrder ?? 0,
      })
      .returning()
    return toReleaseDto(rows[0]!)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "RELEASE_NAME_EXISTS", "项目内已存在同名版本")
    }
    throw error
  }
}

export interface UpdateReleaseInput {
  name?: string
  description?: string | null
  status?: ReleaseStatus
  releaseDate?: string | null
  sortOrder?: number
}

export async function updateRelease(
  actor: ProjectActor,
  projectId: string,
  releaseId: string,
  input: UpdateReleaseInput,
): Promise<ReleaseDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)
  const release = await requireRelease(projectId, releaseId)

  const patch: Partial<typeof releases.$inferInsert> = {}
  if (input.name !== undefined) {
    const name = input.name.trim()
    if (!name) throw new HttpError(422, "INVALID_RELEASE_NAME", "版本名称不能为空")
    if (name !== release.name) await assertNameAvailable(projectId, name, releaseId)
    patch.name = name
  }
  if (input.description !== undefined) patch.description = input.description?.trim() || null
  if (input.releaseDate !== undefined) patch.releaseDate = input.releaseDate
  if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder
  if (input.status !== undefined) {
    patch.status = input.status
    // 标记为已发布但没填日期时，自动记为今天
    if (input.status === "released" && input.releaseDate === undefined && !release.releaseDate) {
      patch.releaseDate = today()
    }
  }

  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "没有需要更新的字段")
  }
  patch.updatedAt = new Date()

  try {
    const rows = await getDb()
      .update(releases)
      .set(patch)
      .where(eq(releases.id, releaseId))
      .returning()
    return toReleaseDto(rows[0]!)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "RELEASE_NAME_EXISTS", "项目内已存在同名版本")
    }
    throw error
  }
}

export async function deleteRelease(
  actor: ProjectActor,
  projectId: string,
  releaseId: string,
): Promise<void> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)
  await requireRelease(projectId, releaseId)
  // 工作项上的版本归属会因外键 SET NULL 自动置空
  await getDb().delete(releases).where(eq(releases.id, releaseId))
}
