import { Bug, CalendarRange, ClipboardList, FileText, FolderTree, ListChecks, Settings2 } from "lucide-vue-next";
import type { WorkItemConfigStatus, WorkItemTypeStatus } from "@/api/types";

export type WorkspaceArea = "work" | "requirements" | "defects" | "docs" | "sprints" | "settings" | "history";
export type RecordArea = "requirements" | "defects" | "docs";

export const workspaceNavigation = [
  { id: "work", label: "我的工作", icon: ClipboardList },
  { id: "requirements", label: "需求", icon: ListChecks },
  { id: "defects", label: "缺陷", icon: Bug },
  { id: "docs", label: "文档", icon: FileText },
  { id: "sprints", label: "迭代", icon: CalendarRange },
  { id: "settings", label: "项目设置", icon: Settings2 },
] as const;

export const historyArea = { id: "history", label: "历史事项", icon: FolderTree } as const;

export const recordActions: Record<RecordArea, string> = {
  requirements: "新建需求",
  defects: "登记缺陷",
  docs: "新建文档",
};

export function recordArea(name: string): RecordArea | undefined {
  if (name === "需求") return "requirements";
  if (name === "缺陷" || name === "问题") return "defects";
  if (name === "文档") return "docs";
}

export const isReview = (status: { name: string }): boolean => status.name === "待验收";

export function reviewReplacement<T extends WorkItemConfigStatus | WorkItemTypeStatus>(statuses: readonly T[]): T | undefined {
  const available = statuses.filter((status) => !isReview(status));
  return available.find((status) => status.name === "进行中") ??
    available.find((status) => status.category === "in_progress") ??
    available.find((status) => status.category === "todo");
}
