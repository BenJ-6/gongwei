import { Elysia } from "elysia"
import { getCurrentUser } from "../auth/service"
import { AuthHeaders, errorResponses, SuccessResponse } from "../users/schema"
import { addMember, listMembers, removeMember, updateMemberRole } from "./members"
import { createModule, deleteModule, listModules, updateModule } from "./project-modules"
import {
  AddMemberBody,
  CreateModuleBody,
  CreateProjectBody,
  ListMembersResponse,
  ListModulesQuery,
  ListModulesResponse,
  ListProjectsQuery,
  ListProjectsResponse,
  MemberResponse,
  ModuleResponse,
  ProjectIdParam,
  ProjectMemberParam,
  ProjectModuleParam,
  ProjectResponse,
  TransferOwnerBody,
  UpdateMemberBody,
  UpdateModuleBody,
  UpdateProjectBody,
} from "./schema"
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  transferProjectOwner,
  updateProject,
} from "./service"

export const projectsController = new Elysia({ prefix: "/api", tags: ["项目管理"] })
  .get(
    "/projects",
    async ({ query, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      const result = await listProjects(actor, {
        page: Number(query.page ?? "1"),
        pageSize: Math.min(Number(query.pageSize ?? "20"), 100),
        keyword: query.keyword,
        status: query.status,
      })
      return {
        success: true as const,
        data: {
          items: result.data,
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
        },
      }
    },
    {
      query: ListProjectsQuery,
      headers: AuthHeaders,
      response: { 200: ListProjectsResponse, ...errorResponses },
      detail: {
        summary: "分页查询项目列表",
        description:
          "管理员可看到全部项目；其他用户只能看到自己参与的项目和公开项目。memberRole 为当前用户在该项目中的角色。",
      },
    },
  )
  .post(
    "/projects",
    async ({ body, headers, set }) => {
      const actor = await getCurrentUser(headers.authorization)
      set.status = 201
      return { success: true as const, data: await createProject(actor, body) }
    },
    {
      body: CreateProjectBody,
      headers: AuthHeaders,
      response: { 201: ProjectResponse, ...errorResponses },
      detail: {
        summary: "创建项目",
        description:
          "创建者自动成为项目负责人；同时初始化默认状态（待处理/进行中/待验收/已完成/已关闭）和默认类型（需求/设计/任务/问题/测试/目标）。",
      },
    },
  )
  .get(
    "/projects/:id",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return { success: true as const, data: await getProject(actor, params.id) }
    },
    {
      params: ProjectIdParam,
      headers: AuthHeaders,
      response: { 200: ProjectResponse, ...errorResponses },
      detail: { summary: "查询项目详情" },
    },
  )
  .patch(
    "/projects/:id",
    async ({ params, body, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return { success: true as const, data: await updateProject(actor, params.id, body) }
    },
    {
      params: ProjectIdParam,
      body: UpdateProjectBody,
      headers: AuthHeaders,
      response: { 200: ProjectResponse, ...errorResponses },
      detail: {
        summary: "更新项目",
        description: "项目负责人或项目管理员可操作；项目标识（key）创建后不可修改。",
      },
    },
  )
  .delete(
    "/projects/:id",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      await deleteProject(actor, params.id)
      return { success: true as const, data: null }
    },
    {
      params: ProjectIdParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: { summary: "删除项目（软删除）", description: "只有项目负责人或全局管理员可操作。" },
    },
  )
  .patch(
    "/projects/:id/owner",
    async ({ params, body, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: await transferProjectOwner(actor, params.id, body.userId),
      }
    },
    {
      params: ProjectIdParam,
      body: TransferOwnerBody,
      headers: AuthHeaders,
      response: { 200: ProjectResponse, ...errorResponses },
      detail: {
        summary: "转让项目负责人",
        description: "原负责人降为项目管理员；目标用户不是成员时会自动加入项目。",
      },
    },
  )
  .get(
    "/projects/:id/members",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: { items: await listMembers(actor, params.id) },
      }
    },
    {
      params: ProjectIdParam,
      headers: AuthHeaders,
      response: { 200: ListMembersResponse, ...errorResponses },
      detail: { summary: "查询项目成员" },
    },
  )
  .post(
    "/projects/:id/members",
    async ({ params, body, headers, set }) => {
      const actor = await getCurrentUser(headers.authorization)
      set.status = 201
      return { success: true as const, data: await addMember(actor, params.id, body) }
    },
    {
      params: ProjectIdParam,
      body: AddMemberBody,
      headers: AuthHeaders,
      response: { 201: MemberResponse, ...errorResponses },
      detail: { summary: "添加项目成员", description: "项目负责人或项目管理员可操作。" },
    },
  )
  .patch(
    "/projects/:id/members/:userId",
    async ({ params, body, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: await updateMemberRole(actor, params.id, params.userId, body.role),
      }
    },
    {
      params: ProjectMemberParam,
      body: UpdateMemberBody,
      headers: AuthHeaders,
      response: { 200: MemberResponse, ...errorResponses },
      detail: {
        summary: "调整成员角色",
        description: "负责人角色需通过转让接口变更。",
      },
    },
  )
  .delete(
    "/projects/:id/members/:userId",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      await removeMember(actor, params.id, params.userId)
      return { success: true as const, data: null }
    },
    {
      params: ProjectMemberParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: {
        summary: "移除项目成员",
        description: "普通成员可以退出项目；移除他人需要管理权限；不能移除负责人。",
      },
    },
  )
  .get(
    "/projects/:id/modules",
    async ({ params, query, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: {
          items: await listModules(actor, params.id, query.includeArchived === "true"),
        },
      }
    },
    {
      params: ProjectIdParam,
      query: ListModulesQuery,
      headers: AuthHeaders,
      response: { 200: ListModulesResponse, ...errorResponses },
      detail: {
        summary: "查询项目模块",
        description: "返回扁平列表（含 parentId），由前端组装成树；默认过滤已归档模块。",
      },
    },
  )
  .post(
    "/projects/:id/modules",
    async ({ params, body, headers, set }) => {
      const actor = await getCurrentUser(headers.authorization)
      set.status = 201
      return { success: true as const, data: await createModule(actor, params.id, body) }
    },
    {
      params: ProjectIdParam,
      body: CreateModuleBody,
      headers: AuthHeaders,
      response: { 201: ModuleResponse, ...errorResponses },
      detail: {
        summary: "创建模块",
        description: "支持父子层级，最多 3 级；同级名称不能重复。",
      },
    },
  )
  .patch(
    "/projects/:id/modules/:moduleId",
    async ({ params, body, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: await updateModule(actor, params.id, params.moduleId, body),
      }
    },
    {
      params: ProjectModuleParam,
      body: UpdateModuleBody,
      headers: AuthHeaders,
      response: { 200: ModuleResponse, ...errorResponses },
      detail: {
        summary: "更新或移动模块",
        description: "可改名、调整父模块（parentId 传 null 移到顶层）、负责人、排序和归档状态。",
      },
    },
  )
  .delete(
    "/projects/:id/modules/:moduleId",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      await deleteModule(actor, params.id, params.moduleId)
      return { success: true as const, data: null }
    },
    {
      params: ProjectModuleParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: {
        summary: "删除模块",
        description: "存在子模块时不能删除；工作项上的模块归属会自动置空。",
      },
    },
  )

export type ProjectsController = typeof projectsController
