import { existsSync } from "node:fs"
import { join } from "node:path"
import { readMigrationFiles } from "drizzle-orm/migrator"
import { migrate as drizzleMigrate } from "drizzle-orm/node-postgres/migrator"
import { getDb, getPool } from "./index"

function resolveMigrationsFolder(): string {
  const candidates = [
    join(import.meta.dir, "../../drizzle"), // 源码运行：src/db/migrate.ts
    join(import.meta.dir, "../drizzle"), // 构建后运行：dist/index.js
  ]
  const folder = candidates.find((path) => existsSync(join(path, "meta", "_journal.json")))
  if (!folder) throw new Error("找不到 drizzle 迁移目录，请确认 apps/server/drizzle 存在")
  return folder
}

/** 旧版手写 SQL 建过的库没有迁移记录，把初始迁移标记为已应用，避免重建表。 */
async function baselineLegacyDatabase(folder: string): Promise<void> {
  const pool = getPool()
  const legacy = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = current_schema() AND table_name = 'users'
     ) AS exists`,
  )
  if (!legacy.rows[0]?.exists) return

  await pool.query("CREATE SCHEMA IF NOT EXISTS drizzle")
  await pool.query(
    `CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
       id SERIAL PRIMARY KEY,
       hash text NOT NULL,
       created_at bigint
     )`,
  )

  const applied = await pool.query("SELECT 1 FROM drizzle.__drizzle_migrations LIMIT 1")
  if ((applied.rowCount ?? 0) > 0) return

  const initial = readMigrationFiles({ migrationsFolder: folder })[0]
  if (!initial) return
  await pool.query(
    `INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ($1, $2)`,
    [initial.hash, initial.folderMillis],
  )
}

/** 执行版本化迁移：启动时自动调用，也可以用 bun run db:migrate 单独执行。 */
export async function migrate(): Promise<void> {
  const folder = resolveMigrationsFolder()
  await baselineLegacyDatabase(folder)
  await drizzleMigrate(getDb(), { migrationsFolder: folder })
}

if (import.meta.main) {
  try {
    await migrate()
    console.info("数据库迁移已就绪")
    process.exit(0)
  } catch (error) {
    console.error("数据库迁移失败:", error)
    process.exit(1)
  }
}
