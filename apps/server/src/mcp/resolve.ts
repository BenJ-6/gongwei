import { GongweiApiError, type McpApi } from "./client"
import { personLabel } from "./format"
import type {
  Label,
  Member,
  Module,
  Paged,
  Project,
  ProjectContext,
  UserLite,
  WorkItem,
  WorkItemConfig,
  WorkItemStatus,
  WorkItemType,
  TypeStatus,
} from "./types"

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim())
}

/** 支持 GW-128、gw-128、128 三种写法，返回序号部分。 */
export function parseKeySeq(value: string): { projectKey: string | null; seq: number } | null {
  const trimmed = value.trim()
  const match = /^(?:([A-Za-z][A-Za-z0-9]{0,15})-)?(\d{1,9})$/.exec(trimmed)
  if (!match) return null
  const seq = Number(match[2])
  if (!Number.isSafeInteger(seq) || seq < 1) return null
  return { projectKey: match[1] ? match[1].toUpperCase() : null, seq }
}

/** 项目参数同时接受项目标识（GW）和 UUID。 */
export async function resolveProject(client: McpApi, ref: string): Promise<Project> {
  const value = ref.trim()
  if (!value) throw new Error("请提供项目标识，例如 GW")

  if (isUuid(value)) {
    try {
      return await client.get<Project>(`/api/projects/${value}`)
    } catch (error) {
      if (!(error instanceof GongweiApiError) || error.status !== 404) throw error
    }
  }

  const page = await client.get<Paged<Project>>("/api/projects", {
    keyword: value,
    page: 1,
    pageSize: 100,
  })
  const lower = value.toLowerCase()
  const byKey = page.items.find((project) => project.key.toLowerCase() === lower)
  if (byKey) return byKey

  const byName = page.items.find((project) => project.name === value)
  if (byName) return byName

  if (page.items.length === 1) return page.items[0]!

  if (page.items.length === 0) {
    throw new Error(
      `找不到项目「${value}」。请确认项目标识（如 GW）或项目名称，并确认当前账号有权访问该项目。`,
    )
  }

  throw new Error(
    `项目「${value}」匹配到多个结果，请改用项目标识：${page.items
      .map((project) => `${project.key}（${project.name}）`)
      .join("、")}`,
  )
}

/** 一次拉齐创建/编辑时需要的人员、模块、类型、状态和标签。 */
export async function loadProjectContext(
  client: McpApi,
  ref: string,
): Promise<ProjectContext> {
  const project = await resolveProject(client, ref)
  const id = project.id
  const [modules, members, config, labels] = await Promise.all([
    client.get<{ items: Module[] }>(`/api/projects/${id}/modules`),
    client.get<{ items: Member[] }>(`/api/projects/${id}/members`),
    client.get<WorkItemConfig>(`/api/projects/${id}/work-item-config`),
    client.get<{ items: Label[] }>(`/api/projects/${id}/labels`),
  ])
  return {
    project,
    modules: modules.items,
    members: members.items,
    config,
    labels: labels.items,
  }
}

function memberCandidates(members: Member[]): string {
  return members.map((member) => personLabel(member)).join("、")
}

/** 负责人参数支持用户名、昵称、邮箱或 UUID，必须已是项目成员。 */
export function resolveMember(
  context: Pick<ProjectContext, "project" | "members">,
  ref: string,
): Member {
  const value = ref.trim()
  const lower = value.toLowerCase()
  const byUsername = context.members.find((member) => member.username.toLowerCase() === lower)
  if (byUsername) return byUsername

  const byId = context.members.find((member) => member.userId === value || member.id === value)
  if (byId) return byId

  const byEmail = context.members.find((member) => member.email.toLowerCase() === lower)
  if (byEmail) return byEmail

  const byDisplayName = context.members.filter((member) => member.displayName === ref)
  if (byDisplayName.length === 1) return byDisplayName[0]!

  throw new Error(
    `项目「${context.project.key}」里找不到成员「${ref}」。当前成员：${memberCandidates(
      context.members,
    )}。如需添加新成员，请先调用 add_project_member。`,
  )
}

/** 模块参数支持模块名称或 UUID。 */
export function resolveModule(context: ProjectContext, ref: string): Module {
  const value = ref.trim()
  const byId = context.modules.find((module) => module.id === value)
  if (byId) return byId

  const lower = value.toLowerCase()
  const exact = context.modules.filter((module) => module.name.toLowerCase() === lower)
  if (exact.length === 1) return exact[0]!
  if (exact.length > 1) {
    throw new Error(
      `存在多个同名模块「${ref}」，请改用模块 UUID：${exact
        .map((module) => `${module.name}(${module.id})`)
        .join("、")}`,
    )
  }

  const partial = context.modules.filter((module) => module.name.toLowerCase().includes(lower))
  if (partial.length === 1) return partial[0]!

  throw new Error(
    `找不到模块「${ref}」。可用模块：${
      context.modules.length > 0 ? context.modules.map((module) => module.name).join("、") : "（暂无）"
    }`,
  )
}

const TYPE_ALIASES: Record<string, string[]> = {
  需求: ["requirement", "requirements", "req", "feature", "story", "需求"],
  缺陷: ["bug", "bugs", "defect", "issue", "缺陷", "问题"],
  文档: ["doc", "docs", "document", "文档"],
}

/** 类型参数支持名称或 UUID；常见英文别名会映射到默认中文类型。 */
export function resolveType(context: ProjectContext, ref: string): WorkItemType {
  const value = ref.trim()
  const byId = context.config.types.find((type) => type.id === value)
  if (byId) return byId

  const lower = value.toLowerCase()
  const byName = context.config.types.find((type) => type.name.toLowerCase() === lower)
  if (byName) return byName

  for (const [name, aliases] of Object.entries(TYPE_ALIASES)) {
    if (!aliases.includes(lower)) continue
    const matched = context.config.types.find((type) => type.name === name)
    if (matched) return matched
  }

  const partial = context.config.types.filter((type) => type.name.toLowerCase().includes(lower))
  if (partial.length === 1) return partial[0]!

  if (context.config.types.length === 1) return context.config.types[0]!

  throw new Error(
    `找不到工作项类型「${ref}」。可用类型：${context.config.types
      .map((type) => type.name)
      .join("、")}`,
  )
}

const STATUS_ALIASES: Record<string, string> = {
  todo: "待处理",
  open: "待处理",
  new: "待处理",
  backlog: "待处理",
  待处理: "待处理",
  未开始: "待处理",
  "in_progress": "进行中",
  "in-progress": "进行中",
  doing: "进行中",
  progress: "进行中",
  进行中: "进行中",
  处理中: "进行中",
  review: "待验收",
  reviewing: "待验收",
  待验收: "待验收",
  验收: "待验收",
  done: "已完成",
  finished: "已完成",
  complete: "已完成",
  completed: "已完成",
  已完成: "已完成",
  完成: "已完成",
  closed: "已关闭",
  close: "已关闭",
  cancelled: "已关闭",
  已关闭: "已关闭",
  关闭: "已关闭",
}

function statusCandidates(statuses: Array<TypeStatus | WorkItemStatus>): string {
  return statuses
    .map((status) => `${status.name}(${status.category})`)
    .join("、")
}

/**
 * 状态参数支持状态名、状态分类（todo/in_progress/done/closed）和常见别名。
 * 指定类型时只在该类型允许的状态里查找。
 */
export function resolveStatus(
  context: ProjectContext,
  ref: string,
  type?: WorkItemType,
): TypeStatus | WorkItemStatus {
  const statuses: Array<TypeStatus | WorkItemStatus> = type ? type.statuses : context.config.statuses
  const value = ref.trim()
  const lower = value.toLowerCase()

  const byId = statuses.find((status) => status.id === value)
  if (byId) return byId

  const byName = statuses.find((status) => status.name.toLowerCase() === lower)
  if (byName) return byName

  const byCategory = statuses.filter((status) => status.category === lower)
  if (byCategory.length > 0) {
    return byCategory.find((status) => "isDefault" in status && status.isDefault) ?? byCategory[0]!
  }

  const canonical = STATUS_ALIASES[lower]
  if (canonical) {
    const matched = statuses.find((status) => status.name === canonical)
    if (matched) return matched
    if (type) {
      throw new Error(
        `类型「${type.name}」不支持状态「${canonical}」。该类型可用状态：${statusCandidates(statuses)}`,
      )
    }
  }

  throw new Error(
    `${type ? `类型「${type.name}」` : "项目"}下找不到状态「${ref}」。可用状态：${statusCandidates(
      statuses,
    )}`,
  )
}

export function resolveLabel(context: ProjectContext, ref: string): Label {
  const value = ref.trim()
  const byId = context.labels.find((label) => label.id === value)
  if (byId) return byId

  const lower = value.toLowerCase()
  const byName = context.labels.find((label) => label.name.toLowerCase() === lower)
  if (byName) return byName

  throw new Error(
    `找不到标签「${ref}」。可用标签：${
      context.labels.length > 0 ? context.labels.map((label) => label.name).join("、") : "（暂无）"
    }。可先调用 create_label 创建标签后重试。`,
  )
}

/** 工作项参数支持 UUID、GW-128 或 128。 */
export async function resolveWorkItem(
  client: McpApi,
  context: ProjectContext,
  ref: string,
): Promise<WorkItem> {
  const value = ref.trim()
  if (isUuid(value)) {
    return client.get<WorkItem>(`/api/projects/${context.project.id}/work-items/${value}`)
  }

  const parsed = parseKeySeq(value)
  if (!parsed) {
    throw new Error(`工作项编号格式不正确：「${ref}」。示例：${context.project.key}-12 或 12`)
  }
  if (parsed.projectKey && parsed.projectKey !== context.project.key) {
    throw new Error(
      `工作项 ${ref} 不属于项目 ${context.project.key}（该编号前缀是 ${parsed.projectKey}）`,
    )
  }

  const page = await client.get<Paged<WorkItem>>(
    `/api/projects/${context.project.id}/work-items`,
    { seq: parsed.seq, page: 1, pageSize: 1 },
  )
  const item = page.items[0]
  if (!item) {
    throw new Error(`项目 ${context.project.key} 中不存在工作项 ${ref}`)
  }
  return item
}

/** 用于添加成员：先精确匹配，再按关键词查找。 */
export async function resolveUser(
  client: McpApi,
  ref: string,
): Promise<UserLite> {
  const value = ref.trim()
  if (isUuid(value)) return { id: value, username: value, displayName: null }

  const result = await client.get<{ items: UserLite[] }>("/api/users/lookup", { keyword: value })
  const lower = value.toLowerCase()
  const exact =
    result.items.find((user) => user.username.toLowerCase() === lower) ??
    result.items.find((user) => user.displayName === value)
  if (exact) return exact

  if (result.items.length === 1) return result.items[0]!

  if (result.items.length === 0) {
    throw new Error(`找不到用户「${ref}」。请确认用户名、昵称或邮箱是否正确。`)
  }

  throw new Error(
    `用户「${ref}」匹配到多个结果：${result.items
      .map((user) => `${personLabel(user)}`)
      .join("、")}。请改用完整用户名。`,
  )
}

/** 供工具描述复用的项目参数说明。 */
export const PROJECT_ARG_DESCRIPTION = "项目标识（如 GW）或项目 UUID，可先调用 list_projects 获取"
