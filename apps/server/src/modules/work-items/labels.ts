import { and, eq } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import { labels, type LabelRow } from "../../db/schema"
import {
  isUniqueViolation,
  requireProject,
  requireProjectManage,
  requireProjectView,
  type ProjectActor,
} from "../projects/service"

export interface LabelDto {
  id: string
  projectId: string
  name: string
  color: string
  createdAt: string
}

function toLabelDto(row: LabelRow): LabelDto {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    color: row.color,
    createdAt: row.createdAt.toISOString(),
  }
}

async function requireLabel(projectId: string, labelId: string): Promise<LabelRow> {
  const rows = await getDb()
    .select()
    .from(labels)
    .where(and(eq(labels.id, labelId), eq(labels.projectId, projectId)))
    .limit(1)
  if (!rows[0]) throw new HttpError(404, "LABEL_NOT_FOUND", "标签不存在")
  return rows[0]
}

export async function listLabels(
  actor: ProjectActor,
  projectId: string,
): Promise<LabelDto[]> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)
  const rows = await getDb()
    .select()
    .from(labels)
    .where(eq(labels.projectId, projectId))
    .orderBy(labels.name)
  return rows.map(toLabelDto)
}

export interface CreateLabelInput {
  name: string
  color?: string
}

export async function createLabel(
  actor: ProjectActor,
  projectId: string,
  input: CreateLabelInput,
): Promise<LabelDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)

  const name = input.name.trim()
  if (!name) throw new HttpError(422, "INVALID_LABEL_NAME", "标签名称不能为空")

  try {
    const rows = await getDb()
      .insert(labels)
      .values({ projectId, name, color: input.color ?? "#64748b" })
      .returning()
    return toLabelDto(rows[0]!)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "LABEL_NAME_EXISTS", "项目内已存在同名标签")
    }
    throw error
  }
}

export interface UpdateLabelInput {
  name?: string
  color?: string
}

export async function updateLabel(
  actor: ProjectActor,
  projectId: string,
  labelId: string,
  input: UpdateLabelInput,
): Promise<LabelDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)
  await requireLabel(projectId, labelId)

  const patch: { name?: string; color?: string } = {}
  if (input.name !== undefined) {
    const name = input.name.trim()
    if (!name) throw new HttpError(422, "INVALID_LABEL_NAME", "标签名称不能为空")
    patch.name = name
  }
  if (input.color !== undefined) patch.color = input.color
  if (Object.keys(patch).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "没有需要更新的字段")
  }

  try {
    const rows = await getDb()
      .update(labels)
      .set(patch)
      .where(eq(labels.id, labelId))
      .returning()
    return toLabelDto(rows[0]!)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "LABEL_NAME_EXISTS", "项目内已存在同名标签")
    }
    throw error
  }
}

export async function deleteLabel(
  actor: ProjectActor,
  projectId: string,
  labelId: string,
): Promise<void> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)
  await requireLabel(projectId, labelId)
  await getDb().delete(labels).where(eq(labels.id, labelId))
}
