import { computed, reactive, ref } from "vue";
import { defineStore } from "pinia";
import { planningApi, projectApi, workItemApi } from "@/api";
import { errorMessage } from "@/api/client";
import type {
  Label,
  Member,
  MemberRole,
  ModuleInput,
  Project,
  ProjectModule,
  Release,
  ReleaseInput,
  Sprint,
  SprintInput,
  UpdateProjectInput,
  WorkItem,
  WorkItemConfig,
  WorkItemConfigStatus,
  WorkItemCreateInput,
  WorkItemPriority,
  WorkItemQuery,
  WorkItemWriteInput,
} from "@/api/types";
import { useAuthStore } from "@/stores/auth";
import { canManageProject, canWriteProject } from "./format";

export interface WorkItemFilters {
  keyword: string;
  typeId: string;
  statusId: string;
  assigneeId: string;
  sprintId: string;
  releaseId: string;
  moduleId: string;
  priority: "" | WorkItemPriority;
  sort: "updated" | "created" | "manual";
}

const emptyFilters = (): WorkItemFilters => ({
  keyword: "",
  typeId: "",
  statusId: "",
  assigneeId: "",
  sprintId: "",
  releaseId: "",
  moduleId: "",
  priority: "",
  sort: "manual",
});

export const useWorkspaceStore = defineStore("workspace", () => {
  const auth = useAuthStore();

  const projectId = ref<string | null>(null);
  const project = ref<Project | null>(null);
  const config = ref<WorkItemConfig | null>(null);
  const members = ref<Member[]>([]);
  const labels = ref<Label[]>([]);
  const modules = ref<ProjectModule[]>([]);
  const sprints = ref<Sprint[]>([]);
  const releases = ref<Release[]>([]);
  const items = ref<WorkItem[]>([]);
  const itemTotal = ref(0);

  const loading = ref(false);
  const itemsLoading = ref(false);
  const error = ref<string | null>(null);
  const filters = reactive<WorkItemFilters>(emptyFilters());

  const canManage = computed(() =>
    canManageProject(project.value?.memberRole ?? null, auth.isAdmin),
  );
  const canWrite = computed(() =>
    canWriteProject(project.value?.memberRole ?? null, auth.isAdmin),
  );

  const statuses = computed<WorkItemConfigStatus[]>(() =>
    [...(config.value?.statuses ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
  );
  const types = computed(() =>
    [...(config.value?.types ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
  );

  const statusColumns = computed(() =>
    statuses.value.map((status) => ({
      status,
      items: items.value
        .filter((item) => item.statusId === status.id)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.keySeq - b.keySeq),
    })),
  );

  const hasFilters = computed(() =>
    Boolean(
      filters.keyword.trim() ||
        filters.typeId ||
        filters.statusId ||
        filters.assigneeId ||
        filters.sprintId ||
        filters.releaseId ||
        filters.moduleId ||
        filters.priority,
    ),
  );

  function report(prefix: string, value: unknown): void {
    error.value = `${prefix}：${errorMessage(value)}`;
  }

  function reset(): void {
    projectId.value = null;
    project.value = null;
    config.value = null;
    members.value = [];
    labels.value = [];
    modules.value = [];
    sprints.value = [];
    releases.value = [];
    items.value = [];
    itemTotal.value = 0;
    error.value = null;
    Object.assign(filters, emptyFilters());
  }

  async function open(id: string): Promise<void> {
    reset();
    projectId.value = id;
    loading.value = true;
    try {
      const [detail, itemConfig, memberData, labelData, moduleData, sprintData, releaseData] =
        await Promise.all([
          projectApi.get(id),
          workItemApi.config(id),
          projectApi.listMembers(id),
          workItemApi.listLabels(id),
          projectApi.listModules(id, true),
          planningApi.listSprints(id),
          planningApi.listReleases(id),
        ]);
      project.value = detail;
      config.value = itemConfig;
      members.value = memberData.items;
      labels.value = labelData.items;
      modules.value = moduleData.items;
      sprints.value = sprintData.items;
      releases.value = releaseData.items;
    } catch (value) {
      report("加载项目失败", value);
    } finally {
      loading.value = false;
    }
    if (project.value) await loadItems();
  }

  async function refreshProject(): Promise<void> {
    if (!projectId.value) return;
    try {
      project.value = await projectApi.get(projectId.value);
    } catch (value) {
      report("刷新项目失败", value);
    }
  }

  function itemQuery(page: number): WorkItemQuery {
    return {
      page,
      pageSize: 100,
      sort: filters.sort,
      keyword: filters.keyword.trim() || undefined,
      typeId: filters.typeId || undefined,
      statusId: filters.statusId || undefined,
      assigneeId: filters.assigneeId || undefined,
      sprintId: filters.sprintId || undefined,
      releaseId: filters.releaseId || undefined,
      moduleId: filters.moduleId || undefined,
      priority: filters.priority || undefined,
    };
  }

  async function loadItems(): Promise<void> {
    if (!projectId.value) return;
    itemsLoading.value = true;
    error.value = null;
    try {
      const first = await workItemApi.list(projectId.value, itemQuery(1));
      let collected = first.items;
      let page = 1;
      while (collected.length < first.total && page < 10) {
        page += 1;
        const next = await workItemApi.list(projectId.value, itemQuery(page));
        if (!next.items.length) break;
        collected = collected.concat(next.items);
      }
      items.value = collected;
      itemTotal.value = first.total;
    } catch (value) {
      report("加载工作项失败", value);
    } finally {
      itemsLoading.value = false;
    }
  }

  async function createItem(input: WorkItemCreateInput): Promise<WorkItem> {
    if (!projectId.value) throw new Error("未选择项目");
    const created = await workItemApi.create(projectId.value, input);
    items.value = [...items.value, created];
    itemTotal.value += 1;
    return created;
  }

  async function updateItem(id: string, input: WorkItemWriteInput): Promise<WorkItem> {
    if (!projectId.value) throw new Error("未选择项目");
    const updated = await workItemApi.update(projectId.value, id, input);
    items.value = items.value.map((item) => (item.id === id ? updated : item));
    return updated;
  }

  async function removeItem(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    await workItemApi.remove(projectId.value, id);
    items.value = items.value.filter((item) => item.id !== id);
    itemTotal.value = Math.max(0, itemTotal.value - 1);
  }

  async function moveItem(id: string, statusId: string): Promise<void> {
    const current = items.value.find((item) => item.id === id);
    if (!current || current.statusId === statusId) return;
    try {
      await updateItem(id, { statusId });
    } catch (value) {
      report("移动工作项失败", value);
    }
  }

  async function updateProject(input: UpdateProjectInput): Promise<Project> {
    if (!projectId.value) throw new Error("未选择项目");
    const updated = await projectApi.update(projectId.value, input);
    project.value = updated;
    return updated;
  }

  async function deleteProject(): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    await projectApi.remove(projectId.value);
  }

  async function transferOwner(userId: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    project.value = await projectApi.transferOwner(projectId.value, userId);
    const data = await projectApi.listMembers(projectId.value);
    members.value = data.items;
  }

  async function addMember(userId: string, role: MemberRole): Promise<Member> {
    if (!projectId.value) throw new Error("未选择项目");
    const member = await projectApi.addMember(projectId.value, userId, role);
    members.value = [...members.value, member];
    return member;
  }

  async function updateMemberRole(userId: string, role: MemberRole): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const member = await projectApi.updateMemberRole(projectId.value, userId, role);
    members.value = members.value.map((item) => (item.userId === userId ? member : item));
  }

  async function removeMember(userId: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    await projectApi.removeMember(projectId.value, userId);
    members.value = members.value.filter((item) => item.userId !== userId);
  }

  async function createSprint(input: SprintInput & { name: string }): Promise<Sprint> {
    if (!projectId.value) throw new Error("未选择项目");
    const sprint = await planningApi.createSprint(projectId.value, input);
    sprints.value = [...sprints.value, sprint];
    return sprint;
  }

  async function updateSprint(id: string, input: SprintInput): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const sprint = await planningApi.updateSprint(projectId.value, id, input);
    sprints.value = sprints.value.map((item) => (item.id === id ? sprint : item));
    await loadSprints();
  }

  async function removeSprint(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    await planningApi.removeSprint(projectId.value, id);
    sprints.value = sprints.value.filter((item) => item.id !== id);
    items.value = items.value.map((item) =>
      item.sprintId === id ? { ...item, sprintId: null } : item,
    );
    if (filters.sprintId === id) filters.sprintId = "";
  }

  async function loadSprints(): Promise<void> {
    if (!projectId.value) return;
    const data = await planningApi.listSprints(projectId.value);
    sprints.value = data.items;
  }

  async function createRelease(input: ReleaseInput & { name: string }): Promise<Release> {
    if (!projectId.value) throw new Error("未选择项目");
    const release = await planningApi.createRelease(projectId.value, input);
    releases.value = [...releases.value, release];
    return release;
  }

  async function updateRelease(id: string, input: ReleaseInput): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const release = await planningApi.updateRelease(projectId.value, id, input);
    releases.value = releases.value.map((item) => (item.id === id ? release : item));
  }

  async function removeRelease(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    await planningApi.removeRelease(projectId.value, id);
    releases.value = releases.value.filter((item) => item.id !== id);
    items.value = items.value.map((item) =>
      item.releaseId === id ? { ...item, releaseId: null } : item,
    );
    if (filters.releaseId === id) filters.releaseId = "";
  }

  async function createLabel(name: string, color: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const label = await workItemApi.createLabel(projectId.value, { name, color });
    labels.value = [...labels.value, label];
  }

  async function updateLabel(id: string, name: string, color: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const label = await workItemApi.updateLabel(projectId.value, id, { name, color });
    labels.value = labels.value.map((item) => (item.id === id ? label : item));
    items.value = items.value.map((item) => ({
      ...item,
      labels: item.labels.map((entry) =>
        entry.id === id ? { id: label.id, name: label.name, color: label.color } : entry,
      ),
    }));
  }

  async function removeLabel(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    await workItemApi.removeLabel(projectId.value, id);
    labels.value = labels.value.filter((item) => item.id !== id);
    items.value = items.value.map((item) => ({
      ...item,
      labels: item.labels.filter((entry) => entry.id !== id),
    }));
  }

  async function createModule(input: ModuleInput & { name: string }): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const module = await projectApi.createModule(projectId.value, input);
    modules.value = [...modules.value, module];
  }

  async function updateModule(id: string, input: ModuleInput): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const module = await projectApi.updateModule(projectId.value, id, input);
    modules.value = modules.value.map((item) => (item.id === id ? module : item));
  }

  async function removeModule(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    await projectApi.removeModule(projectId.value, id);
    modules.value = modules.value.filter((item) => item.id !== id);
    items.value = items.value.map((item) =>
      item.moduleId === id ? { ...item, moduleId: null } : item,
    );
    if (filters.moduleId === id) filters.moduleId = "";
  }

  return {
    projectId,
    project,
    config,
    members,
    labels,
    modules,
    sprints,
    releases,
    items,
    itemTotal,
    loading,
    itemsLoading,
    error,
    filters,
    canManage,
    canWrite,
    statuses,
    types,
    statusColumns,
    hasFilters,
    open,
    refreshProject,
    loadItems,
    createItem,
    updateItem,
    removeItem,
    moveItem,
    updateProject,
    deleteProject,
    transferOwner,
    addMember,
    updateMemberRole,
    removeMember,
    createSprint,
    updateSprint,
    removeSprint,
    loadSprints,
    createRelease,
    updateRelease,
    removeRelease,
    createLabel,
    updateLabel,
    removeLabel,
    createModule,
    updateModule,
    removeModule,
  };
});
