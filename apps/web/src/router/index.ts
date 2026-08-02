import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "@/stores/auth.js";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/dashboard" },
    {
      path: "/login",
      name: "login",
      component: () => import("@/views/LoginView.vue"),
      meta: { public: true },
    },
    {
      path: "/register",
      name: "register",
      component: () => import("@/views/RegisterView.vue"),
      meta: { public: true },
    },
    { path: "/dashboard", name: "dashboard", component: () => import("@/views/DashboardView.vue") },
    {
      path: "/activities",
      name: "activities",
      component: () => import("@/views/ActivitiesView.vue"),
    },
    {
      path: "/activities/:id",
      name: "activity",
      component: () => import("@/views/ActivityDetailsView.vue"),
    },
    {
      path: "/categories",
      name: "categories",
      component: () => import("@/views/CategoriesView.vue"),
    },
    { path: "/:pathMatch(.*)*", redirect: "/dashboard" },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (to.meta.public) {
    return auth.isAuthenticated ? { name: "dashboard" } : true;
  }

  if (!auth.isAuthenticated) {
    return { name: "login", query: { redirect: to.fullPath } };
  }

  // Токен есть, но данные пользователя ещё не загружены — например, после
  // перезагрузки страницы. Проверку действительности выполняет сервер.
  await auth.restore();

  return auth.isAuthenticated ? true : { name: "login" };
});
