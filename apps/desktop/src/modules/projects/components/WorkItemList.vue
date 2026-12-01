<script setup lang="ts">
import { FileSearch } from "lucide-vue-next";
import type { WorkItem } from "@/api/types";
import {
  dueState,
  formatDate,
  initials,
  pillStyle,
  priorityMeta,
  typeIcon,
} from "../format";

defineProps<{
  items: WorkItem[];
  loading: boolean;
}>();

const emit = defineEmits<{ open: [item: WorkItem] }>();

function dueClass(item: WorkItem): string {
  const state = dueState(item.dueDate);
  if (state === "overdue") return "text-due-over";
  if (state === "today") return "text-due-today";
  return "text-muted-foreground";
}
</script>

<template>
  <div class="overflow-hidden rounded-[16px] border bg-card shadow-[var(--shadow-card)]">
    <div class="overflow-x-auto">
      <div class="min-w-[760px]">
        <div
          class="grid grid-cols-[84px_minmax(0,1fr)_104px_72px_120px_104px] gap-3 border-b bg-surface-subtle px-4 py-2 text-[11px] text-muted-foreground"
        >
          <span>编号</span>
          <span>标题</span>
          <span>状态</span>
          <span>优先级</span>
          <span>负责人</span>
          <span class="text-right">截止日期</span>
        </div>

        <div v-if="loading && !items.length" class="px-4 py-12 text-center text-[11.5px] text-muted-foreground">
          正在加载工作项…
        </div>

        <div
          v-else-if="!items.length"
          class="flex flex-col items-center gap-2 px-4 py-14 text-center text-[11.5px] text-muted-foreground"
        >
          <FileSearch class="size-6 opacity-60" aria-hidden="true" />
          没有符合条件的工作项
        </div>

        <div v-else class="divide-y divide-border/70">
          <button
            v-for="item in items"
            :key="item.id"
            type="button"
            class="grid w-full grid-cols-[84px_minmax(0,1fr)_104px_72px_120px_104px] items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-secondary/70"
            :aria-label="`${item.key} ${item.title}`"
            @click="emit('open', item)"
          >
            <span class="flex items-center gap-1.5">
              <span
                class="grid size-5 shrink-0 place-items-center rounded-md"
                :style="{ color: item.typeColor, backgroundColor: `${item.typeColor}18` }"
                :title="item.typeName"
              >
                <component :is="typeIcon(item.typeIcon)" class="size-3" aria-hidden="true" />
              </span>
              <span class="font-mono text-[10.5px] text-muted-foreground">{{ item.key }}</span>
            </span>

            <span class="flex min-w-0 items-center gap-2">
              <span class="truncate text-[12.5px] font-medium text-foreground">{{ item.title }}</span>
              <span
                v-for="label in item.labels.slice(0, 2)"
                :key="label.id"
                class="hidden shrink-0 rounded px-1.5 py-0.5 text-[10px] lg:inline"
                :style="pillStyle(label.color)"
              >
                {{ label.name }}
              </span>
            </span>

            <span
              class="w-fit rounded px-1.5 py-0.5 text-[10.5px]"
              :style="pillStyle(item.statusColor)"
            >
              {{ item.statusName }}
            </span>

            <span
              class="w-fit rounded px-1.5 py-0.5 text-[10px] font-medium"
              :class="priorityMeta[item.priority].class"
            >
              {{ priorityMeta[item.priority].label }}
            </span>

            <span class="flex min-w-0 items-center gap-1.5 text-[11px]">
              <span
                v-if="item.assigneeName"
                class="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[9px] font-semibold text-accent-foreground"
              >
                {{ initials(item.assigneeName) }}
              </span>
              <span class="truncate" :class="item.assigneeName ? 'text-foreground' : 'text-muted-foreground'">
                {{ item.assigneeName ?? "未分配" }}
              </span>
            </span>

            <span class="text-right text-[11px]" :class="dueClass(item)">
              {{ formatDate(item.dueDate) }}
            </span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
