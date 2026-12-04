import { request, type QueryValue } from "./client";
import type {
  Activity,
  ApiToken,
  ApiTokenScope,
  CreateProjectInput,
  CreatedApiToken,
  Label,
  LoginResult,
  Member,
  MemberRole,
  ModuleInput,
  Page,
  Project,
  ProjectListQuery,
  ProjectModule,
  Release,
  ReleaseInput,
  ReleaseStatus,
  Sprint,
  SprintInput,
  SprintStatus,
  UpdateProjectInput,
  User,
  WorkItem,
  WorkItemConfig,
  WorkItemCreateInput,
  WorkItemQuery,
  WorkItemWriteInput,
} from "./types";

/** 把可选查询参数里的空值过滤掉，避免后端把空字符串当成筛选条件。 */
function queryOf(source: object): Record<string, QueryValue> {
  const result: Record<string, QueryValue> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || value === null || value === "") continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      result[key] = value;
    }
  }
  return result;
}

export const authApi = {
  login: (input: { account: string; password: string }) =>
    request<LoginResult>("/api/auth/login", {
      method: "POST",
      body: input,
      handleUnauthorized: false,
    }),
  me: () => request<User>("/api/auth/me"),
  logout: () => request<null>("/api/auth/logout", { method: "POST" }),
};

/** 长期 API 令牌：给 MCP / 脚本使用，与当前登录会话互不影响。 */
export const tokenApi = {
  list: () => request<{ items: ApiToken[] }>("/api/auth/tokens"),
  create: (input: { name: string; scope?: ApiTokenScope; expiresInDays?: number }) =>
    request<CreatedApiToken>("/api/auth/tokens", { method: "POST", body: input }),
  remove: (id: string) => request<null>(`/api/auth/tokens/${id}`, { method: "DELETE" }),
};

export const userApi = {
  list: (query: { page?: number; pageSize?: number; keyword?: string } = {}) =>
    request<Page<User>>("/api/users", { query: queryOf(query) }),
  changePassword: (userId: string, newPassword: string) =>
    request<null>(`/api/users/${userId}/password`, {
      method: "PATCH",
      body: { newPassword },
    }),
};

export const projectApi = {
  list: (query: ProjectListQuery = {}) =>
    request<Page<Project>>("/api/projects", { query: queryOf(query) }),
  get: (id: string) => request<Project>(`/api/projects/${id}`),
  create: (input: CreateProjectInput) =>
    request<Project>("/api/projects", { method: "POST", body: input }),
  update: (id: string, input: UpdateProjectInput) =>
    request<Project>(`/api/projects/${id}`, { method: "PATCH", body: input }),
  remove: (id: string) => request<null>(`/api/projects/${id}`, { method: "DELETE" }),
  transferOwner: (id: string, userId: string) =>
    request<Project>(`/api/projects/${id}/owner`, { method: "PATCH", body: { userId } }),

  listMembers: (id: string) =>
    request<{ items: Member[] }>(`/api/projects/${id}/members`),
  addMember: (id: string, userId: string, role: MemberRole) =>
    request<Member>(`/api/projects/${id}/members`, { method: "POST", body: { userId, role } }),
  updateMemberRole: (id: string, userId: string, role: MemberRole) =>
    request<Member>(`/api/projects/${id}/members/${userId}`, { method: "PATCH", body: { role } }),
  removeMember: (id: string, userId: string) =>
    request<null>(`/api/projects/${id}/members/${userId}`, { method: "DELETE" }),

  listModules: (id: string, includeArchived = false) =>
    request<{ items: ProjectModule[] }>(`/api/projects/${id}/modules`, {
      query: includeArchived ? { includeArchived: "true" } : undefined,
    }),
  createModule: (id: string, input: ModuleInput & { name: string }) =>
    request<ProjectModule>(`/api/projects/${id}/modules`, { method: "POST", body: input }),
  updateModule: (id: string, moduleId: string, input: ModuleInput) =>
    request<ProjectModule>(`/api/projects/${id}/modules/${moduleId}`, {
      method: "PATCH",
      body: input,
    }),
  removeModule: (id: string, moduleId: string) =>
    request<null>(`/api/projects/${id}/modules/${moduleId}`, { method: "DELETE" }),
};

export const workItemApi = {
  config: (projectId: string) =>
    request<WorkItemConfig>(`/api/projects/${projectId}/work-item-config`),
  list: (projectId: string, query: WorkItemQuery = {}) =>
    request<Page<WorkItem>>(`/api/projects/${projectId}/work-items`, { query: queryOf(query) }),
  create: (projectId: string, input: WorkItemCreateInput) =>
    request<WorkItem>(`/api/projects/${projectId}/work-items`, { method: "POST", body: input }),
  update: (projectId: string, itemId: string, input: WorkItemWriteInput) =>
    request<WorkItem>(`/api/projects/${projectId}/work-items/${itemId}`, {
      method: "PATCH",
      body: input,
    }),
  remove: (projectId: string, itemId: string) =>
    request<null>(`/api/projects/${projectId}/work-items/${itemId}`, { method: "DELETE" }),
  activities: (projectId: string, itemId: string, page = 1, pageSize = 20) =>
    request<Page<Activity>>(`/api/projects/${projectId}/work-items/${itemId}/activities`, {
      query: { page, pageSize },
    }),

  listLabels: (projectId: string) =>
    request<{ items: Label[] }>(`/api/projects/${projectId}/labels`),
  createLabel: (projectId: string, input: { name: string; color?: string }) =>
    request<Label>(`/api/projects/${projectId}/labels`, { method: "POST", body: input }),
  updateLabel: (projectId: string, labelId: string, input: { name?: string; color?: string }) =>
    request<Label>(`/api/projects/${projectId}/labels/${labelId}`, {
      method: "PATCH",
      body: input,
    }),
  removeLabel: (projectId: string, labelId: string) =>
    request<null>(`/api/projects/${projectId}/labels/${labelId}`, { method: "DELETE" }),
};

export const planningApi = {
  listSprints: (projectId: string, status?: SprintStatus) =>
    request<{ items: Sprint[] }>(`/api/projects/${projectId}/sprints`, {
      query: queryOf({ status }),
    }),
  createSprint: (projectId: string, input: SprintInput & { name: string }) =>
    request<Sprint>(`/api/projects/${projectId}/sprints`, { method: "POST", body: input }),
  updateSprint: (projectId: string, sprintId: string, input: SprintInput) =>
    request<Sprint>(`/api/projects/${projectId}/sprints/${sprintId}`, {
      method: "PATCH",
      body: input,
    }),
  removeSprint: (projectId: string, sprintId: string) =>
    request<null>(`/api/projects/${projectId}/sprints/${sprintId}`, { method: "DELETE" }),

  listReleases: (projectId: string, status?: ReleaseStatus) =>
    request<{ items: Release[] }>(`/api/projects/${projectId}/releases`, {
      query: queryOf({ status }),
    }),
  createRelease: (projectId: string, input: ReleaseInput & { name: string }) =>
    request<Release>(`/api/projects/${projectId}/releases`, { method: "POST", body: input }),
  updateRelease: (projectId: string, releaseId: string, input: ReleaseInput) =>
    request<Release>(`/api/projects/${projectId}/releases/${releaseId}`, {
      method: "PATCH",
      body: input,
    }),
  removeRelease: (projectId: string, releaseId: string) =>
    request<null>(`/api/projects/${projectId}/releases/${releaseId}`, { method: "DELETE" }),
};

export * from "./types";
