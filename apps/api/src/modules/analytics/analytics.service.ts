import type { Prisma } from "@prisma/client";
import {
  calculateByCategory,
  calculateOverview,
  calculateWeeklyTrend,
  summarize,
} from "@observa/analytics";
import type { ActivityObservation, CategoryMetrics, WeeklyPoint } from "@observa/analytics";
import type { Summary } from "@observa/analytics";
import { totalSeconds } from "@observa/domain";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/app-error.js";
import type { PeriodQuery } from "./analytics.schemas.js";

/**
 * Описание выборки, попадающее в каждый ответ.
 *
 * §7.5: вывод проверяем только тогда, когда видно, какие данные и за какой
 * период участвовали в расчёте.
 */
export interface PeriodInfo {
  from: string | null;
  to: string | null;
  activityCount: number;
  sessionCount: number;
}

function sessionWindow(period: PeriodQuery): Prisma.ActivitySessionWhereInput {
  const where: Prisma.ActivitySessionWhereInput = {};

  if (period.from || period.to) {
    where.startedAt = {
      ...(period.from ? { gte: period.from } : {}),
      ...(period.to ? { lte: period.to } : {}),
    };
  }

  return where;
}

/**
 * Наблюдения для аналитического ядра.
 *
 * Prisma-модели не передаются в Metricum: §18 требует, чтобы ядро не зависело
 * от базы. Здесь происходит единственное преобразование.
 */
async function loadObservations(
  userId: string,
  period: PeriodQuery,
): Promise<{ observations: ActivityObservation[]; sessionCount: number }> {
  const activities = await prisma.activity.findMany({
    where: { userId },
    include: {
      category: { select: { id: true, name: true } },
      sessions: { where: sessionWindow(period) },
    },
  });

  // Активности без сессий в периоде отбрасываются: они не сообщают ничего о том,
  // как расходовалось время именно в этом промежутке.
  const withSessions = activities.filter((activity) => activity.sessions.length > 0);

  return {
    sessionCount: withSessions.reduce((total, activity) => total + activity.sessions.length, 0),
    observations: withSessions.map((activity) => ({
      activityId: activity.id,
      categoryId: activity.categoryId,
      categoryName: activity.category?.name ?? null,
      status: activity.status,
      activeSeconds: totalSeconds(activity.sessions),
      completedAt: activity.completedAt,
    })),
  };
}

function describePeriod(
  period: PeriodQuery,
  activityCount: number,
  sessionCount: number,
): PeriodInfo {
  return {
    from: period.from?.toISOString() ?? null,
    to: period.to?.toISOString() ?? null,
    activityCount,
    sessionCount,
  };
}

export async function getOverview(userId: string, period: PeriodQuery) {
  const { observations, sessionCount } = await loadObservations(userId, period);

  return {
    period: describePeriod(period, observations.length, sessionCount),
    overview: calculateOverview(observations),
  };
}

export async function getByCategory(
  userId: string,
  period: PeriodQuery,
): Promise<{ period: PeriodInfo; categories: CategoryMetrics[] }> {
  const { observations, sessionCount } = await loadObservations(userId, period);

  return {
    period: describePeriod(period, observations.length, sessionCount),
    categories: calculateByCategory(observations),
  };
}

export async function getTrends(
  userId: string,
  period: PeriodQuery,
): Promise<{ period: PeriodInfo; weeks: WeeklyPoint[] }> {
  const sessions = await prisma.activitySession.findMany({
    where: { ...sessionWindow(period), activity: { userId } },
    select: { activityId: true, startedAt: true, endedAt: true },
  });

  const completions = await prisma.activity.findMany({
    where: {
      userId,
      status: "COMPLETED",
      completedAt: {
        not: null,
        ...(period.from ? { gte: period.from } : {}),
        ...(period.to ? { lte: period.to } : {}),
      },
    },
    select: { completedAt: true },
  });

  const completedDates = completions
    .map((activity) => activity.completedAt)
    .filter((date): date is Date => date !== null);

  return {
    period: describePeriod(period, completedDates.length, sessions.length),
    weeks: calculateWeeklyTrend(sessions, completedDates),
  };
}

export interface ActivityAnalytics {
  activityId: string;
  title: string;
  status: string;
  totalActiveSeconds: number;
  sessionCount: number;
  sessionDuration: Summary;
  firstSessionAt: string | null;
  lastSessionEndedAt: string | null;
}

export async function getActivityAnalytics(
  userId: string,
  activityId: string,
): Promise<ActivityAnalytics> {
  const activity = await prisma.activity.findFirst({
    where: { id: activityId, userId },
    include: { sessions: { orderBy: { startedAt: "asc" } } },
  });

  if (!activity) {
    throw AppError.notFound("Activity not found");
  }

  const closed = activity.sessions.filter((session) => session.endedAt !== null);
  const durations = closed.map((session) =>
    Math.floor((session.endedAt!.getTime() - session.startedAt.getTime()) / 1000),
  );
  const lastClosed = closed.at(-1);

  return {
    activityId: activity.id,
    title: activity.title,
    status: activity.status,
    totalActiveSeconds: totalSeconds(activity.sessions),
    sessionCount: activity.sessions.length,
    sessionDuration: summarize(durations),
    firstSessionAt: activity.sessions[0]?.startedAt.toISOString() ?? null,
    lastSessionEndedAt: lastClosed?.endedAt?.toISOString() ?? null,
  };
}
