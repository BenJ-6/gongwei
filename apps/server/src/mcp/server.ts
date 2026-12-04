import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { McpApi } from "./client"
import { registerModuleTools } from "./tools/modules"
import { registerProjectTools } from "./tools/projects"
import { registerWorkItemTools } from "./tools/work-items"

export const SERVER_NAME = "gongwei"
export const SERVER_VERSION = "0.1.0"

/** 传输无关的 MCP 服务实例：HTTP 端点按请求创建，工具定义只在这里注册一次。 */
export function createMcpServer(client: McpApi): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    title: "工位项目管理",
    version: SERVER_VERSION,
  })

  registerProjectTools(server, client)
  registerModuleTools(server, client)
  registerWorkItemTools(server, client)

  return server
}
