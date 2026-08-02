<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { activitiesApi, analyticsApi, sessionsApi } from "@/api/endpoints.js";
import { ApiError } from "@/api/client.js";
import { useTimerStore } from "@/stores/timer.js";
import {
  formatDateTime,
  formatDuration,
  formatMetric,
  fromLocalInputValue,
  toLocalInputValue,
  STATUS_COLORS,
  STATUS_LABELS,
} from "@/lib/format.js";
import type { Activity, Session, Summary } from "@/api/types.js";

const route = useRoute();
const router = useRouter();
const timer = useTimerStore();

const activityId = String(route.params.id);

const activity = ref<Activity | null>(null);
const sessions = ref<Session[]>([]);
const stats = ref<{ sessionDuration: Summary; sessionCount: number } | null>(null);
const loading = ref(true);
const busy = ref(false);

const editOpen = ref(false);
const editing = ref<Session | null>(null);
const editForm = ref({ startedAt: "", endedAt: "" });

async function load(): Promise<void> {
  loading.value = true;

  try {
    const [activityResult, sessionsResult, statsResult] = await Promise.all([
      activitiesApi.getById(activityId),
      activitiesApi.sessions(activityId),
      analyticsApi.forActivity(activityId),
    ]);

    activity.value = activityResult;
    sessions.value = sessionsResult;
    stats.value = statsResult;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      message.error("Активность не найдена");
      await router.push({ name: "activities" });
    }
  } finally {
    loading.value = false;
  }
}

async function runAction(action: "start" | "pause" | "complete" | "cancel"): Promise<void> {
  busy.value = true;

  try {
    await activitiesApi[action](activityId);
    await Promise.all([load(), timer.refresh()]);
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : "Не удалось выполнить действие");
  } finally {
    busy.value = false;
  }
}

function openEdit(session: Session): void {
  editing.value = session;
  editForm.value = {
    startedAt: toLocalInputValue(session.startedAt),
    endedAt: session.endedAt ? toLocalInputValue(session.endedAt) : "",
  };
  editOpen.value = true;
}

async function saveSession(): Promise<void> {
  if (!editing.value) {
    return;
  }

  busy.value = true;

  try {
    // Время уходит на сервер в ISO UTC (§20). Поле ввода работает в локальной
    // зоне, преобразование выполняется здесь и только здесь.
    await sessionsApi.update(editing.value.id, {
      startedAt: fromLocalInputValue(editForm.value.startedAt),
      endedAt: editForm.value.endedAt === "" ? null : fromLocalInputValue(editForm.value.endedAt),
    });

    editOpen.value = false;
    await load();
    message.success("Сессия изменена");
  } catch (error) {
    // SESSION_OVERLAP и VALIDATION_ERROR приходят с сервера: пересечения ищет
    // backend, потому что он видит все сессии пользователя, а не только эти.
    message.error(error instanceof ApiError ? error.message : "Не удалось сохранить");
  } finally {
    busy.value = false;
  }
}

async function removeSession(session: Session): Promise<void> {
  busy.value = true;

  try {
    await sessionsApi.remove(session.id);
    await Promise.all([load(), timer.refresh()]);
    message.success("Сессия удалена, активное время пересчитано");
  } catch (error) {
    message.error(error instanceof ApiError ? error.message : "Не удалось удалить");
  } finally {
    busy.value = false;
  }
}

const sessionColumns = [
  { title: "Начало", key: "startedAt" },
  { title: "Конец", key: "endedAt" },
  { title: "Длительность", key: "durationSeconds" },
  { title: "", key: "actions", width: 160 },
];

onMounted(load);
</script>

<template>
  <a-spin :spinning="loading">
    <a-page-header
      :title="activity?.title ?? 'Активность'"
      style="padding-left: 0; padding-right: 0"
      @back="router.push({ name: 'activities' })"
    >
      <template #extra>
        <a-space v-if="activity">
          <a-button
            v-if="activity.status === 'PLANNED' || activity.status === 'PAUSED'"
            type="primary"
            :loading="busy"
            @click="runAction('start')"
          >
            Запустить
          </a-button>
          <a-button
            v-if="activity.status === 'IN_PROGRESS'"
            :loading="busy"
            @click="runAction('pause')"
          >
            Пауза
          </a-button>
          <a-button
            v-if="activity.status === 'IN_PROGRESS' || activity.status === 'PAUSED'"
            :loading="busy"
            @click="runAction('complete')"
          >
            Завершить
          </a-button>
        </a-space>
      </template>
    </a-page-header>

    <a-descriptions v-if="activity" bordered size="small" :column="{ xs: 1, sm: 2 }">
      <a-descriptions-item label="Статус">
        <a-tag :color="STATUS_COLORS[activity.status]">{{ STATUS_LABELS[activity.status] }}</a-tag>
      </a-descriptions-item>
      <a-descriptions-item label="Категория">
        <span v-if="activity.category">{{ activity.category.name }}</span>
        <span v-else class="observa-empty">Без категории</span>
      </a-descriptions-item>
      <a-descriptions-item label="Активное время">
        {{ formatDuration(activity.activeSeconds) }}
      </a-descriptions-item>
      <a-descriptions-item label="Сессий">{{ stats?.sessionCount ?? 0 }}</a-descriptions-item>
      <a-descriptions-item label="Первый запуск">
        {{ formatDateTime(activity.startedAt) }}
      </a-descriptions-item>
      <a-descriptions-item label="Завершена">
        {{ formatDateTime(activity.completedAt) }}
      </a-descriptions-item>
      <a-descriptions-item label="Медиана сессии">
        {{ formatMetric(stats?.sessionDuration.median ?? null) }}
      </a-descriptions-item>
      <a-descriptions-item label="Самая длинная сессия">
        {{ formatMetric(stats?.sessionDuration.max ?? null) }}
      </a-descriptions-item>
      <a-descriptions-item v-if="activity.description" label="Описание" :span="2">
        {{ activity.description }}
      </a-descriptions-item>
    </a-descriptions>

    <a-card title="Рабочие сессии" size="small" style="margin-top: 24px">
      <template #extra>
        <span class="observa-basis">
          Активное время — сумма сессий, а не разница между запуском и завершением
        </span>
      </template>

      <a-table
        :columns="sessionColumns"
        :data-source="sessions"
        row-key="id"
        :pagination="false"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'startedAt'">
            {{ formatDateTime(record.startedAt) }}
          </template>
          <template v-else-if="column.key === 'endedAt'">
            <span v-if="record.endedAt">{{ formatDateTime(record.endedAt) }}</span>
            <a-tag v-else color="processing">идёт сейчас</a-tag>
          </template>
          <template v-else-if="column.key === 'durationSeconds'">
            <span v-if="record.endedAt">{{ formatDuration(record.durationSeconds) }}</span>
            <span v-else class="observa-empty">ещё не измерена</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-space>
              <a @click="openEdit(record)">Изменить</a>
              <a-popconfirm
                title="Удалить сессию? Активное время уменьшится."
                ok-text="Удалить"
                cancel-text="Отмена"
                @confirm="removeSession(record)"
              >
                <a style="color: #ff4d4f">Удалить</a>
              </a-popconfirm>
            </a-space>
          </template>
        </template>

        <template #emptyText>
          <span class="observa-empty">Сессий пока нет</span>
        </template>
      </a-table>
    </a-card>

    <a-modal
      v-model:open="editOpen"
      title="Изменить сессию"
      :confirm-loading="busy"
      ok-text="Сохранить"
      cancel-text="Отмена"
      @ok="saveSession"
    >
      <a-alert
        type="info"
        show-icon
        style="margin-bottom: 16px"
        message="Изменение сохраняется в журнале событий"
        description="Правка границ меняет измеренное время, поэтому прежние значения остаются в истории."
      />

      <a-form layout="vertical">
        <a-form-item label="Начало">
          <input v-model="editForm.startedAt" type="datetime-local" class="ant-input" />
        </a-form-item>
        <a-form-item label="Конец" help="Оставьте пустым, чтобы сессия считалась идущей">
          <input v-model="editForm.endedAt" type="datetime-local" class="ant-input" />
        </a-form-item>
      </a-form>
    </a-modal>
  </a-spin>
</template>
