import { sql } from "drizzle-orm"
import {
  check,
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"
import { newId } from "../../common/id"
import { workItems } from "./work-items"
import { users } from "./users"

/** 工时登记：工作项的实际工时按人按日记录，汇总后与预估工时对比。 */
export const worklogs = pgTable(
  "worklogs",
  {
    id: uuid("id").primaryKey().$defaultFn(newId),
    workItemId: uuid("work_item_id")
      .notNull()
      .references(() => workItems.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    /** 本次登记的工时（小时），保留两位小数。 */
    hours: numeric("hours", { precision: 6, scale: 2 }).notNull(),
    workDate: date("work_date").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("worklogs_work_item_date_idx").on(table.workItemId, table.workDate),
    index("worklogs_user_date_idx").on(table.userId, table.workDate),
    check("worklogs_hours_check", sql`${table.hours} > 0`),
  ],
)

export type WorklogRow = typeof worklogs.$inferSelect
