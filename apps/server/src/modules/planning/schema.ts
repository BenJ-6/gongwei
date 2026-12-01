import { t } from "elysia"
import { okSchema } from "../../common/response"
import { ProjectIdParam } from "../projects/schema"

const Uuid = t.String({ format: "uuid" })
const DateString = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "日期，格式 YYYY-MM-DD" })
const NullableDate = t.Union([DateString, t.Null()])

export const SprintStatusSchema = t.Union([
  t.Literal("planned"),
  t.Literal("active"),
  t.Literal("completed"),
], { description: "迭代状态：未开始 / 进行中 / 已完成" })

export const ReleaseStatusSchema = t.Union([
  t.Literal("unreleased"),
  t.Literal("released"),
  t.Literal("archived"),
], { description: "版本状态：未发布 / 已发布 / 已归档" })

export const SprintIdParam = t.Object({ id: Uuid, sprintId: Uuid })
export const ReleaseIdParam = t.Object({ id: Uuid, releaseId: Uuid })

export const SprintSchema = t.Object({
  id: t.String({ format: "uuid" }),
  projectId: t.String({ format: "uuid" }),
  name: t.String(),
  goal: t.Union([t.String(), t.Null()]),
  status: SprintStatusSchema,
  startDate: t.Union([t.String(), t.Null()]),
  endDate: t.Union([t.String(), t.Null()]),
  itemCount: t.Number({ description: "迭代内工作项总数（不含已删除）" }),
  doneCount: t.Number({ description: "已完成/已关闭的工作项数" }),
  createdAt: t.String({ format: "date-time" }),
  updatedAt: t.String({ format: "date-time" }),
})

export const ReleaseSchema = t.Object({
  id: t.String({ format: "uuid" }),
  projectId: t.String({ format: "uuid" }),
  name: t.String(),
  description: t.Union([t.String(), t.Null()]),
  status: ReleaseStatusSchema,
  releaseDate: t.Union([t.String(), t.Null()]),
  sortOrder: t.Number(),
  createdAt: t.String({ format: "date-time" }),
  updatedAt: t.String({ format: "date-time" }),
})

export const CreateSprintBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 64 }),
  goal: t.Optional(t.String({ maxLength: 2000 })),
  startDate: t.Optional(DateString),
  endDate: t.Optional(DateString),
})

export const UpdateSprintBody = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
  goal: t.Optional(t.Union([t.String({ maxLength: 2000 }), t.Null()])),
  status: t.Optional(SprintStatusSchema),
  startDate: t.Optional(NullableDate),
  endDate: t.Optional(NullableDate),
})

export const CreateReleaseBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 64 }),
  description: t.Optional(t.String({ maxLength: 2000 })),
  releaseDate: t.Optional(DateString),
  sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 1_000_000 })),
})

export const UpdateReleaseBody = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
  description: t.Optional(t.Union([t.String({ maxLength: 2000 }), t.Null()])),
  status: t.Optional(ReleaseStatusSchema),
  releaseDate: t.Optional(NullableDate),
  sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 1_000_000 })),
})

export const SprintListQuery = t.Object({
  status: t.Optional(SprintStatusSchema),
})

export const ReleaseListQuery = t.Object({
  status: t.Optional(ReleaseStatusSchema),
})

export { ProjectIdParam }

export const SprintResponse = okSchema(SprintSchema)

export const ListSprintsResponse = okSchema(t.Object({ items: t.Array(SprintSchema) }))

export const ReleaseResponse = okSchema(ReleaseSchema)

export const ListReleasesResponse = okSchema(t.Object({ items: t.Array(ReleaseSchema) }))
