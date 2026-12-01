import { eq } from "drizzle-orm"
import { HttpError } from "../../common/http-error"
import { getDb } from "../../db"
import { projectMembers, users, type ProjectMemberRow } from "../../db/schema"
import {
  getMembership,
  isUniqueViolation,
  requireActiveUser,
  requireProject,
  requireProjectManage,
  requireProjectView,
  type ProjectActor,
  type ProjectMemberRole,
  type UserLite,
} from "./service"

/** 新建/调整成员时不能直接指定 owner，负责人变更走单独接口。 */
export type AssignableMemberRole = Exclude<ProjectMemberRole, "owner">

export interface MemberDto {
  id: string
  userId: string
  username: string
  displayName: string | null
  email: string
  role: ProjectMemberRole
  joinedAt: string
}

function toMemberDto(
  member: ProjectMemberRow,
  user: Pick<UserLite, "id" | "username" | "displayName" | "email">,
): MemberDto {
  return {
    id: member.id,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
  }
}

export async function listMembers(actor: Parameters<typeof requireProjectView>[0], projectId: string): Promise<MemberDto[]> {
  const project = await requireProject(projectId)
  await requireProjectView(actor, project)

  const rows = await getDb()
    .select({
      member: projectMembers,
      userId: users.id,
      username: users.username,
      displayName: users.displayName,
      email: users.email,
    })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(eq(projectMembers.projectId, projectId))
    .orderBy(projectMembers.joinedAt)

  return rows.map((row) =>
    toMemberDto(row.member, {
      id: row.userId,
      username: row.username,
      displayName: row.displayName,
      email: row.email,
    }),
  )
}

export interface AddMemberInput {
  userId: string
  role: AssignableMemberRole
}

export async function addMember(
  actor: ProjectActor,
  projectId: string,
  input: AddMemberInput,
): Promise<MemberDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)

  const user = await requireActiveUser(input.userId)
  if (await getMembership(projectId, input.userId)) {
    throw new HttpError(409, "MEMBER_EXISTS", "该用户已经是项目成员")
  }

  try {
    const rows = await getDb()
      .insert(projectMembers)
      .values({ projectId, userId: input.userId, role: input.role })
      .returning()
    return toMemberDto(rows[0]!, user)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "MEMBER_EXISTS", "该用户已经是项目成员")
    }
    throw error
  }
}

export async function updateMemberRole(
  actor: ProjectActor,
  projectId: string,
  userId: string,
  role: AssignableMemberRole,
): Promise<MemberDto> {
  const project = await requireProject(projectId)
  await requireProjectManage(actor, project)

  const member = await getMembership(projectId, userId)
  if (!member) throw new HttpError(404, "MEMBER_NOT_FOUND", "该用户不是项目成员")
  if (member.role === "owner") {
    throw new HttpError(403, "CANNOT_MODIFY_OWNER", "项目负责人不能直接改角色，请先转让负责人")
  }

  const rows = await getDb()
    .update(projectMembers)
    .set({ role })
    .where(eq(projectMembers.id, member.id))
    .returning()
  return toMemberDto(rows[0]!, await requireActiveUser(userId))
}

export async function removeMember(
  actor: ProjectActor,
  projectId: string,
  userId: string,
): Promise<void> {
  const project = await requireProject(projectId)

  const member = await getMembership(projectId, userId)
  if (!member) throw new HttpError(404, "MEMBER_NOT_FOUND", "该用户不是项目成员")
  if (member.role === "owner") {
    throw new HttpError(403, "CANNOT_REMOVE_OWNER", "不能移除项目负责人，请先转让负责人")
  }
  // 普通成员可以退出项目，移除他人需要管理权限
  if (actor.id !== userId) await requireProjectManage(actor, project)

  await getDb().delete(projectMembers).where(eq(projectMembers.id, member.id))
}
