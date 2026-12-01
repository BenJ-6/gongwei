<script setup lang="ts">
import { computed, ref, type Component } from "vue";
import {
  Check,
  ChevronRight,
  KeyRound,
  LoaderCircle,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Server,
  Sun,
  UserRound,
} from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiBaseUrl, saveApiBaseUrl } from "@/api/client";
import { userApi } from "@/api";
import { initials } from "@/modules/projects/format";
import { useTheme, type ThemeAccent, type ThemeMode } from "@/lib/theme";
import { useAuthStore } from "@/stores/auth";

const { mode, accent } = useTheme();
const auth = useAuthStore();

const currentUser = computed(() => auth.user);
const currentName = computed(() => auth.displayName);
const isAdmin = computed(() => auth.isAdmin);

function logout(): void {
  void auth.logout();
}

function openLogin(): void {
  auth.openLogin();
}

const modeOptions: { value: ThemeMode; label: string; icon: Component }[] = [
  { value: "light", label: "浅色", icon: Sun },
  { value: "dark", label: "深色", icon: Moon },
  { value: "system", label: "系统", icon: Monitor },
];

const accentOptions: { value: ThemeAccent; label: string; color: string }[] = [
  { value: "violet", label: "紫色", color: "var(--swatch-violet)" },
  { value: "blue", label: "蓝色", color: "var(--swatch-blue)" },
  { value: "mint", label: "薄荷", color: "var(--swatch-mint)" },
  { value: "amber", label: "琥珀", color: "var(--swatch-amber)" },
];

const currentModeLabel = computed(
  () => modeOptions.find((item) => item.value === mode.value)?.label ?? "系统",
);

const serverUrl = ref(getApiBaseUrl());
const serverHint = ref<string | null>(null);

function saveServer(): void {
  const previous = getApiBaseUrl();
  const next = saveApiBaseUrl(serverUrl.value);
  serverUrl.value = next;
  if (next !== previous) {
    serverHint.value = "服务器地址已更新，请重新登录";
    auth.clear();
    return;
  }
  serverHint.value = "服务器地址已保存";
}

const newPassword = ref("");
const confirmPassword = ref("");
const passwordBusy = ref(false);
const passwordMessage = ref<{ type: "ok" | "error"; text: string } | null>(null);

async function changePassword(): Promise<void> {
  passwordMessage.value = null;
  if (!auth.user) return;
  if (newPassword.value.length < 8) {
    passwordMessage.value = { type: "error", text: "新密码至少 8 位" };
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordMessage.value = { type: "error", text: "两次输入的密码不一致" };
    return;
  }
  passwordBusy.value = true;
  try {
    await userApi.changePassword(auth.user.id, newPassword.value);
    newPassword.value = "";
    confirmPassword.value = "";
    passwordMessage.value = { type: "ok", text: "密码已更新" };
  } catch (value) {
    passwordMessage.value = {
      type: "error",
      text: value instanceof Error ? value.message : "修改密码失败",
    };
  } finally {
    passwordBusy.value = false;
  }
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col text-sm">
    <div class="h-16 shrink-0 border-b bg-sidebar max-sm:h-14">
      <div class="mx-auto flex h-full w-full max-w-[1160px] items-center px-9 max-sm:px-3.5">
        <div class="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
          <span>工位</span>
          <ChevronRight class="size-3.5" aria-hidden="true" />
          <strong class="font-semibold text-foreground">系统设置</strong>
        </div>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
      <div class="mx-auto w-full max-w-[760px] px-9 pt-7 pb-6 max-sm:px-3.5 max-sm:pt-5">
        <section class="rounded-[20px] border bg-card p-5 shadow-[var(--shadow-card)]">
          <header class="flex items-start gap-3 border-b border-border pb-4">
            <span
              class="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"
            >
              <Palette :size="17" aria-hidden="true" />
            </span>
            <div class="min-w-0">
              <h1 class="text-[18px] font-bold tracking-[-.025em]">外观</h1>
              <p class="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                设置主题模式与强调色，更改会立即生效并保存在本机。
              </p>
            </div>
          </header>

          <div class="pt-4">
            <div class="flex items-center justify-between gap-3">
              <div>
                <h2 class="text-[13px] font-semibold">主题模式</h2>
                <p class="mt-0.5 text-[11px] text-muted-foreground">
                  跟随系统时会随系统深浅色自动切换。
                </p>
              </div>
              <span class="text-[11px] whitespace-nowrap text-muted-foreground">
                当前：{{ currentModeLabel }}
              </span>
            </div>

            <div class="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="主题模式">
              <button
                v-for="item in modeOptions"
                :key="item.value"
                type="button"
                role="radio"
                class="flex h-11 items-center justify-center gap-2 rounded-xl border text-[12.5px] font-medium transition-colors"
                :class="
                  mode === item.value
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-border text-muted-foreground hover:bg-secondary hover:text-foreground'
                "
                :aria-checked="mode === item.value"
                @click="mode = item.value"
              >
                <component :is="item.icon" :size="14" aria-hidden="true" />
                {{ item.label }}
              </button>
            </div>
          </div>

          <div class="my-5 h-px bg-border" />

          <div>
            <h2 class="text-[13px] font-semibold">强调色</h2>
            <p class="mt-0.5 text-[11px] text-muted-foreground">
              用于按钮、焦点与选中状态，不会影响便签自身的颜色。
            </p>

            <div class="mt-3 flex flex-wrap gap-2.5" role="radiogroup" aria-label="强调色">
              <button
                v-for="item in accentOptions"
                :key="item.value"
                type="button"
                role="radio"
                class="flex h-9 items-center gap-2 rounded-full border px-3 text-[12px] font-medium transition-colors"
                :class="
                  accent === item.value
                    ? 'border-primary bg-accent text-accent-foreground'
                    : 'border-border text-muted-foreground hover:bg-secondary hover:text-foreground'
                "
                :aria-checked="accent === item.value"
                @click="accent = item.value"
              >
                <span
                  class="size-3.5 rounded-full"
                  :style="{ backgroundColor: item.color }"
                  aria-hidden="true"
                />
                {{ item.label }}
                <Check v-if="accent === item.value" :size="12" aria-hidden="true" />
              </button>
            </div>
          </div>

          <p class="mt-5 text-[11px] text-muted-foreground">
            这些设置只影响本机显示，不会同步到服务器。
          </p>
        </section>

        <section class="mt-4 rounded-[20px] border bg-card p-5 shadow-[var(--shadow-card)]">
          <header class="flex items-start gap-3 border-b border-border pb-4">
            <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
              <Server :size="17" aria-hidden="true" />
            </span>
            <div class="min-w-0">
              <h1 class="text-[18px] font-bold tracking-[-.025em]">服务器与账号</h1>
              <p class="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                项目、工作项与成员数据来自后端服务，桌面端直接连接该地址。
              </p>
            </div>
          </header>

          <div class="pt-4">
            <h2 class="text-[13px] font-semibold">服务器地址</h2>
            <p class="mt-0.5 text-[11px] text-muted-foreground">
              修改后需要重新登录，令牌不会跟随到新服务器。
            </p>
            <div class="mt-2 flex gap-2">
              <Input v-model="serverUrl" placeholder="http://localhost:3000" class="h-9 flex-1" />
              <Button size="sm" class="h-9" @click="saveServer">保存</Button>
            </div>
            <p v-if="serverHint" class="mt-1.5 text-[11px] text-accent-foreground">{{ serverHint }}</p>
          </div>

          <div class="my-5 h-px bg-border" />

          <div>
            <h2 class="text-[13px] font-semibold">当前账号</h2>
            <div class="mt-2 flex flex-wrap items-center gap-2.5 rounded-xl border bg-surface-subtle p-2.5">
              <span class="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-semibold text-accent-foreground">
                {{ initials(currentName || "?") }}
              </span>
              <div class="min-w-0 flex-1">
                <p class="flex items-center gap-1.5 text-[12.5px] font-medium">
                  <UserRound class="size-3.5 text-muted-foreground" aria-hidden="true" />
                  {{ currentName || "未登录" }}
                  <span v-if="currentUser" class="text-[10px] text-muted-foreground">
                    {{ isAdmin ? "管理员" : "成员" }}
                  </span>
                </p>
                <p v-if="currentUser" class="truncate text-[10.5px] text-muted-foreground">
                  @{{ currentUser.username }} · {{ currentUser.email }}
                </p>
                <p v-else class="text-[10.5px] text-muted-foreground">
                  登录后可使用项目协作，待办与便签无需登录
                </p>
              </div>
              <Button v-if="currentUser" size="sm" variant="outline" class="gap-1.5" @click="logout">
                <LogOut class="size-3.5" aria-hidden="true" />
                退出登录
              </Button>
              <Button v-else size="sm" class="gap-1.5" @click="openLogin">
                <LogIn class="size-3.5" aria-hidden="true" />
                登录
              </Button>
            </div>
            <p v-if="!currentUser" class="mt-1.5 text-[10.5px] text-muted-foreground">
              账号由管理员在后台管理系统中创建。
            </p>
          </div>

          <template v-if="currentUser">
            <div class="my-5 h-px bg-border" />

            <div>
              <h2 class="flex items-center gap-1.5 text-[13px] font-semibold">
                <KeyRound class="size-3.5 text-muted-foreground" aria-hidden="true" />
                修改密码
              </h2>
              <div class="mt-2 grid gap-2 sm:grid-cols-2">
                <label class="block">
                  <span class="field-label">新密码</span>
                  <Input v-model="newPassword" type="password" autocomplete="new-password" placeholder="至少 8 位" class="h-9" />
                </label>
                <label class="block">
                  <span class="field-label">确认新密码</span>
                  <Input v-model="confirmPassword" type="password" autocomplete="new-password" placeholder="再次输入" class="h-9" />
                </label>
              </div>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <Button size="sm" class="gap-1.5" :disabled="passwordBusy" @click="changePassword">
                  <LoaderCircle v-if="passwordBusy" class="size-3.5 animate-spin" aria-hidden="true" />
                  保存新密码
                </Button>
                <span
                  v-if="passwordMessage"
                  class="text-[11px]"
                  :class="passwordMessage.type === 'ok' ? 'text-success' : 'text-destructive'"
                >
                  {{ passwordMessage.text }}
                </span>
              </div>
            </div>
          </template>
        </section>
      </div>
    </div>
  </div>
</template>
