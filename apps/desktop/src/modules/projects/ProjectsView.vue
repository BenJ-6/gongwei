<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ChevronDown, FolderKanban, LoaderCircle, LogIn, Plus } from "lucide-vue-next";
import { projectApi } from "@/api";
import { errorMessage } from "@/api/client";
import type { Project } from "@/api/types";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth";
import ProjectDetailView from "./ProjectDetailView.vue";
import ProjectFormDialog from "./components/ProjectFormDialog.vue";
import { initials } from "./format";
import { workspaceNavigation, type WorkspaceArea } from "./workspace";

const LAST_PROJECT = "gongwei:desktop:last-project";
const auth = useAuthStore();
const projects = ref<Project[]>([]);
const projectId = ref("");
const area = ref<WorkspaceArea>("work");
const loading = ref(false);
const error = ref("");
const creating = ref(false);
let request = 0;

const selected = computed(() => projects.value.find((project) => project.id === projectId.value));

async function loadProjects(): Promise<void> {
  const current = ++request;
  loading.value = true;
  error.value = "";
  try {
    const result = await projectApi.list({ page: 1, pageSize: 100 });
    const available = [...result.items];
    for (let page = 2; available.length < result.total && current === request; page++) {
      const next = await projectApi.list({ page, pageSize: 100 });
      if (!next.items.length) break;
      available.push(...next.items);
    }
    if (current !== request) return;
    projects.value = available;
    const preferred = projectId.value || localStorage.getItem(LAST_PROJECT);
    if (!available.some((project) => project.id === projectId.value)) {
      projectId.value = available.find((project) => project.id === preferred)?.id ?? available[0]?.id ?? "";
    }
  } catch (cause) {
    if (current === request) error.value = errorMessage(cause, "加载项目失败");
  } finally {
    if (current === request) loading.value = false;
  }
}

function syncProject(project: Project): void {
  projects.value = projects.value.some((entry) => entry.id === project.id)
    ? projects.value.map((entry) => entry.id === project.id ? project : entry)
    : [project, ...projects.value];
}

function projectCreated(project: Project): void {
  syncProject(project);
  projectId.value = project.id;
  area.value = "work";
  creating.value = false;
}

function projectDeleted(): void {
  projects.value = projects.value.filter((project) => project.id !== projectId.value);
  projectId.value = projects.value[0]?.id ?? "";
  area.value = "work";
  void loadProjects();
}

watch(projectId, (id) => {
  if (id) localStorage.setItem(LAST_PROJECT, id);
});
watch(() => auth.isAuthenticated, (authenticated) => {
  if (authenticated) {
    void loadProjects();
    return;
  }
  request++;
  loading.value = false;
  creating.value = false;
  projects.value = [];
  projectId.value = "";
  area.value = "work";
  error.value = "";
}, { immediate: true });
</script>

<template>
  <div class="project-window">
    <aside class="project-rail" aria-label="项目管理导航">
      <div class="project-brand">
        <img src="/gongwei.svg" alt="" width="34" height="34" />
        <strong>项目管理</strong>
      </div>

      <div v-if="auth.isAuthenticated" class="mb-6">
        <div class="mb-1 flex items-center justify-between px-1">
          <label for="project-select" class="rail-caption">当前项目</label>
          <button class="rail-icon" type="button" aria-label="新建项目" title="新建项目" @click="creating = true">
            <Plus class="size-4" aria-hidden="true" />
          </button>
        </div>
        <div class="project-select-wrap">
          <span class="project-initial" aria-hidden="true">{{ selected ? initials(selected.name) : "工" }}</span>
          <select id="project-select" v-model="projectId" :disabled="!projects.length">
            <option v-if="!projects.length" value="">{{ loading ? "加载中…" : "暂无项目" }}</option>
            <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
          </select>
          <ChevronDown class="project-select-icon size-3.5" aria-hidden="true" />
        </div>
      </div>

      <nav v-if="projectId" aria-label="项目空间" class="grid gap-1">
        <button
          v-for="item in workspaceNavigation"
          :key="item.id"
          type="button"
          class="project-nav"
          :aria-current="area === item.id || (area === 'history' && item.id === 'settings') ? 'page' : undefined"
          @click="area = item.id"
        >
          <component :is="item.icon" class="size-[17px]" aria-hidden="true" />
          {{ item.label }}
        </button>
      </nav>

      <button
        v-if="auth.user"
        type="button"
        class="project-account"
        title="我的账号"
        aria-label="打开我的账号"
        @click="auth.openAccount()"
      >
        <span class="project-initial" aria-hidden="true">{{ initials(auth.displayName) }}</span>
        <span class="truncate">{{ auth.displayName }}</span>
      </button>
    </aside>

    <main class="min-w-0 overflow-y-auto">
      <p v-if="error" role="alert" class="m-5 flex items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
        {{ error }}
        <Button variant="outline" size="sm" @click="loadProjects">重试</Button>
      </p>
      <ProjectDetailView
        v-if="projectId"
        :key="projectId"
        v-model:area="area"
        :project-id="projectId"
        @changed="syncProject"
        @deleted="projectDeleted"
      />
      <div v-else class="grid min-h-full place-items-center p-6">
        <div v-if="!auth.ready || loading" class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <LoaderCircle class="size-4 animate-spin" aria-hidden="true" /> 正在加载项目…
        </div>
        <section v-else-if="!error" class="flex w-full max-w-lg flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center">
          <FolderKanban class="size-7 text-primary" aria-hidden="true" />
          <h1 class="text-xl font-semibold">{{ auth.isAuthenticated ? "暂无项目" : "登录后使用项目管理" }}</h1>
          <Button v-if="auth.isAuthenticated" class="mt-1 gap-2" @click="creating = true">
            <Plus class="size-4" aria-hidden="true" /> 新建项目
          </Button>
          <Button v-else class="mt-1 gap-2" @click="auth.openLogin">
            <LogIn class="size-4" aria-hidden="true" /> 登录
          </Button>
        </section>
      </div>
    </main>
    <ProjectFormDialog :open="creating" @close="creating = false" @saved="projectCreated" />
  </div>
</template>

<style scoped>
.project-window { display: grid; grid-template-columns: 216px minmax(0, 1fr); height: 100vh; overflow: hidden; }
.project-rail { display: flex; flex-direction: column; min-height: 0; overflow: auto; background: #252039; color: #f8f5ff; padding: 22px 14px 16px; }
.project-brand { display: flex; align-items: center; gap: 9px; padding-inline: 5px; margin-bottom: 28px; font-size: 17px; }
.project-brand img { border-radius: 10px; }
.rail-caption { color: #c5badb; font-size: 12px; font-weight: 650; }
.rail-icon { display: grid; place-items: center; width: 25px; height: 25px; color: #d7c9ee; border-radius: 6px; }
.rail-icon:hover { background: #48366e; }
.project-select-wrap { position: relative; display: flex; align-items: center; }
.project-select-wrap select { width: 100%; height: 40px; appearance: none; color-scheme: dark; color: #fbf8ff; background: #302740; border: 1px solid #635479; border-radius: 9px; padding: 0 28px 0 38px; text-overflow: ellipsis; font-size: 14px; }
.project-select-wrap select:not(:disabled) { cursor: pointer; }
.project-select-wrap .project-initial { position: absolute; left: 8px; pointer-events: none; }
.project-select-icon { position: absolute; right: 10px; pointer-events: none; color: #ded0f1; }
.project-initial { display: grid; place-items: center; flex: none; width: 23px; height: 23px; border-radius: 6px; background: #ede5ff; color: #5533ae; font-size: 12px; font-weight: 750; }
.project-nav { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 41px; border-radius: 8px; padding-inline: 10px; color: #e0d7ef; font-size: 14px; text-align: left; }
.project-nav:hover { background: #362e4a; }
.project-nav[aria-current] { color: #fff; background: #48366e; box-shadow: inset 3px 0 #b39aff; font-weight: 700; }
.project-rail :is(button, select):focus-visible { outline: 2px solid #c6b0ff; outline-offset: 2px; }
.project-account { display: flex; width: 100%; align-items: center; gap: 8px; margin-top: auto; padding: 14px 5px 0; border-top: 1px solid #4d405f; font-size: 13px; text-align: left; transition: color .15s ease; }
.project-account:hover { color: var(--accent); }
@media (max-width: 1000px) { .project-window { grid-template-columns: 180px minmax(0, 1fr); } }
</style>
