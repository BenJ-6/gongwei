import { computed, ref } from "vue";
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
  WorkItemWriteInput,
} from "@/api/types";
import { useAuthStore } from "@/stores/auth";
import { canManageProject, canWriteProject } from "./format";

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

  const loading = ref(false);
  const itemsLoading = ref(false);
  const error = ref<string | null>(null);
  let projectRequest = 0;
  let itemRequest = 0;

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

  function report(prefix: string, value: unknown): void {
    error.value = `${prefix}：${errorMessage(value)}`;
  }

  function reset(): void {
    projectRequest++;
    itemRequest++;
    projectId.value = null;
    project.value = null;
    config.value = null;
    members.value = [];
    labels.value = [];
    modules.value = [];
    sprints.value = [];
    releases.value = [];
    items.value = [];
    loading.value = false;
    itemsLoading.value = false;
    error.value = null;
  }

  async function open(id: string): Promise<void> {
    reset();
    const request = projectRequest;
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
      if (request !== projectRequest) return;
      project.value = detail;
      config.value = itemConfig;
      members.value = memberData.items;
      labels.value = labelData.items;
      modules.value = moduleData.items;
      sprints.value = sprintData.items;
      releases.value = releaseData.items;
    } catch (value) {
      if (request === projectRequest) report("加载项目失败", value);
    } finally {
      if (request === projectRequest) loading.value = false;
    }
    if (request === projectRequest && project.value) await loadItems();
  }

  async function loadItems(): Promise<void> {
    const id = projectId.value;
    if (!id) return;
    const request = ++itemRequest;
    const query = { pageSize: 100, sort: "manual" } as const;
    itemsLoading.value = true;
    error.value = null;
    try {
      const first = await workItemApi.list(id, { ...query, page: 1 });
      const collected = [...first.items];
      for (let page = 2; collected.length < first.total && request === itemRequest; page++) {
        const next = await workItemApi.list(id, { ...query, page });
        if (!next.items.length) break;
        collected.push(...next.items);
      }
      if (request !== itemRequest) return;
      items.value = collected;
    } catch (value) {
      if (request === itemRequest) report("加载工作项失败", value);
    } finally {
      if (request === itemRequest) itemsLoading.value = false;
    }
  }

  function updateSprintCounts(previous?: WorkItem, next?: WorkItem): void {
    if (!previous?.sprintId && !next?.sprintId) return;
    const done = (item?: WorkItem) => item?.statusCategory === "done" || item?.statusCategory === "closed";
    sprints.value = sprints.value.map((sprint) => {
      const removed = previous?.sprintId === sprint.id;
      const added = next?.sprintId === sprint.id;
      if (!removed && !added) return sprint;
      return {
        ...sprint,
        itemCount: sprint.itemCount - Number(removed) + Number(added),
        doneCount: sprint.doneCount - Number(removed && done(previous)) + Number(added && done(next)),
      };
    });
  }

  async function createItem(input: WorkItemCreateInput): Promise<WorkItem> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const created = await workItemApi.create(projectId.value, input);
    if (request !== projectRequest) return created;
    items.value = [...items.value, created];
    updateSprintCounts(undefined, created);
    return created;
  }

  async function updateItem(id: string, input: WorkItemWriteInput): Promise<WorkItem> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const updated = await workItemApi.update(projectId.value, id, input);
    if (request === projectRequest) {
      updateSprintCounts(items.value.find((item) => item.id === id), updated);
      items.value = items.value.map((item) => (item.id === id ? updated : item));
    }
    return updated;
  }

  async function removeItem(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    await workItemApi.remove(projectId.value, id);
    if (request !== projectRequest) return;
    updateSprintCounts(items.value.find((item) => item.id === id));
    items.value = items.value.filter((item) => item.id !== id);
  }

  async function moveItem(id: string, statusId: string): Promise<void> {
    const current = items.value.find((item) => item.id === id);
    if (!current || current.statusId === statusId) return;
    const request = projectRequest;
    try {
      await updateItem(id, { statusId });
    } catch (value) {
      if (request === projectRequest) report("移动工作项失败", value);
    }
  }

  async function updateProject(input: UpdateProjectInput): Promise<Project> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const updated = await projectApi.update(projectId.value, input);
    if (request === projectRequest) project.value = updated;
    return updated;
  }

  async function deleteProject(): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    await projectApi.remove(projectId.value);
  }

  async function transferOwner(userId: string): Promise<void> {
    const id = projectId.value;
    if (!id) throw new Error("未选择项目");
    const request = projectRequest;
    const updated = await projectApi.transferOwner(id, userId);
    if (request !== projectRequest) return;
    project.value = updated;
    const data = await projectApi.listMembers(id);
    if (request === projectRequest) members.value = data.items;
  }

  async function addMember(userId: string, role: MemberRole): Promise<Member> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const member = await projectApi.addMember(projectId.value, userId, role);
    if (request === projectRequest) members.value = [...members.value, member];
    return member;
  }

  async function updateMemberRole(userId: string, role: MemberRole): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const member = await projectApi.updateMemberRole(projectId.value, userId, role);
    if (request === projectRequest) members.value = members.value.map((item) => (item.userId === userId ? member : item));
  }

  async function removeMember(userId: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    await projectApi.removeMember(projectId.value, userId);
    if (request === projectRequest) members.value = members.value.filter((item) => item.userId !== userId);
  }

  async function createSprint(input: SprintInput & { name: string }): Promise<Sprint> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const sprint = await planningApi.createSprint(projectId.value, input);
    if (request === projectRequest) sprints.value = [...sprints.value, sprint];
    return sprint;
  }

  async function updateSprint(id: string, input: SprintInput): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const sprint = await planningApi.updateSprint(projectId.value, id, input);
    if (request !== projectRequest) return;
    sprints.value = sprints.value.map((item) => (item.id === id ? sprint : item));
    await loadSprints();
  }

  async function removeSprint(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    await planningApi.removeSprint(projectId.value, id);
    if (request !== projectRequest) return;
    sprints.value = sprints.value.filter((item) => item.id !== id);
    items.value = items.value.map((item) =>
      item.sprintId === id ? { ...item, sprintId: null } : item,
    );
  }

  async function loadSprints(): Promise<void> {
    if (!projectId.value) return;
    const request = projectRequest;
    const data = await planningApi.listSprints(projectId.value);
    if (request === projectRequest) sprints.value = data.items;
  }

  async function createRelease(input: ReleaseInput & { name: string }): Promise<Release> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const release = await planningApi.createRelease(projectId.value, input);
    if (request === projectRequest) releases.value = [...releases.value, release];
    return release;
  }

  async function updateRelease(id: string, input: ReleaseInput): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const release = await planningApi.updateRelease(projectId.value, id, input);
    if (request === projectRequest) releases.value = releases.value.map((item) => (item.id === id ? release : item));
  }

  async function removeRelease(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    await planningApi.removeRelease(projectId.value, id);
    if (request !== projectRequest) return;
    releases.value = releases.value.filter((item) => item.id !== id);
    items.value = items.value.map((item) =>
      item.releaseId === id ? { ...item, releaseId: null } : item,
    );
  }

  async function createLabel(name: string, color: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const label = await workItemApi.createLabel(projectId.value, { name, color });
    if (request === projectRequest) labels.value = [...labels.value, label];
  }

  async function updateLabel(id: string, name: string, color: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const label = await workItemApi.updateLabel(projectId.value, id, { name, color });
    if (request !== projectRequest) return;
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
    const request = projectRequest;
    await workItemApi.removeLabel(projectId.value, id);
    if (request !== projectRequest) return;
    labels.value = labels.value.filter((item) => item.id !== id);
    items.value = items.value.map((item) => ({
      ...item,
      labels: item.labels.filter((entry) => entry.id !== id),
    }));
  }

  async function createModule(input: ModuleInput & { name: string }): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const module = await projectApi.createModule(projectId.value, input);
    if (request === projectRequest) modules.value = [...modules.value, module];
  }

  async function updateModule(id: string, input: ModuleInput): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    const module = await projectApi.updateModule(projectId.value, id, input);
    if (request === projectRequest) modules.value = modules.value.map((item) => (item.id === id ? module : item));
  }

  async function removeModule(id: string): Promise<void> {
    if (!projectId.value) throw new Error("未选择项目");
    const request = projectRequest;
    await projectApi.removeModule(projectId.value, id);
    if (request !== projectRequest) return;
    modules.value = modules.value.filter((item) => item.id !== id);
    items.value = items.value.map((item) =>
      item.moduleId === id ? { ...item, moduleId: null } : item,
    );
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
    loading,
    itemsLoading,
    error,
    canManage,
    canWrite,
    statuses,
    types,
    open,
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
