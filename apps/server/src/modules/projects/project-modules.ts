import { and, eq, inArray } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import {
  projectModules,
  type NewProjectModuleRow,
  type ProjectModuleRow,
} from "../../db/schema"
import {
  isForeignKeyViolation,
  isUniqueViolation,
  requireActiveUser,
  requireProject,
  requireProjectManage,
  requireProjectView,
  type ProjectActor,
} from "./service"

/** 模块最多 3 级：根模块深度 0，子模块 1，孙模块 2。 */
export const MAX_MODULE_LEVELS = 3

export interface ModuleDto {
  id: string
  projectId: string
  parentId: string | null
  name: string
  description: string | null
  ownerId: string | null
  sortOrder: number
  isArchived: boolean
  createdAt: string
  updatedAt: string
}

function toModuleDto(row: ProjectModuleRow): ModuleDto {
  return {
    id: row.id,
    projectId: row.projectId,
    parentId: row.parentId,
    name: row.name,
    description: row.description,
    ownerId: row.ownerId,
    sortOrder: row.sortOrder,
    isArchived: row.isArchived,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function findModule(
  projectId: string,
  moduleId: string,
): Promise<ProjectModuleRow | null> {
  const rows = await getDb()
    .select()
    .from(projectModules)
    .where(and(eq(projectModules.id, moduleId), eq(projectModules.projectId, projectId)))
    .limit(1)
  return rows[0] ?? null
}

async function requireModule(
  projectId: string,
  moduleId: string,
): Promise<ProjectModuleRow> {
  const module = await findModule(projectId, moduleId)
  if (!module) throw new HttpError(404, "MODULE_NOT_FOUND", "模块不存在")
  return module
}

/** 模块自身深度：根为 0。 */
async function moduleDepth(moduleId: string): Promise<number> {
  let current: string | null = moduleId
  let depth = 0
  let guard = 0
  while (current) {
    if (++guard > MAX_MODULE_LEVELS + 2) {
      throw new HttpError(500, "MODULE_TREE_INVALID", "模块层级数据异常")
    }
    const rows: Array<{ parentId: string | null }> = await getDb()
      .select({ parentId: projectModules.parentId })
      .from(projectModules)
      .where(eq(projectModules.id, current))
      .limit(1)
    const parentId: string | null = rows[0]?.parentId ?? null
    if (parentId) depth += 1
    current = parentId
  }
  return depth
}

/** 从新父模块往上走，命中被移动的模块本身说明会形成环。 */
async function assertNoCycle(moduleId: string, newParentId: string): Promise<void> {
  let current: string | null = newParentId
  let guard = 0
  while (current) {
    if (current === moduleId) {
      throw new HttpError(422, "MODULE_CYCLE", "不能把模块移动到它自己的子模块下")
    }
    if (++guard > MAX_MODULE_LEVELS + 2) {
      throw new HttpError(422, "MODULE_CYCLE", "模块层级数据异常")
    }
    const rows = await getDb()
      .select({ parentId: projectModules.parentId })
      .from(projectModules)
      .where(eq(projectModules.id, current))
      .limit(1)
    current = rows[0]?.parentId ?? null
  }
}

/** 子树高度：没有子模块为 0。 */
async function subtreeHeight(moduleId: string): Promise<number> {
  let level = [moduleId]
  let height = 0
  let guard = 0
  while (level.length > 0) {
    if (++guard > MAX_MODULE_LEVELS + 2) {
      throw new HttpError(500, "MODULE_TREE_INVALID", "模块层级数据异常")
    }
    const rows: Array<{ id: string }> = await getDb()
      .select({ id: projectModules.id })
      .from(projectModules)
      .where(inArray(projectModules.parentId, level))
    if (rows.length === 0) break
    level = rows.map((row) => row.id)
    height += 1
  }
  return height
}

export async function listModules(
  actor: ProjectActor,
  projectId: string,
  includeArchived: boolean,
): Promise<ModuleDto[]> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)

  const conditions = [eq(projectModules.projectId, projectId)]
  if (!includeArchived) conditions.push(eq(projectModules.isArchived, false))

  const rows = await getDb()
    .select()
    .from(projectModules)
    .where(and(...conditions))
    .orderBy(projectModules.sortOrder, projectModules.name)
  return rows.map(toModuleDto)
}

export interface CreateModuleInput {
  name: string
  description?: string
  parentId?: string
  ownerId?: string
  sortOrder?: number
}

export async function createModule(
  actor: ProjectActor,
  projectId: string,
  input: CreateModuleInput,
): Promise<ModuleDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)

  const name = input.name.trim()
  if (!name) throw new HttpError(422, "INVALID_MODULE_NAME", "模块名称不能为空")
  if (input.ownerId) await requireActiveUser(input.ownerId)

  if (input.parentId) {
    const parent = await findModule(projectId, input.parentId)
    if (!parent) throw new HttpError(404, "MODULE_NOT_FOUND", "父模块不存在")
    if ((await moduleDepth(parent.id)) + 1 >= MAX_MODULE_LEVELS) {
      throw new HttpError(422, "MODULE_DEPTH_EXCEEDED", `模块最多 ${MAX_MODULE_LEVELS} 级`)
    }
  }

  try {
    const rows = await getDb()
      .insert(projectModules)
      .values({
        projectId,
        parentId: input.parentId ?? null,
        name,
        description: input.description?.trim() || null,
        ownerId: input.ownerId ?? null,
        sortOrder: input.sortOrder ?? 0,
      })
      .returning()
    return toModuleDto(rows[0]!)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "MODULE_NAME_EXISTS", "同级下已存在同名模块")
    }
    throw error
  }
}

export interface UpdateModuleInput {
  name?: string
  description?: string | null
  parentId?: string | null
  ownerId?: string | null
  sortOrder?: number
  isArchived?: boolean
}

export async function updateModule(
  actor: ProjectActor,
  projectId: string,
  moduleId: string,
  input: UpdateModuleInput,
): Promise<ModuleDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)
  await requireModule(projectId, moduleId)

  const patch: Partial<NewProjectModuleRow> = {}
  if (input.name !== undefined) {
    const name = input.name.trim()
    if (!name) throw new HttpError(422, "INVALID_MODULE_NAME", "模块名称不能为空")
    patch.name = name
  }
  if (input.description !== undefined) patch.description = input.description?.trim() || null
  if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder
  if (input.isArchived !== undefined) patch.isArchived = input.isArchived
  if (input.ownerId !== undefined) {
    if (input.ownerId === null) {
      patch.ownerId = null
    } else {
      await requireActiveUser(input.ownerId)
      patch.ownerId = input.ownerId
    }
  }

  if (input.parentId !== undefined) {
    if (input.parentId === null) {
      patch.parentId = null
    } else {
      if (input.parentId === moduleId) {
        throw new HttpError(422, "MODULE_CYCLE", "不能把模块挂到自己下面")
      }
      const parent = await findModule(projectId, input.parentId)
      if (!parent) throw new HttpError(404, "MODULE_NOT_FOUND", "父模块不存在")
      await assertNoCycle(moduleId, input.parentId)
      const parentDepth = await moduleDepth(input.parentId)
      const height = await subtreeHeight(moduleId)
      if (parentDepth + 1 + height >= MAX_MODULE_LEVELS) {
        throw new HttpError(422, "MODULE_DEPTH_EXCEEDED", `模块最多 ${MAX_MODULE_LEVELS} 级`)
      }
      patch.parentId = input.parentId
    }
  }

  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "没有需要更新的字段")
  }
  patch.updatedAt = new Date()

  try {
    const rows = await getDb()
      .update(projectModules)
      .set(patch)
      .where(eq(projectModules.id, moduleId))
      .returning()
    return toModuleDto(rows[0]!)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "MODULE_NAME_EXISTS", "同级下已存在同名模块")
    }
    throw error
  }
}

export async function deleteModule(
  actor: ProjectActor,
  projectId: string,
  moduleId: string,
): Promise<void> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)
  await requireModule(projectId, moduleId)

  try {
    await getDb().delete(projectModules).where(eq(projectModules.id, moduleId))
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      throw new HttpError(409, "MODULE_HAS_CHILDREN", "该模块下还有子模块，请先删除或移动子模块")
    }
    throw error
  }
}
