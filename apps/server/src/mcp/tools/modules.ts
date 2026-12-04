import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { McpApi } from "../client"
import { formatModuleTree, personLabel } from "../format"
import {
  PROJECT_ARG_DESCRIPTION,
  loadProjectContext,
  resolveMember,
  resolveModule,
  resolveProject,
} from "../resolve"
import type { Module } from "../types"
import { addTool, assertPatch, run } from "./helpers"

const projectRef = z.string().min(1).describe(PROJECT_ARG_DESCRIPTION)
const moduleRef = z.string().min(1).describe("模块名称或模块 UUID；可先调用 list_modules")

export function registerModuleTools(server: McpServer, client: McpApi): void {
  addTool(
    server,
    "list_modules",
    {
      title: "浏览模块",
      description:
        "以缩进树的形式列出项目模块（最多 3 级），带模块 UUID。创建需求时可用模块名称，不必手填 UUID。",
      inputSchema: {
        project: projectRef,
        includeArchived: z.boolean().optional().describe("是否包含已归档模块，默认 false"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ project, includeArchived }) =>
      run(async () => {
        const target = await resolveProject(client, project)
        const result = await client.get<{ items: Module[] }>(
          `/api/projects/${target.id}/modules`,
          { includeArchived: includeArchived ? "true" : "false" },
        )
        const lines = formatModuleTree(result.items)
        if (lines.length === 0) return `项目 ${target.key} 暂无模块，可用 create_module 创建。`
        return [`项目 ${target.key} 共 ${result.items.length} 个模块：`, ...lines].join("\n")
      }),
  )

  addTool(
    server,
    "create_module",
    {
      title: "创建模块",
      description:
        "在项目下创建模块，可指定父模块形成层级（最多 3 级）。模块用于给需求分类。需要项目负责人或项目管理员权限。",
      inputSchema: {
        project: projectRef,
        name: z.string().min(1).max(64).describe("模块名称，同级下不能重名"),
        description: z.string().max(1000).optional(),
        parent: z
          .string()
          .optional()
          .describe("父模块名称或 UUID，不传表示顶层模块"),
        owner: z.string().optional().describe("模块负责人的用户名/昵称/邮箱，必须是项目成员"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ project, name, description, parent, owner }) =>
      run(async () => {
        const context = await loadProjectContext(client, project)
        const parentModule = parent ? resolveModule(context, parent) : null
        const ownerMember = owner ? resolveMember(context, owner) : null
        const created = await client.post<Module>(`/api/projects/${context.project.id}/modules`, {
          name,
          description,
          parentId: parentModule?.id,
          ownerId: ownerMember?.userId,
        })
        const where = parentModule ? `，父模块 ${parentModule.name}` : ""
        const ownerText = created.ownerId
          ? `，负责人 ${ownerMember ? personLabel(ownerMember) : created.ownerId}`
          : ""
        return `已在项目 ${context.project.key} 创建模块「${created.name}」${where}${ownerText}，UUID ${created.id}。`
      }),
  )

  addTool(
    server,
    "update_module",
    {
      title: "修改模块",
      description:
        "重命名模块、修改描述/负责人、调整父模块或归档。parent 传 null 表示移动到顶层。需要项目管理员权限。",
      inputSchema: {
        project: projectRef,
        module: moduleRef,
        name: z.string().min(1).max(64).optional(),
        description: z.string().max(1000).nullable().optional().describe("传 null 可清空"),
        parent: z
          .string()
          .nullable()
          .optional()
          .describe("新父模块名称或 UUID；传 null 移到顶层"),
        owner: z.string().nullable().optional().describe("新负责人；传 null 清除负责人"),
        archived: z.boolean().optional().describe("是否归档"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) =>
      run(async () => {
        const context = await loadProjectContext(client, args.project)
        const target = resolveModule(context, args.module)
        const patch: Record<string, unknown> = {}
        if (args.name !== undefined) patch.name = args.name
        if (args.description !== undefined) patch.description = args.description
        if (args.archived !== undefined) patch.isArchived = args.archived
        if (args.parent !== undefined) {
          patch.parentId = args.parent === null ? null : resolveModule(context, args.parent).id
        }
        if (args.owner !== undefined) {
          patch.ownerId =
            args.owner === null ? null : resolveMember(context, args.owner).userId
        }
        assertPatch(patch, "模块")
        const updated = await client.patch<Module>(
          `/api/projects/${context.project.id}/modules/${target.id}`,
          patch,
        )
        return `已更新模块「${updated.name}」${updated.isArchived ? "（已归档）" : ""}，UUID ${updated.id}。`
      }),
  )

  addTool(
    server,
    "delete_module",
    {
      title: "删除模块",
      description:
        "删除模块。模块下还有子模块时会失败，需要先删除或移动子模块；已关联的需求不会删除。只在用户明确要求时调用。",
      inputSchema: { project: projectRef, module: moduleRef },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ project, module }) =>
      run(async () => {
        const context = await loadProjectContext(client, project)
        const target = resolveModule(context, module)
        await client.delete(`/api/projects/${context.project.id}/modules/${target.id}`)
        return `已删除项目 ${context.project.key} 的模块「${target.name}」。`
      }),
  )
}
