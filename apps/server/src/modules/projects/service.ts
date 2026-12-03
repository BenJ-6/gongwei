import { type SQL, and, count, desc, eq, exists, ilike, isNull, or } from "drizzle-orm"
import { getDbErrorCode } from "../../common/db-error"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import {
  PROJECT_MEMBER_ROLES,
  PROJECT_STATUSES,
  PROJECT_VISIBILITIES,
  projectMembers,
  projects,
  users,
  workItemStatuses,
  workItemTypes,
  workItemTypeStatuses,
  type NewProjectRow,
  type ProjectMemberRow,
  type ProjectRow,
  type UserRow,
} from "../../db/schema"
import { DEFAULT_STATUSES, DEFAULT_STATUS_NAME, DEFAULT_TYPES, REVIEW_STATUS_NAME } from "./defaults"

export type ProjectStatus = (typeof PROJECT_STATUSES)[number]
export type ProjectVisibility = (typeof PROJECT_VISIBILITIES)[number]
export type ProjectMemberRole = (typeof PROJECT_MEMBER_ROLES)[number]
/** 当前登录用户。 */
export type ProjectActor = UserRow

export interface UserLite {
  id: string
  username: string
  displayName: string | null
  email: string
  status: "active" | "disabled"
}

export interface ProjectOwnerDto {
  id: string
  username: string
  displayName: string | null
}

export interface ProjectDto {
  id: string
  key: string
  name: string
  description: string | null
  status: ProjectStatus
  visibility: ProjectVisibility
  ownerId: string
  owner: ProjectOwnerDto | null
  startDate: string | null
  endDate: string | null
  memberRole: ProjectMemberRole | null
  createdAt: string
  updatedAt: string
}

export function toProjectDto(
  project: ProjectRow,
  owner: ProjectOwnerDto | null,
  memberRole: ProjectMemberRole | null,
): ProjectDto {
  return {
    id: project.id,
    key: project.key,
    name: project.name,
    description: project.description,
    status: project.status,
    visibility: project.visibility,
    ownerId: project.ownerId,
    owner,
    startDate: project.startDate,
    endDate: project.endDate,
    memberRole,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return getDbErrorCode(error) === "23505"
}

export function isForeignKeyViolation(error: unknown): boolean {
  return getDbErrorCode(error) === "23503"
}

function assertDateRange(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): void {
  if (startDate && endDate && startDate > endDate) {
    throw new HttpError(422, "INVALID_DATE_RANGE", "开始日期不能晚于结束日期")
  }
}

export async function getMembership(
  projectId: string,
  userId: string,
): Promise<ProjectMemberRow | null> {
  const rows = await getDb()
    .select()
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .limit(1)
  return rows[0] ?? null
}

/** 取未删除的项目，不存在时 404。 */
export async function requireProject(projectId: string): Promise<ProjectRow> {
  const rows = await getDb()
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
    .limit(1)
  if (!rows[0]) throw new HttpError(404, "PROJECT_NOT_FOUND", "项目不存在")
  return rows[0]
}

/** 可见性：全局管理员、项目成员、或公开项目。返回当前用户的成员记录（非成员为 null）。 */
export async function requireProjectView(
  actor: UserRow,
  project: ProjectRow,
): Promise<ProjectMemberRow | null> {
  const member = await getMembership(project.id, actor.id)
  if (actor.role === "admin" || member || project.visibility === "public") return member
  throw new HttpError(403, "FORBIDDEN", "无权访问该项目")
}

/** 管理权限：全局管理员、项目负责人或项目管理员。 */
export async function requireProjectManage(
  actor: UserRow,
  project: ProjectRow,
): Promise<ProjectMemberRow | null> {
  if (actor.role === "admin") return getMembership(project.id, actor.id)
  const member = await getMembership(project.id, actor.id)
  if (member && (member.role === "owner" || member.role === "admin")) return member
  throw new HttpError(403, "FORBIDDEN", "需要项目负责人或项目管理员权限")
}

/** 写权限：全局管理员或非 viewer 的项目成员（可创建/修改/删除工作项）。 */
export async function requireProjectWrite(
  actor: UserRow,
  project: ProjectRow,
): Promise<ProjectMemberRow | null> {
  if (actor.role === "admin") return getMembership(project.id, actor.id)
  const member = await getMembership(project.id, actor.id)
  if (member && member.role !== "viewer") return member
  throw new HttpError(403, "FORBIDDEN", "需要项目成员权限")
}

/** 负责人权限：全局管理员或项目负责人。 */
export async function requireProjectOwner(actor: UserRow, project: ProjectRow): Promise<void> {
  if (actor.role === "admin" || project.ownerId === actor.id) return
  throw new HttpError(403, "FORBIDDEN", "只有项目负责人可以执行此操作")
}

export async function requireActiveUser(userId: string): Promise<UserLite> {
  const rows = await getDb()
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      email: users.email,
      status: users.status,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  const user = rows[0]
  if (!user) throw new HttpError(404, "USER_NOT_FOUND", "用户不存在")
  if (user.status === "disabled") throw new HttpError(422, "USER_DISABLED", "该用户已被停用")
  return user
}

async function loadOwner(ownerId: string): Promise<ProjectOwnerDto | null> {
  const rows = await getDb()
    .select({ id: users.id, username: users.username, displayName: users.displayName })
    .from(users)
    .where(eq(users.id, ownerId))
    .limit(1)
  return rows[0] ?? null
}

export interface ListProjectsInput {
  page: number
  pageSize: number
  keyword?: string
  status?: ProjectStatus
}

export interface ListProjectsResult {
  data: ProjectDto[]
  total: number
  page: number
  pageSize: number
}

export async function listProjects(
  actor: UserRow,
  input: ListProjectsInput,
): Promise<ListProjectsResult> {
  const db = getDb()
  const filters: SQL[] = [isNull(projects.deletedAt)]

  if (actor.role !== "admin") {
    const memberOfProject = exists(
      db
        .select({ id: projectMembers.id })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.projectId, projects.id),
            eq(projectMembers.userId, actor.id),
          ),
        ),
    )
    filters.push(or(eq(projects.visibility, "public"), memberOfProject)!)
  }
  if (input.keyword) {
    const pattern = `%${input.keyword}%`
    filters.push(or(ilike(projects.name, pattern), ilike(projects.key, pattern))!)
  }
  if (input.status) filters.push(eq(projects.status, input.status))

  const where = and(...filters)
  const [rows, totals] = await Promise.all([
    db
      .select({
        project: projects,
        ownerUsername: users.username,
        ownerDisplayName: users.displayName,
        memberRole: projectMembers.role,
      })
      .from(projects)
      .leftJoin(users, eq(projects.ownerId, users.id))
      .leftJoin(
        projectMembers,
        and(
          eq(projectMembers.projectId, projects.id),
          eq(projectMembers.userId, actor.id),
        ),
      )
      .where(where)
      .orderBy(desc(projects.updatedAt), desc(projects.createdAt))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    db.select({ value: count() }).from(projects).where(where),
  ])

  return {
    data: rows.map((row) =>
      toProjectDto(
        row.project,
        row.ownerUsername
          ? {
              id: row.project.ownerId,
              username: row.ownerUsername,
              displayName: row.ownerDisplayName,
            }
          : null,
        row.memberRole ?? null,
      ),
    ),
    total: totals[0]?.value ?? 0,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function getProject(actor: UserRow, projectId: string): Promise<ProjectDto> {
  const project = await requireProject(projectId)
  const member = await requireProjectView(actor, project)
  return toProjectDto(project, await loadOwner(project.ownerId), member?.role ?? null)
}

export interface CreateProjectInput {
  key: string
  name: string
  description?: string
  visibility?: ProjectVisibility
  startDate?: string
  endDate?: string
}

export async function createProject(
  actor: UserRow,
  input: CreateProjectInput,
): Promise<ProjectDto> {
  const key = input.key.trim().toUpperCase()
  if (!/^[A-Z][A-Z0-9]{0,15}$/.test(key)) {
    throw new HttpError(
      422,
      "INVALID_PROJECT_KEY",
      "项目标识必须以字母开头，只能包含大写字母和数字，最长 16 位",
    )
  }
  const name = input.name.trim()
  if (!name) throw new HttpError(422, "INVALID_PROJECT_NAME", "项目名称不能为空")
  assertDateRange(input.startDate, input.endDate)

  try {
    return await getDb().transaction(async (tx) => {
      const duplicated = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.key, key))
        .limit(1)
      if (duplicated.length > 0) {
        throw new HttpError(409, "PROJECT_KEY_EXISTS", `项目标识 ${key} 已被使用`)
      }

      const inserted = await tx
        .insert(projects)
        .values({
          key,
          name,
          description: input.description?.trim() || null,
          visibility: input.visibility ?? "private",
          ownerId: actor.id,
          startDate: input.startDate ?? null,
          endDate: input.endDate ?? null,
        })
        .returning()
      const project = inserted[0]!

      await tx.insert(projectMembers).values({
        projectId: project.id,
        userId: actor.id,
        role: "owner",
      })

      const statuses = await tx
        .insert(workItemStatuses)
        .values(
          DEFAULT_STATUSES.map((status) => ({
            projectId: project.id,
            name: status.name,
            category: status.category,
            color: status.color,
            sortOrder: status.sortOrder,
          })),
        )
        .returning({ id: workItemStatuses.id, name: workItemStatuses.name })

      const types = await tx
        .insert(workItemTypes)
        .values(
          DEFAULT_TYPES.map((type) => ({
            projectId: project.id,
            name: type.name,
            icon: type.icon,
            color: type.color,
            sortOrder: type.sortOrder,
          })),
        )
        .returning({ id: workItemTypes.id, name: workItemTypes.name })

      await tx.insert(workItemTypeStatuses).values(
        types.flatMap((type) =>
          statuses.filter((status) => status.name !== REVIEW_STATUS_NAME ||
            DEFAULT_TYPES.some((entry) => entry.name === type.name && entry.acceptsReview)).map((status) => ({
            typeId: type.id,
            statusId: status.id,
            isDefault: status.name === DEFAULT_STATUS_NAME,
          })),
        ),
      )

      return toProjectDto(
        project,
        { id: actor.id, username: actor.username, displayName: actor.displayName },
        "owner",
      )
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "PROJECT_KEY_EXISTS", `项目标识 ${key} 已被使用`)
    }
    throw error
  }
}

export interface UpdateProjectInput {
  name?: string
  description?: string | null
  visibility?: ProjectVisibility
  status?: ProjectStatus
  startDate?: string | null
  endDate?: string | null
}

export async function updateProject(
  actor: UserRow,
  projectId: string,
  input: UpdateProjectInput,
): Promise<ProjectDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)

  const patch: Partial<NewProjectRow> = {}
  if (input.name !== undefined) {
    const name = input.name.trim()
    if (!name) throw new HttpError(422, "INVALID_PROJECT_NAME", "项目名称不能为空")
    patch.name = name
  }
  if (input.description !== undefined) patch.description = input.description?.trim() || null
  if (input.visibility !== undefined) patch.visibility = input.visibility
  if (input.status !== undefined) patch.status = input.status
  if (input.startDate !== undefined) patch.startDate = input.startDate
  if (input.endDate !== undefined) patch.endDate = input.endDate

  assertDateRange(
    input.startDate !== undefined ? input.startDate : project.startDate,
    input.endDate !== undefined ? input.endDate : project.endDate,
  )

  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "没有需要更新的字段")
  }
  patch.updatedAt = new Date()

  const rows = await getDb()
    .update(projects)
    .set(patch)
    .where(eq(projects.id, projectId))
    .returning()
  const updated = rows[0]!
  const member = await getMembership(projectId, actor.id)
  return toProjectDto(updated, await loadOwner(updated.ownerId), member?.role ?? null)
}

export async function deleteProject(actor: UserRow, projectId: string): Promise<void> {
  const project = await requireProject(projectId)
  await requireProjectOwner(actor, project)
  await getDb()
    .update(projects)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(projects.id, projectId))
}

/** 转让负责人：原负责人降为项目管理员，目标用户升为负责人（不存在则补成员记录）。 */
export async function transferProjectOwner(
  actor: UserRow,
  projectId: string,
  userId: string,
): Promise<ProjectDto> {
  const project = await requireProject(projectId)
  await requireProjectOwner(actor, project)
  if (userId === project.ownerId) {
    throw new HttpError(400, "SAME_OWNER", "该用户已经是项目负责人")
  }
  const target = await requireActiveUser(userId)

  await getDb().transaction(async (tx) => {
    await tx
      .update(projects)
      .set({ ownerId: target.id, updatedAt: new Date() })
      .where(eq(projects.id, projectId))
    await tx
      .update(projectMembers)
      .set({ role: "admin" })
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, project.ownerId),
        ),
      )
    const existing = await tx
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          eq(projectMembers.userId, target.id),
        ),
      )
      .limit(1)
    if (existing[0]) {
      await tx
        .update(projectMembers)
        .set({ role: "owner" })
        .where(eq(projectMembers.id, existing[0].id))
    } else {
      await tx
        .insert(projectMembers)
        .values({ projectId, userId: target.id, role: "owner" })
    }
  })

  const updated = await requireProject(projectId)
  const member = await getMembership(projectId, actor.id)
  return toProjectDto(
    updated,
    { id: target.id, username: target.username, displayName: target.displayName },
    member?.role ?? null,
  )
}
