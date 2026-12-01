import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  // 只读取统一出口，避免 index.ts 与各领域文件被重复加载同一批表
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/gongwei",
  },
})
