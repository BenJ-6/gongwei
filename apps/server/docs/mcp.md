# MCP 接入

后端内置 MCP 端点，AI 客户端直接连服务器，不需要本地 Bun 或额外进程。

- 地址：`http(s)://<服务器地址>/mcp`
- 传输：Streamable HTTP，无状态（不生成 sessionId）
- 鉴权：请求头 `Authorization: Bearer <令牌>`
- 响应：工具调用返回 JSON（`enableJsonResponse`），不维持 SSE 连接

## 1. 创建令牌

在桌面端点击左下角的账号卡片，打开「我的账号 → API 令牌」创建：

- `读写`：可以浏览、创建和修改项目/模块/需求
- `只读`：只能查询，写操作由服务端拒绝（`403 TOKEN_READ_ONLY`）

明文只在创建时返回一次。也可以用接口创建：

```bash
# 登录拿会话令牌
curl -X POST http://localhost:3000/api/auth/login \
  -H "content-type: application/json" \
  -d '{"account":"admin","password":"你的密码"}'

# 创建长期令牌
curl -X POST http://localhost:3000/api/auth/tokens \
  -H "authorization: Bearer <上一步的 token>" \
  -H "content-type: application/json" \
  -d '{"name":"Claude Desktop","scope":"write"}'
```

## 2. 客户端配置

```json
{
  "mcpServers": {
    "gongwei": {
      "type": "http",
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer gw_pat_xxx"
      }
    }
  }
}
```

不同客户端对 `type` 的写法略有差异（`http` / `streamableHttp` / `streamable-http`），字段名基本一致；也有客户端把 `headers` 放在 `requestInit` 或类似字段下，以其文档为准。

每个用户使用自己账号创建的令牌：

- 权限由项目角色决定：管理员可操作全部项目，普通用户只能操作自己参与的项目
- 令牌可随时撤销，撤销后立即失效
- 不要多人共用一个令牌，操作记录会全部归属令牌所属账号

## 3. 可用工具

| 分组 | 工具 |
| --- | --- |
| 身份 | `whoami` |
| 项目 | `list_projects`、`get_project`、`create_project`、`update_project` |
| 成员 | `list_project_members`、`add_project_member`、`update_project_member`、`remove_project_member` |
| 模块 | `list_modules`、`create_module`、`update_module`、`delete_module` |
| 工作项 | `list_work_items`、`get_work_item`、`create_work_item`、`update_work_item`、`delete_work_item`、`create_label` |
| 迭代/版本 | `list_sprints`、`list_releases` |

约定：

- 项目参数接受项目标识（`GW`）或 UUID
- 工作项参数接受 `GW-128`、`128` 或 UUID
- 类型、状态、负责人、模块、标签都可以直接填中文名称
- 创建前先调用 `get_project`，一次拿到模块树、成员、类型与状态

## 4. 调试

```bash
# 握手
curl -X POST http://localhost:3000/mcp \
  -H "authorization: Bearer gw_pat_xxx" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1.0"}}}'

# 列出工具
curl -X POST http://localhost:3000/mcp \
  -H "authorization: Bearer gw_pat_xxx" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'
```

也可以启动 MCP Inspector 后选择 Streamable HTTP 传输，填入上面的地址和 `Authorization` 头。

## 5. 部署注意

- 跨公网必须使用 HTTPS，否则令牌以明文传输
- 反向代理需要允许 `Authorization` 头，并支持 `/mcp` 的 POST（无状态，不需要粘性会话）
- 服务默认监听所有网卡；公网暴露前建议加网关限流和访问日志
- 实现位置：`apps/server/src/mcp/`，工具通过进程内 `app.handle` 回访同一套 REST 路由，鉴权和参数校验与桌面端一致
