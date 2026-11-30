<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { LockKeyhole, Mail, ShieldCheck, UserRound, UsersRound } from "lucide-vue-next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/api/client";
import { useAuthStore } from "@/stores/auth";

type Mode = "login" | "register";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const mode = ref<Mode>("login");
const pending = ref(false);
const error = ref("");

const account = ref("");
const password = ref("");
const username = ref("");
const email = ref("");
const displayName = ref("");

function switchMode(next: Mode) {
  mode.value = next;
  error.value = "";
}

async function submit() {
  if (pending.value) return;
  pending.value = true;
  error.value = "";

  try {
    if (mode.value === "login") {
      await auth.login({ account: account.value.trim(), password: password.value });
    } else {
      await auth.register({
        username: username.value.trim(),
        email: email.value.trim(),
        password: password.value,
        displayName: displayName.value.trim() || undefined,
      });
    }
    const redirect = route.query.redirect;
    await router.replace(typeof redirect === "string" ? redirect : "/users");
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <main class="flex min-h-full items-center justify-center bg-background px-5 py-10">
    <div class="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-card)] md:grid-cols-2">
      <div class="hidden flex-col justify-between bg-accent/40 p-10 md:flex">
        <div class="flex items-center gap-3">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/70 text-accent-foreground/80">
            <ShieldCheck :size="20" />
          </span>
          <div>
            <p class="font-semibold">工位管理后台</p>
            <p class="text-xs text-muted-foreground">Gongwei Admin</p>
          </div>
        </div>

        <div class="space-y-5">
          <h1 class="text-2xl font-semibold leading-snug">账号与访问权限<br />集中管理</h1>
          <p class="text-sm leading-relaxed text-muted-foreground">
            使用管理员账号登录，可查看用户列表、创建账号、分配角色以及启停用户。
          </p>
          <div class="flex items-center gap-2 text-xs text-muted-foreground">
            <UsersRound :size="16" />
            <span>首个注册的账号自动成为管理员</span>
          </div>
        </div>

        <p class="text-xs text-muted-foreground">接口文档：后端 /openapi</p>
      </div>

      <div class="p-8 sm:p-10">
        <div class="mb-6 flex gap-4 border-b border-border">
          <button
            v-for="item in ([['login', '登录'], ['register', '注册管理员']] as const)"
            :key="item[0]"
            type="button"
            class="-mb-px border-b-2 pb-3 text-sm transition-colors"
            :class="mode === item[0] ? 'border-primary font-medium text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'"
            @click="switchMode(item[0])"
          >
            {{ item[1] }}
          </button>
        </div>

        <form class="space-y-4" @submit.prevent="submit">
          <template v-if="mode === 'login'">
            <label class="block space-y-1.5">
              <span class="text-xs font-medium">用户名或邮箱</span>
              <Input v-model="account" autocomplete="username" placeholder="请输入账号" required />
            </label>
          </template>

          <template v-else>
            <label class="block space-y-1.5">
              <span class="text-xs font-medium">用户名</span>
              <Input v-model="username" autocomplete="username" placeholder="3-64 位字母、数字、下划线或连字符" required />
            </label>
            <label class="block space-y-1.5">
              <span class="text-xs font-medium">邮箱</span>
              <Input v-model="email" type="email" autocomplete="email" placeholder="name@example.com" required />
            </label>
            <label class="block space-y-1.5">
              <span class="text-xs font-medium">显示名称 <span class="text-muted-foreground">（选填）</span></span>
              <Input v-model="displayName" placeholder="用于界面展示" />
            </label>
          </template>

          <label class="block space-y-1.5">
            <span class="text-xs font-medium">密码</span>
            <Input
              v-model="password"
              type="password"
              :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
              :placeholder="mode === 'login' ? '请输入密码' : '至少 8 位'"
              required
            />
          </label>

          <p v-if="error" class="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {{ error }}
          </p>

          <Button type="submit" class="w-full" :disabled="pending">
            {{ pending ? "请稍候…" : mode === "login" ? "登录" : "创建管理员并登录" }}
          </Button>
        </form>

        <p class="mt-6 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <LockKeyhole :size="14" class="mt-0.5 shrink-0" />
          <span>令牌保存在当前浏览器，有效期 7 天；首次注册通道在已有用户后自动关闭。</span>
        </p>

        <p class="mt-3 hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
          <Mail :size="14" />
          <UserRound :size="14" />
          <span>接口由 Gongwei Server 提供</span>
        </p>
      </div>
    </div>
  </main>
</template>
