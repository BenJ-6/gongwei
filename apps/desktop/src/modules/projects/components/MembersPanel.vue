<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useDebounceFn } from "@vueuse/core";
import { Crown, LoaderCircle, Search, UserPlus, UsersRound, X } from "lucide-vue-next";
import { AppModal } from "@/components/ui/modal";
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
import { userApi } from "@/api";
import { errorMessage } from "@/api/client";
import type { Member, MemberRole, User } from "@/api/types";
import { useAuthStore } from "@/stores/auth";
import { formatDate, initials, memberName, memberRoleOptions, projectRoleLabels } from "../format";
import { useWorkspaceStore } from "../store";

const emit = defineEmits<{ changed: [] }>();

const store = useWorkspaceStore();
const auth = useAuthStore();

const sortedMembers = computed(() => {
  const owner = store.members.filter((member) => member.role === "owner");
  const rest = store.members.filter((member) => member.role !== "owner");
  return [...owner, ...rest];
});

const canTransfer = computed(() => auth.isAdmin || store.project?.memberRole === "owner");

const actionError = ref<string | null>(null);
const pendingId = ref<string | null>(null);
const confirmRemoveId = ref<string | null>(null);
const confirmOwnerId = ref<string | null>(null);

const dialogOpen = ref(false);
const search = ref("");
const results = ref<User[]>([]);
const searching = ref(false);
const selectedUserId = ref("");
const role = ref<MemberRole>("member");
const adding = ref(false);
const addError = ref<string | null>(null);

const memberIds = computed(() => new Set(store.members.map((member) => member.userId)));
const availableUsers = computed(() =>
  results.value.filter((user) => !memberIds.value.has(user.id)),
);

async function changeRole(member: Member, next: MemberRole): Promise<void> {
  if (member.role === next) return;
  actionError.value = null;
  pendingId.value = member.userId;
  try {
    await store.updateMemberRole(member.userId, next);
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "调整成员角色失败");
  } finally {
    pendingId.value = null;
  }
}

async function removeMember(member: Member): Promise<void> {
  if (confirmRemoveId.value !== member.userId) {
    confirmRemoveId.value = member.userId;
    confirmOwnerId.value = null;
    return;
  }
  actionError.value = null;
  pendingId.value = member.userId;
  try {
    await store.removeMember(member.userId);
    confirmRemoveId.value = null;
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "移除成员失败");
  } finally {
    pendingId.value = null;
  }
}

async function transferOwner(member: Member): Promise<void> {
  if (confirmOwnerId.value !== member.userId) {
    confirmOwnerId.value = member.userId;
    confirmRemoveId.value = null;
    return;
  }
  actionError.value = null;
  pendingId.value = member.userId;
  try {
    await store.transferOwner(member.userId);
    confirmOwnerId.value = null;
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "转让负责人失败");
  } finally {
    pendingId.value = null;
  }
}

async function searchUsers(): Promise<void> {
  searching.value = true;
  addError.value = null;
  try {
    const data = await userApi.list({ pageSize: 20, keyword: search.value.trim() || undefined });
    results.value = data.items;
  } catch (value) {
    addError.value = errorMessage(value, "搜索用户失败");
  } finally {
    searching.value = false;
  }
}

const debouncedSearch = useDebounceFn(() => void searchUsers(), 300);

watch(search, () => debouncedSearch());

function openDialog(): void {
  dialogOpen.value = true;
  search.value = "";
  results.value = [];
  selectedUserId.value = "";
  role.value = "member";
  addError.value = null;
  void searchUsers();
}

async function addMember(): Promise<void> {
  addError.value = null;
  if (!selectedUserId.value) {
    addError.value = "请选择要添加的用户";
    return;
  }
  adding.value = true;
  try {
    await store.addMember(selectedUserId.value, role.value);
    dialogOpen.value = false;
    emit("changed");
  } catch (value) {
    addError.value = errorMessage(value, "添加成员失败");
  } finally {
    adding.value = false;
  }
}
</script>

<template>
  <section>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-[16px] font-bold tracking-[-.02em]">成员</h2>
        <p class="mt-1 text-[11.5px] text-muted-foreground">
          负责人、管理员可调整成员；成员可读写工作项，只读成员仅能查看。
        </p>
      </div>
      <Button v-if="store.canManage" size="sm" class="h-8 gap-1.5" @click="openDialog">
        <UserPlus class="size-3.5" aria-hidden="true" />
        添加成员
      </Button>
    </div>

    <p
      v-if="actionError"
      role="alert"
      class="mt-3 flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive"
    >
      <span>{{ actionError }}</span>
      <button type="button" class="shrink-0 underline" @click="actionError = null">关闭</button>
    </p>

    <div class="mt-4 overflow-hidden rounded-[16px] border bg-card shadow-[var(--shadow-card)]">
      <div class="grid grid-cols-[minmax(0,1fr)_120px_110px_auto] items-center gap-3 border-b bg-surface-subtle px-4 py-2 text-[11px] text-muted-foreground max-sm:grid-cols-[minmax(0,1fr)_auto]">
        <span>成员</span>
        <span class="max-sm:hidden">角色</span>
        <span class="max-sm:hidden">加入时间</span>
        <span class="text-right max-sm:hidden">操作</span>
      </div>

      <div class="divide-y divide-border/70">
        <div
          v-for="member in sortedMembers"
          :key="member.userId"
          class="grid grid-cols-[minmax(0,1fr)_120px_110px_auto] items-center gap-3 px-4 py-2.5 max-sm:grid-cols-[minmax(0,1fr)_auto]"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <span class="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">
              {{ initials(memberName(member)) }}
            </span>
            <div class="min-w-0">
              <p class="flex items-center gap-1.5 truncate text-[12.5px] font-medium">
                {{ memberName(member) }}
                <Crown v-if="member.role === 'owner'" class="size-3 text-amber-500" aria-label="项目负责人" />
                <span v-if="member.userId === auth.user?.id" class="text-[10px] text-muted-foreground">（我）</span>
              </p>
              <p class="truncate text-[10.5px] text-muted-foreground">@{{ member.username }} · {{ member.email }}</p>
            </div>
          </div>

          <div class="max-sm:hidden">
            <Badge v-if="member.role === 'owner'" variant="secondary" class="text-[10px]">负责人</Badge>
            <Select
              v-else-if="store.canManage"
              :model-value="member.role"
              :disabled="pendingId === member.userId"
              @update:model-value="(value) => changeRole(member, value as MemberRole)"
            >
              <SelectTrigger size="sm" class="w-24 bg-card text-[11px]" :aria-label="`调整 ${memberName(member)} 的角色`">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="option in memberRoleOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Badge v-else variant="outline" class="text-[10px]">{{ projectRoleLabels[member.role] }}</Badge>
          </div>

          <span class="text-[10.5px] text-muted-foreground max-sm:hidden">{{ formatDate(member.joinedAt) }}</span>

          <div class="flex items-center justify-end gap-1 max-sm:hidden">
            <LoaderCircle
              v-if="pendingId === member.userId"
              class="size-3.5 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
            <template v-else-if="store.canManage && member.role !== 'owner'">
              <Button
                v-if="canTransfer"
                size="sm"
                variant="ghost"
                class="h-7 px-2 text-[10.5px]"
                :class="confirmOwnerId === member.userId ? 'text-primary' : 'text-muted-foreground'"
                @click="transferOwner(member)"
              >
                {{ confirmOwnerId === member.userId ? "确认转让" : "设为负责人" }}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                class="h-7 px-2 text-[10.5px]"
                :class="confirmRemoveId === member.userId ? 'text-destructive' : 'text-muted-foreground'"
                @click="removeMember(member)"
              >
                {{ confirmRemoveId === member.userId ? "确认移除" : "移除" }}
              </Button>
            </template>
            <Button
              v-else-if="member.userId === auth.user?.id && member.role !== 'owner'"
              size="sm"
              variant="ghost"
              class="h-7 px-2 text-[10.5px] text-muted-foreground"
              :class="confirmRemoveId === member.userId ? 'text-destructive' : ''"
              @click="removeMember(member)"
            >
              {{ confirmRemoveId === member.userId ? "确认退出" : "退出项目" }}
            </Button>
          </div>
        </div>
      </div>
    </div>

    <p class="mt-3 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
      <UsersRound class="size-3.5" aria-hidden="true" />
      共 {{ store.members.length }} 位成员，负责人不能直接移除，需要先转让。
    </p>

    <AppModal
      :open="dialogOpen"
      title="添加项目成员"
      description="搜索已注册用户，添加到项目后即可参与协作。"
      width="max-w-[460px]"
      @close="dialogOpen = false"
    >
      <div class="space-y-3.5">
        <label class="block">
          <span class="field-label">搜索用户</span>
          <div class="relative">
            <Search
              class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input v-model="search" placeholder="用户名、昵称或邮箱" class="h-9 pl-8" />
          </div>
        </label>

        <div class="max-h-56 overflow-y-auto rounded-xl border">
          <p v-if="searching" class="px-3 py-6 text-center text-[11px] text-muted-foreground">正在搜索…</p>
          <p v-else-if="!availableUsers.length" class="px-3 py-6 text-center text-[11px] text-muted-foreground">
            没有可添加的用户
          </p>
          <button
            v-for="user in availableUsers"
            :key="user.id"
            type="button"
            class="flex w-full items-center gap-2.5 border-b px-3 py-2 text-left last:border-b-0 transition-colors"
            :class="selectedUserId === user.id ? 'bg-accent' : 'hover:bg-secondary'"
            :aria-pressed="selectedUserId === user.id"
            @click="selectedUserId = user.id"
          >
            <span class="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[10px] font-semibold">
              {{ initials(user.displayName ?? user.username) }}
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[12px] font-medium">{{ user.displayName ?? user.username }}</span>
              <span class="block truncate text-[10.5px] text-muted-foreground">@{{ user.username }} · {{ user.email }}</span>
            </span>
            <X v-if="selectedUserId === user.id" class="size-3.5 text-accent-foreground" aria-hidden="true" />
          </button>
        </div>

        <label class="block">
          <span class="field-label">项目角色</span>
          <Select v-model="role">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="option in memberRoleOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>

        <p
          v-if="addError"
          role="alert"
          class="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive"
        >
          {{ addError }}
        </p>
      </div>

      <template #footer>
        <Button variant="ghost" size="sm" @click="dialogOpen = false">取消</Button>
        <Button size="sm" class="gap-2" :disabled="adding" @click="addMember">
          <LoaderCircle v-if="adding" class="size-3.5 animate-spin" aria-hidden="true" />
          添加成员
        </Button>
      </template>
    </AppModal>
  </section>
</template>
