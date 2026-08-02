/**
 * Форматирование для отображения.
 *
 * Расчёты здесь не выполняются: §20 запрещает считать критические длительности
 * на frontend. Все значения приходят с сервера уже посчитанными.
 */

/** Секунды в вид «2 ч 05 мин». Ноль показывается явно, а не как пустая строка. */
export function formatDuration(seconds: number): string {
  if (seconds <= 0) {
    return "0 мин";
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours === 0) {
    return `${minutes} мин`;
  }

  return `${hours} ч ${String(minutes).padStart(2, "0")} мин`;
}

/** Таймер идущей сессии: «01:23:45». */
export function formatTimer(seconds: number): string {
  const safe = Math.max(0, seconds);
  const parts = [Math.floor(safe / 3600), Math.floor((safe % 3600) / 60), safe % 60];

  return parts.map((part) => String(part).padStart(2, "0")).join(":");
}

/** Значение метрики или честная отметка об отсутствии данных (§7.4). */
export function formatMetric(seconds: number | null): string {
  return seconds === null ? "недостаточно данных" : formatDuration(Math.round(seconds));
}

/** ISO UTC в локальное время пользователя (§20). */
export function formatDateTime(iso: string | null): string {
  if (!iso) {
    return "—";
  }

  return new Date(iso).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(iso: string | null): string {
  if (!iso) {
    return "—";
  }

  return new Date(iso).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Значение для поля ввода datetime-local, переведённое в локальную зону. */
export function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;

  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

/** Обратное преобразование: локальное время поля ввода в ISO UTC для API. */
export function fromLocalInputValue(value: string): string {
  return new Date(value).toISOString();
}

export const STATUS_LABELS: Record<string, string> = {
  PLANNED: "Запланирована",
  IN_PROGRESS: "В работе",
  PAUSED: "На паузе",
  COMPLETED: "Завершена",
  CANCELLED: "Отменена",
};

export const STATUS_COLORS: Record<string, string> = {
  PLANNED: "default",
  IN_PROGRESS: "processing",
  PAUSED: "warning",
  COMPLETED: "success",
  CANCELLED: "error",
};
