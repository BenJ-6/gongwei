/**
 * 对外共享的纯类型出口。
 *
 * 只使用 `export type`，不会把 Elysia、数据库等运行时依赖带进调用方，
 * 因此 MCP、脚本或前端都可以通过 `@gongwei/server/contracts` 引用同一份 DTO 定义。
 *
 * 注意：不要在入口 `index.ts` 里引用这些类型，入口会启动 HTTP 服务。
 */
export type {
  ProjectDto,
  ProjectMemberRole,
  ProjectOwnerDto,
  ProjectStatus,
  ProjectVisibility,
  UserLite,
} from "./modules/projects/service"
export type { MemberDto } from "./modules/projects/members"
export type { ModuleDto } from "./modules/projects/project-modules"
export type {
  WorkItemConfigDto,
  WorkItemDto,
  WorkItemLabelDto,
  WorkItemPriority,
} from "./modules/work-items/service"
export type { TypeStatus } from "./modules/work-items/rules"
export type { LabelDto } from "./modules/work-items/labels"
export type { SprintDto, SprintStatus } from "./modules/planning/sprints"
export type { ReleaseDto, ReleaseStatus } from "./modules/planning/releases"
export type { PublicUser } from "./modules/users/service"
