import { defineStore } from "pinia";
import { ref, computed, onUnmounted } from "vue";
import { activitiesApi } from "@/api/endpoints.js";
import type { Activity } from "@/api/types.js";

/**
 * Текущая идущая активность и её таймер.
 *
 * Таймер на клиенте — только индикатор. Источник истины по времени остаётся за
 * backend (§19, §20): при завершении сессии длительность считает сервер по
 * сохранённым границам, а не по этому счётчику.
 */
export const useTimerStore = defineStore("timer", () => {
  const current = ref<Activity | null>(null);
  const elapsedSeconds = ref(0);
  const loading = ref(false);

  let ticker: ReturnType<typeof setInterval> | null = null;

  const isRunning = computed(() => current.value !== null);

  function stopTicking(): void {
    if (ticker !== null) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function recalculate(startedAtIso: string): void {
    elapsedSeconds.value = Math.floor((Date.now() - new Date(startedAtIso).getTime()) / 1000);
  }

  async function refresh(): Promise<void> {
    loading.value = true;

    try {
      current.value = await activitiesApi.current();
      stopTicking();

      if (!current.value) {
        elapsedSeconds.value = 0;

        return;
      }

      // Отсчёт ведётся от времени начала сессии, полученного с сервера, а не
      // от момента открытия страницы: иначе перезагрузка обнуляла бы таймер.
      const sessions = await activitiesApi.sessions(current.value.id);
      const openSession = sessions.find((session) => session.endedAt === null);

      if (!openSession) {
        elapsedSeconds.value = 0;

        return;
      }

      recalculate(openSession.startedAt);
      ticker = setInterval(() => recalculate(openSession.startedAt), 1000);
    } finally {
      loading.value = false;
    }
  }

  function clear(): void {
    stopTicking();
    current.value = null;
    elapsedSeconds.value = 0;
  }

  onUnmounted(stopTicking);

  return { current, elapsedSeconds, loading, isRunning, refresh, clear };
});
