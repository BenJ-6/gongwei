import { t } from "elysia"
import { ProjectIdParam } from "../projects/schema"

const Uuid = t.String({ format: "uuid" })
const NullableUuid = t.Union([Uuid, t.Null()])
const DateString = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "日期，格式 YYYY-MM-DD" })
const NullableDate = t.Union([DateString, t.Null()])

export const WorkItemPrioritySchema = t.Union([
  t.Literal("urgent"),
  t.Literal("high"),
  t.Literal("medium"),
  t.Literal("low"),
], { description: "优先级：紧急 / 高 / 中 / 低" })

export const WorkItemStatusCategorySchema = t.Union([
  t.Literal("todo"),
  t.Literal("in_progress"),
  t.Literal("done"),
  t.Literal("closed"),
])

export const WorkItemIdParam = t.Object({ id: Uuid, itemId: Uuid })
export const ProjectLabelParam = t.Object({ id: Uuid, labelId: Uuid })
export { ProjectIdParam }

export const CreateWorkItemBody = t.Object({
  typeId: Uuid,
  title: t.String({ minLength: 1, maxLength: 255 }),
  description: t.Optional(t.String({ maxLength: 20000 })),
  statusId: t.Optional(Uuid),
  priority: t.Optional(WorkItemPrioritySchema),
  assigneeId: t.Optional(Uuid),
  startDate: t.Optional(DateString),
  dueDate: t.Optional(DateString),
  estimateHours: t.Optional(t.Number({ minimum: 0, maximum: 999999.99 })),
  sprintId: t.Optional(Uuid),
  releaseId: t.Optional(Uuid),
  moduleId: t.Optional(Uuid),
  parentId: t.Optional(Uuid),
  labelIds: t.Optional(t.Array(Uuid, { maxItems: 20 })),
  sortOrder: t.Optional(t.Number({ minimum: 0, maximum: 1_000_000_000 })),
})

export const UpdateWorkItemBody = t.Object({
  title: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
  description: t.Optional(t.Union([t.String({ maxLength: 20000 }), t.Null()])),
  typeId: t.Optional(Uuid),
  statusId: t.Optional(Uuid),
  priority: t.Optional(WorkItemPrioritySchema),
  assigneeId: t.Optional(NullableUuid),
  startDate: t.Optional(NullableDate),
  dueDate: t.Optional(NullableDate),
  estimateHours: t.Optional(
    t.Union([t.Number({ minimum: 0, maximum: 999999.99 }), t.Null()]),
  ),
  sprintId: t.Optional(NullableUuid),
  releaseId: t.Optional(NullableUuid),
  moduleId: t.Optional(NullableUuid),
  parentId: t.Optional(NullableUuid),
  labelIds: t.Optional(t.Array(Uuid, { maxItems: 20 })),
  sortOrder: t.Optional(t.Number({ minimum: 0, maximum: 1_000_000_000 })),
})

export const ListWorkItemsQuery = t.Object({
  page: t.Optional(t.String({ pattern: "^[1-9][0-9]*$", default: "1" })),
  pageSize: t.Optional(t.String({ pattern: "^[1-9][0-9]*$", default: "20" })),
  keyword: t.Optional(t.String({ maxLength: 100, description: "按标题模糊搜索" })),
  typeId: t.Optional(Uuid),
  statusId: t.Optional(Uuid),
  assigneeId: t.Optional(Uuid),
  sprintId: t.Optional(Uuid),
  releaseId: t.Optional(Uuid),
  moduleId: t.Optional(Uuid),
  parentId: t.Optional(Uuid),
  priority: t.Optional(WorkItemPrioritySchema),
  sort: t.Optional(t.Union([t.Literal("updated"), t.Literal("created"), t.Literal("manual")], {
    default: "updated",
    description: "updated 按更新时间 / created 按创建时间 / manual 按看板顺序",
  })),
})

export const ActivityQuery = t.Object({
  page: t.Optional(t.String({ pattern: "^[1-9][0-9]*$", default: "1" })),
  pageSize: t.Optional(t.String({ pattern: "^[1-9][0-9]*$", default: "20" })),
})

export const LabelSchema = t.Object({
  id: t.String({ format: "uuid" }),
  projectId: t.String({ format: "uuid" }),
  name: t.String(),
  color: t.String(),
  createdAt: t.String({ format: "date-time" }),
})

export const CreateLabelBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 32 }),
  color: t.Optional(t.String({ pattern: "^#[0-9a-fA-F]{6}$" })),
})

export const UpdateLabelBody = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 32 })),
  color: t.Optional(t.String({ pattern: "^#[0-9a-fA-F]{6}$" })),
})

export const WorkItemLabelSchema = t.Object({
  id: t.String({ format: "uuid" }),
  name: t.String(),
  color: t.String(),
})

export const WorkItemSchema = t.Object({
  id: t.String({ format: "uuid" }),
  projectId: t.String({ format: "uuid" }),
  key: t.String({ description: "展示编号，如 GW-128" }),
  keySeq: t.Number(),
  typeId: t.String({ format: "uuid" }),
  typeName: t.String(),
  typeIcon: t.Union([t.String(), t.Null()]),
  typeColor: t.String(),
  statusId: t.String({ format: "uuid" }),
  statusName: t.String(),
  statusCategory: WorkItemStatusCategorySchema,
  statusColor: t.String(),
  sprintId: NullableUuid,
  releaseId: NullableUuid,
  moduleId: NullableUuid,
  parentId: NullableUuid,
  title: t.String(),
  description: t.Union([t.String(), t.Null()]),
  priority: WorkItemPrioritySchema,
  assigneeId: NullableUuid,
  assigneeName: t.Union([t.String(), t.Null()]),
  reporterId: NullableUuid,
  reporterName: t.Union([t.String(), t.Null()]),
  startDate: t.Union([t.String(), t.Null()]),
  dueDate: t.Union([t.String(), t.Null()]),
  estimateHours: t.Union([t.Number(), t.Null()]),
  sortOrder: t.Number(),
  closedAt: t.Union([t.String(), t.Null()]),
  createdAt: t.String({ format: "date-time" }),
  updatedAt: t.String({ format: "date-time" }),
  labels: t.Array(WorkItemLabelSchema),
})

export const TypeStatusSchema = t.Object({
  id: t.String({ format: "uuid" }),
  name: t.String(),
  category: WorkItemStatusCategorySchema,
  color: t.String(),
  sortOrder: t.Number(),
  isDefault: t.Boolean(),
})

export const WorkItemConfigSchema = t.Object({
  types: t.Array(
    t.Object({
      id: t.String({ format: "uuid" }),
      name: t.String(),
      icon: t.Union([t.String(), t.Null()]),
      color: t.String(),
      sortOrder: t.Number(),
      statuses: t.Array(TypeStatusSchema),
    }),
  ),
  statuses: t.Array(
    t.Object({
      id: t.String({ format: "uuid" }),
      name: t.String(),
      category: WorkItemStatusCategorySchema,
      color: t.String(),
      sortOrder: t.Number(),
    }),
  ),
})

export const ActivitySchema = t.Object({
  id: t.String({ format: "uuid" }),
  action: t.String(),
  field: t.Union([t.String(), t.Null()]),
  fromValue: t.Union([t.String(), t.Null()]),
  toValue: t.Union([t.String(), t.Null()]),
  metadata: t.Any(),
  actorId: NullableUuid,
  actorName: t.Union([t.String(), t.Null()]),
  createdAt: t.String({ format: "date-time" }),
})

export const WorkItemResponse = t.Object({
  success: t.Literal(true),
  data: WorkItemSchema,
})

export const ListWorkItemsResponse = t.Object({
  success: t.Literal(true),
  data: t.Object({
    items: t.Array(WorkItemSchema),
    total: t.Number(),
    page: t.Number(),
    pageSize: t.Number(),
  }),
})

export const WorkItemConfigResponse = t.Object({
  success: t.Literal(true),
  data: WorkItemConfigSchema,
})

export const ActivityListResponse = t.Object({
  success: t.Literal(true),
  data: t.Object({
    items: t.Array(ActivitySchema),
    total: t.Number(),
    page: t.Number(),
    pageSize: t.Number(),
  }),
})

export const LabelResponse = t.Object({
  success: t.Literal(true),
  data: LabelSchema,
})

export const ListLabelsResponse = t.Object({
  success: t.Literal(true),
  data: t.Object({ items: t.Array(LabelSchema) }),
})
