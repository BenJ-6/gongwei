/**
 * MCP 侧的类型映射。
 *
 * 所有接口 DTO 都来自 `../contracts`，与后端共用同一份定义；
 * 这里只做重命名和少量 MCP 自用的派生类型，不再手写实体字段。
 */
export type {
  LabelDto as Label,
  MemberDto as Member,
  ModuleDto as Module,
  ProjectDto as Project,
  ProjectMemberRole as ProjectRole,
  ProjectStatus,
  ProjectVisibility,
  PublicUser as Me,
  ReleaseDto as Release,
  ReleaseStatus,
  SprintDto as Sprint,
  SprintStatus,
  TypeStatus,
  WorkItemConfigDto as WorkItemConfig,
  WorkItemDto as WorkItem,
  WorkItemLabelDto as WorkItemLabel,
  WorkItemPriority,
} from "../contracts"

import type {
  LabelDto,
  MemberDto,
  ModuleDto,
  ProjectDto,
  WorkItemConfigDto,
} from "../contracts"

export type WorkItemType = WorkItemConfigDto["types"][number]
export type WorkItemStatus = WorkItemConfigDto["statuses"][number]
export type WorkItemStatusCategory = WorkItemStatus["category"]

/** 用户查找接口只返回展示所需的最小字段。 */
export interface UserLite {
  id: string
  username: string
  displayName: string | null
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** 一次调用里高频复用的项目上下文，避免每个工具重复查询。 */
export interface ProjectContext {
  project: ProjectDto
  modules: ModuleDto[]
  members: MemberDto[]
  config: WorkItemConfigDto
  labels: LabelDto[]
}
