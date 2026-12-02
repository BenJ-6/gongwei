<script setup lang="ts">
import { ref } from "vue";
import { CalendarRange, LoaderCircle, Pencil, Play, Plus, Trash2 } from "lucide-vue-next";
import { AppModal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { errorMessage } from "@/api/client";
import type { Sprint } from "@/api/types";
import { formatDate, pillStyle, sprintStatusMeta } from "../format";
import { useWorkspaceStore } from "../store";

const emit = defineEmits<{ "filter-items": [sprintId: string]; changed: [] }>();

const store = useWorkspaceStore();

const dialogOpen = ref(false);
const editing = ref<Sprint | null>(null);
const name = ref("");
const goal = ref("");
const startDate = ref<string | null>(null);
const endDate = ref<string | null>(null);
const saving = ref(false);
const error = ref<string | null>(null);
const actionError = ref<string | null>(null);
const pendingId = ref<string | null>(null);
const confirmId = ref<string | null>(null);

function openDialog(sprint?: Sprint): void {
  editing.value = sprint ?? null;
  name.value = sprint?.name ?? "";
  goal.value = sprint?.goal ?? "";
  startDate.value = sprint?.startDate?.slice(0, 10) ?? null;
  endDate.value = sprint?.endDate?.slice(0, 10) ?? null;
  error.value = null;
  dialogOpen.value = true;
}

async function save(): Promise<void> {
  error.value = null;
  if (!name.value.trim()) {
    error.value = "请填写迭代名称";
    return;
  }
  if (startDate.value && endDate.value && endDate.value < startDate.value) {
    error.value = "结束日期不能早于开始日期";
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      await store.updateSprint(editing.value.id, {
        name: name.value.trim(),
        goal: goal.value.trim() || null,
        startDate: startDate.value || null,
        endDate: endDate.value || null,
      });
    } else {
      await store.createSprint({
        name: name.value.trim(),
        goal: goal.value.trim() || undefined,
        startDate: startDate.value || undefined,
        endDate: endDate.value || undefined,
      });
    }
    emit("changed");
    dialogOpen.value = false;
  } catch (value) {
    error.value = errorMessage(value, "保存迭代失败");
  } finally {
    saving.value = false;
  }
}

async function setStatus(sprint: Sprint, status: "active" | "completed"): Promise<void> {
  actionError.value = null;
  pendingId.value = sprint.id;
  try {
    await store.updateSprint(sprint.id, { status });
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "更新迭代状态失败");
  } finally {
    pendingId.value = null;
  }
}

async function remove(sprint: Sprint): Promise<void> {
  if (confirmId.value !== sprint.id) {
    confirmId.value = sprint.id;
    return;
  }
  actionError.value = null;
  pendingId.value = sprint.id;
  try {
    await store.removeSprint(sprint.id);
    confirmId.value = null;
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "删除迭代失败");
  } finally {
    pendingId.value = null;
  }
}

function progress(sprint: Sprint): number {
  return sprint.itemCount ? Math.round((sprint.doneCount / sprint.itemCount) * 100) : 0;
}
</script>

<template>
  <section>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-[16px] font-bold tracking-[-.02em]">迭代</h2>
        <p class="mt-1 text-[11.5px] text-muted-foreground">
          统一项目同时只能有一个进行中的迭代，开始新迭代前需先完成当前迭代。
        </p>
      </div>
      <Button v-if="store.canManage" size="sm" class="h-8 gap-1.5" @click="openDialog()">
        <Plus class="size-3.5" aria-hidden="true" />
        新建迭代
      </Button>
    </div>

    <p
      v-if="actionError"
      role="alert"
      class="mt-3 flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive"
    >
      <span>{{ actionError }}</span>
      <button type="button" class="shrink-0 underline" @click="actionError = null">关闭</button>
    </p>

    <div
      v-if="!store.sprints.length"
      class="mt-4 flex flex-col items-center gap-2 rounded-[16px] border border-dashed bg-card/60 py-14 text-center"
    >
      <CalendarRange class="size-6 text-muted-foreground" aria-hidden="true" />
      <p class="text-[12.5px] font-medium">还没有迭代</p>
      <p class="text-[11px] text-muted-foreground">创建迭代，把工作项按时间段拆开推进</p>
    </div>

    <div v-else class="mt-4 grid gap-3 lg:grid-cols-2">
      <article
        v-for="sprint in store.sprints"
        :key="sprint.id"
        class="flex flex-col gap-2.5 rounded-[16px] border bg-card p-4 shadow-[var(--shadow-card)]"
      >
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-[14px] font-semibold">{{ sprint.name }}</h3>
          <Badge class="border text-[10px]" :style="pillStyle(sprintStatusMeta[sprint.status].color)">
            {{ sprintStatusMeta[sprint.status].label }}
          </Badge>
          <span class="ml-auto text-[10.5px] text-muted-foreground">
            {{ formatDate(sprint.startDate) }} ~ {{ formatDate(sprint.endDate) }}
          </span>
        </div>

        <p class="line-clamp-2 min-h-[16px] text-[11.5px] leading-relaxed text-muted-foreground">
          {{ sprint.goal || "未填写迭代目标" }}
        </p>

        <div>
          <div class="flex items-center justify-between text-[10.5px] text-muted-foreground">
            <span>完成 {{ sprint.doneCount }} / {{ sprint.itemCount }}</span>
            <span>{{ progress(sprint) }}%</span>
          </div>
          <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-border">
            <div class="h-full rounded-full bg-primary transition-[width]" :style="{ width: `${progress(sprint)}%` }" />
          </div>
        </div>

        <div class="mt-auto flex flex-wrap items-center gap-1.5 border-t pt-2.5">
          <Button
            v-if="store.canManage && sprint.status === 'planned'"
            size="sm"
            class="h-7 gap-1 text-[11px]"
            :disabled="pendingId === sprint.id"
            @click="setStatus(sprint, 'active')"
          >
            <Play class="size-3" aria-hidden="true" />
            开始迭代
          </Button>
          <Button
            v-if="store.canManage && sprint.status === 'active'"
            size="sm"
            class="h-7 gap-1 text-[11px]"
            :disabled="pendingId === sprint.id"
            @click="setStatus(sprint, 'completed')"
          >
            完成迭代
          </Button>
          <Button size="sm" variant="ghost" class="h-7 px-2 text-[11px]" @click="emit('filter-items', sprint.id)">
            查看工作项
          </Button>
          <div v-if="store.canManage" class="ml-auto flex items-center gap-1">
            <Button size="sm" variant="ghost" class="h-7 w-7 p-0" title="编辑迭代" @click="openDialog(sprint)">
              <Pencil class="size-3.5" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              class="h-7 gap-1 px-2 text-[10.5px]"
              :class="confirmId === sprint.id ? 'text-destructive' : 'text-muted-foreground'"
              :disabled="pendingId === sprint.id"
              :title="confirmId === sprint.id ? '再次点击确认删除' : '删除迭代'"
              :aria-label="confirmId === sprint.id ? '再次点击确认删除迭代' : '删除迭代'"
              @click="remove(sprint)"
            >
              <LoaderCircle v-if="pendingId === sprint.id" class="size-3 animate-spin" aria-hidden="true" />
              <Trash2 v-else class="size-3.5" aria-hidden="true" />
              {{ confirmId === sprint.id ? "确认删除" : "" }}
            </Button>
          </div>
        </div>
      </article>
    </div>

    <AppModal
      :open="dialogOpen"
      :title="editing ? '编辑迭代' : '新建迭代'"
      description="迭代内的工作项在删除迭代后会回到待规划状态。"
      width="max-w-[480px]"
      @close="dialogOpen = false"
    >
      <form class="space-y-3.5" @submit.prevent="save">
        <label class="block">
          <span class="field-label">迭代名称</span>
          <Input v-model="name" placeholder="例如：2026 第 1 迭代" maxlength="64" class="h-9" />
        </label>
        <label class="block">
          <span class="field-label">迭代目标</span>
          <textarea v-model="goal" class="field-textarea min-h-20" maxlength="2000" placeholder="这个迭代要达成什么（可选）" />
        </label>
        <div class="grid grid-cols-2 gap-3.5">
          <label class="block">
            <span class="field-label">开始日期</span>
            <DatePicker v-model="startDate" class="w-full" clearable :max="endDate" />
          </label>
          <label class="block">
            <span class="field-label">结束日期</span>
            <DatePicker v-model="endDate" class="w-full" clearable :min="startDate" />
          </label>
        </div>
        <p
          v-if="error"
          role="alert"
          class="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive"
        >
          {{ error }}
        </p>
      </form>

      <template #footer>
        <Button variant="ghost" size="sm" @click="dialogOpen = false">取消</Button>
        <Button size="sm" class="gap-2" :disabled="saving" @click="save">
          <LoaderCircle v-if="saving" class="size-3.5 animate-spin" aria-hidden="true" />
          {{ editing ? "保存修改" : "创建迭代" }}
        </Button>
      </template>
    </AppModal>
  </section>
</template>
