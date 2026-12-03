<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { LoaderCircle, Trash2 } from "lucide-vue-next";
import { AppModal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { workItemApi } from "@/api";
import { errorMessage } from "@/api/client";
import type {
  Activity,
  WorkItem,
  WorkItemCreateInput,
  WorkItemPriority,
  WorkItemWriteInput,
} from "@/api/types";
import { useWorkspaceStore } from "../store";
import { isReview, recordArea, reviewReplacement } from "../workspace";
import {
  activityText,
  formatDateTime,
  memberName,
  priorityOptions,
  relativeTime,
} from "../format";

const props = defineProps<{
  open: boolean;
  item?: WorkItem | null;
  defaultStatusId?: string;
  defaultTypeId?: string;
  defaultModuleId?: string;
  defaultSprintId?: string;
  createLabel?: string;
  hideReview?: boolean;
}>();

const emit = defineEmits<{ close: []; saved: [item: WorkItem] }>();

const store = useWorkspaceStore();

const title = ref("");
const description = ref("");
const typeId = ref("");
const statusId = ref("");
const statusTouched = ref(false);
const priority = ref<WorkItemPriority>("medium");
const assigneeId = ref("");
const sprintId = ref("");
const releaseId = ref("");
const moduleId = ref("");
const startDate = ref<string | null>(null);
const dueDate = ref<string | null>(null);
const estimateHours = ref("");
const selectedLabelIds = ref<string[]>([]);

const saving = ref(false);
const deleting = ref(false);
const confirmDelete = ref(false);
const error = ref<string | null>(null);
const activities = ref<Activity[]>([]);
const activitiesLoading = ref(false);

const isEdit = computed(() => Boolean(props.item));
const selectedType = computed(() => store.types.find((type) => type.id === typeId.value) ?? null);
const section = computed(() => recordArea(selectedType.value?.name ?? ""));
const statusOptions = computed(() => (selectedType.value?.statuses ?? [])
  .filter((status) => !(props.hideReview || section.value === "requirements") || !isReview(status))
  .sort((a, b) => a.sortOrder - b.sortOrder));

const NONE = "__none__";
const assigneeSelect = computed<string>({
  get: () => assigneeId.value || NONE,
  set: (value) => { assigneeId.value = value === NONE ? "" : value; },
});
const sprintSelect = computed<string>({
  get: () => sprintId.value || NONE,
  set: (value) => { sprintId.value = value === NONE ? "" : value; },
});
const releaseSelect = computed<string>({
  get: () => releaseId.value || NONE,
  set: (value) => { releaseId.value = value === NONE ? "" : value; },
});
const moduleSelect = computed<string>({
  get: () => moduleId.value || NONE,
  set: (value) => { moduleId.value = value === NONE ? "" : value; },
});

function resetForm(): void {
  const item = props.item;
  error.value = null;
  saving.value = false;
  deleting.value = false;
  confirmDelete.value = false;
  statusTouched.value = false;
  activities.value = [];

  if (item) {
    title.value = item.title;
    description.value = item.description ?? "";
    typeId.value = item.typeId;
    statusId.value = statusOptions.value.some((status) => status.id === item.statusId)
      ? item.statusId
      : reviewReplacement(statusOptions.value)?.id ?? "";
    priority.value = item.priority;
    assigneeId.value = item.assigneeId ?? "";
    sprintId.value = item.sprintId ?? "";
    releaseId.value = item.releaseId ?? "";
    moduleId.value = item.moduleId ?? "";
    startDate.value = item.startDate?.slice(0, 10) ?? null;
    dueDate.value = item.dueDate?.slice(0, 10) ?? null;
    estimateHours.value = item.estimateHours === null ? "" : String(item.estimateHours);
    selectedLabelIds.value = item.labels.map((label) => label.id);
    void loadActivities(item);
    return;
  }

  title.value = "";
  description.value = "";
  typeId.value = props.defaultTypeId ?? "";
  priority.value = "medium";
  assigneeId.value = "";
  sprintId.value = props.defaultSprintId ?? "";
  releaseId.value = "";
  moduleId.value = props.defaultModuleId ?? "";
  startDate.value = null;
  dueDate.value = null;
  estimateHours.value = "";
  selectedLabelIds.value = [];

  const allowed = statusOptions.value;
  const preferred = props.defaultStatusId && allowed.some((s) => s.id === props.defaultStatusId)
    ? props.defaultStatusId
    : allowed.find((status) => status.isDefault)?.id ?? allowed[0]?.id ?? "";
  statusId.value = preferred;
}

async function loadActivities(item: WorkItem): Promise<void> {
  const projectId = store.projectId;
  if (!projectId) return;
  activitiesLoading.value = true;
  try {
    const result = await workItemApi.activities(projectId, item.id, 1, 30);
    if (store.projectId === projectId && props.item?.id === item.id) activities.value = result.items;
  } catch {
    if (props.item?.id === item.id) activities.value = [];
  } finally {
    if (props.item?.id === item.id) activitiesLoading.value = false;
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) resetForm();
  },
);

function toggleLabel(id: string): void {
  selectedLabelIds.value = selectedLabelIds.value.includes(id)
    ? selectedLabelIds.value.filter((value) => value !== id)
    : [...selectedLabelIds.value, id];
}

function buildCreate(): WorkItemCreateInput {
  const payload: WorkItemCreateInput = {
    typeId: typeId.value,
    title: title.value.trim(),
    priority: priority.value,
    labelIds: [...selectedLabelIds.value],
  };
  if (statusId.value) payload.statusId = statusId.value;
  if (description.value.trim()) payload.description = description.value.trim();
  if (assigneeId.value) payload.assigneeId = assigneeId.value;
  if (sprintId.value) payload.sprintId = sprintId.value;
  if (releaseId.value) payload.releaseId = releaseId.value;
  if (moduleId.value) payload.moduleId = moduleId.value;
  if (startDate.value) payload.startDate = startDate.value;
  if (dueDate.value) payload.dueDate = dueDate.value;
  if (estimateHours.value.trim()) payload.estimateHours = Number(estimateHours.value);
  return payload;
}

function buildUpdate(): WorkItemWriteInput {
  return {
    title: title.value.trim(),
    description: description.value.trim() || null,
    ...(statusTouched.value && statusId.value ? { statusId: statusId.value } : {}),
    priority: priority.value,
    assigneeId: assigneeId.value || null,
    sprintId: sprintId.value || null,
    releaseId: releaseId.value || null,
    moduleId: moduleId.value || null,
    startDate: startDate.value || null,
    dueDate: dueDate.value || null,
    estimateHours: estimateHours.value.trim() ? Number(estimateHours.value) : null,
    labelIds: [...selectedLabelIds.value],
  };
}

async function save(): Promise<void> {
  if (!store.canWrite || saving.value) return;
  error.value = null;
  if (!title.value.trim()) {
    error.value = "请填写标题";
    return;
  }
  if (!typeId.value) {
    error.value = "请选择类型";
    return;
  }
  if (startDate.value && dueDate.value && dueDate.value < startDate.value) {
    error.value = "截止日期不能早于开始日期";
    return;
  }

  saving.value = true;
  try {
    const result = props.item
      ? await store.updateItem(props.item.id, buildUpdate())
      : await store.createItem(buildCreate());
    emit("saved", result);
    emit("close");
  } catch (value) {
    error.value = errorMessage(value, "保存工作项失败");
  } finally {
    saving.value = false;
  }
}

async function remove(): Promise<void> {
  if (!store.canWrite || deleting.value) return;
  if (!props.item) return;
  if (!confirmDelete.value) {
    confirmDelete.value = true;
    return;
  }
  error.value = null;
  deleting.value = true;
  try {
    await store.removeItem(props.item.id);
    emit("close");
  } catch (value) {
    error.value = errorMessage(value, "删除工作项失败");
    confirmDelete.value = false;
  } finally {
    deleting.value = false;
  }
}
</script>

<template>
  <AppModal
    :open="open"
    :title="isEdit ? item?.key + ' · ' + (section === 'defects' ? '缺陷' : item?.typeName) : (createLabel || '新建事项')"
    :description="isEdit ? '创建于 ' + formatDateTime(item?.createdAt) : undefined"
    width="max-w-[525px]"
    drawer
    @close="emit('close')"
  >
    <form @submit.prevent="save">
      <fieldset :disabled="!store.canWrite" class="min-w-0 space-y-3.5">
      <label class="block">
        <span class="field-label">标题</span>
        <Input v-model="title" placeholder="用一句话描述要做什么" maxlength="255" class="h-9" />
      </label>

      <label class="block">
        <span class="field-label">描述</span>
        <textarea
          v-model="description"
          class="field-textarea min-h-24"
          maxlength="20000"
          placeholder="补充背景和说明（可选）"
        />
      </label>

      <div class="grid gap-3.5 sm:grid-cols-2">
        <label class="block">
          <span class="field-label">状态</span>
          <Select v-model="statusId" @update:model-value="statusTouched = true">
            <SelectTrigger class="w-full bg-card" aria-label="事项状态">
              <SelectValue placeholder="请选择状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="status in statusOptions" :key="status.id" :value="status.id">
                {{ status.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label class="block">
          <span class="field-label">优先级</span>
          <Select v-model="priority">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="option in priorityOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label class="block">
          <span class="field-label">{{ section === 'defects' ? '解决人' : '负责人' }}</span>
          <Select v-model="assigneeSelect">
            <SelectTrigger class="w-full bg-card" :aria-label="section === 'defects' ? '解决人' : '负责人'">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="NONE">未分配</SelectItem>
              <SelectItem v-for="member in store.members" :key="member.userId" :value="member.userId">
                {{ memberName(member) }}{{ member.role === "owner" ? "（负责人）" : "" }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label class="block">
          <span class="field-label">迭代</span>
          <Select v-model="sprintSelect">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="NONE">不放入迭代</SelectItem>
              <SelectItem v-for="sprint in store.sprints" :key="sprint.id" :value="sprint.id">
                {{ sprint.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label class="block">
          <span class="field-label">版本</span>
          <Select v-model="releaseSelect">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="NONE">不关联版本</SelectItem>
              <SelectItem v-for="release in store.releases" :key="release.id" :value="release.id">
                {{ release.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label class="block">
          <span class="field-label">模块</span>
          <Select v-model="moduleSelect">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="NONE">不归属模块</SelectItem>
              <SelectItem v-for="module in store.modules" :key="module.id" :value="module.id">
                {{ module.name }}{{ module.isArchived ? "（已归档）" : "" }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label class="block">
          <span class="field-label">预估工时（小时）</span>
          <Input v-model="estimateHours" type="number" min="0" step="0.5" placeholder="可选" class="h-9" />
        </label>

        <label class="block">
          <span class="field-label">开始日期</span>
          <DatePicker v-model="startDate" class="w-full" clearable :max="dueDate" />
        </label>

        <label class="block">
          <span class="field-label">截止日期</span>
          <DatePicker v-model="dueDate" class="w-full" clearable :min="startDate" />
        </label>
      </div>

      <div>
        <span class="field-label">标签</span>
        <div v-if="store.labels.length" class="flex flex-wrap gap-1.5">
          <button
            v-for="label in store.labels"
            :key="label.id"
            type="button"
            class="rounded-full border px-2.5 py-1 text-[11px] transition-colors"
            :class="
              selectedLabelIds.includes(label.id)
                ? 'border-ring/70 bg-accent text-accent-foreground'
                : 'border-border text-muted-foreground hover:bg-secondary hover:text-foreground'
            "
            :aria-pressed="selectedLabelIds.includes(label.id)"
            @click="toggleLabel(label.id)"
          >
            <span class="mr-1 inline-block size-2 rounded-full" :style="{ backgroundColor: label.color }" />
            {{ label.name }}
          </button>
        </div>
        <p v-else class="text-[11px] text-muted-foreground">项目还没有标签，可在「设置」里创建。</p>
      </div>

      <p
        v-if="error"
        role="alert"
        class="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive"
      >
        {{ error }}
      </p>

      <section v-if="isEdit" class="rounded-xl border bg-surface-subtle p-3">
        <h3 class="text-[11.5px] font-semibold text-foreground">活动记录</h3>
        <p v-if="activitiesLoading" class="mt-2 text-[11px] text-muted-foreground">正在加载…</p>
        <p v-else-if="!activities.length" class="mt-2 text-[11px] text-muted-foreground">暂无记录</p>
        <ul v-else class="mt-2 space-y-2">
          <li v-for="activity in activities" :key="activity.id" class="flex gap-2 text-[11px] leading-relaxed">
            <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/50" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-foreground">
                <strong class="font-medium">{{ activity.actorName ?? "系统" }}</strong>
                {{ activityText(activity) }}
              </p>
              <p class="text-[10.5px] text-muted-foreground" :title="formatDateTime(activity.createdAt)">
                {{ relativeTime(activity.createdAt) }}
              </p>
            </div>
          </li>
        </ul>
      </section>
      </fieldset>
    </form>

    <template #footer>
      <Button
        v-if="isEdit && store.canWrite"
        variant="ghost"
        size="sm"
        class="mr-auto gap-1.5 text-muted-foreground hover:bg-danger-hover hover:text-danger-hover-foreground"
        :disabled="saving || deleting"
        @click="remove"
      >
        <LoaderCircle v-if="deleting" class="size-3.5 animate-spin" aria-hidden="true" />
        <Trash2 v-else class="size-3.5" aria-hidden="true" />
        {{ confirmDelete ? "再次点击确认删除" : "删除" }}
      </Button>
      <Button variant="ghost" size="sm" @click="emit('close')">{{ store.canWrite ? "取消" : "关闭" }}</Button>
      <Button v-if="store.canWrite" size="sm" class="gap-2" :disabled="saving || deleting" @click="save">
        <LoaderCircle v-if="saving" class="size-3.5 animate-spin" aria-hidden="true" />
        {{ isEdit ? "保存修改" : "创建" }}
      </Button>
    </template>
  </AppModal>
</template>
