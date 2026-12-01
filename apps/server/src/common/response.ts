import { t, type TSchema } from "elysia"

/** 统一成功响应外壳：控制器只返回业务数据，`success: true` 的字面量类型由这里保证。 */
export const ok = <T>(data: T): { success: true; data: T } => ({ success: true, data })

/** 统一成功响应 schema，避免各模块重复书写 { success, data } 包装。 */
export const okSchema = <T extends TSchema>(data: T) =>
  t.Object({ success: t.Literal(true), data })
