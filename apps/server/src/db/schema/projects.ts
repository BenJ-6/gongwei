import { sql } from "drizzle-orm"
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { newId } from "../../common/id"
import { users } from "./users"

/*
 * 项目是业务顶层容器：工作项、迭代、版本、标签都挂在项目下。
 * 工作项展示编号 = projects.key + "-" + work_items.key_seq。
 */

export const PROJECT_STATUSES = ["planning", "active", "paused", "completed", "archived"] as const
export const PROJECT_VISIBILITIES = ["private", "public"] as const
export const PROJECT_MEMBER_ROLES = ["owner", "admin", "member", "viewer"] as const

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    key: varchar("key", { length: 16 }).notNull(),
    name: varchar("name", { length: 128 }).notNull(),
    description: text("description"),
    status: text("status", { enum: PROJECT_STATUSES }).notNull().default("planning"),
    visibility: text("visibility", { enum: PROJECT_VISIBILITIES })
      .notNull()
      .default("private"),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    startDate: date("start_date"),
    endDate: date("end_date"),
    /** 工作项编号计数器，创建/删除工作项不影响已分配的序号。 */
    nextWorkItemSeq: integer("next_work_item_seq").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("projects_key_key").on(table.key),
    index("projects_status_idx").on(table.status),
    index("projects_owner_id_idx").on(table.ownerId),
    check(
      "projects_status_check",
      sql`${table.status} in ('planning', 'active', 'paused', 'completed', 'archived')`,
    ),
    check("projects_visibility_check", sql`${table.visibility} in ('private', 'public')`),
    check("projects_key_check", sql`${table.key} ~ '^[A-Z][A-Z0-9]{0,15}$'`),
    check("projects_next_work_item_seq_check", sql`${table.nextWorkItemSeq} >= 0`),
  ],
)

export const projectMembers = pgTable(
  "project_members",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: PROJECT_MEMBER_ROLES }).notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("project_members_project_user_key").on(table.projectId, table.userId),
    index("project_members_user_id_idx").on(table.userId),
    check(
      "project_members_role_check",
      sql`${table.role} in ('owner', 'admin', 'member', 'viewer')`,
    ),
  ],
)

export type ProjectRow = typeof projects.$inferSelect
export type NewProjectRow = typeof projects.$inferInsert
export type ProjectMemberRow = typeof projectMembers.$inferSelect
