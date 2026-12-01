import { t } from "elysia"

const Uuid = t.String({ format: "uuid" })
const DateString = t.String({
  pattern: "^\\d{4}-\\d{2}-\\d{2}$",
  description: "日期，格式 YYYY-MM-DD",
})

export const ProjectStatusSchema = t.Union([
  t.Literal("planning"),
  t.Literal("active"),
  t.Literal("paused"),
  t.Literal("completed"),
  t.Literal("archived"),
], { description: "项目状态：规划中 / 进行中 / 已暂停 / 已完成 / 已归档" })

export const ProjectVisibilitySchema = t.Union([t.Literal("private"), t.Literal("public")], {
  description: "可见性：private 仅成员 / public 登录用户可见",
})

export const ProjectRoleSchema = t.Union([
  t.Literal("owner"),
  t.Literal("admin"),
  t.Literal("member"),
  t.Literal("viewer"),
], { description: "项目角色：负责人 / 管理员 / 成员 / 只读" })

export const MemberRoleSchema = t.Union([
  t.Literal("admin"),
  t.Literal("member"),
  t.Literal("viewer"),
])

export const ProjectIdParam = t.Object({ id: Uuid })
export const ProjectMemberParam = t.Object({ id: Uuid, userId: Uuid })
export const ProjectModuleParam = t.Object({ id: Uuid, moduleId: Uuid })

export const ProjectOwnerSchema = t.Object({
  id: t.String(),
  username: t.String(),
  displayName: t.Union([t.String(), t.Null()]),
})

export const ProjectSchema = t.Object({
  id: t.String({ format: "uuid" }),
  key: t.String({ description: "项目标识，工作项编号前缀，如 GW-128" }),
  name: t.String(),
  description: t.Union([t.String(), t.Null()]),
  status: ProjectStatusSchema,
  visibility: ProjectVisibilitySchema,
  ownerId: t.String({ format: "uuid" }),
  owner: t.Union([ProjectOwnerSchema, t.Null()]),
  startDate: t.Union([t.String(), t.Null()]),
  endDate: t.Union([t.String(), t.Null()]),
  memberRole: t.Union([ProjectRoleSchema, t.Null()], {
    description: "当前登录用户在该项目中的角色，非成员为 null",
  }),
  createdAt: t.String({ format: "date-time" }),
  updatedAt: t.String({ format: "date-time" }),
})

export const ListProjectsQuery = t.Object({
  page: t.Optional(t.String({ pattern: "^[1-9][0-9]*$", default: "1", description: "页码，从 1 开始" })),
  pageSize: t.Optional(
    t.String({ pattern: "^[1-9][0-9]*$", default: "20", description: "每页条数，最大 100" }),
  ),
  keyword: t.Optional(t.String({ maxLength: 100, description: "按项目名称或标识模糊搜索" })),
  status: t.Optional(ProjectStatusSchema),
})

export const CreateProjectBody = t.Object({
  key: t.String({
    minLength: 2,
    maxLength: 16,
    pattern: "^[A-Za-z][A-Za-z0-9]{1,15}$",
    description: "项目标识，字母开头，只含字母和数字，存储时转大写",
  }),
  name: t.String({ minLength: 1, maxLength: 128 }),
  description: t.Optional(t.String({ maxLength: 2000 })),
  visibility: t.Optional(ProjectVisibilitySchema),
  startDate: t.Optional(DateString),
  endDate: t.Optional(DateString),
})

export const UpdateProjectBody = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
  description: t.Optional(t.Union([t.String({ maxLength: 2000 }), t.Null()])),
  visibility: t.Optional(ProjectVisibilitySchema),
  status: t.Optional(ProjectStatusSchema),
  startDate: t.Optional(t.Union([DateString, t.Null()])),
  endDate: t.Optional(t.Union([DateString, t.Null()])),
})

export const TransferOwnerBody = t.Object({
  userId: Uuid,
})

export const AddMemberBody = t.Object({
  userId: Uuid,
  role: MemberRoleSchema,
})

export const UpdateMemberBody = t.Object({
  role: MemberRoleSchema,
})

export const MemberSchema = t.Object({
  id: t.String({ format: "uuid" }),
  userId: t.String({ format: "uuid" }),
  username: t.String(),
  displayName: t.Union([t.String(), t.Null()]),
  email: t.String(),
  role: ProjectRoleSchema,
  joinedAt: t.String({ format: "date-time" }),
})

export const ModuleSchema = t.Object({
  id: t.String({ format: "uuid" }),
  projectId: t.String({ format: "uuid" }),
  parentId: t.Union([t.String({ format: "uuid" }), t.Null()]),
  name: t.String(),
  description: t.Union([t.String(), t.Null()]),
  ownerId: t.Union([t.String({ format: "uuid" }), t.Null()]),
  sortOrder: t.Number(),
  isArchived: t.Boolean(),
  createdAt: t.String({ format: "date-time" }),
  updatedAt: t.String({ format: "date-time" }),
})

export const CreateModuleBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 64 }),
  description: t.Optional(t.String({ maxLength: 1000 })),
  parentId: t.Optional(t.String({ format: "uuid", description: "父模块 ID，不传表示顶层模块" })),
  ownerId: t.Optional(t.String({ format: "uuid", description: "模块负责人" })),
  sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 1_000_000 })),
})

export const UpdateModuleBody = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
  description: t.Optional(t.Union([t.String({ maxLength: 1000 }), t.Null()])),
  parentId: t.Optional(
    t.Union([t.String({ format: "uuid" }), t.Null()], { description: "传 null 移到顶层" }),
  ),
  ownerId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Null()])),
  sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 1_000_000 })),
  isArchived: t.Optional(t.Boolean()),
})

export const ListModulesQuery = t.Object({
  includeArchived: t.Optional(t.Union([t.Literal("true"), t.Literal("false")])),
})

export const ProjectResponse = t.Object({
  success: t.Literal(true),
  data: ProjectSchema,
})

export const ListProjectsResponse = t.Object({
  success: t.Literal(true),
  data: t.Object({
    items: t.Array(ProjectSchema),
    total: t.Number({ description: "符合条件的总记录数" }),
    page: t.Number(),
    pageSize: t.Number(),
  }),
})

export const MemberResponse = t.Object({
  success: t.Literal(true),
  data: MemberSchema,
})

export const ListMembersResponse = t.Object({
  success: t.Literal(true),
  data: t.Object({ items: t.Array(MemberSchema) }),
})

export const ModuleResponse = t.Object({
  success: t.Literal(true),
  data: ModuleSchema,
})

export const ListModulesResponse = t.Object({
  success: t.Literal(true),
  data: t.Object({ items: t.Array(ModuleSchema) }),
})
