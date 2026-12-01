import type { Component } from "vue";
import {
  Bug,
  CircleDot,
  FileText,
  FlaskConical,
  PenTool,
  SquareCheck,
  Target,
} from "lucide-vue-next";
import type {
  Activity,
  Member,
  ProjectRole,
  ProjectStatus,
  ProjectVisibility,
  ReleaseStatus,
  SprintStatus,
  WorkItemPriority,
  WorkItemStatusCategory,
} from "@/api/types";

export const projectStatusMeta: Record<ProjectStatus, { label: string; color: string }> = {
  planning: { label: "规划中", color: "#64748b" },
  active: { label: "进行中", color: "#16a34a" },
  paused: { label: "已暂停", color: "#d97706" },
  completed: { label: "已完成", color: "#2563eb" },
  archived: { label: "已归档", color: "#94a3b8" },
};

export const projectStatusOptions = Object.entries(projectStatusMeta).map(([value, meta]) => ({
  value: value as ProjectStatus,
  ...meta,
}));

export const visibilityLabels: Record<ProjectVisibility, string> = {
  private: "仅成员可见",
  public: "登录用户可见",
};

export const projectRoleLabels: Record<ProjectRole, string> = {
  owner: "负责人",
  admin: "管理员",
  member: "成员",
  viewer: "只读",
};

export const memberRoleOptions: { value: Exclude<ProjectRole, "owner">; label: string }[] = [
  { value: "admin", label: "管理员" },
  { value: "member", label: "成员" },
  { value: "viewer", label: "只读" },
];

export const priorityMeta: Record<WorkItemPriority, { label: string; class: string }> = {
  urgent: { label: "紧急", class: "bg-priority-high text-priority-high-foreground" },
  high: { label: "高", class: "bg-priority-high text-priority-high-foreground" },
  medium: { label: "中", class: "bg-priority-normal text-priority-normal-foreground" },
  low: { label: "低", class: "bg-priority-low text-priority-low-foreground" },
};

export const priorityOptions = (Object.keys(priorityMeta) as WorkItemPriority[]).map((value) => ({
  value,
  ...priorityMeta[value],
}));

export const statusCategoryLabels: Record<WorkItemStatusCategory, string> = {
  todo: "未开始",
  in_progress: "进行中",
  done: "已完成",
  closed: "已关闭",
};

export const sprintStatusMeta: Record<SprintStatus, { label: string; color: string }> = {
  planned: { label: "未开始", color: "#64748b" },
  active: { label: "进行中", color: "#16a34a" },
  completed: { label: "已完成", color: "#2563eb" },
};

export const releaseStatusMeta: Record<ReleaseStatus, { label: string; color: string }> = {
  unreleased: { label: "未发布", color: "#64748b" },
  released: { label: "已发布", color: "#16a34a" },
  archived: { label: "已归档", color: "#94a3b8" },
};

const typeIcons: Record<string, Component> = {
  "file-text": FileText,
  "pen-tool": PenTool,
  "check-square": SquareCheck,
  "square-check": SquareCheck,
  bug: Bug,
  "flask-conical": FlaskConical,
  target: Target,
};

export function typeIcon(name: string | null): Component {
  return (name && typeIcons[name]) || CircleDot;
}

/** 后端返回 #rrggbb，用透明度拼出与主题协调的标签底色。 */
export function pillStyle(color: string): Record<string, string> {
  return {
    color,
    backgroundColor: `${color}14`,
    borderColor: `${color}33`,
  };
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = value.slice(0, 10);
  return date.replace(/-/g, "/");
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function relativeTime(value: string): string {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return "";
  const diff = Date.now() - time;
  const minute = 60_000;
  if (diff < minute) return "刚刚";
  if (diff < 60 * minute) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < 24 * 60 * minute) return `${Math.floor(diff / (60 * minute))} 小时前`;
  if (diff < 7 * 24 * 60 * minute) return `${Math.floor(diff / (24 * 60 * minute))} 天前`;
  return formatDate(value);
}

export function todayString(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export type DueState = "none" | "overdue" | "today" | "normal";

export function dueState(dueDate: string | null): DueState {
  if (!dueDate) return "none";
  const today = todayString();
  const date = dueDate.slice(0, 10);
  if (date < today) return "overdue";
  if (date === today) return "today";
  return "normal";
}

export function initials(name: string): string {
  const value = name.trim();
  if (!value) return "?";
  return value.slice(0, 1).toUpperCase();
}

export function memberName(member: Member): string {
  return member.displayName ?? member.username;
}

export function canManageProject(role: ProjectRole | null, isAdmin: boolean): boolean {
  return isAdmin || role === "owner" || role === "admin";
}

export function canWriteProject(role: ProjectRole | null, isAdmin: boolean): boolean {
  return isAdmin || role === "owner" || role === "admin" || role === "member";
}

const fieldLabels: Record<string, string> = {
  typeId: "类型",
  title: "标题",
  description: "描述",
  priority: "优先级",
  sprintId: "迭代",
  releaseId: "版本",
  moduleId: "模块",
  parentId: "父项",
  startDate: "开始日期",
  dueDate: "截止日期",
  estimateHours: "预估工时",
  assigneeId: "负责人",
  labelIds: "标签",
};

export function activityText(activity: Activity): string {
  switch (activity.action) {
    case "created":
      return "创建了工作项";
    case "deleted":
      return "删除了工作项";
    case "status_changed":
      return `状态从「${activity.fromValue ?? "—"}」变为「${activity.toValue ?? "—"}」`;
    case "assignee_changed":
      return `负责人从「${activity.fromValue ?? "未分配"}」变为「${activity.toValue ?? "未分配"}」`;
    case "labels_changed":
      return "调整了标签";
    case "field_changed":
      return `${fieldLabels[activity.field ?? ""] ?? activity.field ?? "字段"}：${
        activity.fromValue ?? "空"
      } → ${activity.toValue ?? "空"}`;
    default:
      return activity.action;
  }
}
