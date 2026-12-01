import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { newId } from "../../common/id"
import { projectModules } from "./modules"
import { projects } from "./projects"
import { releases, sprints } from "./planning"
import { users } from "./users"

/*
 * 需求 / 任务 / 问题等事项统一存 work_items，类型由项目自定义：
 * - 类型只是用户可改的标签（名称/图标/颜色），不内置 Jira 式分类；
 * - 状态 category 决定统计口径（未开始 / 进行中 / 已完成 / 已关闭）；
 * - 看板按 status 分组、按 sort_order 排序，无需额外的看板表。
 */

export const WORK_ITEM_STATUS_CATEGORIES = ["todo", "in_progress", "done", "closed"] as const
export const WORK_ITEM_PRIORITIES = ["urgent", "high", "medium", "low"] as const

export const workItemStatuses = pgTable(
  "work_item_statuses",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 32 }).notNull(),
    category: text("category", { enum: WORK_ITEM_STATUS_CATEGORIES }).notNull(),
    color: varchar("color", { length: 16 }).notNull().default("#94a3b8"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("work_item_statuses_project_name_key").on(table.projectId, table.name),
    index("work_item_statuses_project_id_idx").on(table.projectId),
    check(
      "work_item_statuses_category_check",
      sql`${table.category} in ('todo', 'in_progress', 'done', 'closed')`,
    ),
  ],
)

export const workItemTypes = pgTable(
  "work_item_types",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 32 }).notNull(),
    icon: varchar("icon", { length: 64 }),
    color: varchar("color", { length: 16 }).notNull().default("#3b82f6"),
    sortOrder: integer("sort_order").notNull().default(0),
    isEnabled: boolean("is_enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("work_item_types_project_name_key").on(table.projectId, table.name),
    index("work_item_types_project_id_idx").on(table.projectId),
  ],
)

/** 类型与状态的可用关系：不同工作项类型可以走不同的状态流。 */
export const workItemTypeStatuses = pgTable(
  "work_item_type_statuses",
  {
    typeId: uuid("type_id")
      .notNull()
      .references(() => workItemTypes.id, { onDelete: "cascade" }),
    statusId: uuid("status_id")
      .notNull()
      .references(() => workItemStatuses.id, { onDelete: "cascade" }),
    isDefault: boolean("is_default").notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.typeId, table.statusId] }),
    index("work_item_type_statuses_status_id_idx").on(table.statusId),
  ],
)

export const workItems = pgTable(
  "work_items",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** 项目内自增序号，与 projects.key 拼成展示编号，如 GW-128。 */
    keySeq: integer("key_seq").notNull(),
    /**
     * NO ACTION：仍被工作项引用的类型 / 状态不可删除，但检查推迟到语句末尾，
     * 避免删除项目时与级联删除工作项的顺序冲突。
     */
    typeId: uuid("type_id")
      .notNull()
      .references(() => workItemTypes.id, { onDelete: "no action" }),
    statusId: uuid("status_id")
      .notNull()
      .references(() => workItemStatuses.id, { onDelete: "no action" }),
    sprintId: uuid("sprint_id").references(() => sprints.id, { onDelete: "set null" }),
    releaseId: uuid("release_id").references(() => releases.id, { onDelete: "set null" }),
    /** 所属业务模块，单选；模块删除后置空。 */
    moduleId: uuid("module_id").references(() => projectModules.id, { onDelete: "set null" }),
    /** 自引用：父事项下的子事项，层级不限类型。 */
    parentId: uuid("parent_id").references((): AnyPgColumn => workItems.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    priority: text("priority", { enum: WORK_ITEM_PRIORITIES }).notNull().default("medium"),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
    startDate: date("start_date"),
    dueDate: date("due_date"),
    /** 预估工时，实际工时由 worklogs 汇总。 */
    estimateHours: numeric("estimate_hours", { precision: 7, scale: 2 }),
    /** 看板 / 列表内手工排序位置，取相邻两条的中点插入。 */
    sortOrder: numeric("sort_order", { precision: 20, scale: 10 }).notNull().default("0"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("work_items_project_key_seq_key").on(table.projectId, table.keySeq),
    index("work_items_project_status_idx").on(table.projectId, table.statusId),
    index("work_items_project_type_idx").on(table.projectId, table.typeId),
    index("work_items_project_sprint_idx").on(table.projectId, table.sprintId),
    index("work_items_project_release_idx").on(table.projectId, table.releaseId),
    index("work_items_project_module_idx").on(table.projectId, table.moduleId),
    index("work_items_parent_id_idx").on(table.parentId),
    index("work_items_assignee_id_idx").on(table.assigneeId),
    check("work_items_key_seq_check", sql`${table.keySeq} > 0`),
    check(
      "work_items_priority_check",
      sql`${table.priority} in ('urgent', 'high', 'medium', 'low')`,
    ),
    check(
      "work_items_date_range_check",
      sql`${table.startDate} is null or ${table.dueDate} is null or ${table.startDate} <= ${table.dueDate}`,
    ),
  ],
)

export const labels = pgTable(
  "labels",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 32 }).notNull(),
    color: varchar("color", { length: 16 }).notNull().default("#64748b"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("labels_project_name_key").on(table.projectId, table.name),
    index("labels_project_id_idx").on(table.projectId),
  ],
)

export const workItemLabels = pgTable(
  "work_item_labels",
  {
    workItemId: uuid("work_item_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    labelId: uuid("label_id")
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.workItemId, table.labelId] }),
    index("work_item_labels_label_id_idx").on(table.labelId),
  ],
)

export type WorkItemTypeRow = typeof workItemTypes.$inferSelect
export type WorkItemStatusRow = typeof workItemStatuses.$inferSelect
export type WorkItemRow = typeof workItems.$inferSelect
export type NewWorkItemRow = typeof workItems.$inferInsert
export type LabelRow = typeof labels.$inferSelect
