import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { newId } from "../../common/id"
import { workItems } from "./work-items"
import { users } from "./users"

/** 工作项协作数据：评论、附件、动态、关注者、关联关系。 */

export const WORK_ITEM_RELATION_TYPES = ["relates", "blocks", "duplicates", "clones"] as const

export const workItemComments = pgTable(
  "work_item_comments",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    workItemId: uuid("work_item_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    /** 自引用：评论的回复。 */
    parentId: uuid("parent_id").references((): AnyPgColumn => workItemComments.id, {
      onDelete: "set null",
    }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("work_item_comments_work_item_created_idx").on(table.workItemId, table.createdAt),
    index("work_item_comments_parent_id_idx").on(table.parentId),
  ],
)

export const workItemAttachments = pgTable(
  "work_item_attachments",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    workItemId: uuid("work_item_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    uploaderId: uuid("uploader_id").references(() => users.id, { onDelete: "set null" }),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    fileSize: integer("file_size").notNull(),
    mimeType: varchar("mime_type", { length: 128 }),
    /** 对象存储 / 本地存储的键，由上传服务写入。 */
    storageKey: text("storage_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("work_item_attachments_work_item_id_idx").on(table.workItemId),
    check("work_item_attachments_file_size_check", sql`${table.fileSize} >= 0`),
  ],
)

/** 工作项动态 / 变更历史，供详情页时间线使用。 */
export const workItemActivities = pgTable(
  "work_item_activities",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    workItemId: uuid("work_item_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    /** created / updated / deleted / status_changed / assignee_changed / commented ... */
    action: varchar("action", { length: 32 }).notNull(),
    field: varchar("field", { length: 64 }),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("work_item_activities_work_item_created_idx").on(table.workItemId, table.createdAt),
    index("work_item_activities_actor_id_idx").on(table.actorId),
  ],
)

export const workItemWatchers = pgTable(
  "work_item_watchers",
  {
    workItemId: uuid("work_item_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workItemId, table.userId] }),
    index("work_item_watchers_user_id_idx").on(table.userId),
  ],
)

/** 工作项关联：关联 / 阻塞 / 重复 / 克隆。 */
export const workItemRelations = pgTable(
  "work_item_relations",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    targetId: uuid("target_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    type: text("type", { enum: WORK_ITEM_RELATION_TYPES }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("work_item_relations_source_target_type_key").on(
      table.sourceId,
      table.targetId,
      table.type,
    ),
    index("work_item_relations_target_id_idx").on(table.targetId),
    check("work_item_relations_no_self_check", sql`${table.sourceId} <> ${table.targetId}`),
    check(
      "work_item_relations_type_check",
      sql`${table.type} in ('relates', 'blocks', 'duplicates', 'clones')`,
    ),
  ],
)

export type WorkItemCommentRow = typeof workItemComments.$inferSelect
export type WorkItemAttachmentRow = typeof workItemAttachments.$inferSelect
export type WorkItemActivityRow = typeof workItemActivities.$inferSelect
