import type {
  Member,
  Module,
  Project,
  ProjectRole,
  ProjectStatus,
  ProjectVisibility,
  Release,
  ReleaseStatus,
  Sprint,
  SprintStatus,
  WorkItem,
  WorkItemPriority,
} from "./types"

const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: "规划中",
  active: "进行中",
  paused: "已暂停",
  completed: "已完成",
  archived: "已归档",
}

const PROJECT_VISIBILITY_LABELS: Record<ProjectVisibility, string> = {
  private: "私有",
  public: "公开",
}

const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = {
  owner: "负责人",
  admin: "项目管理员",
  member: "成员",
  viewer: "只读",
}

const PRIORITY_LABELS: Record<WorkItemPriority, string> = {
  urgent: "紧急",
  high: "高",
  medium: "中",
  low: "低",
}

const SPRINT_STATUS_LABELS: Record<SprintStatus, string> = {
  planned: "未开始",
  active: "进行中",
  completed: "已完成",
}

const RELEASE_STATUS_LABELS: Record<ReleaseStatus, string> = {
  unreleased: "未发布",
  released: "已发布",
  archived: "已归档",
}

export function projectStatusLabel(status: ProjectStatus): string {
  return PROJECT_STATUS_LABELS[status] ?? status
}

export function projectVisibilityLabel(visibility: ProjectVisibility): string {
  return PROJECT_VISIBILITY_LABELS[visibility] ?? visibility
}

export function projectRoleLabel(role: ProjectRole | null): string {
  return role ? (PROJECT_ROLE_LABELS[role] ?? role) : "非成员"
}

export function priorityLabel(priority: WorkItemPriority): string {
  return PRIORITY_LABELS[priority] ?? priority
}

export function sprintStatusLabel(status: SprintStatus): string {
  return SPRINT_STATUS_LABELS[status] ?? status
}

export function releaseStatusLabel(status: ReleaseStatus): string {
  return RELEASE_STATUS_LABELS[status] ?? status
}

/** 只显示日期部分，避免把时区噪音塞给模型。 */
export function shortDate(value: string | null): string {
  if (!value) return "-"
  return value.slice(0, 10)
}

export function shortDateTime(value: string | null): string {
  if (!value) return "-"
  return value.slice(0, 16).replace("T", " ")
}

export function truncate(value: string, max = 300): string {
  if (value.length <= max) return value
  return `${value.slice(0, max)}…（已截断，共 ${value.length} 字）`
}

export function personLabel(person: {
  username: string
  displayName: string | null
}): string {
  if (!person.displayName) return person.username
  return `${person.displayName}(${person.username})`
}

export function memberLine(member: Member): string {
  return `- ${personLabel(member)} · ${projectRoleLabel(member.role)}`
}

export function formatProjectLine(project: Project): string {
  const owner = project.owner ? `负责人 ${personLabel(project.owner)}` : "负责人未知"
  return `- ${project.key} ${project.name} · ${projectStatusLabel(project.status)} · ${projectVisibilityLabel(
    project.visibility,
  )} · 我的角色 ${projectRoleLabel(project.memberRole)} · ${owner}`
}

export function formatModuleLine(module: Module, depth: number): string {
  const indent = "  ".repeat(depth)
  const archived = module.isArchived ? "（已归档）" : ""
  return `${indent}- ${module.name}${archived} [id=${module.id}]`
}

/** 已按 sortOrder 排序的扁平模块列表转成缩进树。 */
export function formatModuleTree(modules: Module[]): string[] {
  const children = new Map<string | null, Module[]>()
  for (const module of modules) {
    const list = children.get(module.parentId) ?? []
    list.push(module)
    children.set(module.parentId, list)
  }

  const lines: string[] = []
  const walk = (parentId: string | null, depth: number): void => {
    for (const module of children.get(parentId) ?? []) {
      lines.push(formatModuleLine(module, depth))
      walk(module.id, depth + 1)
    }
  }
  walk(null, 0)

  // 父模块被归档但子模块未归档时，避免整棵树断掉。
  const rendered = new Set(modules.filter((module) => module.parentId === null).map((module) => module.id))
  for (const module of modules) {
    if (!rendered.has(module.id) && !lines.some((line) => line.includes(`[id=${module.id}]`))) {
      lines.push(formatModuleLine(module, 0))
    }
  }
  return lines
}

export function formatWorkItemLine(item: WorkItem, moduleName?: string): string {
  const parts = [
    item.typeName,
    item.statusName,
    `优先级 ${priorityLabel(item.priority)}`,
  ]
  if (item.assigneeName) parts.push(`负责人 ${item.assigneeName}`)
  if (moduleName) parts.push(`模块 ${moduleName}`)
  parts.push(`更新 ${shortDate(item.updatedAt)}`)
  return `- ${item.key} ${item.title} [${parts.join(" · ")}]`
}

export function formatSprintLine(sprint: Sprint): string {
  const range =
    sprint.startDate || sprint.endDate
      ? ` · ${shortDate(sprint.startDate)} ~ ${shortDate(sprint.endDate)}`
      : ""
  return `- ${sprint.name} · ${sprintStatusLabel(sprint.status)} · ${sprint.doneCount}/${sprint.itemCount} 完成${range} [id=${sprint.id}]`
}

export function formatReleaseLine(release: Release): string {
  const date = release.releaseDate ? ` · 发布日期 ${shortDate(release.releaseDate)}` : ""
  return `- ${release.name} · ${releaseStatusLabel(release.status)}${date} [id=${release.id}]`
}
