import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "@/stores/auth";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/login",
      name: "login",
      component: () => import("@/views/LoginView.vue"),
      meta: { public: true },
    },
    {
      path: "/",
      component: () => import("@/views/AdminLayout.vue"),
      redirect: "/users",
      children: [
        {
          path: "users",
          name: "users",
          component: () => import("@/views/UsersView.vue"),
        },
      ],
    },
    { path: "/:pathMatch(.*)*", redirect: "/users" },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (!auth.ready) await auth.restore();

  if (to.meta.public) {
    if (auth.isAuthenticated) return { path: "/users" };
    return true;
  }

  if (!auth.isAuthenticated) {
    return { name: "login", query: to.fullPath === "/" ? {} : { redirect: to.fullPath } };
  }

  return true;
});

export default router;
