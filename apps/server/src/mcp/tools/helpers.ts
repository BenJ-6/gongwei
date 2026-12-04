import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js"
import { z } from "zod"
import { GongweiApiError } from "../client"

export interface ToolResponse {
  content: Array<{ type: "text"; text: string }>
  isError?: boolean
  [key: string]: unknown
}

/**
 * 注册工具的薄封装。
 *
 * SDK 原生的重载会把每个 zod raw shape 展开成深层条件类型，
 * 参数较多的工具会触发 TS2589；这里改用 z.infer 推导，保持参数类型不变。
 */
export function addTool<Args extends z.ZodRawShape>(
  server: McpServer,
  name: string,
  config: {
    title: string
    description: string
    inputSchema: Args
    annotations?: ToolAnnotations
  },
  handler: (args: z.infer<z.ZodObject<Args>>) => Promise<ToolResponse>,
): void {
  // 参数类型已由本函数约束，这里跳过 SDK 的条件类型推导。
  server.registerTool(name, config as never, handler as never)
}

export function text(value: string): ToolResponse {
  return { content: [{ type: "text", text: value }] }
}

function describeError(error: GongweiApiError): string {
  const head = `操作失败（${error.code}${error.status ? `，HTTP ${error.status}` : ""}）：${error.message}`
  switch (error.status) {
    case 401:
      return `${head}\n提示：MCP 客户端里的 Authorization 头无效、已过期或已被撤销，请到客户端「我的账号 → API 令牌」重新创建并更新配置。`
    case 403:
      return `${head}\n提示：当前账号在该项目中的角色不足，或令牌是只读（read）令牌。`
    case 404:
      return `${head}\n提示：目标不存在，请先用 list_projects / list_work_items 确认标识。`
    case 409:
      return `${head}\n提示：存在重复或关联数据，请调整后重试。`
    case 422:
      return `${head}\n提示：参数不合法，请对照工具描述里的取值范围。`
    default:
      return head
  }
}

/** 统一把异常转成模型可读的文本，避免整个 MCP 会话因一次失败中断。 */
export async function run(action: () => Promise<string>): Promise<ToolResponse> {
  try {
    return text(await action())
  } catch (error) {
    if (error instanceof GongweiApiError) {
      return { content: [{ type: "text", text: describeError(error) }], isError: true }
    }
    const message = error instanceof Error ? error.message : String(error)
    return { content: [{ type: "text", text: `操作失败：${message}` }], isError: true }
  }
}

/** 未提供任何字段时给出统一错误。 */
export function assertPatch(patch: Record<string, unknown>, entity: string): void {
  if (Object.keys(patch).length === 0) {
    throw new Error(`没有需要修改的${entity}字段，请至少提供一个参数`)
  }
}
