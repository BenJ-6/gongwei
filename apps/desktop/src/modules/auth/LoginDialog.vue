<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { LoaderCircle, Server } from "lucide-vue-next";
import { AppModal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { errorMessage, getApiBaseUrl, saveApiBaseUrl } from "@/api/client";
import { useAuthStore } from "@/stores/auth";

const ACCOUNT_KEY = "gongwei:desktop:login-account";
const PASSWORD_KEY = "gongwei:desktop:login-password";

const auth = useAuthStore();

const account = ref("");
const password = ref("");
const rememberPassword = ref(false);
const error = ref<string | null>(null);
const showServer = ref(false);
const baseUrl = ref(getApiBaseUrl());
const busy = computed(() => auth.busy);

function restoreCredentials(): void {
  account.value = localStorage.getItem(ACCOUNT_KEY) ?? "";
  const savedPassword = localStorage.getItem(PASSWORD_KEY);
  password.value = savedPassword ?? "";
  rememberPassword.value = Boolean(savedPassword);
}

restoreCredentials();

function closeDialog(): void {
  auth.closeLogin();
}

watch(
  () => auth.loginOpen,
  (open) => {
    if (!open) return;
    restoreCredentials();
    error.value = null;
    showServer.value = false;
    baseUrl.value = getApiBaseUrl();
  },
);

function applyBaseUrl(): void {
  baseUrl.value = saveApiBaseUrl(baseUrl.value);
  showServer.value = false;
  error.value = null;
}

function onRememberChange(value: boolean | "indeterminate"): void {
  rememberPassword.value = value === true;
}

async function submit(): Promise<void> {
  error.value = null;
  if (!account.value.trim() || !password.value) {
    error.value = "请输入账号和密码";
    return;
  }
  try {
    await auth.login(account.value.trim(), password.value);
    // 只有登录成功才写入本地，失败时不改动已保存的账号和密码
    localStorage.setItem(ACCOUNT_KEY, account.value.trim());
    if (rememberPassword.value) localStorage.setItem(PASSWORD_KEY, password.value);
    else localStorage.removeItem(PASSWORD_KEY);
    password.value = "";
  } catch (value) {
    error.value = errorMessage(value, "登录失败");
  }
}
</script>

<template>
  <AppModal
    :open="auth.loginOpen"
    title="登录工位"
    description="登录后可使用项目协作；待办与便签无需登录。"
    width="max-w-[420px]"
    @close="closeDialog"
  >
    <form class="space-y-3.5" @submit.prevent="submit">
      <label class="block">
        <span class="field-label">账号</span>
        <Input
          v-model="account"
          autocomplete="username"
          placeholder="用户名或邮箱"
          class="h-9"
        />
      </label>
      <label class="block">
        <span class="field-label">密码</span>
        <Input
          v-model="password"
          type="password"
          autocomplete="current-password"
          placeholder="请输入密码"
          class="h-9"
        />
      </label>

      <div class="-mt-1 flex items-center gap-2">
        <Checkbox
          id="login-remember-password"
          :model-value="rememberPassword"
          @update:model-value="onRememberChange"
        />
        <label
          for="login-remember-password"
          class="cursor-pointer text-[11px] text-muted-foreground"
        >
          记住密码（保存在本机，公共设备请谨慎）
        </label>
      </div>

      <p
        v-if="error"
        role="alert"
        class="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11.5px] leading-relaxed text-destructive"
      >
        {{ error }}
      </p>
    </form>

    <div class="mt-4 rounded-xl border bg-sidebar px-3 py-2">
      <button
        type="button"
        class="flex w-full items-center gap-2 text-left text-[11px] text-muted-foreground transition-colors hover:text-foreground"
        @click="showServer = !showServer"
      >
        <Server class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="min-w-0 flex-1 truncate">服务器：{{ baseUrl }}</span>
        <span class="shrink-0">{{ showServer ? "收起" : "修改" }}</span>
      </button>
      <div v-if="showServer" class="mt-2 flex gap-2">
        <Input v-model="baseUrl" placeholder="http://localhost:3000" class="h-8 flex-1 text-xs" />
        <Button type="button" size="sm" variant="outline" class="h-8" @click="applyBaseUrl">保存</Button>
      </div>
    </div>

    <p class="mt-3 text-[11px] leading-relaxed text-muted-foreground">
      账号由管理员在后台管理系统中创建，客户端不提供注册与用户管理。
    </p>

    <template #footer>
      <Button variant="ghost" size="sm" @click="closeDialog">取消</Button>
      <Button size="sm" class="gap-2" :disabled="busy" @click="submit">
        <LoaderCircle v-if="busy" class="size-3.5 animate-spin" aria-hidden="true" />
        登录
      </Button>
    </template>
  </AppModal>
</template>
