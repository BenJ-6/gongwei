import { Elysia } from "elysia"
import { ok } from "../../common/response"
import { getCurrentUser } from "../auth/service"
import { AuthHeaders, errorResponses, SuccessResponse } from "../users/schema"
import { createRelease, deleteRelease, listReleases, updateRelease } from "./releases"
import {
  CreateReleaseBody,
  CreateSprintBody,
  ListReleasesResponse,
  ListSprintsResponse,
  ProjectIdParam,
  ReleaseIdParam,
  ReleaseListQuery,
  ReleaseResponse,
  SprintIdParam,
  SprintListQuery,
  SprintResponse,
  UpdateReleaseBody,
  UpdateSprintBody,
} from "./schema"
import { createSprint, deleteSprint, getSprint, listSprints, updateSprint } from "./sprints"

export const planningController = new Elysia({ prefix: "/api", tags: ["迭代与版本"] })
  .get(
    "/projects/:id/sprints",
    async ({ params, query, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return ok({ items: await listSprints(actor, params.id, query.status) })
    },
    {
      params: ProjectIdParam,
      query: SprintListQuery,
      headers: AuthHeaders,
      response: { 200: ListSprintsResponse, ...errorResponses },
      detail: {
        summary: "查询迭代列表",
        description: "按开始日期升序返回，附带迭代内工作项总数和已完成数。",
      },
    },
  )
  .post(
    "/projects/:id/sprints",
    async ({ params, body, headers, set }) => {
      const actor = await getCurrentUser(headers.authorization)
      set.status = 201
      return ok(await createSprint(actor, params.id, body))
    },
    {
      params: ProjectIdParam,
      body: CreateSprintBody,
      headers: AuthHeaders,
      response: { 201: SprintResponse, ...errorResponses },
      detail: { summary: "创建迭代", description: "项目负责人或项目管理员可操作，新迭代默认为未开始。" },
    },
  )
  .get(
    "/projects/:id/sprints/:sprintId",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return ok(await getSprint(actor, params.id, params.sprintId))
    },
    {
      params: SprintIdParam,
      headers: AuthHeaders,
      response: { 200: SprintResponse, ...errorResponses },
      detail: { summary: "查询迭代详情" },
    },
  )
  .patch(
    "/projects/:id/sprints/:sprintId",
    async ({ params, body, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return ok(await updateSprint(actor, params.id, params.sprintId, body))
    },
    {
      params: SprintIdParam,
      body: UpdateSprintBody,
      headers: AuthHeaders,
      response: { 200: SprintResponse, ...errorResponses },
      detail: {
        summary: "更新迭代",
        description: "同一项目同时只能有一个进行中的迭代；开始新迭代前需要先完成当前迭代。",
      },
    },
  )
  .delete(
    "/projects/:id/sprints/:sprintId",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      await deleteSprint(actor, params.id, params.sprintId)
      return ok(null)
    },
    {
      params: SprintIdParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: {
        summary: "删除迭代",
        description: "迭代内的工作项不会被删除，会回到待规划状态。",
      },
    },
  )
  .get(
    "/projects/:id/releases",
    async ({ params, query, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return ok({ items: await listReleases(actor, params.id, query.status) })
    },
    {
      params: ProjectIdParam,
      query: ReleaseListQuery,
      headers: AuthHeaders,
      response: { 200: ListReleasesResponse, ...errorResponses },
      detail: { summary: "查询版本列表", description: "按排序值和名称升序返回。" },
    },
  )
  .post(
    "/projects/:id/releases",
    async ({ params, body, headers, set }) => {
      const actor = await getCurrentUser(headers.authorization)
      set.status = 201
      return ok(await createRelease(actor, params.id, body))
    },
    {
      params: ProjectIdParam,
      body: CreateReleaseBody,
      headers: AuthHeaders,
      response: { 201: ReleaseResponse, ...errorResponses },
      detail: { summary: "创建版本", description: "项目内版本名称唯一，新版本默认为未发布。" },
    },
  )
  .patch(
    "/projects/:id/releases/:releaseId",
    async ({ params, body, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      return ok(await updateRelease(actor, params.id, params.releaseId, body))
    },
    {
      params: ReleaseIdParam,
      body: UpdateReleaseBody,
      headers: AuthHeaders,
      response: { 200: ReleaseResponse, ...errorResponses },
      detail: {
        summary: "更新版本",
        description: "标记为已发布且未填发布日期时，自动使用当天日期。",
      },
    },
  )
  .delete(
    "/projects/:id/releases/:releaseId",
    async ({ params, headers }) => {
      const actor = await getCurrentUser(headers.authorization)
      await deleteRelease(actor, params.id, params.releaseId)
      return ok(null)
    },
    {
      params: ReleaseIdParam,
      headers: AuthHeaders,
      response: { 200: SuccessResponse, ...errorResponses },
      detail: { summary: "删除版本", description: "工作项上的版本归属会自动置空。" },
    },
  )

export type PlanningController = typeof planningController
