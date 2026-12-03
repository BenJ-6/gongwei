<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { LoaderCircle } from "lucide-vue-next";
import { AppModal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errorMessage } from "@/api/client";
import type { ProjectModule } from "@/api/types";
import { memberName } from "../format";
import { useWorkspaceStore } from "../store";

const props = withDefaults(
  defineProps<{
    open: boolean;
    module?: ProjectModule | null;
    defaultParentId?: string;
  }>(),
  { module: null, defaultParentId: "" },
);

const emit = defineEmits<{ close: []; saved: [] }>();

const store = useWorkspaceStore();
const NONE = "__none__";
const MAX_LEVEL = 3;

const name = ref("");
const parentId = ref("");
const ownerId = ref("");
const saving = ref(false);
const error = ref("");

const parentSelect = computed<string>({
  get: () => parentId.value || NONE,
  set: (value) => { parentId.value = value === NONE ? "" : value; },
});
const ownerSelect = computed<string>({
  get: () => ownerId.value || NONE,
  set: (value) => { ownerId.value = value === NONE ? "" : value; },
});

interface ModuleRow {
  module: ProjectModule;
  level: number;
}

const moduleRows = computed<ModuleRow[]>(() => {
  const byParent = new Map<string | null, ProjectModule[]>();
  for (const item of store.modules) {
    const key = item.parentId;
    byParent.set(key, [...(byParent.get(key) ?? []), item]);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }
  const rows: ModuleRow[] = [];
  const walk = (parent: string | null, level: number): void => {
    if (level >= MAX_LEVEL) return;
    for (const module of byParent.get(parent) ?? []) {
      rows.push({ module, level });
      walk(module.id, level + 1);
    }
  };
  walk(null, 0);
  return rows;
});

function descendantIds(id: string): Set<string> {
  const result = new Set<string>();
  const walk = (parentId: string): void => {
    for (const item of store.modules) {
      if (item.parentId !== parentId || result.has(item.id)) continue;
      if (item.id === id) continue;
      result.add(item.id);
      walk(item.id);
    }
  };
  walk(id);
  return result;
}

function subtreeHeight(id: string): number {
  let level = [id];
  let height = 0;
  while (level.length && height < MAX_LEVEL) {
    const next = store.modules
      .filter((item) => item.parentId && level.includes(item.parentId))
      .map((item) => item.id);
    if (!next.length) break;
    level = next;
    height += 1;
  }
  return height;
}

const parentOptions = computed(() => {
  const blocked = props.module
    ? new Set([props.module.id, ...descendantIds(props.module.id)])
    : new Set<string>();
  const height = props.module ? subtreeHeight(props.module.id) : 0;
  return moduleRows.value.filter((row) =>
    !blocked.has(row.module.id) && row.level + 1 + height < MAX_LEVEL);
});

watch(
  () => [props.open, props.module?.id, props.defaultParentId] as const,
  ([open]) => {
    if (!open) return;
    name.value = props.module?.name ?? "";
    const requestedParent = props.module?.parentId ?? props.defaultParentId ?? "";
    parentId.value = requestedParent && parentOptions.value.some((row) => row.module.id === requestedParent)
      ? requestedParent
      : "";
    ownerId.value = props.module?.ownerId ?? "";
    error.value = "";
    saving.value = false;
  },
  { immediate: true },
);

function close(): void {
  if (saving.value) return;
  emit("close");
}

async function save(): Promise<void> {
  if (!store.canManage || saving.value) return;
  const trimmed = name.value.trim();
  if (!trimmed) {
    error.value = "请填写模块名称";
    return;
  }
  saving.value = true;
  error.value = "";
  try {
    if (props.module) {
      await store.updateModule(props.module.id, {
        name: trimmed,
        parentId: parentId.value || null,
        ownerId: ownerId.value || null,
      });
    } else {
      await store.createModule({
        name: trimmed,
        parentId: parentId.value || undefined,
        ownerId: ownerId.value || undefined,
      });
    }
    emit("saved");
    emit("close");
  } catch (value) {
    error.value = errorMessage(value, props.module ? "更新模块失败" : "创建模块失败");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal
    :open="open"
    :title="module ? '编辑模块' : '新建模块'"
    description="模块最多 3 级，可作为史诗级工作的容器。"
    :close-on-backdrop="!saving"
    @close="close"
  >
    <form id="module-form" class="grid gap-3" @submit.prevent="save">
      <label class="grid gap-1.5">
        <span class="text-xs font-medium">模块名称</span>
        <Input v-model="name" maxlength="64" placeholder="例如：用户中心" autofocus />
      </label>
      <label class="grid gap-1.5">
        <span class="text-xs font-medium">父模块</span>
        <Select v-model="parentSelect">
          <SelectTrigger class="w-full bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem :value="NONE">顶层模块</SelectItem>
            <SelectItem v-for="row in parentOptions" :key="row.module.id" :value="row.module.id">
              {{ "—".repeat(row.level) }} {{ row.module.name }}
            </SelectItem>
          </SelectContent>
        </Select>
      </label>
      <label class="grid gap-1.5">
        <span class="text-xs font-medium">负责人</span>
        <Select v-model="ownerSelect">
          <SelectTrigger class="w-full bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem :value="NONE">无负责人</SelectItem>
            <SelectItem v-for="member in store.members" :key="member.userId" :value="member.userId">
              {{ memberName(member) }}
            </SelectItem>
          </SelectContent>
        </Select>
      </label>
      <p v-if="error" role="alert" class="text-[11.5px] text-destructive">{{ error }}</p>
    </form>

    <template #footer>
      <Button variant="outline" size="sm" :disabled="saving" @click="close">取消</Button>
      <Button type="submit" form="module-form" size="sm" :disabled="saving || !store.canManage">
        <LoaderCircle v-if="saving" class="size-3.5 animate-spin" aria-hidden="true" />
        {{ module ? "保存" : "创建" }}
      </Button>
    </template>
  </AppModal>
</template>
