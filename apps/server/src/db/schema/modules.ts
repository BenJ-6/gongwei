import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  check,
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
import { users } from "./users"

/**
 * 项目内的业务模块（登录、支付、权限等），用于按功能域归类工作项。
 * 支持父子层级：parent_id 自引用，名称在同级内唯一。
 * 工作项单归属：一个事项最多属于一个模块；模块删除后置空，不影响事项本身。
 */
export const projectModules = pgTable(
  "project_modules",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** 自引用：父模块；仍有子模块时禁止直接删除，避免子模块被静默提升为顶层。 */
    parentId: uuid("parent_id").references((): AnyPgColumn => projectModules.id, {
      onDelete: "no action",
    }),
    name: varchar("name", { length: 64 }).notNull(),
    description: text("description"),
    /** 模块负责人，可为空。 */
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // 顶层模块按项目唯一；子模块按“项目 + 父模块”唯一，允许不同父模块下同名
    uniqueIndex("project_modules_project_root_name_key")
      .on(table.projectId, table.name)
      .where(sql`${table.parentId} is null`),
    uniqueIndex("project_modules_project_parent_name_key")
      .on(table.projectId, table.parentId, table.name)
      .where(sql`${table.parentId} is not null`),
    index("project_modules_project_id_idx").on(table.projectId),
    index("project_modules_parent_id_idx").on(table.parentId),
    index("project_modules_owner_id_idx").on(table.ownerId),
    check(
      "project_modules_parent_check",
      sql`${table.parentId} is null or ${table.parentId} <> ${table.id}`,
    ),
  ],
)

export type ProjectModuleRow = typeof projectModules.$inferSelect
export type NewProjectModuleRow = typeof projectModules.$inferInsert
