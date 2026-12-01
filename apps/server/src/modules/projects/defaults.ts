/**
 * 新建项目时灌入的默认配置。
 *
 * 面向研发 + UI + 测试 + 领导的混合团队：词都是日常用语，不引入 Jira 概念。
 * 这些只是初始数据，项目创建后可以随意改名、增删。
 */

export type WorkItemStatusCategory = "todo" | "in_progress" | "done" | "closed"

export interface DefaultStatus {
  name: string
  category: WorkItemStatusCategory
  color: string
  sortOrder: number
}

/** 新事项的默认状态名，用于给每种类型标记默认状态。 */
export const DEFAULT_STATUS_NAME = "待处理"

export const DEFAULT_STATUSES: readonly DefaultStatus[] = [
  { name: "待处理", category: "todo", color: "#94a3b8", sortOrder: 10 },
  { name: "进行中", category: "in_progress", color: "#3b82f6", sortOrder: 20 },
  { name: "待验收", category: "in_progress", color: "#f59e0b", sortOrder: 30 },
  { name: "已完成", category: "done", color: "#22c55e", sortOrder: 40 },
  { name: "已关闭", category: "closed", color: "#64748b", sortOrder: 50 },
]

export interface DefaultType {
  name: string
  /** lucide 图标名，前端直接按名称渲染。 */
  icon: string
  color: string
  sortOrder: number
}

export const DEFAULT_TYPES: readonly DefaultType[] = [
  { name: "需求", icon: "file-text", color: "#3b82f6", sortOrder: 10 },
  { name: "设计", icon: "pen-tool", color: "#a855f7", sortOrder: 20 },
  { name: "任务", icon: "check-square", color: "#22c55e", sortOrder: 30 },
  { name: "问题", icon: "bug", color: "#ef4444", sortOrder: 40 },
  { name: "测试", icon: "flask-conical", color: "#f59e0b", sortOrder: 50 },
  { name: "目标", icon: "target", color: "#0ea5e9", sortOrder: 60 },
]
