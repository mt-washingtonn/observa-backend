import { summarize } from "./statistics.js";
import type { Summary } from "./statistics.js";

/**
 * Наблюдение, пригодное для расчёта метрик.
 *
 * Это не модель базы: аналитическое ядро не должно зависеть от Prisma (§18).
 * Приложение приводит свои записи к этой форме перед вызовом.
 */
export interface ActivityObservation {
  activityId: string;
  categoryId: string | null;
  categoryName: string | null;
  status: string;
  /** Сумма закрытых сессий в секундах. */
  activeSeconds: number;
  completedAt: Date | null;
}

export interface SessionObservation {
  startedAt: Date;
  endedAt: Date | null;
  activityId: string;
}

export interface OverviewMetrics {
  /** Суммарное активное время за период, секунды. */
  totalActiveSeconds: number;
  completedCount: number;
  /** Статистики по длительности завершённых активностей. */
  completedDuration: Summary;
  activitiesWithData: number;
}

/**
 * Сводка по периоду.
 *
 * В статистики длительности попадают только завершённые активности: у
 * незавершённой измеренное время ещё не окончательно, и сравнивать её с
 * завершёнными некорректно.
 */
export function calculateOverview(observations: readonly ActivityObservation[]): OverviewMetrics {
  const completed = observations.filter((item) => item.status === "COMPLETED");

  return {
    totalActiveSeconds: observations.reduce((total, item) => total + item.activeSeconds, 0),
    completedCount: completed.length,
    completedDuration: summarize(completed.map((item) => item.activeSeconds)),
    activitiesWithData: observations.filter((item) => item.activeSeconds > 0).length,
  };
}

export interface CategoryMetrics {
  categoryId: string | null;
  categoryName: string | null;
  totalActiveSeconds: number;
  completedCount: number;
  duration: Summary;
}

/**
 * Статистика по категориям.
 *
 * Активности без категории собираются в отдельную группу с `categoryId = null`,
 * а не отбрасываются: потраченное на них время — такой же факт.
 */
export function calculateByCategory(
  observations: readonly ActivityObservation[],
): CategoryMetrics[] {
  const groups = new Map<string, ActivityObservation[]>();

  for (const observation of observations) {
    const key = observation.categoryId ?? "";
    const group = groups.get(key);

    if (group) {
      group.push(observation);
    } else {
      groups.set(key, [observation]);
    }
  }

  const result: CategoryMetrics[] = [];

  for (const group of groups.values()) {
    const first = group[0]!;
    const completed = group.filter((item) => item.status === "COMPLETED");

    result.push({
      categoryId: first.categoryId,
      categoryName: first.categoryName,
      totalActiveSeconds: group.reduce((total, item) => total + item.activeSeconds, 0),
      completedCount: completed.length,
      duration: summarize(completed.map((item) => item.activeSeconds)),
    });
  }

  // Сортировка по убыванию времени: категория, в которую вложено больше всего,
  // важнее для ответа на вопрос «куда уходит время».
  return result.sort((first, second) => second.totalActiveSeconds - first.totalActiveSeconds);
}

export interface WeeklyPoint {
  /** Понедельник недели в формате YYYY-MM-DD (UTC). */
  weekStart: string;
  activeSeconds: number;
  completedCount: number;
}

/** Понедельник недели, к которой относится дата. Расчёт ведётся в UTC (§20). */
export function startOfWeekUtc(date: Date): Date {
  const result = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0),
  );
  // getUTCDay: 0 — воскресенье. Неделя считается с понедельника.
  const dayOffset = (result.getUTCDay() + 6) % 7;

  result.setUTCDate(result.getUTCDate() - dayOffset);

  return result;
}

function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Динамика по неделям.
 *
 * Время сессии относится к неделе её начала. Сессия, пересекающая полночь
 * воскресенья, целиком попадает в предыдущую неделю — это упрощение, и оно
 * отмечено в ограничениях аналитики.
 */
export function calculateWeeklyTrend(
  sessions: readonly SessionObservation[],
  completions: readonly Date[],
): WeeklyPoint[] {
  const weeks = new Map<string, WeeklyPoint>();

  function pointFor(date: Date): WeeklyPoint {
    const key = formatDay(startOfWeekUtc(date));
    const existing = weeks.get(key);

    if (existing) {
      return existing;
    }

    const created: WeeklyPoint = { weekStart: key, activeSeconds: 0, completedCount: 0 };

    weeks.set(key, created);

    return created;
  }

  for (const session of sessions) {
    if (session.endedAt === null) {
      continue;
    }

    const seconds = Math.max(
      0,
      Math.floor((session.endedAt.getTime() - session.startedAt.getTime()) / 1000),
    );

    pointFor(session.startedAt).activeSeconds += seconds;
  }

  for (const completedAt of completions) {
    pointFor(completedAt).completedCount += 1;
  }

  return [...weeks.values()].sort((first, second) =>
    first.weekStart.localeCompare(second.weekStart),
  );
}
