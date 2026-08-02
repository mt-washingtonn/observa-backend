<script setup lang="ts">
import { onMounted, ref, computed } from "vue";
import { useRouter } from "vue-router";
import { analyticsApi, activitiesApi } from "@/api/endpoints.js";
import { useTimerStore } from "@/stores/timer.js";
import {
  formatDuration,
  formatMetric,
  formatTimer,
  STATUS_COLORS,
  STATUS_LABELS,
} from "@/lib/format.js";
import MetricCard from "@/components/MetricCard.vue";
import type { Activity, CategoryMetrics, Overview, PeriodInfo, WeeklyPoint } from "@/api/types.js";

const router = useRouter();
const timer = useTimerStore();

const overview = ref<Overview | null>(null);
const period = ref<PeriodInfo | null>(null);
const categories = ref<CategoryMetrics[]>([]);
const weeks = ref<WeeklyPoint[]>([]);
const recent = ref<Activity[]>([]);
const loading = ref(true);
const busy = ref(false);

/**
 * Достаточно ли данных для вывода.
 *
 * Порог намеренно явный: показывать медиану по двум наблюдениям — значит выдавать
 * шум за закономерность (§7.4).
 */
const MIN_OBSERVATIONS = 5;

const hasEnoughData = computed(
  () => (overview.value?.completedDuration.count ?? 0) >= MIN_OBSERVATIONS,
);

async function load(): Promise<void> {
  loading.value = true;

  try {
    const [overviewResult, categoriesResult, trendsResult, activitiesResult] = await Promise.all([
      analyticsApi.overview(),
      analyticsApi.categories(),
      analyticsApi.trends(),
      activitiesApi.list({ limit: 5, sort: "createdAt", order: "desc" }),
    ]);

    overview.value = overviewResult.overview;
    period.value = overviewResult.period;
    categories.value = categoriesResult.categories;
    weeks.value = trendsResult.weeks;
    recent.value = activitiesResult.activities;
  } finally {
    loading.value = false;
  }
}

async function pause(): Promise<void> {
  if (!timer.current) {
    return;
  }

  busy.value = true;

  try {
    await activitiesApi.pause(timer.current.id);
    await Promise.all([timer.refresh(), load()]);
  } finally {
    busy.value = false;
  }
}

async function complete(): Promise<void> {
  if (!timer.current) {
    return;
  }

  busy.value = true;

  try {
    await activitiesApi.complete(timer.current.id);
    await Promise.all([timer.refresh(), load()]);
  } finally {
    busy.value = false;
  }
}

const categoryColumns = [
  { title: "Категория", dataIndex: "categoryName", key: "categoryName" },
  { title: "Всего", key: "total" },
  { title: "Завершено", dataIndex: "completedCount", key: "completedCount" },
  { title: "Медиана", key: "median" },
];

const maxWeekSeconds = computed(() =>
  weeks.value.reduce((max, week) => Math.max(max, week.activeSeconds), 0),
);

onMounted(async () => {
  await Promise.all([timer.refresh(), load()]);
});
</script>

<template>
  <a-spin :spinning="loading">
    <a-page-header title="Обзор" style="padding-left: 0; padding-right: 0" />

    <a-card v-if="timer.current" style="margin-bottom: 24px">
      <a-row align="middle" :gutter="[16, 16]">
        <a-col :xs="24" :md="12">
          <div class="observa-basis">Сейчас в работе</div>
          <a-typography-title :level="4" style="margin: 4px 0">
            {{ timer.current.title }}
          </a-typography-title>
          <div class="observa-timer">{{ formatTimer(timer.elapsedSeconds) }}</div>
          <div class="observa-basis">
            Таймер показывает текущую сессию. Итоговое время считает сервер.
          </div>
        </a-col>
        <a-col :xs="24" :md="12" style="text-align: right">
          <a-space>
            <a-button :loading="busy" @click="pause">Пауза</a-button>
            <a-button type="primary" :loading="busy" @click="complete">Завершить</a-button>
          </a-space>
        </a-col>
      </a-row>
    </a-card>

    <a-alert
      v-else
      type="info"
      message="Сейчас ничего не запущено"
      description="Откройте активность и нажмите «Запустить», чтобы начать измерение."
      show-icon
      style="margin-bottom: 24px"
    />

    <a-row :gutter="[16, 16]">
      <a-col :xs="24" :sm="12" :lg="6">
        <MetricCard
          title="Активное время"
          :value="formatDuration(overview?.totalActiveSeconds ?? 0)"
          :basis="`по ${period?.sessionCount ?? 0} сессиям`"
        />
      </a-col>
      <a-col :xs="24" :sm="12" :lg="6">
        <MetricCard
          title="Завершено задач"
          :value="String(overview?.completedCount ?? 0)"
          :basis="`из ${period?.activityCount ?? 0} с измеренным временем`"
        />
      </a-col>
      <a-col :xs="24" :sm="12" :lg="6">
        <MetricCard
          title="Медиана задачи"
          :value="formatMetric(overview?.completedDuration.median ?? null)"
          :basis="`по ${overview?.completedDuration.count ?? 0} завершённым`"
          :insufficient="!hasEnoughData"
        />
      </a-col>
      <a-col :xs="24" :sm="12" :lg="6">
        <MetricCard
          title="Среднее задачи"
          :value="formatMetric(overview?.completedDuration.mean ?? null)"
          basis="среднее чувствительно к выбросам"
          :insufficient="!hasEnoughData"
        />
      </a-col>
    </a-row>

    <a-alert
      v-if="!hasEnoughData && (overview?.completedDuration.count ?? 0) > 0"
      type="warning"
      show-icon
      style="margin-top: 16px"
      message="Для надёжного вывода недостаточно данных"
      :description="`Завершённых активностей: ${overview?.completedDuration.count ?? 0}. Значения показаны, но делать по ним выводы о закономерностях рано.`"
    />

    <a-row :gutter="[16, 16]" style="margin-top: 24px">
      <a-col :xs="24" :lg="12">
        <a-card title="По категориям" size="small">
          <a-table
            :columns="categoryColumns"
            :data-source="categories"
            :pagination="false"
            :row-key="(row: CategoryMetrics) => row.categoryId ?? 'none'"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'categoryName'">
                <span v-if="record.categoryName">{{ record.categoryName }}</span>
                <span v-else class="observa-empty">Без категории</span>
              </template>
              <template v-else-if="column.key === 'total'">
                {{ formatDuration(record.totalActiveSeconds) }}
              </template>
              <template v-else-if="column.key === 'median'">
                <span :class="record.duration.median === null ? 'observa-empty' : ''">
                  {{ formatMetric(record.duration.median) }}
                </span>
              </template>
            </template>

            <template #emptyText>
              <span class="observa-empty">Нет данных за период</span>
            </template>
          </a-table>
        </a-card>
      </a-col>

      <a-col :xs="24" :lg="12">
        <a-card title="Недельная динамика" size="small">
          <div v-if="weeks.length === 0" class="observa-empty">Нет данных за период</div>
          <div v-else>
            <div v-for="week in weeks" :key="week.weekStart" style="margin-bottom: 12px">
              <div style="display: flex; justify-content: space-between; font-size: 13px">
                <span>Неделя с {{ week.weekStart }}</span>
                <span>{{ formatDuration(week.activeSeconds) }}</span>
              </div>
              <a-progress
                :percent="maxWeekSeconds === 0 ? 0 : (week.activeSeconds / maxWeekSeconds) * 100"
                :show-info="false"
                size="small"
              />
            </div>
          </div>
        </a-card>
      </a-col>
    </a-row>

    <a-card title="Последние активности" size="small" style="margin-top: 24px">
      <a-list :data-source="recent" size="small">
        <template #renderItem="{ item }">
          <a-list-item>
            <a-list-item-meta>
              <template #title>
                <a @click="router.push(`/activities/${item.id}`)">{{ item.title }}</a>
              </template>
              <template #description>
                <a-space>
                  <a-tag :color="STATUS_COLORS[item.status]">{{
                    STATUS_LABELS[item.status]
                  }}</a-tag>
                  <span>{{ formatDuration(item.activeSeconds) }}</span>
                </a-space>
              </template>
            </a-list-item-meta>
          </a-list-item>
        </template>

        <template #empty>
          <span class="observa-empty">Активностей пока нет</span>
        </template>
      </a-list>
    </a-card>
  </a-spin>
</template>
