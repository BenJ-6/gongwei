import type { Project, ProjectModule, WorkItem } from "@/api/types";
import type { Row } from "write-excel-file/browser";
import { MAX_CELL_LENGTH, saveXlsx } from "@/lib/xlsx";

export interface WorkItemExportInput {
  project: Project;
  /** 当前视图名称，用作工作表名与文件名。 */
  title: string;
  items: WorkItem[];
  modules: ProjectModule[];
}

const HEADERS = ["模块", "编号", "标题", "内容"];
const WIDTHS = [26, 12, 40, 78];

/** 内容列按 74 个半角字符宽估算换行行数，避免长描述被裁掉。 */
const CONTENT_WIDTH = 74;
const MAX_ROW_HEIGHT = 400;

interface ModuleGroup {
  label: string;
  items: WorkItem[];
}

function text(value: string | null | undefined): string {
  return value ? value.slice(0, MAX_CELL_LENGTH) : "";
}

function contentHeight(value: string): number {
  if (!value) return 18;
  let lines = 0;
  for (const paragraph of value.split(/\r?\n/)) {
    const units = Array.from(paragraph).reduce(
      (total, char) => total + (/[\x00-\xff]/.test(char) ? 1 : 2),
      0,
    );
    lines += Math.max(1, Math.ceil(units / CONTENT_WIDTH));
  }
  return Math.min(MAX_ROW_HEIGHT, Math.max(18, lines * 14 + 4));
}

/** 按模块层级分组，顺序与树形视图一致：启用模块 → 已归档模块 → 未分配。 */
function groupByModule(modules: ProjectModule[], items: WorkItem[]): ModuleGroup[] {
  const children = new Map<string | null, ProjectModule[]>();
  for (const module of modules) {
    const siblings = children.get(module.parentId) ?? [];
    siblings.push(module);
    children.set(module.parentId, siblings);
  }

  const labels = new Map<string, string>();
  const order: string[] = [];
  const visited = new Set<string>();
  function walk(parent: string | null, prefix: string): void {
    for (const module of children.get(parent) ?? []) {
      if (visited.has(module.id)) continue;
      visited.add(module.id);
      const path = prefix ? `${prefix} / ${module.name}` : module.name;
      labels.set(module.id, path);
      order.push(module.id);
      walk(module.id, path);
    }
  }
  walk(null, "");

  const unassigned: WorkItem[] = [];
  const buckets = new Map<string, WorkItem[]>();
  for (const item of items) {
    if (!item.moduleId || !labels.has(item.moduleId)) {
      unassigned.push(item);
      continue;
    }
    const bucket = buckets.get(item.moduleId) ?? [];
    bucket.push(item);
    buckets.set(item.moduleId, bucket);
  }

  const groups: ModuleGroup[] = [];
  const archived: ModuleGroup[] = [];
  for (const id of order) {
    const entries = buckets.get(id);
    if (!entries?.length) continue;
    const module = modules.find((entry) => entry.id === id);
    const label = module?.isArchived ? `${labels.get(id)}（已归档）` : labels.get(id)!;
    (module?.isArchived ? archived : groups).push({ label, items: entries });
  }
  groups.push(...archived);
  if (unassigned.length) groups.push({ label: "未分配模块", items: unassigned });
  return groups;
}

function headerRow(): Row {
  return HEADERS.map((label) => ({
    value: label,
    fontWeight: "bold" as const,
    backgroundColor: "#E9EEF5",
    alignVertical: "center" as const,
    height: 22,
  }));
}

function itemRow(item: WorkItem, moduleLabel: string | null, moduleCount = 1): Row {
  const content = text(item.description);
  return [
    moduleLabel
      ? {
          value: moduleLabel,
          rowSpan: moduleCount,
          fontWeight: "bold" as const,
          alignVertical: "center" as const,
        }
      : null,
    { value: item.key },
    { value: item.title },
    { value: content, wrap: true, alignVertical: "top" as const, height: contentHeight(content) },
  ];
}

function fileName(title: string, projectKey: string): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("") + `-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
  return `${projectKey}-${title}-${stamp}.xlsx`;
}

/** 把当前筛选结果按模块分类导出为 xlsx；用户取消保存时返回 false。 */
export async function exportWorkItems(input: WorkItemExportInput): Promise<boolean> {
  const rows: Row[] = [headerRow()];
  for (const group of groupByModule(input.modules, input.items)) {
    group.items.forEach((item, index) => {
      rows.push(itemRow(item, index === 0 ? group.label : null, group.items.length));
    });
  }

  return saveXlsx(fileName(input.title, input.project.key), {
    name: input.title,
    rows,
    widths: WIDTHS,
  });
}
