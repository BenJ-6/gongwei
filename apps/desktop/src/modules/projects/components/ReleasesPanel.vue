<script setup lang="ts">
import { ref } from "vue";
import { LoaderCircle, Pencil, Plus, Rocket, Trash2 } from "lucide-vue-next";
import { AppModal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { errorMessage } from "@/api/client";
import type { Release } from "@/api/types";
import { formatDate, pillStyle, releaseStatusMeta } from "../format";
import { useWorkspaceStore } from "../store";

const emit = defineEmits<{ "filter-items": [releaseId: string]; changed: [] }>();

const store = useWorkspaceStore();

const dialogOpen = ref(false);
const editing = ref<Release | null>(null);
const name = ref("");
const description = ref("");
const releaseDate = ref<string | null>(null);
const saving = ref(false);
const error = ref<string | null>(null);
const actionError = ref<string | null>(null);
const pendingId = ref<string | null>(null);
const confirmId = ref<string | null>(null);

function openDialog(release?: Release): void {
  editing.value = release ?? null;
  name.value = release?.name ?? "";
  description.value = release?.description ?? "";
  releaseDate.value = release?.releaseDate?.slice(0, 10) ?? null;
  error.value = null;
  dialogOpen.value = true;
}

async function save(): Promise<void> {
  error.value = null;
  if (!name.value.trim()) {
    error.value = "请填写版本名称";
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      await store.updateRelease(editing.value.id, {
        name: name.value.trim(),
        description: description.value.trim() || null,
        releaseDate: releaseDate.value || null,
      });
    } else {
      await store.createRelease({
        name: name.value.trim(),
        description: description.value.trim() || undefined,
        releaseDate: releaseDate.value || undefined,
      });
    }
    emit("changed");
    dialogOpen.value = false;
  } catch (value) {
    error.value = errorMessage(value, "保存版本失败");
  } finally {
    saving.value = false;
  }
}

async function setStatus(release: Release, status: "released" | "archived" | "unreleased"): Promise<void> {
  actionError.value = null;
  pendingId.value = release.id;
  try {
    await store.updateRelease(release.id, { status });
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "更新版本状态失败");
  } finally {
    pendingId.value = null;
  }
}

async function remove(release: Release): Promise<void> {
  if (confirmId.value !== release.id) {
    confirmId.value = release.id;
    return;
  }
  actionError.value = null;
  pendingId.value = release.id;
  try {
    await store.removeRelease(release.id);
    confirmId.value = null;
    emit("changed");
  } catch (value) {
    actionError.value = errorMessage(value, "删除版本失败");
  } finally {
    pendingId.value = null;
  }
}
</script>

<template>
  <section>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-[16px] font-bold tracking-[-.02em]">版本</h2>
        <p class="mt-1 text-[11.5px] text-muted-foreground">
          用版本组织要一起发布的工作项，标记发布时会自动记录日期。
        </p>
      </div>
      <Button v-if="store.canManage" size="sm" class="h-8 gap-1.5" @click="openDialog()">
        <Plus class="size-3.5" aria-hidden="true" />
        新建版本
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

    <div
      v-if="!store.releases.length"
      class="mt-4 flex flex-col items-center gap-2 rounded-[16px] border border-dashed bg-card/60 py-14 text-center"
    >
      <Rocket class="size-6 text-muted-foreground" aria-hidden="true" />
      <p class="text-[12.5px] font-medium">还没有版本</p>
      <p class="text-[11px] text-muted-foreground">创建版本，把要一起交付的工作项归类</p>
    </div>

    <div v-else class="mt-4 grid gap-3 lg:grid-cols-2">
      <article
        v-for="release in store.releases"
        :key="release.id"
        class="flex flex-col gap-2.5 rounded-[16px] border bg-card p-4 shadow-[var(--shadow-card)]"
      >
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-[14px] font-semibold">{{ release.name }}</h3>
          <Badge class="border text-[10px]" :style="pillStyle(releaseStatusMeta[release.status].color)">
            {{ releaseStatusMeta[release.status].label }}
          </Badge>
          <span class="ml-auto text-[10.5px] text-muted-foreground">
            发布日 {{ formatDate(release.releaseDate) }}
          </span>
        </div>

        <p class="line-clamp-2 min-h-[16px] text-[11.5px] leading-relaxed text-muted-foreground">
          {{ release.description || "暂无版本说明" }}
        </p>

        <div class="mt-auto flex flex-wrap items-center gap-1.5 border-t pt-2.5">
          <Button
            v-if="store.canManage && release.status === 'unreleased'"
            size="sm"
            class="h-7 text-[11px]"
            :disabled="pendingId === release.id"
            @click="setStatus(release, 'released')"
          >
            标记已发布
          </Button>
          <Button
            v-if="store.canManage && release.status === 'released'"
            size="sm"
            variant="outline"
            class="h-7 text-[11px]"
            :disabled="pendingId === release.id"
            @click="setStatus(release, 'archived')"
          >
            归档
          </Button>
          <Button
            v-if="store.canManage && release.status === 'archived'"
            size="sm"
            variant="outline"
            class="h-7 text-[11px]"
            :disabled="pendingId === release.id"
            @click="setStatus(release, 'unreleased')"
          >
            取消归档
          </Button>
          <Button size="sm" variant="ghost" class="h-7 px-2 text-[11px]" @click="emit('filter-items', release.id)">
            查看工作项
          </Button>
          <div v-if="store.canManage" class="ml-auto flex items-center gap-1">
            <Button size="sm" variant="ghost" class="h-7 w-7 p-0" title="编辑版本" @click="openDialog(release)">
              <Pencil class="size-3.5" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              class="h-7 gap-1 px-2 text-[10.5px]"
              :class="confirmId === release.id ? 'text-destructive' : 'text-muted-foreground'"
              :disabled="pendingId === release.id"
              :title="confirmId === release.id ? '再次点击确认删除' : '删除版本'"
              :aria-label="confirmId === release.id ? '再次点击确认删除版本' : '删除版本'"
              @click="remove(release)"
            >
              <LoaderCircle v-if="pendingId === release.id" class="size-3 animate-spin" aria-hidden="true" />
              <Trash2 v-else class="size-3.5" aria-hidden="true" />
              {{ confirmId === release.id ? "确认删除" : "" }}
            </Button>
          </div>
        </div>
      </article>
    </div>

    <AppModal
      :open="dialogOpen"
      :title="editing ? '编辑版本' : '新建版本'"
      description="工作项上的版本归属在删除版本后会自动置空。"
      width="max-w-[480px]"
      @close="dialogOpen = false"
    >
      <form class="space-y-3.5" @submit.prevent="save">
        <label class="block">
          <span class="field-label">版本名称</span>
          <Input v-model="name" placeholder="例如：v1.0.0" maxlength="64" class="h-9" />
        </label>
        <label class="block">
          <span class="field-label">版本说明</span>
          <textarea v-model="description" class="field-textarea min-h-20" maxlength="2000" placeholder="这个版本包含什么（可选）" />
        </label>
        <label class="block">
          <span class="field-label">发布日期</span>
          <DatePicker v-model="releaseDate" class="w-full" clearable />
        </label>
        <p
          v-if="error"
          role="alert"
          class="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive"
        >
          {{ error }}
        </p>
      </form>

      <template #footer>
        <Button variant="ghost" size="sm" @click="dialogOpen = false">取消</Button>
        <Button size="sm" class="gap-2" :disabled="saving" @click="save">
          <LoaderCircle v-if="saving" class="size-3.5 animate-spin" aria-hidden="true" />
          {{ editing ? "保存修改" : "创建版本" }}
        </Button>
      </template>
    </AppModal>
  </section>
</template>
