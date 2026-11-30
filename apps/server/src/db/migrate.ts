import { existsSync } from "node:fs"
import { join } from "node:path"
import { migrate as drizzleMigrate } from "drizzle-orm/node-postgres/migrator"
import { getDb } from "./index"

function resolveMigrationsFolder(): string {
  const candidates = [
    join(import.meta.dir, "../../drizzle"), // 源码运行：src/db/migrate.ts
    join(import.meta.dir, "../drizzle"), // 构建后运行：dist/index.js
  ]
  const folder = candidates.find((path) => existsSync(path))
  if (!folder) throw new Error("找不到 drizzle 迁移目录，请确认 apps/server/drizzle 存在")
  return folder
}

/** 执行版本化迁移：启动时自动调用，也可以用 bun run db:migrate 单独执行。 */
export async function migrate(): Promise<void> {
  const folder = resolveMigrationsFolder()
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
