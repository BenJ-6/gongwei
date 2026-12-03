<script setup lang="ts">
import { ref } from "vue";
import { Plus } from "lucide-vue-next";
import type { WorkItem, WorkItemConfigStatus } from "@/api/types";
import {
  dueState,
  formatDate,
  initials,
  pillStyle,
  priorityMeta,
  typeIcon,
} from "../format";

interface BoardColumn {
  status: WorkItemConfigStatus;
  items: WorkItem[];
}

const props = defineProps<{
  columns: BoardColumn[];
  canWrite: boolean;
  canCreate: boolean;
}>();

const emit = defineEmits<{
  open: [item: WorkItem];
  create: [statusId: string];
  move: [itemId: string, statusId: string];
}>();

const draggingId = ref<string | null>(null);
const overStatusId = ref<string | null>(null);

function onDragStart(event: DragEvent, item: WorkItem): void {
  if (!props.canWrite) return;
  draggingId.value = item.id;
  event.dataTransfer?.setData("text/plain", item.id);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
}

function onDragEnd(): void {
  draggingId.value = null;
  overStatusId.value = null;
}

function onDrop(statusId: string): void {
  const id = draggingId.value;
  overStatusId.value = null;
  draggingId.value = null;
  if (id) emit("move", id, statusId);
}

function dueClass(state: ReturnType<typeof dueState>): string {
  if (state === "overdue") return "text-due-over";
  if (state === "today") return "text-due-today";
  return "";
}
</script>

<template>
  <div class="flex gap-3 overflow-x-auto pb-2">
    <section
      v-for="column in columns"
      :key="column.status.id"
      class="flex min-w-[210px] flex-1 flex-col rounded-[16px] border bg-surface-subtle transition-colors"
      :class="canWrite && overStatusId === column.status.id ? 'border-ring bg-accent/40' : ''"
      @dragover.prevent="canWrite ? (overStatusId = column.status.id) : undefined"
      @dragleave="overStatusId = overStatusId === column.status.id ? null : overStatusId"
      @drop.prevent="onDrop(column.status.id)"
    >
      <header class="flex items-center gap-2 px-3.5 pt-3 pb-2">
        <span class="size-2 rounded-full" :style="{ backgroundColor: column.status.color }" aria-hidden="true" />
        <h3 class="text-[12px] font-semibold text-foreground">{{ column.status.name }}</h3>
        <span class="text-[10.5px] text-muted-foreground">{{ column.items.length }}</span>
        <button
          v-if="canCreate"
          type="button"
          class="ml-auto grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          title="在此状态下新建"
          :aria-label="'在' + column.status.name + '中新建事项'"
          @click="emit('create', column.status.id)"
        >
          <Plus class="size-3.5" aria-hidden="true" />
        </button>
      </header>

      <div class="flex min-h-24 flex-1 flex-col gap-2 px-2.5 pb-3">
        <button
          v-for="item in column.items"
          :key="item.id"
          type="button"
          class="group flex flex-col gap-2 rounded-xl border bg-card p-2.5 text-left shadow-[var(--shadow-card)] transition-all hover:border-ring/60 hover:shadow-md"
          :class="draggingId === item.id ? 'opacity-40' : ''"
          :draggable="canWrite"
          @dragstart="onDragStart($event, item)"
          @dragend="onDragEnd"
          @click="emit('open', item)"
        >
          <div class="flex items-center gap-1.5">
            <span
              class="grid size-5 shrink-0 place-items-center rounded-md"
              :style="{ color: item.typeColor, backgroundColor: `${item.typeColor}18` }"
              :title="item.typeName"
            >
              <component :is="typeIcon(item.typeIcon)" class="size-3" aria-hidden="true" />
            </span>
            <span class="font-mono text-[10.5px] text-muted-foreground">{{ item.key }}</span>
            <span
              class="ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium"
              :class="priorityMeta[item.priority].class"
            >
              {{ priorityMeta[item.priority].label }}
            </span>
          </div>

          <p class="line-clamp-3 text-[12.5px] leading-snug font-medium text-foreground">
            {{ item.title }}
          </p>

          <div v-if="item.labels.length" class="flex flex-wrap gap-1">
            <span
              v-for="label in item.labels"
              :key="label.id"
              class="rounded px-1.5 py-0.5 text-[10px]"
              :style="pillStyle(label.color)"
            >
              {{ label.name }}
            </span>
          </div>

          <div class="flex items-center gap-2 text-[10.5px] text-muted-foreground">
            <span
              v-if="item.assigneeName"
              class="grid size-4.5 place-items-center rounded-full bg-accent text-[9px] font-semibold text-accent-foreground"
              :title="item.assigneeName"
            >
              {{ initials(item.assigneeName) }}
            </span>
            <span v-else class="size-4.5 rounded-full border border-dashed" aria-hidden="true" />
            <span v-if="item.dueDate" :class="dueClass(dueState(item.dueDate))">
              {{ formatDate(item.dueDate) }}
            </span>
            <span v-if="item.estimateHours !== null" class="ml-auto">{{ item.estimateHours }}h</span>
          </div>
        </button>

        <p
          v-if="!column.items.length"
          class="grid flex-1 place-items-center rounded-xl border border-dashed py-6 text-[11px] text-muted-foreground"
        >
          暂无工作项
        </p>
      </div>
    </section>
  </div>
</template>
