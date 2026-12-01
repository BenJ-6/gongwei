import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import {
  labels,
  projectModules,
  releases,
  sprints,
  workItems,
  workItemStatuses,
  workItemTypes,
  workItemTypeStatuses,
  type WorkItemRow,
  type WorkItemStatusRow,
  type WorkItemTypeRow,
} from "../../db/schema"

/** 父项最多嵌套的层数，防止恶意构造超深树。 */
export const MAX_PARENT_DEPTH = 5

export interface TypeStatus {
  id: string
  name: string
  category: "todo" | "in_progress" | "done" | "closed"
  color: string
  sortOrder: number
  isDefault: boolean
}

export async function requireWorkItem(
  projectId: string,
  itemId: string,
): Promise<WorkItemRow> {
  const rows = await getDb()
    .select()
    .from(workItems)
    .where(
      and(
        eq(workItems.id, itemId),
        eq(workItems.projectId, projectId),
        isNull(workItems.deletedAt),
      ),
    )
    .limit(1)
  if (!rows[0]) throw new HttpError(404, "WORK_ITEM_NOT_FOUND", "工作项不存在")
  return rows[0]
}

export async function requireProjectType(
  projectId: string,
  typeId: string,
): Promise<WorkItemTypeRow> {
  const rows = await getDb()
    .select()
    .from(workItemTypes)
    .where(and(eq(workItemTypes.id, typeId), eq(workItemTypes.projectId, projectId)))
    .limit(1)
  if (!rows[0]) {
    throw new HttpError(422, "INVALID_WORK_ITEM_TYPE", "工作项类型不存在或不属于该项目")
  }
  return rows[0]
}

export async function requireProjectStatus(
  projectId: string,
  statusId: string,
): Promise<WorkItemStatusRow> {
  const rows = await getDb()
    .select()
    .from(workItemStatuses)
    .where(and(eq(workItemStatuses.id, statusId), eq(workItemStatuses.projectId, projectId)))
    .limit(1)
  if (!rows[0]) {
    throw new HttpError(422, "INVALID_WORK_ITEM_STATUS", "状态不存在或不属于该项目")
  }
  return rows[0]
}

/** 某个类型允许的状态，按状态排序返回。 */
export async function listTypeStatuses(typeId: string): Promise<TypeStatus[]> {
  return getDb()
    .select({
      id: workItemStatuses.id,
      name: workItemStatuses.name,
      category: workItemStatuses.category,
      color: workItemStatuses.color,
      sortOrder: workItemStatuses.sortOrder,
      isDefault: workItemTypeStatuses.isDefault,
    })
    .from(workItemTypeStatuses)
    .innerJoin(workItemStatuses, eq(workItemTypeStatuses.statusId, workItemStatuses.id))
    .where(eq(workItemTypeStatuses.typeId, typeId))
    .orderBy(workItemStatuses.sortOrder, workItemStatuses.name)
}

/** 创建时的状态：未指定则用类型的默认状态，没有默认就用第一个可用状态。 */
export async function resolveCreateStatus(
  typeId: string,
  statusId?: string,
): Promise<TypeStatus> {
  const allowed = await listTypeStatuses(typeId)
  if (allowed.length === 0) {
    throw new HttpError(422, "NO_STATUS_CONFIGURED", "该工作项类型还没有配置可用状态")
  }
  if (statusId) {
    const status = allowed.find((item) => item.id === statusId)
    if (!status) {
      throw new HttpError(422, "STATUS_NOT_ALLOWED", "该状态不适用于当前工作项类型")
    }
    return status
  }
  return allowed.find((item) => item.isDefault) ?? allowed[0]!
}

export async function assertStatusAllowed(
  typeId: string,
  statusId: string,
): Promise<TypeStatus> {
  const allowed = await listTypeStatuses(typeId)
  const status = allowed.find((item) => item.id === statusId)
  if (!status) {
    throw new HttpError(422, "STATUS_NOT_ALLOWED", "该状态不适用于当前工作项类型")
  }
  return status
}

export async function assertSprint(projectId: string, sprintId: string): Promise<void> {
  const rows = await getDb()
    .select({ id: sprints.id })
    .from(sprints)
    .where(and(eq(sprints.id, sprintId), eq(sprints.projectId, projectId)))
    .limit(1)
  if (!rows[0]) throw new HttpError(422, "INVALID_SPRINT", "迭代不存在或不属于该项目")
}

export async function assertRelease(projectId: string, releaseId: string): Promise<void> {
  const rows = await getDb()
    .select({ id: releases.id })
    .from(releases)
    .where(and(eq(releases.id, releaseId), eq(releases.projectId, projectId)))
    .limit(1)
  if (!rows[0]) throw new HttpError(422, "INVALID_RELEASE", "版本不存在或不属于该项目")
}

export async function assertModule(projectId: string, moduleId: string): Promise<void> {
  const rows = await getDb()
    .select({ id: projectModules.id })
    .from(projectModules)
    .where(and(eq(projectModules.id, moduleId), eq(projectModules.projectId, projectId)))
    .limit(1)
  if (!rows[0]) throw new HttpError(422, "INVALID_MODULE", "模块不存在或不属于该项目")
}

/** 父项必须同项目、未删除，且不能形成环。 */
export async function assertParent(
  projectId: string,
  parentId: string,
  selfId?: string,
): Promise<WorkItemRow> {
  const parent = await requireWorkItem(projectId, parentId)
  if (selfId && parentId === selfId) {
    throw new HttpError(422, "WORK_ITEM_CYCLE", "不能把工作项挂到自己下面")
  }
  if (selfId) {
    let current: string | null = parent.parentId
    let guard = 0
    while (current) {
      if (current === selfId) {
        throw new HttpError(422, "WORK_ITEM_CYCLE", "不能把工作项挂到自己的子项下")
      }
      if (++guard > MAX_PARENT_DEPTH + 2) {
        throw new HttpError(422, "WORK_ITEM_CYCLE", "工作项层级数据异常")
      }
      const rows: Array<{ parentId: string | null }> = await getDb()
        .select({ parentId: workItems.parentId })
        .from(workItems)
        .where(eq(workItems.id, current))
        .limit(1)
      current = rows[0]?.parentId ?? null
    }
  }
  return parent
}

/** 标签必须全部属于当前项目，返回去重后的 ID。 */
export async function assertLabels(projectId: string, labelIds: string[]): Promise<string[]> {
  const unique = [...new Set(labelIds)]
  if (unique.length === 0) return unique
  const rows = await getDb()
    .select({ id: labels.id })
    .from(labels)
    .where(and(eq(labels.projectId, projectId), inArray(labels.id, unique)))
  if (rows.length !== unique.length) {
    throw new HttpError(422, "INVALID_LABEL", "标签不存在或不属于该项目")
  }
  return unique
}

/** 看板追加排序：取该状态下列表末尾 + 1024，留出中间插入空间。 */
export async function nextSortOrder(projectId: string, statusId: string): Promise<string> {
  const rows = await getDb()
    .select({ max: sql<string | null>`max(${workItems.sortOrder})` })
    .from(workItems)
    .where(
      and(
        eq(workItems.projectId, projectId),
        eq(workItems.statusId, statusId),
        isNull(workItems.deletedAt),
      ),
    )
  const max = rows[0]?.max
  if (max === null || max === undefined) return "1024"
  return String(Number(max) + 1024)
}

export function toNumeric(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null
  return value.toFixed(2)
}

export function isClosedCategory(category: string): boolean {
  return category === "done" || category === "closed"
}
