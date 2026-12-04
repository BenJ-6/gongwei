<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import AppSidebar from "@/components/layout/AppSidebar.vue";
import TitleBar from "@/components/layout/TitleBar.vue";
import AccountDialog from "@/modules/account/AccountDialog.vue";
import LoginDialog from "@/modules/auth/LoginDialog.vue";
import { isTauri } from "@/lib/env";
import { useUpdate } from "@/lib/update";
import { modules } from "@/modules/registry";
import { useAuthStore } from "@/stores/auth";

const ACTIVE_MODULE_KEY = "gongwei:desktop:active-module";
const projectsWindow = new URLSearchParams(window.location.search).get("workspace") === "projects";
const ProjectsView = defineAsyncComponent(() => import("@/modules/projects/ProjectsView.vue"));

const auth = useAuthStore();

const savedKey = localStorage.getItem(ACTIVE_MODULE_KEY);
const activeKey = ref(
  modules.some((item) => item.key === savedKey && item.component && item.showInNav !== false) ? savedKey! : "todo",
);
const activeModule = computed(
  () => modules.find((item) => item.key === activeKey.value) ?? modules[0],
);

watch(activeKey, (value) => localStorage.setItem(ACTIVE_MODULE_KEY, value));

const { checkForUpdate } = useUpdate();
const openingProjects = ref(false);
const launchError = ref("");

async function openProjects(): Promise<void> {
  if (openingProjects.value) return;
  launchError.value = "";
  if (!isTauri) {
    const url = new URL(window.location.href);
    url.searchParams.set("workspace", "projects");
    if (!window.open(url, "gongwei-projects")) window.location.assign(url);
    return;
  }
  openingProjects.value = true;
  try {
    await invoke("open_projects");
  } catch {
    launchError.value = "无法打开项目管理窗口，请重试";
  } finally {
    openingProjects.value = false;
  }
}

const syncSession = () => void auth.syncSession();

onMounted(() => {
  // 登录是可选的：先在游客状态下进入工作台，再静默恢复此前的登录态
  void auth.restore();
  window.addEventListener("storage", syncSession);

  if (!isTauri || projectsWindow) {
    return;
  }
  // 启动后静默检查一次，仅在侧边栏“关于”按钮上打一个提示点
  window.setTimeout(() => {
    void checkForUpdate({ silent: true });
  }, 4000);
});
onBeforeUnmount(() => window.removeEventListener("storage", syncSession));
</script>

<template>
  <ProjectsView v-if="projectsWindow" />

  <div v-else class="flex h-screen flex-col overflow-hidden">
    <TitleBar />

    <div class="workbench-shell">
      <AppSidebar v-model="activeKey" @open-projects="openProjects" />

      <main class="flex min-w-0 flex-col overflow-hidden">
        <p v-if="launchError" role="alert" class="m-3 rounded-lg border border-destructive/30 p-3 text-sm text-destructive">
          {{ launchError }}
        </p>
        <KeepAlive>
          <component
            :is="activeModule.component"
            v-if="activeModule.component"
            :key="activeModule.key"
          />
        </KeepAlive>
      </main>
    </div>

  </div>
  <LoginDialog />
  <AccountDialog :open="auth.accountOpen" @close="auth.closeAccount()" />
</template>

<style scoped>
.workbench-shell {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-columns: 208px minmax(0, 1fr);
  overflow: hidden;
}

@media (max-width: 1050px) {
  .workbench-shell { grid-template-columns: 180px minmax(0, 1fr); }
}

@media (max-width: 850px) {
  .workbench-shell { grid-template-columns: 65px minmax(0, 1fr); }
}

@media (max-width: 620px) {
  .workbench-shell { grid-template-columns: minmax(0, 1fr); }
}
</style>
