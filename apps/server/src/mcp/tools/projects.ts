import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { McpApi } from "../client"
import {
  formatModuleTree,
  formatProjectLine,
  memberLine,
  personLabel,
  projectRoleLabel,
  projectStatusLabel,
  projectVisibilityLabel,
  shortDate,
  truncate,
} from "../format"
import {
  PROJECT_ARG_DESCRIPTION,
  loadProjectContext,
  resolveMember,
  resolveProject,
  resolveUser,
} from "../resolve"
import type { Member, Me, Paged, Project } from "../types"
import { addTool, assertPatch, run } from "./helpers"

const PROJECT_STATUS = ["planning", "active", "paused", "completed", "archived"] as const
const PROJECT_VISIBILITY = ["private", "public"] as const
const MEMBER_ROLE = ["admin", "member", "viewer"] as const

const projectRef = z.string().min(1).describe(PROJECT_ARG_DESCRIPTION)
const memberRef = z
  .string()
  .min(1)
  .describe("成员的用户名、昵称、邮箱或 UUID；必须是项目现有成员")
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式必须是 YYYY-MM-DD")
  .describe("日期，格式 YYYY-MM-DD")

export function registerProjectTools(server: McpServer, client: McpApi): void {
  addTool(
    server,
    "whoami",
    {
      title: "查看当前身份",
      description:
        "返回当前 API 令牌对应的账号、全局角色和可访问项目数量。首次接入或遇到权限错误时先调用它。",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      run(async () => {
        const me = await client.get<Me>("/api/auth/me")
        const projects = await client.get<Paged<Project>>("/api/projects", {
          page: 1,
          pageSize: 100,
        })
        const keys = projects.items.map((project) => project.key)
        return [
          `当前账号：${personLabel(me)}`,
          `全局角色：${me.role === "admin" ? "管理员" : "普通用户"}`,
          `可访问项目：${projects.total} 个`,
          keys.length > 0
            ? `项目标识：${keys.join("、")}${projects.total > keys.length ? " 等" : ""}`
            : "暂无可见项目，可先用 create_project 创建",
        ].join("\n")
      }),
  )

  addTool(
    server,
    "list_projects",
    {
      title: "浏览项目列表",
      description:
        "分页查询当前账号可见的项目（管理员看全部，普通用户看自己参与的和公开项目）。返回项目标识（key）、名称、状态、可见性和我的角色。",
      inputSchema: {
        keyword: z.string().max(100).optional().describe("按项目名称或标识模糊搜索"),
        status: z
          .enum(PROJECT_STATUS)
          .optional()
          .describe("项目状态：planning 规划中 / active 进行中 / paused 已暂停 / completed 已完成 / archived 已归档"),
        page: z.number().int().min(1).optional().describe("页码，默认 1"),
        pageSize: z.number().int().min(1).max(100).optional().describe("每页条数，默认 20"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ keyword, status, page, pageSize }) =>
      run(async () => {
        const result = await client.get<Paged<Project>>("/api/projects", {
          keyword,
          status,
          page: page ?? 1,
          pageSize: pageSize ?? 20,
        })
        if (result.items.length === 0) {
          return `没有匹配的项目（共 ${result.total} 个）。`
        }
        const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize))
        return [
          `共 ${result.total} 个项目（第 ${result.page}/${totalPages} 页，每页 ${result.pageSize} 条）`,
          ...result.items.map(formatProjectLine),
        ].join("\n")
      }),
  )

  addTool(
    server,
    "get_project",
    {
      title: "查看项目详情",
      description:
        "查询项目详情，同时返回模块树、成员、工作项类型与状态、标签。创建需求或模块前先调用它，可拿到所有可用的名称和 ID。",
      inputSchema: { project: projectRef },
      annotations: { readOnlyHint: true },
    },
    async ({ project }) =>
      run(async () => {
        const context = await loadProjectContext(client, project)
        const { project: detail } = context
        const moduleLines = formatModuleTree(context.modules)
        const typeLines = context.config.types.map((type) => {
          const fallback = type.statuses.find((status) => status.isDefault) ?? type.statuses[0]
          const names = type.statuses.map((status) => status.name).join("/")
          return `- ${type.name}（默认状态：${fallback?.name ?? "-"}；可用状态：${names || "-"}）`
        })
        const statusLines = context.config.statuses.map(
          (status) => `${status.name}(${status.category})`,
        )

        return [
          `# ${detail.key} ${detail.name}`,
          `项目 UUID：${detail.id}`,
          `状态：${projectStatusLabel(detail.status)}（${detail.status}）｜可见性：${projectVisibilityLabel(
            detail.visibility,
          )}｜我的角色：${projectRoleLabel(detail.memberRole)}`,
          `负责人：${detail.owner ? personLabel(detail.owner) : "未知"}`,
          `起止日期：${shortDate(detail.startDate)} ~ ${shortDate(detail.endDate)}`,
          detail.description ? `描述：${truncate(detail.description, 800)}` : "",
          "",
          "## 工作项类型",
          ...(typeLines.length > 0 ? typeLines : ["- 暂无"]),
          "",
          "## 状态",
          `- ${statusLines.join(" / ") || "暂无"}`,
          "",
          "## 模块",
          ...(moduleLines.length > 0 ? moduleLines : ["- 暂无模块，可用 create_module 创建"]),
          "",
          "## 成员",
          ...(context.members.length > 0 ? context.members.map(memberLine) : ["- 暂无"]),
          "",
          "## 标签",
          context.labels.length > 0
            ? `- ${context.labels.map((label) => label.name).join("、")}`
            : "- 暂无",
        ]
          .filter((line) => line !== "")
          .join("\n")
      }),
  )

  addTool(
    server,
    "create_project",
    {
      title: "创建项目",
      description:
        "在工位中创建一个新项目，创建者自动成为项目负责人，并自动初始化默认工作项类型（需求/缺陷/文档）和状态（待处理/进行中/待验收/已完成/已关闭）。只有在用户明确要求创建项目时才调用。",
      inputSchema: {
        key: z
          .string()
          .regex(/^[A-Za-z][A-Za-z0-9]{1,15}$/, "2-16 位，字母开头，只含字母和数字")
          .describe("项目标识，作为工作项编号前缀，例如 GW；创建后不可修改"),
        name: z.string().min(1).max(128).describe("项目名称"),
        description: z.string().max(2000).optional().describe("项目描述"),
        visibility: z
          .enum(PROJECT_VISIBILITY)
          .optional()
          .describe("可见性：private 仅成员（默认）/ public 所有登录用户可见"),
        startDate: dateString.optional().describe("开始日期，格式 YYYY-MM-DD"),
        endDate: dateString.optional().describe("结束日期，格式 YYYY-MM-DD"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      run(async () => {
        const created = await client.post<Project>("/api/projects", {
          key: args.key,
          name: args.name,
          description: args.description,
          visibility: args.visibility,
          startDate: args.startDate,
          endDate: args.endDate,
        })
        return [
          `已创建项目 ${created.key}（${created.name}），UUID ${created.id}。`,
          "下一步可调用 create_module 建模块，或 create_work_item 建需求。",
        ].join("\n")
      }),
  )

  addTool(
    server,
    "update_project",
    {
      title: "修改项目",
      description:
        "修改项目名称、描述、状态、可见性或起止日期。需要项目负责人或项目管理员权限；项目标识（key）不可修改。",
      inputSchema: {
        project: projectRef,
        name: z.string().min(1).max(128).optional(),
        description: z
          .string()
          .max(2000)
          .nullable()
          .optional()
          .describe("传 null 可清空描述"),
        status: z
          .enum(PROJECT_STATUS)
          .optional()
          .describe("规划中 planning / 进行中 active / 已暂停 paused / 已完成 completed / 已归档 archived"),
        visibility: z.enum(PROJECT_VISIBILITY).optional(),
        startDate: dateString.nullable().optional().describe("传 null 可清空"),
        endDate: dateString.nullable().optional().describe("传 null 可清空"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      run(async () => {
        const target = await resolveProject(client, args.project)
        const patch: Record<string, unknown> = {}
        for (const field of ["name", "description", "status", "visibility", "startDate", "endDate"] as const) {
          if (args[field] !== undefined) patch[field] = args[field]
        }
        assertPatch(patch, "项目")
        const updated = await client.patch<Project>(`/api/projects/${target.id}`, patch)
        return `已更新项目 ${updated.key}（${updated.name}）：状态 ${projectStatusLabel(
          updated.status,
        )}，可见性 ${projectVisibilityLabel(updated.visibility)}。`
      }),
  )

  addTool(
    server,
    "list_project_members",
    {
      title: "查看项目成员",
      description: "列出项目成员及其角色，用于确认负责人和添加成员时的用户名。",
      inputSchema: { project: projectRef },
      annotations: { readOnlyHint: true },
    },
    async ({ project }) =>
      run(async () => {
        const target = await resolveProject(client, project)
        const result = await client.get<{ items: Member[] }>(`/api/projects/${target.id}/members`)
        if (result.items.length === 0) return `项目 ${target.key} 暂无成员。`
        return [
          `项目 ${target.key} 共 ${result.items.length} 名成员：`,
          ...result.items.map(memberLine),
        ].join("\n")
      }),
  )

  addTool(
    server,
    "add_project_member",
    {
      title: "添加项目成员",
      description:
        "把用户加入项目。用户参数支持用户名、昵称或邮箱；需要项目负责人或项目管理员权限。角色可选 admin（项目管理员）/ member（成员）/ viewer（只读）。",
      inputSchema: {
        project: projectRef,
        user: z.string().min(1).describe("用户名、昵称或邮箱，例如 zhangsan"),
        role: z.enum(MEMBER_ROLE).optional().describe("默认 member；viewer 只能查看"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ project, user, role }) =>
      run(async () => {
        const target = await resolveProject(client, project)
        const resolved = await resolveUser(client, user)
        const member = await client.post<Member>(`/api/projects/${target.id}/members`, {
          userId: resolved.id,
          role: role ?? "member",
        })
        return `已把 ${personLabel(member)} 加入项目 ${target.key}，角色 ${projectRoleLabel(
          member.role,
        )}。`
      }),
  )

  addTool(
    server,
    "update_project_member",
    {
      title: "调整成员角色",
      description:
        "修改项目成员的权限角色。项目负责人不能直接改角色，需要先转让负责人。需要项目管理员权限。",
      inputSchema: {
        project: projectRef,
        user: memberRef,
        role: z.enum(MEMBER_ROLE).describe("新角色：admin 项目管理员 / member 成员 / viewer 只读"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ project, user, role }) =>
      run(async () => {
        const target = await resolveProject(client, project)
        const members = await client.get<{ items: Member[] }>(
          `/api/projects/${target.id}/members`,
        )
        const member = resolveMember({ project: target, members: members.items }, user)
        const updated = await client.patch<Member>(
          `/api/projects/${target.id}/members/${member.userId}`,
          { role },
        )
        return `${personLabel(updated)} 在项目 ${target.key} 的角色已改为 ${projectRoleLabel(
          updated.role,
        )}。`
      }),
  )

  addTool(
    server,
    "remove_project_member",
    {
      title: "移除项目成员",
      description:
        "把成员移出项目。项目负责人不能被移除；移除他人需要项目管理员权限。只在用户明确要求时调用。",
      inputSchema: { project: projectRef, user: memberRef },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ project, user }) =>
      run(async () => {
        const target = await resolveProject(client, project)
        const members = await client.get<{ items: Member[] }>(
          `/api/projects/${target.id}/members`,
        )
        const member = resolveMember({ project: target, members: members.items }, user)
        await client.delete(`/api/projects/${target.id}/members/${member.userId}`)
        return `已把 ${personLabel(member)} 移出项目 ${target.key}。`
      }),
  )
}
