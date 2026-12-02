<script setup lang="ts">
import { computed, onActivated, ref, watch } from "vue";
import { useDebounceFn } from "@vueuse/core";
import {
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  LoaderCircle,
  LogIn,
  Plus,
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
import { projectApi } from "@/api";
import { errorMessage } from "@/api/client";
import type { Project, ProjectStatus } from "@/api/types";
import { useAuthStore } from "@/stores/auth";
import ProjectDetailView from "./ProjectDetailView.vue";
import ProjectFormDialog from "./components/ProjectFormDialog.vue";
import {
  formatDate,
  pillStyle,
  projectRoleLabels,
  projectStatusMeta,
  projectStatusOptions,
  visibilityLabels,
} from "./format";

const auth = useAuthStore();

const projects = ref<Project[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = 12;
const keyword = ref("");
const status = ref<"" | ProjectStatus>("");
const ALL_STATUSES = "__all__";
const statusSelect = computed<string>({
  get: () => status.value || ALL_STATUSES,
  set: (value) => {
    status.value = value === ALL_STATUSES ? "" : (value as ProjectStatus);
    reloadFirstPage();
  },
});
const loading = ref(false);
const error = ref<string | null>(null);

const selectedId = ref<string | null>(null);
const dialogOpen = ref(false);

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));

async function load(): Promise<void> {
  if (!auth.isAuthenticated) {
    projects.value = [];
    total.value = 0;
    loading.value = false;
    return;
  }
  loading.value = true;
  error.value = null;
  try {
    const result = await projectApi.list({
      page: page.value,
      pageSize,
      keyword: keyword.value.trim() || undefined,
      status: status.value || undefined,
    });
    projects.value = result.items;
    total.value = result.total;
  } catch (value) {
    error.value = errorMessage(value, "加载项目失败");
  } finally {
    loading.value = false;
  }
}

const debouncedLoad = useDebounceFn(() => {
  page.value = 1;
  void load();
}, 280);

function reloadFirstPage(): void {
  page.value = 1;
  void load();
}

function openProject(id: string): void {
  selectedId.value = id;
}

function openCreate(): void {
  dialogOpen.value = true;
}

function turnPage(delta: number): void {
  const next = Math.min(totalPages.value, Math.max(1, page.value + delta));
  if (next === page.value) return;
  page.value = next;
  void load();
}

function onSaved(project: Project): void {
  selectedId.value = project.id;
  total.value += 1;
}

function closeDetail(): void {
  selectedId.value = null;
  void load();
}

onActivated(() => {
  if (auth.isAuthenticated) void load();
});

watch(
  () => auth.isAuthenticated,
  (authenticated) => {
    if (authenticated) {
      page.value = 1;
      void load();
      return;
    }
    selectedId.value = null;
    dialogOpen.value = false;
    projects.value = [];
    total.value = 0;
    error.value = null;
  },
);
</script>

<template>
  <ProjectDetailView
    v-if="selectedId"
    :project-id="selectedId"
    @back="closeDetail"
    @changed="load"
  />

  <div v-else class="flex h-full min-h-0 flex-col text-sm">
    <div class="h-16 shrink-0 border-b bg-sidebar max-sm:h-14">
      <div class="mx-auto flex h-full w-full max-w-[1160px] items-center justify-between gap-3 px-9 max-sm:px-3.5">
        <div class="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
          <span>工位</span>
          <ChevronRight class="size-3.5" aria-hidden="true" />
          <strong class="font-semibold text-foreground">项目</strong>
        </div>

        <div class="flex items-center gap-2">
          <template v-if="auth.isAuthenticated">
            <div class="relative w-52 max-sm:hidden">
              <Search
                class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                v-model="keyword"
                type="search"
                placeholder="搜索项目名称或标识…"
                aria-label="搜索项目"
                class="h-8.5 bg-card pl-8 text-xs"
                @update:model-value="debouncedLoad"
              />
            </div>
            <Button size="sm" class="h-8.5 gap-1.5" @click="openCreate">
              <Plus class="size-3.5" aria-hidden="true" />
              新建项目
            </Button>
          </template>
          <Button v-else size="sm" class="h-8.5 gap-1.5" @click="auth.openLogin()">
            <LogIn class="size-3.5" aria-hidden="true" />
            登录
          </Button>
        </div>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
      <div class="mx-auto w-full max-w-[1160px] px-9 pt-6 pb-8 max-sm:px-3.5">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 class="text-[23px] font-bold tracking-[-.03em]">项目</h1>
            <p class="mt-1 text-[11.5px] text-muted-foreground">
              {{
                auth.isAuthenticated
                  ? `你参与的项目与公开项目，共 ${total} 个`
                  : "登录后查看你参与的项目与公开项目"
              }}
            </p>
          </div>

          <div v-if="auth.isAuthenticated" class="flex flex-wrap items-center gap-2">
            <Select v-model="statusSelect">
              <SelectTrigger size="sm" class="w-32 bg-card text-xs" aria-label="按状态筛选">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem :value="ALL_STATUSES">全部状态</SelectItem>
                <SelectItem v-for="item in projectStatusOptions" :key="item.value" :value="item.value">
                  {{ item.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <div class="relative w-52 sm:hidden">
              <Search
                class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                v-model="keyword"
                type="search"
                placeholder="搜索项目…"
                class="h-8.5 bg-card pl-8 text-xs"
                @update:model-value="debouncedLoad"
              />
            </div>
          </div>
        </div>

        <div
          v-if="!auth.isAuthenticated"
          class="mt-10 flex flex-col items-center gap-3 rounded-[20px] border border-dashed bg-card/60 px-6 py-16 text-center"
        >
          <span class="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <FolderKanban class="size-5" aria-hidden="true" />
          </span>
          <div>
            <p class="text-[14px] font-semibold">登录后使用项目协作</p>
            <p class="mt-1 max-w-md text-[11.5px] leading-relaxed text-muted-foreground">
              项目、工作项、迭代与成员保存在服务器上，需要登录后访问；待办与便签保存在本机，无需登录。
            </p>
          </div>
          <Button size="sm" class="mt-1 gap-1.5" @click="auth.openLogin()">
            <LogIn class="size-3.5" aria-hidden="true" />
            登录
          </Button>
          <p class="text-[10.5px] text-muted-foreground">
            没有账号？请联系管理员在后台管理系统中创建。
          </p>
        </div>

        <p
          v-else-if="error"
          role="alert"
          class="mt-4 flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive"
        >
          <span>{{ error }}</span>
          <button type="button" class="shrink-0 underline" @click="error = null">关闭</button>
        </p>

        <div
          v-else-if="loading && !projects.length"
          class="mt-10 flex items-center justify-center gap-2 text-xs text-muted-foreground"
        >
          <LoaderCircle class="size-4 animate-spin" aria-hidden="true" />
          正在加载项目…
        </div>

        <div
          v-else-if="!projects.length"
          class="mt-10 flex flex-col items-center gap-3 rounded-[20px] border border-dashed bg-card/60 px-6 py-16 text-center"
        >
          <span class="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <FolderKanban class="size-5" aria-hidden="true" />
          </span>
          <div>
            <p class="text-[14px] font-semibold">
              {{ keyword.trim() || status ? "没有匹配的项目" : "还没有项目" }}
            </p>
            <p class="mt-1 text-[11.5px] text-muted-foreground">
              {{ keyword.trim() || status ? "试试其他关键词或筛选条件" : "创建第一个项目，开始管理需求、任务与迭代" }}
            </p>
          </div>
          <Button v-if="!keyword.trim() && !status" size="sm" class="mt-1 gap-1.5" @click="openCreate">
            <Plus class="size-3.5" aria-hidden="true" />
            新建项目
          </Button>
        </div>

        <div v-else class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <button
            v-for="project in projects"
            :key="project.id"
            type="button"
            class="group flex flex-col gap-3 rounded-[18px] border bg-card p-4 text-left shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-ring/60 hover:shadow-lg"
            @click="openProject(project.id)"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <span
                  class="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide text-muted-foreground"
                >
                  {{ project.key }}
                </span>
                <Badge
                  class="border text-[10px]"
                  :style="pillStyle(projectStatusMeta[project.status].color)"
                >
                  {{ projectStatusMeta[project.status].label }}
                </Badge>
              </div>
              <span
                v-if="project.memberRole"
                class="shrink-0 text-[10.5px] text-muted-foreground"
              >
                {{ projectRoleLabels[project.memberRole] }}
              </span>
            </div>

            <div class="min-w-0">
              <h2 class="truncate text-[14.5px] font-semibold group-hover:text-accent-foreground">
                {{ project.name }}
              </h2>
              <p class="mt-1 line-clamp-2 min-h-[32px] text-[11.5px] leading-relaxed text-muted-foreground">
                {{ project.description || "暂无项目描述" }}
              </p>
            </div>

            <div class="mt-auto flex items-center justify-between gap-2 border-t pt-2.5 text-[10.5px] text-muted-foreground">
              <span class="truncate">
                {{ project.owner?.displayName ?? project.owner?.username ?? "未知负责人" }}
                · {{ visibilityLabels[project.visibility] }}
              </span>
              <span class="shrink-0">{{ formatDate(project.endDate) }}</span>
            </div>
          </button>
        </div>

        <div
          v-if="auth.isAuthenticated && total > pageSize"
          class="mt-5 flex items-center justify-between gap-3 text-[11.5px] text-muted-foreground"
        >
          <span>第 {{ page }} / {{ totalPages }} 页</span>
          <div class="flex gap-1.5">
            <Button
              size="sm"
              variant="outline"
              class="h-7 w-7 p-0"
              :disabled="page <= 1"
              aria-label="上一页"
              @click="turnPage(-1)"
            >
              <ChevronLeft class="size-3.5" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              class="h-7 w-7 p-0"
              :disabled="page >= totalPages"
              aria-label="下一页"
              @click="turnPage(1)"
            >
              <ChevronRight class="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </div>

    <ProjectFormDialog
      :open="dialogOpen"
      @close="dialogOpen = false"
      @saved="onSaved"
    />
  </div>
</template>
