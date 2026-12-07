<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ChevronDown, Download, FolderTree, LayoutGrid, List, LoaderCircle, Plus, Search, SlidersHorizontal } from "lucide-vue-next";
import type { Project, WorkItem, WorkItemPriority } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppModal } from "@/components/ui/modal";
import { errorMessage } from "@/api/client";
import MembersPanel from "./components/MembersPanel.vue";
import ModuleFormDialog from "./components/ModuleFormDialog.vue";
import ProjectSettingsPanel from "./components/ProjectSettingsPanel.vue";
import ReleasesPanel from "./components/ReleasesPanel.vue";
import SprintsPanel from "./components/SprintsPanel.vue";
import WorkItemBoard from "./components/WorkItemBoard.vue";
import WorkItemDialog from "./components/WorkItemDialog.vue";
import WorkItemList from "./components/WorkItemList.vue";
import WorkItemTree, { type TreeGrouping } from "./components/WorkItemTree.vue";
import { formatDate, memberName, priorityOptions, sprintStatusMeta } from "./format";
import { exportWorkItems } from "./export";
import { useWorkspaceStore } from "./store";
import { historyArea, isReview, recordActions, recordArea, reviewReplacement, workspaceNavigation, type WorkspaceArea } from "./workspace";

const props = defineProps<{ projectId: string }>();
const area = defineModel<WorkspaceArea>("area", { required: true });
const emit = defineEmits<{ changed: [project: Project]; deleted: [] }>();
const store = useWorkspaceStore();

const views = [
  { id: "tree", label: "树形", icon: FolderTree },
  { id: "board", label: "看板", icon: LayoutGrid },
  { id: "list", label: "列表", icon: List },
] as const;
type View = (typeof views)[number]["id"];
const view = ref<View>("tree");
const grouping = ref<TreeGrouping>(area.value === "work" ? "type" : "module");
const settingsTab = ref<"general" | "members" | "releases">("general");
const sprintDetail = ref("");
const releaseDetail = ref("");
const keyword = ref("");
const moduleId = ref("");
const moduleDialogOpen = ref(false);
const moduleDialogParentId = computed(() => moduleId.value && moduleId.value !== "none" ? moduleId.value : "");
const statusId = ref("");
const assigneeId = ref("");
const priority = ref<WorkItemPriority | "">("");
const sprintFilter = ref("");
const dialogOpen = ref(false);
const editing = ref<WorkItem | null>(null);
const initialStatus = ref("");
const attaching = ref(false);
const attachingBusy = ref(false);
const attachIds = ref<string[]>([]);
const attachError = ref("");
const attachQuery = ref("");
const exporting = ref(false);
const exportError = ref("");
const exportNotice = ref("");
let noticeTimer: number | undefined;

const current = computed(() => workspaceNavigation.find((section) => section.id === area.value) ?? historyArea);
const sprint = computed(() => store.sprints.find((entry) => entry.id === sprintDetail.value));
const release = computed(() => store.releases.find((entry) => entry.id === releaseDetail.value));
const noReview = computed(() => area.value === "work" || area.value === "requirements");
const focusType = computed(() => store.types.find((type) => type.name === current.value.label) ??
  store.types.find((type) => recordArea(type.name) === area.value));
const recordAction = computed(() => {
  if (area.value === "requirements" || area.value === "defects" || area.value === "docs") return recordActions[area.value];
  return "";
});
const canCreate = computed(() => Boolean(!store.itemsLoading && store.canWrite && recordAction.value && focusType.value));
const showRecords = computed(() => Boolean(
  (area.value !== "settings" && area.value !== "sprints") || sprint.value || release.value,
));
const historical = computed(() => store.items.some((item) => !recordArea(item.typeName)));

function resetFilters(): void {
  keyword.value = "";
  moduleId.value = "";
  statusId.value = "";
  assigneeId.value = "";
  priority.value = "";
  sprintFilter.value = "";
}
function resetView(defaultGrouping: TreeGrouping): void {
  resetFilters();
  view.value = "tree";
  grouping.value = defaultGrouping;
}
watch(area, (section) => {
  sprintDetail.value = "";
  releaseDetail.value = "";
  settingsTab.value = "general";
  dialogOpen.value = false;
  moduleDialogOpen.value = false;
  attaching.value = false;
  exportError.value = "";
  exportNotice.value = "";
  resetView(section === "work" ? "type" : "module");
});
onMounted(() => void store.open(props.projectId));

const records = computed(() => {
  const replacement = reviewReplacement(store.statuses);
  return store.items.filter((item) => {
    const source = recordArea(item.typeName);
    if (sprint.value) return item.sprintId === sprint.value.id;
    if (release.value) return item.releaseId === release.value.id;
    if (area.value === "work") return Boolean(item.assigneeId) && (source === "requirements" || source === "defects");
    if (area.value === "history") return !source;
    return source === area.value;
  }).map((item) => {
    const typeName = recordArea(item.typeName) === "defects" ? "缺陷" : item.typeName;
    if (noReview.value && isReview({ name: item.statusName }) && replacement) {
      return { ...item, typeName, statusId: replacement.id, statusName: replacement.name,
        statusColor: replacement.color, statusCategory: replacement.category };
    }
    return typeName === item.typeName ? item : { ...item, typeName };
  });
});

const moduleOptions = computed(() => {
  const children = new Map<string | null, typeof store.modules>();
  for (const module of store.modules) {
    const entries = children.get(module.parentId) ?? [];
    entries.push(module);
    children.set(module.parentId, entries);
  }
  const result: { id: string; label: string }[] = [];
  function append(parent: string | null, depth: number): void {
    for (const module of children.get(parent) ?? []) {
      result.push({ id: module.id, label: "　".repeat(depth) + module.name + (module.isArchived ? "（已归档）" : "") });
      append(module.id, depth + 1);
    }
  }
  append(null, 0);
  return result;
});
const moduleScope = computed(() => {
  const ids = new Set([moduleId.value]);
  if (!moduleId.value) return ids;
  for (let level = 0; level < 3; level++) {
    for (const module of store.modules) if (module.parentId && ids.has(module.parentId)) ids.add(module.id);
  }
  return ids;
});

const options = computed(() => store.statuses.filter((status) =>
  (!noReview.value || !isReview(status)) &&
  (!recordAction.value || store.types.some((type) => recordArea(type.name) === area.value &&
    type.statuses.some((available) => available.id === status.id))),
));
const filterKey = computed(() => [keyword.value.trim(), moduleId.value, statusId.value, assigneeId.value,
  priority.value, sprintFilter.value].filter(Boolean).join("|"));
const matches = computed(() => {
  const query = keyword.value.trim().toLowerCase();
  return records.value.filter((item) =>
    (!query || (item.title + " " + item.key).toLowerCase().includes(query)) &&
    (!moduleId.value || moduleScope.value.has(item.moduleId ?? "none")) &&
    (!statusId.value || statusId.value === item.statusId) &&
    (!assigneeId.value || assigneeId.value === (item.assigneeId ?? "none")) &&
    (!priority.value || priority.value === item.priority) &&
    (!sprintFilter.value || sprintFilter.value === (item.sprintId ?? "none")),
  );
});
const columns = computed(() => options.value.filter((status) => !statusId.value || status.id === statusId.value)
  .map((status) => ({ status, items: matches.value.filter((item) => item.statusId === status.id) })));
const stats = computed(() => [
  { label: "全部", count: records.value.length },
  { label: "待处理", count: records.value.filter((item) => item.statusCategory === "todo").length },
  { label: "进行中", count: records.value.filter((item) => item.statusCategory === "in_progress").length },
  { label: "已完成", count: records.value.filter((item) => item.statusCategory === "done" || item.statusCategory === "closed").length },
]);
const attachCandidates = computed(() => {
  const query = attachQuery.value.trim().toLowerCase();
  return store.items.filter((item) => !item.sprintId && item.statusCategory !== "done" && item.statusCategory !== "closed" &&
    Boolean(recordArea(item.typeName)) && (!query || (item.key + " " + item.title).toLowerCase().includes(query)));
});

function create(status?: string): void {
  if (!canCreate.value) return;
  editing.value = null;
  initialStatus.value = status ?? "";
  dialogOpen.value = true;
}
function open(item: WorkItem): void {
  editing.value = store.items.find((entry) => entry.id === item.id) ?? item;
  dialogOpen.value = true;
}
function move(id: string, target: string): void {
  const item = store.items.find((entry) => entry.id === id);
  if (!item || !store.types.find((entry) => entry.id === item.typeId)?.statuses.some((status) => status.id === target)) return;
  void store.moveItem(id, target);
}
function filterSprint(id: string): void {
  sprintDetail.value = id;
  resetView("type");
}
function filterRelease(id: string): void {
  releaseDetail.value = id;
  resetView("type");
}
function startAttach(): void {
  attachIds.value = [];
  attachQuery.value = "";
  attachError.value = "";
  attaching.value = true;
}
async function attach(): Promise<void> {
  if (!sprint.value || attachingBusy.value || !store.canWrite) return;
  attachingBusy.value = true;
  attachError.value = "";
  const sprintId = sprint.value.id;
  const selected = new Set(attachIds.value);
  const pending = store.items.filter((item) => selected.has(item.id) && !item.sprintId &&
    item.statusCategory !== "done" && item.statusCategory !== "closed");
  try {
    const results = await Promise.allSettled(pending.map((item) => store.updateItem(item.id, { sprintId })));
    const failed = pending.filter((_, index) => results[index]?.status === "rejected");
    if (!failed.length) {
      attaching.value = false;
      return;
    }
    attachIds.value = failed.map((item) => item.id);
    const first = results.find((result) => result.status === "rejected");
    if (first) attachError.value = errorMessage(first.reason, "部分事项未能纳入迭代");
  } finally {
    attachingBusy.value = false;
  }
}

function flashNotice(message: string): void {
  exportNotice.value = message;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    exportNotice.value = "";
  }, 4000);
}

async function exportRecords(): Promise<void> {
  if (exporting.value || !store.project) return;
  const items = matches.value;
  if (!items.length) return;
  exporting.value = true;
  exportError.value = "";
  exportNotice.value = "";
  try {
    const saved = await exportWorkItems({
      project: store.project,
      title: sprint.value?.name ?? release.value?.name ?? current.value.label,
      items,
      modules: store.modules,
    });
    if (saved) flashNotice(`已按模块导出 ${items.length} 条记录`);
  } catch (value) {
    exportError.value = errorMessage(value, "导出 Excel 失败");
  } finally {
    exporting.value = false;
  }
}

onBeforeUnmount(() => window.clearTimeout(noticeTimer));
</script>

<template>
  <div class="mx-auto w-full max-w-[1600px] px-6 py-6 xl:px-8">
    <div v-if="store.error" role="alert" class="mb-4 flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-card p-3 text-sm">
      {{ store.error }}
      <Button variant="outline" size="sm" @click="store.open(projectId)">重试</Button>
    </div>
    <div v-if="store.projectId !== projectId || store.loading || (!store.project && !store.error)" class="grid min-h-48 place-content-center text-sm text-muted-foreground" role="status">
      <span class="flex items-center gap-2"><LoaderCircle class="size-4 animate-spin" aria-hidden="true" /> 正在加载项目…</span>
    </div>
    <template v-else-if="store.project">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-3">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <component :is="current.icon" class="size-5" aria-hidden="true" />
          </span>
          <div>
            <h1 class="text-2xl leading-tight font-bold">{{ sprint?.name ?? release?.name ?? current.label }}</h1>
            <p v-if="area === 'work'" class="mt-1 text-sm text-muted-foreground">已分配负责人的需求和缺陷</p>
            <p v-else-if="sprint" class="mt-1 text-sm text-muted-foreground">
              {{ formatDate(sprint.startDate) }} – {{ formatDate(sprint.endDate) }} · {{ sprintStatusMeta[sprint.status].label }}
            </p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button v-if="sprint" variant="outline" size="sm" @click="sprintDetail = ''">全部迭代</Button>
          <Button v-if="sprint && store.canWrite" size="sm" @click="startAttach"><Plus class="size-4" aria-hidden="true" /> 纳入迭代</Button>
          <Button v-if="release" variant="outline" size="sm" @click="releaseDetail = ''">全部版本</Button>
          <Button v-if="area === 'history'" variant="outline" size="sm" @click="area = 'settings'">项目设置</Button>
          <Button v-if="area === 'requirements' && store.canManage" variant="outline" size="sm" @click="moduleDialogOpen = true">
            <Plus class="size-4" aria-hidden="true" /> 新建模块
          </Button>
          <Button v-if="canCreate" size="sm" @click="create()"><Plus class="size-4" aria-hidden="true" /> {{ recordAction }}</Button>
        </div>
      </div>

      <template v-if="showRecords">
        <div v-if="!sprint && !release" class="mb-5 grid grid-cols-2 gap-2 md:grid-cols-4">
          <div v-for="stat in stats" :key="stat.label" class="rounded-xl border bg-card px-3 py-2.5">
            <p class="text-sm text-muted-foreground">{{ stat.label }}</p>
            <p class="text-xl font-bold tabular-nums">{{ stat.count }}</p>
          </div>
        </div>
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-semibold">{{ sprint ? "迭代内事项" : release ? "版本内事项" : "记录" }}</h2>
            <span class="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">{{ matches.length }}</span>
          </div>
          <div class="flex gap-0.5 rounded-lg border bg-secondary p-0.5" role="group" aria-label="事项视图">
            <button v-for="option in views" :key="option.id" type="button" class="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs"
              :class="view === option.id ? 'bg-card font-semibold shadow-sm' : 'text-muted-foreground'"
              :aria-pressed="view === option.id" @click="view = option.id">
              <component :is="option.icon" class="size-4" aria-hidden="true" /> {{ option.label }}
            </button>
          </div>
        </div>
        <div class="mb-4 flex flex-wrap items-center gap-2">
          <div class="relative w-56">
            <Search class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input v-model="keyword" type="search" maxlength="100" class="h-9 bg-card pl-8 text-sm" placeholder="搜索标题或编号" aria-label="搜索事项" />
          </div>
          <select v-model="moduleId" class="workspace-filter" aria-label="项目模块">
            <option value="">项目模块</option>
            <option v-for="module in moduleOptions" :key="module.id" :value="module.id">{{ module.label }}</option>
            <option value="none">未分配模块</option>
          </select>
          <select v-model="assigneeId" class="workspace-filter" aria-label="负责人">
            <option value="">负责人</option>
            <option v-for="member in store.members" :key="member.userId" :value="member.userId">{{ memberName(member) }}</option>
            <option v-if="area !== 'work'" value="none">未分配</option>
          </select>
          <select v-model="statusId" class="workspace-filter" aria-label="状态">
            <option value="">状态</option>
            <option v-for="status in options" :key="status.id" :value="status.id">{{ status.name }}</option>
          </select>
          <details class="relative">
            <summary class="workspace-filter flex cursor-pointer list-none items-center gap-1.5">
              <SlidersHorizontal class="size-4" aria-hidden="true" /> 更多筛选 <ChevronDown class="size-3" aria-hidden="true" />
            </summary>
            <div class="absolute top-full left-0 z-20 mt-1 grid min-w-44 gap-2 rounded-lg border bg-card p-3 shadow-lg">
              <label class="grid gap-1 text-xs">优先级
                <select v-model="priority" class="workspace-filter">
                  <option value="">全部优先级</option>
                  <option v-for="entry in priorityOptions" :key="entry.value" :value="entry.value">{{ entry.label }}</option>
                </select>
              </label>
              <label v-if="!sprint" class="grid gap-1 text-xs">迭代
                <select v-model="sprintFilter" class="workspace-filter">
                  <option value="">全部迭代</option>
                  <option v-for="entry in store.sprints" :key="entry.id" :value="entry.id">{{ entry.name }}</option>
                  <option value="none">未排入迭代</option>
                </select>
              </label>
            </div>
          </details>
          <Button v-if="filterKey" variant="ghost" size="sm" @click="resetFilters">清除筛选</Button>
          <div class="ml-auto flex items-center gap-2">
            <span v-if="exportNotice" role="status" class="text-xs text-muted-foreground">{{ exportNotice }}</span>
            <Button variant="outline" size="sm" title="按模块导出当前筛选结果为 Excel" :disabled="exporting || !matches.length"
              @click="exportRecords">
              <LoaderCircle v-if="exporting" class="size-4 animate-spin" aria-hidden="true" />
              <Download v-else class="size-4" aria-hidden="true" />
              导出
            </Button>
          </div>
        </div>
        <p v-if="exportError" role="alert" class="mb-3 text-sm text-destructive">{{ exportError }}</p>
        <div v-if="store.itemsLoading && !store.items.length" role="status" class="py-10 text-center text-sm text-muted-foreground">正在加载事项…</div>
        <WorkItemTree v-else-if="view === 'tree'" :key="[area, sprintDetail, releaseDetail].join('/')" v-model:grouping="grouping"
          :items="matches" :modules="store.modules" :sprints="store.sprints" :filter-key="filterKey" @open="open" />
        <WorkItemBoard v-else-if="view === 'board'" :columns="columns" :can-write="store.canWrite" :can-create="canCreate"
          @open="open" @move="move" @create="create" />
        <WorkItemList v-else :items="matches" :loading="store.itemsLoading" @open="open" />
      </template>

      <SprintsPanel v-else-if="area === 'sprints'" @filter-items="filterSprint" />
      <template v-else-if="area === 'settings'">
        <div class="mb-4 flex flex-wrap gap-1 border-b pb-2" role="group" aria-label="项目设置分区">
          <Button v-for="[id, label] in [['general', '基本信息与模块'], ['members', '成员'], ['releases', '版本']] as const" :key="id"
            :variant="settingsTab === id ? 'secondary' : 'ghost'" size="sm" :aria-pressed="settingsTab === id" @click="settingsTab = id">{{ label }}</Button>
          <Button v-if="historical" variant="ghost" size="sm" @click="area = 'history'">历史事项</Button>
        </div>
        <ProjectSettingsPanel v-if="settingsTab === 'general'" @changed="store.project && emit('changed', store.project)" @deleted="emit('deleted')" />
        <MembersPanel v-else-if="settingsTab === 'members'" @changed="store.project && emit('changed', store.project)" />
        <ReleasesPanel v-else @filter-items="filterRelease" />
      </template>
    </template>

    <ModuleFormDialog :open="moduleDialogOpen" :default-parent-id="moduleDialogParentId" @close="moduleDialogOpen = false" />
    <WorkItemDialog :open="dialogOpen" :item="editing" :default-type-id="focusType?.id" :default-status-id="initialStatus"
      :default-module-id="moduleId === 'none' ? '' : moduleId" :default-sprint-id="sprintFilter === 'none' ? '' : sprintFilter"
      :hide-review="noReview" :create-label="recordAction" @close="dialogOpen = false" />
    <AppModal :open="attaching" title="纳入迭代" :close-on-backdrop="!attachingBusy" @close="!attachingBusy && (attaching = false)">
      <Input v-model="attachQuery" type="search" placeholder="搜索未排期事项" aria-label="搜索未排期事项" />
      <p v-if="attachError" role="alert" class="my-2 text-sm text-destructive">{{ attachError }}</p>
      <p v-if="!attachCandidates.length" class="py-6 text-center text-sm text-muted-foreground">暂无符合条件的未排期事项</p>
      <label v-for="item in attachCandidates" :key="item.id" class="flex cursor-pointer items-center gap-2 border-b py-2.5 text-sm">
        <input v-model="attachIds" :value="item.id" :disabled="attachingBusy" type="checkbox" class="accent-primary" />
        <span class="font-mono text-xs text-muted-foreground">{{ item.key }}</span>
        <span>{{ item.title }}</span>
      </label>
      <template #footer>
        <Button variant="outline" :disabled="attachingBusy" @click="attaching = false">取消</Button>
        <Button :disabled="attachingBusy || !attachIds.length" @click="attach">纳入 {{ attachIds.length }} 项</Button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.workspace-filter { min-height: 36px; max-width: 180px; border: 1px solid var(--border); border-radius: 8px; padding: 0 8px; background: var(--card); color: var(--foreground); font-size: 13px; }
.workspace-filter:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
</style>
