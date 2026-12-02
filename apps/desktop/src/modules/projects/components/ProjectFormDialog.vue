<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { LoaderCircle } from "lucide-vue-next";
import { AppModal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { projectApi } from "@/api";
import { errorMessage } from "@/api/client";
import type { Project, ProjectStatus, ProjectVisibility, UpdateProjectInput } from "@/api/types";
import { projectStatusOptions } from "../format";

const props = defineProps<{
  open: boolean;
  project?: Project | null;
}>();

const emit = defineEmits<{ close: []; saved: [project: Project] }>();

const isEdit = computed(() => Boolean(props.project));
const key = ref("");
const name = ref("");
const description = ref("");
const visibility = ref<ProjectVisibility>("private");
const status = ref<ProjectStatus>("planning");
const startDate = ref<string | null>(null);
const endDate = ref<string | null>(null);
const saving = ref(false);
const error = ref<string | null>(null);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    error.value = null;
    saving.value = false;
    const project = props.project;
    key.value = project?.key ?? "";
    name.value = project?.name ?? "";
    description.value = project?.description ?? "";
    visibility.value = project?.visibility ?? "private";
    status.value = project?.status ?? "planning";
    startDate.value = project?.startDate?.slice(0, 10) ?? null;
    endDate.value = project?.endDate?.slice(0, 10) ?? null;
  },
);

async function save(): Promise<void> {
  error.value = null;
  const projectName = name.value.trim();
  if (!projectName) {
    error.value = "请填写项目名称";
    return;
  }
  if (!isEdit.value && !/^[A-Za-z][A-Za-z0-9]{1,15}$/.test(key.value.trim())) {
    error.value = "项目标识需以字母开头，2-16 位字母或数字";
    return;
  }
  if (startDate.value && endDate.value && endDate.value < startDate.value) {
    error.value = "结束日期不能早于开始日期";
    return;
  }

  saving.value = true;
  try {
    const project = isEdit.value && props.project
      ? await projectApi.update(props.project.id, buildUpdate())
      : await projectApi.create({
          key: key.value.trim().toUpperCase(),
          name: projectName,
          description: description.value.trim() || undefined,
          visibility: visibility.value,
          startDate: startDate.value || undefined,
          endDate: endDate.value || undefined,
        });
    emit("saved", project);
    emit("close");
  } catch (value) {
    error.value = errorMessage(value, "保存项目失败");
  } finally {
    saving.value = false;
  }
}

function buildUpdate(): UpdateProjectInput {
  return {
    name: name.value.trim(),
    description: description.value.trim() || null,
    visibility: visibility.value,
    status: status.value,
    startDate: startDate.value || null,
    endDate: endDate.value || null,
  };
}
</script>

<template>
  <AppModal
    :open="open"
    :title="isEdit ? '编辑项目' : '新建项目'"
    :description="isEdit ? '项目标识创建后不可修改。' : '创建后你将成为项目负责人，并自动生成默认状态与类型。'"
    @close="emit('close')"
  >
    <form class="space-y-3.5" @submit.prevent="save">
      <div class="grid gap-3.5 sm:grid-cols-[120px_minmax(0,1fr)]">
        <label class="block">
          <span class="field-label">项目标识</span>
          <Input
            v-model="key"
            :disabled="isEdit"
            placeholder="GW"
            maxlength="16"
            class="h-9 uppercase"
          />
        </label>
        <label class="block">
          <span class="field-label">项目名称</span>
          <Input v-model="name" placeholder="例如：工位桌面端" maxlength="128" class="h-9" />
        </label>
      </div>

      <label class="block">
        <span class="field-label">项目描述</span>
        <textarea
          v-model="description"
          class="field-textarea min-h-20"
          maxlength="2000"
          placeholder="一句话说明这个项目在做什么（可选）"
        />
      </label>

      <div class="grid gap-3.5 sm:grid-cols-2">
        <label class="block">
          <span class="field-label">可见性</span>
          <Select v-model="visibility">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="private">仅成员可见</SelectItem>
              <SelectItem value="public">登录用户可见</SelectItem>
            </SelectContent>
          </Select>
        </label>
        <label v-if="isEdit" class="block">
          <span class="field-label">项目状态</span>
          <Select v-model="status">
            <SelectTrigger class="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="item in projectStatusOptions" :key="item.value" :value="item.value">
                {{ item.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </label>
        <div v-else class="hidden sm:block" />
        <label class="block">
          <span class="field-label">开始日期</span>
          <DatePicker v-model="startDate" class="w-full" :max="endDate" />
        </label>
        <label class="block">
          <span class="field-label">结束日期</span>
          <DatePicker v-model="endDate" class="w-full" :min="startDate" />
        </label>
      </div>

      <p
        v-if="error"
        role="alert"
        class="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive"
      >
        {{ error }}
      </p>
    </form>

    <template #footer>
      <Button variant="ghost" size="sm" @click="emit('close')">取消</Button>
      <Button size="sm" class="gap-2" :disabled="saving" @click="save">
        <LoaderCircle v-if="saving" class="size-3.5 animate-spin" aria-hidden="true" />
        {{ isEdit ? "保存修改" : "创建项目" }}
      </Button>
    </template>
  </AppModal>
</template>
