import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import { HttpError } from "../common/http-error"

let pool: Pool | null = null
let db: NodePgDatabase | null = null

export function getConnectionString(): string | undefined {
  return process.env.DATABASE_URL
}

export function getPool(): Pool {
  if (!pool) {
    const connectionString = getConnectionString()
    if (!connectionString) {
      throw new HttpError(
        503,
        "DATABASE_NOT_CONFIGURED",
        "服务未配置 DATABASE_URL，无法访问数据库",
      )
    }
    pool = new Pool({ connectionString, max: 10 })
  }
  return pool
}

export function getDb(): NodePgDatabase {
  if (!db) db = drizzle({ client: getPool() })
  return db
}
