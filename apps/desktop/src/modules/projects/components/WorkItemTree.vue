<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ChevronDown, ChevronRight, Folder } from "lucide-vue-next";
import type { ProjectModule, Sprint, WorkItem } from "@/api/types";
import { Button } from "@/components/ui/button";
import { formatDate, pillStyle, priorityMeta } from "../format";

export type TreeGrouping = "module" | "type" | "sprint";

const props = defineProps<{
  items: WorkItem[];
  modules: ProjectModule[];
  sprints: Sprint[];
  grouping: TreeGrouping;
  filterKey: string;
}>();
const emit = defineEmits<{ open: [item: WorkItem]; "update:grouping": [value: TreeGrouping] }>();

interface Group {
  key: string;
  label: string;
  count: number;
  items: WorkItem[];
  children: Map<string, Group>;
}

type Row =
  | { kind: "group"; key: string; depth: number; group: Group; expanded: boolean }
  | { kind: "item"; key: string; depth: number; item: WorkItem };

const modes = [
  ["module", "按模块"], ["type", "按类型"], ["sprint", "按迭代"],
] as const;
const expansion = ref(new Map<string, boolean>());
const filteredExpansion = ref(new Map<string, boolean>());
const activeExpansion = computed(() => props.filterKey ? filteredExpansion.value : expansion.value);
watch(() => props.filterKey, () => filteredExpansion.value.clear());

const tree = computed(() => {
  const roots = new Map<string, Group>();
  const modules = new Map(props.modules.map((entry) => [entry.id, entry]));
  const sprints = new Map(props.sprints.map((entry) => [entry.id, entry.name]));
  const modulePaths = new Map<string, [string, string][]>();
  const groupKeys: string[] = [];
  function modulePath(moduleId: string): [string, string][] {
    const cached = modulePaths.get(moduleId);
    if (cached) return cached;
    const path: [string, string][] = [];
    const seen = new Set<string>();
    for (let module = modules.get(moduleId); module && !seen.has(module.id); module = modules.get(module.parentId ?? "")) {
      seen.add(module.id);
      path.unshift([module.id, module.name]);
    }
    modulePaths.set(moduleId, path);
    return path;
  }

  for (const item of props.items) {
    let path: [string, string][] = [[item.typeName, item.typeName]];
    if (props.grouping === "module") {
      path = item.moduleId ? modulePath(item.moduleId) : [];
      if (!path.length) path = [["unassigned", "未分配模块"]];
      else if (modules.get(item.moduleId!)?.isArchived) path = [["archived", "已归档模块"], ...path];
    } else if (props.grouping === "sprint") {
      path.unshift([item.sprintId ?? "unplanned", sprints.get(item.sprintId ?? "") ?? "未排入迭代"]);
    }

    let current = roots;
    let group: Group | undefined;
    for (const [id, label] of path) {
      const groupKey = (group?.key ?? props.grouping) + "/" + id;
      group = current.get(id);
      if (!group) {
        group = { key: groupKey, label, count: 0, items: [], children: new Map() };
        current.set(id, group);
        groupKeys.push(group.key);
      }
      group.count++;
      current = group.children;
    }
    group?.items.push(item);
  }
  return { roots, groupKeys };
});

const visible = computed(() => {
  const rows: Row[] = [];
  let count = 0;
  function append(groups: Map<string, Group>, depth: number): void {
    for (const group of groups.values()) {
      const expanded = activeExpansion.value.get(group.key) ?? (Boolean(props.filterKey) ||
        (depth === 0 && group.items.length <= 12 && group.key !== "module/archived"));
      rows.push({ kind: "group", key: group.key, depth, group, expanded });
      if (!expanded) continue;
      append(group.children, depth + 1);
      for (const item of group.items) {
        rows.push({ kind: "item", key: item.id, depth: depth + 1, item });
        count++;
      }
    }
  }
  append(tree.value.roots, 0);
  return { rows, count };
});

function setAll(expanded: boolean): void {
  for (const key of tree.value.groupKeys) activeExpansion.value.set(key, expanded);
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border bg-card">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs">
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex rounded-lg bg-secondary p-0.5" role="group" aria-label="树形分组">
          <button
            v-for="[value, label] in modes"
            :key="value"
            type="button"
            class="rounded-md px-2 py-1.5"
            :class="grouping === value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'"
            :aria-pressed="grouping === value"
            @click="emit('update:grouping', value)"
          >{{ label }}</button>
        </div>
        <span class="text-muted-foreground">已展开 {{ visible.count }} / {{ items.length }} 项</span>
      </div>
      <div class="flex gap-1">
        <Button variant="ghost" size="sm" :disabled="!items.length" @click="setAll(true)">全部展开</Button>
        <Button variant="ghost" size="sm" :disabled="!items.length" @click="setAll(false)">全部收起</Button>
      </div>
    </div>
    <div class="max-h-[max(240px,calc(100vh-330px))] overflow-auto" role="region" aria-label="树形工作记录" tabindex="0">
      <table class="w-full min-w-[685px] table-fixed border-collapse text-left text-sm">
        <thead class="sticky top-0 z-10 bg-secondary text-xs text-muted-foreground">
          <tr>
            <th scope="col" class="w-[45%] px-3 py-2.5 font-medium">事项</th>
            <th v-for="label in ['类型', '状态', '负责人', '优先级', '截止日期']" :key="label" scope="col" class="px-2 py-2.5 font-medium">{{ label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!visible.rows.length"><td colspan="6" class="px-4 py-12 text-center text-muted-foreground">暂无符合条件的事项</td></tr>
          <tr v-for="row in visible.rows" :key="row.key" class="border-t" :class="row.kind === 'group' ? 'bg-surface-subtle' : 'hover:bg-accent/30'">
            <td v-if="row.kind === 'group'" colspan="6" class="py-1.5 pr-2" :style="{ paddingLeft: 10 + row.depth * 18 + 'px' }">
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left font-semibold hover:bg-accent"
                :aria-expanded="row.expanded"
                @click="activeExpansion.set(row.group.key, !row.expanded)"
              >
                <component :is="row.expanded ? ChevronDown : ChevronRight" class="size-3.5 shrink-0" aria-hidden="true" />
                <Folder class="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span class="truncate">{{ row.group.label }}</span>
                <span class="rounded-full bg-secondary px-1.5 text-xs text-muted-foreground">{{ row.group.count }}</span>
              </button>
            </td>
            <template v-else>
              <td class="py-1.5 pr-2" :style="{ paddingLeft: 19 + row.depth * 18 + 'px' }">
                <button type="button" class="flex w-full items-baseline gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-accent" @click="emit('open', row.item)">
                  <span class="shrink-0 font-mono text-xs text-muted-foreground">{{ row.item.key }}</span>
                  <span class="min-w-0 break-words font-medium">{{ row.item.title }}</span>
                </button>
              </td>
              <td class="px-2 text-xs"><span class="inline-block rounded-md px-1.5 py-0.5" :style="pillStyle(row.item.typeColor)">{{ row.item.typeName }}</span></td>
              <td class="px-2 text-xs"><span class="inline-block rounded-md px-1.5 py-0.5" :style="pillStyle(row.item.statusColor)">{{ row.item.statusName }}</span></td>
              <td class="truncate px-2 text-xs" :title="row.item.assigneeName ?? undefined">{{ row.item.assigneeName || "未分配" }}</td>
              <td class="px-2 text-xs"><span class="rounded-md px-1.5 py-0.5" :class="priorityMeta[row.item.priority].class">{{ priorityMeta[row.item.priority].label }}</span></td>
              <td class="px-2 text-xs text-muted-foreground">{{ formatDate(row.item.dueDate) }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
