<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useDebounceFn } from "@vueuse/core";
import {
  ArrowLeft,
  ChevronRight,
  LayoutGrid,
  ListChecks,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
} from "lucide-vue-next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { WorkItem, WorkItemPriority } from "@/api/types";
import { useAuthStore } from "@/stores/auth";
import MembersPanel from "./components/MembersPanel.vue";
import ProjectSettingsPanel from "./components/ProjectSettingsPanel.vue";
import ReleasesPanel from "./components/ReleasesPanel.vue";
import SprintsPanel from "./components/SprintsPanel.vue";
import WorkItemBoard from "./components/WorkItemBoard.vue";
import WorkItemDialog from "./components/WorkItemDialog.vue";
import WorkItemList from "./components/WorkItemList.vue";
import {
  formatDate,
  memberName,
  pillStyle,
  priorityOptions,
  projectRoleLabels,
  projectStatusMeta,
  visibilityLabels,
} from "./format";
import { useWorkspaceStore } from "./store";

type TabKey = "items" | "sprints" | "releases" | "members" | "settings";

const props = defineProps<{ projectId: string }>();
const emit = defineEmits<{ back: []; changed: [] }>();

const auth = useAuthStore();
const store = useWorkspaceStore();

const tab = ref<TabKey>("items");
const view = ref<"board" | "list">("board");
const dialogOpen = ref(false);
const editingItem = ref<WorkItem | null>(null);
const defaultStatusId = ref<string | undefined>(undefined);
const refreshing = ref(false);

const project = computed(() => store.project);

const ALL = "__all__";
const typeFilter = computed<string>({
  get: () => store.filters.typeId || ALL,
  set: (value) => {
    store.filters.typeId = value === ALL ? "" : value;
    applyFilter();
  },
});
const statusFilter = computed<string>({
  get: () => store.filters.statusId || ALL,
  set: (value) => {
    store.filters.statusId = value === ALL ? "" : value;
    applyFilter();
  },
});
const assigneeFilter = computed<string>({
  get: () => store.filters.assigneeId || ALL,
  set: (value) => {
    store.filters.assigneeId = value === ALL ? "" : value;
    applyFilter();
  },
});
const sprintFilter = computed<string>({
  get: () => store.filters.sprintId || ALL,
  set: (value) => {
    store.filters.sprintId = value === ALL ? "" : value;
    applyFilter();
  },
});
const priorityFilter = computed<string>({
  get: () => store.filters.priority || ALL,
  set: (value) => {
    store.filters.priority = (value === ALL ? "" : value) as WorkItemPriority | "";
    applyFilter();
  },
});

const tabs = computed(() => [
  { key: "items" as TabKey, label: "工作项", count: store.itemTotal },
  { key: "sprints" as TabKey, label: "迭代", count: store.sprints.length },
  { key: "releases" as TabKey, label: "版本", count: store.releases.length },
  { key: "members" as TabKey, label: "成员", count: store.members.length },
  { key: "settings" as TabKey, label: "设置", count: null },
]);

const debouncedReload = useDebounceFn(() => {
  void store.loadItems();
}, 280);

watch(
  () => props.projectId,
  (id) => {
    tab.value = "items";
    view.value = "board";
    void store.open(id);
  },
  { immediate: true },
);

function reload(): void {
  if (!project.value) return;
  refreshing.value = true;
  void store.open(props.projectId).finally(() => {
    refreshing.value = false;
  });
}

function openCreate(statusId?: string): void {
  editingItem.value = null;
  defaultStatusId.value = statusId;
  dialogOpen.value = true;
}

function openItem(item: WorkItem): void {
  editingItem.value = item;
  defaultStatusId.value = undefined;
  dialogOpen.value = true;
}

function setView(next: "board" | "list"): void {
  if (view.value === next) return;
  view.value = next;
  store.filters.sort = next === "board" ? "manual" : "updated";
  if (next === "board") store.filters.statusId = "";
  void store.loadItems();
}

function applyFilter(): void {
  void store.loadItems();
}

function resetFilters(): void {
  store.filters.keyword = "";
  store.filters.typeId = "";
  store.filters.statusId = "";
  store.filters.assigneeId = "";
  store.filters.sprintId = "";
  store.filters.releaseId = "";
  store.filters.moduleId = "";
  store.filters.priority = "";
  void store.loadItems();
}

function filterSprint(sprintId: string): void {
  store.filters.sprintId = sprintId;
  tab.value = "items";
  view.value = "list";
  store.filters.sort = "updated";
  void store.loadItems();
}

function filterRelease(releaseId: string): void {
  store.filters.releaseId = releaseId;
  tab.value = "items";
  view.value = "list";
  store.filters.sort = "updated";
  void store.loadItems();
}

function onProjectChanged(): void {
  emit("changed");
}

function onDeleted(): void {
  emit("changed");
  emit("back");
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col text-sm">
    <div class="shrink-0 border-b bg-sidebar">
      <div class="mx-auto w-full max-w-[1160px] px-9 pt-3 max-sm:px-3.5">
        <div class="flex items-center gap-1.5 text-[11.5px] whitespace-nowrap text-muted-foreground">
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:bg-secondary hover:text-foreground"
            @click="emit('back')"
          >
            <ArrowLeft class="size-3.5" aria-hidden="true" />
            项目
          </button>
          <ChevronRight class="size-3" aria-hidden="true" />
          <span class="truncate">{{ project?.key ?? "…" }}</span>
        </div>

        <div v-if="store.loading && !project" class="flex h-32 items-center justify-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle class="size-4 animate-spin" aria-hidden="true" />
          正在加载项目…
        </div>

        <template v-else-if="project">
          <div class="mt-2 flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-[22px] leading-tight font-bold tracking-[-.03em]">{{ project.name }}</h1>
                <Badge class="border text-[10px]" :style="pillStyle(projectStatusMeta[project.status].color)">
                  {{ projectStatusMeta[project.status].label }}
                </Badge>
                <Badge v-if="project.memberRole" variant="secondary" class="text-[10px]">
                  {{ projectRoleLabels[project.memberRole] }}
                </Badge>
                <Badge v-if="auth.isAdmin && !project.memberRole" variant="outline" class="text-[10px]">
                  管理员
                </Badge>
              </div>
              <p class="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-muted-foreground">
                {{ project.description || "暂无项目描述" }}
              </p>
              <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground">
                <span>负责人：{{ project.owner?.displayName ?? project.owner?.username ?? "—" }}</span>
                <span>{{ visibilityLabels[project.visibility] }}</span>
                <span>{{ formatDate(project.startDate) }} ~ {{ formatDate(project.endDate) }}</span>
                <span>共 {{ store.itemTotal }} 个工作项</span>
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <Button size="sm" variant="outline" class="h-8 gap-1.5" :disabled="refreshing" @click="reload">
                <RefreshCw class="size-3.5" :class="refreshing ? 'animate-spin' : ''" aria-hidden="true" />
                刷新
              </Button>
              <Button v-if="store.canWrite" size="sm" class="h-8 gap-1.5" @click="openCreate()">
                <Plus class="size-3.5" aria-hidden="true" />
                新建工作项
              </Button>
            </div>
          </div>

          <nav class="mt-3 flex gap-1 overflow-x-auto" aria-label="项目分区">
            <button
              v-for="entry in tabs"
              :key="entry.key"
              type="button"
              class="relative -mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[12px] font-medium transition-colors"
              :class="
                tab === entry.key
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              "
              :aria-current="tab === entry.key ? 'page' : undefined"
              @click="tab = entry.key"
            >
              {{ entry.label }}
              <span
                v-if="entry.count !== null"
                class="rounded-full bg-secondary px-1.5 text-[10px] text-muted-foreground"
              >
                {{ entry.count }}
              </span>
            </button>
          </nav>
        </template>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
      <div class="mx-auto w-full max-w-[1160px] px-9 py-5 max-sm:px-3.5">
        <p
          v-if="store.error"
          role="alert"
          class="mb-4 flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive"
        >
          <span>{{ store.error }}</span>
          <button type="button" class="shrink-0 underline" @click="store.error = null">关闭</button>
        </p>

        <template v-if="project">
          <template v-if="tab === 'items'">
            <div class="flex flex-wrap items-center gap-2">
              <div class="relative w-52 max-sm:w-full">
                <Search
                  class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  v-model="store.filters.keyword"
                  type="search"
                  placeholder="搜索工作项标题…"
                  aria-label="搜索工作项"
                  class="h-8.5 bg-card pl-8 text-xs"
                  @update:model-value="debouncedReload"
                />
              </div>

              <Select v-model="typeFilter">
                <SelectTrigger size="sm" class="w-24 bg-card text-xs" aria-label="按类型筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="ALL">全部类型</SelectItem>
                  <SelectItem v-for="type in store.types" :key="type.id" :value="type.id">
                    {{ type.name }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="statusFilter">
                <SelectTrigger size="sm" class="w-24 bg-card text-xs" aria-label="按状态筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="ALL">全部状态</SelectItem>
                  <SelectItem v-for="status in store.statuses" :key="status.id" :value="status.id">
                    {{ status.name }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="assigneeFilter">
                <SelectTrigger size="sm" class="w-28 bg-card text-xs" aria-label="按负责人筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="ALL">全部负责人</SelectItem>
                  <SelectItem v-for="member in store.members" :key="member.userId" :value="member.userId">
                    {{ memberName(member) }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="sprintFilter">
                <SelectTrigger size="sm" class="w-24 bg-card text-xs" aria-label="按迭代筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="ALL">全部迭代</SelectItem>
                  <SelectItem v-for="sprint in store.sprints" :key="sprint.id" :value="sprint.id">
                    {{ sprint.name }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="priorityFilter">
                <SelectTrigger size="sm" class="w-22 bg-card text-xs" aria-label="按优先级筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem :value="ALL">优先级</SelectItem>
                  <SelectItem v-for="option in priorityOptions" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Button v-if="store.hasFilters" size="sm" variant="ghost" class="h-8.5 px-2 text-xs" @click="resetFilters">
                清除筛选
              </Button>

              <div class="ml-auto flex items-center rounded-lg border bg-card p-0.5" role="group" aria-label="视图切换">
                <button
                  type="button"
                  class="flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors"
                  :class="view === 'board' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground'"
                  :aria-pressed="view === 'board'"
                  @click="setView('board')"
                >
                  <LayoutGrid class="size-3.5" aria-hidden="true" />
                  看板
                </button>
                <button
                  type="button"
                  class="flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors"
                  :class="view === 'list' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground'"
                  :aria-pressed="view === 'list'"
                  @click="setView('list')"
                >
                  <ListChecks class="size-3.5" aria-hidden="true" />
                  列表
                </button>
              </div>
            </div>

            <div class="mt-3">
              <div
                v-if="store.itemsLoading && !store.items.length"
                class="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground"
              >
                <LoaderCircle class="size-4 animate-spin" aria-hidden="true" />
                正在加载工作项…
              </div>

              <WorkItemBoard
                v-else-if="view === 'board'"
                :columns="store.statusColumns"
                :can-write="store.canWrite"
                @open="openItem"
                @create="openCreate"
                @move="store.moveItem"
              />

              <WorkItemList
                v-else
                :items="store.items"
                :loading="store.itemsLoading"
                @open="openItem"
              />
            </div>

            <p class="mt-3 text-[10.5px] text-muted-foreground">
              显示 {{ store.items.length }} / {{ store.itemTotal }} 个工作项，点击条目查看详情
              <span v-if="store.canWrite && view === 'board'"> · 可拖动卡片切换状态</span>
            </p>
          </template>

          <SprintsPanel
            v-else-if="tab === 'sprints'"
            @filter-items="filterSprint"
            @changed="onProjectChanged"
          />

          <ReleasesPanel
            v-else-if="tab === 'releases'"
            @filter-items="filterRelease"
            @changed="onProjectChanged"
          />

          <MembersPanel v-else-if="tab === 'members'" @changed="onProjectChanged" />

          <ProjectSettingsPanel v-else @changed="onProjectChanged" @deleted="onDeleted" />
        </template>
      </div>
    </div>

    <WorkItemDialog
      :open="dialogOpen"
      :item="editingItem"
      :default-status-id="defaultStatusId"
      @close="dialogOpen = false"
      @saved="onProjectChanged"
    />
  </div>
</template>
