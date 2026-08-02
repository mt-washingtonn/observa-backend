<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth.js";
import { ApiError } from "@/api/client.js";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const email = ref("");
const password = ref("");
const loading = ref(false);
const error = ref<string | null>(null);

async function submit(): Promise<void> {
  loading.value = true;
  error.value = null;

  try {
    await auth.login(email.value, password.value);
    const redirect = route.query.redirect;

    await router.push(typeof redirect === "string" ? redirect : { name: "dashboard" });
  } catch (caught) {
    // Сервер намеренно не различает несуществующий email и неверный пароль,
    // поэтому интерфейс тоже не должен этого делать.
    error.value =
      caught instanceof ApiError ? caught.message : "Не удалось войти. Попробуйте ещё раз.";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="observa-auth">
    <a-card class="observa-auth__card" title="Вход в Observa">
      <a-form layout="vertical" @submit.prevent="submit">
        <a-alert v-if="error" type="error" :message="error" show-icon style="margin-bottom: 16px" />

        <a-form-item label="Email">
          <a-input
            v-model:value="email"
            type="email"
            autocomplete="email"
            placeholder="you@example.com"
            required
          />
        </a-form-item>

        <a-form-item label="Пароль">
          <a-input-password v-model:value="password" autocomplete="current-password" required />
        </a-form-item>

        <a-button type="primary" html-type="submit" block :loading="loading">Войти</a-button>
      </a-form>

      <template #actions>
        <RouterLink to="/register">Нет учётной записи? Зарегистрироваться</RouterLink>
      </template>
    </a-card>
  </div>
</template>
