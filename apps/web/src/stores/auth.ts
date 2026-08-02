import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { authApi } from "@/api/endpoints.js";
import { TOKEN_STORAGE_KEY } from "@/api/client.js";
import type { User } from "@/api/types.js";

export const useAuthStore = defineStore("auth", () => {
  const user = ref<User | null>(null);
  const token = ref<string | null>(localStorage.getItem(TOKEN_STORAGE_KEY));
  const loading = ref(false);

  const isAuthenticated = computed(() => token.value !== null);

  function setSession(nextToken: string, nextUser: User): void {
    token.value = nextToken;
    user.value = nextUser;
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
  }

  async function login(email: string, password: string): Promise<void> {
    const result = await authApi.login(email, password);

    setSession(result.token, result.user);
  }

  async function register(email: string, password: string): Promise<void> {
    const result = await authApi.register(email, password);

    setSession(result.token, result.user);
  }

  /**
   * Восстанавливает сессию по сохранённому токену.
   *
   * Наличие токена в хранилище не означает, что он действителен: срок мог
   * истечь. Проверка выполняется сервером, потому что источник истины — backend.
   */
  async function restore(): Promise<void> {
    if (!token.value || user.value) {
      return;
    }

    loading.value = true;

    try {
      user.value = await authApi.me();
    } catch {
      logout();
    } finally {
      loading.value = false;
    }
  }

  function logout(): void {
    // Токен не отзывается на сервере (этап 2, ограничения): выход означает
    // удаление токена на клиенте.
    token.value = null;
    user.value = null;
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }

  return { user, token, loading, isAuthenticated, login, register, restore, logout };
});
