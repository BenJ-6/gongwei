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
import { projects } from "./projects"

/** 迭代（Sprint）与版本（Release）。 */

export const SPRINT_STATUSES = ["planned", "active", "completed"] as const
export const RELEASE_STATUSES = ["unreleased", "released", "archived"] as const

export const sprints = pgTable(
  "sprints",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 64 }).notNull(),
    goal: text("goal"),
    status: text("status", { enum: SPRINT_STATUSES }).notNull().default("planned"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sprints_project_status_idx").on(table.projectId, table.status),
    check("sprints_status_check", sql`${table.status} in ('planned', 'active', 'completed')`),
    check(
      "sprints_date_range_check",
      sql`${table.startDate} is null or ${table.endDate} is null or ${table.startDate} <= ${table.endDate}`,
    ),
  ],
)

export const releases = pgTable(
  "releases",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 64 }).notNull(),
    description: text("description"),
    status: text("status", { enum: RELEASE_STATUSES }).notNull().default("unreleased"),
    releaseDate: date("release_date"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("releases_project_name_key").on(table.projectId, table.name),
    index("releases_project_status_idx").on(table.projectId, table.status),
    check(
      "releases_status_check",
      sql`${table.status} in ('unreleased', 'released', 'archived')`,
    ),
  ],
)

export type SprintRow = typeof sprints.$inferSelect
export type ReleaseRow = typeof releases.$inferSelect
