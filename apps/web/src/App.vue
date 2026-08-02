<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth.js";
import { useTimerStore } from "@/stores/timer.js";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const timer = useTimerStore();

const showChrome = computed(() => !route.meta.public);
const selectedKeys = computed(() => [
  route.name === "activity" ? "activities" : String(route.name),
]);

function logout(): void {
  timer.clear();
  auth.logout();
  void router.push({ name: "login" });
}
</script>

<template>
  <a-layout class="observa-layout">
    <a-layout-header v-if="showChrome" class="observa-header">
      <RouterLink to="/dashboard" class="observa-brand">Observa</RouterLink>

      <a-menu theme="dark" mode="horizontal" :selected-keys="selectedKeys" style="flex: 1">
        <a-menu-item key="dashboard">
          <RouterLink to="/dashboard">Обзор</RouterLink>
        </a-menu-item>
        <a-menu-item key="activities">
          <RouterLink to="/activities">Активности</RouterLink>
        </a-menu-item>
        <a-menu-item key="categories">
          <RouterLink to="/categories">Категории</RouterLink>
        </a-menu-item>
      </a-menu>

      <a-space>
        <span style="color: rgba(255, 255, 255, 0.7)">{{ auth.user?.email }}</span>
        <a-button size="small" @click="logout">Выйти</a-button>
      </a-space>
    </a-layout-header>

    <a-layout-content>
      <div :class="showChrome ? 'observa-content' : ''">
        <RouterView />
      </div>
    </a-layout-content>
  </a-layout>
</template>
