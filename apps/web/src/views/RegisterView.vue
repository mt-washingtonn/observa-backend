<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth.js";
import { ApiError } from "@/api/client.js";

const router = useRouter();
const auth = useAuthStore();

const email = ref("");
const password = ref("");
const loading = ref(false);
const error = ref<string | null>(null);

async function submit(): Promise<void> {
  // Дублирует правило сервера, чтобы не гонять заведомо неверный запрос.
  // Источником истины остаётся backend: он проверит то же самое (§12).
  if (password.value.length < 8) {
    error.value = "Пароль должен быть не короче 8 символов";

    return;
  }

  loading.value = true;
  error.value = null;

  try {
    await auth.register(email.value, password.value);
    await router.push({ name: "dashboard" });
  } catch (caught) {
    error.value = caught instanceof ApiError ? caught.message : "Не удалось зарегистрироваться.";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="observa-auth">
    <a-card class="observa-auth__card" title="Регистрация в Observa">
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

        <a-form-item label="Пароль" help="Не короче 8 символов">
          <a-input-password v-model:value="password" autocomplete="new-password" required />
        </a-form-item>

        <a-button type="primary" html-type="submit" block :loading="loading">
          Зарегистрироваться
        </a-button>
      </a-form>

      <template #actions>
        <RouterLink to="/login">Уже есть учётная запись? Войти</RouterLink>
      </template>
    </a-card>
  </div>
</template>
