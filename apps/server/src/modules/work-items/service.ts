import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import {
  labels,
  projectModules,
  projects,
  releases,
  sprints,
  users,
  workItemActivities,
  workItemLabels,
  workItems,
  workItemStatuses,
  workItemTypes,
  workItemTypeStatuses,
  type NewWorkItemRow,
  type WorkItemRow,
} from "../../db/schema"
import {
  requireActiveUser,
  requireProject,
  requireProjectView,
  requireProjectWrite,
  type ProjectActor,
} from "../projects/service"
import {
  assertLabels,
  assertModule,
  assertParent,
  assertRelease,
  assertSprint,
  assertStatusAllowed,
  isClosedCategory,
  listTypeStatuses,
  nextSortOrder,
  requireProjectStatus,
  requireProjectType,
  requireWorkItem,
  resolveCreateStatus,
  toNumeric,
  type TypeStatus,
} from "./rules"

const assigneeUser = alias(users, "assignee_user")
const reporterUser = alias(users, "reporter_user")

export type WorkItemPriority = "urgent" | "high" | "medium" | "low"

export interface WorkItemLabelDto {
  id: string
  name: string
  color: string
}

export interface WorkItemDto {
  id: string
  projectId: string
  key: string
  keySeq: number
  typeId: string
  typeName: string
  typeIcon: string | null
  typeColor: string
  statusId: string
  statusName: string
  statusCategory: "todo" | "in_progress" | "done" | "closed"
  statusColor: string
  sprintId: string | null
  releaseId: string | null
  moduleId: string | null
  parentId: string | null
  title: string
  description: string | null
  priority: WorkItemPriority
  assigneeId: string | null
  assigneeName: string | null
  reporterId: string | null
  reporterName: string | null
  startDate: string | null
  dueDate: string | null
  estimateHours: number | null
  sortOrder: number
  closedAt: string | null
  createdAt: string
  updatedAt: string
  labels: WorkItemLabelDto[]
}

interface WorkItemViewRow {
  item: WorkItemRow
  projectKey: string
  typeName: string
  typeIcon: string | null
  typeColor: string
  statusName: string
  statusCategory: "todo" | "in_progress" | "done" | "closed"
  statusColor: string
  assigneeUsername: string | null
  assigneeDisplayName: string | null
  reporterUsername: string | null
  reporterDisplayName: string | null
}

const itemSelect = {
  item: workItems,
  projectKey: projects.key,
  typeName: workItemTypes.name,
  typeIcon: workItemTypes.icon,
  typeColor: workItemTypes.color,
  statusName: workItemStatuses.name,
  statusCategory: workItemStatuses.category,
  statusColor: workItemStatuses.color,
  assigneeUsername: assigneeUser.username,
  assigneeDisplayName: assigneeUser.displayName,
  reporterUsername: reporterUser.username,
  reporterDisplayName: reporterUser.displayName,
}

function toWorkItemDto(row: WorkItemViewRow, labels: WorkItemLabelDto[]): WorkItemDto {
  const { item } = row
  return {
    id: item.id,
    projectId: item.projectId,
    key: `${row.projectKey}-${item.keySeq}`,
    keySeq: item.keySeq,
    typeId: item.typeId,
    typeName: row.typeName,
    typeIcon: row.typeIcon,
    typeColor: row.typeColor,
    statusId: item.statusId,
    statusName: row.statusName,
    statusCategory: row.statusCategory,
    statusColor: row.statusColor,
    sprintId: item.sprintId,
    releaseId: item.releaseId,
    moduleId: item.moduleId,
    parentId: item.parentId,
    title: item.title,
    description: item.description,
    priority: item.priority,
    assigneeId: item.assigneeId,
    assigneeName: row.assigneeDisplayName ?? row.assigneeUsername,
    reporterId: item.reporterId,
    reporterName: row.reporterDisplayName ?? row.reporterUsername,
    startDate: item.startDate,
    dueDate: item.dueDate,
    estimateHours: item.estimateHours === null ? null : Number(item.estimateHours),
    sortOrder: Number(item.sortOrder),
    closedAt: item.closedAt ? item.closedAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    labels,
  }
}

async function loadLabelsForItems(
  itemIds: string[],
): Promise<Map<string, WorkItemLabelDto[]>> {
  const map = new Map<string, WorkItemLabelDto[]>()
  if (itemIds.length === 0) return map
  const rows = await getDb()
    .select({
      workItemId: workItemLabels.workItemId,
      id: labels.id,
      name: labels.name,
      color: labels.color,
    })
    .from(workItemLabels)
    .innerJoin(labels, eq(workItemLabels.labelId, labels.id))
    .where(inArray(workItemLabels.workItemId, itemIds))
  for (const row of rows) {
    const list = map.get(row.workItemId) ?? []
    list.push({ id: row.id, name: row.name, color: row.color })
    map.set(row.workItemId, list)
  }
  for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name))
  return map
}

async function loadItemView(
  projectId: string,
  itemId: string,
): Promise<WorkItemViewRow | null> {
  const rows: WorkItemViewRow[] = await getDb()
    .select(itemSelect)
    .from(workItems)
    .innerJoin(projects, eq(workItems.projectId, projects.id))
    .innerJoin(workItemTypes, eq(workItems.typeId, workItemTypes.id))
    .innerJoin(workItemStatuses, eq(workItems.statusId, workItemStatuses.id))
    .leftJoin(assigneeUser, eq(workItems.assigneeId, assigneeUser.id))
    .leftJoin(reporterUser, eq(workItems.reporterId, reporterUser.id))
    .where(
      and(
        eq(workItems.id, itemId),
        eq(workItems.projectId, projectId),
        isNull(workItems.deletedAt),
      ),
    )
    .limit(1)
  return rows[0] ?? null
}

export interface WorkItemConfigDto {
  types: Array<{
    id: string
    name: string
    icon: string | null
    color: string
    sortOrder: number
    statuses: TypeStatus[]
  }>
  statuses: Array<{
    id: string
    name: string
    category: "todo" | "in_progress" | "done" | "closed"
    color: string
    sortOrder: number
  }>
}

export async function getWorkItemConfig(
  actor: ProjectActor,
  projectId: string,
): Promise<WorkItemConfigDto> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)

  const [types, statuses] = await Promise.all([
    getDb()
      .select()
      .from(workItemTypes)
      .where(and(eq(workItemTypes.projectId, projectId), eq(workItemTypes.isEnabled, true)))
      .orderBy(workItemTypes.sortOrder, workItemTypes.name),
    getDb()
      .select()
      .from(workItemStatuses)
      .where(eq(workItemStatuses.projectId, projectId))
      .orderBy(workItemStatuses.sortOrder, workItemStatuses.name),
  ])

  const links = types.length
    ? await getDb()
        .select()
        .from(workItemTypeStatuses)
        .where(inArray(workItemTypeStatuses.typeId, types.map((type) => type.id)))
    : []

  const statusById = new Map(statuses.map((status) => [status.id, status]))
  const statusesByType = new Map<string, TypeStatus[]>()
  for (const link of links) {
    const status = statusById.get(link.statusId)
    if (!status) continue
    const list = statusesByType.get(link.typeId) ?? []
    list.push({
      id: status.id,
      name: status.name,
      category: status.category,
      color: status.color,
      sortOrder: status.sortOrder,
      isDefault: link.isDefault,
    })
    statusesByType.set(link.typeId, list)
  }

  return {
    types: types.map((type) => ({
      id: type.id,
      name: type.name,
      icon: type.icon,
      color: type.color,
      sortOrder: type.sortOrder,
      statuses: (statusesByType.get(type.id) ?? []).sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
      ),
    })),
    statuses: statuses.map((status) => ({
      id: status.id,
      name: status.name,
      category: status.category,
      color: status.color,
      sortOrder: status.sortOrder,
    })),
  }
}

export interface ListWorkItemsInput {
  page: number
  pageSize: number
  keyword?: string
  seq?: number
  typeId?: string
  statusId?: string
  assigneeId?: string
  sprintId?: string
  releaseId?: string
  moduleId?: string
  parentId?: string
  priority?: WorkItemPriority
  sort?: "updated" | "created" | "manual"
}

export interface ListWorkItemsResult {
  data: WorkItemDto[]
  total: number
  page: number
  pageSize: number
}

export async function listWorkItems(
  actor: ProjectActor,
  projectId: string,
  input: ListWorkItemsInput,
): Promise<ListWorkItemsResult> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)

  const filters = [eq(workItems.projectId, projectId), isNull(workItems.deletedAt)]
  if (input.keyword) {
    const pattern = `%${input.keyword}%`
    filters.push(sql`${workItems.title} ilike ${pattern}`)
  }
  if (input.seq !== undefined) filters.push(eq(workItems.keySeq, input.seq))
  if (input.typeId) filters.push(eq(workItems.typeId, input.typeId))
  if (input.statusId) filters.push(eq(workItems.statusId, input.statusId))
  if (input.assigneeId) filters.push(eq(workItems.assigneeId, input.assigneeId))
  if (input.sprintId) filters.push(eq(workItems.sprintId, input.sprintId))
  if (input.releaseId) filters.push(eq(workItems.releaseId, input.releaseId))
  if (input.moduleId) filters.push(eq(workItems.moduleId, input.moduleId))
  if (input.parentId) filters.push(eq(workItems.parentId, input.parentId))
  if (input.priority) filters.push(eq(workItems.priority, input.priority))

  const where = and(...filters)
  const orderBy =
    input.sort === "manual"
      ? [workItems.sortOrder, desc(workItems.createdAt)]
      : input.sort === "created"
        ? [desc(workItems.createdAt)]
        : [desc(workItems.updatedAt)]

  const [rows, totals] = await Promise.all([
    getDb()
      .select(itemSelect)
      .from(workItems)
      .innerJoin(projects, eq(workItems.projectId, projects.id))
      .innerJoin(workItemTypes, eq(workItems.typeId, workItemTypes.id))
      .innerJoin(workItemStatuses, eq(workItems.statusId, workItemStatuses.id))
      .leftJoin(assigneeUser, eq(workItems.assigneeId, assigneeUser.id))
      .leftJoin(reporterUser, eq(workItems.reporterId, reporterUser.id))
      .where(where)
      .orderBy(...orderBy)
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    getDb().select({ value: count() }).from(workItems).where(where),
  ])

  const labelMap = await loadLabelsForItems(rows.map((row) => row.item.id))
  return {
    data: rows.map((row) => toWorkItemDto(row, labelMap.get(row.item.id) ?? [])),
    total: totals[0]?.value ?? 0,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function getWorkItem(
  actor: ProjectActor,
  projectId: string,
  itemId: string,
): Promise<WorkItemDto> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)
  const row = await loadItemView(projectId, itemId)
  if (!row) throw new HttpError(404, "WORK_ITEM_NOT_FOUND", "工作项不存在")
  const labelMap = await loadLabelsForItems([itemId])
  return toWorkItemDto(row, labelMap.get(itemId) ?? [])
}

function assertDateRange(start: string | null, due: string | null): void {
  if (start && due && start > due) {
    throw new HttpError(422, "INVALID_DATE_RANGE", "开始日期不能晚于截止日期")
  }
}

export interface CreateWorkItemInput {
  typeId: string
  title: string
  description?: string
  statusId?: string
  priority?: WorkItemPriority
  assigneeId?: string
  startDate?: string
  dueDate?: string
  estimateHours?: number
  sprintId?: string
  releaseId?: string
  moduleId?: string
  parentId?: string
  labelIds?: string[]
  sortOrder?: number
}

export async function createWorkItem(
  actor: ProjectActor,
  projectId: string,
  input: CreateWorkItemInput,
): Promise<WorkItemDto> {
  const project = await requireProject(projectId)
  await requireProjectWrite(actor, project)

  const title = input.title.trim()
  if (!title) throw new HttpError(422, "INVALID_WORK_ITEM_TITLE", "标题不能为空")
  assertDateRange(input.startDate ?? null, input.dueDate ?? null)

  const type = await requireProjectType(projectId, input.typeId)
  const status = await resolveCreateStatus(type.id, input.statusId)
  if (input.assigneeId) await requireActiveUser(input.assigneeId)
  if (input.sprintId) await assertSprint(projectId, input.sprintId)
  if (input.releaseId) await assertRelease(projectId, input.releaseId)
  if (input.moduleId) await assertModule(projectId, input.moduleId)
  if (input.parentId) await assertParent(projectId, input.parentId)
  const labelIds = input.labelIds ? await assertLabels(projectId, input.labelIds) : []
  const sortOrder =
    input.sortOrder !== undefined
      ? String(input.sortOrder)
      : await nextSortOrder(projectId, status.id)

  const created = await getDb().transaction(async (tx) => {
    const seqRows = await tx
      .update(projects)
      .set({ nextWorkItemSeq: sql`${projects.nextWorkItemSeq} + 1` })
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .returning({ seq: projects.nextWorkItemSeq })
    const seq = seqRows[0]?.seq
    if (!seq) throw new HttpError(404, "PROJECT_NOT_FOUND", "项目不存在")

    const rows = await tx
      .insert(workItems)
      .values({
        projectId,
        keySeq: seq,
        typeId: type.id,
        statusId: status.id,
        sprintId: input.sprintId ?? null,
        releaseId: input.releaseId ?? null,
        moduleId: input.moduleId ?? null,
        parentId: input.parentId ?? null,
        title,
        description: input.description?.trim() || null,
        priority: input.priority ?? "medium",
        assigneeId: input.assigneeId ?? null,
        reporterId: actor.id,
        startDate: input.startDate ?? null,
        dueDate: input.dueDate ?? null,
        estimateHours: toNumeric(input.estimateHours),
        sortOrder,
        closedAt: isClosedCategory(status.category) ? new Date() : null,
      })
      .returning()
    const item = rows[0]!

    if (labelIds.length > 0) {
      await tx
        .insert(workItemLabels)
        .values(labelIds.map((labelId) => ({ workItemId: item.id, labelId })))
    }

    await tx.insert(workItemActivities).values({
      workItemId: item.id,
      actorId: actor.id,
      action: "created",
      metadata: { key: `${project.key}-${item.keySeq}` },
    })

    return item
  })

  return getWorkItem(actor, projectId, created.id)
}

export interface UpdateWorkItemInput {
  title?: string
  description?: string | null
  typeId?: string
  statusId?: string
  priority?: WorkItemPriority
  assigneeId?: string | null
  startDate?: string | null
  dueDate?: string | null
  estimateHours?: number | null
  sprintId?: string | null
  releaseId?: string | null
  moduleId?: string | null
  parentId?: string | null
  labelIds?: string[]
  sortOrder?: number
}

type ActivityInsert = typeof workItemActivities.$inferInsert

function brief(value: string | null): string | null {
  if (value === null) return null
  return value.length > 200 ? `${value.slice(0, 200)}…` : value
}

async function typeName(id: string): Promise<string | null> {
  const rows = await getDb()
    .select({ name: workItemTypes.name })
    .from(workItemTypes)
    .where(eq(workItemTypes.id, id))
    .limit(1)
  return rows[0]?.name ?? null
}

async function sprintName(id: string): Promise<string | null> {
  const rows = await getDb()
    .select({ name: sprints.name })
    .from(sprints)
    .where(eq(sprints.id, id))
    .limit(1)
  return rows[0]?.name ?? null
}

async function releaseName(id: string): Promise<string | null> {
  const rows = await getDb()
    .select({ name: releases.name })
    .from(releases)
    .where(eq(releases.id, id))
    .limit(1)
  return rows[0]?.name ?? null
}

async function moduleName(id: string): Promise<string | null> {
  const rows = await getDb()
    .select({ name: projectModules.name })
    .from(projectModules)
    .where(eq(projectModules.id, id))
    .limit(1)
  return rows[0]?.name ?? null
}

async function workItemTitle(id: string): Promise<string | null> {
  const rows = await getDb()
    .select({ title: workItems.title })
    .from(workItems)
    .where(eq(workItems.id, id))
    .limit(1)
  return rows[0]?.title ?? null
}

async function userDisplayName(id: string): Promise<string | null> {
  const rows = await getDb()
    .select({ username: users.username, displayName: users.displayName })
    .from(users)
    .where(eq(users.id, id))
    .limit(1)
  const row = rows[0]
  return row ? (row.displayName ?? row.username) : null
}

async function labelNames(ids: string[]): Promise<string> {
  if (ids.length === 0) return "无"
  const rows = await getDb()
    .select({ name: labels.name })
    .from(labels)
    .where(inArray(labels.id, ids))
  return rows.length > 0 ? rows.map((row) => row.name).join("、") : "无"
}

export async function updateWorkItem(
  actor: ProjectActor,
  projectId: string,
  itemId: string,
  input: UpdateWorkItemInput,
): Promise<WorkItemDto> {
  const project = await requireProject(projectId)
  await requireProjectWrite(actor, project)
  const item = await requireWorkItem(projectId, itemId)

  const patch: Partial<NewWorkItemRow> = {}
  const activities: ActivityInsert[] = []

  const oldStatus = await requireProjectStatus(projectId, item.statusId)
  let finalStatus: TypeStatus = {
    id: oldStatus.id,
    name: oldStatus.name,
    category: oldStatus.category,
    color: oldStatus.color,
    sortOrder: oldStatus.sortOrder,
    isDefault: false,
  }
  let statusChanged = false

  if (input.typeId !== undefined && input.typeId !== item.typeId) {
    const type = await requireProjectType(projectId, input.typeId)
    patch.typeId = type.id
    activities.push({
      workItemId: itemId,
      actorId: actor.id,
      action: "field_changed",
      field: "typeId",
      fromValue: await typeName(item.typeId),
      toValue: type.name,
    })
  }

  if (input.statusId !== undefined) {
    if (input.statusId !== item.statusId) {
      finalStatus = await assertStatusAllowed(
        input.typeId ?? item.typeId,
        input.statusId,
      )
      patch.statusId = finalStatus.id
      statusChanged = true
    }
  } else if (patch.typeId) {
    const allowed = await listTypeStatuses(patch.typeId)
    if (!allowed.some((status) => status.id === item.statusId)) {
      finalStatus = await resolveCreateStatus(patch.typeId)
      patch.statusId = finalStatus.id
      statusChanged = true
    }
  }

  if (statusChanged) {
    activities.push({
      workItemId: itemId,
      actorId: actor.id,
      action: "status_changed",
      field: "status",
      fromValue: oldStatus.name,
      toValue: finalStatus.name,
    })
    if (isClosedCategory(finalStatus.category)) {
      if (!item.closedAt) patch.closedAt = new Date()
    } else if (item.closedAt) {
      patch.closedAt = null
    }
    patch.sortOrder =
      input.sortOrder !== undefined
        ? String(input.sortOrder)
        : await nextSortOrder(projectId, finalStatus.id)
  } else if (input.sortOrder !== undefined && String(input.sortOrder) !== item.sortOrder) {
    patch.sortOrder = String(input.sortOrder)
  }

  if (input.title !== undefined) {
    const title = input.title.trim()
    if (!title) throw new HttpError(422, "INVALID_WORK_ITEM_TITLE", "标题不能为空")
    if (title !== item.title) {
      patch.title = title
      activities.push({
        workItemId: itemId,
        actorId: actor.id,
        action: "field_changed",
        field: "title",
        fromValue: brief(item.title),
        toValue: brief(title),
      })
    }
  }

  if (input.description !== undefined) {
    const description = input.description?.trim() || null
    if (description !== item.description) {
      patch.description = description
      activities.push({
        workItemId: itemId,
        actorId: actor.id,
        action: "field_changed",
        field: "description",
        fromValue: brief(item.description),
        toValue: brief(description),
      })
    }
  }

  if (input.priority !== undefined && input.priority !== item.priority) {
    patch.priority = input.priority
    activities.push({
      workItemId: itemId,
      actorId: actor.id,
      action: "field_changed",
      field: "priority",
      fromValue: item.priority,
      toValue: input.priority,
    })
  }

  if (input.assigneeId !== undefined) {
    let assigneeId: string | null = null
    let assigneeLabel = "未分配"
    if (input.assigneeId !== null) {
      const user = await requireActiveUser(input.assigneeId)
      assigneeId = user.id
      assigneeLabel = user.displayName ?? user.username
    }
    if (assigneeId !== item.assigneeId) {
      patch.assigneeId = assigneeId
      activities.push({
        workItemId: itemId,
        actorId: actor.id,
        action: "assignee_changed",
        field: "assignee",
        fromValue: item.assigneeId
          ? ((await userDisplayName(item.assigneeId)) ?? "未知用户")
          : "未分配",
        toValue: assigneeLabel,
      })
    }
  }

  if (input.sprintId !== undefined) {
    if (input.sprintId === null) {
      if (item.sprintId) {
        patch.sprintId = null
        activities.push({
          workItemId: itemId,
          actorId: actor.id,
          action: "field_changed",
          field: "sprintId",
          fromValue: (await sprintName(item.sprintId)) ?? "未知迭代",
          toValue: "无",
        })
      }
    } else {
      await assertSprint(projectId, input.sprintId)
      if (input.sprintId !== item.sprintId) {
        patch.sprintId = input.sprintId
        activities.push({
          workItemId: itemId,
          actorId: actor.id,
          action: "field_changed",
          field: "sprintId",
          fromValue: item.sprintId ? ((await sprintName(item.sprintId)) ?? "未知迭代") : "无",
          toValue: (await sprintName(input.sprintId)) ?? "未知迭代",
        })
      }
    }
  }

  if (input.releaseId !== undefined) {
    if (input.releaseId === null) {
      if (item.releaseId) {
        patch.releaseId = null
        activities.push({
          workItemId: itemId,
          actorId: actor.id,
          action: "field_changed",
          field: "releaseId",
          fromValue: (await releaseName(item.releaseId)) ?? "未知版本",
          toValue: "无",
        })
      }
    } else {
      await assertRelease(projectId, input.releaseId)
      if (input.releaseId !== item.releaseId) {
        patch.releaseId = input.releaseId
        activities.push({
          workItemId: itemId,
          actorId: actor.id,
          action: "field_changed",
          field: "releaseId",
          fromValue: item.releaseId
            ? ((await releaseName(item.releaseId)) ?? "未知版本")
            : "无",
          toValue: (await releaseName(input.releaseId)) ?? "未知版本",
        })
      }
    }
  }

  if (input.moduleId !== undefined) {
    if (input.moduleId === null) {
      if (item.moduleId) {
        patch.moduleId = null
        activities.push({
          workItemId: itemId,
          actorId: actor.id,
          action: "field_changed",
          field: "moduleId",
          fromValue: (await moduleName(item.moduleId)) ?? "未知模块",
          toValue: "无",
        })
      }
    } else {
      await assertModule(projectId, input.moduleId)
      if (input.moduleId !== item.moduleId) {
        patch.moduleId = input.moduleId
        activities.push({
          workItemId: itemId,
          actorId: actor.id,
          action: "field_changed",
          field: "moduleId",
          fromValue: item.moduleId ? ((await moduleName(item.moduleId)) ?? "未知模块") : "无",
          toValue: (await moduleName(input.moduleId)) ?? "未知模块",
        })
      }
    }
  }

  if (input.parentId !== undefined) {
    if (input.parentId === null) {
      if (item.parentId) {
        patch.parentId = null
        activities.push({
          workItemId: itemId,
          actorId: actor.id,
          action: "field_changed",
          field: "parentId",
          fromValue: (await workItemTitle(item.parentId)) ?? "未知父项",
          toValue: "无",
        })
      }
    } else {
      const parent = await assertParent(projectId, input.parentId, itemId)
      if (input.parentId !== item.parentId) {
        patch.parentId = input.parentId
        activities.push({
          workItemId: itemId,
          actorId: actor.id,
          action: "field_changed",
          field: "parentId",
          fromValue: item.parentId
            ? ((await workItemTitle(item.parentId)) ?? "未知父项")
            : "无",
          toValue: parent.title,
        })
      }
    }
  }

  if (input.startDate !== undefined || input.dueDate !== undefined) {
    const startDate = input.startDate !== undefined ? input.startDate : item.startDate
    const dueDate = input.dueDate !== undefined ? input.dueDate : item.dueDate
    assertDateRange(startDate, dueDate)
    if (input.startDate !== undefined && input.startDate !== item.startDate) {
      patch.startDate = input.startDate
      activities.push({
        workItemId: itemId,
        actorId: actor.id,
        action: "field_changed",
        field: "startDate",
        fromValue: item.startDate,
        toValue: input.startDate,
      })
    }
    if (input.dueDate !== undefined && input.dueDate !== item.dueDate) {
      patch.dueDate = input.dueDate
      activities.push({
        workItemId: itemId,
        actorId: actor.id,
        action: "field_changed",
        field: "dueDate",
        fromValue: item.dueDate,
        toValue: input.dueDate,
      })
    }
  }

  if (input.estimateHours !== undefined) {
    const estimateHours = toNumeric(input.estimateHours)
    if (estimateHours !== item.estimateHours) {
      patch.estimateHours = estimateHours
      activities.push({
        workItemId: itemId,
        actorId: actor.id,
        action: "field_changed",
        field: "estimateHours",
        fromValue: item.estimateHours,
        toValue: estimateHours,
      })
    }
  }

  let labelIds: string[] | undefined
  if (input.labelIds !== undefined) {
    labelIds = await assertLabels(projectId, input.labelIds)
    const current = await getDb()
      .select({ labelId: workItemLabels.labelId })
      .from(workItemLabels)
      .where(eq(workItemLabels.workItemId, itemId))
    const currentIds = current.map((row) => row.labelId)
    const changed =
      currentIds.length !== labelIds.length ||
      labelIds.some((id) => !currentIds.includes(id))
    if (changed) {
      activities.push({
        workItemId: itemId,
        actorId: actor.id,
        action: "labels_changed",
        field: "labels",
        fromValue: await labelNames(currentIds),
        toValue: await labelNames(labelIds),
      })
    }
  }

  if (Object.keys(patch).length === 0 && labelIds === undefined) {
    throw new HttpError(400, "EMPTY_UPDATE", "没有需要更新的字段")
  }
  patch.updatedAt = new Date()

  await getDb().transaction(async (tx) => {
    await tx.update(workItems).set(patch).where(eq(workItems.id, itemId))
    if (labelIds !== undefined) {
      await tx.delete(workItemLabels).where(eq(workItemLabels.workItemId, itemId))
      if (labelIds.length > 0) {
        await tx
          .insert(workItemLabels)
          .values(labelIds.map((labelId) => ({ workItemId: itemId, labelId })))
      }
    }
    if (activities.length > 0) {
      await tx.insert(workItemActivities).values(activities)
    }
  })

  return getWorkItem(actor, projectId, itemId)
}

export async function deleteWorkItem(
  actor: ProjectActor,
  projectId: string,
  itemId: string,
): Promise<void> {
  const project = await requireProject(projectId)
  await requireProjectWrite(actor, project)
  await requireWorkItem(projectId, itemId)

  const children = await getDb()
    .select({ value: count() })
    .from(workItems)
    .where(and(eq(workItems.parentId, itemId), isNull(workItems.deletedAt)))
  if ((children[0]?.value ?? 0) > 0) {
    throw new HttpError(409, "WORK_ITEM_HAS_CHILDREN", "该事项下还有子项，请先处理子项")
  }

  await getDb().transaction(async (tx) => {
    await tx
      .update(workItems)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(workItems.id, itemId))
    await tx.insert(workItemActivities).values({
      workItemId: itemId,
      actorId: actor.id,
      action: "deleted",
    })
  })
}

export interface ActivityDto {
  id: string
  action: string
  field: string | null
  fromValue: string | null
  toValue: string | null
  metadata: unknown
  actorId: string | null
  actorName: string | null
  createdAt: string
}

export async function listActivities(
  actor: ProjectActor,
  projectId: string,
  itemId: string,
  page: number,
  pageSize: number,
): Promise<{ data: ActivityDto[]; total: number; page: number; pageSize: number }> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)
  await requireWorkItem(projectId, itemId)

  const [rows, totals] = await Promise.all([
    getDb()
      .select({
        activity: workItemActivities,
        actorUsername: users.username,
        actorDisplayName: users.displayName,
      })
      .from(workItemActivities)
      .leftJoin(users, eq(workItemActivities.actorId, users.id))
      .where(eq(workItemActivities.workItemId, itemId))
      .orderBy(desc(workItemActivities.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    getDb()
      .select({ value: count() })
      .from(workItemActivities)
      .where(eq(workItemActivities.workItemId, itemId)),
  ])

  return {
    data: rows.map((row) => ({
      id: row.activity.id,
      action: row.activity.action,
      field: row.activity.field,
      fromValue: row.activity.fromValue,
      toValue: row.activity.toValue,
      metadata: row.activity.metadata,
      actorId: row.activity.actorId,
      actorName: row.actorDisplayName ?? row.actorUsername ?? null,
      createdAt: row.activity.createdAt.toISOString(),
    })),
    total: totals[0]?.value ?? 0,
    page,
    pageSize,
  }
}
