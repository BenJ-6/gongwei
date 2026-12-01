import { Elysia } from "elysia"
import { getCurrentUser } from "../auth/service"
import { AuthHeaders, errorResponses, SuccessResponse } from "../users/schema"
import { createLabel, deleteLabel, listLabels, updateLabel } from "./labels"
import {
  ActivityListResponse,
  ActivityQuery,
  CreateLabelBody,
  CreateWorkItemBody,
  LabelResponse,
  ListLabelsResponse,
  ListWorkItemsQuery,
  ListWorkItemsResponse,
  ProjectIdParam,
  ProjectLabelParam,
  UpdateLabelBody,
  UpdateWorkItemBody,
  WorkItemConfigResponse,
  WorkItemIdParam,
  WorkItemResponse,
} from "./schema"
import {
  createWorkItem,
  deleteWorkItem,
  getWorkItem,
  getWorkItemConfig,
  listActivities,
  listWorkItems,
  updateWorkItem,
} from "./service"

export const workItemsController = new Elysia({ prefix: "/api", tags: ["工作项"] })
  .get(
    "/projects/:id/work-item-config",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return { success: true as const, data: await getWorkItemConfig(actor, params.id) }
    },
    {
      params: ProjectIdParam,
      headers: AuthHeaders,
      response: { 200: WorkItemConfigResponse, ...errorResponses },
      detail: {
        summary: "查询工作项配置",
        description: "返回项目内启用的类型、每种类型可用的状态流（含默认状态）和全部状态。",
      },
    },
  )
  .get(
    "/projects/:id/work-items",
    async ({ params, query, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      const result = await listWorkItems(actor, params.id, {
        page: Number(query.page ?? "1"),
        pageSize: Math.min(Number(query.pageSize ?? "20"), 100),
        keyword: query.keyword,
        typeId: query.typeId,
        statusId: query.statusId,
        assigneeId: query.assigneeId,
        sprintId: query.sprintId,
        releaseId: query.releaseId,
        moduleId: query.moduleId,
        parentId: query.parentId,
        priority: query.priority,
        sort: query.sort,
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
      params: ProjectIdParam,
      query: ListWorkItemsQuery,
      headers: AuthHeaders,
      response: { 200: ListWorkItemsResponse, ...errorResponses },
      detail: {
        summary: "分页查询工作项",
        description:
          "支持按类型、状态、负责人、迭代、版本、模块、父项、优先级筛选；sort=manual 用于看板按人工顺序取数。",
      },
    },
  )
  .post(
    "/projects/:id/work-items",
    async ({ params, body, headers, set }) => {
      const actor = await getCurrentUser(headers.authorization)
      set.status = 201
      return { success: true as const, data: await createWorkItem(actor, params.id, body) }
    },
    {
      params: ProjectIdParam,
      body: CreateWorkItemBody,
      headers: AuthHeaders,
      response: { 201: WorkItemResponse, ...errorResponses },
      detail: {
        summary: "创建工作项",
        description:
          "项目成员可操作；编号在事务内由项目计数器分配（如 GW-128），未指定状态时使用该类型的默认状态，未指定排序时追加到看板列末尾。",
      },
    },
  )
  .get(
    "/projects/:id/work-items/:itemId",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: await getWorkItem(actor, params.id, params.itemId),
      }
    },
    {
      params: WorkItemIdParam,
      headers: AuthHeaders,
      response: { 200: WorkItemResponse, ...errorResponses },
      detail: { summary: "查询工作项详情" },
    },
  )
  .patch(
    "/projects/:id/work-items/:itemId",
    async ({ params, body, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: await updateWorkItem(actor, params.id, params.itemId, body),
      }
    },
    {
      params: WorkItemIdParam,
      body: UpdateWorkItemBody,
      headers: AuthHeaders,
      response: { 200: WorkItemResponse, ...errorResponses },
      detail: {
        summary: "更新工作项",
        description:
          "可修改字段、状态、负责人、归属（迭代/版本/模块/父项）、标签和排序。状态变更会写入活动记录；进入已完成/已关闭时记录完成时间。",
      },
    },
  )
  .delete(
    "/projects/:id/work-items/:itemId",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      await deleteWorkItem(actor, params.id, params.itemId)
      return { success: true as const, data: null }
    },
    {
      params: WorkItemIdParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: {
        summary: "删除工作项（软删除）",
        description: "存在未删除的子项时返回 409，需要先处理子项。",
      },
    },
  )
  .get(
    "/projects/:id/work-items/:itemId/activities",
    async ({ params, query, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      const result = await listActivities(
        actor,
        params.id,
        params.itemId,
        Number(query.page ?? "1"),
        Math.min(Number(query.pageSize ?? "20"), 100),
      )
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
      params: WorkItemIdParam,
      query: ActivityQuery,
      headers: AuthHeaders,
      response: { 200: ActivityListResponse, ...errorResponses },
      detail: {
        summary: "查询工作项活动记录",
        description: "按时间倒序返回创建、状态变更、负责人变更、字段变更、标签变更和删除记录。",
      },
    },
  )
  .get(
    "/projects/:id/labels",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: { items: await listLabels(actor, params.id) },
      }
    },
    {
      params: ProjectIdParam,
      headers: AuthHeaders,
      response: { 200: ListLabelsResponse, ...errorResponses },
      detail: { summary: "查询项目标签" },
    },
  )
  .post(
    "/projects/:id/labels",
    async ({ params, body, headers, set }) => {
      const actor = await getCurrentUser(headers.authorization)
      set.status = 201
      return { success: true as const, data: await createLabel(actor, params.id, body) }
    },
    {
      params: ProjectIdParam,
      body: CreateLabelBody,
      headers: AuthHeaders,
      response: { 201: LabelResponse, ...errorResponses },
      detail: { summary: "创建标签", description: "项目负责人或项目管理员可操作，项目内名称唯一。" },
    },
  )
  .patch(
    "/projects/:id/labels/:labelId",
    async ({ params, body, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return {
        success: true as const,
        data: await updateLabel(actor, params.id, params.labelId, body),
      }
    },
    {
      params: ProjectLabelParam,
      body: UpdateLabelBody,
      headers: AuthHeaders,
      response: { 200: LabelResponse, ...errorResponses },
      detail: { summary: "更新标签" },
    },
  )
  .delete(
    "/projects/:id/labels/:labelId",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      await deleteLabel(actor, params.id, params.labelId)
      return { success: true as const, data: null }
    },
    {
      params: ProjectLabelParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: { summary: "删除标签", description: "工作项上的该标签关联会一并移除。" },
    },
  )

export type WorkItemsController = typeof workItemsController
