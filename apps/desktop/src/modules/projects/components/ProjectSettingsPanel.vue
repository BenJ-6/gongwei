<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  Archive,
  ArchiveRestore,
  Boxes,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Tag,
  Trash2,
  TriangleAlert,
} from "lucide-vue-next";
import { Badge } from "@/components/ui/badge";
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
import { errorMessage } from "@/api/client";
import type { ProjectModule, ProjectStatus, ProjectVisibility } from "@/api/types";
import { formatDate, memberName, projectStatusOptions, visibilityLabels } from "../format";
import { useWorkspaceStore } from "../store";

const emit = defineEmits<{ changed: []; deleted: [] }>();

const store = useWorkspaceStore();

const name = ref("");
const description = ref("");
const visibility = ref<ProjectVisibility>("private");
const status = ref<ProjectStatus>("planning");
const startDate = ref<string | null>(null);
const endDate = ref<string | null>(null);
const saving = ref(false);
const formError = ref<string | null>(null);
const actionError = ref<string | null>(null);

watch(
  () => store.project,
  (project) => {
    if (!project) return;
    name.value = project.name;
    description.value = project.description ?? "";
    visibility.value = project.visibility;
    status.value = project.status;
    startDate.value = project.startDate?.slice(0, 10) ?? null;
    endDate.value = project.endDate?.slice(0, 10) ?? null;
  },
  { immediate: true },
);

async function saveProject(): Promise<void> {
  formError.value = null;
  if (!name.value.trim()) {
    formError.value = "请填写项目名称";
    return;
  }
  if (startDate.value && endDate.value && endDate.value < startDate.value) {
    formError.value = "结束日期不能早于开始日期";
    return;
  }
  saving.value = true;
  try {
    await store.updateProject({
      name: name.value.trim(),
      description: description.value.trim() || null,
      visibility: visibility.value,
      status: status.value,
      startDate: startDate.value || null,
      endDate: endDate.value || null,
    });
    emit("changed");
  } catch (value) {
    formError.value = errorMessage(value, "保存项目失败");
  } finally {
    saving.value = false;
  }
}

/* 标签 */
const labelName = ref("");
const labelColor = ref("#7c3aed");
const labelSaving = ref(false);
const editingLabelId = ref<string | null>(null);
const editLabelName = ref("");
const editLabelColor = ref("#7c3aed");
const labelPendingId = ref<string | null>(null);
const confirmLabelId = ref<string | null>(null);

async function createLabel(): Promise<void> {
  actionError.value = null;
  if (!labelName.value.trim()) return;
  labelSaving.value = true;
  try {
    await store.createLabel(labelName.value.trim(), labelColor.value);
    labelName.value = "";
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "创建标签失败");
  } finally {
    labelSaving.value = false;
  }
}

function startEditLabel(id: string, currentName: string, currentColor: string): void {
  editingLabelId.value = id;
  editLabelName.value = currentName;
  editLabelColor.value = currentColor;
  confirmLabelId.value = null;
}

async function saveLabel(id: string): Promise<void> {
  actionError.value = null;
  if (!editLabelName.value.trim()) return;
  labelPendingId.value = id;
  try {
    await store.updateLabel(id, editLabelName.value.trim(), editLabelColor.value);
    editingLabelId.value = null;
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "更新标签失败");
  } finally {
    labelPendingId.value = null;
  }
}

async function removeLabel(id: string): Promise<void> {
  if (confirmLabelId.value !== id) {
    confirmLabelId.value = id;
    return;
  }
  actionError.value = null;
  labelPendingId.value = id;
  try {
    await store.removeLabel(id);
    confirmLabelId.value = null;
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "删除标签失败");
  } finally {
    labelPendingId.value = null;
  }
}

/* 模块 */
interface ModuleRow {
  module: ProjectModule;
  level: number;
}

const moduleRows = computed<ModuleRow[]>(() => {
  const byParent = new Map<string | null, ProjectModule[]>();
  for (const item of store.modules) {
    const key = item.parentId;
    const list = byParent.get(key) ?? [];
    list.push(item);
    byParent.set(key, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }
  const rows: ModuleRow[] = [];
  const walk = (parentId: string | null, level: number): void => {
    for (const module of byParent.get(parentId) ?? []) {
      rows.push({ module, level });
      if (level < 2) walk(module.id, level + 1);
    }
  };
  walk(null, 0);
  return rows;
});

const moduleName = ref("");
const moduleParentId = ref("");
const moduleOwnerId = ref("");
const moduleSaving = ref(false);
const editingModuleId = ref<string | null>(null);
const editModuleName = ref("");
const editModuleParentId = ref("");
const editModuleOwnerId = ref("");
const modulePendingId = ref<string | null>(null);

const NONE = "__none__";
const moduleParentSelect = computed<string>({
  get: () => moduleParentId.value || NONE,
  set: (value) => { moduleParentId.value = value === NONE ? "" : value; },
});
const moduleOwnerSelect = computed<string>({
  get: () => moduleOwnerId.value || NONE,
  set: (value) => { moduleOwnerId.value = value === NONE ? "" : value; },
});
const editModuleParentSelect = computed<string>({
  get: () => editModuleParentId.value || NONE,
  set: (value) => { editModuleParentId.value = value === NONE ? "" : value; },
});
const editModuleOwnerSelect = computed<string>({
  get: () => editModuleOwnerId.value || NONE,
  set: (value) => { editModuleOwnerId.value = value === NONE ? "" : value; },
});
const confirmModuleId = ref<string | null>(null);

function moduleOwnerName(ownerId: string | null): string {
  if (!ownerId) return "";
  const member = store.members.find((entry) => entry.userId === ownerId);
  return member ? memberName(member) : "未知成员";
}

function descendantIds(id: string): Set<string> {  const result = new Set<string>();
  const walk = (parentId: string): void => {
    for (const item of store.modules.filter((entry) => entry.parentId === parentId)) {
      if (result.has(item.id)) continue;
      result.add(item.id);
      walk(item.id);
    }
  };
  walk(id);
  return result;
}

const editParentOptions = computed(() => {
  const blocked = editingModuleId.value
    ? new Set([editingModuleId.value, ...descendantIds(editingModuleId.value)])
    : new Set<string>();
  return moduleRows.value.filter((row) => !blocked.has(row.module.id));
});

async function createModule(): Promise<void> {
  actionError.value = null;
  if (!moduleName.value.trim()) return;
  moduleSaving.value = true;
  try {
    await store.createModule({
      name: moduleName.value.trim(),
      parentId: moduleParentId.value || undefined,
      ownerId: moduleOwnerId.value || undefined,
    });
    moduleName.value = "";
    moduleParentId.value = "";
    moduleOwnerId.value = "";
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "创建模块失败");
  } finally {
    moduleSaving.value = false;
  }
}

function startEditModule(module: ProjectModule): void {
  editingModuleId.value = module.id;
  editModuleName.value = module.name;
  editModuleParentId.value = module.parentId ?? "";
  editModuleOwnerId.value = module.ownerId ?? "";
  confirmModuleId.value = null;
}

async function saveModule(id: string): Promise<void> {
  actionError.value = null;
  if (!editModuleName.value.trim()) return;
  modulePendingId.value = id;
  try {
    await store.updateModule(id, {
      name: editModuleName.value.trim(),
      parentId: editModuleParentId.value || null,
      ownerId: editModuleOwnerId.value || null,
    });
    editingModuleId.value = null;
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "更新模块失败");
  } finally {
    modulePendingId.value = null;
  }
}

async function toggleArchive(module: ProjectModule): Promise<void> {
  actionError.value = null;
  modulePendingId.value = module.id;
  try {
    await store.updateModule(module.id, { isArchived: !module.isArchived });
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "更新模块失败");
  } finally {
    modulePendingId.value = null;
  }
}

async function removeModule(module: ProjectModule): Promise<void> {
  if (confirmModuleId.value !== module.id) {
    confirmModuleId.value = module.id;
    return;
  }
  actionError.value = null;
  modulePendingId.value = module.id;
  try {
    await store.removeModule(module.id);
    confirmModuleId.value = null;
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "删除模块失败，请先处理子模块");
  } finally {
    modulePendingId.value = null;
  }
}

/* 删除项目 */
const confirmDeleteProject = ref(false);
const deleting = ref(false);
const deleteError = ref<string | null>(null);

async function deleteProject(): Promise<void> {
  if (!confirmDeleteProject.value) {
    confirmDeleteProject.value = true;
    return;
  }
  deleteError.value = null;
  deleting.value = true;
  try {
    await store.deleteProject();
    emit("deleted");
  } catch (value) {
    deleteError.value = errorMessage(value, "删除项目失败");
    confirmDeleteProject.value = false;
  } finally {
    deleting.value = false;
  }
}
</script>

<template>
  <div class="space-y-4">
    <p
      v-if="actionError"
      role="alert"
      class="flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive"
    >
      <span>{{ actionError }}</span>
      <button type="button" class="shrink-0 underline" @click="actionError = null">关闭</button>
    </p>

    <section class="rounded-[16px] border bg-card p-4 shadow-[var(--shadow-card)]">
      <header class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-[15px] font-bold tracking-[-.02em]">基本信息</h2>
          <p class="mt-1 text-[11px] text-muted-foreground">项目标识创建后不可修改，其余信息负责人或管理员可调整。</p>
        </div>
        <Badge variant="outline" class="shrink-0 font-mono text-[10px]">{{ store.project?.key }}</Badge>
      </header>

      <form class="mt-3.5 grid gap-3.5 sm:grid-cols-2" @submit.prevent="saveProject">
        <label class="block sm:col-span-2">
          <span class="field-label">项目名称</span>
          <Input v-model="name" :disabled="!store.canManage" maxlength="128" class="h-9" />
        </label>
        <label class="block sm:col-span-2">
          <span class="field-label">项目描述</span>
          <textarea
            v-model="description"
            class="field-textarea min-h-20"
            maxlength="2000"
            :disabled="!store.canManage"
            placeholder="项目背景与目标"
          />
        </label>
        <label class="block">
          <span class="field-label">状态</span>
          <Select v-model="status" :disabled="!store.canManage">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="item in projectStatusOptions" :key="item.value" :value="item.value">
                {{ item.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>
        <label class="block">
          <span class="field-label">可见性</span>
          <Select v-model="visibility" :disabled="!store.canManage">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="(label, value) in visibilityLabels" :key="value" :value="value">
                {{ label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>
        <label class="block">
          <span class="field-label">开始日期</span>
          <DatePicker v-model="startDate" class="w-full" :max="endDate" :disabled="!store.canManage" />
        </label>
        <label class="block">
          <span class="field-label">结束日期</span>
          <DatePicker v-model="endDate" class="w-full" :min="startDate" :disabled="!store.canManage" />
        </label>

        <p
          v-if="formError"
          role="alert"
          class="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive sm:col-span-2"
        >
          {{ formError }}
        </p>

        <div v-if="store.canManage" class="flex justify-end sm:col-span-2">
          <Button type="submit" size="sm" class="gap-1.5" :disabled="saving">
            <LoaderCircle v-if="saving" class="size-3.5 animate-spin" aria-hidden="true" />
            <Save v-else class="size-3.5" aria-hidden="true" />
            保存修改
          </Button>
        </div>
      </form>
    </section>

    <section class="rounded-[16px] border bg-card p-4 shadow-[var(--shadow-card)]">
      <header class="flex items-center gap-2">
        <Tag class="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 class="text-[15px] font-bold tracking-[-.02em]">标签</h2>
        <span class="text-[10.5px] text-muted-foreground">{{ store.labels.length }} 个</span>
      </header>

      <div class="mt-3 space-y-1.5">
        <div
          v-for="label in store.labels"
          :key="label.id"
          class="flex items-center gap-2 rounded-lg border bg-surface-subtle px-2.5 py-1.5"
        >
          <template v-if="editingLabelId === label.id">
            <input v-model="editLabelColor" type="color" class="size-6 cursor-pointer rounded border-0 bg-transparent p-0" aria-label="标签颜色" />
            <Input v-model="editLabelName" maxlength="32" class="h-7 flex-1 text-xs" />
            <Button size="sm" class="h-7 px-2 text-[10.5px]" :disabled="labelPendingId === label.id" @click="saveLabel(label.id)">
              保存
            </Button>
            <Button size="sm" variant="ghost" class="h-7 px-2 text-[10.5px]" @click="editingLabelId = null">取消</Button>
          </template>
          <template v-else>
            <span class="size-3 rounded-full" :style="{ backgroundColor: label.color }" aria-hidden="true" />
            <span class="flex-1 truncate text-[12px]">{{ label.name }}</span>
            <template v-if="store.canManage">
              <button
                type="button"
                class="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                title="编辑标签"
                @click="startEditLabel(label.id, label.name, label.color)"
              >
                <Pencil class="size-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="grid h-6 place-items-center rounded-md px-1.5 text-[10px] transition-colors"
                :class="confirmLabelId === label.id ? 'text-destructive' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'"
                :disabled="labelPendingId === label.id"
                :title="confirmLabelId === label.id ? '再次点击确认删除' : '删除标签'"
                @click="removeLabel(label.id)"
              >
                <LoaderCircle v-if="labelPendingId === label.id" class="size-3 animate-spin" aria-hidden="true" />
                <Trash2 v-else class="size-3" aria-hidden="true" />
                {{ confirmLabelId === label.id ? "确认" : "" }}
              </button>
            </template>
          </template>
        </div>
        <p v-if="!store.labels.length" class="text-[11px] text-muted-foreground">还没有标签</p>
      </div>

      <form v-if="store.canManage" class="mt-3 flex items-center gap-2" @submit.prevent="createLabel">
        <input v-model="labelColor" type="color" class="size-8 shrink-0 cursor-pointer rounded-md border border-input bg-card p-0.5" aria-label="标签颜色" />
        <Input v-model="labelName" placeholder="新标签名称" maxlength="32" class="h-8 flex-1 text-xs" />
        <Button type="submit" size="sm" class="h-8 gap-1 text-[11px]" :disabled="labelSaving">
          <LoaderCircle v-if="labelSaving" class="size-3 animate-spin" aria-hidden="true" />
          <Plus v-else class="size-3" aria-hidden="true" />
          添加
        </Button>
      </form>
    </section>

    <section class="rounded-[16px] border bg-card p-4 shadow-[var(--shadow-card)]">
      <header class="flex items-center gap-2">
        <Boxes class="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 class="text-[15px] font-bold tracking-[-.02em]">模块</h2>
        <span class="text-[10.5px] text-muted-foreground">{{ store.modules.length }} 个</span>
      </header>
      <p class="mt-1 text-[11px] text-muted-foreground">模块支持最多 3 级父子层级，可用来归类工作项。</p>

      <div class="mt-3 space-y-1.5">
        <div
          v-for="row in moduleRows"
          :key="row.module.id"
          class="rounded-lg border bg-surface-subtle px-2.5 py-1.5"
          :style="{ marginLeft: `${row.level * 18}px` }"
        >
          <div class="flex items-center gap-2">
            <template v-if="editingModuleId === row.module.id">
              <Input v-model="editModuleName" maxlength="64" class="h-7 flex-1 text-xs" />
              <Select v-model="editModuleParentSelect">
                <SelectTrigger size="sm" class="w-32 bg-card text-[11px]" aria-label="父模块">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="NONE">顶层模块</SelectItem>
                  <SelectItem v-for="option in editParentOptions" :key="option.module.id" :value="option.module.id">
                    {{ "—".repeat(option.level) }} {{ option.module.name }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <Select v-model="editModuleOwnerSelect">
                <SelectTrigger size="sm" class="w-28 bg-card text-[11px]" aria-label="模块负责人">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="NONE">无负责人</SelectItem>
                  <SelectItem v-for="member in store.members" :key="member.userId" :value="member.userId">
                    {{ memberName(member) }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <Button size="sm" class="h-7 px-2 text-[10.5px]" :disabled="modulePendingId === row.module.id" @click="saveModule(row.module.id)">
                保存
              </Button>
              <Button size="sm" variant="ghost" class="h-7 px-2 text-[10.5px]" @click="editingModuleId = null">取消</Button>
            </template>
            <template v-else>
              <span class="flex-1 truncate text-[12px]" :class="row.module.isArchived ? 'text-muted-foreground line-through' : ''">
                {{ row.module.name }}
              </span>
              <Badge v-if="row.module.isArchived" variant="outline" class="text-[9.5px]">已归档</Badge>
              <span v-if="row.module.ownerId" class="text-[10px] text-muted-foreground">
                {{ moduleOwnerName(row.module.ownerId) }}
              </span>
              <template v-if="store.canManage">
                <button
                  type="button"
                  class="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  :title="row.module.isArchived ? '取消归档' : '归档模块'"
                  :disabled="modulePendingId === row.module.id"
                  @click="toggleArchive(row.module)"
                >
                  <ArchiveRestore v-if="row.module.isArchived" class="size-3" aria-hidden="true" />
                  <Archive v-else class="size-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  title="编辑模块"
                  @click="startEditModule(row.module)"
                >
                  <Pencil class="size-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="grid h-6 place-items-center rounded-md px-1.5 text-[10px] transition-colors"
                  :class="confirmModuleId === row.module.id ? 'text-destructive' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'"
                  :disabled="modulePendingId === row.module.id"
                  :title="confirmModuleId === row.module.id ? '再次点击确认删除' : '删除模块'"
                  @click="removeModule(row.module)"
                >
                  <LoaderCircle v-if="modulePendingId === row.module.id" class="size-3 animate-spin" aria-hidden="true" />
                  <Trash2 v-else class="size-3" aria-hidden="true" />
                  {{ confirmModuleId === row.module.id ? "确认" : "" }}
                </button>
              </template>
            </template>
          </div>
        </div>
        <p v-if="!moduleRows.length" class="text-[11px] text-muted-foreground">还没有模块</p>
      </div>

      <form v-if="store.canManage" class="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px_140px_auto]" @submit.prevent="createModule">
        <Input v-model="moduleName" placeholder="新模块名称" maxlength="64" class="h-8 text-xs" />
        <Select v-model="moduleParentSelect">
          <SelectTrigger size="sm" class="w-full bg-card text-[11px]" aria-label="父模块">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem :value="NONE">顶层模块</SelectItem>
            <SelectItem v-for="row in moduleRows" :key="row.module.id" :value="row.module.id">
              {{ "—".repeat(row.level) }} {{ row.module.name }}
            </SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="moduleOwnerSelect">
          <SelectTrigger size="sm" class="w-full bg-card text-[11px]" aria-label="模块负责人">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem :value="NONE">无负责人</SelectItem>
            <SelectItem v-for="member in store.members" :key="member.userId" :value="member.userId">
              {{ memberName(member) }}
            </SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" size="sm" class="h-8 gap-1 text-[11px]" :disabled="moduleSaving">
          <LoaderCircle v-if="moduleSaving" class="size-3 animate-spin" aria-hidden="true" />
          <Plus v-else class="size-3" aria-hidden="true" />
          添加
        </Button>
      </form>
    </section>

    <section v-if="store.canManage" class="rounded-[16px] border border-destructive/30 bg-destructive/5 p-4">
      <header class="flex items-center gap-2">
        <TriangleAlert class="size-4 text-destructive" aria-hidden="true" />
        <h2 class="text-[15px] font-bold tracking-[-.02em] text-destructive">删除项目</h2>
      </header>
      <p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        删除后项目会从列表中移除，工作项数据保留但不再可访问。创建于 {{ formatDate(store.project?.createdAt) }}。
      </p>
      <p v-if="deleteError" role="alert" class="mt-2 text-[11.5px] text-destructive">{{ deleteError }}</p>
      <Button
        variant="destructive"
        size="sm"
        class="mt-2.5 gap-1.5"
        :disabled="deleting"
        @click="deleteProject"
      >
        <LoaderCircle v-if="deleting" class="size-3.5 animate-spin" aria-hidden="true" />
        <Trash2 v-else class="size-3.5" aria-hidden="true" />
        {{ confirmDeleteProject ? "再次点击确认删除项目" : "删除项目" }}
      </Button>
    </section>
  </div>
</template>
