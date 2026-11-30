<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Pencil,
  Plus,
  Power,
  RotateCw,
  Search,
  Trash2,
} from "lucide-vue-next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errorMessage } from "@/api/client";
import { usersApi } from "@/api/users";
import type { ListUsersResult, Role, User, UserStatus } from "@/api/types";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const canWrite = computed(() => auth.isAdmin);

const query = reactive({
  keyword: "",
  role: "" as Role | "",
  status: "" as UserStatus | "",
  page: 1,
  pageSize: 20,
});

const result = ref<ListUsersResult>({ items: [], total: 0, page: 1, pageSize: 20 });
const loading = ref(false);
const toast = ref<{ id: number; text: string; kind: "success" | "error" } | null>(null);

const totalPages = computed(() => Math.max(1, Math.ceil(result.value.total / query.pageSize)));

function notify(text: string, kind: "success" | "error") {
  const id = Date.now();
  toast.value = { id, text, kind };
  window.setTimeout(() => {
    if (toast.value?.id === id) toast.value = null;
  }, 4000);
}

async function load() {
  loading.value = true;
  try {
    result.value = await usersApi.list({
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      role: query.role || undefined,
      status: query.status || undefined,
    });
  } catch (error) {
    notify(errorMessage(error), "error");
  } finally {
    loading.value = false;
  }
}

function applyFilters() {
  query.page = 1;
  void load();
}

function resetFilters() {
  query.keyword = "";
  query.role = "";
  query.status = "";
  applyFilters();
}

function setRole(value: unknown) {
  query.role = value === "admin" || value === "user" ? value : "";
}

function setStatus(value: unknown) {
  query.status = value === "active" || value === "disabled" ? value : "";
}

function setPageSize(value: unknown) {
  const size = Number(value);
  query.pageSize = size === 10 || size === 50 ? size : 20;
  applyFilters();
}

function goPage(page: number) {
  if (page < 1 || page > totalPages.value || page === query.page) return;
  query.page = page;
  void load();
}

const formOpen = ref(false);
const editing = ref<User | null>(null);
const formSaving = ref(false);
const form = reactive({
  username: "",
  email: "",
  displayName: "",
  role: "user" as Role,
  password: "",
});

function setFormOpen(open: boolean) {
  formOpen.value = open;
}

function setFormRole(value: unknown) {
  form.role = value === "admin" ? "admin" : "user";
}

function openCreate() {
  editing.value = null;
  Object.assign(form, { username: "", email: "", displayName: "", role: "user", password: "" });
  formOpen.value = true;
}

function openEdit(user: User) {
  editing.value = user;
  Object.assign(form, {
    username: user.username,
    email: user.email,
    displayName: user.displayName ?? "",
    role: user.role,
    password: "",
  });
  formOpen.value = true;
}

async function saveForm() {
  if (formSaving.value) return;
  formSaving.value = true;
  try {
    if (editing.value) {
      await usersApi.update(editing.value.id, {
        username: form.username.trim(),
        email: form.email.trim(),
        displayName: form.displayName.trim() || null,
        role: form.role,
      });
      notify("用户信息已更新", "success");
    } else {
      await usersApi.create({
        username: form.username.trim(),
        email: form.email.trim(),
        displayName: form.displayName.trim() || undefined,
        role: form.role,
        password: form.password,
      });
      notify("用户已创建", "success");
    }
    formOpen.value = false;
    await load();
  } catch (error) {
    notify(errorMessage(error), "error");
  } finally {
    formSaving.value = false;
  }
}

const passwordOpen = ref(false);
const passwordTarget = ref<User | null>(null);
const passwordSaving = ref(false);
const newPassword = ref("");
const confirmPassword = ref("");

function setPasswordOpen(open: boolean) {
  passwordOpen.value = open;
}

function openPassword(user: User) {
  passwordTarget.value = user;
  newPassword.value = "";
  confirmPassword.value = "";
  passwordOpen.value = true;
}

async function savePassword() {
  if (!passwordTarget.value || newPassword.value !== confirmPassword.value) {
    notify("两次输入的密码不一致", "error");
    return;
  }
  passwordSaving.value = true;
  try {
    await usersApi.changePassword(passwordTarget.value.id, newPassword.value);
    passwordOpen.value = false;
    notify("密码已修改", "success");
  } catch (error) {
    notify(errorMessage(error), "error");
  } finally {
    passwordSaving.value = false;
  }
}

const confirmState = ref<{
  title: string;
  description: string;
  action: () => Promise<void>;
} | null>(null);
const confirming = ref(false);

function setConfirmOpen(open: boolean) {
  if (!open) confirmState.value = null;
}

function askConfirm(title: string, description: string, action: () => Promise<void>) {
  confirmState.value = { title, description, action };
}

async function runConfirm() {
  const state = confirmState.value;
  if (!state || confirming.value) return;
  confirming.value = true;
  try {
    await state.action();
    confirmState.value = null;
    await load();
  } catch (error) {
    notify(errorMessage(error), "error");
  } finally {
    confirming.value = false;
  }
}

function confirmDelete(user: User) {
  askConfirm("删除用户", `删除后 ${user.username} 将无法登录，其会话也会一并失效。`, async () => {
    await usersApi.remove(user.id);
    notify("用户已删除", "success");
  });
}

function confirmStatus(user: User) {
  const next: UserStatus = user.status === "active" ? "disabled" : "active";
  askConfirm(
    next === "disabled" ? "停用用户" : "启用用户",
    next === "disabled"
      ? `停用后 ${user.username} 会立即失效所有登录令牌。`
      : `重新启用 ${user.username} 后，原令牌不会恢复，需要重新登录。`,
    async () => {
      await usersApi.update(user.id, { status: next });
      notify(next === "disabled" ? "用户已停用" : "用户已启用", "success");
    },
  );
}

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">用户管理</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          共 {{ result.total }} 个用户，支持创建、编辑、启停与密码重置。
        </p>
      </div>
      <Button v-if="canWrite" @click="openCreate">
        <Plus :size="16" />
        新建用户
      </Button>
    </div>

    <div v-if="!canWrite" class="flex items-center gap-2 rounded-lg bg-accent/50 px-4 py-3 text-xs text-accent-foreground">
      <AlertCircle :size="16" />
      当前账号没有管理员权限，只能查看用户列表。
    </div>

    <div v-if="toast" class="flex items-center gap-2 rounded-lg px-4 py-3 text-sm" :class="toast.kind === 'success' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'">
      <CheckCircle2 v-if="toast.kind === 'success'" :size="16" />
      <AlertCircle v-else :size="16" />
      {{ toast.text }}
    </div>

    <section class="rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
      <form class="flex flex-wrap items-end gap-3 border-b border-border p-5" @submit.prevent="applyFilters">
        <label class="min-w-52 flex-1 space-y-1.5">
          <span class="text-xs font-medium">关键词</span>
          <Input v-model="query.keyword" placeholder="用户名、邮箱或显示名称" @keyup.enter="applyFilters" />
        </label>
        <label class="w-32 space-y-1.5">
          <span class="text-xs font-medium">角色</span>
          <Select :model-value="query.role || 'all'" @update:model-value="setRole">
            <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部</SelectItem>
              <SelectItem value="admin">管理员</SelectItem>
              <SelectItem value="user">普通用户</SelectItem>
            </SelectContent>
          </Select>
        </label>
        <label class="w-32 space-y-1.5">
          <span class="text-xs font-medium">状态</span>
          <Select :model-value="query.status || 'all'" @update:model-value="setStatus">
            <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部</SelectItem>
              <SelectItem value="active">启用</SelectItem>
              <SelectItem value="disabled">停用</SelectItem>
            </SelectContent>
          </Select>
        </label>
        <Button type="submit">
          <Search :size="16" />
          查询
        </Button>
        <Button variant="outline" @click="resetFilters">
          <RotateCw :size="15" />
          重置
        </Button>
      </form>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[860px] text-left text-sm">
          <thead class="bg-surface-subtle text-xs text-muted-foreground">
            <tr>
              <th class="px-5 py-3 font-medium">用户</th>
              <th class="px-5 py-3 font-medium">邮箱</th>
              <th class="px-5 py-3 font-medium">角色</th>
              <th class="px-5 py-3 font-medium">状态</th>
              <th class="px-5 py-3 font-medium">创建时间</th>
              <th class="px-5 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr v-for="user in result.items" :key="user.id" class="hover:bg-surface-subtle/60">
              <td class="px-5 py-3">
                <div class="flex items-center gap-3">
                  <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/70 text-xs font-medium text-accent-foreground/80">
                    {{ user.username.slice(0, 2).toUpperCase() }}
                  </span>
                  <div>
                    <p class="font-medium">{{ user.displayName || user.username }}</p>
                    <p class="text-xs text-muted-foreground">@{{ user.username }}</p>
                  </div>
                </div>
              </td>
              <td class="px-5 py-3 text-muted-foreground">{{ user.email }}</td>
              <td class="px-5 py-3">
                <Badge :variant="user.role === 'admin' ? 'outline' : 'secondary'">
                  {{ user.role === "admin" ? "管理员" : "普通用户" }}
                </Badge>
              </td>
              <td class="px-5 py-3">
                <Badge variant="outline" :class="user.status === 'active' ? 'text-success' : 'text-muted-foreground'">
                  <span class="h-1.5 w-1.5 rounded-full" :class="user.status === 'active' ? 'bg-success' : 'bg-muted-foreground'" />
                  {{ user.status === "active" ? "启用" : "停用" }}
                </Badge>
              </td>
              <td class="px-5 py-3 text-xs text-muted-foreground">{{ formatDate(user.createdAt) }}</td>
              <td class="px-5 py-3">
                <div v-if="canWrite" class="flex justify-end gap-1">
                  <Button variant="ghost" size="icon" :aria-label="`编辑 ${user.username}`" @click="openEdit(user)">
                    <Pencil :size="15" />
                  </Button>
                  <Button
                    v-if="auth.isAdmin || auth.user?.id === user.id"
                    variant="ghost"
                    size="icon"
                    :aria-label="`修改 ${user.username} 的密码`"
                    @click="openPassword(user)"
                  >
                    <KeyRound :size="15" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    :aria-label="user.status === 'active' ? `停用 ${user.username}` : `启用 ${user.username}`"
                    @click="confirmStatus(user)"
                  >
                    <Power :size="15" />
                  </Button>
                  <Button variant="ghost" size="icon" :aria-label="`删除 ${user.username}`" @click="confirmDelete(user)">
                    <Trash2 :size="15" class="text-destructive" />
                  </Button>
                </div>
                <p v-else class="text-right text-xs text-muted-foreground">—</p>
              </td>
            </tr>
            <tr v-if="!loading && result.items.length === 0">
              <td colspan="6" class="px-5 py-14 text-center text-sm text-muted-foreground">
                没有符合条件的用户
              </td>
            </tr>
            <tr v-if="loading">
              <td colspan="6" class="px-5 py-14 text-center text-sm text-muted-foreground">加载中…</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 text-xs text-muted-foreground">
        <span>第 {{ result.page }} / {{ totalPages }} 页 · 每页 {{ query.pageSize }} 条</span>
        <div class="flex items-center gap-2">
          <Select :model-value="query.pageSize" @update:model-value="setPageSize">
            <SelectTrigger size="sm" class="w-24 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem :value="10">10 条/页</SelectItem>
              <SelectItem :value="20">20 条/页</SelectItem>
              <SelectItem :value="50">50 条/页</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" :disabled="result.page <= 1" aria-label="上一页" @click="goPage(result.page - 1)">
            <ChevronLeft :size="16" />
          </Button>
          <Button variant="outline" size="icon" :disabled="result.page >= totalPages" aria-label="下一页" @click="goPage(result.page + 1)">
            <ChevronRight :size="16" />
          </Button>
        </div>
      </div>
    </section>

    <Dialog :open="formOpen" @update:open="setFormOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{{ editing ? "编辑用户" : "新建用户" }}</DialogTitle>
          <DialogDescription>
            {{ editing ? "修改用户基本信息与角色" : "创建后该用户可使用邮箱或用户名登录" }}
          </DialogDescription>
        </DialogHeader>
        <form id="user-form" class="space-y-4" @submit.prevent="saveForm">
          <label class="block space-y-1.5">
            <span class="text-xs font-medium">用户名</span>
            <Input v-model="form.username" required minlength="3" maxlength="64" pattern="[A-Za-z0-9_-]+" placeholder="3-64 位字母、数字、下划线或连字符" />
          </label>
          <label class="block space-y-1.5">
            <span class="text-xs font-medium">邮箱</span>
            <Input v-model="form.email" type="email" required placeholder="name@example.com" />
          </label>
          <label class="block space-y-1.5">
            <span class="text-xs font-medium">显示名称 <span class="text-muted-foreground">（选填）</span></span>
            <Input v-model="form.displayName" maxlength="128" placeholder="用于界面展示" />
          </label>
          <label class="block space-y-1.5">
            <span class="text-xs font-medium">角色</span>
            <Select :model-value="form.role" @update:model-value="setFormRole">
              <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="user">普通用户</SelectItem>
                <SelectItem value="admin">管理员</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label v-if="!editing" class="block space-y-1.5">
            <span class="text-xs font-medium">初始密码</span>
            <Input v-model="form.password" type="password" required minlength="8" maxlength="128" placeholder="至少 8 位" />
          </label>
        </form>
        <DialogFooter>
          <Button variant="outline" @click="formOpen = false">取消</Button>
          <Button type="submit" form="user-form" :disabled="formSaving">
            {{ formSaving ? "保存中…" : "保存" }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="passwordOpen" @update:open="setPasswordOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>修改密码</DialogTitle>
          <DialogDescription>为 {{ passwordTarget?.username ?? "" }} 设置新密码</DialogDescription>
        </DialogHeader>
        <form id="password-form" class="space-y-4" @submit.prevent="savePassword">
          <label class="block space-y-1.5">
            <span class="text-xs font-medium">新密码</span>
            <Input v-model="newPassword" type="password" required minlength="8" maxlength="128" placeholder="至少 8 位" />
          </label>
          <label class="block space-y-1.5">
            <span class="text-xs font-medium">确认新密码</span>
            <Input v-model="confirmPassword" type="password" required minlength="8" maxlength="128" placeholder="再次输入新密码" />
          </label>
          <p class="text-xs text-muted-foreground">修改密码不会自动使该用户的其他会话失效。</p>
        </form>
        <DialogFooter>
          <Button variant="outline" @click="passwordOpen = false">取消</Button>
          <Button type="submit" form="password-form" :disabled="passwordSaving">
            {{ passwordSaving ? "保存中…" : "确认修改" }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="confirmState !== null" @update:open="setConfirmOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{{ confirmState?.title ?? "" }}</DialogTitle>
          <DialogDescription>{{ confirmState?.description }}</DialogDescription>
        </DialogHeader>
        <p class="text-sm text-muted-foreground">此操作不可撤销，请确认后继续。</p>
        <DialogFooter>
          <Button variant="outline" @click="confirmState = null">取消</Button>
          <Button variant="destructive" :disabled="confirming" @click="runConfirm">
            {{ confirming ? "处理中…" : "确认" }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
