/**
 * 新建项目时灌入的默认配置。
 *
 * 使用项目管理工作台的默认事项类型和流程。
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
export const REVIEW_STATUS_NAME = "待验收"

export const DEFAULT_STATUSES: readonly DefaultStatus[] = [
  { name: "待处理", category: "todo", color: "#94a3b8", sortOrder: 10 },
  { name: "进行中", category: "in_progress", color: "#3b82f6", sortOrder: 20 },
  { name: REVIEW_STATUS_NAME, category: "in_progress", color: "#f59e0b", sortOrder: 30 },
  { name: "已完成", category: "done", color: "#22c55e", sortOrder: 40 },
  { name: "已关闭", category: "closed", color: "#64748b", sortOrder: 50 },
]

export interface DefaultType {
  name: string
  /** lucide 图标名，前端直接按名称渲染。 */
  icon: string
  color: string
  sortOrder: number
  acceptsReview?: boolean
}

export const DEFAULT_TYPES: readonly DefaultType[] = [
  { name: "需求", icon: "file-text", color: "#3b82f6", sortOrder: 10 },
  { name: "缺陷", icon: "bug", color: "#ef4444", sortOrder: 20, acceptsReview: true },
  { name: "文档", icon: "file-text", color: "#a855f7", sortOrder: 30, acceptsReview: true },
]
