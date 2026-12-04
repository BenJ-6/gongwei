<script setup lang="ts">
import { computed, ref } from "vue";
import { Info, LogIn, LogOut, Settings2 } from "lucide-vue-next";
import AboutDialog from "@/components/AboutDialog.vue";
import { APP_VERSION } from "@/lib/appInfo";
import { initials } from "@/modules/projects/format";
import { useUpdate } from "@/lib/update";
import { moduleGroups, modules } from "@/modules/registry";
import { useAuthStore } from "@/stores/auth";

const active = defineModel<string>({ required: true });
const emit = defineEmits<{ "open-projects": [] }>();

const groups = moduleGroups
  .map((group) => ({
    group,
    items: modules.filter((item) => item.group === group && item.showInNav !== false),
  }))
  .filter(({ items }) => items.length > 0);

const badgeCounts = computed(() =>
  Object.fromEntries(modules.map((item) => [item.key, item.badge?.() ?? 0])),
);

const auth = useAuthStore();
const userLabel = computed(() => auth.displayName || "未登录");
const userRole = computed(() => (auth.isAdmin ? "管理员" : "成员"));

const { hasUpdate } = useUpdate();
const aboutOpen = ref(false);

async function logout(): Promise<void> {
  await auth.logout();
}
</script>

<template>
  <aside class="sidebar" aria-label="工位导航">
    <div class="brand">
      <img class="brand-mark" src="/gongwei.svg" alt="" width="42" height="42" />
      <div class="brand-text"><strong>工位</strong><small>GONGWEI</small></div>
    </div>

    <nav aria-label="工作台模块">
      <div v-for="entry in groups" :key="entry.group" class="nav-group">
        <p class="nav-label">{{ entry.group }}</p>
        <button
          v-for="item in entry.items"
          :key="item.key"
          class="nav-link"
          :class="{ current: active === item.key }"
          type="button"
          :disabled="item.disabled"
          :aria-current="active === item.key ? 'page' : undefined"
          :aria-label="item.disabled ? item.name + '（待开放）' : item.name"
          :title="item.disabled ? item.name + '（待开放）' : item.name"
          @click="item.key === 'projects' ? emit('open-projects') : (active = item.key)"
        >
          <component :is="item.icon" class="size-[17px] shrink-0" aria-hidden="true" />
          <span>{{ item.name }}</span>
          <small v-if="item.disabled">待开放</small>
          <span v-else-if="item.badge" class="nav-count">{{ badgeCounts[item.key] }}</span>
        </button>
      </div>
    </nav>

    <div v-if="auth.user" class="sidebar-user">
      <button
        type="button"
        class="user-main"
        title="我的账号"
        aria-label="打开我的账号"
        @click="auth.openAccount()"
      >
        <span class="user-avatar" aria-hidden="true">{{ initials(userLabel) }}</span>
        <div class="user-meta">
          <strong>{{ userLabel }}</strong>
          <small>{{ userRole }}</small>
        </div>
      </button>
      <button
        type="button"
        class="user-logout"
        title="退出登录"
        aria-label="退出登录"
        @click="logout"
      >
        <LogOut class="size-[14px]" aria-hidden="true" />
      </button>
    </div>

    <button
      v-else
      type="button"
      class="sidebar-user guest"
      title="登录以使用项目协作"
      aria-label="登录以使用项目协作"
      @click="auth.openLogin()"
    >
      <span class="user-avatar guest-avatar" aria-hidden="true">
        <LogIn class="size-[14px]" />
      </span>
      <div class="user-meta">
        <strong>未登录</strong>
        <small>登录后协作</small>
      </div>
      <span class="user-login-label">登录</span>
    </button>

    <div class="sidebar-footer">
      <span class="version">v{{ APP_VERSION }}</span>
      <div class="footer-actions">
        <button
          type="button"
          class="footer-link"
          :class="{ current: active === 'settings' }"
          title="系统设置"
          aria-label="系统设置"
          :aria-current="active === 'settings' ? 'page' : undefined"
          @click="active = 'settings'"
        >
          <Settings2 class="size-[13px]" aria-hidden="true" />
          <span class="footer-label">设置</span>
        </button>
        <button type="button" class="footer-link" @click="aboutOpen = true">
          <Info class="size-[13px]" aria-hidden="true" />
          <span class="footer-label">关于</span>
          <span v-if="hasUpdate" class="update-dot" aria-hidden="true" />
        </button>
      </div>
    </div>

    <AboutDialog :open="aboutOpen" @close="aboutOpen = false" />
  </aside>
</template>

<style scoped>
.sidebar {
  display: flex;
  min-height: 0;
  flex-direction: column;
  overflow: auto;
  padding: 26px 16px 20px;
  background: var(--sidebar);
  border-right: 1px solid var(--sidebar-border);
}

.brand { display: flex; align-items: center; gap: 11px; margin: 0 8px 41px; }
.brand-mark {
  flex: none;
  border-radius: 13px;
  box-shadow: var(--brand-shadow);
}
.brand strong { display: block; font-size: 19px; line-height: 1.2; letter-spacing: .06em; }
.brand small { font-size: 10px; font-weight: 650; letter-spacing: .14em; color: var(--sidebar-foreground); }

.nav-group + .nav-group { margin-top: 23px; }
.nav-label { margin: 0 10px 9px; color: var(--sidebar-foreground); font-size: 11px; }
.nav-link {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 42px;
  gap: 9px;
  padding: 0 10px;
  margin: 3px 0;
  border-radius: 10px;
  text-align: left;
  color: var(--sidebar-foreground);
  font-size: 13px;
}
.nav-link:not(:disabled):hover { background: var(--secondary); }
.nav-link.current { color: var(--sidebar-accent-foreground); background: var(--sidebar-accent); font-weight: 700; }
.nav-link.current:hover { background: color-mix(in srgb, var(--sidebar-accent) 85%, var(--sidebar-primary)); }
.nav-link svg { stroke-width: 1.7; }
.nav-link small, .nav-count { margin-left: auto; white-space: nowrap; font-size: 10px; }
.nav-count { min-width: 23px; padding: 2px 4px; text-align: center; border-radius: 6px; background: var(--card); }

.sidebar-user {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: auto;
  padding: 8px;
  border: 1px solid var(--sidebar-border);
  border-radius: 12px;
  background: var(--card);
  transition: border-color .15s ease, background-color .15s ease;
}
.sidebar-user:hover { border-color: var(--ring); }
.user-main {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 8px;
  text-align: left;
}
.user-avatar {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-foreground);
  font-size: 11px;
  font-weight: 700;
}
.user-meta { min-width: 0; flex: 1; }
.user-meta strong {
  display: block;
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.user-meta small { display: block; font-size: 10px; color: var(--sidebar-foreground); }
.user-logout {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  flex: none;
  border-radius: 7px;
  color: var(--sidebar-foreground);
}
.user-logout:hover { background: var(--secondary); color: var(--danger-hover-fg); }

.sidebar-user.guest {
  width: 100%;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color .15s ease, background-color .15s ease;
}
.sidebar-user.guest:hover { border-color: var(--ring); background: var(--secondary); }
.guest-avatar { background: var(--secondary); color: var(--sidebar-foreground); }
.user-login-label {
  flex: none;
  font-size: 11px;
  font-weight: 600;
  color: var(--accent-foreground);
}

.sidebar-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  margin-top: 8px;
  padding: 11px 4px 0;
  border-top: 1px solid var(--sidebar-border);
}
.version { padding: 0 6px; color: var(--sidebar-foreground); font-size: 11.5px; }
.footer-actions { display: inline-flex; align-items: center; gap: 2px; }
.footer-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 8px;
  color: var(--sidebar-foreground);
  font-size: 11.5px;
  font-weight: 500;
}
.footer-link:hover { color: var(--foreground); background: var(--secondary); }
.footer-link.current {
  color: var(--sidebar-accent-foreground);
  background: var(--sidebar-accent);
  font-weight: 600;
}
.footer-link svg { stroke-width: 1.8; }
.update-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--primary);
  box-shadow: 0 0 0 2px var(--sidebar);
}

@media (max-width: 1050px) {
  .sidebar { padding-inline: 12px; }
}

@media (max-width: 850px) {
  .sidebar { padding: 20px 9px 16px; align-items: center; }
  .sidebar nav { width: 100%; }
  .brand { margin: 0 0 23px; }
  .brand-text, .nav-label, .nav-link span, .nav-link small, .version, .footer-label, .user-meta,
  .user-login-label {
    display: none;
  }
  .nav-link { justify-content: center; padding: 0; }
  .sidebar-user { justify-content: center; padding: 6px; }
  .user-main { justify-content: center; }
  .user-logout { display: none; }
  .sidebar-footer { justify-content: center; padding-inline: 0; }
}

@media (max-width: 620px) {
  .sidebar { display: none; }
}
</style>
