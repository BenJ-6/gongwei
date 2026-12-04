import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { McpApi } from "../client"
import {
  formatReleaseLine,
  formatSprintLine,
  formatWorkItemLine,
  priorityLabel,
  shortDate,
  shortDateTime,
  truncate,
} from "../format"
import {
  PROJECT_ARG_DESCRIPTION,
  loadProjectContext,
  resolveLabel,
  resolveMember,
  resolveModule,
  resolveProject,
  resolveStatus,
  resolveType,
  resolveWorkItem,
} from "../resolve"
import type { Label, Paged, Release, Sprint, WorkItem } from "../types"
import { addTool, assertPatch, run } from "./helpers"

const PRIORITY = ["urgent", "high", "medium", "low"] as const
const SPRINT_STATUS = ["planned", "active", "completed"] as const
const RELEASE_STATUS = ["unreleased", "released", "archived"] as const

const projectRef = z.string().min(1).describe(PROJECT_ARG_DESCRIPTION)
const itemRef = z
  .string()
  .min(1)
  .describe("工作项编号（如 GW-128）、序号（128）或 UUID")
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式必须是 YYYY-MM-DD")
  .describe("日期，格式 YYYY-MM-DD")
const priorityArg = z
  .enum(PRIORITY)
  .describe("优先级：urgent 紧急 / high 高 / medium 中 / low 低")

function moduleNameOf(context: Awaited<ReturnType<typeof loadProjectContext>>, id: string | null): string | undefined {
  if (!id) return undefined
  return context.modules.find((module) => module.id === id)?.name
}

export function registerWorkItemTools(server: McpServer, client: McpApi): void {
  addTool(
    server,
    "list_work_items",
    {
      title: "浏览工作项（需求/缺陷/文档）",
      description:
        "按项目分页查询工作项，支持标题关键词、类型、状态、负责人、模块和优先级筛选。类型和状态可以填中文名称，负责人填用户名或昵称。",
      inputSchema: {
        project: projectRef,
        keyword: z.string().max(100).optional().describe("按标题模糊搜索"),
        type: z.string().optional().describe("工作项类型名称，如 需求、缺陷、文档"),
        status: z
          .string()
          .optional()
          .describe("状态名称或分类：待处理/进行中/待验收/已完成/已关闭，或 todo/in_progress/done/closed"),
        assignee: z.string().optional().describe("负责人的用户名或昵称"),
        module: z.string().optional().describe("模块名称"),
        priority: priorityArg.optional(),
        page: z.number().int().min(1).optional().describe("页码，默认 1"),
        pageSize: z.number().int().min(1).max(100).optional().describe("每页条数，默认 20"),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      run(async () => {
        const context = await loadProjectContext(client, args.project)
        const type = args.type ? resolveType(context, args.type) : undefined
        const status = args.status ? resolveStatus(context, args.status, type) : undefined
        const assignee = args.assignee ? resolveMember(context, args.assignee) : undefined
        const module = args.module ? resolveModule(context, args.module) : undefined

        const result = await client.get<Paged<WorkItem>>(
          `/api/projects/${context.project.id}/work-items`,
          {
            keyword: args.keyword,
            typeId: type?.id,
            statusId: status?.id,
            assigneeId: assignee?.userId,
            moduleId: module?.id,
            priority: args.priority,
            page: args.page ?? 1,
            pageSize: args.pageSize ?? 20,
          },
        )

        if (result.items.length === 0) {
          return `项目 ${context.project.key} 没有匹配的工作项（共 ${result.total} 条）。`
        }
        const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize))
        return [
          `项目 ${context.project.key} 共 ${result.total} 条工作项（第 ${result.page}/${totalPages} 页）`,
          ...result.items.map((item) =>
            formatWorkItemLine(item, moduleNameOf(context, item.moduleId)),
          ),
        ].join("\n")
      }),
  )

  addTool(
    server,
    "get_work_item",
    {
      title: "查看工作项详情",
      description:
        "按编号（GW-128）、序号（128）或 UUID 查询工作项，返回完整描述、状态、负责人、模块、标签和变更时间。",
      inputSchema: { project: projectRef, item: itemRef },
      annotations: { readOnlyHint: true },
    },
    async ({ project, item }) =>
      run(async () => {
        const context = await loadProjectContext(client, project)
        const detail = await resolveWorkItem(client, context, item)

        const parent = detail.parentId
          ? await client
              .get<WorkItem>(`/api/projects/${context.project.id}/work-items/${detail.parentId}`)
              .catch(() => null)
          : null

        let sprintName: string | undefined
        let releaseName: string | undefined
        if (detail.sprintId || detail.releaseId) {
          const [sprints, releases] = await Promise.all([
            detail.sprintId
              ? client.get<{ items: Sprint[] }>(`/api/projects/${context.project.id}/sprints`)
              : Promise.resolve({ items: [] }),
            detail.releaseId
              ? client.get<{ items: Release[] }>(`/api/projects/${context.project.id}/releases`)
              : Promise.resolve({ items: [] }),
          ])
          sprintName = sprints.items.find((sprint) => sprint.id === detail.sprintId)?.name
          releaseName = releases.items.find((release) => release.id === detail.releaseId)?.name
        }

        const labels =
          detail.labels.length > 0 ? detail.labels.map((label) => label.name).join("、") : "-"
        return [
          `# ${detail.key} ${detail.title}`,
          `UUID：${detail.id}`,
          `类型：${detail.typeName}｜状态：${detail.statusName}(${detail.statusCategory})｜优先级：${priorityLabel(
            detail.priority,
          )}`,
          `负责人：${detail.assigneeName ?? "-"}｜报告人：${detail.reporterName ?? "-"}`,
          `模块：${moduleNameOf(context, detail.moduleId) ?? "-"}｜父项：${parent ? parent.key : "-"}｜迭代：${
            sprintName ?? "-"
          }｜版本：${releaseName ?? "-"}`,
          `起止：${shortDate(detail.startDate)} ~ ${shortDate(detail.dueDate)}｜预估：${
            detail.estimateHours === null ? "-" : `${detail.estimateHours} 小时`
          }`,
          `标签：${labels}`,
          `创建：${shortDateTime(detail.createdAt)}｜更新：${shortDateTime(detail.updatedAt)}｜完成：${shortDateTime(
            detail.closedAt,
          )}`,
          "",
          "描述：",
          detail.description ? truncate(detail.description, 8000) : "（无）",
        ].join("\n")
      }),
  )

  addTool(
    server,
    "create_work_item",
    {
      title: "创建需求 / 缺陷 / 文档",
      description:
        "在项目下创建工作项。type 默认「需求」；负责人、模块、父项、标签都可以直接填名称，编号由服务端自动分配（如 GW-128），未指定状态时使用该类型的默认状态。需要项目成员权限。",
      inputSchema: {
        project: projectRef,
        title: z.string().min(1).max(255).describe("标题"),
        type: z.string().optional().describe("类型名称，默认 需求；可用值见 get_project"),
        description: z.string().max(20000).optional().describe("详细描述，建议写清背景和验收标准"),
        priority: priorityArg.optional(),
        status: z.string().optional().describe("初始状态名称，默认使用该类型的默认状态"),
        assignee: z.string().optional().describe("负责人用户名或昵称，必须是项目成员"),
        module: z.string().optional().describe("所属模块名称"),
        parent: z.string().optional().describe("父工作项编号（如 GW-12）"),
        labels: z.array(z.string().min(1)).max(20).optional().describe("标签名称列表"),
        startDate: dateString.optional(),
        dueDate: dateString.optional(),
        estimateHours: z.number().min(0).max(999999.99).optional().describe("预估工时（小时）"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      run(async () => {
        const context = await loadProjectContext(client, args.project)
        const type = resolveType(context, args.type ?? "需求")
        const status = args.status ? resolveStatus(context, args.status, type) : undefined
        const assignee = args.assignee ? resolveMember(context, args.assignee) : undefined
        const module = args.module ? resolveModule(context, args.module) : undefined
        const parent = args.parent ? await resolveWorkItem(client, context, args.parent) : undefined
        const labelIds = args.labels?.map((label) => resolveLabel(context, label).id)

        const created = await client.post<WorkItem>(
          `/api/projects/${context.project.id}/work-items`,
          {
            typeId: type.id,
            title: args.title,
            description: args.description,
            statusId: status?.id,
            priority: args.priority,
            assigneeId: assignee?.userId,
            moduleId: module?.id,
            parentId: parent?.id,
            labelIds,
            startDate: args.startDate,
            dueDate: args.dueDate,
            estimateHours: args.estimateHours,
          },
        )

        return `已创建 ${created.key}：${created.title}\n类型 ${created.typeName}｜状态 ${created.statusName}｜优先级 ${priorityLabel(
          created.priority,
        )}｜负责人 ${created.assigneeName ?? "-"}｜UUID ${created.id}`
      }),
  )

  addTool(
    server,
    "update_work_item",
    {
      title: "更新工作项",
      description:
        "修改工作项的标题、描述、类型、状态、优先级、负责人、模块、父项、标签和日期。传 null 可以清空负责人/模块/父项/日期；状态变更会写入活动记录。需要项目成员权限。",
      inputSchema: {
        project: projectRef,
        item: itemRef,
        title: z.string().min(1).max(255).optional(),
        description: z.string().max(20000).nullable().optional().describe("传 null 可清空描述"),
        type: z.string().optional().describe("新类型名称"),
        status: z.string().optional().describe("新状态名称或分类"),
        priority: priorityArg.optional(),
        assignee: z.string().nullable().optional().describe("新负责人；传 null 取消负责人"),
        module: z.string().nullable().optional().describe("新模块名称；传 null 移出模块"),
        parent: z.string().nullable().optional().describe("新父项编号；传 null 取消父子关系"),
        labels: z
          .array(z.string().min(1))
          .max(20)
          .optional()
          .describe("标签名称列表，传空数组清空标签"),
        startDate: dateString.nullable().optional(),
        dueDate: dateString.nullable().optional(),
        estimateHours: z.number().min(0).max(999999.99).nullable().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      run(async () => {
        const context = await loadProjectContext(client, args.project)
        const current = await resolveWorkItem(client, context, args.item)

        const patch: Record<string, unknown> = {}
        if (args.title !== undefined) patch.title = args.title
        if (args.description !== undefined) patch.description = args.description
        if (args.priority !== undefined) patch.priority = args.priority
        if (args.startDate !== undefined) patch.startDate = args.startDate
        if (args.dueDate !== undefined) patch.dueDate = args.dueDate
        if (args.estimateHours !== undefined) patch.estimateHours = args.estimateHours

        let targetType = context.config.types.find((type) => type.id === current.typeId)
        if (args.type !== undefined) {
          targetType = resolveType(context, args.type)
          patch.typeId = targetType.id
        }

        if (args.status !== undefined) {
          patch.statusId = resolveStatus(context, args.status, targetType).id
        } else if (args.type !== undefined && targetType) {
          const stillAllowed = targetType.statuses.some((status) => status.id === current.statusId)
          if (!stillAllowed) {
            patch.statusId = resolveStatus(context, current.statusCategory, targetType).id
          }
        }

        if (args.assignee !== undefined) {
          patch.assigneeId =
            args.assignee === null ? null : resolveMember(context, args.assignee).userId
        }
        if (args.module !== undefined) {
          patch.moduleId = args.module === null ? null : resolveModule(context, args.module).id
        }
        if (args.parent !== undefined) {
          patch.parentId =
            args.parent === null
              ? null
              : (await resolveWorkItem(client, context, args.parent)).id
        }
        if (args.labels !== undefined) {
          patch.labelIds = args.labels.map((label) => resolveLabel(context, label).id)
        }

        assertPatch(patch, "工作项")
        const updated = await client.patch<WorkItem>(
          `/api/projects/${context.project.id}/work-items/${current.id}`,
          patch,
        )
        return `已更新 ${updated.key}：${updated.title}\n状态 ${updated.statusName}｜优先级 ${priorityLabel(
          updated.priority,
        )}｜负责人 ${updated.assigneeName ?? "-"}｜模块 ${
          moduleNameOf(context, updated.moduleId) ?? "-"
        }`
      }),
  )

  addTool(
    server,
    "delete_work_item",
    {
      title: "删除工作项",
      description:
        "软删除工作项（可在桌面端恢复逻辑中找回）。存在未删除的子项时会失败，需先处理子项。只在用户明确要求删除时调用。",
      inputSchema: { project: projectRef, item: itemRef },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ project, item }) =>
      run(async () => {
        const context = await loadProjectContext(client, project)
        const target = await resolveWorkItem(client, context, item)
        await client.delete(`/api/projects/${context.project.id}/work-items/${target.id}`)
        return `已删除工作项 ${target.key}：${target.title}。`
      }),
  )

  addTool(
    server,
    "create_label",
    {
      title: "创建标签",
      description:
        "在项目下创建标签，用于给需求/缺陷分类。项目内标签名唯一；需要项目负责人或项目管理员权限。已有标签见 get_project。",
      inputSchema: {
        project: projectRef,
        name: z.string().min(1).max(32).describe("标签名称，项目内唯一"),
        color: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/, "必须是 #RRGGBB 格式")
          .optional()
          .describe("十六进制颜色，如 #ef4444"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ project, name, color }) =>
      run(async () => {
        const target = await resolveProject(client, project)
        const created = await client.post<Label>(`/api/projects/${target.id}/labels`, {
          name,
          color,
        })
        return `已在项目 ${target.key} 创建标签「${created.name}」。`
      }),
  )

  addTool(
    server,
    "list_sprints",
    {
      title: "浏览迭代",
      description: "列出项目的迭代（Sprint），包含状态、起止日期和完成进度。创建需求时可用迭代名称作为上下文。",
      inputSchema: {
        project: projectRef,
        status: z.enum(SPRINT_STATUS).optional().describe("迭代状态：planned / active / completed"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ project, status }) =>
      run(async () => {
        const target = await resolveProject(client, project)
        const result = await client.get<{ items: Sprint[] }>(`/api/projects/${target.id}/sprints`, {
          status,
        })
        if (result.items.length === 0) return `项目 ${target.key} 暂无迭代。`
        return [`项目 ${target.key} 共 ${result.items.length} 个迭代：`, ...result.items.map(formatSprintLine)].join(
          "\n",
        )
      }),
  )

  addTool(
    server,
    "list_releases",
    {
      title: "浏览版本",
      description: "列出项目的发布版本，包含状态和发布日期。",
      inputSchema: {
        project: projectRef,
        status: z
          .enum(RELEASE_STATUS)
          .optional()
          .describe("版本状态：unreleased 未发布 / released 已发布 / archived 已归档"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ project, status }) =>
      run(async () => {
        const target = await resolveProject(client, project)
        const result = await client.get<{ items: Release[] }>(`/api/projects/${target.id}/releases`, {
          status,
        })
        if (result.items.length === 0) return `项目 ${target.key} 暂无版本。`
        return [
          `项目 ${target.key} 共 ${result.items.length} 个版本：`,
          ...result.items.map(formatReleaseLine),
        ].join("\n")
      }),
  )
}
