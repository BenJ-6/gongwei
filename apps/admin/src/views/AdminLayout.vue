<script setup lang="ts">
import { useRouter } from "vue-router";
import { LogOut, ShieldCheck, UsersRound } from "lucide-vue-next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/api/client";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const router = useRouter();

async function logout() {
  try {
    await auth.logout();
  } catch (error) {
    console.error(errorMessage(error));
  }
  await router.replace("/login");
}
</script>

<template>
  <div class="flex h-full min-h-screen">
    <aside class="hidden w-60 shrink-0 flex-col border-r border-border bg-card px-4 py-6 sm:flex">
      <div class="flex items-center gap-3 px-2">
        <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/70 text-accent-foreground/80">
          <ShieldCheck :size="20" />
        </span>
        <div>
          <p class="text-sm font-semibold">工位管理后台</p>
          <p class="text-xs text-muted-foreground">Gongwei Admin</p>
        </div>
      </div>

      <nav class="mt-8 space-y-1">
        <RouterLink
          to="/users"
          class="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          active-class="bg-accent text-accent-foreground font-medium"
        >
          <UsersRound :size="17" />
          用户管理
        </RouterLink>
      </nav>

      <div class="mt-auto border-t border-border pt-4">
        <div class="px-2">
          <p class="truncate text-sm font-medium">{{ auth.user?.displayName || auth.user?.username || "—" }}</p>
          <p class="truncate text-xs text-muted-foreground">{{ auth.user?.email }}</p>
          <Badge variant="secondary" class="mt-2">
            {{ auth.isAdmin ? "管理员" : "普通用户" }}
          </Badge>
        </div>
        <Button variant="ghost" class="mt-3 w-full justify-start" @click="logout">
          <LogOut :size="16" />
          退出登录
        </Button>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <header class="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-6">
        <div class="flex items-center gap-2 text-sm">
          <span class="text-muted-foreground">管理后台</span>
          <span class="text-muted-foreground">/</span>
          <span class="font-medium">用户管理</span>
        </div>
        <div class="flex items-center gap-2 sm:hidden">
          <Button variant="ghost" size="icon" aria-label="退出登录" @click="logout">
            <LogOut :size="17" />
          </Button>
        </div>
      </header>

      <main class="min-h-0 flex-1 overflow-y-auto px-6 py-8">
        <div class="mx-auto max-w-6xl">
          <RouterView />
        </div>
      </main>
    </div>
  </div>
</template>
