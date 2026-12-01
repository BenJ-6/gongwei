import { defineAsyncComponent } from "vue";
import { Boxes, CalendarDays, ListTodo, NotebookPen, Settings2 } from "lucide-vue-next";
import type { WorkbenchModule } from "./types";
import { useNoteStore } from "./notes/store";
import { useTodoStore } from "./todo/store";

export const modules: WorkbenchModule[] = [
  {
    key: "projects",
    name: "项目",
    group: "协作",
    icon: Boxes,
    component: defineAsyncComponent(() => import("./projects/ProjectsView.vue")),
  },
  {
    key: "todo",
    name: "待办清单",
    group: "日常",
    icon: ListTodo,
    component: defineAsyncComponent(() => import("./todo/TodoView.vue")),
    badge: () => useTodoStore().pendingCount,
  },
  { key: "schedule", name: "日程安排", group: "日常", icon: CalendarDays, disabled: true },
  {
    key: "notes",
    name: "笔记便签",
    group: "日常",
    icon: NotebookPen,
    component: defineAsyncComponent(() => import("./notes/NotesView.vue")),
    badge: () => useNoteStore().total,
  },
  {
    key: "settings",
    name: "系统设置",
    group: "系统",
    icon: Settings2,
    component: defineAsyncComponent(() => import("./settings/SettingsView.vue")),
    showInNav: false,
  },
];

export const moduleGroups = ["日常", "协作"];
