import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import {
  SPRINT_STATUSES,
  sprints,
  workItems,
  workItemStatuses,
  type SprintRow,
} from "../../db/schema"
import {
  requireProject,
  requireProjectManage,
  requireProjectView,
  type ProjectActor,
} from "../projects/service"

export type SprintStatus = (typeof SPRINT_STATUSES)[number]

export interface SprintDto {
  id: string
  projectId: string
  name: string
  goal: string | null
  status: SprintStatus
  startDate: string | null
  endDate: string | null
  itemCount: number
  doneCount: number
  createdAt: string
  updatedAt: string
}

type SprintStats = { itemCount: number; doneCount: number }

async function loadStats(sprintIds: string[]): Promise<Map<string, SprintStats>> {
  const map = new Map<string, SprintStats>()
  if (sprintIds.length === 0) return map
  const rows = await getDb()
    .select({
      sprintId: workItems.sprintId,
      total: sql<number>`count(*)::int`,
      done: sql<number>`count(*) filter (where ${workItemStatuses.category} in ('done', 'closed'))::int`,
    })
    .from(workItems)
    .innerJoin(workItemStatuses, eq(workItems.statusId, workItemStatuses.id))
    .where(and(inArray(workItems.sprintId, sprintIds), isNull(workItems.deletedAt)))
    .groupBy(workItems.sprintId)
  for (const row of rows) {
    if (row.sprintId) map.set(row.sprintId, { itemCount: row.total, doneCount: row.done })
  }
  return map
}

function toSprintDto(row: SprintRow, stats: SprintStats | undefined): SprintDto {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    goal: row.goal,
    status: row.status,
    startDate: row.startDate,
    endDate: row.endDate,
    itemCount: stats?.itemCount ?? 0,
    doneCount: stats?.doneCount ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function requireSprint(projectId: string, sprintId: string): Promise<SprintRow> {
  const rows = await getDb()
    .select()
    .from(sprints)
    .where(and(eq(sprints.id, sprintId), eq(sprints.projectId, projectId)))
    .limit(1)
  if (!rows[0]) throw new HttpError(404, "SPRINT_NOT_FOUND", "迭代不存在")
  return rows[0]
}

async function assertNameAvailable(
  projectId: string,
  name: string,
  excludeId?: string,
): Promise<void> {
  const conditions = [eq(sprints.projectId, projectId), eq(sprints.name, name)]
  if (excludeId) conditions.push(ne(sprints.id, excludeId))
  const rows = await getDb()
    .select({ id: sprints.id })
    .from(sprints)
    .where(and(...conditions))
    .limit(1)
  if (rows[0]) throw new HttpError(409, "SPRINT_NAME_EXISTS", "项目内已存在同名迭代")
}

async function assertSingleActive(projectId: string, excludeId?: string): Promise<void> {
  const conditions = [eq(sprints.projectId, projectId), eq(sprints.status, "active")]
  if (excludeId) conditions.push(ne(sprints.id, excludeId))
  const rows = await getDb()
    .select({ id: sprints.id })
    .from(sprints)
    .where(and(...conditions))
    .limit(1)
  if (rows[0]) throw new HttpError(409, "SPRINT_ALREADY_ACTIVE", "已有进行中的迭代")
}

function assertDateRange(start: string | null, end: string | null): void {
  if (start && end && start > end) {
    throw new HttpError(422, "INVALID_DATE_RANGE", "开始日期不能晚于结束日期")
  }
}

export async function listSprints(
  actor: ProjectActor,
  projectId: string,
  status?: SprintStatus,
): Promise<SprintDto[]> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)

  const conditions = [eq(sprints.projectId, projectId)]
  if (status) conditions.push(eq(sprints.status, status))

  const rows = await getDb()
    .select()
    .from(sprints)
    .where(and(...conditions))
    .orderBy(asc(sprints.startDate), desc(sprints.createdAt))
  const stats = await loadStats(rows.map((row) => row.id))
  return rows.map((row) => toSprintDto(row, stats.get(row.id)))
}

export async function getSprint(
  actor: ProjectActor,
  projectId: string,
  sprintId: string,
): Promise<SprintDto> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)
  const sprint = await requireSprint(projectId, sprintId)
  const stats = await loadStats([sprint.id])
  return toSprintDto(sprint, stats.get(sprint.id))
}

export interface CreateSprintInput {
  name: string
  goal?: string
  startDate?: string
  endDate?: string
}

export async function createSprint(
  actor: ProjectActor,
  projectId: string,
  input: CreateSprintInput,
): Promise<SprintDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)

  const name = input.name.trim()
  if (!name) throw new HttpError(422, "INVALID_SPRINT_NAME", "迭代名称不能为空")
  assertDateRange(input.startDate ?? null, input.endDate ?? null)
  await assertNameAvailable(projectId, name)

  const rows = await getDb()
    .insert(sprints)
    .values({
      projectId,
      name,
      goal: input.goal?.trim() || null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
    })
    .returning()
  return toSprintDto(rows[0]!, undefined)
}

export interface UpdateSprintInput {
  name?: string
  goal?: string | null
  status?: SprintStatus
  startDate?: string | null
  endDate?: string | null
}

export async function updateSprint(
  actor: ProjectActor,
  projectId: string,
  sprintId: string,
  input: UpdateSprintInput,
): Promise<SprintDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)
  const sprint = await requireSprint(projectId, sprintId)

  const patch: Partial<typeof sprints.$inferInsert> = {}
  if (input.name !== undefined) {
    const name = input.name.trim()
    if (!name) throw new HttpError(422, "INVALID_SPRINT_NAME", "迭代名称不能为空")
    if (name !== sprint.name) await assertNameAvailable(projectId, name, sprintId)
    patch.name = name
  }
  if (input.goal !== undefined) patch.goal = input.goal?.trim() || null
  if (input.status !== undefined) {
    if (input.status === "active" && sprint.status !== "active") {
      await assertSingleActive(projectId, sprintId)
    }
    patch.status = input.status
  }
  if (input.startDate !== undefined) patch.startDate = input.startDate
  if (input.endDate !== undefined) patch.endDate = input.endDate

  assertDateRange(
    input.startDate !== undefined ? input.startDate : sprint.startDate,
    input.endDate !== undefined ? input.endDate : sprint.endDate,
  )

  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "没有需要更新的字段")
  }
  patch.updatedAt = new Date()

  const rows = await getDb()
    .update(sprints)
    .set(patch)
    .where(eq(sprints.id, sprintId))
    .returning()
  const updated = rows[0]!
  const stats = await loadStats([updated.id])
  return toSprintDto(updated, stats.get(updated.id))
}

export async function deleteSprint(
  actor: ProjectActor,
  projectId: string,
  sprintId: string,
): Promise<void> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)
  await requireSprint(projectId, sprintId)
  // 迭代里的工作项会因外键 SET NULL 回到待规划，不会被删除
  await getDb().delete(sprints).where(eq(sprints.id, sprintId))
}
