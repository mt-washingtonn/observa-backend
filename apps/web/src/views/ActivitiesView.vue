<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { ACTIVITY_STATUSES } from "@observa/domain";
import { activitiesApi, categoriesApi } from "@/api/endpoints.js";
import { ApiError } from "@/api/client.js";
import { useTimerStore } from "@/stores/timer.js";
import { formatDuration, STATUS_COLORS, STATUS_LABELS } from "@/lib/format.js";
import type { Activity, Category } from "@/api/types.js";

const router = useRouter();
const timer = useTimerStore();

const activities = ref<Activity[]>([]);
const categories = ref<Category[]>([]);
const total = ref(0);
const loading = ref(true);
const busyId = ref<string | null>(null);

const filters = ref({
  search: "",
  status: [] as string[],
  categoryId: undefined as string | undefined,
  page: 1,
  pageSize: 10,
});

const modalOpen = ref(false);
const saving = ref(false);
const form = ref({ title: "", description: "", categoryId: undefined as string | undefined });

const statusOptions = ACTIVITY_STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
}));

async function load(): Promise<void> {
  loading.value = true;

  try {
    const result = await activitiesApi.list({
      ...(filters.value.search ? { search: filters.value.search } : {}),
      ...(filters.value.status.length > 0 ? { status: filters.value.status } : {}),
      ...(filters.value.categoryId ? { categoryId: filters.value.categoryId } : {}),
      limit: filters.value.pageSize,
      offset: (filters.value.page - 1) * filters.value.pageSize,
    });

    activities.value = result.activities;
    total.value = result.total;
  } finally {
    loading.value = false;
  }
}

async function runAction(
  id: string,
  action: "start" | "pause" | "complete" | "cancel",
): Promise<void> {
  busyId.value = id;

  try {
    await activitiesApi[action](id);
    await Promise.all([load(), timer.refresh()]);
  } catch (error) {
    // ACTIVE_SESSION_EXISTS и INVALID_ACTIVITY_STATE объясняются текстом с
    // сервера: правила переходов живут там, а не в интерфейсе (§12).
    message.error(error instanceof ApiError ? error.message : "Не удалось выполнить действие");
  } finally {
    busyId.value = null;
  }
}

async function create(): Promise<void> {
  saving.value = true;

  try {
    await activitiesApi.create({
      title: form.value.title,
      description: form.value.description.trim() === "" ? null : form.value.description.trim(),
      categoryId: form.value.categoryId ?? null,
    });
    modalOpen.value = false;
    form.value = { title: "", description: "", categoryId: undefined };
    await load();
    message.success("Активность создана");
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : "Не удалось создать");
  } finally {
    saving.value = false;
  }
}

function applyFilters(): void {
  filters.value.page = 1;
  void load();
}

const columns = [
  { title: "Название", key: "title" },
  { title: "Категория", key: "category" },
  { title: "Статус", key: "status" },
  { title: "Активное время", key: "activeSeconds" },
  { title: "", key: "actions", width: 260 },
];

onMounted(async () => {
  categories.value = await categoriesApi.list();
  await load();
});
</script>

<template>
  <a-page-header title="Активности" style="padding-left: 0; padding-right: 0">
    <template #extra>
      <a-button type="primary" @click="modalOpen = true">Новая активность</a-button>
    </template>
  </a-page-header>

  <a-card size="small" style="margin-bottom: 16px">
    <a-row :gutter="[8, 8]">
      <a-col :xs="24" :md="8">
        <a-input-search
          v-model:value="filters.search"
          placeholder="Поиск по названию"
          allow-clear
          @search="applyFilters"
        />
      </a-col>
      <a-col :xs="24" :md="8">
        <a-select
          v-model:value="filters.status"
          mode="multiple"
          placeholder="Статус"
          :options="statusOptions"
          style="width: 100%"
          allow-clear
          @change="applyFilters"
        />
      </a-col>
      <a-col :xs="24" :md="8">
        <a-select
          v-model:value="filters.categoryId"
          placeholder="Категория"
          style="width: 100%"
          allow-clear
          :options="categories.map((c) => ({ value: c.id, label: c.name }))"
          @change="applyFilters"
        />
      </a-col>
    </a-row>
  </a-card>

  <a-table
    :columns="columns"
    :data-source="activities"
    :loading="loading"
    row-key="id"
    :pagination="{
      current: filters.page,
      pageSize: filters.pageSize,
      total,
      showSizeChanger: false,
    }"
    @change="
      (pagination: { current?: number }) => {
        filters.page = pagination.current ?? 1;
        load();
      }
    "
  >
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'title'">
        <a @click="router.push(`/activities/${record.id}`)">{{ record.title }}</a>
      </template>

      <template v-else-if="column.key === 'category'">
        <span v-if="record.category">{{ record.category.name }}</span>
        <span v-else class="observa-empty">—</span>
      </template>

      <template v-else-if="column.key === 'status'">
        <a-tag :color="STATUS_COLORS[record.status]">{{ STATUS_LABELS[record.status] }}</a-tag>
      </template>

      <template v-else-if="column.key === 'activeSeconds'">
        {{ formatDuration(record.activeSeconds) }}
      </template>

      <template v-else-if="column.key === 'actions'">
        <a-space>
          <a-button
            v-if="record.status === 'PLANNED' || record.status === 'PAUSED'"
            size="small"
            type="primary"
            :loading="busyId === record.id"
            @click="runAction(record.id, 'start')"
          >
            Запустить
          </a-button>

          <a-button
            v-if="record.status === 'IN_PROGRESS'"
            size="small"
            :loading="busyId === record.id"
            @click="runAction(record.id, 'pause')"
          >
            Пауза
          </a-button>

          <a-button
            v-if="record.status === 'IN_PROGRESS' || record.status === 'PAUSED'"
            size="small"
            :loading="busyId === record.id"
            @click="runAction(record.id, 'complete')"
          >
            Завершить
          </a-button>

          <a-popconfirm
            v-if="record.status !== 'COMPLETED' && record.status !== 'CANCELLED'"
            title="Отменить активность?"
            ok-text="Отменить"
            cancel-text="Нет"
            @confirm="runAction(record.id, 'cancel')"
          >
            <a-button size="small" danger>Отменить</a-button>
          </a-popconfirm>
        </a-space>
      </template>
    </template>

    <template #emptyText>
      <span class="observa-empty">Активностей не найдено</span>
    </template>
  </a-table>

  <a-modal
    v-model:open="modalOpen"
    title="Новая активность"
    :confirm-loading="saving"
    ok-text="Создать"
    cancel-text="Отмена"
    @ok="create"
  >
    <a-form layout="vertical">
      <a-form-item label="Название">
        <a-input v-model:value="form.title" :maxlength="200" />
      </a-form-item>
      <a-form-item label="Категория" help="Нужна, чтобы сравнивать сопоставимые задачи">
        <a-select
          v-model:value="form.categoryId"
          allow-clear
          placeholder="Без категории"
          :options="categories.map((c) => ({ value: c.id, label: c.name }))"
        />
      </a-form-item>
      <a-form-item label="Описание">
        <a-textarea v-model:value="form.description" :rows="3" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>
