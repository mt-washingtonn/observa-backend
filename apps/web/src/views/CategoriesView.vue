<script setup lang="ts">
import { onMounted, ref } from "vue";
import { message } from "ant-design-vue";
import { categoriesApi } from "@/api/endpoints.js";
import { ApiError } from "@/api/client.js";
import { formatDate } from "@/lib/format.js";
import type { Category } from "@/api/types.js";

const categories = ref<Category[]>([]);
const loading = ref(true);
const saving = ref(false);
const modalOpen = ref(false);
const editing = ref<Category | null>(null);
const form = ref({ name: "", description: "" });

async function load(): Promise<void> {
  loading.value = true;

  try {
    categories.value = await categoriesApi.list();
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  editing.value = null;
  form.value = { name: "", description: "" };
  modalOpen.value = true;
}

function openEdit(category: Category): void {
  editing.value = category;
  form.value = { name: category.name, description: category.description ?? "" };
  modalOpen.value = true;
}

async function save(): Promise<void> {
  saving.value = true;

  try {
    const description = form.value.description.trim() === "" ? null : form.value.description.trim();

    if (editing.value) {
      await categoriesApi.update(editing.value.id, { name: form.value.name, description });
      message.success("Категория изменена");
    } else {
      await categoriesApi.create(form.value.name, description);
      message.success("Категория создана");
    }

    modalOpen.value = false;
    await load();
  } catch (error) {
    // Уникальность имени проверяет сервер: клиент не знает о категориях, которые
    // не попали в текущую выдачу.
    message.error(error instanceof ApiError ? error.message : "Не удалось сохранить");
  } finally {
    saving.value = false;
  }
}

async function remove(category: Category): Promise<void> {
  try {
    await categoriesApi.remove(category.id);
    message.success("Категория удалена, активности сохранены");
    await load();
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : "Не удалось удалить");
  }
}

const columns = [
  { title: "Название", dataIndex: "name", key: "name" },
  { title: "Описание", key: "description" },
  { title: "Создана", key: "createdAt" },
  { title: "", key: "actions", width: 160 },
];

onMounted(load);
</script>

<template>
  <a-page-header title="Категории" style="padding-left: 0; padding-right: 0">
    <template #extra>
      <a-button type="primary" @click="openCreate">Новая категория</a-button>
    </template>
  </a-page-header>

  <a-alert
    type="info"
    show-icon
    style="margin-bottom: 16px"
    message="Категория объединяет сопоставимые активности"
    description="Сравнивать имеет смысл только однородные задачи. Удаление категории не удаляет активности — они просто останутся без неё."
  />

  <a-table
    :columns="columns"
    :data-source="categories"
    :loading="loading"
    row-key="id"
    :pagination="false"
  >
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'description'">
        <span v-if="record.description">{{ record.description }}</span>
        <span v-else class="observa-empty">—</span>
      </template>
      <template v-else-if="column.key === 'createdAt'">{{ formatDate(record.createdAt) }}</template>
      <template v-else-if="column.key === 'actions'">
        <a-space>
          <a @click="openEdit(record)">Изменить</a>
          <a-popconfirm
            title="Удалить категорию?"
            ok-text="Удалить"
            cancel-text="Отмена"
            @confirm="remove(record)"
          >
            <a style="color: #ff4d4f">Удалить</a>
          </a-popconfirm>
        </a-space>
      </template>
    </template>

    <template #emptyText>
      <span class="observa-empty">Категорий пока нет</span>
    </template>
  </a-table>

  <a-modal
    v-model:open="modalOpen"
    :title="editing ? 'Изменить категорию' : 'Новая категория'"
    :confirm-loading="saving"
    ok-text="Сохранить"
    cancel-text="Отмена"
    @ok="save"
  >
    <a-form layout="vertical">
      <a-form-item label="Название">
        <a-input
          v-model:value="form.name"
          :maxlength="100"
          placeholder="Например: исправление бага"
        />
      </a-form-item>
      <a-form-item label="Описание">
        <a-textarea v-model:value="form.description" :maxlength="1000" :rows="3" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>
