# Tauri + Vue + TypeScript

This template should help get you started developing with Vue 3 and TypeScript in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

## 目录结构

- `apps/desktop`：Tauri + Vue 桌面应用，发版版本号也在这里的 `package.json`。
- `apps/server`：Elysia 后端，包含 REST 接口和内置的 MCP 端点（`/mcp`）。
- `apps/admin`：Vue + Vite 后台管理系统（用户管理）。
- `scripts`：版本同步与发版脚本，始终在仓库根目录运行。

## 桌面端

`apps/desktop` 以本地优先：待办与便签保存在本机 SQLite，**无需登录**即可使用。项目协作是可选的，登录后从后端读取项目、工作项、迭代、版本、成员与标签数据，包含项目列表、项目详情（看板/列表/筛选）、工作项编辑与活动记录、迭代与版本管理、成员与项目设置。

账号由 `apps/admin` 后台管理系统创建，桌面端只提供登录入口，不提供注册、用户管理与其它管理员功能；未登录访问「项目」时会提示登录。

```bash
bun run dev:server   # 先启动后端，默认 3000 端口
bun run dev          # 启动桌面端 Vite，默认 http://localhost:1420
```

默认连接 `http://localhost:3000`，可在登录弹窗的「服务器」或「系统设置 → 服务器与账号」中修改。桌面端 WebView 与 Vite 页面都属于跨域请求，后端 `apps/server/src/index.ts` 已统一放行 `Authorization` 头与常用方法的 CORS 预检。

## 后台管理系统

`apps/admin` 使用后端现有的认证与用户管理接口，当前包含登录、首个管理员注册、用户列表（搜索/角色/状态筛选、分页）、创建/编辑用户、启停用户、删除用户和修改密码。非管理员登录后可只读查看用户列表。

```bash
bun run dev:server   # 先启动后端，默认 3000 端口
bun run dev:admin    # 启动后台，默认 http://localhost:1421
```

开发环境下 `/api` 请求由 Vite 代理到 `http://localhost:3000`；部署到其他地址时设置 `VITE_API_BASE_URL`（必须是完整的 origin，例如 `https://api.example.com`），构建产物为纯静态文件。首次部署后在登录页使用「注册管理员」创建第一个账号，之后注册通道自动关闭。

管理端通过 Eden Treaty 引用后端导出的 `App` 类型，请求体、查询参数与响应均由后端路由推导：后端修改 schema 后，运行 `bun run typecheck:admin` 即可发现前端需要同步的地方。`apps/admin/tsconfig.json` 将 `elysia` 指向后端安装副本，避免 monorepo 中多份 Elysia 声明导致类型不兼容。

UI 使用桌面端同款 shadcn-vue 组件（`Button`、`Input`、`Badge`、`Select`、`Dialog` 等，基于 reka-ui），组件配置在 `apps/admin/components.json`，需要新增组件时在 `apps/admin` 下运行 `bun run ui:add <组件名> -y`。生成代码已统一为工作区约定：`cn` 来自 `@/lib/utils`，图标来自 `lucide-vue-next`，不额外引入 Google Fonts。

## 后端接口

用户管理与认证接口文档由后端自动生成。启动后端后访问 `http://localhost:3000/openapi` 查看交互式文档，OpenAPI 规范位于 `/openapi/json`。

后端数据库使用 drizzle-kit 版本化迁移，表结构定义在 `apps/server/src/db/schema/`（按领域拆分为多个文件，`index.ts` 为统一出口），迁移文件在 `apps/server/drizzle/`。新增表时放到对应领域文件并在 `index.ts` 补充导出，`drizzle.config.ts` 只读取该出口文件，无需改动。改表结构后按以下流程操作：

```bash
cd apps/server
bun run db:generate   # 根据 schema 变更生成新的迁移 SQL
bun run db:migrate    # 应用迁移（服务启动时也会自动应用）
```

## AI 接入（MCP）

后端直接提供 MCP 端点 `/mcp`（Streamable HTTP，无状态）。AI 客户端不需要安装 Bun，也不会额外起进程，填一个地址和令牌即可。

1. 在桌面端点击左下角的账号卡片，打开「我的账号 → API 令牌」创建长期令牌，明文只返回一次。
2. 在 AI 客户端配置：

```json
{
  "mcpServers": {
    "gongwei": {
      "type": "http",
      "url": "http://localhost:3000/mcp",
      "headers": { "Authorization": "Bearer gw_pat_xxx" }
    }
  }
}
```

其他用户把 `url` 换成服务器地址，并使用各自账号创建的令牌。权限仍按项目角色生效，`read` 令牌无法执行写操作；多人不要共用一个令牌，否则操作会全部记在同一人名下。

客户端字段名、可用工具和调试方式见 [apps/server/docs/mcp.md](apps/server/docs/mcp.md)。

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Vue - Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## 构建安装包

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY="私钥内容或私钥文件路径"
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD="私钥密码"
bun run tauri build
```

产物位于 `apps/desktop/src-tauri/target/release/bundle/`，只产出 NSIS（`bundle.targets` 为 `["nsis"]`），因为应用内更新以 NSIS 安装器为更新载体。

由于开启了 `bundle.createUpdaterArtifacts`，构建时会同时生成 `.exe.sig` 签名文件；**未提供签名私钥时构建会直接失败**。

## 应用内更新

入口在侧边栏左下的「关于」面板：显示当前版本，并提供「检查更新 → 下载更新 → 立即重启安装」的完整流程。应用启动 4 秒后会静默检查一次，有新版本时「关于」右上角出现一个小圆点。

### 密钥

本项目使用**个人通用的 Tauri 更新签名密钥**（多个 Tauri 项目共用同一把，不绑定具体项目）：

- 私钥：`C:\Users\Ben\.tauri\ben-tauri.key`（请离线备份，**不要提交到仓库**；丢失后已安装的用户将无法再收到更新）
- 公钥：这把密钥的公钥，已写入 [tauri.conf.json](apps/desktop/src-tauri/tauri.conf.json) 的 `plugins.updater.pubkey`

本地构建时指向这把私钥：

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY="$env:USERPROFILE\.tauri\ben-tauri.key"
bun run tauri build
```

重新生成密钥（必须在首次发布前完成，之后更换会导致已安装用户收不到更新）：

```powershell
bun tauri signer generate -w $env:USERPROFILE\.tauri\ben-tauri.key
```

生成后把 `.pub` 文件的内容整段填入 `plugins.updater.pubkey`（不能填文件路径），所有使用这把密钥的项目都要同步更新公钥。

### GitHub 首次配置

在仓库 Settings → Environments 新建环境 `release`：

- Required reviewers 勾选自己，Deployment branches and tags 选 “Selected branches and tags” 并添加 **Tag** 规则 `v*`（下拉框注意切到 Tag，不要选 Branch）。
- 在该环境下添加 Secrets：`TAURI_SIGNING_PRIVATE_KEY`（个人通用签名密钥的私钥文件全文）、`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`（该密钥无密码，可省略）。

> 密钥放在 Environment secrets 而不是 Repository secrets，是为了让发布必须经过审批，其他 workflow 也读不到私钥。

## 发布

推送 `v*` 标签后，[release.yml](.github/workflows/release.yml) 会在 `windows-latest` 上构建安装包并创建**草稿** Release。

```powershell
# 1. 同步版本号 → 校验 → 类型检查 + cargo test → 本地提交
bun run release:bump          # 默认 patch：0.1.0 → 0.1.1
bun run release:bump minor    # 0.1.1 → 0.2.0
bun run release:bump 0.2.3    # 指定版本

# 2. 校验版本号与标签一致 → 打标签 → 推送，触发流水线
bun run release:tag
```

- `release:bump` 要求工作区干净，同步四处版本号（`apps/desktop/package.json`、`Cargo.toml`、`Cargo.lock`、`tauri.conf.json`），提交信息为 `chore: release vX.Y.Z`。
- `release:tag` 从 `apps/desktop/package.json` 推导标签，校验三处版本号一致且标签未被占用，然后推送分支与标签。
- 常用选项：`--dry-run` 预览、`-y` 跳过确认；`release:bump` 支持 `--no-test`，`release:tag` 支持 `--no-push`。

手动发版：把三处版本号改成同一个版本 → `bun run version:check` → `git tag v0.1.1 && git push origin v0.1.1`。

推送后到 Actions 页面审批环境部署，构建完成再到 Releases 页面把草稿 Release **手动发布**（不发布的话客户端拿不到更新）。

### 注意事项

- 产物名中的中文会被 GitHub 改名，因此 [release.yml](.github/workflows/release.yml) 用 `releaseAssetNamePattern: "[mainBinaryName]_[version]_[arch][setup][ext]"` 生成 ASCII 资产名，如 `gongwei_0.1.1_x64-setup.exe`。
- 流水线使用 `tauri-action@v1`：v0 会用 ASCII 化后的资产名反查下载地址，遇到中文产物名会匹配失败，`latest.json` 不会生成。
- 已安装用户依靠 Release 中的 `latest.json` 与 `.exe.sig` 更新，因此每次发布都要保留这两个资产。
- 仅支持由 NSIS 安装的实例；便携版或浏览器预览无法使用应用内更新。

