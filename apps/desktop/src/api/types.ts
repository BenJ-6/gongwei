/**
 * 后端接口的数据结构，与 apps/server/src/modules 下的 schema 保持一致。
 * 所有接口成功响应都是 { success: true, data }，这里的类型只描述 data。
 */

export type UserRole = "admin" | "user";
export type AccountStatus = "active" | "disabled";

export interface User {
  id: string;
  username: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LoginResult {
  token: string;
  tokenType: "Bearer";
  expiresAt: string;
  user: User;
}

export type ApiTokenScope = "read" | "write";

/** 长期 API 令牌的元信息，明文只在创建时返回一次。 */
export interface ApiToken {
  id: string;
  name: string;
  scope: ApiTokenScope;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface CreatedApiToken {
  token: string;
  tokenType: "Bearer";
  apiToken: ApiToken;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type ProjectStatus = "planning" | "active" | "paused" | "completed" | "archived";
export type ProjectVisibility = "private" | "public";
export type ProjectRole = "owner" | "admin" | "member" | "viewer";

export interface ProjectOwner {
  id: string;
  username: string;
  displayName: string | null;
}

export interface Project {
  id: string;
  key: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  ownerId: string;
  owner: ProjectOwner | null;
  startDate: string | null;
  endDate: string | null;
  memberRole: ProjectRole | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectListQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: ProjectStatus;
}

export interface CreateProjectInput {
  key: string;
  name: string;
  description?: string;
  visibility?: ProjectVisibility;
  startDate?: string;
  endDate?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
  visibility?: ProjectVisibility;
  status?: ProjectStatus;
  startDate?: string | null;
  endDate?: string | null;
}

export type MemberRole = Exclude<ProjectRole, "owner">;

export interface Member {
  id: string;
  userId: string;
  username: string;
  displayName: string | null;
  email: string;
  role: ProjectRole;
  joinedAt: string;
}

export interface ProjectModule {
  id: string;
  projectId: string;
  parentId: string | null;
  name: string;
  description: string | null;
  ownerId: string | null;
  sortOrder: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ModuleInput {
  name?: string;
  description?: string | null;
  parentId?: string | null;
  ownerId?: string | null;
  sortOrder?: number;
  isArchived?: boolean;
}

export interface Label {
  id: string;
  projectId: string;
  name: string;
  color: string;
  createdAt: string;
}

export type WorkItemPriority = "urgent" | "high" | "medium" | "low";
export type WorkItemStatusCategory = "todo" | "in_progress" | "done" | "closed";

export interface WorkItemLabel {
  id: string;
  name: string;
  color: string;
}

export interface WorkItem {
  id: string;
  projectId: string;
  key: string;
  keySeq: number;
  typeId: string;
  typeName: string;
  typeIcon: string | null;
  typeColor: string;
  statusId: string;
  statusName: string;
  statusCategory: WorkItemStatusCategory;
  statusColor: string;
  sprintId: string | null;
  releaseId: string | null;
  moduleId: string | null;
  parentId: string | null;
  title: string;
  description: string | null;
  priority: WorkItemPriority;
  assigneeId: string | null;
  assigneeName: string | null;
  reporterId: string | null;
  reporterName: string | null;
  startDate: string | null;
  dueDate: string | null;
  estimateHours: number | null;
  sortOrder: number;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  labels: WorkItemLabel[];
}

export interface WorkItemTypeStatus {
  id: string;
  name: string;
  category: WorkItemStatusCategory;
  color: string;
  sortOrder: number;
  isDefault: boolean;
}

export interface WorkItemType {
  id: string;
  name: string;
  icon: string | null;
  color: string;
  sortOrder: number;
  statuses: WorkItemTypeStatus[];
}

export interface WorkItemConfigStatus {
  id: string;
  name: string;
  category: WorkItemStatusCategory;
  color: string;
  sortOrder: number;
}

export interface WorkItemConfig {
  types: WorkItemType[];
  statuses: WorkItemConfigStatus[];
}

export interface WorkItemQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  typeId?: string;
  statusId?: string;
  assigneeId?: string;
  sprintId?: string;
  releaseId?: string;
  moduleId?: string;
  parentId?: string;
  priority?: WorkItemPriority;
  sort?: "updated" | "created" | "manual";
}

export interface WorkItemWriteInput {
  typeId?: string;
  title?: string;
  description?: string | null;
  statusId?: string;
  priority?: WorkItemPriority;
  assigneeId?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  estimateHours?: number | null;
  sprintId?: string | null;
  releaseId?: string | null;
  moduleId?: string | null;
  parentId?: string | null;
  labelIds?: string[];
  sortOrder?: number;
}

export type WorkItemCreateInput = WorkItemWriteInput & { typeId: string; title: string };

export interface Activity {
  id: string;
  action: string;
  field: string | null;
  fromValue: string | null;
  toValue: string | null;
  metadata: unknown;
  actorId: string | null;
  actorName: string | null;
  createdAt: string;
}

export type SprintStatus = "planned" | "active" | "completed";

export interface Sprint {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  status: SprintStatus;
  startDate: string | null;
  endDate: string | null;
  itemCount: number;
  doneCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SprintInput {
  name?: string;
  goal?: string | null;
  status?: SprintStatus;
  startDate?: string | null;
  endDate?: string | null;
}

export type ReleaseStatus = "unreleased" | "released" | "archived";

export interface Release {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  status: ReleaseStatus;
  releaseDate: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReleaseInput {
  name?: string;
  description?: string | null;
  status?: ReleaseStatus;
  releaseDate?: string | null;
  sortOrder?: number;
}
